import * as THREE from 'https://unpkg.com/three@0.160.0/build/three.module.js';
import { OrbitControls } from 'https://unpkg.com/three@0.160.0/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'https://unpkg.com/three@0.160.0/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'https://unpkg.com/three@0.160.0/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'https://unpkg.com/three@0.160.0/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutlinePass } from 'https://unpkg.com/three@0.160.0/examples/jsm/postprocessing/OutlinePass.js';

let renderer, scene, camera, clock, composer, bloom, outline;
let earth, ozoneShell, atmosphere, clouds, spaceGroup, groundGroup, dnaGroup;
let plantGroup, fishGroup;
let uvBeams = [];
let o3Molecules = [];
let stage = 0;
let quizIndex = 0;

const CAPTION_TEXTS = [
  "We start in space. Earth wears a golden, glowing ozone shield that blocks most harmful UV radiation.",
  "A weakened spot appears — the ozone hole. Stylized UV rays slip through toward the surface.",
  "On the ground, we meet a human. We dive into a single cell → nucleus → DNA.",
  "UV strikes the DNA. Bonds snap; lesions form. If unrepaired, mutations can persist.",
  "Real-world impact (human): mutations raise risks of basal cell carcinoma, squamous cell carcinoma, melanoma; lens damage can cause cataracts.",
  "Plants (e.g., soybean) under elevated UV-B: chloroplast/ DNA damage, stunted growth, reduced yield.",
  "Aquatic life (e.g., fish larvae) can be harmed by UV, affecting development and survival.",
  "Quiz time! Each correct answer restores O₃ molecules to the shield."
];

const quizData = [
  { q: "Which kind of UV is the main driver of DNA damage at ground level when ozone thins?",
    choices: ["UV-A", "UV-B", "UV-C"], correct: 1 },
  { q: "What classic DNA lesion is caused by UV in skin cells?",
    choices: ["Thymine dimers", "Extra chromosomes", "Double helix widening"], correct: 0 },
  { q: "Which disease is most directly tied to UV-induced DNA mutations in skin?",
    choices: ["Basal cell carcinoma", "Tuberculosis", "Diabetes"], correct: 0 },
  { q: "Excess UV can cloud the eye's lens. This condition is called…",
    choices: ["Cataract", "Astigmatism", "Glaucoma"], correct: 0 },
  { q: "In soybeans, elevated UV-B often leads to…",
    choices: ["Reduced yield", "Higher chlorophyll", "Faster growth"], correct: 0 }
];

function $(id){return document.getElementById(id)}
function setCaption(i){ $('caption').textContent = CAPTION_TEXTS[i] || "" }

function makeGradientMapTexture(stops=[
  [0.00, '#2b2b2b'],
  [0.35, '#8b8b8b'],
  [0.65, '#dcdcdc'],
  [1.00, '#ffffff'],
]){
  const c = document.createElement('canvas'); c.width = 256; c.height = 1;
  const ctx = c.getContext('2d');
  const gr = ctx.createLinearGradient(0,0,256,0);
  stops.forEach(([p, col]) => gr.addColorStop(p, col));
  ctx.fillStyle = gr; ctx.fillRect(0,0,256,1);
  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter;
  return tex;
}

function gradientBackground(){
  // A giant inverted sphere with a vertical gradient shader for a rich space feel
  const geo = new THREE.SphereGeometry(200, 64, 64);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      top: { value: new THREE.Color(0x0b1438) },
      mid: { value: new THREE.Color(0x08102c) },
      bot: { value: new THREE.Color(0x050817) }
    },
    vertexShader: `varying vec3 vPos; void main(){ vPos=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec3 vPos;
      uniform vec3 top; uniform vec3 mid; uniform vec3 bot;
      void main(){
        float h = normalize(vPos).y*0.5+0.5;
        vec3 col = mix(bot, mix(mid, top, smoothstep(0.4,0.9,h)), smoothstep(0.0,1.0,h));
        gl_FragColor = vec4(col,1.0);
      }`
  });
  const mesh = new THREE.Mesh(geo, mat);
  scene.add(mesh);
}

function makeStars(count=1200){
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count*3);
  for(let i=0;i<count;i++){
    const r = 120 + Math.random()*60;
    const theta = Math.random()*Math.PI*2;
    const phi = Math.acos(2*Math.random()-1);
    pos[i*3+0] = r*Math.sin(phi)*Math.cos(theta);
    pos[i*3+1] = r*Math.cos(phi);
    pos[i*3+2] = r*Math.sin(phi)*Math.sin(theta);
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ size: 0.6, sizeAttenuation: true, color: 0xffffff, transparent:true, opacity:0.9 });
  const pts = new THREE.Points(geo, mat);
  scene.add(pts);
}

function init(){
  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
  document.body.appendChild(renderer.domElement);

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(55, window.innerWidth/window.innerHeight, 0.1, 2000);
  camera.position.set(0,0,32);
  clock = new THREE.Clock();

  gradientBackground();
  makeStars();

  // Lights
  const hemi = new THREE.HemisphereLight(0xcde7ff, 0x0a1018, 0.9);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xffffff, 1.1);
  key.position.set(8,12,10);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x93c9ff, 0.7);
  rim.position.set(-12, 4, -8);
  scene.add(rim);

  // Postprocessing
  composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.7, 0.9, 0.2);
  composer.addPass(bloom);

  outline = new OutlinePass(new THREE.Vector2(window.innerWidth, window.innerHeight), scene, camera);
  outline.edgeStrength = 3.0;
  outline.edgeGlow = 0.6;
  outline.edgeThickness = 1.0;
  outline.visibleEdgeColor.set('#ffffff');
  outline.hiddenEdgeColor.set('#000000');
  composer.addPass(outline);

  // Controls (disabled by default)
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableZoom = false; controls.enablePan = false; controls.enableRotate = false;

  buildSpaceScene();
  buildGroundScene();
  buildDNA();
  buildPlant();
  buildFish();

  setupStages();
  setCaption(0);
  window.addEventListener('resize', onResize);
  renderer.domElement.addEventListener('click', onClick);

  animate();
}

function buildSpaceScene(){
  spaceGroup = new THREE.Group();
  scene.add(spaceGroup);

  // Earth layers
  const oceanMat = new THREE.MeshToonMaterial({
    color: 0x2a78da,
    gradientMap: makeGradientMapTexture([[0,'#1d3a73'],[0.5,'#2a78da'],[1,'#a6d0ff']])
  });
  const earthGeo = new THREE.SphereGeometry(6, 128, 128);
  earth = new THREE.Mesh(earthGeo, oceanMat);
  spaceGroup.add(earth);

  // Continents
  const contMat = new THREE.MeshToonMaterial({ color: 0x49a55c, gradientMap: makeGradientMapTexture([[0,'#1f5a2a'],[0.6,'#49a55c'],[1,'#b1e3c0']]) });
  const continents = new THREE.Mesh(new THREE.SphereGeometry(6.02, 128, 128), contMat);
  spaceGroup.add(continents);

  // Ozone shell
  const shellMat = new THREE.MeshToonMaterial({
    color: 0xffd166,
    emissive: 0xac7a0d,
    emissiveIntensity: 0.35,
    transparent: true,
    opacity: 0.35,
    gradientMap: makeGradientMapTexture([[0,'#b06c00'],[0.45,'#ffd166'],[1,'#fff1a8']])
  });
  ozoneShell = new THREE.Mesh(new THREE.SphereGeometry(6.6, 96, 96), shellMat);
  spaceGroup.add(ozoneShell);

  // Atmosphere glow
  const atmTex = makeRadialSprite('#7fd1ff', 0.85);
  const atm = new THREE.Sprite(new THREE.SpriteMaterial({ map: atmTex, transparent: true, opacity: 0.4, depthWrite:false }));
  atm.scale.set(20,20,1);
  atmosphere = atm;
  spaceGroup.add(atm);

  // "Clouds"
  const cloudTex = makeNoiseSprite(1024, '#ffffff', 0.06);
  const cloudsMat = new THREE.SpriteMaterial({ map: cloudTex, transparent: true, opacity: 0.28, depthWrite:false });
  clouds = new THREE.Sprite(cloudsMat);
  clouds.scale.set(14,14,1);
  spaceGroup.add(clouds);
}

function makeRadialSprite(hex='#ffffff', power=1.0){
  const size = 512;
  const c = document.createElement('canvas'); c.width=size; c.height=size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size/2,size/2,0,size/2,size/2,size/2);
  g.addColorStop(0, hex);
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0,0,size,size);
  return new THREE.CanvasTexture(c);
}
function makeNoiseSprite(size=512, color='#ffffff', alpha=0.06){
  const c = document.createElement('canvas'); c.width=size; c.height=size;
  const ctx = c.getContext('2d');
  ctx.clearRect(0,0,size,size);
  for(let i=0;i<size*size*0.015;i++){
    ctx.fillStyle = `rgba(255,255,255,${Math.random()*alpha})`;
    const x = Math.random()*size, y = Math.random()*size;
    const r = Math.random()*2.2+0.5;
    ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fill();
  }
  return new THREE.CanvasTexture(c);
}

function buildGroundScene(){
  groundGroup = new THREE.Group();
  groundGroup.visible = false;
  scene.add(groundGroup);

  const groundGeo = new THREE.PlaneGeometry(80, 40, 1, 1);
  const groundMat = new THREE.MeshToonMaterial({
    color: 0x2f8f57,
    gradientMap: makeGradientMapTexture([[0,'#1c5c38'],[0.5,'#2f8f57'],[1,'#9be7b9']])
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI/2;
  ground.position.y = -6;
  groundGroup.add(ground);

  const human = makeHuman();
  human.position.set(-8, -3.6, 0);
  groundGroup.add(human);

  const cell = new THREE.Mesh(new THREE.SphereGeometry(2.9, 64, 64),
    new THREE.MeshToonMaterial({ color: 0x8ae6c5, transparent:true, opacity:0.35, gradientMap: makeGradientMapTexture([[0,'#2f6f5f'],[1,'#c7fff0']]) }));
  cell.position.set(-1, -3.0, 0.4);
  groundGroup.add(cell);

  const nucleus = new THREE.Mesh(new THREE.SphereGeometry(1.3, 64, 64),
    new THREE.MeshToonMaterial({ color: 0xb194ff, transparent:true, opacity:0.6, gradientMap: makeGradientMapTexture([[0,'#402c7e'],[1,'#d9c9ff']]) }));
  nucleus.position.copy(cell.position);
  groundGroup.add(nucleus);
}

function makeHuman(){
  const g = new THREE.Group();
  const skin = new THREE.MeshToonMaterial({ color: 0xf6c7a1, gradientMap: makeGradientMapTexture([[0,'#ad7a55'],[1,'#ffe1c9']]) });
  const cloth = new THREE.MeshToonMaterial({ color: 0x3344aa, gradientMap: makeGradientMapTexture([[0,'#1f2360'],[1,'#6f7cff']]) });
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.7, 32, 32), skin);
  head.position.y = 1.5;
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.6, 1.9, 12, 24), cloth);
  const face = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeFaceSprite(), transparent: true }));
  face.scale.set(1.2, 1.2, 1); face.position.set(0, 1.5, 0.65);
  g.add(head, body, face);
  return g;
}

function makeFaceSprite(){
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0,0,256,256);
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(128,128,120,0,Math.PI*2); ctx.fill();
  ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(92,120,16,0,Math.PI*2); ctx.fill();
  ctx.beginPath(); ctx.arc(164,120,16,0,Math.PI*2); ctx.fill();
  ctx.strokeStyle = '#222'; ctx.lineWidth = 10; ctx.lineCap='round';
  ctx.beginPath(); ctx.arc(128,150,45,0,Math.PI); ctx.stroke();
  return new THREE.CanvasTexture(c);
}

function buildDNA(){
  dnaGroup = new THREE.Group();
  dnaGroup.visible = false;
  scene.add(dnaGroup);

  const radius = 0.95, height = 7.0, turns = 3.0;
  const backboneCurveA = new THREE.Curve();
  backboneCurveA.getPoint = (t)=>{
    const y = -height/2 + t*height;
    const a = t*turns*Math.PI*2;
    return new THREE.Vector3(Math.cos(a)*radius, y, Math.sin(a)*radius);
  };
  const backboneCurveB = new THREE.Curve();
  backboneCurveB.getPoint = (t)=>{
    const y = -height/2 + t*height;
    const a = t*turns*Math.PI*2 + Math.PI;
    return new THREE.Vector3(Math.cos(a)*radius, y, Math.sin(a)*radius);
  };

  const tubeMatA = new THREE.MeshToonMaterial({ color: 0xff607b, gradientMap: makeGradientMapTexture([[0,'#7d2032'],[1,'#ffc1cc']]) });
  const tubeMatB = new THREE.MeshToonMaterial({ color: 0x5ec2ff, gradientMap: makeGradientMapTexture([[0,'#1b4d7a'],[1,'#c6e8ff']]) });
  const tubeA = new THREE.Mesh(new THREE.TubeGeometry(backboneCurveA, 240, 0.08, 12, false), tubeMatA);
  const tubeB = new THREE.Mesh(new THREE.TubeGeometry(backboneCurveB, 240, 0.08, 12, false), tubeMatB);
  dnaGroup.add(tubeA, tubeB);

  const rungMat = new THREE.MeshToonMaterial({ color: 0xfff39a, gradientMap: makeGradientMapTexture([[0,'#7a6e1b'],[1,'#fff4a8']]) });
  const rungs = new THREE.Group();
  for(let i=0;i<=48;i++){
    const t = i/48;
    const y = -height/2 + t*height;
    const a = t*turns*Math.PI*2;
    const rung = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.1, 0.14), rungMat.clone());
    rung.position.set(0, y, 0);
    rung.rotation.y = a/2;
    rung.userData.breakable = (i%3===0);
    rungs.add(rung);
  }
  dnaGroup.add(rungs);
  dnaGroup.position.set(-1, -3.0, 0.4);
}

function buildPlant(){
  plantGroup = new THREE.Group();
  plantGroup.visible = false;
  scene.add(plantGroup);

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 4, 20),
    new THREE.MeshToonMaterial({ color: 0x2faa57, gradientMap: makeGradientMapTexture([[0,'#175c34'],[1,'#9df2b8']]) }));
  stem.position.set(8, -4, 0);
  plantGroup.add(stem);

  const leaf = new THREE.Mesh(new THREE.SphereGeometry(1.3, 32, 32, 0, Math.PI),
    new THREE.MeshToonMaterial({ color: 0x40e38f, gradientMap: makeGradientMapTexture([[0,'#1d6f4c'],[1,'#b4ffd8']]) }));
  leaf.scale.set(1.7, 0.6, 1.2);
  leaf.position.set(8.9, -2.3, 0.2);
  plantGroup.add(leaf);
}

function buildFish(){
  fishGroup = new THREE.Group();
  fishGroup.visible = false;
  scene.add(fishGroup);

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(1.2, 1.8, 10, 18),
    new THREE.MeshToonMaterial({ color: 0x57a0ff, gradientMap: makeGradientMapTexture([[0,'#1f4f9b'],[1,'#b6d6ff']]) }));
  body.position.set(0, -1.5, -6);
  fishGroup.add(body);

  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.2, 18),
    new THREE.MeshToonMaterial({ color: 0x3b7be0, gradientMap: makeGradientMapTexture([[0,'#1a376e'],[1,'#a9c2ff']]) }));
  tail.rotation.z = Math.PI/2;
  tail.position.set(-1.7, -1.5, -6);
  fishGroup.add(tail);
}

function createUVBeams(){
  uvBeams.forEach(b => scene.remove(b));
  uvBeams = [];
  for(let i=0;i<12;i++){
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3((Math.random()-0.5)*2, 7+Math.random()*3, (Math.random()-0.5)*2),
      new THREE.Vector3((Math.random()-0.5)*3, 3+Math.random()*2, (Math.random()-0.5)*3),
      new THREE.Vector3((Math.random()-0.5)*6, -1, (Math.random()-0.5)*4)
    ]);
    const geo = new THREE.TubeGeometry(curve, 64, 0.06, 16, false);
    const mat = new THREE.MeshBasicMaterial({ color: 0xbb99ff });
    const tube = new THREE.Mesh(geo, mat);
    scene.add(tube);
    uvBeams.push(tube);
  }
}

function setupStages(){
  stages[0] = ()=>{ camera.position.set(0,0,32); };
  stages[1] = ()=>{ createUVBeams(); tweenCam({ x:0, y:2, z:18 }, 1.3); ozoneShell.material.opacity = 0.32; bloom.strength = 0.9; };
  stages[2] = ()=>{ groundGroup.visible = true; tweenCam({ x:-6, y:-1.2, z:11 }, 1.2); };
  stages[3] = ()=>{ dnaGroup.visible = true; tweenCam({ x:-1, y:-3.0, z:6.5 }, 1.2); triggerDNADamage(); };
  stages[4] = ()=>{ flash(); };
  stages[5] = ()=>{ plantGroup.visible = true; tweenCam({ x:8, y:-1.2, z:10 }, 1.1); };
  stages[6] = ()=>{ fishGroup.visible = true; tweenCam({ x:0, y:-0.6, z:9 }, 1.1); };
  stages[7] = ()=>{ showQuiz(); };
}
const stages = [];

function tweenCam(target, dur=1.0){
  const start = camera.position.clone();
  const t0 = performance.now();
  function step(){
    const t = (performance.now()-t0)/(dur*1000);
    const s = t<1 ? (1- Math.cos(Math.PI*t)) / 2 : 1;
    camera.position.set(start.x+(target.x-start.x)*s, start.y+(target.y-start.y)*s, start.z+(target.z-start.z)*s);
    if(t<1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

function onClick(){
  if(stage < stages.length-1){
    stage++; stages[stage](); setCaption(stage);
    if(stage === stages.length-1){ $('hint').textContent = "" }
  }
}

function triggerDNADamage(){
  const rungsGroup = dnaGroup.children.find(ch => ch.type==="Group");
  rungsGroup.children.forEach((r)=>{
    if(r.userData.breakable){ r.material.opacity = 0.35; r.scale.x = 0.1; }
  });
  flash();
}

function flash(){
  document.body.style.filter = 'brightness(1.6) saturate(1.2)';
  setTimeout(()=> document.body.style.filter = '', 120);
}

function addO3Molecule(){
  const cluster = new THREE.Group();
  const mat = new THREE.MeshToonMaterial({ color: 0x78b7ff, gradientMap: makeGradientMapTexture([[0,'#1b3c7a'],[1,'#cbe1ff']]) });
  for(let i=0;i<3;i++){
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.18, 18, 18), mat);
    s.position.set(Math.random()*0.4-0.2, Math.random()*0.4-0.2, Math.random()*0.4-0.2);
    cluster.add(s);
  }
  const R = 6.6, u=Math.random(), v=Math.random();
  const theta = 2*Math.PI*u, phi = Math.acos(2*v-1);
  cluster.position.set(R*Math.sin(phi)*Math.cos(theta), R*Math.cos(phi), R*Math.sin(phi)*Math.sin(theta));
  ozoneShell.add(cluster);
  o3Molecules.push(cluster);
}

function showQuiz(){
  const quiz = $('quiz');
  quiz.classList.remove('hidden');
  $('hint').textContent = "";
  quizIndex = 0;
  renderQuizQ();
}

function renderQuizQ(){
  const q = quizData[quizIndex];
  $('question').textContent = q.q;
  const choices = $('choices');
  choices.innerHTML = "";
  q.choices.forEach((c, idx)=>{
    const div = document.createElement('div');
    div.className = 'choice'; div.textContent = c;
    div.onclick = ()=> handleChoice(idx);
    choices.appendChild(div);
  });
  $('progress').textContent = `Question ${quizIndex+1} of ${quizData.length}`;
}

function handleChoice(idx){
  const q = quizData[quizIndex];
  const choiceDivs = Array.from($('choices').children);
  choiceDivs.forEach((div,i)=>{
    if(i===q.correct) div.classList.add('correct');
    if(i===idx && i!==q.correct) div.classList.add('wrong');
    div.onclick = null;
  });
  if(idx===q.correct) addO3Molecule(); else shake(document.getElementById('quiz-card'));
  setTimeout(()=>{ quizIndex++; if(quizIndex<quizData.length) renderQuizQ(); else endQuiz(); }, 650);
}

function endQuiz(){
  $('quiz').classList.add('hidden');
  $('caption').textContent = "Great job! Your correct answers restored O₃ clusters and strengthened the shield. Add more questions and scenes anytime.";
  tweenCam({x:0,y:0,z:28}, 1.6);
  ozoneShell.material.opacity = 0.5;
  bloom.strength = 1.1;
}

function shake(el){
  const base = el.style.transform || '';
  let i=0; const id=setInterval(()=>{ el.style.transform = `translateX(${(i%2?-6:6)}px)`; i++; if(i>6){clearInterval(id); el.style.transform = base;} }, 40);
}

function onResize(){
  camera.aspect = window.innerWidth/window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
}

function animate(){
  requestAnimationFrame(animate);
  const t = clock.getElapsedTime();
  if(earth) earth.rotation.y += 0.0016;
  if(ozoneShell) ozoneShell.rotation.y -= 0.001;
  if(clouds){ clouds.rotation.z += 0.0008; clouds.material.opacity = 0.25 + 0.05*Math.sin(t*0.7); }
  composer.render();
}

window.addEventListener('DOMContentLoaded', init);
