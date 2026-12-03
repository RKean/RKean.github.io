import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {advance, spawn, step} from './walk-physics.mjs';
import {colliders} from './walk-colliders.mjs';
import {avatar} from './walk-avatar.mjs';

const views={
  overview:[[4.19,.87,-5.55],32,40,23,37],
  plan:[[4.19,.40,-5.55],0,2,24,37],
  living:[[6.72,.91,-6.6],173,72,3.4,56],
  kitchen:[[6.43,1.03,-1.28],171,72,2.65,58],
  bedroom:[[1.4,.85,-7.85],6,73,2.58,55],
};
const polar=(t,p,r,out)=>out.setFromSphericalCoords(r,p*Math.PI/180,t*Math.PI/180);
const keymap={KeyW:'forward',ArrowUp:'forward',KeyS:'back',ArrowDown:'back',KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right',KeyQ:'turnLeft',KeyE:'turnRight',ShiftLeft:'run',ShiftRight:'run',Space:'jump'};
const vec=(x,y,z)=>new T.Vector3(x,y,z);

export async function start({status}) {
  const canvas=document.querySelector('#house'), poster=document.querySelector('#poster');
  const frame=document.querySelector('.experience'), stage=document.querySelector('.stage');
  const hud=document.querySelector('#walk-hud'), walk=document.querySelector('#walk');
  const lighting=document.querySelector('#light'), perspective=document.querySelector('#perspective');
  const full=document.querySelector('#fullscreen'), hint=document.querySelector('#control-hint');
  const nav=[...document.querySelectorAll('[data-view]')];
  const touch=matchMedia('(pointer: coarse)').matches;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer=new T.WebGLRenderer({canvas,antialias:!touch,alpha:false,powerPreference:'high-performance'});
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.22;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFShadowMap;
  renderer.setPixelRatio(Math.min(devicePixelRatio,touch?1.3:1.75));
  const scene=new T.Scene();
  scene.background=new T.Color('#d8cdbd');
  const camera=new T.PerspectiveCamera(37,1,.035,90);
  const controls=new OrbitControls(camera,canvas);
  controls.enableDamping=!reduced;controls.dampingFactor=.12;
  controls.minDistance=.8; controls.maxDistance=37; controls.maxPolarAngle=Math.PI*.495;
  controls.target.set(4.2,.8,-5.55);
  const pmrem=new T.PMREMGenerator(renderer);
  const studio=new RoomEnvironment();
  const env=pmrem.fromScene(studio,.045);
  studio.dispose(); scene.environment=env.texture; scene.environmentIntensity=.57;
  const hemi=new T.HemisphereLight('#dfeaff','#bda58b',.48);scene.add(hemi);
  const sun=new T.DirectionalLight('#fff0d6',2.05);
  sun.position.set(2.8,7,-15.5); sun.target.position.set(4,0,-4.7);
  sun.castShadow=true;
  sun.shadow.mapSize.setScalar(touch?1024:2048);
  Object.assign(sun.shadow.camera,{left:-8,right:8,top:8,bottom:-8,near:.5,far:29});
  sun.shadow.bias=-.00035;sun.shadow.normalBias=.027;sun.shadow.radius=2.75;
  sun.shadow.intensity=.88;
  sun.shadow.camera.updateProjectionMatrix();scene.add(sun,sun.target);
  const roomLights=[];
  for(const [x,y,z,power] of [[6.6,2.57,-8.1,20],[6.55,2.65,-4.78,20],[6.25,2.62,-1.28,16],[1.40,2.60,-7.60,18],[4.1,2.63,-8.4,15],[2.8,2.62,-4.1,13],[4.53,2.5,-5.92,11]]){
    const l=new T.PointLight('#ffdcaf',power,5.4,2);
    l.position.set(x,y,z); scene.add(l);roomLights.push([l,power]);
  }
  const plinth=new T.Mesh(new T.PlaneGeometry(160,160),new T.MeshStandardMaterial({color:'#cfc3b0',roughness:1}));
  plinth.rotation.x=-Math.PI/2;plinth.position.y=-.067;plinth.receiveShadow=true;scene.add(plinth);
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  let model;
  try {
    model=(await loader.loadAsync(new URL('./typeb-v5.glb',location.href).href,event=>{
      status.textContent=event.lengthComputable ? `Loading the model… ${Math.min(99,Math.floor(100*event.loaded/event.total))}%`:'Loading the furnished home…';
    })).scene;
  }catch(error){controls.dispose();renderer.dispose();env.dispose();pmrem.dispose();throw error;}
  scene.add(model);
  const ceiling=[], shiny=new Set();
  model.traverse(o=>{
    if(!o.isMesh)return;
    o.receiveShadow=true;
    const materials=Array.isArray(o.material)?o.material:[o.material];
    const glazing=materials.some(m=>/^(glass|sheer)/i.test(m.name));
    o.castShadow=!glazing;
    if(materials.length===1 && materials[0].name==='Paint_Ceiling') ceiling.push(o);
    for(const m of materials){
      if(m.map)m.map.anisotropy=Math.min(touch?4:8,renderer.capabilities.getMaxAnisotropy());
      if(/(steel|chrome|hob_print)/i.test(m.name)&&m.isMeshStandardMaterial) shiny.add(m);
    }
  });
  const walker=avatar();walker.root.visible=false;scene.add(walker.root);
  const boxes=colliders.map(([x,y,z,X,Y,Z])=>new T.Box3(vec(x,y,z),vec(X,Y,Z)));
  const p={};let yaw=spawn(p), pitch=.26, heading=0, walking=false, first=false, evening=false, current='overview';
  let roomMap=null, cube=null, probe=null, reflectionPending=false, dirty=true;
  const gl=renderer.getContext();
  const info=gl.getExtension('WEBGL_debug_renderer_info');
  const software=info && /swiftshader|llvmpipe|software/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
  if(!touch&&!software){
    cube=new T.WebGLCubeRenderTarget(128,{type:T.HalfFloatType});
    probe=new T.CubeCamera(.07,24,cube);probe.position.set(6.19,1.39,-1.91);scene.add(probe);
  }
  function bakeReflections(){
    if(!probe||!shiny.size)return;
    for(const m of shiny)m.envMap=null;
    const vis=ceiling.map(o=>o.visible);
    for(const o of ceiling)o.visible=true;
    const show=walker.root.visible;walker.root.visible=false;
    probe.update(renderer,scene);
    roomMap?.dispose();roomMap=pmrem.fromCubemap(cube.texture);
    for(const m of shiny){m.envMap=roomMap.texture;m.envMapIntensity=.83;m.needsUpdate=true;}
    ceiling.forEach((o,i)=>o.visible=vis[i]);walker.root.visible=show;
  }
  function setLighting(){
    renderer.toneMappingExposure=evening?1.25:1.19;
    scene.background.set(evening?'#605852':'#d8cdbd');
    scene.environmentIntensity=evening?.36:.60;
    sun.intensity=evening?.22:2.05;hemi.intensity=evening?.38:.54;
    for(const [l,power] of roomLights)l.intensity=power*(evening?2.05:1);
    lighting.setAttribute('aria-pressed',String(evening));
    lighting.textContent=evening?'Daylight':'Evening light';
    reflectionPending=Boolean(probe);dirty=true;
  }
  const temp=vec(0,0,0), aim=vec(0,0,0), eye=vec(0,0,0), camDir=vec(0,0,0), ray=new T.Ray(), hit=vec(0,0,0);
  const keys=new Map(), touches=new Map();let wantJump=false, pointer=-1, lastPoint=null;
  function clearInput(){keys.clear();touches.clear();wantJump=false;pointer=-1;lastPoint=null;}
  function setWalk(on){
    if(walking===on)return;
    clearInput();walking=on;controls.enabled=!on;hud.hidden=!on;perspective.hidden=!on;
    walk.setAttribute('aria-pressed',String(on));walk.textContent=on?'Exit walk':'Walk mode';
    canvas.classList.toggle('walking',on);
    hint.textContent=on ? (touch?'Use the arrows to walk · drag to look around':'WASD or arrows to walk · drag or Q/E to look · Space to jump · Shift to run · Esc to exit') : 'Drag to orbit · scroll or pinch to zoom';
    if(on){ first=false; perspective.textContent='First person'; yaw=spawn(p,current);heading=yaw+Math.PI;pitch=.26;canvas.focus({preventScroll:true});setCeiling(true); }
    else setView(current);
    dirty=true;
  }
  function setCeiling(show){for(const o of ceiling)o.visible=show; dirty=true;}
  function setView(key) {
    current=key;
    for(const b of nav)b.setAttribute('aria-pressed',String(b.dataset.view===key));
    if(walking){clearInput();yaw=spawn(p,key);heading=yaw+Math.PI;pitch=.26;tickWalk(0);dirty=true;return;}
    const [target,theta,phi,distance,fov]=views[key];
    controls.target.fromArray(target);camera.position.copy(polar(theta,phi,distance,temp)).add(controls.target);
    camera.fov=fov;camera.updateProjectionMatrix();controls.update();
    setCeiling(key!=='overview'&&key!=='plan');walker.root.visible=false;
  }
  function look(dx,dy){
    yaw-=dx*.005;dirty=true;
    pitch=T.MathUtils.clamp(pitch-dy*.003,-.62,.67);
  }
  function held(k){return [...keys.values(),...touches.values()].includes(k);}
  function tickWalk(dt) {
    const forward=Number(held('forward'))-Number(held('back'));
    const strafe=Number(held('right'))-Number(held('left'));
    yaw+=dt*1.65*(Number(held('turnLeft'))-Number(held('turnRight')));
    const norm=Math.max(1,Math.hypot(forward,strafe)), sx=(-Math.sin(yaw)*forward+Math.cos(yaw)*strafe)/norm, sz=(-Math.cos(yaw)*forward-Math.sin(yaw)*strafe)/norm;
    accum=Math.min(.085,accum+dt);
    while(accum>=step){advance(p,sx,sz,held('run')?2.65:1.48,wantJump);wantJump=false;accum-=step;}
    const speed=Math.hypot(p.vx,p.vz);
    if(speed>.006 || !p.onFloor || forward || strafe || held('turnLeft') || held('turnRight')) dirty=true;
    const turn=speed>.14 ? Math.atan2(p.vx,p.vz):heading;
    heading+=Math.atan2(Math.sin(turn-heading),Math.cos(turn-heading))*(1-Math.exp(-15*dt));
    walker.root.position.set(p.x,p.y,p.z);walker.root.rotation.y=heading;
    walker.update(dt,speed,p.onFloor);
    eye.set(p.x,p.y+(first?1.47:1.31),p.z);
    camDir.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch));
    const distance=first?0:1.92;
    let safe=distance;
    if(!first){
      ray.set(eye,camDir);
      for(const box of boxes)if(!box.containsPoint(eye)&&ray.intersectBox(box,hit))safe=Math.min(safe,Math.max(0,hit.distanceTo(eye)-.14));
    }
    camera.position.copy(eye).addScaledVector(camDir,safe);
    if(first||safe<.48) camera.position.y=p.y+1.47;
    aim.copy(camera.position).addScaledVector(camDir,-1);
    camera.lookAt(aim);camera.fov=first?64:61;camera.updateProjectionMatrix();
    walker.root.visible=!first&&safe>=.6;
  }
  let accum=0;
  const resize=()=>{const w=stage.clientWidth,h=stage.clientHeight;if(w&&h){renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();dirty=true;}};
  function onKey(e,down) {
    if(e.code==='Escape'&&down&&walking&&!document.fullscreenElement){setWalk(false);walk.focus();return;}
    if(!walking || !keymap[e.code] || e.altKey || e.ctrlKey || e.metaKey)return;
    if(down && e.code==='Space' && e.target!==canvas && e.target?.tagName==='BUTTON')return;
    e.preventDefault();
    if(down){keys.set(e.code,keymap[e.code]); if(keymap[e.code]==='jump'&&!e.repeat)wantJump=true;}
    else keys.delete(e.code);
  }
  window.addEventListener('keydown',e=>onKey(e,true));window.addEventListener('keyup',e=>onKey(e,false));
  window.addEventListener('blur',clearInput);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)clearInput();});
  canvas.addEventListener('pointerdown',e=>{if(!walking||pointer!==-1)return;pointer=e.pointerId;lastPoint=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId);canvas.focus({preventScroll:true});});
  canvas.addEventListener('pointermove',e=>{if(!walking||e.pointerId!==pointer||!lastPoint)return;look(e.clientX-lastPoint[0],e.clientY-lastPoint[1]);lastPoint=[e.clientX,e.clientY];});
  for(const name of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(name,e=>{if(e.pointerId===pointer){pointer=-1;lastPoint=null;}});
  for(const b of document.querySelectorAll('[data-move]')){
    b.addEventListener('pointerdown',e=>{e.preventDefault();b.setPointerCapture(e.pointerId);touches.set(e.pointerId,b.dataset.move);if(b.dataset.move==='jump')wantJump=true;});
    for(const type of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(type,e=>touches.delete(e.pointerId));
  }
  for(const b of nav){b.disabled=false;b.addEventListener('click',()=>{setView(b.dataset.view);if(walking)canvas.focus({preventScroll:true});});}
  walk.disabled=lighting.disabled=false;
  walk.addEventListener('click',()=>setWalk(!walking));
  perspective.addEventListener('click',()=>{first=!first;dirty=true;perspective.textContent=first?'Third person':'First person';canvas.focus({preventScroll:true});});
  lighting.addEventListener('click',()=>{evening=!evening;setLighting();if(walking)canvas.focus({preventScroll:true});});
  full.hidden=!document.fullscreenEnabled;
  full.addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await frame.requestFullscreen();}catch{status.textContent='Full screen isn’t available in this browser.';}});
  document.addEventListener('fullscreenchange',()=>full.setAttribute('aria-label',document.fullscreenElement?'Exit full screen':'Enter full screen'));
  setView('overview');setLighting();
  canvas.hidden=false;poster.hidden=true;
  resize();new ResizeObserver(resize).observe(stage);
  controls.addEventListener('change',()=>{dirty=true;});
  let last=0, frames=0;
  renderer.setAnimationLoop(now=>{
    const dt=last?Math.min(.055,(now-last)*.001):0;last=now;
    if(document.hidden||!canvas.clientWidth)return;
    if(walking)tickWalk(dt);else controls.update();
    if(dirty){renderer.render(scene,camera);dirty=false;}
    if(++frames>6&&reflectionPending){reflectionPending=false;
      try{bakeReflections();dirty=true;}catch(e){console.warn('Local reflection probe unavailable; using studio reflection lighting.',e);}
    }
  });
}
