// Graphiques modernes du tableau de bord Stock : courbes lissées à dégradé, barres horizontales arrondies,
// anneau segmenté. Animations Recharts natives (rejouées quand les filtres changent, coupées si l'utilisateur réduit les animations).
import React,{useId} from "react";
import {ResponsiveContainer,AreaChart,Area,BarChart,Bar,XAxis,YAxis,Tooltip,CartesianGrid,PieChart,Pie,Cell,LabelList} from "recharts";
import {fmt,money} from "./stockShared.jsx";
import {month} from "./stockCharts.jsx";

const reduced=()=>typeof window!=="undefined"&&window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const anim=(d=900,delay=0)=>({isAnimationActive:!reduced(),animationDuration:d,animationBegin:delay,animationEasing:"ease-out"});
const axis={fontSize:11,fill:"var(--apx-muted)"};
const grid="var(--apx-chart-grid, var(--apx-border))";

// Infobulle : titre, une ligne par série visible, total si plusieurs séries.
function DashTip({active,payload,label,fmtV}){
  if(!active||!payload?.length)return null;
  const total=payload.reduce((a,p)=>a+(Number(p.value)||0),0);
  return <div className="stk-dtip"><strong>{label}</strong>
    {payload.map(p=><div key={p.dataKey}><i style={{background:p.color||p.stroke}}/><span>{p.name}</span><b>{fmtV(p.value)}</b></div>)}
    {payload.length>1&&<div className="tot"><span>Total</span><b>{fmtV(total)}</b></div>}</div>;
}

// Courbes lissées empilées avec dégradé (consommation ou coût par mois).
export function TrendArea({data,series,money:m,height=280}){
  const uid=useId().replace(/:/g,"");
  const rows=data.map(r=>({...r,label:data.length>6?month(r.mois)+" "+String(r.mois).slice(2,4):month(r.mois)}));
  const fmtV=v=>m?money(v):fmt(v);
  return <ResponsiveContainer width="100%" height={height}><AreaChart data={rows} margin={{top:10,right:10,left:0,bottom:0}}>
    <defs>{series.map(([k,,c])=><linearGradient key={k} id={uid+k} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={c} stopOpacity={.38}/><stop offset="95%" stopColor={c} stopOpacity={0}/></linearGradient>)}</defs>
    <CartesianGrid stroke={grid} strokeDasharray="3 4" vertical={false}/>
    <XAxis dataKey="label" tick={axis} tickLine={false} axisLine={false} tickMargin={10} interval="preserveStartEnd" minTickGap={8}/>
    <YAxis tick={axis} tickLine={false} axisLine={false} width={m?56:34} allowDecimals={false} tickFormatter={v=>m?money(v,true).replace(" DA",""):fmt(v)}/>
    <Tooltip cursor={{stroke:"var(--apx-muted)",strokeDasharray:"4 4",strokeOpacity:.6}} content={<DashTip fmtV={fmtV}/>}/>
    {series.map(([k,l,c],i)=><Area key={k} type="monotone" dataKey={k} name={l} stackId="s" stroke={c} strokeWidth={2.4} fill={"url(#"+uid+k+")"}
      dot={false} activeDot={{r:5,strokeWidth:2,stroke:"var(--apx-surface)",fill:c}} {...anim(1000,i*120)}/>)}
  </AreaChart></ResponsiveContainer>;
}

// Entrées et sorties sur 30 jours : deux courbes superposées.
export function FlowArea({data,height=240}){
  const uid=useId().replace(/:/g,"");
  const rows=data.map(r=>({jour:r.jour.slice(8,10)+"/"+r.jour.slice(5,7),entrees:Number(r.entrees)||0,sorties:Number(r.sorties)||0}));
  const S=[["entrees","Entrées","var(--apx-success)"],["sorties","Sorties","var(--apx-danger)"]];
  return <ResponsiveContainer width="100%" height={height}><AreaChart data={rows} margin={{top:10,right:10,left:0,bottom:0}}>
    <defs>{S.map(([k,,c])=><linearGradient key={k} id={uid+k} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={c} stopOpacity={.3}/><stop offset="95%" stopColor={c} stopOpacity={0}/></linearGradient>)}</defs>
    <CartesianGrid stroke={grid} strokeDasharray="3 4" vertical={false}/>
    <XAxis dataKey="jour" tick={axis} tickLine={false} axisLine={false} tickMargin={10} interval="preserveStartEnd" minTickGap={18}/>
    <YAxis tick={axis} tickLine={false} axisLine={false} width={34} allowDecimals={false}/>
    <Tooltip cursor={{stroke:"var(--apx-muted)",strokeDasharray:"4 4",strokeOpacity:.6}} content={<DashTip fmtV={v=>fmt(v)+" pièce(s)"}/>}/>
    {S.map(([k,l,c],i)=><Area key={k} type="monotone" dataKey={k} name={l} stroke={c} strokeWidth={2.2} fill={"url(#"+uid+k+")"} dot={false}
      activeDot={{r:4.5,strokeWidth:2,stroke:"var(--apx-surface)",fill:c}} {...anim(900,i*150)}/>)}
  </AreaChart></ResponsiveContainer>;
}

// Libellé long (nom de machine) coupé entre les mots sur deux lignes au plus ; le nom entier reste dans l'infobulle.
const LINE_MAX=21;
const cut=s=>s.length>LINE_MAX?s.slice(0,LINE_MAX-1).trimEnd()+"…":s;
export function twoLines(text){
  const tag=String(text).match(/^(.+) (\([^()]+\))$/);if(tag&&String(text).length>LINE_MAX)return [cut(tag[1]),tag[2]];
  const words=String(text).split(/\s+/);let first=words.shift()||"";
  while(words.length&&(first+" "+words[0]).length<=LINE_MAX)first+=" "+words.shift();
  return words.length?[cut(first),cut(words.join(" "))]:[cut(first)];
}
function LongTick({x,y,payload}){
  const lines=twoLines(payload.value);
  return <text x={x} y={y} textAnchor="end" style={{fontSize:12,fontWeight:600,fill:"var(--apx-text)"}}>
    {lines.map((l,i)=><tspan key={i} x={x} dy={i?"1.15em":lines.length>1?"-.22em":".355em"}>{l}</tspan>)}</text>;
}

// Classement en barres horizontales arrondies, valeur au bout de la barre.
export function HBars({rows,k,v,color="var(--apx-chart-1)",fmtV=fmt,empty,max=8,longLabels=false}){
  const uid=useId().replace(/:/g,"");
  const list=(rows||[]).slice(0,max).map(r=>({name:String(r[k]??"—"),value:Number(r[v])||0}));
  if(!list.length)return <p className="stk-meta stk-dEmpty">{empty}</p>;
  const h=Math.max(150,list.length*38+16);
  return <ResponsiveContainer width="100%" height={h}><BarChart data={list} layout="vertical" margin={{top:4,right:64,left:4,bottom:4}} barCategoryGap={9}>
    <defs><linearGradient id={uid} x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stopColor={color} stopOpacity={.55}/><stop offset="100%" stopColor={color} stopOpacity={1}/></linearGradient></defs>
    <XAxis type="number" hide domain={[0,"dataMax"]}/>
    <YAxis type="category" dataKey="name" width={longLabels?148:112} interval={0} tick={longLabels?<LongTick/>:{...axis,fill:"var(--apx-text)",fontWeight:600}} tickLine={false} axisLine={false}
      tickFormatter={s=>!longLabels&&s.length>16?s.slice(0,15)+"…":s}/>
    <Tooltip cursor={{fill:"var(--apx-primary-soft)",fillOpacity:.5}} content={<DashTip fmtV={fmtV}/>}/>
    <Bar dataKey="value" name="Valeur" fill={"url(#"+uid+")"} radius={[0,8,8,0]} background={{fill:"var(--apx-surface-2)",radius:8}} {...anim(900)}>
      <LabelList dataKey="value" position="right" formatter={x=>String(fmtV(x)).replace(/\s/g,"\u00a0")} style={{fontSize:12,fontWeight:700,fill:"var(--apx-text)"}}/>
    </Bar>
  </BarChart></ResponsiveContainer>;
}

// Anneau segmenté arrondi avec total au centre.
export function Ring({data,center,sub,size=190}){
  const rows=data.filter(d=>d.value>0),total=rows.reduce((a,d)=>a+d.value,0);
  const list=rows.length?rows:[{name:"—",value:1,color:"var(--apx-border)"}];
  return <div className="stk-ring" style={{width:size,height:size}}>
    <ResponsiveContainer width="100%" height="100%"><PieChart>
      <Pie data={list} dataKey="value" nameKey="name" innerRadius="72%" outerRadius="100%" paddingAngle={rows.length>1?3:0} cornerRadius={rows.length>1?6:0}
        stroke="none" startAngle={90} endAngle={-270} {...anim(1000)}>{list.map((d,i)=><Cell key={i} fill={d.color}/>)}</Pie>
      {rows.length>0&&<Tooltip content={({active,payload})=>active&&payload?.length?<div className="stk-dtip"><div><i style={{background:payload[0].payload.color}}/><span>{payload[0].name}</span><b>{fmt(payload[0].value)} · {Math.round(payload[0].value/total*100)} %</b></div></div>:null}/>}
    </PieChart></ResponsiveContainer>
    <div className="stk-ringCenter"><strong>{center}</strong><span>{sub}</span></div>
  </div>;
}
