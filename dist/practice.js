"use strict";
const FramePractice = (() => {
  const field=typeof Field!=="undefined"?Field:require("./model.js");
  const sensor=typeof FieldLab!=="undefined"?FieldLab:require("./field-lab.js");
  const limit=.45, textureLimit=37;
  const cases=[
    {id:"signal",name:"Потеря сигнала",cell:"A1",event:"dropout"},
    {id:"clear",name:"Обычный кадр",cell:"A1"},
    {id:"texture",name:"Изменение текстуры",cell:"A5"},
    {id:"object",name:"Пятно на посевах",cell:"C5"},
    {id:"stable",name:"Пятно при высоком NDVI",cell:"B6"}
  ];
  const labels={start:"Открыть поток",read:"Прочитать кадр",retry:"Повторить чтение",detect:"Найти объект",texture:"Проверить текстуру",gps:"Привязать GPS",event:"Проверить событие",message:"Составить запись",send:"Записать сообщение",analyse:"Рассчитать прогноз",control:"Назначить интервал",feedback:"Проверить новый кадр",resume:"Продолжить наблюдение"};
  const fmt=(n,d=3)=>n.toLocaleString("ru-RU",{minimumFractionDigits:d,maximumFractionDigits:d});
  function luminanceHistogram(frame){
    const histogram=new Uint32Array(256);
    for(let i=0;i<frame.pixels.length;i+=3){
      const rgb=frame.pixels;
      histogram[Math.round(.2126*rgb[i]+.7152*rgb[i+1]+.0722*rgb[i+2])]++;
    }
    return histogram;
  }
  function contrast(histogram){
    const size=histogram.reduce((a,b)=>a+b,0);
    const quantile=q=>{
      let count=0;
      const rank=Math.floor(q*size);
      for(let v=0;v<256;v++){count+=histogram[v];if(count>rank)return v;}
      return 255;
    };
    return quantile(.95)-quantile(.05);
  }
  const eventExists=(count,range)=>count>0 || range>textureLimit;
  const period=(forecast,filtered)=>Math.min(forecast,filtered)<limit?2:5;
  function* trace(id){
    const cfg=cases.find(c=>c.id===id);
    if(!cfg)throw Error("Неизвестный пример");
    const {cell}=cfg, source={cell,kind:cfg.event||"clear",intensity:1};
    let attempt=0;
    const steps=[];
    function step(id,code,explanation,result,data){const entry={id,code,explanation,result,data};steps.push(entry);return entry;}
    yield step("start","const source = { cell, kind, intensity: 1 };","Поток учебной камеры привязан к выбранному сектору.","Сектор "+cell);
    let frame=sensor.readSensor(cell,source,attempt);
    yield step("read","frame = sensor.readSensor(cell, source, attempt);","При потере сигнала пакет приходит без изображения и спектральных каналов.",frame.available?"Получен кадр 128 × 128":"Кадр отсутствует");
    if(!frame.available){
      frame=sensor.readSensor(cell,source,++attempt);
      yield step("retry","frame = sensor.readSensor(cell, source, ++attempt);","Камера повторяет чтение того же сектора до обработки пикселей.","Экспозиция 2 · кадр получен");
    }
    const observation=sensor.capture(cell,source,attempt);
    const count=observation.boxes.length;
    yield step("detect","const count = observation.boxes.length;","Детектор YOLOv8 вернул рамки пятен на снимке. Ветвь выбирается по числу рамок.","Объектов в кадре: "+count);
    const histogram=luminanceHistogram(frame.frame),range=contrast(histogram);
    yield step("texture","const histogram = luminanceHistogram(frame.frame);\n"+contrast.toString(),"Берём разницу между 95-м и 5-м процентилями яркости. Учебный порог подобран для сценариев этого практикума.",range+" уровней при пороге "+textureLimit,Array.from(histogram));
    const pos=field.cells.find(c=>c.id===cell),gps=field.toGPS(pos.x,pos.y);
    yield step("gps","const gps = field.toGPS(pos.x, pos.y);","Запись получает координаты центра сектора в модели поля.",fmt(gps.lat,5)+"° с. ш. · "+fmt(gps.lon,5)+"° в. д.");
    const event=eventExists(count,range);
    yield step("event",eventExists.toString(),"Достаточно одной рамки или превышения порога текстуры.",event?"Есть событие":"Событий нет");
    if(!event){
      yield step("resume","if (!event) return { outcome: 'NEXT', steps };","Камера переходит к следующему кадру. Текущий сектор остаётся в плане.","NEXT · плановая съёмка");
      return {outcome:"NEXT",steps,count,range,attempt};
    }
    const message={cell,gps,count,range};
    yield step("message","const message = {cell, gps, count, range};","Собираем номер сектора, координаты и оба признака в одну запись.",cell+" · рамок "+message.count+" · перепад "+message.range);
    if(!count){
      yield step("send","if (!count) return { outcome: 'REPORT', message, steps };","Изменилась текстура, рамок нет. Сообщение с координатами попадает в локальный журнал.","REPORT · запись по сектору "+cell);
      return {outcome:"REPORT",message,steps,count,range,attempt};
    }
    const {forecast,filtered}=observation;
    yield step("analyse","const {forecast, filtered} = observation;","CNN–LSTM прогнозирует индекс следующей даты. EKF уточняет оценку текущего кадра.","Прогноз "+fmt(forecast)+" · оценка EKF "+fmt(filtered));
    const seconds=period(forecast,filtered);
    yield step("control",period.toString(),"Если одна из оценок ниже 0,45, виртуальная камера сокращает интервал с 5 до 2 секунд.","Интервал "+seconds+" с");
    const next=sensor.capture(cell,source,attempt+1);
    const revised=period(next.forecast,next.filtered);
    yield step("feedback","const next = sensor.capture(cell, source, attempt + 1);\nconst revised = period(next.forecast, next.filtered);","По истечении модельного интервала камера получает повторную экспозицию. Оценки нового кадра задают следующий интервал.","t = "+seconds+" с · NDVI "+fmt(observation.ndvi)+" → "+fmt(next.ndvi)+" · следующий интервал "+revised+" с");
    return {outcome:"ADAPT",message,steps,count,range,attempt,seconds,revised};
  }
  function execute(id){
    const cursor=trace(id);let state=cursor.next();
    while(!state.done)state=cursor.next();
    return state.value;
  }
  function test(){
    const specs=[
      ["Потерянный кадр","signal",r=>r.attempt===1&&r.steps.some(s=>s.id==="retry"),"Повтор чтения"],
      ["Сектор A1","clear",r=>r.outcome==="NEXT","Плановый кадр"],
      ["Сектор A5","texture",r=>r.outcome==="REPORT"&&r.count===0,"Сообщение без объекта"],
      ["Координаты записи","texture",r=>!!r.message&&r.message.gps.lat>45.05&&r.message.gps.lon>64.98,"Северо-восточнее начала поля"],
      ["Сектор C5","object",r=>r.count>0&&r.seconds===2,"Интервал 2 с"],
      ["Сектор B6","stable",r=>r.seconds===5,"Интервал 5 с"],
      ["Обратная связь","object",r=>r.steps.at(-1).id==="feedback"&&r.revised===2,"Второй кадр, интервал 2 с"]
    ];
    return [...specs.map(([name,id,check,expected])=>{const r=execute(id);return {name,expected,actual:r.steps.find(s=>s.id==="gps"&&name==="Координаты записи")?.result || (name==="Потерянный кадр"?r.steps.find(s=>s.id==="retry")?.result:r.steps.at(-1).result),ok:check(r)};}),
      {name:"Ровно на пороге",expected:"37 уровней, рамок 0 → события нет",actual:String(eventExists(0,37)),ok:!eventExists(0,37)}];
  }
  return {cases,labels,execute,trace,test};
})();
if(typeof module!=="undefined"&&module.exports)module.exports=FramePractice;
