// Composants graphiques réutilisables du module Statistiques (Recharts).
import React from "react";
import {
 ResponsiveContainer,AreaChart,Area,LineChart,Line,BarChart,Bar,ComposedChart,
 XAxis,YAxis,ZAxis,CartesianGrid,Tooltip,Legend,PieChart,Pie,Cell,ScatterChart,Scatter,ReferenceLine,ReferenceArea
} from "recharts";
import {ArrowDownRight,ArrowUpRight,Minus,Info} from "lucide-react";

const lang=()=>{try{return localStorage.getItem("engineering_language")==="en"?"en-GB":"fr-FR";}catch{return "fr-FR";}};
export const fmt=(v,digits=1)=>v===null||v===undefined||!Number.isFinite(Number(v))?"—":
 new Intl.NumberFormat(lang(),{maximumFractionDigits:digits}).format(Number(v));
export const COLORS={primary:"var(--sm-accent)",secondary:"var(--sm-accent2)",orange:"var(--apx-warning)",red:"var(--apx-danger)",violet:"var(--apx-violet)",blue:"var(--apx-chart-1)",green:"var(--apx-success)",muted:"var(--sm-subtle)"};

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

/** Pareto : barres (heures d'arrêt) + courbe du pourcentage cumulé, repère 80 %. */
export function ParetoChart({items,height=300,loading,empty}){
 if(loading)return <Skeleton height={height}/>;
 if(!items.length)return <Empty text={empty}/>;
 const Tip=({active,payload})=>{if(!active||!payload?.length)return null;const r=payload[0].payload;
  return <div className="sm-tip" role="status"><strong>{r.name}{r.designation?" · "+r.designation:""}</strong>
   <div><i style={{background:COLORS.orange}}/><span>Temps d'arrêt</span><b>{fmt(r.hours)} h</b></div>
   <div><i style={{background:COLORS.muted}}/><span>Pannes</span><b>{fmt(r.pannes,0)}</b></div>
   <div><i style={{background:COLORS.primary}}/><span>Cumul</span><b>{fmt(r.cumPct)} %</b></div></div>;};
 return <div className="sm-chartBox" style={{height}}><ResponsiveContainer width="100%" height="100%">
  <ComposedChart data={items} margin={{top:10,right:4,bottom:0,left:-12}}>
   {grid}<XAxis dataKey="name" {...axis} interval={0} angle={-35} textAnchor="end" height={54} tick={{fill:"var(--sm-subtle)",fontSize:9}}/>
   <YAxis yAxisId="l" {...axis} width={42} unit=" h"/>
   <YAxis yAxisId="r" orientation="right" {...axis} width={38} domain={[0,100]} unit="%"/>
   <Tooltip content={<Tip/>} cursor={{fill:"var(--sm-hover)"}}/>
   <Legend iconType="circle" iconSize={8} wrapperStyle={{fontSize:11,color:"var(--sm-muted)"}}/>
   <ReferenceLine yAxisId="r" y={80} stroke={COLORS.red} strokeDasharray="5 5" strokeOpacity={.7} label={{value:"80 %",position:"insideTopRight",fill:COLORS.red,fontSize:10}}/>
   <Bar yAxisId="l" dataKey="hours" name="Temps d'arrêt (h)" fill={COLORS.orange} radius={[5,5,0,0]} maxBarSize={30} {...anim}/>
   <Line yAxisId="r" type="monotone" dataKey="cumPct" name="Cumul (%)" stroke={COLORS.primary} strokeWidth={2.4} dot={{r:3}} {...anim}/>
  </ComposedChart></ResponsiveContainer></div>;
}

/** Nuage MTBF × MTTR : chaque point est une machine critique, quadrants séparés par les médianes. */
export function MtbfMttrScatter({items,mtbfRef,mttrRef,height=340,loading,empty}){
 if(loading)return <Skeleton height={height}/>;
 if(!items.length)return <Empty text={empty}/>;
 const color=r=>r.mtbf<mtbfRef&&r.mttr>mttrRef?COLORS.red:r.mtbf<mtbfRef?COLORS.orange:r.mttr>mttrRef?COLORS.blue:COLORS.green;
 const Tip=({active,payload})=>{if(!active||!payload?.length)return null;const r=payload[0].payload;
  return <div className="sm-tip" role="status"><strong>{r.tag}{r.designation?" · "+r.designation:""}</strong>
   <div><i style={{background:COLORS.violet}}/><span>MTBF</span><b>{fmt(r.mtbf)} h</b></div>
   <div><i style={{background:COLORS.blue}}/><span>MTTR</span><b>{fmt(r.mttr)} min</b></div>
   <div><i style={{background:COLORS.muted}}/><span>Pannes</span><b>{fmt(r.pannes,0)}</b></div></div>;};
 const xMax=Math.max(...items.map(r=>r.mtbf))*1.08||1,yMax=Math.max(...items.map(r=>r.mttr))*1.1||1;
 return <div className="sm-chartBox" style={{height}}><ResponsiveContainer width="100%" height="100%">
  <ScatterChart margin={{top:14,right:16,bottom:14,left:-4}}>
   <CartesianGrid stroke="var(--sm-grid)" strokeDasharray="4 6"/>
   <ReferenceArea x1={0} x2={mtbfRef} y1={mttrRef} y2={yMax} fill={COLORS.red} fillOpacity={.07} stroke="none"/>
   <XAxis type="number" dataKey="mtbf" name="MTBF" unit=" h" domain={[0,Math.ceil(xMax)]} {...axis}
    label={{value:"MTBF (h) → plus fiable",position:"insideBottomRight",offset:-8,fill:"var(--sm-muted)",fontSize:10}}/>
   <YAxis type="number" dataKey="mttr" name="MTTR" unit=" min" domain={[0,Math.ceil(yMax)]} {...axis} width={62}
    label={{value:"MTTR (min) ↑ réparation longue",angle:-90,position:"insideLeft",offset:14,fill:"var(--sm-muted)",fontSize:10,style:{textAnchor:"middle"}}}/>
   <ZAxis type="number" dataKey="pannes" range={[50,260]} name="Pannes"/>
   <ReferenceLine x={mtbfRef} stroke="var(--sm-muted)" strokeDasharray="4 4"/>
   <ReferenceLine y={mttrRef} stroke="var(--sm-muted)" strokeDasharray="4 4"/>
   <Tooltip content={<Tip/>} cursor={{strokeDasharray:"3 5"}}/>
   <Scatter data={items} {...anim}>{items.map(r=><Cell key={r.tag} fill={color(r)} fillOpacity={.85}/>)}</Scatter>
  </ScatterChart></ResponsiveContainer>
  <ul className="sm-quadLegend">
   <li><i style={{background:COLORS.red}}/>Fréquentes et longues : priorité</li>
   <li><i style={{background:COLORS.orange}}/>Fréquentes mais courtes</li>
   <li><i style={{background:COLORS.blue}}/>Rares mais longues</li>
   <li><i style={{background:COLORS.green}}/>Rares et courtes</li>
  </ul></div>;
}

const DAYS=["Lun","Mar","Mer","Jeu","Ven","Sam","Dim"];
/** Carte de chaleur jour de la semaine × heure de la panne. */
export function Heatmap({data,loading,empty}){
 if(loading)return <Skeleton height={260}/>;
 if(!data.counted)return <Empty text={empty}/>;
 const {grid,max,byDay,byHour}=data;
 const bg=v=>v?`color-mix(in srgb, ${COLORS.orange} ${Math.round(18+v/max*82)}%, transparent)`:"var(--sm-track)";
 return <div className="sm-heatWrap"><table className="sm-heat" aria-label="Pannes par jour de la semaine et heure">
  <thead><tr><th/>{byHour.map((_,h)=><th key={h} scope="col">{h%2===0?String(h).padStart(2,"0"):""}</th>)}<th scope="col" className="sm-heatTot">Total</th></tr></thead>
  <tbody>{grid.map((row,d)=><tr key={d}><th scope="row">{DAYS[d]}</th>
   {row.map((v,h)=><td key={h} style={{background:bg(v)}} title={DAYS[d]+" "+String(h).padStart(2,"0")+"h : "+v+" panne(s)"}>{v||""}</td>)}
   <td className="sm-heatTot">{byDay[d]}</td></tr>)}
   <tr className="sm-heatFoot"><th scope="row">Total</th>{byHour.map((v,h)=><td key={h}>{v||""}</td>)}<td className="sm-heatTot">{data.counted}</td></tr></tbody>
 </table></div>;
}
