// Géométrie du plan des magasins, commune à la vue 2D et à la vue 3D. Toutes les valeurs sont en mètres.
// Plan à l'échelle : 1 carré = 1 mètre, origine en haut à gauche.
const num=v=>Number(v)||0,cm=v=>Math.round(v*100)/100;

export const vertical=e=>e.orientation?e.orientation==="V":(e.hauteur||1)>(e.largeur||1);
// Rectangle réel d'un emplacement. Sans longueur ni largeur saisies, l'ancienne taille en cases sert de taille en mètres.
export function footprint(e){
  const L=num(e.longueur_m),l=num(e.largeur_m),x=e.x_m??e.pos_x,y=e.y_m??e.pos_y;
  const [w,h]=L&&l?(vertical(e)?[l,L]:[L,l]):[e.largeur||1,e.hauteur||1];
  return {x:x==null?null:Number(x),y:y==null?null:Number(y),w,h};
}
export function fits(list,cols,rows,{x,y,w,h},exceptId){
  const t=.005; // tolérance : deux racks dos à dos se touchent sans se chevaucher
  if(x<0||y<0||x+w>cols+t||y+h>rows+t)return false;
  return !list.some(e=>{if(e.id===exceptId)return false;const f=footprint(e);
    return f.x!=null&&f.y!=null&&x<f.x+f.w-t&&f.x<x+w-t&&y<f.y+f.h-t&&f.y<y+h-t;});
}
// Déplacement à la souris : pas de 10 cm, aimanté aux murs et aux bords des autres emplacements (12 cm), jamais hors du plan.
export function snap(list,cols,rows,{x,y,w,h},exceptId){
  const others=list.filter(e=>e.id!==exceptId).map(footprint).filter(f=>f.x!=null&&f.y!=null);
  const axe=(v,size,max,start,len)=>{
    let best=Math.round(v*10)/10,d=.12;
    for(const c of [0,max-size,...others.flatMap(f=>[f[start]-size,f[start]+f[len],f[start],f[start]+f[len]-size])]){const g=Math.abs(c-v);if(g<d){d=g;best=c;}}
    return cm(Math.max(0,Math.min(Math.max(0,max-size),best)));};
  return {x:axe(x,w,cols,"x","w"),y:axe(y,h,rows,"y","h"),w,h};
}

// Étages d'un emplacement. Hauteur non saisie : estimée (1,3 m par niveau de palettes, sinon une valeur courante du type).
const HAUTEURS={"Rayonnage":2,"Étagère":2,"Armoire":2,"Tiroir":1.2,"Bac":.5,"Zone au sol":.03};
export function etages(e){
  const sol=e.type==="Zone au sol",n=sol?1:Math.max(1,num(e.nb_etageres)),pal=e.type==="Palette";
  const h=sol?HAUTEURS["Zone au sol"]:num(e.hauteur_m)||(pal?n*1.3:HAUTEURS[e.type]||2);
  const bas=sol?h:pal?0:Math.min(.08,h/4),pas=sol?1:(h-bas)/n; // rack à palettes : le premier niveau est posé au sol
  return {n,h,pas,bas:i=>bas+i*pas,estime:!sol&&!num(e.hauteur_m)};
}
export const travees=e=>e.type==="Zone au sol"?1:Math.max(1,num(e.nb_travees));
// Position connue : étage et travée renseignés, sauf quand l'emplacement n'en a qu'un.
export const positionConnue=(e,p)=>(etages(e).n<=1||num(p.niveau)>0&&num(p.niveau)<=etages(e).n)&&(travees(e)<=1||num(p.travee)>0&&num(p.travee)<=travees(e));

// Boîtes des pièces en 3D, dans le repère du meuble : u = le long de la longueur, v = la profondeur, y = la hauteur.
// Une pièce sans étage ni travée est posée au-dessus du meuble (precis=false), pour ne pas montrer une fausse position.
export function boitesPieces(e){
  const f=footprint(e),L=vertical(e)?f.h:f.w,l=vertical(e)?f.w:f.h,et=etages(e),T=travees(e),groupes=new Map(),out=[];
  for(const p of e.pieces||[]){const precis=positionConnue(e,p),n=precis?Math.max(1,num(p.niveau)):0,t=precis?Math.max(1,num(p.travee)):0,k=n+":"+t;
    if(!groupes.has(k))groupes.set(k,{precis,n:Math.min(n,et.n),t:Math.min(t,T),list:[]});groupes.get(k).list.push(p);}
  for(const g of groupes.values()){
    const W=g.precis?L/T:L,u0=g.precis?(g.t-1)*W:0,k=g.list.length,c=Math.min(k,Math.max(1,Math.round(Math.sqrt(k*W/l)))),r=Math.ceil(k/c),sw=W/c,sd=l/r;
    const max=g.precis?1:.5,du=Math.min(sw*.78,max),dv=Math.min(sd*.78,max),dh=Math.min(e.type==="Zone au sol"||!g.precis?.6:et.pas*.72,Math.max(du,dv)*1.1);
    g.list.forEach((p,i)=>out.push({p,precis:g.precis,du,dv,dh,u:u0+(i%c+.5)*sw,v:(Math.floor(i/c)+.5)*sd,y:g.precis?et.bas(g.n-1)+.02:et.h+.12}));
  }
  return out;
}
