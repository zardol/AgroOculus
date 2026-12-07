/* Координаты карты — восток и север в метрах. В сцене север направлен вдоль −Z. */
const FieldScene = (() => {
  let renderer, scene, camera, terrain, outline, path, drone, cameraMode = "area";
  let routeRef, selected, failed=false, lastHost, lastPose="", angle=-1.72;
  const modes={area:"Участок",chase:"За дроном",board:"С борта"};
  const rotors=[];
  const altitude=26;
  const material = color => new THREE.MeshStandardMaterial({color,roughness:.88,flatShading:true});
  const lightMaterial = color => new THREE.MeshBasicMaterial({color});
  const point=(x,y,h=0)=>new THREE.Vector3(x,h,-y);
  const randomSource = seed => () => ((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  function solid(parent,geometry,mat,x,y,z){
    const m=new THREE.Mesh(geometry,mat); m.position.set(x,y,z);parent.add(m);return m;
  }
  function block(parent,x,y,z,w,h,d,mat){return solid(parent,new THREE.BoxGeometry(w,h,d),mat,x,y,z);}
  function makeGround(){
    const image=document.createElement("canvas");image.width=1920;image.height=1280;
    const g=image.getContext("2d"), rand=randomSource(8214), scale=image.width/600;
    g.scale(scale,scale);g.fillStyle="#526c65";g.fillRect(0,0,600,400);
    for(const c of Field.cells){
      const x=c.x-50,y=400-c.y-50;
      const v=Field.last(c.id).ndvi;
      const hue=Math.round(45+v*63),l=20+v*18;
      g.fillStyle='hsl('+hue+' 30% '+l+'%)';g.fillRect(x+1.8,y+1.8,96.4,96.4);
      g.save();g.beginPath();g.rect(x+2,y+2,96,96);g.clip();
      for(let i=-20;i<133;i+=1.65){
        g.strokeStyle='hsla('+hue+' 40% '+(l+18*rand())+'% / .8)';g.lineWidth=.55;
        g.beginPath();g.moveTo(x+i,y);g.lineTo(x+i-13,y+100);g.stroke();
      }
      for(let i=0;i<2700;i++){
        g.fillStyle=rand()>.45?"rgba(203,200,93,.20)":"rgba(8,29,34,.30)";
        g.fillRect(x+rand()*98,y+rand()*98,.30+rand()*.7,.26+rand()*1.55);
      }
      g.restore();
      g.strokeStyle="#9b9270";g.lineWidth=.5;g.strokeRect(x+1.5,y+1.5,97,97);
    }
    const texture=new THREE.CanvasTexture(image);
    texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=renderer.capabilities.getMaxAnisotropy();
    terrain=solid(scene,new THREE.PlaneGeometry(600,400),new THREE.MeshStandardMaterial({map:texture,roughness:.96}),300,.25,-200);
    terrain.rotation.x=-Math.PI/2;
    const outer=texture.clone();outer.wrapS=outer.wrapT=THREE.RepeatWrapping;outer.repeat.set(4,4);outer.needsUpdate=true;
    const farmland=solid(scene,new THREE.PlaneGeometry(1900,1340),new THREE.MeshStandardMaterial({map:outer,color:"#848597"}),300,-.72,-200);
    farmland.rotation.x=-Math.PI/2;
    // Three crossed leaves form one rice clump, reused by every instance.
    const blade=new THREE.BufferGeometry();
    blade.setAttribute("position",new THREE.Float32BufferAttribute([-.22,0,0,.18,0,0,.32,1.25,.1, 0,0,-.32,0,0,.18,-.14,1.58,.2, -.3,0,.17,.22,0,.12,-.48,.97,-.14],3));
    const crops=new THREE.InstancedMesh(blade,new THREE.MeshBasicMaterial({color:0xffffff,side:THREE.DoubleSide}),24*450);
    const dummy=new THREE.Object3D();let n=0;
    for(const c of Field.cells){
      const v=Field.last(c.id).ndvi;
      for(let j=0;j<450;j++){
        const x=c.x-46+(j%25)*3.8, y=c.y-47+Math.floor(j/25)*5.4;
        dummy.position.set(x+rand()*.8,.31,-y-rand()*2);dummy.scale.setScalar(.85+rand()*1.1);dummy.updateMatrix();
        crops.setMatrixAt(n,dummy.matrix);crops.setColorAt(n++,new THREE.Color().setHSL(.14+v*.15,.28+rand()*.18,.09+rand()*.07));
      }
    }
    scene.add(crops);
  }
  function landscape(){
    const rand=randomSource(1389);
    makeGround();
    const water=material("#37697a"), bank=material("#967c67");
    for(const x of [-19,620]){
      block(scene,x,-.08,-200,15,.5,1300,water);
      block(scene,x+10,0,-200,4,.85,1300,bank);
    }
    for(const y of [-7,410]) block(scene,300,-.06,-y,648,.5,6,water);
    const road=material("#897c80");
    block(scene,300,.05,-426,1020,.5,9,road);
    const roof=material("#59485a"), wall=material("#afa4a1"), lamp=lightMaterial("#ffbd59");
    const st=Field.restricted, sx=(st.left+st.right)/2, sy=(st.bottom+st.top)/2;
    block(scene,sx,.55,-sy,st.right-st.left,1,st.top-st.bottom,material("#a1958c"));
    block(scene,sx,5.3,-sy,36,10.2,17,wall);
    for(const side of [-1,1]){
      const panel=block(scene,sx,11.9,-sy+side*4.9,39,1,10.8,roof);panel.rotation.x=side*.29;
    }
    for(let i=-2;i<=2;i++)block(scene,sx+i*6.3,6,-sy+8.6,3.4,2.6,.4,lamp);
    for(const dx of [25,32]){
      solid(scene,new THREE.CylinderGeometry(2.7,2.9,10,12),material("#b9a8b9"),sx+dx,5.5,-sy-2);
    }
    const trees=[];
    for(let i=0;i<270;i++){
      const x=i<125?-32-rand()*7:i<197?633+rand()*10:-65+rand()*740;
      const y=i<197?-230+rand()*860:443+rand()*150;
      trees.push({x,y,h:5+rand()*8,r:2.2+rand()*2.3});
    }
    const foliage=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),material("#60765b"),trees.length*2);
    const trunks=new THREE.InstancedMesh(new THREE.CylinderGeometry(.48,.67,1,5),material("#725c54"),trees.length);
    const obj=new THREE.Object3D();
    trees.forEach(({x,y,h,r},i)=>{
      obj.position.set(x,h*.28,-y);obj.scale.set(1,h*.56,1);obj.updateMatrix();trunks.setMatrixAt(i,obj.matrix);
      for(let j=0;j<2;j++){
        obj.position.set(x+j*.3,h*(.63+j*.25),-y);obj.scale.set(r*(1-j*.26),h*.43,r*(1-j*.18));obj.rotation.y=rand()*6;obj.updateMatrix();
        foliage.setMatrixAt(i*2+j,obj.matrix);foliage.setColorAt(i*2+j,new THREE.Color().setHSL(.22+rand()*.05,.18,.40+rand()*.25));
      }
    });scene.add(foliage,trunks);
  }
  function aircraft(){
    const obj=new THREE.Group(), shell=material("#cbd3dc"), carbon=material("#272942"), cyan=lightMaterial("#4cfff0");
    block(obj,0,0,0,3.9,1.25,2.25,shell);
    block(obj,1.66,-.7,0,1.2,.87,1.25,carbon);
    for(const x of [-1,1]) for(const z of [-1,1]){
      const arm=block(obj,x*2.2,.1,z*1.63,4.1,.26,.34,carbon);arm.rotation.y=-x*z*.58;
      solid(obj,new THREE.CylinderGeometry(.43,.4,.7,10),shell,x*3.7,.40,z*2.55);
      const rotor=block(obj,x*3.7,.9,z*2.55,3.6,.10,.32,carbon);rotors.push(rotor);
      solid(obj,new THREE.SphereGeometry(.26,8,6),x>0?cyan:lightMaterial("#ff8292"),x*3.7,.14,z*2.7);
    }
    block(obj,0,-1.1,-.95,2.6,.22,.19,carbon);block(obj,0,-1.1,.95,2.6,.22,.19,carbon);
    scene.add(obj);return obj;
  }
  function init(){
    renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:"low-power"});
    renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.6));
    renderer.domElement.setAttribute("aria-label","Трёхмерная модель участка, дрон и план облёта");
    renderer.domElement.setAttribute("role","img");scene=new THREE.Scene();scene.background=new THREE.Color("#a482a6");
    scene.fog=new THREE.FogExp2("#a78caa",.00046);camera=new THREE.PerspectiveCamera(51,1,.5,5600);
    scene.add(new THREE.HemisphereLight(0xffe6fb,0x82949c,1.9));
    const sun=new THREE.DirectionalLight(0xffdbba,2.1);sun.position.set(-460,280,-680);scene.add(sun);
    const sky=new THREE.Mesh(new THREE.SphereGeometry(3600,48,24),new THREE.ShaderMaterial({
      side:THREE.BackSide,depthWrite:false,
      uniforms:{skyMap:{value:null},hasSky:{value:0}},
      vertexShader:"varying vec2 skyUv;void main(){skyUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader:`varying vec2 skyUv;uniform sampler2D skyMap; uniform float hasSky;
      void main(){float a=smoothstep(.49,.78,skyUv.y);vec3 dusk=mix(vec3(.97,.57,.54),vec3(.19,.14,.36),a);
      float u=.004+.992*abs(2.*fract(skyUv.x+.08)-1.);
      vec3 photo=texture2D(skyMap,vec2(u,clamp(.53+(skyUv.y-.5)*1.05,0.,1.))).rgb;vec3 color=mix(dusk,photo,hasSky);
      gl_FragColor=vec4(color,1.);}`
    }));sky.rotation.y=2.1;scene.add(sky);
    if(location.protocol!=="file:")new THREE.TextureLoader().load("scene-sky.jpg",tex=>{
      sky.material.uniforms.skyMap.value=tex;sky.material.uniforms.hasSky.value=1; lastPose=""; if(lastHost?.isConnected)draw(lastHost,run,cell);
    });
    landscape();drone=aircraft();
    path=new THREE.Line(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:0x3bfff2}));scene.add(path);
    outline=new THREE.LineLoop(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:0xffb540}));scene.add(outline);
  }
  function draw(host,flight,sector){
    if(!host)return;
    if(!renderer&&!failed){try{init();}catch{failed=true;}}
    if(failed){
      host.dataset.mode="plan";
      let cv=host.querySelector("canvas");
      if(!cv){
        cv=document.createElement("canvas");cv.setAttribute("aria-label","План участка и траектория");
        host.replaceChildren(cv);
        const panel=host.closest(".scene-panel");
        panel.querySelector(".scene-status").textContent="2D-план · WebGL недоступен";
        panel.querySelector(".scene-tag").textContent="КЗ-04 / ПЛАН";
        panel.querySelectorAll("[data-lens],[data-orbit]").forEach(b=>b.disabled=true);
      }
      SurveyLab.draw(cv,{run:flight,stage:3,selected:sector});return;
    }
    if(lastHost!==host || !host.contains(renderer.domElement)){host.replaceChildren(renderer.domElement);lastHost=host;lastPose="";}
    const w=Math.round(host.clientWidth),h=Math.round(host.clientHeight);
    if(!w||!h)return;
    const key=[w,h,flight.travel,flight.heading,cameraMode,angle,sector].join("/");
    if(lastPose===key&&routeRef===flight.route)return;
    lastPose=key;host.dataset.mode="3d";
    if(renderer.domElement.clientWidth!==w || renderer.domElement.width!==Math.floor(w*renderer.getPixelRatio()) || renderer.domElement.height!==Math.floor(h*renderer.getPixelRatio()))renderer.setSize(w,h,false);
    if(routeRef!==flight.route){path.geometry.dispose();path.geometry=new THREE.BufferGeometry().setFromPoints(flight.route.map(p=>point(p.x,p.y,1.25)));routeRef=flight.route;}
    if(selected!==sector){selected=sector;const c=Field.cells.find(c=>c.id===sector),x=c.x,y=c.y;
      outline.geometry.dispose();outline.geometry=new THREE.BufferGeometry().setFromPoints([point(x-48,y-48,1),point(x+48,y-48,1),point(x+48,y+48,1),point(x-48,y+48,1)]);}
    drone.position.copy(point(flight.position.x,flight.position.y,altitude));drone.rotation.y=flight.heading;
    drone.visible=cameraMode!=="board";drone.scale.setScalar(cameraMode==="area"?2.35:1);
    rotors.forEach((r,i)=>r.rotation.y=flight.elapsed*(i%2?28:-28)+i);
    camera.aspect=w/h;
    const p=drone.position, dx=Math.cos(flight.heading), dz=-Math.sin(flight.heading);
    if(cameraMode==="area"){
      const radius=425*(w/h<1.45?1.18:1);
      camera.position.set(300+radius*Math.sin(angle),142,-192+radius*Math.cos(angle));
      camera.lookAt(300,5,-185);
    }else if(cameraMode==="chase"){
      camera.position.set(p.x-dx*42,p.y+16,p.z-dz*42);camera.lookAt(p.x+dx*32,p.y-4,p.z+dz*32);
    }else{
      camera.position.set(p.x+dx*2.3,p.y-.75,p.z+dz*2.3);camera.lookAt(p.x+dx*75,p.y-19,p.z+dz*75);
    }
    camera.updateProjectionMatrix();renderer.render(scene,camera);
  }
  function panel(){
    return '<section class="panel scene-panel"><div class="scene-bar"><b>Модель участка</b><div class="lens-group">'+
      Object.entries(modes).map(([key,name])=>'<button type="button" data-lens="'+key+'" aria-pressed="'+(key===cameraMode)+'">'+name+'</button>').join("")+
      '</div></div><div class="scene-wrap"><div id="field-scene"></div><span class="scene-tag">КЗ-04 / 3D</span></div><div class="scene-bar bottom"><span class="scene-status">600 × 400 м · высота полёта 26 м</span><div class="orbit-controls"><button data-orbit="-1" aria-label="Повернуть обзор влево">↶</button><button data-orbit="1" aria-label="Повернуть обзор вправо">↷</button></div></div></section>';
  }
  function control(button,host,flight,sector){
    if(button.dataset.lens)cameraMode=button.dataset.lens;
    else{angle+=Number(button.dataset.orbit)*.32;cameraMode="area";}
    host.closest(".scene-panel").querySelectorAll("[data-lens]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.lens===cameraMode)));
    draw(host,flight,sector);
  }
  return {panel,draw,control};
})();
