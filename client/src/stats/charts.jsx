// Composants graphiques réutilisables du module Statistiques (Recharts).
import React from "react";
import {
 ResponsiveContainer,AreaChart,Area,LineChart,Line,BarChart,Bar,ComposedChart,
 XAxis,YAxis,CartesianGrid,Tooltip,Legend,PieChart,Pie,Cell
} from "recharts";
import {ArrowDownRight,ArrowUpRight,Minus,Info} from "lucide-react";

const lang=()=>{try{return localStorage.getItem("engineering_language")==="en"?"en-GB":"fr-FR";}catch{return "fr-FR";}};
export const fmt=(v,digits=1)=>v===null||v===undefined||!Number.isFinite(Number(v))?"—":
 new Intl.NumberFormat(lang(),{maximumFractionDigits:digits}).format(Number(v));
export const COLORS={primary:"var(--sm-accent)",secondary:"var(--sm-accent2)",orange:"#f4a261",red:"#ff7d88",violet:"#a798fc",blue:"#76aaff",green:"#41cfa7",muted:"var(--sm-subtle)"};

const axis={stroke:"var(--sm-subtle)",fontSize:10,tickLine:false,axisLine:false};
const grid=<CartesianGrid stroke="var(--sm-grid)" strokeDasharray="4 6" vertical={false}/>;
const anim={isAnimationActive:true,animationDuration:450};

/** Infobulle riche : libellé de la période, valeurs et comparaison. */
function RichTooltip({active,payload,label,units={},prevLabelKey="prevLabel"}){
 if(!active||!payload?.length)return null;
 const row=payload[0]?.payload||{};
 return <div className="sm-tip" role="status">
  <strong>{label}</strong>
  {payload.map(p=>{const isPrev=String(p.dataKey).startsWith("prev_");
   return <div key={p.dataKey}><i style={{background:p.color||p.stroke||p.fill}}/>
    <span>{p.name}{isPrev&&row[prevLabelKey]?" ("+row[prevLabelKey]+")":""}</span>
    <b>{fmt(p.value)}{units[p.dataKey]?" "+units[p.dataKey]:""}</b></div>;})}
 </div>;
}

/** Carte KPI : valeur, variation vs période précédente, mini-courbe. */
export function KpiCard({label,value,unit="",delta,goodWhenUp=true,spark=[],icon:Icon,tone="cyan",badge,hint,loading}){
 const dir=delta===null||delta===undefined?0:delta>0.5?1:delta<-0.5?-1:0;
 const good=dir===0?null:(dir>0)===goodWhenUp;
 const Arrow=dir>0?ArrowUpRight:dir<0?ArrowDownRight:Minus;
 const color=tone==="orange"?COLORS.orange:tone==="violet"?COLORS.violet:tone==="green"?COLORS.green:tone==="blue"?COLORS.blue:tone==="red"?COLORS.red:COLORS.primary;
 return <article className={"sm-kpi sm-kpi2 sm-kpi-"+tone} aria-busy={loading?"true":"false"}>
  <div className="sm-kpiTop"><span className="sm-kpiIcon">{Icon&&<Icon size={20}/>}</span>{badge&&<span className="sm-kpiBadge" title={badge}>{badge}</span>}</div>
  {loading?<div className="sm-skel sm-skel-num"/>:<div className="sm-kpiNumber">{value===null||value===undefined?"—":fmt(value)}{value!==null&&value!==undefined&&unit?<small> {unit}</small>:null}</div>}
  <h3>{label}</h3>
  <div className="sm-kpiFoot">
   {loading?<span className="sm-skel sm-skel-line"/>:<span className={"sm-delta "+(good===null?"neutral":good?"good":"bad")} title="Variation par rapport à la période précédente">
    <Arrow size={13}/>{delta===null||delta===undefined?"n.d.":(delta>0?"+":"")+fmt(delta)+" %"}</span>}
   <div className="sm-spark" aria-hidden="true">{!loading&&spark.some(v=>v!==null&&v!==undefined)&&<ResponsiveContainer width="100%" height={34}>
    <AreaChart data={spark.map((v,i)=>({i,v}))} margin={{top:3,right:0,bottom:0,left:0}}>
     <defs><linearGradient id={"spark-"+tone} x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor={color} stopOpacity={.35}/><stop offset="100%" stopColor={color} stopOpacity={0}/></linearGradient></defs>
     <Area type="monotone" dataKey="v" stroke={color} strokeWidth={2} fill={"url(#spark-"+tone+")"} connectNulls isAnimationActive={false} dot={false}/>
    </AreaChart></ResponsiveContainer>}</div>
  </div>
  {hint&&<p>{hint}</p>}
 </article>;
}

/** Panneau standard avec en-tête. */
export function Panel({eyebrow,title,subtitle,icon:Icon,extra,children,className=""}){
 return <article className={"sm-panel "+className}>
  <div className="sm-panelHead"><div>{eyebrow&&<span className="sm-eyebrow">{eyebrow}</span>}<h3>{title}</h3>{subtitle&&<p>{subtitle}</p>}</div>
   <div className="sm-panelTopRight">{extra}{Icon&&<span className="sm-panelIcon"><Icon size={18}/></span>}</div></div>
  {children}
 </article>;
}

export const Skeleton=({height=240})=><div className="sm-skel" style={{height}} aria-label="Chargement"/>;
export const Empty=({text="Aucune donnée sur la sélection."})=><div className="sm-noData"><Info size={18}/>{text}</div>;
const hasValues=(data,keys)=>data.some(r=>keys.some(k=>Number(r[k])>0));

/** Courbe/aire chronologique avec période précédente en pointillé. */
export function TimeChart({data,series,height=260,loading,unit="",showPrevious=true,type="area",empty}){
 if(loading)return <Skeleton height={height}/>;
 if(!data.length||!hasValues(data,series.map(s=>s.key)))return <Empty text={empty}/>;
 const units=Object.fromEntries(series.flatMap(s=>[[s.key,unit],["prev_"+s.key,unit]]));
 const Chart=type==="line"?LineChart:AreaChart;
 return <div className="sm-chartBox" style={{height}}><ResponsiveContainer width="100%" height="100%">
  <Chart data={data} margin={{top:10,right:12,bottom:0,left:-12}}>
   <defs>{series.map(s=><linearGradient key={s.key} id={"grad-"+s.key} x1="0" x2="0" y1="0" y2="1">
    <stop offset="0%" stopColor={s.color} stopOpacity={.32}/><stop offset="100%" stopColor={s.color} stopOpacity={0}/></linearGradient>)}</defs>
   {grid}<XAxis dataKey="label" {...axis} minTickGap={14}/><YAxis {...axis} width={42} allowDecimals={false}/>
   <Tooltip content={<RichTooltip units={units}/>} cursor={{stroke:"var(--sm-muted)",strokeDasharray:"3 5"}}/>
   <Legend iconType="circle" iconSize={8} wrapperStyle={{fontSize:11,color:"var(--sm-muted)"}}/>
   {showPrevious&&series.map(s=>type==="line"
    ?<Line key={"p"+s.key} type="monotone" dataKey={"prev_"+s.key} name={s.name+" · période préc."} stroke={s.color} strokeOpacity={.5} strokeDasharray="5 5" dot={false} connectNulls {...anim}/>
    :<Area key={"p"+s.key} type="monotone" dataKey={"prev_"+s.key} name={s.name+" · période préc."} stroke={s.color} strokeOpacity={.5} strokeDasharray="5 5" fill="none" dot={false} connectNulls {...anim}/>)}
   {series.map(s=>type==="line"
    ?<Line key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={s.color} strokeWidth={2.6} dot={false} activeDot={{r:5}} connectNulls {...anim}/>
    :<Area key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={s.color} strokeWidth={2.6} fill={"url(#grad-"+s.key+")"} activeDot={{r:5}} connectNulls {...anim}/>)}
  </Chart></ResponsiveContainer></div>;
}

/** Barres groupées verticales (avec courbe optionnelle sur axe droit, ex. taux %). */
export function GroupedBars({data,bars,line,height=260,loading,stacked=false,empty}){
 if(loading)return <Skeleton height={height}/>;
 if(!data.length||!hasValues(data,bars.map(b=>b.key)))return <Empty text={empty}/>;
 const units=Object.fromEntries([...bars.map(b=>[b.key,b.unit||""]),...(line?[[line.key,line.unit||""]]:[])]);
 return <div className="sm-chartBox" style={{height}}><ResponsiveContainer width="100%" height="100%">
  <ComposedChart data={data} margin={{top:10,right:line?4:12,bottom:0,left:-12}}>
   {grid}<XAxis dataKey="label" {...axis} minTickGap={10}/><YAxis yAxisId="l" {...axis} width={42} allowDecimals={false}/>
   {line&&<YAxis yAxisId="r" orientation="right" {...axis} width={38} domain={[0,100]} unit="%"/>}
   <Tooltip content={<RichTooltip units={units}/>} cursor={{fill:"var(--sm-hover)"}}/>
   <Legend iconType="circle" iconSize={8} wrapperStyle={{fontSize:11,color:"var(--sm-muted)"}}/>
   {bars.map(b=><Bar key={b.key} yAxisId="l" dataKey={b.key} name={b.name} fill={b.color} radius={stacked?0:[5,5,0,0]} maxBarSize={28} stackId={stacked?"s":undefined} {...anim}/>)}
   {line&&<Line yAxisId="r" type="monotone" dataKey={line.key} name={line.name} stroke={line.color} strokeWidth={2.4} dot={{r:3}} connectNulls {...anim}/>}
  </ComposedChart></ResponsiveContainer></div>;
}

/** Classement en barres horizontales. */
export function RankBars({items,unit="",color=COLORS.primary,height,loading,empty,valueName="Valeur"}){
 const h=height||Math.max(160,items.length*32+30);
 if(loading)return <Skeleton height={h}/>;
 if(!items.length)return <Empty text={empty}/>;
 return <div className="sm-chartBox" style={{height:h}}><ResponsiveContainer width="100%" height="100%">
  <BarChart data={items} layout="vertical" margin={{top:0,right:40,bottom:0,left:0}}>
   <CartesianGrid stroke="var(--sm-grid)" strokeDasharray="4 6" horizontal={false}/>
   <XAxis type="number" {...axis} hide/><YAxis type="category" dataKey="name" {...axis} width={110} tick={{fill:"var(--sm-text)",fontSize:11}}/>
   <Tooltip content={<RichTooltip units={{value:unit}}/>} cursor={{fill:"var(--sm-hover)"}}/>
   <Bar dataKey="value" name={valueName} fill={color} radius={[0,6,6,0]} maxBarSize={20} label={{position:"right",fill:"var(--sm-muted)",fontSize:10,formatter:v=>fmt(v)}} {...anim}/>
  </BarChart></ResponsiveContainer></div>;
}

/** Anneau de répartition. */
export function Donut({parts,center,centerLabel,loading,empty}){
 if(loading)return <Skeleton height={220}/>;
 const total=parts.reduce((a,p)=>a+p.value,0);
 if(!total)return <Empty text={empty}/>;
 return <div className="sm-donut2">
  <div className="sm-donutChart"><ResponsiveContainer width="100%" height={200}>
   <PieChart><Pie data={parts} dataKey="value" nameKey="label" innerRadius="66%" outerRadius="92%" paddingAngle={parts.filter(p=>p.value).length>1?2:0} stroke="none" {...anim}>
    {parts.map(p=><Cell key={p.label} fill={p.color}/>)}</Pie>
    <Tooltip content={<RichTooltip/>}/></PieChart></ResponsiveContainer>
   <div className="sm-donutCenter"><strong>{center}</strong><small>{centerLabel}</small></div></div>
  <ul className="sm-donutLegend2">{parts.map(p=><li key={p.label}><i style={{background:p.color}}/><span>{p.label}</span>
   <strong>{fmt(p.value,0)}</strong><small>{fmt(p.value/total*100)} %</small></li>)}</ul>
 </div>;
}
