// Graphiques Stock partagés (Accueil et tableau de bord du module) : palette unique, infobulle, barres et classements.
import React from "react";
import {ResponsiveContainer,BarChart,Bar,AreaChart,Area,XAxis,YAxis,Tooltip,CartesianGrid,ReferenceLine,PieChart,Pie,Cell} from "recharts";
import {fmt,money} from "./stockShared.jsx";

// Palette unique des graphiques Stock : WO, PM, autres sorties, entrées, sorties.
export const P={wo:"var(--apx-chart-1)",pm:"var(--apx-chart-2)",autre:"var(--apx-chart-3)",in:"var(--apx-success)",out:"var(--apx-danger)"};
export const KEYC={WO:P.wo,PM:P.pm,Autre:P.autre,entrees:P.in,sorties:P.out};
export const SERIES=[["WO",P.wo],["PM",P.pm],["Autres sorties",P.autre]];
const axis={fontSize:11,fill:"var(--skin-muted,#64748b)"};
export const month=m=>{const [y,mo]=m.split("-");return new Date(Number(y),Number(mo)-1,1).toLocaleDateString(localStorage.getItem("engineering_language")==="en"?"en-GB":"fr-FR",{month:"short"});};

// Infobulle commune : titre, une ligne par série et le total.
export function Tip({active,payload,label,money:m,unit}){
  if(!active||!payload?.length)return null;
  const f=v=>m?money(v):fmt(v)+(unit?" "+unit:"");
  const total=payload.reduce((a,p)=>a+Math.abs(Number(p.value)||0),0);
  return <div className="stk-tip"><strong>{label}</strong>{payload.map(p=><div key={p.dataKey}><i style={{background:KEYC[p.dataKey]||p.color}}/>{p.name}<b>{f(Math.abs(p.value))}</b></div>)}
    {payload.length>1&&<div className="tot">Total<b>{f(total)}</b></div>}</div>;
}
export const grads=()=>(<svg className="stk-defs" width="0" height="0" aria-hidden="true"><defs>{Object.entries({wo:P.wo,pm:P.pm,au:P.autre,in:P.in,out:P.out}).map(([id,c])=><linearGradient key={id} id={"stkg-"+id} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={c} stopOpacity={1}/><stop offset="100%" stopColor={c} stopOpacity={.72}/></linearGradient>)}</defs></svg>);
// Animation des graphiques : faite en CSS (classe stk-chartAnim) car l'animation Recharts posait un bug de rendu.
// Barres empilées par mois (WO / PM / autres sorties), en quantités ou en DA ; variant="area" = courbes empilées.
export function MonthBars({data,money:m,unit,variant="bars",height=240}){
  const rows=data.map(r=>({...r,mois:data.length>6?month(r.mois)+" "+r.mois.slice(2,4):month(r.mois)}));
  if(variant==="area")return <div className="stk-chartAnim area"><ResponsiveContainer width="100%" height={height}><AreaChart data={rows} margin={{top:8,right:8,left:0,bottom:0}}>
    <defs>{[["wo",P.wo],["pm",P.pm],["au",P.autre]].map(([id,c])=><linearGradient key={id} id={"stka-"+id} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={c} stopOpacity={.45}/><stop offset="100%" stopColor={c} stopOpacity={.04}/></linearGradient>)}</defs>
    <CartesianGrid stroke="var(--skin-line,#e2e8f0)" strokeOpacity={.7} vertical={false}/>
    <XAxis dataKey="mois" tick={axis} tickLine={false} axisLine={false} tickMargin={8} interval="preserveStartEnd"/>
    <YAxis tick={axis} tickLine={false} axisLine={false} width={m?52:30} allowDecimals={false} tickFormatter={v=>m?money(v,true).replace(" DA",""):v}/>
    <Tooltip cursor={{stroke:"var(--apx-muted)",strokeDasharray:"3 3"}} content={<Tip money={m} unit={unit}/>}/>
    <Area type="monotone" dataKey="WO" name="WO" stackId="c" stroke={P.wo} strokeWidth={2} fill="url(#stka-wo)" isAnimationActive={false} activeDot={{r:4}}/>
    <Area type="monotone" dataKey="PM" name="PM" stackId="c" stroke={P.pm} strokeWidth={2} fill="url(#stka-pm)" isAnimationActive={false} activeDot={{r:4}}/>
    <Area type="monotone" dataKey="Autre" name="Autres sorties" stackId="c" stroke={P.autre} strokeWidth={2} fill="url(#stka-au)" isAnimationActive={false} activeDot={{r:4}}/>
  </AreaChart></ResponsiveContainer></div>;
  return <div className="stk-chartAnim bars"><ResponsiveContainer width="100%" height={height}><BarChart data={rows} margin={{top:8,right:4,left:0,bottom:0}}>
    <CartesianGrid stroke="var(--skin-line,#e2e8f0)" strokeOpacity={.7} vertical={false}/>
    <XAxis dataKey="mois" tick={axis} tickLine={false} axisLine={false} tickMargin={8}/>
    <YAxis tick={axis} tickLine={false} axisLine={false} width={m?52:30} allowDecimals={false} tickFormatter={v=>m?money(v,true).replace(" DA",""):v}/>
    <Tooltip cursor={{fill:"var(--skin-line,#e2e8f0)",fillOpacity:.35}} content={<Tip money={m} unit={unit}/>}/>
    <Bar dataKey="WO" name="WO" stackId="c" fill="url(#stkg-wo)" maxBarSize={44} isAnimationActive={false}/>
    <Bar dataKey="PM" name="PM" stackId="c" fill="url(#stkg-pm)" maxBarSize={44} isAnimationActive={false}/>
    <Bar dataKey="Autre" name="Autres sorties" stackId="c" fill="url(#stkg-au)" radius={[6,6,0,0]} maxBarSize={44} isAnimationActive={false}/>
  </BarChart></ResponsiveContainer></div>;
}
// Entrées au-dessus de l'axe, sorties en dessous : lecture directe des flux de la journée.
export function Flow({data}){
  const rows=data.map(r=>({jour:r.jour.slice(8,10)+"/"+r.jour.slice(5,7),entrees:Number(r.entrees)||0,sorties:-(Number(r.sorties)||0)}));
  return <div className="stk-chartAnim flow"><ResponsiveContainer width="100%" height={240}><BarChart data={rows} margin={{top:8,right:4,left:0,bottom:0}}>
    <CartesianGrid stroke="var(--skin-line,#e2e8f0)" strokeOpacity={.7} vertical={false}/>
    <XAxis dataKey="jour" tick={axis} tickLine={false} axisLine={false} interval={4} dy={6}/>
    <YAxis tick={axis} tickLine={false} axisLine={false} width={30} allowDecimals={false} tickFormatter={v=>Math.abs(v)}/>
    <ReferenceLine y={0} stroke="var(--skin-muted,#94a3b8)" strokeOpacity={.6}/>
    <Tooltip cursor={{fill:"var(--skin-line,#e2e8f0)",fillOpacity:.35}} content={<Tip unit="pièce(s)"/>}/>
    <Bar dataKey="entrees" name="Entrées" fill="url(#stkg-in)" radius={[3,3,0,0]} maxBarSize={14} isAnimationActive={false}/>
    <Bar dataKey="sorties" name="Sorties" fill="url(#stkg-out)" radius={[3,3,0,0]} maxBarSize={14} isAnimationActive={false}/>
  </BarChart></ResponsiveContainer></div>;
}
// Classement horizontal en HTML : libellé, barre proportionnelle et valeur lisible.
export function Ranked({rows,k,v,tone,fmtV,empty}){
  const list=(rows||[]).slice(0,8);
  if(!list.length)return <p className="stk-meta">{empty}</p>;
  const max=Math.max(...list.map(r=>Number(r[v])||0),1);
  return <ol className={"stk-rank stk-chartAnim t-"+tone}>{list.map((r,i)=><li key={r[k]} style={{"--i":i}}><span className="n">{i+1}</span><span className="l" title={r[k]}>{r[k]}</span>
    <span className="bar"><i style={{width:Math.max(3,(Number(r[v])||0)/max*100)+"%"}}/></span><b>{fmtV(Number(r[v])||0)}</b></li>)}
    <li className="sum"><span/><span className="l">Total</span><span/><b>{fmtV(list.reduce((a,r)=>a+(Number(r[v])||0),0))}</b></li></ol>;
}
// Anneau avec total au centre (répartition de la santé du catalogue, etc.).
export function Donut({data,center,sub,height=200}){
  const rows=data.filter(d=>d.value>0);
  const total=rows.reduce((a,d)=>a+d.value,0);
  return <div className="stk-donut stk-chartAnim" style={{height}}>
    <ResponsiveContainer width="100%" height="100%"><PieChart>
      <Pie data={rows.length?rows:[{name:"—",value:1,color:"var(--skin-line,#e2e8f0)"}]} dataKey="value" nameKey="name" innerRadius="68%" outerRadius="96%" paddingAngle={rows.length>1?2:0} stroke="none" isAnimationActive={false} startAngle={90} endAngle={-270}>
        {(rows.length?rows:[{color:"var(--skin-line,#e2e8f0)"}]).map((d,i)=><Cell key={i} fill={d.color}/>)}
      </Pie>
      {rows.length>0&&<Tooltip content={({active,payload})=>active&&payload?.length?<div className="stk-tip"><div><i style={{background:payload[0].payload.color}}/>{payload[0].name}<b>{fmt(payload[0].value)} · {Math.round(payload[0].value/total*100)} %</b></div></div>:null}/>}
    </PieChart></ResponsiveContainer>
    <div className="stk-donutCenter"><strong>{center}</strong><span>{sub}</span></div>
  </div>;
}
