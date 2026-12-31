// Vue 3D d'un magasin : meubles à leurs dimensions réelles et pièces à leur étage et travée (1 unité = 1 mètre).
// Chargée à la demande seulement (three.js) ; l'image n'est redessinée que si quelque chose change.
import React,{useEffect,useRef,useState} from "react";
import * as THREE from "three";
import {OrbitControls} from "three/examples/jsm/controls/OrbitControls.js";
import {Box,Grid3x3,PanelTop} from "lucide-react";
import {footprint,vertical,etages,travees,boitesPieces} from "./planGeometry.js";
import {fmt} from "./stockShared.jsx";

const css=(n,d)=>getComputedStyle(document.documentElement).getPropertyValue(n).trim()||d;
const TONES={"Rayonnage":"--apx-plan-rack","Armoire":"--apx-plan-armoire","Étagère":"--apx-plan-etagere","Bac":"--apx-plan-bac","Zone au sol":"--apx-plan-zone","Palette":"--apx-plan-palette","Tiroir":"--apx-plan-tiroir"};

// Étiquette lisible sous tous les angles (texte dessiné sur une image).
function etiquette(texte,{fond,encre,taille=.42}){
  const c=document.createElement("canvas"),g=c.getContext("2d"),px=56,font="700 "+px+"px Inter, system-ui, sans-serif";
  g.font=font;const w=Math.ceil(g.measureText(texte).width)+44,h=px+28;c.width=w;c.height=h;
  g.font=font;g.fillStyle=fond;g.beginPath();g.roundRect(0,0,w,h,16);g.fill();g.fillStyle=encre;g.textAlign="center";g.textBaseline="middle";g.fillText(texte,w/2,h/2+3);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map:t,transparent:true,depthWrite:false}));s.scale.set(taille*w/h,taille,1);return s;
}

function construire(places,cols,rows,{sel,mark,found,part}){
  const root=new THREE.Group(),cibles=[],pieces=[],C=(n,d)=>new THREE.Color(css(n,d));
  const sol=C("--apx-plan-floor","#eef2f6"),ligne=C("--apx-plan-line","#cdd6e0"),fort=C("--apx-plan-line-strong","#a9b6c5"),mur=C("--apx-plan-wall","#64748b");
  const mats=new Map(),mat=(k,o)=>{if(!mats.has(k))mats.set(k,new THREE.MeshStandardMaterial({roughness:.65,metalness:.05,...o}));return mats.get(k);};
  const cube=new THREE.BoxGeometry(1,1,1),lots=new Map();
  // Les montants, tablettes et panneaux sont regroupés par couleur (un seul dessin par lot).
  const bloc=(k,m,x,y,z,w,h,d)=>{if(!lots.has(k))lots.set(k,{m,list:[]});lots.get(k).list.push(new THREE.Matrix4().compose(new THREE.Vector3(x+w/2,y+h/2,z+d/2),new THREE.Quaternion(),new THREE.Vector3(w,h,d)));};
  const grille=(filtre,couleur,y)=>{const p=[];for(let x=0;x<=cols;x++)if(filtre(x))p.push(x,y,0,x,y,rows);for(let z=0;z<=rows;z++)if(filtre(z))p.push(0,y,z,cols,y,z);
    const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.Float32BufferAttribute(p,3));root.add(new THREE.LineSegments(g,new THREE.LineBasicMaterial({color:couleur})));};
  const plancher=new THREE.Mesh(new THREE.BoxGeometry(cols,.1,rows),mat("sol",{color:sol,roughness:.95}));plancher.position.set(cols/2,-.05,rows/2);plancher.receiveShadow=true;root.add(plancher);
  grille(v=>v%5!==0,ligne,.004);grille(v=>v%5===0,fort,.006);
  const M=mat("mur",{color:mur}),e=.12,hm=.35;bloc("mur",M,-e,0,-e,cols+2*e,hm,e);bloc("mur",M,-e,0,rows,cols+2*e,hm,e);bloc("mur",M,-e,0,0,e,hm,rows);bloc("mur",M,cols,0,0,e,hm,rows);

  // Étiquettes côte à côte (racks dos à dos) : la suivante est décalée le long du meuble pour rester lisible.
  const libelles=[],caser=(f,V,w)=>{let p;for(const k of [.5,.14,.86,.32,.68]){p={x:f.x+f.w*(V?.5:k),z:f.y+f.h*(V?k:.5),w};if(!libelles.some(o=>Math.abs(o.x-p.x)<(o.w+w)/2+.1&&Math.abs(o.z-p.z)<.9))break;}libelles.push(p);return p;};
  const choisi3d=places.some(p=>p.id===sel);
  for(const pl of places){
    const f=footprint(pl),V=vertical(pl),L=V?f.h:f.w,l=V?f.w:f.h,et=etages(pl),T=travees(pl),ton=pl.couleur||css(TONES[pl.type]||TONES.Rayonnage,"#2f6fc6");
    const b=(k,m,u,y,v,du,h,dv)=>V?bloc(k,m,f.x+v,y,f.y+u,dv,h,du):bloc(k,m,f.x+u,y,f.y+v,du,h,dv); // u = longueur, v = profondeur
    // Un meuble est choisi : les autres deviennent transparents, pour voir ses pièces sans rien devant.
    const loin=choisi3d&&pl.id!==sel,off=loin?"loin":pl.actif===false,o=off?{transparent:true,opacity:loin?.09:.35,depthWrite:false}:{},accent=mat("a"+ton+off,{color:ton,...o}),acier=mat("acier"+off,{color:C("--apx-plan-steel","#5b6b80"),metalness:.35,roughness:.45,...o}),tab=mat("tab"+off,{color:C("--apx-plan-shelf","#d7dee7"),...o});
    if(pl.type==="Zone au sol"){
      b("z"+ton+off,mat("z"+ton+off,{color:ton,transparent:true,opacity:loin?.08:off?.12:.28}),0,.008,0,L,et.h-.008,l);
      for(const [u,v,du,dv] of [[0,0,L,.05],[0,l-.05,L,.05],[0,0,.05,l],[L-.05,0,.05,l]])b("a"+ton+off,accent,u,.01,v,du,.03,dv);
    }else if(pl.type==="Bac"){
      const p=.03;b("tab"+off,tab,0,0,0,L,p,l);for(const [u,v,du,dv] of [[0,0,L,p],[0,l-p,L,p],[0,0,p,l],[L-p,0,p,l]])b("a"+ton+off,accent,u,0,v,du,et.h,dv);
    }else{
      const ferme=pl.type==="Armoire"||pl.type==="Tiroir",pal=pl.type==="Palette",m=Math.min(pal?.09:.05,L/8,l/4),ep=Math.min(.03,et.pas/4);
      for(let i=0;i<=T;i++){const u=Math.min(L-m,Math.max(0,i*L/T-(i&&i<T?m/2:i===T?m:0)));
        if(ferme&&(i===0||i===T))b("a"+ton+off,accent,u,0,0,m/2,et.h,l);
        else for(const v of [0,l-m])b("acier"+off,acier,u,0,v,m,et.h,m);}
      if(ferme){b("a"+ton+off,accent,0,0,0,L,et.h,.02);b("a"+ton+off,accent,0,et.h-.03,0,L,.03,l);}
      for(let i=0;i<et.n;i++){const y=et.bas(i);
        if(pal){if(!i)continue;for(const v of [0,l-.05])b("a"+ton+off,accent,0,y-.12,v,L,.12,.05); // lisses
          for(let t=0;t<T;t++)for(const q of [.22,.78])b("acier"+off,acier,(t+q)*L/T-.03,y-.03,0,.06,.03,l);}
        else{b("tab"+off,tab,0,y-ep,0,L,ep,l);for(const v of [0,l-.02])b("a"+ton+off,accent,0,y-ep*1.8,v,L,ep*1.8,.02);}}
    }
    const boites=boitesPieces(pl);
    for(const x of boites){
      const cherche=found.has(x.p.piece_id),choisi=part===x.p.piece_id&&sel===pl.id,k=cherche?"--apx-danger-solid":x.p.vide?"--apx-subtle":x.p.bas?"--apx-warning-solid":"--apx-success-solid";
      const flou=!x.precis||x.p.vide||loin,m1=mat("p"+k+flou+choisi+loin+Boolean(x.p.vide),{color:C(k,"#1f8f66"),transparent:flou,opacity:loin?.2:x.p.vide?.3:flou?.5:1,emissive:choisi?C("--apx-primary","#65a5f5"):new THREE.Color(0),emissiveIntensity:choisi?.55:0});
      const me=new THREE.Mesh(cube,m1);me.scale.set(V?x.dv:x.du,x.dh,V?x.du:x.dv);me.position.set(f.x+(V?x.v:x.u),x.y+x.dh/2,f.y+(V?x.u:x.v));me.castShadow=!flou;
      me.add(new THREE.LineSegments(aretes,new THREE.LineBasicMaterial({color:C("--apx-plan-ink","#17263c"),transparent:true,opacity:.35})));
      me.userData={place:pl,piece:x.p,precis:x.precis};pieces.push(me);root.add(me);
      if(sel===pl.id){const t=etiquette(x.p.reference,{fond:css("--apx-surface","#fff"),encre:css("--apx-text","#111"),taille:.16});t.position.set(me.position.x,x.y+x.dh+.12,me.position.z);t.renderOrder=5;t.material.depthTest=false;root.add(t);}
    }
    // Volume invisible, pour cliquer n'importe où sur le meuble.
    const hit=new THREE.Mesh(cube,invisible);hit.scale.set(f.w,Math.max(.15,et.h),f.h);hit.position.set(f.x+f.w/2,Math.max(.15,et.h)/2,f.y+f.h/2);hit.userData={place:pl};cibles.push(hit);root.add(hit);
    const actif=sel===pl.id,rouge=mark.has(pl.id);
    if(actif||rouge){const bord=new THREE.LineSegments(aretes,new THREE.LineBasicMaterial({color:C(rouge?"--apx-danger":"--apx-primary","#65a5f5")}));bord.scale.set(f.w+.08,Math.max(.15,et.h)+.08,f.h+.08);bord.position.copy(hit.position);root.add(bord);}
    if(loin&&!rouge)continue;
    const haut=boites.some(x=>!x.precis)?.65:.3,t=etiquette(pl.code,actif?{fond:css("--apx-primary-solid","#2f6fc6"),encre:css("--apx-on-primary","#fff")}:rouge?{fond:css("--apx-danger-solid","#c94046"),encre:css("--apx-on-primary","#fff")}:{fond:css("--apx-plan-ink","#17263c"),encre:css("--apx-plan-ink-text","#fff")});
    const q=caser(f,V,t.scale.x);t.position.set(q.x,et.h+haut+.1,q.z);t.renderOrder=6;root.add(t);
  }
  for(const {m,list} of lots.values()){const im=new THREE.InstancedMesh(cube,m,list.length);list.forEach((x,i)=>im.setMatrixAt(i,x));im.castShadow=im.receiveShadow=!m.transparent;root.add(im);}
  return {root,cibles,pieces,sel};
}
const aretes=new THREE.EdgesGeometry(new THREE.BoxGeometry(1,1,1)),invisible=new THREE.MeshBasicMaterial({visible:false});
const vider=root=>root.traverse(o=>{if(o.geometry&&o.geometry!==aretes)o.geometry.dispose();for(const m of [].concat(o.material||[])){if(m===invisible)continue;m.map?.dispose();m.dispose();}if(o.isInstancedMesh)o.dispose();});

export default function Plan3D({plan,sel,mark,found,part,onSelect}){
  const box=useRef(null),vue=useRef(null),cb=useRef(onSelect),[tip,setTip]=useState(null),[err,setErr]=useState(false),[theme,setTheme]=useState(document.documentElement.dataset.theme);
  cb.current=onSelect;
  const cols=plan.magasin.colonnes,rows=plan.magasin.lignes;
  useEffect(()=>{const o=new MutationObserver(()=>setTheme(document.documentElement.dataset.theme));o.observe(document.documentElement,{attributes:true,attributeFilter:["data-theme"]});return ()=>o.disconnect();},[]);

  useEffect(()=>{
    const el=box.current;let r;
    try{r=new THREE.WebGLRenderer({antialias:true,alpha:true});}catch{setErr(true);return;}
    r.setPixelRatio(Math.min(2,devicePixelRatio||1));r.shadowMap.enabled=true;r.shadowMap.type=THREE.PCFShadowMap;r.shadowMap.autoUpdate=false;
    el.appendChild(r.domElement);
    const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(42,1,.1,400),ctl=new OrbitControls(cam,r.domElement);
    ctl.enableDamping=true;ctl.dampingFactor=.12;ctl.maxPolarAngle=Math.PI/2-.03;ctl.minDistance=1.2;ctl.maxDistance=Math.max(cols,rows)*3;ctl.zoomToCursor=true;
    scene.add(new THREE.HemisphereLight(0xffffff,0x8894a5,1.55));
    const D=Math.max(cols,rows),soleil=new THREE.DirectionalLight(0xffffff,1.75);soleil.position.set(cols/2-D*.45,D*.95,rows/2+D*.55);soleil.target.position.set(cols/2,0,rows/2);soleil.castShadow=true;
    soleil.shadow.mapSize.set(2048,2048);Object.assign(soleil.shadow.camera,{left:-D*.8,right:D*.8,top:D*.8,bottom:-D*.8,near:.1,far:D*3});soleil.shadow.bias=-.0006;soleil.shadow.normalBias=.03;scene.add(soleil,soleil.target);
    let raf=0,vol=null,fin=false;
    const tour=()=>{raf=0;if(fin)return;let encore=false;
      if(vol){const k=Math.min(1,(performance.now()-vol.t0)/vol.d),s=1-Math.pow(1-k,3);cam.position.lerpVectors(vol.p0,vol.p1,s);ctl.target.lerpVectors(vol.c0,vol.c1,s);if(k<1)encore=true;else vol=null;}
      encore=ctl.update()||encore;r.render(scene,cam);if(encore)demander();};
    const demander=()=>{if(!raf&&!fin)raf=requestAnimationFrame(tour);};
    ctl.addEventListener("change",demander);ctl.addEventListener("start",()=>{vol=null;setTip(null);demander();});
    const calme=matchMedia("(prefers-reduced-motion:reduce)").matches;
    const aller=(p,c,vite)=>{vol={t0:performance.now(),d:vite||calme?1:550,p0:cam.position.clone(),c0:ctl.target.clone(),p1:p,c1:c};demander();};
    // Recul nécessaire pour voir un cercle de rayon R, quelle que soit la forme de l'écran.
    const recul=R=>{const v=cam.fov*Math.PI/360,h=Math.atan(Math.tan(v)*cam.aspect);return R/Math.sin(Math.min(v,h));};
    const centre=()=>new THREE.Vector3(cols/2,0,rows/2);
    const vues={
      // Plus petite distance où les coins du magasin tiennent dans l'image.
      perspective:vite=>{const c=centre(),dir=new THREE.Vector3(-.3,.72,.8).normalize(),essai=cam.clone(),coins=[];for(const x of [0,cols])for(const z of [0,rows])for(const y of [0,3.2])coins.push(new THREE.Vector3(x,y,z));
        let a=1,b=300;for(let i=0;i<24;i++){const m=(a+b)/2;essai.position.copy(c).addScaledVector(dir,m);essai.lookAt(c);essai.updateMatrixWorld();if(coins.every(k=>{const n=k.clone().project(essai);return n.z<1&&Math.abs(n.x)<.96&&Math.abs(n.y)<.93;}))b=m;else a=m;}
        aller(c.clone().addScaledVector(dir,b),c,vite);},
      dessus:()=>{const c=centre(),t=Math.tan(cam.fov*Math.PI/360);aller(new THREE.Vector3(c.x,Math.max((rows/2+1.2)/t,(cols/2+1.2)/t/cam.aspect),c.z+.02),c);},
      meuble:e=>{const f=footprint(e),et=etages(e),c=new THREE.Vector3(f.x+f.w/2,et.h/2,f.y+f.h/2),d=recul(Math.hypot(Math.max(f.w,f.h),et.h)/2+.35);
        // Face au meuble, la travée 1 à gauche : même sens que la « vue de face » de la fiche.
        aller(vertical(e)?new THREE.Vector3(c.x-d*.9,c.y+d*.3,c.z+d*.2):new THREE.Vector3(c.x-d*.2,c.y+d*.3,c.z+d*.9),c);}
    };
    let premier=true;
    const taille=()=>{const w=el.clientWidth,h=el.clientHeight;if(!w||!h)return;r.setSize(w,h);cam.aspect=w/h;cam.updateProjectionMatrix();if(premier){premier=false;vues.perspective(true);}demander();};
    const ro=new ResizeObserver(taille);ro.observe(el);
    const ray=new THREE.Raycaster(),pt=new THREE.Vector2();
    const viser=ev=>{const b=r.domElement.getBoundingClientRect();pt.set((ev.clientX-b.left)/b.width*2-1,-(ev.clientY-b.top)/b.height*2+1);ray.setFromCamera(pt,cam);
      const s=v.scene;if(!s)return null;const ms=ray.intersectObjects(s.cibles,false),ps=ray.intersectObjects(s.pieces,false),m=ms[0],p=ps[0],ici=o=>o.object.userData.place.id===s.sel;
      // Le meuble choisi passe avant ceux, transparents, qui sont devant lui.
      const vise=ps.find(ici)||ms.find(ici);if(vise)return vise.object.userData;
      // Une pièce n'est retenue que si aucun autre meuble n'est devant elle.
      if(p&&(!m||m.object.userData.place.id===p.object.userData.place.id||p.distance<m.distance))return p.object.userData;return m?m.object.userData:null;};
    let down=null;
    const pd=ev=>{down=[ev.clientX,ev.clientY];};
    const pu=ev=>{if(!down||Math.hypot(ev.clientX-down[0],ev.clientY-down[1])>6)return;const h=viser(ev);cb.current(h?.place||null,h?.piece||null);if(h&&ev.pointerType!=="mouse")bulle(ev,h);};
    const bulle=(ev,h)=>{const b=el.getBoundingClientRect();setTip(h?{x:ev.clientX-b.left,y:ev.clientY-b.top,droite:ev.clientX-b.left>b.width*.6,...h}:null);};
    const pm=ev=>{if(ev.pointerType!=="mouse"||ev.buttons)return;const h=viser(ev);r.domElement.style.cursor=h?"pointer":"grab";bulle(ev,h);};
    const pl=()=>setTip(null);
    const c=r.domElement;c.addEventListener("pointerdown",pd);c.addEventListener("pointerup",pu);c.addEventListener("pointermove",pm);c.addEventListener("pointerleave",pl);
    const v=vue.current={r,scene:null,vues,demander,monter(s){if(v.scene){scene.remove(v.scene.root);vider(v.scene.root);}v.scene=s;scene.add(s.root);r.shadowMap.needsUpdate=true;demander();}};
    taille();
    return ()=>{fin=true;cancelAnimationFrame(raf);ro.disconnect();ctl.dispose();if(v.scene)vider(v.scene.root);soleil.shadow.dispose?.();r.dispose();r.forceContextLoss();c.remove();vue.current=null;};
  },[cols,rows]);
  useEffect(()=>{vue.current?.monter(construire(plan.emplacements,cols,rows,{sel,mark,found,part}));},[plan,sel,mark,found,part,theme,cols,rows]);
  const cur=plan.emplacements.find(e=>e.id===sel);
  useEffect(()=>{if(cur)vue.current?.vues.meuble(cur);},[sel,cur?.x_m,cur?.y_m]);

  if(err)return <div className="stk-3d"><div className="stk-empty"><Box/>La vue 3D n'est pas disponible sur cet appareil. Le plan 2D reste utilisable.</div></div>;
  const et=tip&&etages(tip.place);
  return <div className="stk-3d">
    <div className="stk-3dBox" ref={box} role="img" aria-label={"Vue 3D du magasin "+plan.magasin.code}/>
    <div className="stk-3dVues"><button type="button" className="stk-mini" onClick={()=>vue.current?.vues.perspective()}><Grid3x3/> Vue d'ensemble</button>
      <button type="button" className="stk-mini" onClick={()=>vue.current?.vues.dessus()}><PanelTop/> Vue de dessus</button>
      {cur&&<button type="button" className="stk-mini" onClick={()=>vue.current?.vues.meuble(cur)}><Box/> <span>Face à</span> <b data-i18n-skip>{cur.code}</b></button>}</div>
    <p className="stk-3dAide">Glisser : tourner · Molette ou pincement : zoom · Clic droit ou deux doigts : déplacer</p>
    {tip&&<div className={"stk-3dTip"+(tip.droite?" gauche":"")} style={{left:tip.x,top:tip.y}}>
      {tip.piece?<><strong data-i18n-skip>{tip.piece.reference}</strong><span data-i18n-skip>{tip.piece.designation}</span>
        <small>{tip.piece.vide?"Emplacement réservé, stock vide":fmt(tip.piece.physique)+" en stock"}</small>
        <small>{tip.precis?[tip.place.code,et.n>1?"étage "+tip.piece.niveau:"",travees(tip.place)>1?"travée "+tip.piece.travee:""].filter(Boolean).join(" · "):"Étage ou travée non précisé"}</small></>
      :<><strong data-i18n-skip>{tip.place.code}</strong>{tip.place.nom&&<span data-i18n-skip>{tip.place.nom}</span>}
        <small>{tip.place.pieces.length+" pièce(s)"}</small><small>{fmt(Math.max(footprint(tip.place).w,footprint(tip.place).h))+" × "+fmt(Math.min(footprint(tip.place).w,footprint(tip.place).h))+(tip.place.type==="Zone au sol"?"":" × "+fmt(et.h))+" m"}</small>{et.estime&&<small>Hauteur estimée, à renseigner</small>}</>}
    </div>}
  </div>;
}
