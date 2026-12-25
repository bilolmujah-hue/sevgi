import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// Barcha detallar uy materiallari bilan birlashtiriladi. Koordinatalar poldan.
export function bathroom(b, m, Y, ay) {
  const ivory = '#fffdfa', alloy = '#b1bdc4', brass = '#dca961', ink = '#243440';
  const V = ([x,y,z]) => new T.Vector3(x,ay+y,z);
  const shape = (mat, g, x,y,z, color) => Y.qosh(mat, g.translate(x,ay+y,z), color);
  const rounded = (mat, x,y,z,w,h,d,r,c) => shape(mat, new RoundedBoxGeometry(w,h,d,2,r),x,y,z,c);
  const pipe = (points, r=.012, c=alloy) => Y.truba('temir',points.map(V),r,c,16,8);
  const bowl = (x,y,z,sx,sz,profile) => shape('ovqat',
    new T.LatheGeometry(profile.map(([r,h])=>new T.Vector2(r,h)),36).scale(sx,1,sz),x,y,z,ivory);
  const ring = (x,y,z,r,t,c) => shape('temir',new T.TorusGeometry(r,t,8,40).rotateY(-Math.PI/2),x,y,z,c);
  const disc = (x,y,z,r,c) => shape('ovqat',new T.CylinderGeometry(r,r,.018,36).rotateZ(Math.PI/2),x,y,z,c);

  // Dushga oldindan kiriladi. Yon shisha va uning fizik to'sig'i bir tekislikda.
  const shower = { x:6.62,z:1.41 };
  rounded('ovqat',6.62,.025,1.41,1.04,.05,1.02,.024,ivory);
  b.box(m.glass,7.14,ay+.05,1.41,.014,2.04,1.02,{solid:true});
  for(const y of [.055,2.09]) b.box(m.darkSteel,7.14,ay+y,1.41,.034,.023,1.03);
  for(const z of [.91,1.91]) b.box(m.darkSteel,7.14,ay+.05,z,.024,2.05,.025);
  pipe([[6.11,1.02,1.41],[6.21,1.03,1.41],[6.21,2.04,1.41],[6.26,2.21,1.41],[6.58,2.21,1.41],[6.62,2.15,1.41]],.018,ink);
  shape('temir',new T.CylinderGeometry(.141,.15,.035,32),6.62,2.13,1.41,ink);
  for(let i=0;i<18;i++){
    const a=i*Math.PI/9;
    Y.shar('temir',[6.62+.11*Math.sin(a),ay+2.11,1.41+.11*Math.cos(a)],.006,alloy);
  }
  rounded('temir',6.17,1.04,1.41,.095,.07,.31,.03,alloy);
  pipe([[6.18,1,1.32],[6.21,.56,1.17],[6.23,.76,1.04],[6.16,1.49,1.06]],.009);
  for(let i=-3;i<=3;i++) b.box(m.steel,6.62,ay+.051,1.75+i*.009,.24,.004,.005);
  // Tualet orqa devorga surildi. Ochiq kosa, o'rindiq, bak, tugma.
  b.solid(7.72,ay,1.57,.44,.78,.69);
  bowl(7.72,0,1.50,.202,.273,[[0,0],[.55,0],[.56,.18],[.9,.28],[1,.37],[1,.395],[.87,.4],[.65,.30],[.32,.19],[0,.18]]);
  shape('ovqat',new T.TorusGeometry(.177,.028,10,36).rotateX(Math.PI/2).scale(1,.64,1.37),7.72,.42,1.49,'#faf8f5');
  rounded('ovqat',7.72,.49,1.815,.419,.70,.18,.049,ivory);
  rounded('temir',7.72,.846,1.82,.098,.012,.043,.006,alloy);
  // Suzuvchi tumba, yuz yuvish kosasi, jo'mrak va dumaloq ko'zgu.
  const mirrorBath={x:8.9,z:.37,y:ay+1.21,yaw:-Math.PI/2};
  b.solid(8.65,ay,.37,.55,.94,1.04);
  for(const y of [.34,.61]){
    b.box(m.kitchenWood,8.67,ay+y-.13,.37,.47,.26,1.01,{uv:1});
    rounded('jez',8.427,y+.076,.37,.023,.013,.39,.006,brass);
  }
  b.box(m.marble,8.65,ay+.74,.37,.543,.047,1.04,{uv:.8});
  bowl(8.63,.787,.37,.197,.293,[[0,0],[.65,0],[.91,.048],[1,.137],[.96,.15],[.91,.143],[.8,.068],[.43,.023],[0,.022]]);
  shape('temir',new T.CylinderGeometry(.031,.031,.006,16),8.63,.812,.37,ink);
  pipe([[8.864,.788,.37],[8.864,1.052,.37],[8.815,1.09,.37],[8.692,1.09,.37],[8.68,1.05,.37]],.016,brass);
  disc(8.886,1.625,.37,.396,'#aec4ca');
  ring(8.877,1.625,.37,.4,.018,brass);
  for(const z of [.02,.72]) rounded('ovqat',8.63,.856,z,.075,.14,.075,.02,z<.2?'#77a298':'#dfbc90');
  // Kir yuvish mashinasi. Baraban oynasi va boshqaruv paneli yo'lakka qaraydi.
  b.solid(8.58,ay,1.435,.62,.87,.64);
  rounded('ovqat',8.58,.433,1.435,.62,.858,.64,.033,ivory);
  ring(8.26,.398,1.435,.21,.032,alloy);
  disc(8.245,.398,1.435,.19,ink);
  ring(8.235,.398,1.435,.161,.009,'#526977');
  rounded('temir',8.264,.775,1.54,.021,.081,.22,.008,ink);
  disc(8.243,.772,1.297,.04,alloy);
  for(let i=0;i<3;i++) disc(8.242,.78,1.49+i*.04,.007,'#6de7d7');
  // Sochiq tutqichga ikki tomondan osiladi.
  pipe([[6.08,1.39,-.52],[6.20,1.39,-.5],[6.20,1.39,.30],[6.08,1.39,.32]],.014,brass);
  for(let i=0;i<2;i++){
    const z=-.304+i*.39, c=i?'#6a989b':'#fff2d6';
    rounded('choyshab',6.205,1.103,z,.087,.644,.32,.038,c);
    for(const y of [.837,.861]) Y.quti('choyshab',[6.25,ay+y,z],[.004,.009,.294],'#d4ab71');
  }
  // Dahliz g'arbiy devori, kvartira eshigidan shimolda.
  b.solid(6.28,ay,-1.745,.38,.54,1.08);
  for(const y of [.08,.285,.49]) b.box(m.kitchenWood,6.28,ay+y,-1.745,.375,.034,1.08,{uv:1});
  for(const z of [-2.265,-1.225]) b.box(m.kitchenWood,6.28,ay+.01,z,.36,.49,.039,{uv:1});
  rounded('mato',6.28,.552,-1.745,.38,.074,1.08,.033,'#8ea7a0');
  for(let i=0;i<8;i++) b.box(m.kitchenWood,6.12,ay+.603,-2.2+i*.13,.045,1.39,.11,{uv:1});
  for(const z of [-2.133,-1.873,-1.613,-1.353]){
    pipe([[6.14,1.70,z],[6.219,1.65,z],[6.276,1.72,z]],.014,brass);
    Y.shar('jez',[6.276,ay+1.72,z],.022,brass);
  }
  return { shower, mirrorBath };
}
