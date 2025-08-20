// script.module.js
// Exports startGame which receives library references to avoid bare imports
export async function startGame(lib){
  const THREE = lib.THREE;
  const OrbitControls = lib.OrbitControls;
  const GLTFLoader = lib.GLTFLoader;

  // Basic scene
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x071018);
  const camera = new THREE.PerspectiveCamera(60, innerWidth/innerHeight, 0.1, 2000);
  camera.position.set(0,45,80);
  const renderer = new THREE.WebGLRenderer({antialias:true});
  renderer.setSize(innerWidth, innerHeight);
  renderer.setPixelRatio(Math.min(2, devicePixelRatio||1));
  document.body.appendChild(renderer.domElement);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.target.set(0,0,0);

  // lights
  scene.add(new THREE.HemisphereLight(0xbdd3ff, 0x081018, 0.6));
  const dir = new THREE.DirectionalLight(0xffffff, 0.9);
  dir.position.set(40,80,30); scene.add(dir);

  // ground
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1600,1600), new THREE.MeshStandardMaterial({color:0x08313a}));
  ground.rotation.x = -Math.PI/2; scene.add(ground);

  // player
  const player = { obj: new THREE.Group(), role: 'civil' };
  const body = new THREE.Mesh(new THREE.BoxGeometry(3,1.2,5), new THREE.MeshStandardMaterial({color:0x66d38f}));
  body.position.y = 0.6; player.obj.add(body); scene.add(player.obj); player.obj.position.set(0,0.6,0);

  // simple HUD
  const moneyEl = document.createElement('div'); moneyEl.className='pill'; moneyEl.style.position='fixed'; moneyEl.style.left='10px'; moneyEl.style.bottom='10px'; moneyEl.style.zIndex='1000'; moneyEl.textContent='Penize: 0'; document.body.appendChild(moneyEl);

  // load models (car, ambulance) if present
  const loader = new GLTFLoader();
  const models = {};
  async function tryLoad(name, path){
    try{
      const res = await loader.loadAsync(path);
      models[name] = res.scene;
      console.log('Loaded', name);
    }catch(e){ console.warn('Model load failed', path, e); }
  }
  await tryLoad('car','assets/models/car.glb');
  await tryLoad('ambulance','assets/models/ambulance.glb');
  await tryLoad('person','assets/models/person.glb');

  // spawn a police car and ambulance for interaction
  const cars = [];
  function spawnVehicle(x,z,modelName,role,undercover=false){
    const g = new THREE.Group();
    let mesh;
    if(models[modelName]){
      mesh = models[modelName].clone();
      mesh.position.set(0,0,0);
      g.add(mesh);
    } else {
      const box = new THREE.Mesh(new THREE.BoxGeometry(3,1.2,5), new THREE.MeshStandardMaterial({color: role==='police'?0x2b6bff:0xff6b39}));
      box.position.y = 0.6; g.add(box);
    }
    g.position.set(x,0.6,z);
    scene.add(g);
    const obj = { obj:g, role: role, undercover: undercover, sirenOn:false };
    cars.push(obj);
    return obj;
  }

  spawnVehicle(-30, -30, 'car','police', true);
  spawnVehicle(40, -20, 'ambulance','medic', false);
  spawnVehicle(20, 60, 'car','civil', false);

  // basic raycaster to detect nearby vehicle for 'V' mount or E steal
  const ray = new THREE.Raycaster();
  function nearestVehicle(range=6){
    let best=null; let bd=1e9;
    for(const c of cars){
      const d = c.obj.position.distanceTo(player.obj.position);
      if(d<bd){ bd=d; best=c; }
    }
    if(bd<=range) return best;
    return null;
  }

  window.addEventListener('keydown', (e)=>{
    if(e.key.toLowerCase()==='v'){ // enter/exit vehicle (simplified)
      const v = nearestVehicle(6);
      if(v && v.role==='police'){
        player.role = 'police';
        showToast('Nastoupil jsi do policejního auta');
      } else if(v && v.role==='medic'){
        player.role = 'medic';
        showToast('Nastoupil jsi do sanitky');
      } else {
        player.role = 'civil';
        showToast('Není policejní/sanitní vozidlo nablízku');
      }
    }
    if(e.key.toLowerCase()==='e'){
      const v = nearestVehicle(6);
      if(v){
        showToast('Auto ukradeno (demo) +80$');
        moneyEl.textContent = 'Penize: ' + (Math.floor(Math.random()*500)+80);
      } else showToast('Žádné auto nablízku');
    }
  });

  // simple toast
  const toast = document.createElement('div'); toast.id='toast'; toast.style.position='fixed'; toast.style.left='50%'; toast.style.bottom='72px'; toast.style.transform='translateX(-50%)'; toast.className='pill'; toast.style.zIndex='1000'; document.body.appendChild(toast);
  function showToast(t){
    toast.textContent = t; toast.style.opacity='1';
    setTimeout(()=>toast.style.opacity='0',1600);
  }

  // animate lights for police vehicles when sirenOn true
  const clock = new THREE.Clock();
  function animate(){
    const dt = clock.getDelta();
    // rotate some vehicles for demo
    for(const c of cars){
      c.obj.rotation.y += dt*0.02;
      // simple siren visual - change color material if sirenOn
      if(c.sirenOn){
        c.obj.traverse((m)=>{ if(m.isMesh) m.material.emissive = new THREE.Color(0xff0000); });
      } else {
        c.obj.traverse((m)=>{ if(m.isMesh) m.material.emissive = new THREE.Color(0x000000); });
      }
    }
    controls.update();
    renderer.render(scene,camera);
    requestAnimationFrame(animate);
  }
  animate();

  // expose some for debugging
  window.game = { scene, camera, renderer, cars, player, models };

  return Promise.resolve(true);
}

export function startGame(THREE, OrbitControls, GLTFLoader) {
 
}
