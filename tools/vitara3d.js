/* Vitas: 3D model of the Vitara. Build: see tools/README.md */
import * as THREE from 'three';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';

/* same recipe, same material: what shares a material is drawn in one go */
const made=new Map();
const M=o=>{const k=JSON.stringify(o);if(!made.has(k))made.set(k,new THREE.MeshStandardMaterial(o));return made.get(k)};
const paint=c=>new THREE.MeshStandardMaterial({color:c,roughness:.3,metalness:.25});
const black=M({color:0x151517,roughness:.75});
const tyre=M({color:0x111112,roughness:.9});
const chrome=M({color:0xd8dade,roughness:.18,metalness:1});
const silver=M({color:0xaeb2b8,roughness:.38,metalness:.85});
const lamp=M({color:0xf4f6f8,roughness:.08,metalness:.5,emissive:0x333333});
const amber=M({color:0xff9a1f,roughness:.2,emissive:0x331800});
const red=M({color:0xb00012,roughness:.15,emissive:0x2a0004});
const plate=M({color:0xf5f5f5,roughness:.4});
const blue=M({color:0x0a3d91,roughness:.4});

function add(g,geo,mat,x=0,y=0,z=0){const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);g.add(m);return m}
function box(g,w,h,d,mat,x,y,z,r=.02){
  const s=new THREE.Shape();const a=w/2,b=h/2;r=Math.min(r,a*.9,b*.9);
  s.moveTo(-a+r,-b);s.lineTo(a-r,-b);s.quadraticCurveTo(a,-b,a,-b+r);s.lineTo(a,b-r);s.quadraticCurveTo(a,b,a-r,b);s.lineTo(-a+r,b);s.quadraticCurveTo(-a,b,-a,b-r);s.lineTo(-a,-b+r);s.quadraticCurveTo(-a,-b,-a+r,-b);
  const geo=new THREE.ExtrudeGeometry(s,{depth:Math.max(d-.02,.004),bevelEnabled:true,bevelSize:.008,bevelThickness:.01,bevelSegments:1});
  geo.translate(0,0,-Math.max(d-.02,.004)/2);return add(g,geo,mat,x,y,z)}
/* extrude a side profile to a given width; taper(x,y) scales the width */
function slab(g,shape,width,mat,bevel,taper){
  const geo=new THREE.ExtrudeGeometry(shape,{depth:width-2*bevel,bevelEnabled:true,bevelThickness:bevel,bevelSize:bevel,bevelOffset:-bevel,bevelSegments:4,curveSegments:14});
  geo.translate(0,0,-(width-2*bevel)/2);
  if(taper){const p=geo.attributes.position;for(let i=0;i<p.count;i++)p.setZ(i,p.getZ(i)*taper(p.getX(i),p.getY(i)));geo.computeVertexNormals()}
  return add(g,geo,mat)}
function poly(pts){const s=new THREE.Shape();s.moveTo(...pts[0]);for(const p of pts.slice(1))p.length===4?s.quadraticCurveTo(...p):s.lineTo(...p);return s}

/* bottom edge of a body with two wheel arches, drawn rear → front */
function underside(s,rear,front,xr,xf,y,r,R){
  s.moveTo(rear,y);
  for(const cx of[xr,xf]){const dx=Math.sqrt(R*R-(y-r)**2),a=Math.asin((y-r)/R);s.lineTo(cx-dx,y);s.absarc(cx,r,R,Math.PI-a,a,true)}
  s.lineTo(front,y)}
/* flat piece drawn in (u,v), thickened along w, then bent into place by map(u,v,w) */
function panel(g,shape,th,map,mat){
  const geo=new THREE.ExtrudeGeometry(shape,{depth:th,bevelEnabled:false,curveSegments:10});
  const p=geo.attributes.position;
  for(let i=0;i<p.count;i++)p.setXYZ(i,...map(p.getX(i),p.getY(i),p.getZ(i)));
  geo.computeVertexNormals();return add(g,geo,mat)}
function round(pts,r){const s=new THREE.Path(),n=pts.length;
  for(let i=0;i<n;i++){const a=pts[(i+n-1)%n],b=pts[i],c=pts[(i+1)%n];
    const u=new THREE.Vector2(a[0]-b[0],a[1]-b[1]),v=new THREE.Vector2(c[0]-b[0],c[1]-b[1]);
    const k=Math.min(r,u.length()/2,v.length()/2);u.setLength(k);v.setLength(k);
    i?s.lineTo(b[0]+u.x,b[1]+u.y):s.moveTo(b[0]+u.x,b[1]+u.y);s.quadraticCurveTo(b[0],b[1],b[0]+v.x,b[1]+v.y)}
  s.closePath();return s}
function framed(outer,hole,ro,ri){const s=new THREE.Shape(round(outer,ro).getPoints(10));if(hole)s.holes.push(round(hole,ri));return s}
const pane=(pts,r)=>new THREE.Shape(round(pts,r).getPoints(10));


/* lettering in a plain font, painted on a transparent decal */
function decal(g,w,h,draw,x,y,z,ry,px=900){
  const c=document.createElement('canvas');c.width=px;c.height=Math.round(px*h/w);const k=c.getContext('2d');draw(k,c.width,c.height);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;
  const m=add(g,new THREE.PlaneGeometry(w,h),new THREE.MeshStandardMaterial({map:t,transparent:true,roughness:.4,polygonOffset:true,polygonOffsetFactor:-4}),x,y,z);m.rotation.y=ry;return m}
const word=(txt,color='#eceef0',style='800')=>(k,W,H)=>{k.fillStyle=color;k.textAlign='center';k.textBaseline='middle';k.font=`${style} ${H*.92}px Arial, Helvetica, sans-serif`;
  const tw=k.measureText(txt).width;k.translate(W/2,H/2);k.scale(Math.min(1.35,W*.96/tw),1);k.fillText(txt,0,H*.04)};
/* The registration is never written in this file: it is drawn from the data of
   whoever is looking at their own car. With no plate, a blank white plate. */
const plates=[];
function drawPlate({c,k},p){const W=c.width,H=c.height;k.clearRect(0,0,W,H);
  k.fillStyle='#f4f4f2';k.fillRect(0,0,W,H);k.strokeStyle='#111';k.lineWidth=H*.05;k.strokeRect(0,0,W,H);
  k.fillStyle='#0a3d91';k.fillRect(H*.04,H*.04,W*.095,H*.92);k.textAlign='center';k.textBaseline='middle';
  k.fillStyle='#fff';k.font=`700 ${H*.26}px Arial`;k.fillText('P',W*.056,H*.72);
  if(p.band){k.fillStyle='#ffd400';k.fillRect(W*.895,H*.04,W*.095,H*.92);k.fillStyle='#111';k.font=`700 ${H*.28}px Arial`;k.fillText(p.band[0],W*.942,H*.3);k.fillText(p.band[1],W*.942,H*.72)}
  k.fillStyle='#111';k.font=`700 ${H*.68}px Arial`;k.fillText(p.text||'',W*.495,H*.54,W*.74)}
function plateDecal(g,x,y,z,ry){const m=decal(g,.52,.118,()=>{},x,y,z,ry),c=m.material.map.image;plates.push({c,k:c.getContext('2d'),t:m.material.map})}
const sticker=(k,W,H)=>{k.strokeStyle=k.fillStyle='#f2f4f5';k.lineWidth=H*.035;k.lineJoin='round';
  const p=[[.08,.78],[.2,.7],[.3,.5],[.45,.46],[.52,.2],[.62,.14],[.66,.34],[.84,.42],[.93,.62],[.78,.7],[.66,.62],[.5,.72],[.34,.86],[.2,.9]];
  k.beginPath();p.forEach(([x,y],i)=>i?k.lineTo(x*W,y*H):k.moveTo(x*W,y*H));k.closePath();k.stroke();
  k.font=`italic 900 ${H*.22}px Arial`;k.textAlign='center';k.fillText('VITARA',W*.32,H*.4)};

function wheel3(r,w){
  const g=new THREE.Group(),alloy=M({color:0xd2d5d9,roughness:.26,metalness:.92}),dark=M({color:0x1a1a1c,roughness:.6,metalness:.4});
  const prof=[[r*.66,-w/2],[r*.88,-w*.52],[r*.97,-w*.44],[r,-w*.3],[r,w*.3],[r*.97,w*.44],[r*.88,w*.52],[r*.66,w/2]].map(p=>new THREE.Vector2(...p));
  const t=new THREE.LatheGeometry(prof,40);t.rotateX(Math.PI/2);add(g,t,tyre);
  const groove=M({color:0x050506,roughness:1});
  for(const z of[-.2,0,.2])add(g,new THREE.TorusGeometry(r*.999,r*.012,4,40),groove,0,0,z*w);
  for(const q of[.76,.86])add(g,new THREE.TorusGeometry(r*q,r*.008,4,40),M({color:0x26262a,roughness:.8}),0,0,w*.515);
  const cyl=(a,b,h,m,z,n=32,open=false)=>{const c=new THREE.CylinderGeometry(a,b,h,n,1,open);c.rotateX(Math.PI/2);return add(g,c,m,0,0,z)};
  cyl(r*.66,r*.66,w*.55,dark,-w*.08);
  add(g,new THREE.TorusGeometry(r*.625,r*.042,8,40),alloy,0,0,w*.45);
  /* five broad spokes that fork towards the rim, extruded as one piece */
  const sp=new THREE.Shape(),P=(a,q)=>[Math.cos(a)*r*q,Math.sin(a)*r*q];
  for(let i=0;i<5;i++){const a=i/5*Math.PI*2+Math.PI/2,n=a+Math.PI*2/5;
    if(!i)sp.moveTo(...P(a-.23,.6));
    sp.lineTo(...P(a+.23,.6));sp.quadraticCurveTo(...P(a+.19,.36),...P(a+.42,.27));
    sp.quadraticCurveTo(...P(a+Math.PI/5,.22),...P(n-.42,.27));sp.quadraticCurveTo(...P(n-.19,.36),...P(n-.23,.6))}
  for(let i=0;i<5;i++){const a=i/5*Math.PI*2+Math.PI/2,h=new THREE.Path();h.moveTo(...P(a,.36));h.lineTo(...P(a+.075,.55));h.lineTo(...P(a-.075,.55));h.closePath();sp.holes.push(h)}
  const sg=new THREE.ExtrudeGeometry(sp,{depth:.022,bevelEnabled:true,bevelSize:.006,bevelThickness:.008,bevelSegments:2});add(g,sg,alloy,0,0,w*.38);
  cyl(r*.27,r*.29,.03,alloy,w*.5);cyl(r*.125,r*.14,.075,dark,w*.54);
  for(let i=0;i<5;i++){const a=i/5*Math.PI*2+Math.PI/2+Math.PI/5;const n=cyl(.016,.016,.025,chrome,w*.55,12);n.position.x=Math.cos(a)*r*.205;n.position.y=Math.sin(a)*r*.205}
  return g}

function vitara(){
  const car=new THREE.Group();
  const DS=m=>(m.side=THREE.DoubleSide,m);
  const red_=DS(Object.assign(paint(0x850b17),{envMapIntensity:.6})),grey=DS(paint(0x59616b)),silv=DS(M({color:0xb9bbbc,roughness:.3,metalness:.78}));
  const seal=DS(M({color:0x0e0e10,roughness:.55})),top_=DS(M({color:0x24272b,roughness:.6,metalness:.2}));
  const win=new THREE.MeshStandardMaterial({color:0x2a3a42,roughness:.05,metalness:.35,transparent:true,opacity:.42,depthWrite:false,envMapIntensity:1.4});
  const r=.355,R=.43,xf=1.11,xr=-1.08,W=1.55,B=1.12;
  const nose=x=>x>1.2?1-(x-1.2)*.11:1;
  const b=new THREE.Shape();underside(b,-1.50,1.70,xr,xf,.42,r,R);
  b.lineTo(1.775,.50);b.lineTo(1.765,.93);b.quadraticCurveTo(1.75,1.00,1.66,1.015);b.quadraticCurveTo(1.2,1.11,.70,1.15);b.lineTo(.55,B);b.lineTo(-1.49,B);b.quadraticCurveTo(-1.54,1.115,-1.545,1.06);b.lineTo(-1.56,.50);b.lineTo(-1.50,.42);
  slab(car,b,W,red_,.075,nose);
  box(car,2.95,.34,1.04,black,0,.52,0);
  const cl=new THREE.Shape();underside(cl,-1.555,1.73,xr,xf,.40,r,R);cl.lineTo(1.782,.50);cl.lineTo(1.778,.685);cl.lineTo(-1.566,.685);cl.lineTo(-1.566,.45);
  slab(car,cl,W+.02,silv,.018,nose);
  for(const s of[1,-1]){
    /* squared-off arch flares, as on the real car */
    for(const x of[xf,xr]){const f=new THREE.Shape();const y0=.40,a=Math.asin((y0-r)/R);
      f.moveTo(x-R-.10,y0);f.lineTo(x-R-.075,r+.20);f.quadraticCurveTo(x-R+.02,r+R+.085,x-.20,r+R+.09);f.lineTo(x+.20,r+R+.09);f.quadraticCurveTo(x+R-.02,r+R+.085,x+R+.075,r+.20);f.lineTo(x+R+.10,y0);
      f.lineTo(x+R*Math.cos(a),y0);f.absarc(x,r,R,a,Math.PI-a,false);f.lineTo(x-R-.10,y0);
      const geo=new THREE.ExtrudeGeometry(f,{depth:.035,bevelEnabled:true,bevelSize:.012,bevelThickness:.014,bevelOffset:-.012,bevelSegments:2,curveSegments:16});
      add(car,geo,silv,0,0,s>0?.765:-.80)}
    box(car,1.30,.085,.15,silv,.02,.41,s*.765,.025);
    box(car,1.22,.012,.01,seal,-.09,.575,s*.788,.002);
  }
  /* interior */
  box(car,1.95,.02,1.36,black,-.45,B+.012,0,.004);
  box(car,.26,.15,1.34,black,.47,B+.07,0,.06);
  const sw=add(car,new THREE.TorusGeometry(.17,.022,12,40),black,.27,1.28,-.34);sw.rotation.y=Math.PI/2;sw.rotation.x=.35;
  const seat=M({color:0x565c63,roughness:.95});
  for(const x of[-.18,-.98])for(const s of[1,-1]){const k=box(car,.13,.38,.46,seat,x,1.29,s*.34,.08);k.rotation.z=.14;box(car,.10,.13,.24,seat,x-.06,1.54,s*.34,.05)}
  box(car,.05,.07,.20,black,.20,1.56,0,.02);
  const hw=y=>.748-(y-B)*.165;
  const side=s=>(u,v,w)=>[u,v,s*(hw(v)-.035+w)];
  for(const s of[1,-1]){
    const door=[[.41,1.165],[.085,1.595],[-.60,1.595],[-.60,1.165]];
    panel(car,framed([[.70,B],[.14,1.66],[-.73,1.66],[-.73,B]],door,.03,.05),.045,side(s),red_);
    panel(car,pane(door,.05),.008,(u,v,w)=>side(s)(u,v,w+.015),win);
    panel(car,framed(door,[[.38,1.183],[.08,1.575],[-.58,1.575],[-.58,1.183]],.05,.04),.01,(u,v,w)=>side(s)(u,v,w+.04),seal);
    /* big square quarter window and the wide grey pillar behind it */
    const q=[[-.75,1.165],[-.75,1.60],[-1.25,1.60],[-1.30,1.165]];
    panel(car,framed([[-.73,B],[-.73,1.66],[-1.37,1.66],[-1.50,B]],q,.04,.07),.046,side(s),grey);
    panel(car,framed(q,[[-.778,1.195],[-.778,1.57],[-1.224,1.57],[-1.268,1.195]],.07,.05),.012,(u,v,w)=>side(s)(u,v,w+.04),seal);
    panel(car,pane(q,.07),.008,(u,v,w)=>side(s)(u,v,w+.015),win);
    panel(car,pane([[-.73,B-.02],[-.73,1.145],[-1.50,1.145],[-1.50,B-.02]],.005),.05,side(s),red_);
    for(const y of[1.24,1.52])add(car,new THREE.SphereGeometry(.014,10,8),black,-.79,y,s*(hw(y)+.012));
  }
  const xw=y=>.70-(y-B)*(.57/.54);
  const front=(u,v,w)=>[xw(v)+w-.02,v,u*hw(v)/.748];
  const ws=[[-.645,1.17],[.645,1.17],[.645,1.598],[-.645,1.598]];
  panel(car,framed([[-.748,B],[.748,B],[.748,1.665],[-.748,1.665]],ws,.05,.07),.045,front,red_);
  panel(car,framed(ws,[[-.62,1.195],[.62,1.195],[.62,1.575],[-.62,1.575]],.07,.055),.012,(u,v,w)=>front(u,v,w+.042),seal);
  panel(car,pane(ws,.07),.008,(u,v,w)=>front(u,v,w+.02),win);
  for(const[z,a]of[[-.33,1],[.22,1]]){const wp=box(car,.016,.016,.46,black,.715,1.19,z,.004);wp.rotation.x=.09*a;const bl=box(car,.012,.012,.40,black,.69,1.215,z,.003);bl.rotation.x=.09}
  const xb=y=>-1.50+(y-B)*(.13/.54);
  const back=(u,v,w)=>[xb(v)+w-.012,v,u*hw(v)/.748];
  const rw=[[-.585,1.255],[.585,1.255],[.56,1.595],[-.56,1.595]];
  panel(car,framed([[-.748,B+.01],[.748,B+.01],[.748,1.665],[-.748,1.665]],rw,.05,.09),.045,back,grey);
  panel(car,framed([[-.65,1.13],[.65,1.13],[.62,1.615],[-.62,1.615]],[[-.555,1.28],[.555,1.28],[.535,1.57],[-.535,1.57]],.05,.07),.012,(u,v,w)=>back(u,v,w-.014),seal);
  panel(car,pane(rw,.09),.008,(u,v,w)=>back(u,v,w+.01),win);
  const rwp=box(car,.016,.016,.42,black,-1.50,1.30,-.24,.004);rwp.rotation.x=.20;
  /* roof: grey hard top behind, dark panel over the front seats */
  const roof=(a,b2,m)=>{const f=new THREE.Shape();f.moveTo(a,1.645);f.lineTo(b2,1.645);f.quadraticCurveTo(b2+.01,1.705,b2+.12,1.708);f.lineTo(a-.06,1.708);f.quadraticCurveTo(a,1.70,a,1.645);slab(car,f,1.34,m,.03)};
  roof(.165,-.70,top_);roof(-.71,-1.40,grey);
  const ant=add(car,new THREE.CylinderGeometry(.004,.008,.62,8),black,.50,1.60,-.735);ant.rotation.z=-.5;
  /* bonnet scoop with its slats */
  slab(car,poly([[1.45,1.02],[1.435,1.125],[1.33,1.155],[.88,1.175],[.80,1.11]]),.60,red_,.04);
  box(car,.012,.062,.46,black,1.448,1.082,0,.008);
  for(let i=0;i<11;i++)box(car,.012,.062,.012,red_,1.456,1.082,-.21+i*.042,.002);
  /* front face */
  box(car,.02,.205,.64,red_,1.772,.815,0,.02);box(car,.012,.16,.56,black,1.788,.815,0,.012);
  for(let i=0;i<4;i++)box(car,.012,.017,.54,chrome,1.798,.758+i*.038,0,.004);
  for(const s of[1,-1]){box(car,.02,.205,.37,seal,1.774,.815,s*.50,.04);box(car,.03,.17,.25,lamp,1.782,.815,s*.462,.025);box(car,.03,.17,.085,amber,1.775,.815,s*.636,.025)}
  box(car,.22,.25,1.62,silv,1.765,.555,0,.10);box(car,.03,.022,1.50,silv,1.872,.655,0,.008);box(car,.02,.075,.84,black,1.868,.47,0,.02);
  add(car,new THREE.TorusGeometry(.025,.007,8,16),chrome,1.885,.43,.46).rotation.y=Math.PI/2;
  plateDecal(car,1.884,.54,0,Math.PI/2);
  /* rear face */
  box(car,.20,.22,1.64,silv,-1.595,.545,0,.07);box(car,.13,.014,1.30,seal,-1.625,.66,0,.004);
  for(const s of[1,-1]){
    box(car,.028,.085,.21,black,-1.695,.54,s*.66,.015);box(car,.03,.062,.125,red,-1.70,.54,s*.625,.01);
    for(let i=0;i<5;i++)box(car,.032,.008,.072,chrome,-1.70,.515+i*.0125,s*.732,.002);
    for(const[y,h,m]of[[1.035,.15,amber],[.925,.07,lamp],[.815,.15,red]]){box(car,.06,h,.14,m,-1.535,y,s*.668,.012)}
    box(car,.04,.45,.155,seal,-1.525,.92,s*.668,.015);
  }
  box(car,.012,.56,.008,seal,-1.562,.90,-.57,.002);box(car,.012,.56,.008,seal,-1.562,.90,.57,.002);
  box(car,.035,.10,.33,black,-1.570,.945,-.36,.03);box(car,.012,.055,.20,seal,-1.592,.938,-.35,.008);
  for(let i=0;i<4;i++)box(car,.006,.006,.19,top_,-1.599,.918+i*.013,-.35,.001);
  add(car,new THREE.SphereGeometry(.018,14,10),chrome,-1.562,1.07,-.45);
  decal(car,.37,.085,word('SUZUKI'),-1.5725,.775,-.37,-Math.PI/2);
  decal(car,.20,.062,word('JLX'),-1.5725,.845,.485,-Math.PI/2);
  decal(car,.21,.062,word('1.9 TD','#eceef0','italic 800'),-1.5725,.765,.475,-Math.PI/2);
  box(car,.015,.13,.56,black,-1.69,.52,0,.02);plateDecal(car,-1.702,.53,0,-Math.PI/2);
  /* tow bar and exhaust */
  box(car,.07,.07,.90,black,-1.60,.375,0,.01);box(car,.22,.05,.07,black,-1.70,.355,.02,.01);
  add(car,new THREE.SphereGeometry(.035,16,12),black,-1.80,.395,.02);
  const sk=add(car,new THREE.CylinderGeometry(.038,.038,.07,18),silv,-1.70,.36,-.22);sk.rotation.z=1.2;
  const ex=add(car,new THREE.CylinderGeometry(.03,.03,.22,16),silv,-1.58,.34,-.55);ex.rotation.z=Math.PI/2;
  const spare=wheel3(.325,.23);spare.position.set(-1.70,1.02,.15);spare.rotation.y=-Math.PI/2;car.add(spare);
  /* doors, lettering, mirrors */
  for(const s of[1,-1]){
    for(const x of[.52,-.70])box(car,.009,.70,.008,seal,x,.775,s*.787,.002);
    box(car,1.22,.009,.008,seal,-.09,.425,s*.788,.002);
    box(car,.16,.068,.028,black,-.53,.975,s*.787,.016);box(car,.11,.022,.012,seal,-.53,.968,s*.805,.004);
    box(car,.09,.032,.014,amber,.74,.93,s*.778,.008);
    decal(car,.38,.085,word('VITARA','#ffffff','italic 900'),.27,.745,s*.7905,s>0?0:Math.PI);
    decal(car,.34,.23,sticker,-1.0,1.34,s*(hw(1.34)+.018),s>0?0:Math.PI).rotation.x=s>0?-.163:-.163;
    box(car,.14,.17,.21,red_,.50,1.22,s*.905,.055);box(car,.008,.13,.17,chrome,.427,1.22,s*.905,.02);box(car,.06,.06,.13,black,.55,1.17,s*.77,.02);
    for(const x of[xf,xr]){const k=wheel3(r,.245);k.position.set(x,r,s*.715);if(s<0)k.rotation.y=Math.PI;car.add(k)}
  }
  return merged(car)}

/* one mesh per material instead of one per part: about 20 draws, not 240 */
function merged(car){
  car.updateMatrixWorld(true);
  const by=new Map(),out=new THREE.Group(),loose=[];
  car.traverse(m=>{if(!m.isMesh)return;
    if(m.material.map){loose.push(m);return}
    let g=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone();
    for(const k of Object.keys(g.attributes))if(k!=='position'&&k!=='normal')g.deleteAttribute(k);
    g.applyMatrix4(m.matrixWorld);
    if(!by.has(m.material))by.set(m.material,[]);by.get(m.material).push(g)});
  for(const[mat,list]of by){const m=new THREE.Mesh(mergeGeometries(list),mat);if(mat.transparent)m.renderOrder=1;out.add(m)}
  for(const m of loose){const w=m.matrixWorld.clone();m.removeFromParent();m.matrix.copy(w);m.matrix.decompose(m.position,m.quaternion,m.scale);m.renderOrder=2;out.add(m)}
  return out}

/* ---------- viewer ---------- */
let view=null;
function create(){
  const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'});
  let ratio=Math.min(devicePixelRatio,2);renderer.setPixelRatio(ratio);renderer.toneMapping=THREE.ACESFilmicToneMapping;
  const el=renderer.domElement;
  const scene=new THREE.Scene();
  const env=()=>{const p=new THREE.PMREMGenerator(renderer);scene.environment=p.fromScene(new RoomEnvironment(),0.04).texture;p.dispose()};
  env();
  const sun=new THREE.DirectionalLight(0xffffff,.9);sun.position.set(3,6,4);scene.add(sun);
  const camera=new THREE.PerspectiveCamera(30,1,.1,60);
  const car=vitara();scene.add(car);
  const sh=document.createElement('canvas');sh.width=sh.height=256;{const x=sh.getContext('2d'),g=x.createRadialGradient(128,128,10,128,128,128);g.addColorStop(0,'rgba(0,0,0,.55)');g.addColorStop(.7,'rgba(0,0,0,.22)');g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(0,0,256,256)}
  const shadow=add(scene,new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(sh),transparent:true,depthWrite:false}));
  shadow.rotation.x=-Math.PI/2;shadow.position.y=.002;shadow.scale.set(4.6,2.5,1);
  const ctl=new OrbitControls(camera,el);
  ctl.target.set(0,.82,0);ctl.enablePan=false;ctl.enableDamping=true;ctl.minPolarAngle=.6;ctl.maxPolarAngle=1.52;
  /* a vertical swipe still scrolls the page; sideways turns the car */
  el.style.touchAction='pan-y';

  /* draws only while something moves, to spare the battery */
  let raf=0,until=0,spin=false,dist=0,last=0,slow=0,seen=0;
  /* if this phone can't keep up, draw fewer pixels rather than fewer frames */
  const pace=(t)=>{const dt=t-last;last=t;if(dt>250)return;
    seen++;if(dt>30)slow++;
    if(seen>=24){if(slow>14&&ratio>1){ratio=Math.max(1,ratio-.35);renderer.setPixelRatio(ratio);fit()}seen=slow=0}};
  const frame=(t)=>{raf=0;pace(t);if(!el.isConnected||document.hidden)return;
    if(spin&&t>until){spin=false;ctl.autoRotate=false}
    const moved=ctl.update();renderer.render(scene,camera);
    if(moved||spin)raf=requestAnimationFrame(frame)};
  const draw=()=>{if(!raf)raf=requestAnimationFrame(frame)};
  ctl.addEventListener('change',draw);
  ctl.addEventListener('start',()=>{spin=false;ctl.autoRotate=false});
  const fit=()=>{const box=el.parentElement;if(!box)return;const w=box.clientWidth,h=box.clientHeight;if(!w||!h)return;
    renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();
    /* keep the whole car inside, whatever the shape of the box */
    const tan=Math.tan(camera.fov*Math.PI/360),d=Math.max(1.98/(tan*camera.aspect),1.24/tan)+1.2;
    const v=camera.position.clone().sub(ctl.target);
    const zoom=dist?v.length()/dist:1;dist=d;ctl.minDistance=d*.6;ctl.maxDistance=d*1.25;
    v.setLength(d*zoom);camera.position.copy(ctl.target).add(v);draw()};
  camera.position.set(Math.sin(.85),.34,Math.cos(.85)).add(ctl.target);
  const ro=new ResizeObserver(fit);
  document.addEventListener('visibilitychange',draw);
  el.addEventListener('webglcontextlost',(e)=>e.preventDefault());
  el.addEventListener('webglcontextrestored',()=>{env();draw()});
  let shown=null;
  return{el,
    attach(box,plate){
      const key=JSON.stringify(plate);
      if(key!==shown){shown=key;for(const p of plates){drawPlate(p,plate);p.t.needsUpdate=true}}
      if(el.parentElement!==box){ro.disconnect();box.appendChild(el);ro.observe(box)}
      fit();draw()},
    intro(){if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;spin=true;until=performance.now()+3500;ctl.autoRotate=true;ctl.autoRotateSpeed=2;draw()},
    still(a,h){spin=false;ctl.autoRotate=false;camera.position.set(Math.sin(a),h,Math.cos(a)).multiplyScalar(dist).add(ctl.target);ctl.update();renderer.render(scene,camera)}
  }}

/* Puts the model inside `box`. There is only ever one WebGL canvas. */
export function show(box,{plate='',band=null}={}){
  const first=!view;
  if(first)view=create();
  view.attach(box,{text:plate,band});
  if(first)view.intro();
  return view}
