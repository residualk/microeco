import { useState, useMemo, useEffect, useRef, useCallback } from "react";

const T={bg:"#0a0f14",surface:"#111820",border:"#1e2d3d",text:"#e8eef4",
  muted:"#c0cfdf",faint:"#a0b6cb",green:"#34d399",blue:"#73b8ff",
  purple:"#a78bfa",orange:"#fb923c",yellow:"#fbbf24",teal:"#2dd4bf",
  red:"#f87171",axis:"#7790a9",grid:"rgba(42,63,82,0.4)"};

const GW=580,GH=500,MG={top:38,right:46,bottom:42,left:52};
const SW=GW+MG.left+MG.right,SH=GH+MG.top+MG.bottom,yAX=MG.top+GH;
const cvX=(x,XM)=>MG.left+(x/XM)*GW;
const cvY=(y,YM)=>MG.top+GH-(y/YM)*GH;

// p = Px/Py, m = M/Py. The lesson uses interior choices only.
const a=1.2,C=8.4;
function demand(M,Px,Py,b){
  const p=Px/Py;
  if(!(p>0&&p<a))return null;
  const r=p/(a-p),x=(C-M/Py-b*Math.log(r))/(a-p),y=M/Py-p*x;
  if(!(x>1e-8&&y>1e-8))return null;
  return {x,y,u:y-b*r,slope:(x-a*b/(p*(a-p)))/(Py*(a-p))};
}
function compute(M,Px,Py,Pn,b){
  const first=demand(M,Px,Py,b),last=demand(M,Pn,Py,b);
  if(!first||!last)return null;
  const r=Pn/(a*Py-Pn),y2=first.u+b*r,x2=(C-y2-b*Math.log(r))/a;
  if(!(x2>1e-8&&y2>1e-8))return null;
  const Mc=Pn*x2+Py*y2,line=(m,p)=>({y0:m/Py,sl:p/Py});
  return {x1:first.x,y1:first.y,x2,y2,x3:last.x,y3:last.y,U1:first.u,U3:last.u,Mc,
    SE:clean(x2-first.x),IE:clean(last.x-x2),PE:clean(last.x-first.x),
    dxdM:-1/(a*Py-Px),slope:first.slope,BL1:line(M,Px),BLC:line(Mc,Pn)};
}
function calcAxes(D,base){
  return {XM:Math.max(7,Math.ceil(1.22*Math.max(D.x1,D.x2,D.x3,base?.x||0))),
    YM:Math.max(7.5,Math.ceil(1.06*Math.max(D.BL1.y0,D.BLC.y0,base?.y0||0)*2)/2)};
}
function mkIC(u,b,XM,YM){
  // U is increasing in y. Bracket the root without evaluating a large exponential.
  const path=[];
  for(let i=0;i<=360;i++){
    const x=XM*i/360;
    let lo=u,hi=Math.max(u,C-a*x)+b;
    for(let j=0;j<36;j++){
      const y=(lo+hi)/2;
      if(Math.log((y-u)/b)<(C-a*x-y)/b)lo=y;else hi=y;
    }
    path.push((i?"L":"M")+cvX(x,XM).toFixed(2)+","+cvY(hi,YM).toFixed(2));
  }
  return path.join(" ");
}
function DemandCurve({M,Px,Py,Pn,b}){
  const lo=Math.min(Px,Pn),hi=Math.max(Px,Pn);
  const series=Array.from({length:101},(_,i)=>{
    const p=lo+(hi-lo)*i/100;
    return {p,d:demand(M,p,Py,b)};
  });
  const X=x=>MG.left+GW*x/(1.14*Math.max(...series.map(o=>o.d?.x||0)));
  const Y=p=>yAX-GH*p/(hi*1.12);
  return <svg viewBox={`0 0 ${SW} ${SH}`} role="img" aria-label="가격 구간의 x재 수요곡선" data-demand="true">
    <path d={`M${MG.left} 28V${yAX}H${SW-32}`} stroke={T.axis} strokeWidth="3" fill="none"/>
    <text x="18" y="22" fill={T.text}>Pₓ</text><text x={SW-26} y={yAX} fill={T.text}>x</text>
    <text x="29" y={yAX+20} fill={T.text}>0</text>
    <path d={series.map(({p,d},i)=>d?((series[i-1]?.d?"L":"M")+X(d.x)+" "+Y(p)):"").join(" ")} stroke={T.red} strokeWidth="5" fill="none"/>
    {[Px,Pn].map((p,i)=>{
      const x=demand(M,p,Py,b).x,c=i?T.green:T.blue;
      return <g key={i} fill={c} fontSize="21">
        <path d={`M${MG.left} ${Y(p)}H${X(x)}V${yAX}`} fill="none" stroke={c} strokeDasharray="6 6"/>
        <circle cx={X(x)} cy={Y(p)} r="9"/>
        <text x={X(x)-14} textAnchor="end" y={Y(p)+(p===hi?-16:32)}>{i?"E₃":"E₁"} ({fmt(x)}, {p})</text>
      </g>
    })}
  </svg>
}

function getTicks(v){
  if(!v||v<=0||!isFinite(v))return[];
  const r=v/7,m=Math.pow(10,Math.floor(Math.log10(r)));
  const s=Math.ceil(r/m)*m;const a=[];
  for(let t=s;t<=v*.97;t+=s)a.push(+(t.toFixed(6)));return a;
}

function Sld({lbl,min,max,step,val,set,vc=T.text}){
  const [draft,setDraft]=useState(null);
  function commit(input){
    if(input.value!==""&&input.validity.valid&&input.valueAsNumber!==val)set(input.valueAsNumber);
    setDraft(null);
  }
  return(<div style={{marginBottom:4}}>
    <div style={{display:"flex",justifyContent:"space-between",fontSize:13,marginBottom:2}}>
      <span style={{color:T.muted}}>{lbl}</span>
      <input className="value" aria-label={lbl+" 직접 입력"} type="number" style={{color:vc}}
        min={min} max={max} step={step} value={draft??val} title={min+" ~ "+max+" ("+step+" 간격)"}
        onChange={e=>setDraft(e.target.value)} onBlur={e=>commit(e.currentTarget)}
        onKeyDown={e=>{if(e.key==="Enter")e.currentTarget.blur();if(e.key==="Escape")setDraft(null)}}/>
    </div>
    <input type="range" aria-label={lbl} min={min} max={max} step={step} value={val}
      onChange={e=>set(parseFloat(e.target.value))}
      style={{width:"100%",accentColor:vc,height:3,cursor:"pointer"}}/>
  </div>);
}

function BLine({y0,sl,color,sw,da,op,XM,toX,toY}){
  const xi=y0/sl,ex=Math.min(xi,XM),ey=ex<xi?Math.max(0,y0-sl*XM):0;
  return(<line x1={toX(0)} y1={toY(y0)} x2={toX(ex)} y2={toY(ey)}
    stroke={color} strokeWidth={sw} opacity={op||1} strokeDasharray={da||undefined}/>);
}

const clean=v=>Math.abs(v)<1e-9?0:v;
const fmt=v=>String(+v.toFixed(3));
const signed=v=>(+fmt(v)>0?"+":"")+fmt(v);
function Compare({D,base,M,refM,step,save,Px,Pn,Py}){
  const income=!!base, delta=income?clean(D.x1-base.x):0;
  const rows=income?[
    ["A  기준",refM,base.x,base.y,T.blue],["A′  현재",M,D.x1,D.y1,T.green]
  ]:[
    ["E₁  처음",M,D.x1,D.y1,T.blue],
    ...(step===3?[["E₂  힉스 보상",D.Mc,D.x2,D.y2,T.orange]]:[]),
    ...(step>=2?[["E₃  가격 변경 후",M,D.x3,D.y3,T.green]]:[])
  ];
  const maxX=income?Math.max(base.x,D.x1):Math.max(D.x1,D.x2,D.x3);
  const change=v=>v>0?"증가":v<0?"감소":"불변";
  const result=income?(M===refM?"소득만 바꾸면 x는 어떻게 될까?":
    "소득 "+change(M-refM)+" · x "+change(delta)):
    step===0?"x재 가격이 "+(Pn<Px?"내리면":Pn>Px?"오르면":"그대로라면")+" 소비량은?":
    step===1?"새 가격에서 x를 얼마나 선택할까?":
    step===2?"가격 "+change(Pn-Px)+" · x "+change(D.PE):
    Pn===Px?"가격이 같아 두 효과 모두 0입니다.":
    D.IE*D.SE>0?"두 효과가 같은 방향입니다.":
    Math.abs(D.PE)<1e-9?"두 효과가 상쇄됩니다.":Math.abs(D.IE)>Math.abs(D.SE)?"소득효과 우세 · 기펜 현상":"대체효과 우세 · 일반 열등재";
  return <section className="compare">
    <div className="compare-head"><b>x재 소비량</b><span>{income?"소득 변화":"가격 변화"}</span></div>
    <div className="sub">{income?"가격 고정 · Pₓ = "+Px+"   Pᵧ = "+Py:"Pₓ "+Px+" → "+fmt(Pn)+"  ·  Pᵧ = "+Py}</div>
    <div className="quantities" aria-live="polite">
      {rows.map(([label,m,x,y,c])=><div className="bundle" key={label} data-x={x} data-y={y} data-income={m}>
        <div style={{color:c}}><b>{label}</b><span>M = {fmt(m)} · y = {fmt(y)}</span><strong>{fmt(x)}</strong></div>
        <div className="track"><div style={{background:c,width:(100*x/maxX)+"%"}}/></div>
      </div>)}
    </div>
    <div className="finding"><b>{result}</b>
      <div>{income?M===refM?"가격은 그대로 두고 소득 M을 조정하세요.":
        "Δx = "+signed(delta)+" · 이 구간에서 x는 열등재입니다.":
        step===0?"①을 눌러 예산선의 변화를 살펴보세요.":
        step===1?"②에서 새 선택점을 확인하세요.":
        step===2?"Δx = "+signed(D.PE)+" · ③에서 두 효과로 나눕니다.":
        "E₁ → E₂  대체효과 "+signed(D.SE)+"  ·  E₂ → E₃  소득효과 "+signed(D.IE)}</div>
    </div>
    {income?<button type="button" onClick={save}>현재 소득을 기준으로 저장</button>:
      step===3?<p>새 가격에서 처음과 같은 효용을 얻는 최소 지출은 {fmt(D.Mc)}입니다. 실제 소득은 {M}입니다.</p>:
      <p>{step===2?"처음과 같은 만족을 얻으려면 새 가격에서 최소 얼마가 필요할까요?":"소득과 y재 가격은 고정합니다. 파선은 예산선, 실선은 무차별곡선입니다."}</p>}
  </section>;
}
function Layer({label,on,toggle,kind}){
  return <button type="button" className={"layer "+kind} aria-pressed={on} onClick={toggle}>
    <i/>{label} {on?"켜짐":"꺼짐"}</button>;
}

export default function App(){
  const [M,setM]=useState(30),[Px,setPx]=useState(3),[Py,setPy]=useState(5);
  const [B,setB]=useState(.54),[Pn,setPn]=useState(2),[refM,setRefM]=useState(null);
  const [budget,setBudget]=useState(true),[ic,setIC]=useState(true);
  const [step,setStep]=useState(0),[fade,setFade]=useState(1);
  const [aPx,setAPx]=useState(Px),[anim,setAnim]=useState(false);
  const rafRef=useRef(null);
  const [curve,setCurve]=useState(false);
  const saved=refM!==null?demand(refM,Px,Py,B):null;
  const base=saved?{...saved,y0:refM/Py,sl:Px/Py}:null;
  const D=useMemo(()=>compute(M,Px,Py,refM===null?Pn:Px,B),[M,Px,Py,Pn,B,refM]);
  const invalid=!D||(refM!==null&&!base);
  const {XM,YM}=D?calcAxes(D,base):{XM:1,YM:1};
  const p1=D?mkIC(base?base.u:D.U1,B,XM,YM):"";
  const p3=D?mkIC(base?D.U1:D.U3,B,XM,YM):"";
  const toX=x=>cvX(x,XM),toY=y=>cvY(y,YM);
  const yTk=getTicks(YM);
  const same=base?M===refM:Px===Pn;

  useEffect(()=>{if(!anim)setAPx(Pn);},[Pn,anim]);

  const goStep=useCallback((t)=>{
    if(rafRef.current)cancelAnimationFrame(rafRef.current);
    setCurve(false);setRefM(null);setAnim(false);setStep(t);setFade(0);const dur=500;let t0=null;
    if(t===1&&budget){
      setAPx(Px);setAnim(true);const fr=Px,to=Pn;
      const loop=t=>{if(!t0)t0=t;const p=Math.min((t-t0)/dur,1),e=1-(1-p)**3;
        setAPx(fr+(to-fr)*e);setFade(e);
        if(p<1)rafRef.current=requestAnimationFrame(loop);
        else{setAPx(to);setFade(1);setAnim(false);}};
      rafRef.current=requestAnimationFrame(loop);
    }else{
      const loop=t=>{if(!t0)t0=t;const p=Math.min((t-t0)/dur,1);
        setFade(p);if(p<1)rafRef.current=requestAnimationFrame(loop);else setFade(1);};
      rafRef.current=requestAnimationFrame(loop);
    }
  },[Px,Pn,budget]);

  const doReset=useCallback(()=>{
    if(rafRef.current)cancelAnimationFrame(rafRef.current);
    setCurve(false);setStep(0);setFade(1);setAPx(Pn);setAnim(false);
  },[Pn]);

  function preset(kind){
    doReset();setB(.54);setPx(3);setPy(5);setPn(kind==="up"?4:kind==="wide"?1.5:2);
    setM(kind==="income"?36:30);setRefM(kind==="income"?30:null);
    setBudget(true);setIC(true);
  }
  function adjust(setter,value){
    doReset();setter(value);
    setRefM(null);
  }
  const sho=s=>!invalid&&step>=s,sF=s=>step>s?1:step===s?fade:0;
  const showNew=!!base||sho(1),showChoice=!!base||sho(2);
  const pCol=Pn<Px?T.green:Pn>Px?T.red:T.muted;
  const points=invalid?[]:base?[
    {x:base.x,y:base.y,l:same?"A=A′":"A",c:T.blue,op:1},
    ...(!same?[{x:D.x1,y:D.y1,l:"A′",c:T.green,op:1}]:[])
  ]:same&&sho(2)?[{x:D.x1,y:D.y1,l:sho(3)?"E₁=E₂=E₃":"E₁=E₃",c:T.blue,op:1}]:[
    {x:D.x1,y:D.y1,l:"E₁",c:T.blue,op:1},
    ...(sho(2)?[{x:D.x3,y:D.y3,l:"E₃",c:T.green,op:sF(2)}]:[]),
    ...(sho(3)?[{x:D.x2,y:D.y2,l:"E₂",c:T.orange,op:sF(3)}]:[])
  ];
  // Label actual x projections when there is room. Never shift a point to make its label fit.
  const labels=points.filter(o=>toX(o.x)>MG.left+23&&points.every(p=>p===o||
    Math.abs(toX(p.x)-toX(o.x))>13*(fmt(p.x).length+fmt(o.x).length)/2+12));
  const xTk=getTicks(XM).filter(v=>labels.every(p=>
    Math.abs(toX(p.x)-toX(v))>13*(fmt(p.x).length+fmt(v).length)/2+12));
  const guides=invalid?"":base?"A와 A′의 x좌표를 비교하세요. 소득을 바꾸면 두 예산선의 기울기는 어떻게 될까요?":[
    "가격을 바꾸기 전에 x재 소비량을 예측하세요. 각 선은 그래프 위의 버튼으로 켜고 끌 수 있습니다.",
    same?"가격이 같아서 두 예산선이 일치합니다.":budget?"y절편은 그대로입니다. 새 예산선이 어느 쪽으로 회전했는지 살펴보세요.":"예산선을 켜면 두 가격에서 살 수 있는 소비묶음을 비교할 수 있습니다.",
    "E₁과 E₃는 같은 소득으로 선택합니다. 두 점의 x좌표 차이가 가격효과입니다.",
    same?"세 선택점이 일치합니다.":
    "E₁과 E₂는 같은 무차별곡선 위에 있습니다. E₂에서 E₃로 갈 때는 가격을 고정하고 소득을 "+fmt(D.Mc)+"에서 "+M+"으로 바꿉니다."
  ][step];
  const panel={background:T.surface,border:`1px solid ${T.border}`,borderRadius:8};

  return(
  <div className={invalid?"model-invalid":""} style={{background:T.bg,color:T.text,
    fontFamily:'"Apple SD Gothic Neo","Noto Sans KR",system-ui,sans-serif',minHeight:"100vh"}}>
      <style>{`
  .value{width:55px;font:700 13px system-ui;text-align:right;border:1px solid #41566a;border-radius:4px;background:#0c141c;padding:0 2px}
  .presets{display:grid;grid-template-columns:repeat(2,1fr);gap:4px;margin:0 0 6px}
  .presets button{border-radius:5px;border:1px solid #557087;background:#142435;font-size:13px;color:#d7e8f6;padding:7px 2px;font-weight:700}
  .presets button[aria-pressed=true]{background:#164a46;border-color:#2dd4bf;color:#c7ffed}
  .presets button:hover{border-color:white}
  .bounds{background:#322a1d;color:#ffda7a;border-radius:4px;padding:4px 6px;margin:2px 0 6px;font-size:13px}
  .model-invalid .hs-main .controls{grid-column:1/-1!important;width:min(100%,520px);margin:0 auto}
  .model-invalid .hs-main{grid-template-columns:1fr!important}
  .model-invalid .hs-main>div:first-child,.model-invalid .hs-main~*,.model-invalid .model-result{display:none!important}
  .hs-main,.hs-main button,.hs-main~div{font-size:14px}
  .resets{display:grid;grid-template-columns:1fr 1fr;gap:6px}
  .resets button{background:#0d1821;color:#c0cfdf;border:1px solid #40556a!important;font-size:13px;text-align:center!important;border-radius:5px}
  .hs-main button{font-family:inherit;cursor:pointer}
  .hs-main button:focus-visible,.hs-main input:focus-visible{outline:3px solid #fbbf24;outline-offset:2px}
  .hs-main .controls,.stage .diagram{order:-1}
  .hs-main .stage{display:grid;grid-template-columns:minmax(380px,1.25fr) minmax(300px, .85fr);align-items:stretch;min-width:0}
  .compare{display:flex;flex-direction:column;justify-content:center;gap:14px;padding:18px 22px;background:#101e2a;border-left:1px solid #32485b;min-width:0}
  .compare-head,.bundle>div:first-child,.layers,.legend{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
  .compare-head b{font-size:21px}
  .compare-head span,.sub,.compare p,.bundle span{color:#b3c8da;font-size:13px}
  .sub{margin-top:-9px}
  .quantities{display:grid;gap:14px}
  .bundle strong{margin-left:auto;font-size:24px;font-variant-numeric:tabular-nums}
  .bundle b{font-size:15px}
  .track{height:12px;background:#283c4d;border-radius:3px;margin-top:4px}
  .track>div{height:100%;border-radius:3px}
  .finding{border-left:3px solid #2dd4bf;background:#142f37;padding:10px 12px;line-height:1.6;white-space:pre-line;color:#d1eeef;font-variant-numeric:tabular-nums}
  .finding b{font-size:15px;color:#72efdc}
  .compare p{margin:0;line-height:1.55}
  .compare button,.layer{background:#162737;border:1px solid #688197;color:#d3e5f5;border-radius:6px;padding:7px 10px}
  .compare button:hover,.layer:hover{border-color:#fff}
  .layers,.legend{justify-content:center;font-size:13px}
  .layer{font-size:13px!important}
  .layer[aria-pressed=true]{background:#174047;color:#e1fffa;border-color:#51cfc2}
  .layer i,.legend i{display:inline-block;width:24px;border-top:2px solid;vertical-align:middle;margin-right:6px}
  .layer.budget i{border-top-style:dashed}
  .layer.ic i{border-color:#7ebaff;border-width:3px}
  .diagram{min-width:0;padding:10px 8px 5px;align-self:center}
  .diagram svg text{font-family:system-ui,sans-serif;font-size:19px}
  .legend{min-height:22px}
  .legend span{font-weight:700}
  html.compact .hs-main .diagram svg{max-height:clamp(300px,calc(100dvh - 365px),470px)!important}
  html.compact .explain{display:none!important}
  .hs-main input[type=range]{margin:4px 0 6px}
  html.compact .effect-grid>div{padding:5px 8px!important}
  html.compact .effect-grid>div>div:last-child{display:none}
  html.compact .effect-grid>div:last-child{padding-block:3px!important}
  html.compact .effect-title{display:none!important}
  html.compact .effects:not(:has(.effect-grid)){display:none}
  @container (max-width:1080px){
    .hs-main .stage{grid-template-columns:1fr}
    .compare{padding:12px;gap:12px;border-left:0;border-top:1px solid #32485b}
    .compare-head b{font-size:18px}
    .bundle strong{font-size:20px}
    .quantities{gap:8px}
    .diagram{padding:8px 4px}
    .diagram svg text{font-size:23px}
  }
  @container (max-width:700px){
    .hs-main,.hs-cards,.hs-two{grid-template-columns:minmax(0,1fr)!important}
    .hs-main>div:nth-child(2){grid-row:1}
    .hs-main .stage{grid-row:2}
    .layer{padding-inline:6px}
    .diagram svg text{font-size:23px}
  }
  @media(min-width:680px) and (max-width:999px){
    html.compact.econviz-embedded #root>div{height:auto;overflow:visible}
    html.compact.econviz-embedded .hs-main>div:nth-child(2){max-height:none}
    html.compact.econviz-embedded .hs-main .diagram svg{max-height:314px!important}
    html.compact.econviz-embedded .compare{gap:8px;padding:9px 12px}
    html.compact.econviz-embedded .sub{margin-top:-4px}
    html.compact.econviz-embedded .compare p{display:none}
    html.compact.econviz-embedded .finding{padding:4px 9px;font-size:13px;white-space:normal}
    html.compact.econviz-embedded .bundle strong{font-size:17px}
    html.compact.econviz-embedded .track{height:8px;margin-top:2px}
    html.compact.econviz-embedded .quantities{gap:5px}
    html.compact.econviz-embedded .effect-grid>div:not(:last-child){display:flex;align-items:center;justify-content:space-around;flex-wrap:wrap;gap:4px}
    html.compact.econviz-embedded .effect-grid>div>div:nth-child(3){display:none!important}
    html.compact.econviz-embedded .effects{padding:3px 6px!important}
    html.compact.econviz-embedded .effect-grid>div:last-child{display:none}
    html.compact.econviz-embedded .effects:has(.corner-note) .effect-grid>div:last-child{display:block}
  }
`}</style>
    <header style={{...panel,borderRadius:0,borderLeft:0,borderRight:0,borderTop:0,
      padding:"7px 12px",display:"flex",alignItems:"center",gap:10,flexWrap:"wrap"}}>
      <b style={{fontSize:"clamp(13px,1.5vw,18px)"}}>기펜재의 가격효과</b>
      <span style={{background:"rgba(96,165,250,0.1)",border:"1px solid rgba(96,165,250,0.3)",
        borderRadius:5,padding:"2px 9px",fontSize:13,color:T.blue}}>
        U(x,y) = y − {B} exp[(8.4 − 1.2x − y) / {B}]
      </span>
      <span className="model-result" style={{marginLeft:"auto",background:"rgba(251,191,36,0.12)",
        border:"1px solid rgba(251,191,36,0.4)",borderRadius:6,
        padding:"3px 12px",fontSize:13,fontWeight:800,color:T.yellow}}>
        ∂x/∂M = {D?.dxdM.toFixed(3)} · ∂x/∂Pₓ = {D?.slope.toFixed(3)}
      </span>
    </header>
    {invalid&&<div style={{background:"rgba(248,113,113,0.12)",border:"1px solid rgba(248,113,113,0.5)",color:T.red,padding:"8px 14px",fontSize:14,fontWeight:700}}>분석 범위 밖: 이 실험은 두 재화의 소비량이 모두 양수인 내부해만 다룹니다. 가격·소득을 조정하거나 초기화하세요.</div>}

    <div style={{padding:"6px 8px",display:"flex",flexDirection:"column",gap:6}}>
    <div className="hs-main" style={{display:"grid",gridTemplateColumns:"305px minmax(0,1fr)",gap:6,alignItems:"start"}}>

      {invalid?<div className="stage"/>:<div className="stage" style={panel}>
        <Compare D={D} base={base} M={M} refM={refM} step={step}
          save={()=>setRefM(M)} Px={Px} Pn={Pn} Py={Py}/>
        <section className="diagram">
          <div className="layers">
            {sho(3)&&!same&&<button className="layer" aria-pressed={curve} onClick={()=>setCurve(!curve)}>{curve?"소비묶음":"수요곡선"}</button>}
            {!curve&&<Layer label="예산선" kind="budget" on={budget} toggle={()=>setBudget(!budget)}/>}
            {!curve&&<Layer label="무차별곡선" kind="ic" on={ic} toggle={()=>setIC(!ic)}/>}
          </div>
          {curve?<DemandCurve M={M} Px={Px} Py={Py} Pn={Pn} b={B}/>:<svg viewBox={`0 0 ${SW} ${SH}`} style={{width:"100%",height:"auto",display:"block"}}
            role="img" aria-label={"x재와 y재의 소비묶음. "+points.map(o=>o.l+" ("+fmt(o.x)+", "+fmt(o.y)+")").join(", ")}>
            <defs><clipPath id="gc"><rect x={MG.left-1} y={MG.top-3} width={GW+2} height={GH+5}/></clipPath></defs>
            {xTk.map(v=><line key={v} x1={toX(v)} y1={MG.top} x2={toX(v)} y2={yAX} stroke={T.grid}/>)}
            {yTk.map(v=><line key={v} x1={MG.left} y1={toY(v)} x2={MG.left+GW} y2={toY(v)} stroke={T.grid}/>)}
            {ic&&<g clipPath="url(#gc)" data-layer="ic" fill="none" strokeWidth="5">
              <path d={p1} stroke={T.blue}><title>{base?"기준 무차별곡선":"초기 무차별곡선 IC₁ · E₁과 E₂의 효용"}</title></path>
              {showChoice&&!same&&<path d={p3} stroke={T.green} opacity={base?1:sF(2)}><title>{base?"현재 무차별곡선":"변경 후 무차별곡선 IC₃ · E₃의 효용"}</title></path>}
            </g>}
            {budget&&<g clipPath="url(#gc)" data-layer="budget">
              {[[base||D.BL1,"#f0f4fb",base?"기준 예산선":"초기 예산선 BL₁",1],
                ...(showNew&&!same?[[base?D.BL1:{y0:M/Py,sl:(anim?aPx:Pn)/Py},"#acffcc",base?"현재 예산선":"새 예산선 BL₂",1]]:[]),
                ...(sho(3)&&!same?[[D.BLC,T.orange,"힉스 보상예산선",sF(3)]]:[])
              ].map(([line,c,title,op])=><g key={title} opacity={op}>
                <title>{title}</title>
                {[6,3].map(sw=><BLine key={sw} y0={line.y0} sl={line.sl} color={sw===6?T.bg:c} sw={sw} da="12 8" XM={XM} toX={toX} toY={toY}/>)}
              </g>)}
            </g>}
            {points.map(o=><line key={o.l} x1={toX(o.x)} y1={toY(o.y)} x2={toX(o.x)} y2={yAX}
              stroke={o.c} strokeWidth="1.6" strokeDasharray="3,6" opacity=".85"/>)}
          {/* 축 */}
          <line x1={MG.left} y1={yAX} x2={MG.left+GW+12} y2={yAX} stroke={T.axis} strokeWidth="2"/>
          <line x1={MG.left} y1={MG.top-6} x2={MG.left} y2={yAX} stroke={T.axis} strokeWidth="2"/>
          <text x={MG.left+GW+15} y={yAX+5} fill={T.muted} fontSize="15" fontWeight="700">x</text>
          <text x={MG.left-12} y={MG.top-9} fill={T.muted} fontSize="15" fontWeight="700">y</text>
          <text x={MG.left-14} y={yAX+24} fill={T.muted} fontSize="13">0</text>
          {xTk.map(v=><g key={v}><line x1={toX(v)} y1={yAX-2} x2={toX(v)} y2={yAX+5} stroke={T.axis} strokeWidth="1.5"/>
            <text x={toX(v)} y={yAX+26} fill={T.muted} fontSize="13" textAnchor="middle">{v}</text></g>)}
          {labels.map(o=><text key={o.l} x={toX(o.x)} y={yAX+26} fill={o.c}
             textAnchor="middle" fontWeight="800">{fmt(o.x)}</text>)}
          {yTk.map(v=><g key={v}><line x1={MG.left-4} y1={toY(v)} x2={MG.left+3} y2={toY(v)} stroke={T.axis} strokeWidth="1.5"/>
            <text x={MG.left-6} y={toY(v)+4} fill={T.muted} fontSize="13" textAnchor="end">{v}</text></g>)}
          {points.map((o,i)=>{
            const x=toX(o.x),y=toY(o.y);
            const left=o.l.includes("=")?x>SW/2:x>SW-90||(x>MG.left+48&&(base?i===0:o.l==="E₂"?Pn>Px:o.l==="E₃"?Pn<Px:Pn<Px));
            const closePair=step===3&&!same&&i>0&&Math.abs(toX(D.x2)-toX(D.x3))<45&&Math.abs(toY(D.y2)-toY(D.y3))<45;
            const above=o.l==="E₂"?D.y2>D.y3:D.y3>=D.y2;
            const shift=!base&&i===0?(Pn<Px?34:-22):closePair?(above?-20:32):o.l==="E₂"?(D.y2>D.y1?-18:y>yAX-40?-48:32)
              :o.l==="E₃"&&Math.abs(x-toX(D.x1))<68?-30:left&&y<yAX-40?30:-16;
            return <g key={o.l} opacity={o.op}>
              <circle cx={x} cy={y} r={closePair?5:9} fill={o.c} stroke={T.bg} strokeWidth="3">
                <title>{o.l} ({fmt(o.x)}, {fmt(o.y)})</title>
              </circle>
              <text x={x+(left?-13:13)} y={Math.min(yAX-8,Math.max(22,y+shift))} textAnchor={left?"end":"start"}
                fill={o.c} stroke={T.surface} strokeWidth="5" paintOrder="stroke" style={{fontSize:24,fontWeight:800}}>{o.l}</text>
            </g>;
          })}
          </svg>}
          <div className="legend">
            <span style={{color:T.blue}}>{base?"A 기준":"E₁ 처음"}</span>
            {sho(3)&&!curve&&<span style={{color:T.orange}}>E₂ 보상</span>}
            {showNew&&<span style={{color:T.green}}>{base?"A′ 현재":sho(2)?"E₃ 변경 후":"새 가격"}</span>}
          </div>
        </section>
      </div>}
      {/* 실험 조건 */}
      <div className="controls" style={{display:"flex",flexDirection:"column",gap:6}}>
        <div style={{...panel,padding:"9px 11px"}}>
          <div className="presets">
            {[["income","소득 증가"],["down","가격 하락"],["up","가격 상승"],["wide","하락 확대"]].map(([kind,label])=>
              <button key={kind} type="button" onClick={()=>preset(kind)}
                aria-pressed={B===.54&&Px===3&&Py===5&&(kind==="income"?refM===30&&M===36:!base&&M===30&&Pn===(kind==="up"?4:kind==="wide"?1.5:2))}>{label}</button>)}
          </div>
          <Sld lbl="선호 모수 b" min={.3} max={.9} step={.01} val={B} set={v=>adjust(setB,v)} vc={T.yellow}/>
          <Sld lbl="소득 M" min={12} max={48} step={1} val={M} set={v=>{
            doReset();if(!base&&D)setRefM(M);setM(v);
          }}/>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
            <Sld lbl="초기 Pₓ" min={1} max={5} step={.1} val={Px} set={v=>adjust(setPx,v)} vc={T.blue}/>
            <Sld lbl="가격 Pᵧ" min={3} max={8} step={.5} val={Py} set={v=>adjust(setPy,v)} vc={T.muted}/>
          </div>
          <Sld lbl={"새 가격 Pₓ′ ("+Number((100*Pn/Px).toFixed(1))+"%)"} min={1} max={5} step={.1} val={Pn} set={v=>{
            doReset();setRefM(null);setPn(v);
          }} vc={pCol}/>
        </div>

        <div style={{...panel,padding:"9px 11px"}}>
          <div style={{fontSize:13,color:T.teal,fontWeight:800,marginBottom:6}}>{base?"가격 실험은 처음 단계에서 시작":"가격효과 분석"}</div>
          <div style={{display:"flex",flexDirection:"column",gap:4}}>
            <div className="resets"><button onClick={()=>{doReset();setRefM(null)}} >처음 단계</button>
            <button onClick={()=>preset("down")} style={{background:"#0d1821",border:`1px solid ${T.border}`,
              color:T.muted,borderRadius:5,padding:"5px 9px",fontSize:13,cursor:"pointer",textAlign:"left"}}>↺ 초기화</button></div>
            {[{s:1,ic:"①",t:"새 가격 적용",c:T.green},
              {s:2,ic:"②",t:"새 선택점 E₃",c:T.teal},
              {s:3,ic:"③",t:"힉스 보상점 E₂",c:T.orange}].map(({s,ic,t,c})=>{
              const done=step>=s,ready=step===s-1,locked=step<s-1;
              return(<button key={s} onClick={()=>goStep(s)}
                disabled={invalid||locked||!!base} style={{background:done?`${c}18`:ready?"#0d1821":"#090e14",
                  border:`1px solid ${done?c:ready?"#7199b4":T.border}`,color:done?c:ready?T.text:T.faint,
                  borderRadius:5,padding:"7px 10px",textAlign:"left",fontSize:13,fontWeight:700,
                  opacity:locked ? .72 : 1,cursor:locked?"not-allowed":"pointer",transition:"all .2s"}}>{ic} {t}</button>);
            })}
          </div>
        </div>
      </div>
    </div>

    {/* 효과크기 */}
    <div className="effects" style={{...panel,padding:"8px 12px"}}>
      <div className="effect-title" style={{display:"flex",alignItems:"center",gap:8,marginBottom:sho(3)?7:0}}>
        <span style={{fontSize:13,color:T.orange,fontWeight:800}}>📊 힉스 분해 — 효과 비교</span>
        {!sho(3)&&<span style={{fontSize:13,color:T.faint}}>③에서 대체효과와 소득효과의 크기를 비교합니다.</span>}
      </div>
      {sho(3)&&(()=>{
        const op=sF(3);const s=Math.max(Math.abs(D.SE),Math.abs(D.IE),Math.abs(D.PE),.01);
        const Bar=({v,c})=>(
          <div style={{display:"flex",height:9,borderRadius:4,overflow:"hidden",border:`1px solid ${T.border}`}}>
            <div style={{position:"relative",flex:1,background:"#0a1018"}}>
              <div style={{position:"absolute",left:"0",top:1,bottom:1,borderRadius:2,background:c,opacity:.9,
                width:`${(Math.abs(v)/s)*100}%`}}/>
            </div>
          </div>);
        return(
        <div className="hs-cards effect-grid" style={{opacity:op,display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:8}}>
          {[{lbl:"대체효과 SE",val:D.SE,c:T.orange,note:"가격 하락 시 ≥0, 상승 시 ≤0"},
            {lbl:"소득효과 IE",val:D.IE,c:D.IE>=0?T.green:T.red,note:D.IE< -1e-9?"음의 소득효과":D.IE>1e-9?"양의 소득효과":"소득효과 없음"},
            {lbl:"가격효과 PE",val:D.PE,c:D.PE>=0?T.green:T.red,note:"SE+IE"}
          ].map(({lbl,val,c,note},i)=>(
            <div key={i} style={{background:"#0d1621",borderRadius:7,padding:"8px 10px",border:`1px solid ${T.border}`}}>
              <div style={{fontSize:13,color:T.muted,marginBottom:2}}>{lbl}</div>
              <div style={{fontSize:16,fontWeight:900,fontFamily:"monospace",color:c,marginBottom:4}}>
                {signed(val)}</div>
              <Bar v={val} c={c}/>
              <div style={{fontSize:13,color:T.faint,marginTop:3}}>{note}</div>
            </div>))}
          <div style={{gridColumn:"1/-1",background:"rgba(251,191,36,0.07)",
            border:"1px solid rgba(251,191,36,0.25)",borderRadius:5,padding:"6px 10px",fontSize:13,color:T.yellow}}>
            <b>PE = SE + IE</b> {[D.SE,D.IE,D.PE].some(v=>Math.abs(v-Number(fmt(v)))>1e-9)?" · 반올림으로 합계에 차이가 생길 수 있습니다.":""}
            &nbsp;|&nbsp; {Pn===Px?"가격 불변":(Pn<Px&&D.PE>=-1e-9||Pn>Px&&D.PE<=1e-9)?"수요법칙 유지":"가격과 소비량이 같은 방향 · 기펜 현상"}
          </div>
        </div>);
      })()}
    </div>

    {/* 진행안내 */}
    <div style={{...panel,padding:"6px 11px",display:"flex",alignItems:"center",gap:9}}>
      <span style={{flexShrink:0,fontSize:13,fontWeight:700,color:T.yellow,
        background:"rgba(251,191,36,0.12)",border:"1px solid rgba(251,191,36,0.3)",
        borderRadius:4,padding:"2px 7px"}}>{base?"소득 비교":"단계 "+step+"/3"}</span>
      <span style={{fontSize:13,color:"#fde68a",lineHeight:1.45}}>{curve?"가로축은 x재 소비량, 세로축은 가격입니다. 소득을 고정하고 두 가격 사이의 수요량을 비교하세요.":guides}</span>
    </div>

    {/* 정보카드 */}
    <div className="hs-cards explain" style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:6}}>
      {[{ic:"📐",c:T.blue,t:"소득과 소비량",b:"p = Pₓ/Pᵧ, m = M/Pᵧ일 때 내부해는 x = [8.4 − m + b ln((1.2 − p)/p)]/(1.2 − p)입니다. 소득이 늘면 x는 감소합니다."},
        {ic:"📉",c:T.yellow,t:"일반 열등재와 비교",b:"두 재화 모두 가격이 내리면 대체효과는 양수이고 소득효과는 음수입니다. 소득효과의 절댓값이 더 크면 최종 소비량이 줄어듭니다. 기펜 현상이 나타나는 구간은 소득과 가격에 따라 달라집니다."},
        {ic:"⚖️",c:T.orange,t:"힉스 보상",b:"새 가격에서 초기 효용을 유지하는 최소 지출점을 E₂로 표시합니다. E₁과 E₂의 효용은 같고, E₂와 E₃의 상대가격은 같습니다."}
      ].map(({ic,c,t,b},i)=>(
        <div key={i} style={{...panel,borderTop:`2px solid ${c}`,padding:"8px 10px"}}>
          <div style={{fontSize:14,marginBottom:3}}>{ic}</div>
          <div style={{fontSize:13,fontWeight:700,color:T.text,marginBottom:3}}>{t}</div>
          <div style={{fontSize:13,color:T.muted,lineHeight:1.5}}>{b}</div>
        </div>))}
    </div>
    </div>
  </div>);
}
