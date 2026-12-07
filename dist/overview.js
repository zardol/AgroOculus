"use strict";
const OverviewPanel=(()=>{
  function chart(records){
    const levels=records.map(r=>r.ndvi), low=Math.floor(Math.min(...levels)*10)/10, high=Math.max(low+.1,Math.ceil(Math.max(...levels)*10)/10);
    const x=i=>38+i*43.5,y=v=>112-87*(v-low)/(high-low);
    const path=records.map((r,i)=>(i?"L":"M")+x(i)+","+y(r.ndvi)).join(" ");
    const ticks=[low,(low+high)/2,high].map(v=>'<path class="gridline" d="M38 '+y(v)+' H262"/><text x="32" y="'+(y(v)+4)+'" text-anchor="end">'+nf(v,2)+'</text>').join("");
    const points=records.map((r,i)=>'<circle cx="'+x(i)+'" cy="'+y(r.ndvi)+'" r="3"><title>'+r.day+' июня · '+nf(r.ndvi,3)+'</title></circle><text x="'+x(i)+'" y="134" text-anchor="middle">'+r.day+'</text>').join("");
    return '<svg role="img" aria-label="Архив NDVI за шесть дат июня, сектор '+records[0].id+'" viewBox="0 0 272 145">'+ticks+
      '<path d="'+path+' L'+x(records.length-1)+',112 H38 Z" fill="#23d8cd" opacity=".09"/><path class="history-line" d="'+path+'"/>'+points+'</svg>';
  }
  function readings(o,cell){
    const records=Field.series(cell);
    return '<section class="panel sector-readout"><div class="panel-heading"><h2>Показатели сектора</h2>'+selectCells()+'</div>'+
      '<div class="readout"><span>NDVI</span><strong>'+nf(o.ndvi,3)+'</strong></div>'+
      '<dl class="bands"><div><dt>Красный · Red</dt><dd>'+nf(o.red,4)+'</dd></div><div><dt>Ближний ИК · NIR</dt><dd>'+nf(o.nir,4)+'</dd></div></dl>'+
      '<div class="archive-plot"><h3>Динамика NDVI</h3><small>Архив · июнь</small>'+chart(records)+'</div>'+
      '<a class="readings-link" href="#decision">Решение по сектору →</a></section>';
  }
  return {readings};
})();
