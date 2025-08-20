
export function startGame(THREE, OrbitControls, GLTFLoader){
  // minimal game: scene, camera, renderer, load models, spawn cars incl ambulance, simple controls
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x071018);
  const camera = new THREE.PerspectiveCamera(60, innerWidth/innerHeight, 0.1, 2000);
  camera.position.set(0,45,80);
  const renderer = new THREE.WebGLRenderer({antialias:true});
  renderer.setSize(innerWidth, innerHeight);
  document.body.appendChild(renderer.domElement);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.target.set(0,0,0);

  const hemi = new THREE.HemisphereLight(0xbdd3ff, 0x081018, 0.6); scene.add(hemi);
  const dir = new THREE.DirectionalLight(0xffffff, 0.8); dir.position.set(40,80,30); scene.add(dir);

  // ground
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1200,1200), new THREE.MeshStandardMaterial({color:0x08313a}));
  ground.rotation.x = -Math.PI/2; scene.add(ground);

  // player object
  const player = { obj:new THREE.Group(), inVehicle:null, money:200, role:'civil' };
  const pbody = new THREE.Mesh(new THREE.BoxGeometry(3,1.2,5), new THREE.MeshStandardMaterial({color:0x66d38f}));
  pbody.position.y = 0.6; player.obj.add(pbody); scene.add(player.obj);

  // models
  const loader = new GLTFLoader();
  const models = {};
  loader.load('assets/models/car.glb', g=>{ models.car = g.scene; });
  loader.load('assets/models/ambulance.glb', g=>{ models.ambulance = g.scene; });
  loader.load('assets/models/person.glb', g=>{ models.person = g.scene; });
  loader.load('assets/models/building.glb', g=>{ models.building = g.scene; });

  // audio listener
  const listener = new THREE.AudioListener(); camera.add(listener);
  const audioLoader = new THREE.AudioLoader();
  const sounds = {};
  audioLoader.load('assets/sounds/siren_real.wav', b=>{ sounds.siren = b; });
  audioLoader.load('assets/sounds/engine_real.wav', b=>{ sounds.engine = b; });
  audioLoader.load('assets/sounds/horn.wav', b=>{ sounds.horn = b; });
  audioLoader.load('assets/sounds/stop.wav', b=>{ sounds.stop = b; });

  // cars array
  const cars = [];

  function addCar(x,z,role){
    // placeholder box then replace with model
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.2,1,4.2), new THREE.MeshStandardMaterial({color:0xa0b3c9}));
    body.position.y = 0.6; g.add(body);
    g.position.set(x,0.6,z);
    scene.add(g);
    const car = { obj:g, role:role||null, speed:2+Math.random()*3, stolen:false, fleeing:false };
    cars.push(car);
    // after small delay, replace with glb if available
    setTimeout(()=>{
      try{
        if(role==='medic' && models.ambulance){ const repl = models.ambulance.clone(true); repl.position.copy(g.position); scene.add(repl); scene.remove(g); car.obj = repl; }
        else if(models.car){ const repl = models.car.clone(true); repl.position.copy(g.position); scene.add(repl); scene.remove(g); car.obj = repl; }
        // attach engine sound
        if(sounds.engine){
          const pa = new THREE.PositionalAudio(listener);
          pa.setBuffer(sounds.engine); pa.setRefDistance(30); pa.setLoop(true); pa.setVolume(0.25); car.obj.add(pa); try{ pa.play(); }catch(e){} car.engineAudio = pa;
        }
      }catch(e){ console.warn('replace glb err', e); }
    }, 300);
    return car;
  }

  // spawn sample cars incl ambulance
  for(let i=0;i<20;i++){ addCar(-200 + Math.random()*400, -200 + Math.random()*400, null); }
  // spawn some ambulance and police
  addCar(-100,-120,'medic');
  addCar(120,-80,'medic');
  addCar(60,100,'police');
  addCar(-160,80,'police');

  // simple minimap draw
  const mini = document.createElement('canvas'); mini.width=160; mini.height=160; mini.style.position='fixed'; mini.style.right='10px'; mini.style.top='90px'; mini.style.zIndex='35'; mini.style.borderRadius='8px'; mini.style.background='rgba(0,0,0,0.4)'; document.body.appendChild(mini);
  const mctx = mini.getContext('2d');
  function drawMini(){ mctx.fillStyle='#071018'; mctx.fillRect(0,0,160,160); // player at center
    mctx.fillStyle='#66d38f'; mctx.fillRect(78,78,4,4);
    cars.forEach(c=>{ const x = 80 + c.obj.position.x*0.12; const y = 80 - c.obj.position.z*0.12; mctx.fillStyle = c.role==='medic' ? '#ff6b39' : (c.role==='police'?'#2b6bff':'#9d9d9d'); mctx.fillRect(x-2,y-2,4,4); });
  }

  // input
  const keys = {};
  window.addEventListener('keydown', e=>{ keys[e.key.toLowerCase()]=true; if(e.key==='v'){ tryEnterVehicle(); } if(e.key==='e'){ stealNearestCar(); } });
  window.addEventListener('keyup', e=>{ keys[e.key.toLowerCase()]=false; });

  function stealNearestCar(){ // simple
    let best = null, bd=1e9;
    cars.forEach(c=>{ const d = player.obj.position.distanceTo(c.obj.position); if(d<bd){ bd=d; best=c; } });
    if(best && bd<6){ best.stolen = true; best.fleeing = true; player.money += 80; showToast('Auto ukradeno!'); }
    else showToast('Žádné auto nablízku');
  }

  function tryEnterVehicle(){ // find nearest police vehicle for demo, or any
    let best=null, bd=1e9;
    cars.forEach(c=>{ const d = player.obj.position.distanceTo(c.obj.position); if(d<bd){ bd=d; best=c; } });
    if(best && bd<4){ player.inVehicle = best; showToast('Nastoupil jsi do vozidla (' + (best.role||'civil') + ')'); // hide player obj under vehicle
      player.obj.visible = false;
      // if ambulance/police, show police controls in UI
      showPoliceControlsIfNeeded();
    } else showToast('Žádné vozidlo blízko');
  }

  // simple police controls UI
  const pcDiv = document.createElement('div'); pcDiv.style.position='fixed'; pcDiv.style.left='10px'; pcDiv.style.top='60px'; pcDiv.style.zIndex='50'; document.body.appendChild(pcDiv);
  function showPoliceControlsIfNeeded(){
    pcDiv.innerHTML='';
    if(player.inVehicle && player.inVehicle.role==='police'){
      const btnS = document.createElement('button'); btnS.textContent='Siréna ON/OFF'; btnS.onclick = ()=>{ toggleSiren(player.inVehicle); }; pcDiv.appendChild(btnS);
      const btnSpike = document.createElement('button'); btnSpike.textContent='Spike strip'; btnSpike.onclick = ()=>{ deploySpike(); }; pcDiv.appendChild(btnSpike);
      const btnArrest = document.createElement('button'); btnArrest.textContent='Zatknout'; btnArrest.onclick = ()=>{ arrestNearest(); }; pcDiv.appendChild(btnArrest);
    } else if(player.inVehicle && player.inVehicle.role==='medic'){
      const btnH = document.createElement('button'); btnH.textContent='Siren ambulance'; btnH.onclick = ()=>{ toggleSiren(player.inVehicle); }; pcDiv.appendChild(btnH);
    }
  }

  function toggleSiren(car){
    if(!car) return;
    if(!car.siren){ // attach positional audio
      if(sounds.siren){
        const s = new THREE.PositionalAudio(listener); s.setBuffer(sounds.siren); s.setRefDistance(20); s.setLoop(true); s.setVolume(0.6); car.obj.add(s); try{s.play();}catch(e){} car.siren = s;
      } else showToast('Siréna není načtena');
    } else { try{ car.siren.stop(); car.obj.remove(car.siren);}catch(e){} car.siren = null; }
  }

  function deploySpike(){
    if(!player.inVehicle) return;
    const pos = player.inVehicle.obj.position.clone(); pos.z += 6;
    const spike = new THREE.Mesh(new THREE.BoxGeometry(6,0.2,0.5), new THREE.MeshStandardMaterial({color:0x222222})); spike.position.copy(pos); scene.add(spike);
    // check collisions simple: if car crosses spike z near, stop it and play crash
    setTimeout(()=>{ // simple lifetime
      spike.parent && spike.parent.remove(spike);
    }, 20000);
  }

  function arrestNearest(){
    // find nearest stolen car
    let target=null, td=1e9;
    cars.forEach(c=>{ if(c.stolen){ const d = player.inVehicle.obj.position.distanceTo(c.obj.position); if(d<td){ td=d; target=c; } } });
    if(target && td<30){
      target.stolen=false; target.fleeing=false; showToast('Zatčen! Odvezen na stanici'); player.money += 100;
      // animate: move target to station (simple teleport)
      target.obj.position.set(-140,0.6,-140);
    } else showToast('Žádný zloděj v dosahu');
  }

  // toast helper
  const toast = document.getElementById('toast');
  function showToast(s){ toast.textContent = s; toast.style.opacity='1'; setTimeout(()=>toast.style.opacity='0',2000); }

  // update loop
  let last = performance.now();
  function loop(now){
    const dt = Math.min(0.05,(now-last)/1000); last=now;
    // update cars fleeing
    cars.forEach(c=>{
      if(c.fleeing){
        // simple flee: move forward along -z
        c.obj.position.z -= dt * 20;
      } else {
        c.obj.position.x += Math.sin(now*0.0005 + c.speed) * 0.2;
      }
    });
    // camera follow if in vehicle
    if(player.inVehicle){
      const target = player.inVehicle.obj.position.clone();
      controls.target.lerp(target, 0.12);
      camera.position.lerp(new THREE.Vector3(target.x- Math.sin(0)*30, 18, target.z+30), 0.08);
    } else {
      controls.target.lerp(player.obj.position, 0.12);
    }
    drawMini();
    controls.update();
    renderer.render(scene,camera);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  // window resize handling
  window.addEventListener('resize', ()=>{ camera.aspect = innerWidth/innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

  // expose some globals for debugging
  window.game = { scene, camera, cars, player, models, sounds };
}
