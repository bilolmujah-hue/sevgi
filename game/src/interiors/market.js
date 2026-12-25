import * as T from 'three';
import { materials, textPanel, windowPane, plant } from './builder.js';
import { naqshlar } from './naqsh.js';
import { createStock } from './peshtaxta.js';
import { produce } from '../home/produce.js';
import plan from '../home/products.json' with {type:'json'};
import { homeMaterials } from '../home/assets.js';
import { createFurniture } from '../home/furniture.js';
import { KINDS } from '../home/catalog.js';
import { nurUniform } from '../interiors/nurHajm.js';

const som=n=>String(n).replace(/\B(?=(\d{3})+$)/g,' ')+" so'm";

function sign(scene,text,x,y,z,yaw=0,w=1.5,h=.25) {
  const panel=textPanel(text,{w,h,bg:'#183f35',fg:'#fff3cc'});
  panel.position.set(x,y,z);
  panel.rotation.y=yaw;
  scene.add(panel);
}

const qator=(x)=>Array.from({length:4},(_,i)=>[x,3.2,-1.6-i*3.3]);
const NUR={min:[-6.2,-.1,-13.2],max:[6.2,3.6,.2],vox:.1,soya:.22,
  chiroq:[{r:[-7,7,-14,1],p:[-3.9,-.9,3.9].flatMap(qator)}],
  oyna:[{r:[-7,7,-14,1],n:[0,0,-1],k:13,p:[-2,-.7,.7,2].flatMap(x=>[.5,1.3,2.2].map(y=>[x,y,-.12]))}]};
const _r=new T.Color();
/** Kirish oynasidan ko'cha nuri: kunduz oq, shom zarg'aldoq, tun ko'kimtir */
function oynaNuri(tod){
  if(!tod)return;
  const s=tod.state,U=nurUniform.uNurKun.value,kun=(1-s.night)*(1-s.dusk);
  U.setRGB(7,7.8,8.6).multiplyScalar(kun).add(_r.setRGB(9,5,3.2).multiplyScalar(s.dusk*.7)).add(_r.setRGB(.5,.8,1.7).multiplyScalar(s.night*(1-s.dusk)));
}

export function buildMarket(scene,b,ctx) {
  const m=materials(), n=naqshlar(), stock=createStock(scene);
  const spots=[{x:0,y:0,z:-.55,r:1.15,label:()=>'Chiqish',run:api=>api.exit()}];
  b.room(-6,6,-13,0,{h:3.5,floor:n.polYoriq,wall:n.devorOq,holes:[{side:'n',at:6,w:5,h:2.65}]});
  windowPane(b,0,0,0,5,2.65,Math.PI);
  // uzun chiroq qatorlari, devorda yashil belbog', eshik oldida gilamcha
  for(const x of [-3.9,-.9,3.9]){
    b.box(m.darkMetal,x,3.36,-6.6,.2,.07,11.6);
    b.box(n.yoruq,x,3.345,-6.6,.13,.02,11.5);
  }
  for(const e of [-1,1])b.box(n.yashil,e*5.93,2.86,-6.5,.02,.34,12.9);
  b.box(n.yashil,0,2.86,-12.93,11.9,.34,.02);
  b.box(m.darkMetal,0,.001,-.85,2.6,.012,1.1);
  scene.add(new T.HemisphereLight(0xfffaf0,0xf2ead9,1.25));
  const sun=new T.DirectionalLight(0xfff0dc,2.7); // shift chiroqlari: yuqoridan, soyasi yorug'lik hajmidan
  sun.position.set(.6,4,1.3);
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
      b.box(n.yoruq,x+side*.4,1.985,z,.05,.016,1.7);
    }else if(side>0){ // quruq mollar: orqa taxta va ikki tokcha
      b.box(n.reyka,x-side*.43,.85,z,.05,1.25,1.85,{uv:1});
      for(let q=1;q<3;q++){
        b.box(m.woodLight,x-side*.2,.86+q*.4,z,.46,.028,1.82);
        stock.qator(x-side*.1,.89+q*.4,z+.88,0,-1,1.78,facing,.34);
      }
    }else{ // meva-sabzavot: qiya yashiklar
      for(const e of [-.61,0,.61]){
        for(const k of [-.3,.3])b.box(n.reyka,x,.885,z+e+k,.86,.1,.018,{uv:.6});
        b.box(n.reyka,x+side*.43,.885,z+e,.02,.07,.6,{uv:.6});
      }
      b.box(n.reyka,x-side*.3,.885,z,.3,.13,1.82,{uv:.8});
    }
    for(let row=0;row<(cold?3:1);row++){
      if(row)b.box(m.glass,x,.865+row*.37,z,.89,.02,1.78);
      const item=produce(key);
      const crate=!cold&&side<0, count=crate?24:12;
      const set=new T.InstancedMesh(item.geometry,item.material,count);
      const t=new T.Object3D();
      for(let i=0;i<count;i++){
        if(crate)t.position.set(x+side*(.29-Math.floor(i/8)*.29),.89+(i>15?.13:i>7?.05:0),z+(i%8-3.5)*.222+(i>7&&i<16?.05:0));
        else t.position.set(x+side*(i<6?.226:(!cold?-.02:-.152)),.89+row*.37,z+(i%6-2.5)*.278);
        t.rotation.y=facing+(i%3-1)*.08;
        t.scale.setScalar(1.25);
        t.updateMatrix();
        set.setMatrixAt(i,t.matrix);
      }
      scene.add(set);
    }
    sign(scene,name+'   '+som(price),x+side*.473,.68,z,facing,1.56,.24);
    const target=new T.Vector3(x+side*.33,1.02,z).add(b.origin);
    spots.push({x:x+side*.83,z,y:0,r:1.02,kind:'menu',label:()=>name+' · '+som(price),run:api=>api.openMenu('goods:'+key,target)});
  };
  ['tuxum','sut','gosht','guruch','yog'].forEach((key,i)=>shelf(key,-5.36,-3.25-i*2,1,i<3));
  ['olma','kartoshka','piyoz','sabzi','un'].forEach((key,i)=>shelf(key,2,-3.7-i*1.86,-1,false));
  // devor javonlari: orqa devor, o'ng devor va meva qatorining orqasi (yo'lak 2.4 m ochiq qoladi)
  stock.javon(b,.75,-12.7,9.6,0);
  stock.javon(b,5.7,-6.5,10.4,-Math.PI/2);
  stock.javon(b,2.72,-7.42,9.3,Math.PI/2,{h:1.52,d:.44,qavat:4});
  b.box(n.reyka,2.485,.95,-7.42,.02,.56,9.28,{uv:1});
  const mollar=stock.build();
  sign(scene,'YANGI  •  HAR KUNI',.75,2.62,-12.86,0,4.4,.56);
  sign(scene,'NON  •  CHOY  •  SHIRINLIK',5.9,2.55,-6.5,-Math.PI/2,4.6,.42);
  sign(scene,'SUT VA GO‘SHT',-5.26,2.5,-5.1,Math.PI/2,3.3,.46);
  sign(scene,'MEVA VA SABZAVOT',2,2.35,-6.5,-Math.PI/2,4,.48);
  b.box(n.reyka,-2.58,.08,-2,2.7,.84,.94,{solid:true,uv:1});
  b.box(m.darkMetal,-2.58,0,-2,2.6,.08,.86);
  b.box(n.yashil,-2.58,.8,-2.475,2.7,.05,.01);
  b.box(m.white,-2.58,.92,-2,2.76,.055,1);
  b.box(m.black,-3.2,.972,-2.12,1.3,.014,.5); // tasma
  for(const [i,c] of [m.fabricRed,m.gold,m.fabric].entries())b.box(c,-3.6+i*.3,.986,-2.12,.12,.16+.04*i,.1);
  b.box(m.darkMetal,-1.52,.975,-2.2,.09,.17,.12);
  b.box(m.lampShade,-1.52,1.08,-2.262,.07,.05,.004);
  // savatlar va eshik yonidagi gullar
  for(let i=0;i<7;i++){
    b.box(m.fabricRed,3.45,.05+i*.075,-.62,.5,.03,.34);
    for(const e of [-1,1])b.box(m.fabricRed,3.45+e*.25,.05+i*.075,-.62,.018,.13,.36);
  }
  b.solid(3.45,0,-.62,.52,.62,.38);
  plant(b,-5.4,-.6,0,1.1);plant(b,5.4,-.6,0,1.1);
  b.box(m.black,-2,.97,-2,.44,.38,.19);
  sign(scene,'KASSA',-2.5,2.26,-2,Math.PI,1.94,.45);
  sign(scene,'KASSA',-2.5,2.26,-1.98,0,1.94,.45);
  spots.push({x:-2.3,z:-2.78,y:0,r:1.4,kind:'menu',label:()=>"Kassa · savatni ko‘rish",run:api=>api.openMenu('checkout')});
  const people=[[-2.77,-1.22,Math.PI],[-4.37,-9.38,-Math.PI/2],[1,-5.68,Math.PI/2]].map(([x,z,yaw],i)=>{
    const npc=ctx.makeNpc?.(40395+i,{gender:i===1?'m':'f',top:i+1,bottom:1,bottomType:'shim'});
    if(npc)scene.add(npc.root);
    return {npc,state:{position:new T.Vector3(x,0,z),yaw,speed:0,grounded:true,airborne:0}};
  });
  return {spawn:{x:0,y:0,z:-2,yaw:Math.PI},seats:[],spots,ambience:'mall',mollar,nur:NUR,
    update(dt,local,extra){oynaNuri(extra?.tod);for(const {npc,state} of people)npc?.update(dt,state)}};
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
