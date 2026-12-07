"use strict";
(() => {
  const $=id=>document.getElementById(id), api=FramePractice;
  const nodes={start:[244,23],read:[244,69],retry:[58,69],detect:[244,115],texture:[244,161],gps:[244,207],event:[244,253],resume:[441,253],message:[244,299],send:[58,345],analyse:[244,345],control:[244,391],feedback:[244,437]};
  const edges=[["start","read"],["read","retry"],["retry","read"],["read","detect"],["detect","texture"],["texture","gps"],["gps","event"],["event","resume"],["event","message"],["message","send"],["message","analyse"],["analyse","control"],["control","feedback"]];
  const svgNS="http://www.w3.org/2000/svg";
  function svg(tag,attrs){
    const el=document.createElementNS(svgNS,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);return el;
  }
  const board=svg("svg",{viewBox:"-32 0 564 469",role:"img","aria-label":"Алгоритм обработки. Слева повтор чтения и отправка сообщения, справа переход к следующему кадру."});
  const defs=svg("defs",{}),marker=svg("marker",{id:"arrow",viewBox:"0 0 6 6",refX:5,refY:3,markerWidth:5,markerHeight:5,orient:"auto"});
  marker.append(svg("path",{d:"M0 0 L6 3 L0 6",fill:"#948ba9"}));defs.append(marker);board.append(defs);
  for(const [from,to] of edges){
    const [x,y]=nodes[from],[xx,yy]=nodes[to];let d;
    if(from==="retry")d="M58 54 V38 H140 V63 H163";
    else if(y===yy)d=xx<x?'M'+(x-81)+' '+(y+7)+' H'+(xx+81):'M'+(x+81)+' '+y+' H'+(xx-81);
    else if(x!==xx)d='M'+(x-81)+' '+y+' H'+xx+' V'+(yy-16);
    else d='M'+x+' '+(y+15)+' V'+(yy-16);
    board.append(svg("path",{d,fill:"none",stroke:"#786e8d","stroke-width":1.6,"marker-end":"url(#arrow)"}));
  }
  const blocks={};
  board.append(svg("path",{d:"M326 437 H365 V345 H326",fill:"none",stroke:"#786e8d","stroke-dasharray":"4 3","marker-end":"url(#arrow)"}));
  for(const [id,[x,y]] of Object.entries(nodes)){
    const group=svg("g",{"data-node":id});
    group.append(svg("rect",{x:x-80,y:y-15,width:160,height:30,rx:3}));
    const txt=svg("text",{x,y:y+4.5,"text-anchor":"middle"});txt.textContent=api.labels[id];group.append(txt);blocks[id]=group;board.append(group);
  }
  $("trace-map").append(board);
  for(const [x,y,t] of [[140,92,"Нет кадра"],[439,229,"Нет события"],[62,288,"Рамок нет"],[399,406,"Новый кадр"]]){
    const label=svg("text",{x,y,"text-anchor":"middle",fill:"#bcaccd","font-size":10});label.textContent=t;board.append(label);
  }
  for(const c of api.cases)$("example").add(new Option(c.name,c.id));
  let cursor,steps,at;
  const terminal=id=>["feedback","resume","send"].includes(id);
  function histogram(bins){
    const values=Array.from({length:32},(_,i)=>bins.slice(i*8,i*8+8).reduce((a,b)=>a+b,0));
    const peak=Math.max(...values),chart=svg("svg",{viewBox:"0 0 340 94",role:"img","aria-label":"Гистограмма яркости исходного кадра. По горизонтали уровни от 0 до 255, по вертикали число пикселей."});
    values.forEach((v,i)=>{const bar=svg("rect",{x:30+i*9.5,y:69-54*v/peak,width:8,height:54*v/peak,fill:"#58dcd7"});
      const title=svg("title",{});title.textContent=(i*8)+"–"+(i*8+7)+" · "+v+" пикс.";bar.append(title);chart.append(bar);});
    for(const [x,y,t] of [[1,16,String(peak)],[27,87,"0"],[168,87,"128"],[309,87,"255"]]){
      const label=svg("text",{x,y,fill:"#c9bfd7","font-size":10});label.textContent=t;chart.append(label);
    }
    const cap=document.createElement("small");cap.textContent="Распределение яркости · число пикселей";
    $("texture-chart").replaceChildren(cap,chart);
  }
  function show(){
    const current=steps[at];
    for(const [id,el] of Object.entries(blocks))el.setAttribute("class",id===current.id?"now":steps.slice(0,at).some(s=>s.id===id)?"done":"");
    $("step-count").textContent="Шаг "+(at+1);
    $("step-title").textContent=api.labels[current.id];$("explanation").textContent=current.explanation;
    $("statement").textContent=current.code;$("step-result").textContent=current.result;
    const journal=$("step-journal");journal.hidden=current.id!=="send";
    if(!journal.hidden){const entry=steps.find(s=>s.id==="gps");journal.textContent="Журнал наблюдений · "+$("example").selectedOptions[0].text+" · "+entry.result+" · "+current.result;}
    $("texture-chart").replaceChildren();if(current.data)histogram(current.data);
    $("previous").disabled=at===0;$("forward").disabled=$("finish").disabled=terminal(current.id);
  }
  function advance(){if(at===steps.length-1){const item=cursor.next();if(item.done)return;steps.push(item.value);}at++;}
  function restart(){cursor=api.trace($("example").value);steps=[];at=-1;advance();show();}
  $("example").onchange=$("restart").onclick=restart;
  $("forward").onclick=()=>{advance();show();};
  $("previous").onclick=()=>{at=Math.max(0,at-1);show();};
  $("finish").onclick=()=>{while(!terminal(steps[at].id))advance();show();};
  $("test").onclick=()=>{
    const values=api.test(),out=$("test-results"),summary=document.createElement("strong"),table=document.createElement("table");
    summary.textContent="Пройдено "+values.filter(x=>x.ok).length+" из "+values.length;
    const h=table.createTHead().insertRow();for(const name of ["Пример","Ожидалось","Получено","Итог"]){const th=document.createElement("th");th.textContent=name;h.append(th);}
    const body=table.createTBody();
    for(const v of values){const row=body.insertRow();for(const value of [v.name,v.expected,v.actual,v.ok?"Пройден":"Ошибка"])row.insertCell().textContent=value;}
    out.replaceChildren(summary,table);
  };
  restart();
})();
