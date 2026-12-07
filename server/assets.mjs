import {readFileSync} from "node:fs";
const types={jpg:"image/jpeg",pdf:"application/pdf",html:"text/html; charset=utf-8",js:"text/javascript; charset=utf-8",css:"text/css; charset=utf-8",woff2:"font/woff2",txt:"text/plain; charset=utf-8"};
const names=[
  "index.html","practice.html","practice.js","practice-view.js","overview.js","console.css","field-scene.js","scene-sky.jpg","sky-license.txt","vendor/three-0.160.min.js","vendor/THREE-LICENSE.txt","field-report.pdf","flight-algorithm.html","app.js","session.js","model.js","map.js","style.css","survey-map.js","instruments.js","methods.js","charts.js","formulas.js",
  "lab-camera.js","lab-yolo.js","lab-detector.js","lab-weights.js","lab-calibration.js","field-lab.js","camera-feed.js",
  "fonts/fonts.css","fonts/inter-cyrillic.woff2","fonts/inter-latin.woff2",
  "fonts/stix-cyrillic.woff2","fonts/stix-latin.woff2","fonts/inter-LICENSE.txt","fonts/stix-LICENSE.txt"
];
export function loadAssets() {
  const assets = new Map(names.map(name=>["/"+name,{type:types[name.split(".").at(-1)],body:readFileSync(new URL("../dist/"+name,import.meta.url))}]));
  for(let i=1;i<=7;i++) assets.set("/stage-"+i+".html",assets.get("/index.html"));
  return assets;
}
