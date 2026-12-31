import test from "node:test";
import assert from "node:assert/strict";
import {footprint,fits,snap,etages,boitesPieces,positionConnue} from "../client/src/stock/planGeometry.js";
const rack=(o={})=>({id:1,code:"R1",type:"Rayonnage",longueur_m:7,largeur_m:.6,hauteur_m:2.4,nb_etageres:6,nb_travees:7,orientation:"H",x_m:0,y_m:0,pieces:[],...o});

test("Déplacement à la souris : pas de 10 cm, aimanté aux murs et aux racks, jamais hors du plan",()=>{
  const list=[rack(),rack({id:2,x_m:10,y_m:5})],f=footprint(list[1]);
  assert.deepEqual(snap(list,24,17,{...f,x:10.234,y:7.361},2),{...f,x:10.2,y:7.4});
  assert.equal(snap(list,24,17,{...f,x:.07,y:.55},2).y,.6,"collé au dos du premier rack");
  assert.equal(snap(list,24,17,{...f,x:.07,y:.55},2).x,0);
  assert.deepEqual([snap(list,24,17,{...f,x:30,y:-4},2).x,snap(list,24,17,{...f,x:30,y:-4},2).y],[17,0]);
  assert.equal(fits(list,24,17,{...f,x:0,y:.6},2),true);assert.equal(fits(list,24,17,{...f,x:3,y:.3},2),false);
});
test("Position 3D : étage et travée exacts, position inconnue posée au-dessus du meuble",()=>{
  const e=rack({pieces:[{piece_id:1,niveau:1,travee:1},{piece_id:2,niveau:6,travee:7},{piece_id:3,niveau:null,travee:2}]}),[a,b,c]=boitesPieces(e);
  assert.equal(a.u,.5);assert.ok(a.y<.15);assert.equal(b.u,6.5);assert.ok(b.y>2&&b.y+b.dh<=2.4,"la boîte tient sous le haut du rack");
  assert.equal(c.precis,false);assert.ok(c.y>=2.4);
  assert.equal(positionConnue(rack({nb_etageres:null,nb_travees:null}),{}),true,"un seul étage, une seule travée");
  const p=etages({type:"Palette",nb_etageres:3});assert.deepEqual([p.h.toFixed(1),p.bas(1),p.estime],["3.9",1.3,true]);
});
test("Plusieurs pièces dans la même case ne se superposent pas",()=>{
  const b=boitesPieces(rack({pieces:[1,2,3,4].map(piece_id=>({piece_id,niveau:2,travee:3}))}));
  for(const x of b)for(const y of b)if(x!==y)assert.ok(Math.abs(x.u-y.u)>=x.du-1e-9||Math.abs(x.v-y.v)>=x.dv-1e-9);
  assert.ok(b.every(x=>x.u-x.du/2>=2&&x.u+x.du/2<=3));
});
