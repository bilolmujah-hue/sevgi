import * as T from 'three';
import { materials, ceilingLamp, textPanel, windowPane } from './builder.js';
import { produce } from '../home/produce.js';
import plan from '../home/products.json' with {type:'json'};
import { homeMaterials } from '../home/assets.js';
import { createFurniture } from '../home/furniture.js';
import { KINDS } from '../home/catalog.js';

function sign(scene,text,x,y,z,yaw=0,w=1.5,h=.25) {
  const panel=textPanel(text,{w,h,bg:'#183f35',fg:'#fff3cc'});
  panel.position.set(x,y,z);
  panel.rotation.y=yaw;
  scene.add(panel);
}

export function buildMarket(scene,b,ctx) {
  const m=materials();
  const spots=[{x:0,y:0,z:-.55,r:1.15,label:()=>'Chiqish',run:api=>api.exit()}];
  b.room(-6,6,-13,0,{h:3.5,floor:m.marble,wall:m.wallCream,holes:[{side:'n',at:6,w:5,h:2.65}]});
  windowPane(b,0,0,0,5,2.65,Math.PI);
  for(const x of [-4,0,4]) for(const z of [-2,-6,-10]) ceilingLamp(b,x,z,3.5);
  scene.add(new T.HemisphereLight(0xfffbee,0xe0e8fa,1.35));
  const sun=new T.DirectionalLight(0xfff2df,1.55);
  sun.position.set(0,4,3);
  scene.add(sun);
  for(const x of [-3.1,-1.9])b.box(m.metal,x,2.465,-2,.035,1.035,.035);
  for(const z of [-5,-8])b.box(m.metal,2,2.58,z,.035,.92,.035);
  const shelf=(key,x,z,side,cold)=>{
    const [name,price]=plan.goods[key];
    const facing=side*Math.PI/2;
    b.box(cold?m.white:m.wood,x,0,z,.92,.82,1.85,{solid:true});
    b.box(cold?m.metal:m.woodLight,x,.82,z,.96,.065,1.85);
    if(cold){
      b.box(m.metal,x-side*.43,.85,z,.08,1.23,1.85);
      for(const s of [-1,1]) b.box(m.glass,x,.85,z+s*.91,.92,1.23,.035);
      b.box(m.white,x,2,z,.96,.12,1.85);
    }
    for(let row=0;row<(cold?3:1);row++){
      if(row)b.box(m.glass,x,.865+row*.37,z,.89,.02,1.78);
      const item=produce(key);
      const set=new T.InstancedMesh(item.geometry,item.material,12);
      const t=new T.Object3D();
      for(let i=0;i<12;i++){
        t.position.set(x+side*(i<6?.226:-.152),.89+row*.37,z+(i%6-2.5)*.278);
        t.rotation.y=facing+(i%3-1)*.08;
        t.scale.setScalar(1.25);
        t.updateMatrix();
        set.setMatrixAt(i,t.matrix);
      }
      scene.add(set);
    }
    sign(scene,name+'   '+price.toLocaleString('uz-UZ')+" so'm",x+side*.473,.68,z,facing,1.56,.24);
    const target=new T.Vector3(x+side*.33,1.02,z).add(b.origin);
    spots.push({x:x+side*.83,z,y:0,r:1.02,kind:'menu',label:()=>name+' · '+price+" so'm",run:api=>api.openMenu('goods:'+key,target)});
  };
  ['tuxum','sut','gosht','guruch','yog'].forEach((key,i)=>shelf(key,-5.36,-3.25-i*2,1,i<3));
  ['olma','kartoshka','piyoz','sabzi','un'].forEach((key,i)=>shelf(key,2,-3.7-i*1.86,-1,false));
  sign(scene,'YANGI  •  HAR KUNI',0,2.33,-12.86,0,5,.74);
  sign(scene,'SUT VA GO‘SHT',-5.26,2.5,-5.1,Math.PI/2,3.3,.46);
  sign(scene,'MEVA VA SABZAVOT',2,2.35,-6.5,-Math.PI/2,4,.48);
  b.box(m.wood,-2.58,0,-2,2.7,.92,.94,{solid:true});
  b.box(m.darkMetal,-2.58,.92,-2,2.76,.055,1);
  b.box(m.black,-2,.97,-2,.44,.38,.19);
  sign(scene,'KASSA',-2.5,2.26,-2,Math.PI,1.94,.45);
  sign(scene,'KASSA',-2.5,2.26,-1.98,0,1.94,.45);
  spots.push({x:-2.3,z:-2.78,y:0,r:1.4,kind:'menu',label:()=>"Kassa · savatni ko‘rish",run:api=>api.openMenu('checkout')});
  const people=[[-2.77,-1.22,Math.PI],[-4.37,-9.38,-Math.PI/2],[1,-5.68,Math.PI/2]].map(([x,z,yaw],i)=>{
    const npc=ctx.makeNpc?.(40395+i,{gender:i===1?'m':'f',top:i+1,bottom:1,bottomType:'shim'});
    if(npc)scene.add(npc.root);
    return {npc,state:{position:new T.Vector3(x,0,z),yaw,speed:0,grounded:true,airborne:0}};
  });
  return {spawn:{x:0,y:0,z:-2,yaw:Math.PI},seats:[],spots,ambience:'mall',
    update(dt){for(const {npc,state} of people)npc?.update(dt,state)}};
}

// Same models, materials and collision sizes as in the apartment.
export function showroom(scene,b,ctx,y) {
  const group=new T.Group();
  scene.add(group);
  const m=materials();
  const furniture=createFurniture({group,physics:ctx.physics,origin:b.origin,ay:y,mats:homeMaterials(ctx.quality),quality:ctx.quality,tvScreen:{material:m.black}});
  const exhibits=[
    ['sofa_big',-16.7,-28.9],['armchair',-12.65,-28.6],['sofa',-18.45,-24.2,2],
    ['coffee_round',-16.5,-26.8],['coffee_modern',-18.5,-21.7],['plant',-18.5,-19.45],
    ['boombox',-12,-24.65],['tv',-12,-22],['tv_stand',-12,-22],['lamp',-12,-19.6],
    ['rug_red',-16,-17.7],['rug_blue',-14.8,-21],['rug_beige',-14.8,-24.2],
    ['painting_registon',-19.83,-27,2],['painting_chorvoq',-19.83,-23,2],
    ['painting_lola',-19.83,-20,2],['suzani',-19.83,-17.5,2],
  ].map(([kind,x,z,r=0],id)=>({kind,x,z,r,id:id+1}));
  furniture.setItems(exhibits);
  sign(scene,'UY  •  MEBEL',-15,y+2.4,-29.67,0,4.5,.63);
  return exhibits.map(({kind,x,z})=>({x,z,y,r:KINDS[kind].wall?1.85:1.55,kind:'menu',label:()=>KINDS[kind].label+' · narxi',run:api=>api.openMenu('furniture:'+kind)}));
}
