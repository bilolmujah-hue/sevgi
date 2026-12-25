import * as T from 'three';
import {Yigma,skameyka,fonar} from '../world/city/jihoz.js';

// Ko‘rinish 5-qavat uchun. Hovli bitta statik geometriya, daraxt va transport nusxalanadi.
export function courtyard(parent){
  const root=new T.Group();
  parent.add(root);
  let seed=193;
  const random=()=>((seed=seed*16807%2147483647)/2147483647);
  const yard=new Yigma();
  const box=(x,y,z,w,h,d,c,rz=0)=>yard.quti('stone',[x,y,z],[w,h,d],c,{rz});
  const pebble=(x,y,z,w,h,d,c)=>yard.qosh('stone',new T.IcosahedronGeometry(1,1).scale(w,h,d).translate(x,y,z),c);
  const model=(map,x,z,angle)=>{
    for(const piece of map.values())yard.qosh('stone',piece.clone().rotateY(angle).translate(x,0,z));
  };
  box(39,-.19,-3,40,.21,104,'#87a766');
  box(60,-.15,-3,11,.18,166,'#60676a');
  for(let i=-80;i<80;i+=6)box(60,-.042,i,.15,.02,2.65,'#eee9c9');
  for(const x of [53.15,66.85])box(x,-.095,-3,2.75,.16,166,'#dbcfb2');
  for(const x of [28,46])box(x,-.06,-3,2.25,.12,104,'#e8d8b6');
  for(const z of [-32,-14,5,22,37])box(36,-.04,z,33,.12,2.25,'#dfcaac');
  for(const z of [-24,-11,2,19,33]){
    model(skameyka(),29.75,z,1.57);
    model(skameyka(),44.35,z,-1.57);
    for(const x of [31,43,52]){
      model(fonar(),x,z,0);
      yard.qosh('light',new T.IcosahedronGeometry(.16,1).translate(x,3.76,z),'#ffd090');
    }
  }
  // Maydoncha, sirpanchiq, ikkita arg‘imchoq va qumloq.
  box(37,.03,-4,11,.09,12,'#ce9070');
  box(35,1.54,-6,2.1,.21,2.1,'#399eae');
  for(const x of [34.12,35.88])for(const z of [-6.88,-5.12])box(x,1.52,z,.13,3.04,.13,'#f0c044');
  yard.qosh('stone',new T.ConeGeometry(1.94,1.12,4).rotateY(Math.PI/4).translate(35,3.56,-6),'#118e9b');
  box(37.52,.89,-6,3.52,.13,1,'#ffc84c',-.48);
  for(const z of [-6.5,-5.5])box(37.52,.99,z,3.52,.26,.09,'#da5821',-.48);
  for(const x of [34,38]){
    for(const z of [-1.65,-.35])box(x,1.29,z,.1,2.6,.1,'#248eab');
    for(const dz of [-.36,.36])box(x+(x===34?1:-1)+dz,1.56,-1,.035,2,.035,'#393d4a');
    box(x+(x===34?1:-1),.57,-1,.85,.13,.52,'#e9bd47');
  }
  box(36,2.58,-1,4.25,.13,.16,'#e6b24c');
  for(const z of [-18,9,23])for(const x of [31,43]){
    for(let n=0;n<65;n++)pebble(x+random()*2,.18,z+random()*2,.12,.17,.12,['#e17d73','#d34457','#fffcef','#e3bb36'][n%4]);
  }
  const mat=new T.MeshBasicMaterial({vertexColors:true});
  const lights=new T.MeshBasicMaterial({vertexColors:true});
  for(const [key,g] of yard.tayyor())root.add(new T.Mesh(g,key==='light'?lights:mat));
  const tree=new Yigma();
  const v=(...a)=>new T.Vector3(...a);
  tree.truba('t',[v(0,0,0),v(.11,1.7,.15),v(0,3,0),v(.16,5,.1)],.155,'#887055',6);
  for(let i=0;i<11;i++){
    const a=i*2.4, r=1.3+random()*.84;
    const x=Math.sin(a)*r,z=Math.cos(a)*r,h=4+i*.27;
    tree.truba('t',[v(0,h*.5,0),v(x*.7,h*.8,z*.7),v(x,h,z)],.061,'#827351',4,5);
    for(let j=0;j<115;j++){
      const u=random()*6.283,d=random()*1.65;
      const g=new T.PlaneGeometry(.43+random()*.28,.34+random()*.23);
      g.rotateX(.3+random()*2.1).rotateY(u+random()).translate(x+Math.sin(u)*d,h+random()*1.84-d*.43,z+Math.cos(u)*d);
      tree.qosh('t',g,new T.Color().setHSL(.19+random()*.1,.45+random()*.23,.21+random()*.25));
    }
  }
  const leaves=document.createElement('canvas');
  leaves.width=leaves.height=128;
  const paint=leaves.getContext('2d');
  paint.fillStyle='#fff';
  for(let i=0;i<35;i++){
    const x=random()*106+11,y=random()*106+11;
    paint.beginPath();
    paint.ellipse(x,y,7,14,random()*Math.PI,0,Math.PI*2);
    paint.fill();
  }
  const leafMat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,map:new T.CanvasTexture(leaves),alphaTest:.36});
  leafMat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <alphatest_fragment>','if(vColor.g>vColor.r && diffuseColor.a<.36)discard;');
  };
  const trees=new T.InstancedMesh(tree.tayyor().get('t'),leafMat,44);
  const pose=new T.Object3D();
  for(let i=0;i<44;i++){
    const x=[24,32,49,71][i%4]+random()*1.5;
    let z=Math.floor(i/4)*9-47+random()*3;
    if(x<34 && z>-12 && z<5)z=z<0?z-9:z+10;
    pose.position.set(x,0,z);
    pose.rotation.y=i*2.17;
    pose.scale.setScalar(.64+random()*.49);
    pose.updateMatrix();
    trees.setMatrixAt(i,pose.matrix);
  }
  root.add(trees);
  const car=new Yigma();
  car.quti('car',[0,.56,0],[1.79,.63,4.25],'#ededeb');
  car.quti('car',[0,1.08,-.09],[1.56,.53,2.53],'#4c636e');
  car.quti('car',[0,1.37,-.09],[1.59,.08,2.56],'#e4e7e8');
  for(const s of [-1,1]){
    for(const z of [-1.35,1.35])car.qosh('car',new T.CylinderGeometry(.34,.34,.18,12).rotateZ(Math.PI/2).translate(s*.86,.35,z),'#282a2c');
    for(const end of [-1,1])car.quti('lamp',[s*.58,.68,2.134*end],[.48,.18,.04],end>0?'#fff7ca':'#ff3838');
  }
  const batch=(g,m,n)=>{const mesh=new T.InstancedMesh(g,m,n);mesh.frustumCulled=false;root.add(mesh);return mesh};
  const cars=[...car.tayyor()].map(([key,g])=>batch(g,key==='lamp'?lights:mat,13));
  const walker=new Yigma();
  walker.qosh('w',new T.SphereGeometry(.15,6,5).translate(0,1.58,0),'#b6876c');
  walker.qosh('w',new T.CapsuleGeometry(.22,.34,3,6).translate(0,1.09,0),'#dcbb96');
  for(const s of [-1,1])walker.quti('w',[s*.11,.42,s*.125],[.14,.84,.18],'#344765');
  const people=batch(walker.tayyor().get('w'),mat,9);
  for(let i=0;i<13;i++)cars[0].setColorAt(i,new T.Color(['#fffdfb','#456085','#e2dddc','#9b4b51','#eaefed'][i%5]));
  let previous=-1;
  return (night)=>{
    const t=performance.now()*.001;
    if(t-previous<1/24)return;
    previous=t;
    mat.color.setScalar(.66-.53*night);
    leafMat.color.setScalar(.41-.31*night);
    lights.color.setScalar(1+night*2);
    pose.scale.setScalar(1);
    for(let i=0;i<13;i++){
      const s=i%2?1:-1;
      pose.position.set(i<8?60+s*2.31:49.4,0,i<8?s*((i*19+t*9)%146-73):i*3.4-22);
      pose.rotation.y=i<8?(s>0?0:Math.PI):Math.PI/2;
      pose.updateMatrix();
      for(const mesh of cars)mesh.setMatrixAt(i,pose.matrix);
    }
    for(let i=0;i<9;i++){
      pose.position.set(i<4?53:46,.034*Math.abs(Math.sin(t*5+i)),(i*12+t*1.24)%94*(i%2?-1:1)+(i%2?46:-46));
      pose.rotation.y=i%2?0:Math.PI;
      pose.updateMatrix();
      people.setMatrixAt(i,pose.matrix);
    }
    for(const mesh of [...cars,people])mesh.instanceMatrix.needsUpdate=true;
  };
}
