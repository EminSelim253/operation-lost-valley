import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.161.0/build/three.module.js";

const $=s=>document.querySelector(s), scene=new THREE.Scene();
scene.background=new THREE.Color(0x9aa69b); scene.fog=new THREE.FogExp2(0x9aa69b,.0068);
const camera=new THREE.PerspectiveCamera(72,innerWidth/innerHeight,.1,500);
const renderer=new THREE.WebGLRenderer({antialias:false,powerPreference:"high-performance"});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.setSize(innerWidth,innerHeight);renderer.outputColorSpace=THREE.SRGBColorSpace;$("#game").appendChild(renderer.domElement);
scene.add(new THREE.HemisphereLight(0xe0eadf,0x46513d,1.8));
const sun=new THREE.DirectionalLight(0xffe2b8,2.1);sun.position.set(-50,90,35);scene.add(sun);
const mats={grass:new THREE.MeshStandardMaterial({color:0x667b55,roughness:1}),rock:new THREE.MeshStandardMaterial({color:0x73796d,roughness:1}),wood:new THREE.MeshStandardMaterial({color:0x554333}),pine:new THREE.MeshStandardMaterial({color:0x294331}),roof:new THREE.MeshStandardMaterial({color:0x4b5148}),wall:new THREE.MeshStandardMaterial({color:0x85816d}),player:new THREE.MeshStandardMaterial({color:0x8a815f}),enemy:new THREE.MeshStandardMaterial({color:0x4a3d37}),glow:new THREE.MeshBasicMaterial({color:0xe5c57f})};
const ground=new THREE.Mesh(new THREE.PlaneGeometry(320,320),mats.grass);ground.rotation.x=-Math.PI/2;ground.position.y=-.2;scene.add(ground);
function box(x,y,z,w,h,d,material,ry=0){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);m.position.set(x,y,z);m.rotation.y=ry;scene.add(m);return m}
function cone(x,y,z,r,h,material){const m=new THREE.Mesh(new THREE.ConeGeometry(r,h,7),material);m.position.set(x,y,z);scene.add(m);return m}
function ridge(x,z,sx,sy,sz){const m=new THREE.Mesh(new THREE.ConeGeometry(1,1,7),new THREE.MeshStandardMaterial({color:0x64715e,roughness:1}));m.position.set(x,sy/2-.2,z);m.scale.set(sx,sy,sz);m.rotation.y=.4;scene.add(m)}
for(let i=0;i<22;i++){let a=i/22*Math.PI*2;ridge(Math.cos(a)*145,Math.sin(a)*145,25,38+Math.random()*30,28)}
// Valley pine forest with a clear central route.
for(let i=0;i<190;i++){let x=(Math.random()-.5)*270,z=(Math.random()-.5)*270;if(Math.abs(x)<23&&z>-38&&z<25)continue;box(x,1,z,.45,2,.45,mats.wood);cone(x,4,z,2.1,6,mats.pine);}
// Small checkpoint and abandoned mountain village.
box(0,1.6,-16,12,3.2,9,mats.wall);box(0,3.35,-16,13,.45,10,mats.roof);box(0,1,-20.6,1.2,2,.12,mats.wood);
for(let i=0;i<18;i++){let x=28+(i%6)*9+(Math.random()*2),z=-32+Math.floor(i/6)*12;let w=5+Math.random()*2;box(x,1.7,z,w,3.4,6,mats.wall,Math.random()*.18);box(x,3.55,z,w+1,.45,6.8,mats.roof,Math.random()*.18);box(x,1,z-3.05,1,2,.1,mats.wood)}
// Road ribbon and landmarks.
const road=new THREE.Mesh(new THREE.PlaneGeometry(9,155),new THREE.MeshStandardMaterial({color:0x55564c,roughness:1}));road.rotation.x=-Math.PI/2;road.position.set(4,-.08,36);scene.add(road);
for(let i=0;i<12;i++){const b=box(-11,1.4,12+i*8,3,2.8,3,mats.rock);b.rotation.set(Math.random()*.2,Math.random()*2,Math.random()*.2)}
// Team player avatar.
function makeCharacter(material){const g=new THREE.Group();let body=new THREE.Mesh(new THREE.CapsuleGeometry(.42,.88,4,7),material);body.position.y=1.05;g.add(body);let head=new THREE.Mesh(new THREE.SphereGeometry(.24,10,8),new THREE.MeshStandardMaterial({color:0xb7a58d}));head.position.y=1.78;g.add(head);scene.add(g);return g}
const me=makeCharacter(mats.player), remotes=new Map();
const state={x:0,z:4,yaw:0,pitch:0,hp:100,selected:"Piyade",joined:false,view:"tps",room:"VALLEY-01",id:null};
const stats={"Piyade":{speed:8,hp:100,rate:0.35},"Keskin Nişancı":{speed:7,hp:90,rate:0.8},"Tanksavar":{speed:6.5,hp:115,rate:1.1},"Helikopter Pilotu":{speed:8,hp:95,rate:0.5},"Uçaksavar":{speed:7,hp:100,rate:0.6}};
const enemies=[];
for(let i=0;i<12;i++){const e=makeCharacter(mats.enemy);e.position.set(34+(i%4)*7,0,10+Math.floor(i/4)*12);enemies.push({mesh:e,hp:3,alive:true,phase:Math.random()*6})}
const pickupPositions=[[-5,5],[10,22],[48,3],[56,28]];
const pickups=pickupPositions.map(([x,z])=>{let m=new THREE.Mesh(new THREE.OctahedronGeometry(.7),mats.glow);m.position.set(x,.9,z);scene.add(m);return {mesh:m,x,z,active:true}});
let socket=null, last=performance.now(),sendAcc=0,shotCooldown=0, toastTimer=0;
function toast(t){$("#toast").textContent=t;toastTimer=2}
function countPlayers(){ $("#playerCount").textContent=`EKİP ${remotes.size+1}/5`; }
function remotePlayer(p){if(p.id===state.id)return;let g=remotes.get(p.id);if(!g){g=makeCharacter(new THREE.MeshStandardMaterial({color:0x667d70}));remotes.set(p.id,g)}g.position.set(p.x,0,p.z);g.rotation.y=p.yaw||0;countPlayers()}
function connect(){
 state.room=$("#room").value.trim().toUpperCase()||"VALLEY-01";history.replaceState(null,"",`${location.pathname}?room=${encodeURIComponent(state.room)}`);state.selected=$(".class.active").dataset.class;
 const wsUrl=(location.protocol==="https:"?"wss://":"ws://")+location.host+"/room/"+encodeURIComponent(state.room);
 socket=new WebSocket(wsUrl);$("#net").textContent="SUNUCUYA BAĞLANIYOR";$("#error").textContent="";
 socket.onopen=()=>{state.joined=true;$("#menu").style.display="none";$("#hud").classList.remove("hidden");$("#roomLabel").textContent="ODA "+state.room;$("#classLabel").textContent=state.selected.toUpperCase();$("#net").textContent="BAĞLI";toast("KARAKOLA HOŞ GELDİN");};
 socket.onmessage=e=>{let m;try{m=JSON.parse(e.data)}catch{return}
 if(m.type==="welcome"){state.id=m.id;(m.players||[]).forEach(remotePlayer)}
 if(m.type==="full"){state.joined=false;$("#error").textContent=m.message;$("#menu").style.display="grid";$("#hud").classList.add("hidden")}
 if(m.type==="state")remotePlayer(m.player);
 if(m.type==="playerJoined")remotePlayer(m.player);
 if(m.type==="playerLeft"){let g=remotes.get(m.id);if(g)scene.remove(g);remotes.delete(m.id);countPlayers()}
 };
 socket.onerror=()=>{$("#error").textContent="Sunucu bağlantısı kurulamadı. Yayınlanmış oda sunucusu gerekli.";$("#net").textContent="BAĞLANTI HATASI"};
 socket.onclose=()=>{if(state.joined){state.joined=false;$("#net").textContent="BAĞLANTI KESİLDİ";toast("SUNUCU BAĞLANTISI KESİLDİ")}};
}
$(".class").addEventListener;document.querySelectorAll(".class").forEach(b=>b.onclick=()=>{document.querySelectorAll(".class").forEach(x=>x.classList.remove("active"));b.classList.add("active");state.selected=b.dataset.class});
$("#randomRoom").onclick=()=>$("#room").value="VALLEY-"+Math.floor(1000+Math.random()*9000);
const roomFromUrl=new URLSearchParams(location.search).get("room");if(roomFromUrl&&/^[A-Z0-9-]{3,20}$/i.test(roomFromUrl))$("#room").value=roomFromUrl.toUpperCase();
$("#invite").onclick=async()=>{const room=$("#room").value.trim().toUpperCase()||"VALLEY-01";const url=`${location.origin}${location.pathname}?room=${encodeURIComponent(room)}`;try{await navigator.clipboard.writeText(url);$("#error").textContent="Davet bağlantısı kopyalandı. Arkadaşına gönder."}catch{$("#error").textContent=url}};
$("#join").onclick=connect;
const keys={};addEventListener("keydown",e=>{keys[e.key.toLowerCase()]=true;if(e.key.toLowerCase()==="v")toggleView();if(e.key.toLowerCase()==="e")interact()});addEventListener("keyup",e=>keys[e.key.toLowerCase()]=false);
function toggleView(){state.view=state.view==="tps"?"fps":"tps";$("#cameraBtn").textContent=state.view==="tps"?"FPS / TPS":"TPS / FPS"}
$("#cameraBtn").onclick=toggleView;
let joy={x:0,y:0},dragId=null,lookTouch=null;
const stick=$("#stick"),knob=$("#knob");
stick.addEventListener("pointerdown",e=>{stick.setPointerCapture(e.pointerId);dragId=e.pointerId;moveStick(e)});
stick.addEventListener("pointermove",e=>{if(dragId===e.pointerId)moveStick(e)});
function moveStick(e){let r=stick.getBoundingClientRect(),dx=e.clientX-r.left-r.width/2,dy=e.clientY-r.top-r.height/2,l=Math.max(1,Math.hypot(dx,dy)),k=Math.min(1,43/l);joy={x:dx/43*k,y:dy/43*k};knob.style.transform=`translate(${joy.x*35}px,${joy.y*35}px)`}
function resetStick(){dragId=null;joy={x:0,y:0};knob.style.transform="translate(0,0)"}stick.addEventListener("pointerup",resetStick);stick.addEventListener("pointercancel",resetStick);
renderer.domElement.addEventListener("pointerdown",e=>{if(e.pointerType==="touch")lookTouch={x:e.clientX,y:e.clientY};else if(e.button===0&&state.joined)shoot()});
renderer.domElement.addEventListener("pointermove",e=>{if(e.pointerType==="touch"&&lookTouch&&e.buttons){state.yaw-=(e.clientX-lookTouch.x)*.004;state.pitch=Math.max(-.5,Math.min(.5,state.pitch-(e.clientY-lookTouch.y)*.003));lookTouch={x:e.clientX,y:e.clientY}}});
renderer.domElement.addEventListener("pointerup",()=>lookTouch=null);
$("#fire").addEventListener("pointerdown",e=>{e.preventDefault();shoot()});
function shoot(){if(!state.joined||shotCooldown>0)return;shotCooldown=stats[state.selected].rate;const origin=new THREE.Vector3(state.x,1.5,state.z);const dir=new THREE.Vector3(Math.sin(state.yaw),0,-Math.cos(state.yaw));const ray=new THREE.Raycaster(origin,dir,0,55);const targets=enemies.filter(e=>e.alive).map(e=>e.mesh.children[0]);const hit=ray.intersectObjects(targets,false)[0];if(hit){let enemy=enemies.find(e=>e.mesh===hit.object.parent);if(enemy){enemy.hp--;if(enemy.hp<=0){enemy.alive=false;scene.remove(enemy.mesh);toast("TEHDİT ETKİSİZ HALE GETİRİLDİ")}}}else toast("ATIŞ");}
function interact(){let nearest=pickups.find(p=>p.active&&Math.hypot(p.x-state.x,p.z-state.z)<3);if(nearest){nearest.active=false;scene.remove(nearest.mesh);state.hp=Math.min(100,state.hp+25);toast("SAĞLIK DESTEĞİ ALINDI")}else toast("ETKİLEŞİM NOKTASINA YAKLAŞ")}
$("#interact").onclick=interact;
function update(dt){
 if(!state.joined)return;
 const forward=(keys.w||keys.arrowup?1:0)-(keys.s||keys.arrowdown?1:0)-joy.y,side=(keys.d||keys.arrowright?1:0)-(keys.a||keys.arrowleft?1:0)+joy.x,len=Math.hypot(forward,side)||1,speed=stats[state.selected].speed;
 state.x+=((Math.sin(state.yaw)*forward/len)+(Math.cos(state.yaw)*side/len))*speed*dt;
 state.z+=((-Math.cos(state.yaw)*forward/len)+(Math.sin(state.yaw)*side/len))*speed*dt;
 state.x=THREE.MathUtils.clamp(state.x,-145,145);state.z=THREE.MathUtils.clamp(state.z,-145,145);
 me.position.set(state.x,0,state.z);me.rotation.y=state.yaw;
 for(const e of enemies){if(!e.alive)continue;let dx=state.x-e.mesh.position.x,dz=state.z-e.mesh.position.z,d=Math.hypot(dx,dz);if(d<25&&d>4){e.mesh.position.x+=dx/d*dt*1.1;e.mesh.position.z+=dz/d*dt*1.1}e.mesh.rotation.y=Math.atan2(dx,dz)}
 pickups.forEach(p=>{if(p.active){p.mesh.rotation.y+=dt;p.mesh.position.y=.9+Math.sin(performance.now()*.002+p.x)*.15}});
 shotCooldown=Math.max(0,shotCooldown-dt);sendAcc+=dt;
 if(sendAcc>.08&&socket?.readyState===1){socket.send(JSON.stringify({type:"state",x:state.x,z:state.z,yaw:state.yaw,className:state.selected,hp:state.hp,vehicle:"none"}));sendAcc=0}
 $("#hpBar").style.width=state.hp+"%";$("#hpText").textContent=Math.round(state.hp)+" HP";
}
function frame(now){requestAnimationFrame(frame);let dt=Math.min((now-last)/1000,.04);last=now;update(dt);
 if(state.view==="tps"){let target=new THREE.Vector3(state.x,1.25,state.z),off=new THREE.Vector3(Math.sin(state.yaw)*5,2.5,Math.cos(state.yaw)*5);camera.position.copy(target).add(off);camera.lookAt(target)}
 else{camera.position.set(state.x,1.65,state.z);camera.rotation.set(state.pitch,state.yaw,0,"YXZ")}
 if(toastTimer>0){toastTimer-=dt;if(toastTimer<=0)$("#toast").textContent=""}
 renderer.render(scene,camera)}
requestAnimationFrame(frame);
addEventListener("resize",()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.5))});
