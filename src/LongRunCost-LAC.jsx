import { useState, useMemo, useCallback, useEffect, useRef } from "react";

// ── 색상 ──────────────────────────────────────────────────────────────────────
const T={
  bg:"#0a0f14",surface:"#111820",border:"#1e2d3d",
  text:"#e8eef4",muted:"#6a8299",faint:"#3a5068",
  green:"#34d399",blue:"#60a5fa",purple:"#a78bfa",
  orange:"#fb923c",pink:"#f472b6",yellow:"#fbbf24",
  teal:"#2dd4bf",red:"#f87171",axis:"#2a3f52",
  grid:"rgba(42,63,82,0.35)",k1:"#60a5fa",k2:"#34d399",
};
const sub=n=>({0:"₀",1:"₁",2:"₂",3:"₃",4:"₄",5:"₅",6:"₆",7:"₇",8:"₈",9:"₉"})[n]||String(n);


// ── 파라미터 ──────────────────────────────────────────────────────────────────
// Step1·Step2 동일 모델: AVC = α*(Q-Qmin)²+Am (Step2 sacV와 동일)
// TC = FC + Q*AVC  →  역S자 자동 도출
// ATC = FC/Q + AVC  →  U자 (AVC와 동일 형태, FC/Q 만큼 위)
const ALPHA_S1=0.03;  // Step2와 동일
const KP={
  1:{FC:20,_sacK:2,label:"소규모(K=1)"},
  2:{FC:25,_sacK:4,label:"최적(K=2)"},
  3:{FC:50,_sacK:6,label:"대규모(K=3)"},
};
const QMAX=20;
// Step1: 표시 K=1,2,3 → 실제 sacV K=2,4,6 (_sacK)
const getSacK=p=>typeof p==='object'?p._sacK:(p===1?2:p===2?4:6);
const atc=(Q,p)=>Q>0.01?sacV(Q,getSacK(p)):null;  // 1안: ATC패널 독립
const avc=(Q,p)=>atc(Q,p);
const vc =(Q,p)=>Q>0?Q*sacV(Q,getSacK(p)):0;
const tc =(Q,p)=>p.FC+(Q>0?Q*sacV(Q,getSacK(p)):0);
const afc=(Q,p)=>null;
const mc =(Q,p)=>{
  const sK=getSacK(p);
  const off=sK===1?5.5:sK===2?6:7;
  return Math.max(0,0.03*(Q-1.5*sK-off)*(3*Q-1.5*sK-off)+lacV(sK));
};
const QA=Array.from({length:Math.round(QMAX/0.05)+1},(_,i)=>+(i*0.05).toFixed(2)).filter(q=>q>0.01);

function minATC(k){
  if(!KP[k]) return null;
  const p={...KP[k]};
  // 실제 ATC=TC(Q)/Q 최솟점: FC 포함하여 수치 탐색
  let mQ=1,mV=Infinity;
  for(let q=0.5;q<=40;q=+(q+0.05).toFixed(2)){
    const v=tc(q,p)/q;
    if(isFinite(v)&&v<mV){mV=v;mQ=q;}
  }
  return {q:+mQ.toFixed(1),v:+mV.toFixed(3)};
}

const KL=[1,2,3,4,5,6,7,8];
const KC={1:"#60a5fa",2:"#818cf8",3:"#a78bfa",4:"#34d399",5:"#fbbf24",6:"#fb923c",7:"#f87171",8:"#f472b6",9:"#e879f9"};
const lacV=K=>0.14*(K-4)*(K-4)+1.5;
const sacV=(Q,K)=>{const off=K===1?5.5:K===2?6:K===5?8:K===6?9:K===7?10.5:K===8?11.5:7;const vsh=K===4?-0.5:K===8?-0.4:0;return 0.03*(Q-1.5*K-off)*(Q-1.5*K-off)+lacV(K)+vsh;};

// ── 유틸 ──────────────────────────────────────────────────────────────────────
function lin(d0,d1,r0,r1){return v=>r0+(v-d0)/(d1-d0)*(r1-r0);}

function cPath(qa,yFn,tX,GH){
  let d="",first=true;
  for(const q of qa){
    const y=yFn(q);
    if(y==null||!isFinite(y)||y<-12||y>GH+12) continue;
    d+=`${first?"M":"L"}${tX(q).toFixed(2)},${y.toFixed(2)}`;
    first=false;
  }
  return d;
}

// ── 공통 컴포넌트 ─────────────────────────────────────────────────────────────
function Btn({children,active,color,onClick}){
  return (
    <button onClick={onClick} style={{
      background:active?`${color}18`:"rgba(255,255,255,0.02)",
      border:`1.5px solid ${active?color:T.border}`,borderRadius:"8px",
      padding:"5px 12px",cursor:"pointer",color:active?color:T.muted,
      fontSize:"13px",fontWeight:active?700:400,transition:"all 0.18s",fontFamily:"monospace"
    }}>{children}</button>
  );
}

function GridLines({GW,GH,ticksX,ticksY,tX,tY}){
  return (
    <g>
      {ticksX.map(v=><line key={v} x1={tX(v)} y1={0} x2={tX(v)} y2={GH} stroke={T.grid}/>)}
      {ticksY.map(v=><line key={v} x1={0} y1={tY(v)} x2={GW} y2={tY(v)} stroke={T.grid}/>)}
    </g>
  );
}

function AxesLines({GW,GH,tX,ticksX,tY,ticksY,lX="Q",lY="비용"}){
  return (
    <g>
      <line x1={0} y1={GH} x2={GW+12} y2={GH} stroke={T.axis} strokeWidth="1.5"/>
      <line x1={0} y1={GH} x2={0} y2={-10} stroke={T.axis} strokeWidth="1.5"/>
      <polygon points={`${GW+12},${GH} ${GW+5},${GH-5} ${GW+5},${GH+5}`} fill={T.axis}/>
      <polygon points={`0,-10 -5,-3 5,-3`} fill={T.axis}/>
      {ticksX.filter(v=>v>0).map(v=>(
        <g key={v}>
          <line x1={tX(v)} y1={GH} x2={tX(v)} y2={GH+5} stroke={T.axis}/>
          <text x={tX(v)} y={GH+18} textAnchor="middle" fill={T.muted} fontSize="13" fontFamily="monospace">{v}</text>
        </g>
      ))}
      {ticksY.filter(v=>v>0).map(v=>(
        <g key={v}>
          <line x1={0} y1={tY(v)} x2={-5} y2={tY(v)} stroke={T.axis}/>
          <text x={-10} y={tY(v)+4} textAnchor="end" fill={T.muted} fontSize="13" fontFamily="monospace">{v}</text>
        </g>
      ))}
      <text x={GW+16} y={GH+5} fill={T.muted} fontSize="13" fontFamily="monospace">{lX}</text>
      <text x={-10} y={-14} textAnchor="middle" fill={T.muted} fontSize="13" fontFamily="monospace">{lY}</text>
    </g>
  );
}

// ── STEP 1 서브컴포넌트들 (map 콜백 분리) ─────────────────────────────────────
function LegendRow({items}){
  return (
    <div style={{display:"flex",gap:"12px",flexWrap:"wrap",marginTop:"6px",justifyContent:"center"}}>
      {items.map((l,i)=>(
        <div key={i} style={{display:"flex",alignItems:"center",gap:"5px"}}>
          <svg width="26" height="10">
            <line x1="0" y1="5" x2="26" y2="5" stroke={l.c} strokeWidth={l.w} strokeDasharray={l.d?"6,3":"none"}/>
          </svg>
          <span style={{fontSize:"13px",color:T.muted}}>{l.l}</span>
        </div>
      ))}
    </div>
  );
}

function InfoCard({color,icon,title,body}){
  return (
    <div style={{background:`${color}08`,border:`1px solid ${color}22`,borderLeft:`3px solid ${color}`,borderRadius:"0 10px 10px 0",padding:"10px 13px"}}>
      <div style={{fontSize:"13px",fontWeight:700,color:color,marginBottom:"4px"}}>{icon} {title}</div>
      <div style={{fontSize:"13px",color:T.muted,lineHeight:"1.8"}}>{body}</div>
    </div>
  );
}

function HoverBar({hQ,p1,p2,bK,cK}){
  if(!hQ||hQ<=0.1) return null;
  const hA1=atc(hQ,p1);
  const hA2=p2?atc(hQ,p2):null;
  const items=[
    {l:"Q",v:hQ.toFixed(2),c:T.text},
    {l:`TC${sub(bK)}`,v:tc(hQ,p1).toFixed(1),c:T.k1},
    {l:"ATC₁",v:hA1?.toFixed(2)??"—",c:T.k1,bold:true},
    {l:"AVC₁",v:avc(hQ,p1)?.toFixed(2)??"—",c:T.k1,op:0.75},
    {l:"MC₁",v:mc(hQ,p1).toFixed(2),c:T.pink},
  ];
  if(p2){
    const hA2v=hA2?.toFixed(2)??"—";
    const diff=hA1!=null&&hA2!=null?(hA2-hA1>0?"+":"")+(hA2-hA1).toFixed(2):"—";
    const diffC=hA1!=null&&hA2!=null&&hA2<hA1?T.green:T.orange;
    items.push({l:`TC${sub(cK)}`,v:tc(hQ,p2).toFixed(1),c:T.k2});
    items.push({l:"ATC₂",v:hA2v,c:T.k2,bold:true});
    items.push({l:"ΔATC",v:diff,c:diffC,bold:true});
  }
  return (
    <div style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:"10px",padding:"10px 16px",display:"flex",overflowX:"auto"}}>
      {items.map((it,i)=>(
        <div key={i} style={{display:"flex",flexDirection:"column",alignItems:"center",padding:"0 14px",borderRight:i<items.length-1?`1px solid ${T.border}`:"none",flexShrink:0,opacity:it.op??1}}>
          <span style={{fontSize:"13px",color:T.muted,fontFamily:"monospace",marginBottom:"3px"}}>{it.l}</span>
          <span style={{fontSize:"13px",color:it.c,fontWeight:it.bold?700:500,fontFamily:"monospace"}}>{it.v}</span>
        </div>
      ))}
    </div>
  );
}

// ── STEP 1 ────────────────────────────────────────────────────────────────────
function Step1(){
  const [bK,setBK]=useState(1);
  const [cK,setCK]=useState(2);
  const [showTC,setShowTC]=useState(true);
  const [showAC,setShowAC]=useState(true);
  const [showMin,setShowMin]=useState(true);
  const [hQ,setHQ]=useState(null);
  const [tcYSlider,setTcYSlider]=useState(null);
  const [qView,setQView]=useState(40);

  const setBKS=useCallback(k=>{
    setBK(k);
    setCK(prev=>(prev===null||prev<=k)?(k<6?k+1:null):prev);
  },[]);

  const p1={...KP[bK]};
  const p2=cK?{...KP[cK]}:null;

  const m1=useMemo(()=>minATC(bK),[bK]);
  const m2=useMemo(()=>cK?minATC(cK):null,[cK]);

  const tcCross=useMemo(()=>{
    if(!p2)return null;
    for(let q=0.3;q<40-0.05;q+=0.05){
      if((tc(q,p1)-tc(q,p2))*(tc(q+0.05,p1)-tc(q+0.05,p2))<0)return +(q+0.025).toFixed(2);
    }
    return null;
  },[bK,cK]);

  const acCross=useMemo(()=>{
    if(!p2)return null;
    for(let q=0.3;q<40-0.05;q+=0.05){
      const d1=(atc(q,p1)??0)-(atc(q,p2)??0);
      const d2=(atc(q+0.05,p1)??0)-(atc(q+0.05,p2)??0);
      if(d1*d2<0)return +(q+0.025).toFixed(2);
    }
    return null;
  },[bK,cK]);

  const moveDir=useMemo(()=>{
    if(!m1||!m2)return null;
    if(m2.q>m1.q&&m2.v<m1.v)return {txt:"오른쪽 아래 (규모의 경제)",color:T.green};
    if(m2.q>m1.q&&m2.v>m1.v)return {txt:"오른쪽 위 (규모의 비경제)",color:T.orange};
    return {txt:"이동",color:T.yellow};
  },[m1,m2]);

  const QAv=useMemo(()=>{const a=[];for(let q=0.05;q<=qView+0.05;q=+(q+0.05).toFixed(2))a.push(q);return a;},[qView]);

  const {tcMax:_tcMaxAuto,acMax,acMin}=useMemo(()=>{
    const ps=[p1,...(p2?[p2]:[])];
    let tcM=100;
    for(const p of ps) for(const q of QAv){const v=tc(q,p);if(v>tcM)tcM=v;}
    // Q>=1 구간에서 ATC 실제 범위 계산 (Q<1 AFC 급등 구간 제외)
    let minV=Infinity, maxV=0;
    for(const p of ps) for(const q of QAv){
      if(q<1) continue;
      const v=atc(q,p);
      if(v){if(v<minV)minV=v; if(v>maxV)maxV=v;}
    }
    if(minV===Infinity){minV=30; maxV=80;}
    // ATC 축: Step2와 동일 (YMIN3~YMAX3)
    return {tcMax:Math.ceil(tcM/50)*50+50, acMax:YMAX3, acMin:YMIN3};
  },[bK,cK,qView,QAv])
  const tcMax=tcYSlider||_tcMaxAuto;

  const GW=640,GH=290,MG={top:22,right:36,bottom:46,left:68};
  const SVW=GW+MG.left+MG.right,SVH=GH+MG.top+MG.bottom;
  const tX=q=>q/qView*GW;
  const txsAll=[1,2,3,4,5,6,7,8,10,12,14,16];
  const txs=txsAll.filter(v=>v<=qView);
  const tcStep=tcMax<=200?50:tcMax<=400?100:tcMax<=800?200:500;
  const tTCa=[];for(let v=0;v<=tcMax;v+=tcStep)tTCa.push(v);
  const tTC=lin(0,tcMax,GH,0);
  const acRange=acMax-acMin;
  const acStep=acRange<=30?5:acRange<=80?10:acRange<=160?20:50;
  const tACa=[];for(let v=Math.ceil(acMin/acStep)*acStep;v<=acMax;v+=acStep)tACa.push(v);
  const tAC=lin(acMin,acMax,GH,0);

  const onMM=useCallback(e=>{
    const r=e.currentTarget.getBoundingClientRect();
    const raw=(e.clientX-r.left)/r.width*SVW-MG.left;
    setHQ(+(Math.max(0.05,Math.min(qView,raw/GW*qView)).toFixed(2)));
  },[]);

  // 마지막 visible Q 계산
  const lTC1=useMemo(()=>{let q=0;for(const v of QAv){if(tTC(tc(v,p1))>=-12&&tTC(tc(v,p1))<=GH+12)q=v;}return q;},[bK,tcMax,QAv]);
  const lTC2=useMemo(()=>{if(!p2)return 0;let q=0;for(const v of QAv){if(tTC(tc(v,p2))>=-12&&tTC(tc(v,p2))<=GH+12)q=v;}return q;},[cK,tcMax,QAv]);
  const lAC1=useMemo(()=>{let q=0.5;for(const v of QAv){if(tAC(atc(v,p1)??0)>=-12&&tAC(atc(v,p1)??0)<=GH+12)q=v;}return q;},[bK,acMax,QAv]);
  const lAC2=useMemo(()=>{if(!p2)return 0.5;let q=0.5;for(const v of QAv){if(tAC(atc(v,p2)??0)>=-12&&tAC(atc(v,p2)??0)<=GH+12)q=v;}return q;},[cK,acMax,QAv]);

  // shading
  const tcShading=useMemo(()=>{
    if(!p2||!tcCross)return null;
    const bf=QAv.filter(q=>q<=tcCross&&q>=0.05);
    const af=QAv.filter(q=>q>=tcCross);
    const bTop=bf.map(q=>`${tX(q).toFixed(1)},${Math.max(-12,tTC(tc(q,p2))).toFixed(1)}`).join(" ");
    const bBot=[...bf].reverse().map(q=>`${tX(q).toFixed(1)},${Math.max(-12,tTC(tc(q,p1))).toFixed(1)}`).join(" ");
    const af2=af.filter(q=>tTC(tc(q,p1))>=-12&&tTC(tc(q,p1))<=GH+12);
    const aTop=af2.map(q=>`${tX(q).toFixed(1)},${tTC(tc(q,p1)).toFixed(1)}`).join(" ");
    const aBot=[...af2].filter(q=>tTC(tc(q,p2))>=-12&&tTC(tc(q,p2))<=GH+12).reverse().map(q=>`${tX(q).toFixed(1)},${tTC(tc(q,p2)).toFixed(1)}`).join(" ");
    return {bTop,bBot,aTop,aBot};
  },[bK,cK,tcCross,QAv,tcMax]);

  const acShading=useMemo(()=>{
    if(!p2||!acCross)return null;
    const sp=QAv.filter(q=>q>=acCross);
    const up=sp.filter(q=>tAC(atc(q,p1)??0)>=-12&&tAC(atc(q,p1)??0)<=GH+12).map(q=>`${tX(q).toFixed(1)},${tAC(atc(q,p1)??0).toFixed(1)}`).join(" ");
    const dn=[...sp].filter(q=>tAC(atc(q,p2)??0)>=-12&&tAC(atc(q,p2)??0)<=GH+12).reverse().map(q=>`${tX(q).toFixed(1)},${tAC(atc(q,p2)??0).toFixed(1)}`).join(" ");
    return {up,dn};
  },[bK,cK,acCross,QAv]);

  const tcCrossY=tcCross?tTC((tc(tcCross,p1)+tc(tcCross,p2))/2):null;
  const acCrossY=acCross?tAC(((atc(acCross,p1)??0)+(atc(acCross,p2)??0))/2):null;
  const m1tcY=m1?tTC(tc(m1.q,p1)):null;
  const m2tcY=m2&&p2?tTC(tc(m2.q,p2)):null;
  const m1acY=m1?tAC(m1.v):null;
  const m2acY=m2?tAC(m2.v):null;

  const tcLegend=[
    {c:T.k1,w:3,d:false,l:`TC${sub(bK)} K=${bK}`},
    {c:T.k1,w:1.8,d:true,l:"VC₁"},
    ...(cK?[{c:T.k2,w:3,d:false,l:`TC${sub(cK)} K=${cK}`},{c:T.k2,w:1.8,d:true,l:"VC₂"}]:[]),
  ];
  const acLegend=[
    {c:T.k1,w:3.5,d:false,l:`ATC${sub(bK)} K=${bK}`},
    {c:T.k1,w:2,d:false,l:"AVC₁"},
    ...(cK?[{c:T.k2,w:3.5,d:false,l:`ATC${sub(cK)} K=${cK}`},{c:T.k2,w:2,d:false,l:"AVC₂"}]:[]),
  ];

  const cards=cK&&m1&&m2&&moveDir&&p2?[
    {color:T.orange,icon:"📍",title:`Q* 이동: ${m1?.q}→${m2?.q}`,body:`K=${bK}→K=${cK}로 갈수록 ATC 최솟점(Q*)이 오른쪽으로 이동. 대규모 생산에 최적화.`},
    {color:T.green,icon:"⚙️",title:`Q₀=${tcCross??'—'} 이후 VC 절감`,body:`규모수익증가. ATC 교차(${acCross??'—'}) 이후 ATC₂<ATC₁.`},
    {color:moveDir.color,icon:"📍",title:`Q*: ${m1.q}→${m2.q}, min: ${m1.v}→${m2.v}`,body:`${moveDir.txt}. 이 이동 궤적 = LAC 형성 근거.`},
  ]:null;

  return (
    <div style={{display:"flex",flexDirection:"column",gap:"1.2rem"}}>

      {/* 직관 설명 */}
      <div style={{background:"rgba(251,191,36,0.06)",border:"1px solid rgba(251,191,36,0.25)",borderRadius:"8px",padding:"9px 14px",fontSize:"13px",color:"#fde68a",lineHeight:1.7,width:"100%",boxSizing:"border-box"}}>
        <strong>💡 핵심:</strong>{" "}K=1(소규모)→K=2(최적)→K=3(대규모) 순으로 ATC 최솟점 Q*이 오른쪽으로 이동합니다.
      </div>

      <div style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:"12px",padding:"14px 18px",display:"flex",flexWrap:"wrap",gap:"12px",alignItems:"center"}}>
        <div style={{display:"flex",gap:"6px",alignItems:"center",flexWrap:"wrap"}}>
          <span style={{fontSize:"13px",color:T.muted,fontFamily:"monospace"}}>기준 K:</span>
          {[1,2,3].map(k=>(
            <Btn key={k} active={bK===k} color={T.k1} onClick={()=>setBKS(k)}>K={k}</Btn>
          ))}
          <span style={{fontSize:"16px",color:T.faint}}>→</span>
          <span style={{fontSize:"13px",color:T.muted,fontFamily:"monospace"}}>비교 K:</span>
          {[1,2,3].filter(k=>k>bK).map(k=>(
            <Btn key={k} active={cK===k} color={T.k2} onClick={()=>setCK(prev=>prev===k?null:k)}>K={k}</Btn>
          ))}
        </div>
        <div style={{display:"flex",gap:"8px",marginLeft:"auto"}}>
          <Btn active={showTC} color={T.blue} onClick={()=>setShowTC(v=>!v)}>TC</Btn>
          <Btn active={showAC} color={T.green} onClick={()=>setShowAC(v=>!v)}>AC</Btn>
          <Btn active={showMin} color={T.pink} onClick={()=>setShowMin(v=>!v)}>최솟점</Btn>
        </div>
      </div>

      {/* Q 범위 슬라이더 */}
      <div className="lac-qrow" style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:"12px",padding:"12px 18px",display:"flex",flexWrap:"wrap",alignItems:"center",gap:"12px"}}>
        <span style={{fontSize:"13px",color:T.muted,fontFamily:"monospace",whiteSpace:"nowrap"}}>🔍 표시 범위</span>
        <input className="lac-qrange" type="range" min={3} max={40} step={0.5} value={qView}
          onChange={e=>setQView(parseFloat(e.target.value))}
          style={{flex:1,minWidth:"140px",accentColor:T.purple,cursor:"pointer"}}/>
        <div style={{display:"flex",alignItems:"center",gap:"8px",minWidth:"120px"}}>
          <span style={{fontSize:"13px",color:T.purple,fontWeight:700,fontFamily:"monospace"}}>Q = 0 ~ {qView.toFixed(0)}</span>
          <button onClick={()=>setQView(40)} style={{background:"rgba(255,255,255,0.04)",border:`1px solid ${T.border}`,borderRadius:"6px",padding:"2px 8px",cursor:"pointer",color:T.faint,fontSize:"13px"}}>전체</button>
        </div>
        {tcCross && (
          <button onClick={()=>setQView(Math.min(40,+(tcCross*2.2).toFixed(1)))}
            style={{background:`${T.yellow}12`,border:`1px solid ${T.yellow}40`,borderRadius:"6px",padding:"4px 10px",cursor:"pointer",color:T.yellow,fontSize:"13px",fontFamily:"monospace",whiteSpace:"nowrap"}}>
            Q₀={tcCross} 기준
          </button>
        )}
        {m2 && (
          <button onClick={()=>setQView(Math.min(40,+(m2.q*1.5).toFixed(1)))}
            style={{background:`${T.k2}12`,border:`1px solid ${T.k2}40`,borderRadius:"6px",padding:"4px 10px",cursor:"pointer",color:T.k2,fontSize:"13px",fontFamily:"monospace",whiteSpace:"nowrap"}}>
            Q*₂={m2.q} 기준
          </button>
        )}
      </div>

      <div className="lac-chartrow" style={{display:'flex',gap:'12px',alignItems:'flex-start',flexWrap:'wrap'}}>
    {showTC && (
          <div className="lac-chartpanel" style={{background:T.surface,flex:'1 1 380px',minWidth:0,border:`1px solid ${T.border}`,borderRadius:"12px",padding:"16px"}}>
            <div style={{fontSize:"14px",fontWeight:700,color:T.muted,marginBottom:"10px",textAlign:"center"}}>(a) 총비용 (TC)&nbsp;
            <span style={{fontSize:'11px',fontWeight:400,color:T.faint}}>
              Y최대: <input type="range" min={50} max={Math.max(600,_tcMaxAuto)} step={25}
                value={tcMax} onChange={e=>setTcYSlider(+e.target.value)}
                style={{width:'75px',accentColor:T.blue,verticalAlign:'middle',cursor:'pointer'}}/>
              <span style={{fontFamily:'monospace',color:T.blue}}> {tcMax}</span>
              <button onClick={()=>setTcYSlider(null)}
                style={{fontSize:'10px',padding:'1px 5px',borderRadius:'4px',border:`1px solid ${T.border}`,background:'transparent',color:T.muted,cursor:'pointer',marginLeft:'4px'}}>auto</button>
            </span></div>
            <svg width="100%" viewBox={`0 0 ${SVW} ${SVH}`} onMouseMove={onMM} onMouseLeave={()=>setHQ(null)}>
              <defs>
                <marker id="ma1" markerWidth="7" markerHeight="7" refX="5" refY="3.5" orient="auto">
                  <path d="M0,0 L0,7 L7,3.5 z" fill={T.yellow}/>
                </marker>
              </defs>
              <g transform={`translate(${MG.left},${MG.top})`}>
                <GridLines GW={GW} GH={GH} ticksX={txs} ticksY={tTCa} tX={tX} tY={tTC}/>
                <AxesLines GW={GW} GH={GH} tX={tX} ticksX={txs} tY={tTC} ticksY={tTCa}/>

                {tcShading && tcShading.bTop && (
                  <polygon points={`${tcShading.bTop} ${tcShading.bBot}`} fill={T.orange} opacity="0.12"/>
                )}
                {tcShading && tcShading.aTop && tcShading.aBot && (
                  <polygon points={`${tcShading.aTop} ${tcShading.aBot}`} fill={T.k2} opacity="0.12"/>
                )}
                <path d={cPath(QAv,q=>tTC(tc(q,p1)),tX,GH)} fill="none" stroke={T.k1} strokeWidth="3"/>
                {lTC1>0 && (
                  <text x={tX(lTC1)-4} y={Math.max(14,tTC(tc(lTC1,p1))-8)} textAnchor="end" fill={T.k1} fontSize="13" fontWeight="700" fontFamily="monospace">{`TC${sub(bK)}(K=${bK})`}</text>
                )}

                {p2 && (
                  <g>
                    <path d={cPath(QAv,q=>tTC(tc(q,p2)),tX,GH)} fill="none" stroke={T.k2} strokeWidth="3"/>
                    {lTC2>0 && (
                      <text x={tX(lTC2)-4} y={Math.min(GH-4,tTC(tc(lTC2,p2))+16)} textAnchor="end" fill={T.k2} fontSize="13" fontWeight="700" fontFamily="monospace">{`TC${sub(cK)}(K=${cK})`}</text>
                    )}

                  </g>
                )}
                {showMin && m1tcY!=null && m1tcY>=-12 && m1tcY<=GH+12 && (
                  <g>
                    
              {/* 원점→ATC최솟점 직선 (기울기=최소ATC) */}
              {m1tcY!=null&&m1tcY>=-12&&m1tcY<=GH+12&&(
                <line x1={0} y1={tTC(0)} x2={tX(m1.q)} y2={m1tcY}
                  stroke={T.k1} strokeWidth="1.8" strokeDasharray="10,5" opacity="0.75"/>
              )}
              {p2&&m2tcY!=null&&m2tcY>=-12&&m2tcY<=GH+12&&(
                <line x1={0} y1={tTC(0)} x2={tX(m2.q)} y2={m2tcY}
                  stroke={T.k2} strokeWidth="1.8" strokeDasharray="10,5" opacity="0.75"/>
              )}
              <circle cx={tX(m1.q)} cy={m1tcY} r={10} fill={T.k1} opacity={0.18}/>
                    <circle cx={tX(m1.q)} cy={m1tcY} r={5} fill={T.k1}/>
                    <text x={tX(m1.q)+7} y={m1tcY-8} fill={T.k1} fontSize="13" fontFamily="monospace">Q*₁={m1.q}</text>
                  </g>
                )}
                {showMin && m2tcY!=null && m2tcY>=-12 && m2tcY<=GH+12 && (
                  <g>
                    <circle cx={tX(m2.q)} cy={m2tcY} r={10} fill={T.k2} opacity={0.18}/>
                    <circle cx={tX(m2.q)} cy={m2tcY} r={5} fill={T.k2}/>
                    <text x={tX(m2.q)+7} y={m2tcY+16} fill={T.k2} fontSize="13" fontFamily="monospace">Q*₂={m2.q}</text>
                  </g>
                )}
                {hQ && hQ>0.1 && tTC(tc(hQ,p1))>=-12 && tTC(tc(hQ,p1))<=GH+12 && (
                  <g>
                    <line x1={tX(hQ)} y1={0} x2={tX(hQ)} y2={GH} stroke={T.pink} strokeWidth="1.2" strokeDasharray="4,3" opacity="0.6"/>
                    <circle cx={tX(hQ)} cy={tTC(tc(hQ,p1))} r={5} fill={T.k1}/>
                    {p2 && tTC(tc(hQ,p2))>=-12 && tTC(tc(hQ,p2))<=GH+12 && (
                      <circle cx={tX(hQ)} cy={tTC(tc(hQ,p2))} r={5} fill={T.k2}/>
                    )}
                  </g>
                )}
              </g>
            </svg>
            <LegendRow items={tcLegend}/>
          </div>
        )}
    {showAC && (
          <div className="lac-chartpanel" style={{background:T.surface,flex:'1 1 380px',minWidth:0,border:`1px solid ${T.border}`,borderRadius:"12px",padding:"16px"}}>
            <div style={{fontSize:"14px",fontWeight:700,color:T.muted,marginBottom:"10px",textAlign:"center"}}>(b) 평균비용 — ATC, AVC, AFC</div>
            <svg width="100%" viewBox={`0 0 ${SVW} ${SVH}`} onMouseMove={onMM} onMouseLeave={()=>setHQ(null)}>
              <defs>
                <marker id="ma2" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
                  <path d="M0,0 L0,6 L8,3 z" fill={moveDir?moveDir.color:T.yellow}/>
                </marker>
              </defs>
              <g transform={`translate(${MG.left},${MG.top})`}>
                <GridLines GW={GW} GH={GH} ticksX={txs} ticksY={tACa} tX={tX} tY={tAC}/>
                <AxesLines GW={GW} GH={GH} tX={tX} ticksX={txs} tY={tAC} ticksY={tACa} lY="AC"/>

                {acShading && acShading.up && acShading.dn && (
                  <polygon points={`${acShading.up} ${acShading.dn}`} fill={T.k2} opacity="0.1"/>
                )}


                <path d={cPath(QAv,q=>tAC(avc(q,p1)??0),tX,GH)} fill="none" stroke={T.k1} strokeWidth="2" opacity="0.75"/>
                <path d={cPath(QAv,q=>tAC(atc(q,p1)??0),tX,GH)} fill="none" stroke={T.k1} strokeWidth="3.5"/>
                <text x={tX(lAC1)-4} y={Math.max(14,tAC(atc(lAC1,p1)??0)-8)} textAnchor="end" fill={T.k1} fontSize="13" fontWeight="700" fontFamily="monospace">{`ATC${sub(bK)}`}</text>
                <text x={tX(Math.min(9,lAC1))} y={tAC(avc(Math.min(9,lAC1),p1)??0)-8} fill={T.k1} fontSize="13" fontFamily="monospace" opacity="0.7">AVC₁</text>


                {p2 && (
                  <g>

                    <path d={cPath(QAv,q=>tAC(avc(q,p2)??0),tX,GH)} fill="none" stroke={T.k2} strokeWidth="2" opacity="0.75"/>
                    <path d={cPath(QAv,q=>tAC(atc(q,p2)??0),tX,GH)} fill="none" stroke={T.k2} strokeWidth="3.5"/>
                    <text x={tX(lAC2)-4} y={Math.min(GH-4,tAC(atc(lAC2,p2)??0)+16)} textAnchor="end" fill={T.k2} fontSize="13" fontWeight="700" fontFamily="monospace">{`ATC${sub(cK)}`}</text>
                  </g>
                )}
                {acCross && acCrossY!=null && acCrossY>=-12 && acCrossY<=GH+12 && (
                  <g>
                    <line x1={tX(acCross)} y1={0} x2={tX(acCross)} y2={GH} stroke={T.yellow} strokeWidth="1.5" strokeDasharray="5,3" opacity="0.7"/>
                    <circle cx={tX(acCross)} cy={acCrossY} r={8} fill={T.yellow} opacity={0.2}/>
                    <circle cx={tX(acCross)} cy={acCrossY} r={4.5} fill={T.yellow}/>
                    <text x={tX(acCross)+7} y={acCrossY-8} fill={T.yellow} fontSize="13" fontWeight="700" fontFamily="monospace">Q₀={acCross}</text>
                  </g>
                )}
                {showMin && m1acY!=null && m1acY>=-12 && m1acY<=GH+12 && (
                  <g>
                    <circle cx={tX(m1.q)} cy={m1acY} r={10} fill={T.k1} opacity={0.18}/>
                    <circle cx={tX(m1.q)} cy={m1acY} r={5.5} fill={T.k1}/>
                    <line x1={tX(m1.q)} y1={0} x2={tX(m1.q)} y2={GH} stroke={T.k1} strokeWidth="1" strokeDasharray="4,3" opacity="0.35"/>
                    <line x1={0} y1={m1acY} x2={tX(m1.q)} y2={m1acY} stroke={T.k1} strokeWidth="1" strokeDasharray="4,3" opacity="0.25"/>
                    <text x={tX(m1.q)+8} y={m1acY-10} fill={T.k1} fontSize="13" fontWeight="700" fontFamily="monospace">min={m1.v}</text>
                    <text x={tX(m1.q)} y={GH+32} textAnchor="middle" fill={T.k1} fontSize="13" fontFamily="monospace">Q*₁={m1.q}</text>
                  </g>
                )}
                {showMin && m2acY!=null && m2acY>=-12 && m2acY<=GH+12 && (
                  <g>
                    <circle cx={tX(m2.q)} cy={m2acY} r={10} fill={T.k2} opacity={0.18}/>
                    <circle cx={tX(m2.q)} cy={m2acY} r={5.5} fill={T.k2}/>
                    <line x1={tX(m2.q)} y1={0} x2={tX(m2.q)} y2={GH} stroke={T.k2} strokeWidth="1" strokeDasharray="4,3" opacity="0.35"/>
                    <line x1={0} y1={m2acY} x2={tX(m2.q)} y2={m2acY} stroke={T.k2} strokeWidth="1" strokeDasharray="4,3" opacity="0.25"/>
                    <text x={tX(m2.q)+8} y={m2acY+16} fill={T.k2} fontSize="13" fontWeight="700" fontFamily="monospace">min={m2.v}</text>
                    <text x={tX(m2.q)} y={GH+32} textAnchor="middle" fill={T.k2} fontSize="13" fontFamily="monospace">Q*₂={m2.q}</text>
                  </g>
                )}
                {showMin && m1acY!=null && m2acY!=null && moveDir && m1acY>=-12 && m1acY<=GH+12 && m2acY>=-12 && m2acY<=GH+12 && (
                  <g>
                    <line x1={tX(m1.q)+8} y1={m1acY} x2={tX(m2.q)-8} y2={m2acY} stroke={moveDir.color} strokeWidth="2.5" strokeDasharray="6,3" markerEnd="url(#ma2)"/>
                    <text x={(tX(m1.q)+tX(m2.q))/2} y={(m1acY+m2acY)/2-12} textAnchor="middle" fill={moveDir.color} fontSize="13" fontWeight="700" fontFamily="monospace">{moveDir.txt}</text>
                  </g>
                )}
                {hQ && hQ>0.1 && atc(hQ,p1)!=null && tAC(atc(hQ,p1))>=-12 && tAC(atc(hQ,p1))<=GH+12 && (
                  <g>
                    <line x1={tX(hQ)} y1={0} x2={tX(hQ)} y2={GH} stroke={T.pink} strokeWidth="1.2" strokeDasharray="4,3" opacity="0.6"/>
                    <circle cx={tX(hQ)} cy={tAC(atc(hQ,p1))} r={5} fill={T.k1}/>
                    {p2 && atc(hQ,p2)!=null && tAC(atc(hQ,p2))>=-12 && tAC(atc(hQ,p2))<=GH+12 && (
                      <circle cx={tX(hQ)} cy={tAC(atc(hQ,p2))} r={5} fill={T.k2}/>
                    )}
                  </g>
                )}
              </g>
            </svg>
            <LegendRow items={acLegend}/>
          </div>
        )}
      </div>

      <HoverBar hQ={hQ} p1={p1} p2={p2} bK={bK} cK={cK}/>

      {cards && (
        <div className="lac-cards" style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:"10px"}}>
          {cards.map((c,i)=><InfoCard key={i} {...c}/>)}
        </div>
      )}
    </div>
  );
}


// ── STEP 2: SAC 포락선 = LAC ────────────────────────────────────────────────
const YMIN3=0,YMAX3=7,QMAX3=50,SW3=860,SH3=400,MG3={top:24,right:44,bottom:50,left:70};
const GW3=SW3-MG3.left-MG3.right,GH3=SH3-MG3.top-MG3.bottom;
const tX3=q=>(q/QMAX3)*GW3;
const tY3=y=>GH3*(1-(y-YMIN3)/(YMAX3-YMIN3));
const mkP3=pts=>pts.map((p,i)=>`${i===0?"M":"L"}${tX3(p.q).toFixed(2)},${tY3(p.y).toFixed(2)}`).join(" ");
const txs3=[10,20,30,40,50],tys3=[0,1,2,3,4,5,6,7];
const s2lac=Q=>0.02024*(Q-13)*(Q-13)+1.5;

function SACPath({k,isVis,isHov,onEnter}){
  if(!isVis) return null;
  let d="",on=false;
  for(let q=0.05;q<=QMAX3;q=+(q+0.05).toFixed(2)){
    const y=sacV(q,k);
    if(!isFinite(y)||y<YMIN3-0.1||y>YMAX3+0.2){on=false;continue;}
    const cy=tY3(y).toFixed(2);
    d+=on?`L${tX3(q).toFixed(2)},${cy}`:`M${tX3(q).toFixed(2)},${cy}`;
    on=true;
  }
  return d?<path d={d} fill="none" stroke={KC[k]} strokeWidth={isHov?4:2} strokeDasharray="9,5"
    opacity={isHov?1:0.55} style={{cursor:"pointer"}} onMouseEnter={onEnter}/>:null;
}

function SACMinDot({k,isVis,isHov,onEnter,showMin}){
  if(!isVis||!showMin) return null;
  const y=lacV(k);
  if(tY3(y)<-12||tY3(y)>GH3+12) return null;
  return (
    <g onMouseEnter={onEnter} style={{cursor:"pointer"}}>
      <circle cx={tX3(k)} cy={tY3(y)} r={isHov?12:7} fill={KC[k]} opacity={0.2}/>
      <circle cx={tX3(k)} cy={tY3(y)} r={isHov?6:4} fill={KC[k]}/>
    </g>
  );
}

// ── module-level helpers (Step2 전용) ────────────────────────────────────────
function buildSACPath2(k,qMax){
  const bTX=q=>(q/qMax)*GW3;
  let d="",on=false;
  for(let q=0.05;q<=qMax;q=+(q+0.05).toFixed(2)){
    const y=sacV(q,k);
    if(!isFinite(y)||y<YMIN3-0.1||y>YMAX3+0.2){on=false;continue;}
    const cy=tY3(y).toFixed(2);
    d+=on?`L${bTX(q).toFixed(2)},${cy}`:`M${bTX(q).toFixed(2)},${cy}`;
    on=true;
  }
  return d;
}
function buildEnvPath2(ks,qMax){
  const bTX=q=>(q/qMax)*GW3;
  if(!ks||ks.length===0) return "";
  let d="",on=false;
  for(let q=0.05;q<=qMax;q=+(q+0.05).toFixed(2)){
    const y=Math.min(...ks.map(k=>sacV(q,k)));
    if(!isFinite(y)||y<YMIN3-0.1||y>YMAX3+0.2){on=false;continue;}
    const cy=tY3(y).toFixed(2);
    d+=on?`L${bTX(q).toFixed(2)},${cy}`:`M${bTX(q).toFixed(2)},${cy}`;
    on=true;
  }
  return d;
}

function Step2(){
  const [visKs,setVisKs]=useState(new Set([1,3,6]));
  const [showEnv,setShowEnv]=useState(false);
  const [animQ,setAnimQ]=useState(0);
  const [animating,setAnimating]=useState(false);
  const [denseN,setDenseN]=useState(9);
  const [useDense,setUseDense]=useState(false);
  const [hovK,setHovK]=useState(null);
  const [hoverQ,setHoverQ]=useState(null);
  const [qView3,setQView3]=useState(12);
  const tX3v=q=>(q/qView3)*GW3;
  const [showKLabel,setShowKLabel]=useState(true);
  const animRef=useRef(null);
  const aqRef=useRef(0);

  const denseKs=useMemo(()=>Array.from({length:denseN},(_,i)=>+(2+4.5*i/(Math.max(denseN-1,1))).toFixed(2)),[denseN]);
  const activeKs=useMemo(()=>useDense?denseKs:[...visKs].sort((a,b)=>a-b),[useDense,denseKs,visKs]);

  const sacPaths=useMemo(()=>[...visKs].sort((a,b)=>a-b).map(k=>({k,d:buildSACPath2(k,qView3)})),[visKs,qView3]);
  const densePaths=useMemo(()=>denseKs.map(k=>({k,d:buildSACPath2(k,qView3)})),[denseKs,qView3]);
  const fullEnvPath=useMemo(()=>buildEnvPath2(activeKs,qView3),[activeKs,qView3]);

  const envelopeAt=useCallback(q=>activeKs.length>0?Math.min(...activeKs.map(k=>sacV(q,k))):s2lac(q),[activeKs]);

  const stopAnim=useCallback(()=>{
    setAnimating(false);
    if(animRef.current){clearInterval(animRef.current);animRef.current=null;}
  },[]);
  const startDraw=useCallback(()=>{
    stopAnim();setShowEnv(true);setAnimating(true);aqRef.current=0.05;setAnimQ(0.05);
  },[stopAnim]);
  const resetDraw=useCallback(()=>{
    stopAnim();setShowEnv(false);aqRef.current=0;setAnimQ(0);
  },[stopAnim]);
  const toggleK=useCallback(k=>{
    if(useDense||animating) return;
    setVisKs(p=>{const n=new Set(p);if(n.has(k)){if(n.size>1)n.delete(k);}else n.add(k);return n;});
    resetDraw();
  },[useDense,animating,resetDraw]);
  const randomize=useCallback(()=>{
    if(useDense||animating) return;
    const n=Math.floor(Math.random()*4)+2;
    const sh=KL.slice().sort(()=>Math.random()-0.5).slice(0,n);
    setVisKs(new Set(sh));resetDraw();
  },[useDense,animating,resetDraw]);
  const onSvgMove=useCallback((e)=>{
    if(animating) return;
    const r=e.currentTarget.getBoundingClientRect();
    const q=Math.max(0.1,Math.min(qView3-0.05,(e.clientX-r.left)/r.width*SW3-MG3.left)/GW3*qView3);
    setHoverQ(parseFloat(q.toFixed(1)));
  },[animating]);

  useEffect(()=>{
    if(!animating) return;
    animRef.current=setInterval(()=>{
      const nxt=+(aqRef.current+0.1).toFixed(2);
      if(nxt>=QMAX3){aqRef.current=QMAX3;setAnimQ(QMAX3);stopAnim();return;}
      aqRef.current=nxt;setAnimQ(nxt);
    },22);
    return ()=>{if(animRef.current)clearInterval(animRef.current);};
  },[animating,stopAnim]);

  const denseColor=k=>`hsl(${Math.round(200+(k-1)/8*130)},65%,62%)`;
  const minY=k=>0.14*(k-4)*(k-4)+1.5+(k===4?-0.5:k===8?-0.4:0);

  return (
    <div style={{display:"flex",flexDirection:"column",gap:"1.2rem"}}>

      {/* 직관 설명 */}
      <div style={{background:"rgba(251,191,36,0.06)",border:"1px solid rgba(251,191,36,0.25)",borderRadius:"8px",padding:"10px 16px",fontSize:"13px",color:"#fde68a",lineHeight:"1.8"}}>
        <span style={{fontWeight:700}}>💡 쉽게 말하면:</span>{" "}
        편의점 10개 브랜드 음료가 진열됐을 때, 각 생산량(Q)에서 "가장 싼 브랜드 가격"을 이어가면
        자연스럽게 최저가 경계선이 생깁니다. 이것이 <strong style={{color:"#fbbf24"}}>LAC(장기평균비용)</strong> —
        장기적으로 최적 K를 선택하면 항상 도달할 수 있는 비용의 하한선입니다.
        {" "}<strong>슬라이더로 SAC 곡선 수를 늘리면서 포락선이 매끈해지는 과정을 확인하세요.</strong>
      </div>

      {/* 컨트롤 패널 */}
      <div style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:"12px",padding:"14px 16px",display:"flex",flexDirection:"column",gap:"12px"}}>

        {/* 행1: 애니 버튼 + K 라벨 토글 */}
        <div style={{display:"flex",flexWrap:"wrap",gap:"10px",alignItems:"center"}}>
          <button onClick={animating?stopAnim:startDraw}
            style={{background:animating?"rgba(248,113,113,0.15)":`${T.green}18`,
              border:`1.5px solid ${animating?T.red:T.green}`,borderRadius:"8px",
              padding:"7px 18px",cursor:"pointer",color:animating?T.red:T.green,
              fontSize:"13px",fontWeight:700,minWidth:"138px"}}>
            {animating?"⏸ 일시정지":showEnv?"↺ 다시 그리기":"✏️ LAC 그리기"}
          </button>
          <button onClick={resetDraw}
            style={{background:"rgba(255,255,255,0.03)",border:`1px solid ${T.border}`,
              borderRadius:"8px",padding:"7px 12px",cursor:"pointer",color:T.muted,fontSize:"13px"}}>지우기</button>
          <div style={{height:"5px",flex:"0 0 140px",background:"rgba(255,255,255,0.06)",
            borderRadius:"3px",overflow:"hidden"}}>
            <div style={{height:"100%",width:`${(animQ/QMAX3)*100}%`,
              background:`linear-gradient(90deg,${T.green},${T.teal})`,
              borderRadius:"3px",transition:"width 0.06s"}}/>
          </div>
          <div style={{marginLeft:"auto",display:"flex",gap:"8px"}}>
            <Btn active={showKLabel} color={T.yellow} onClick={()=>setShowKLabel(v=>!v)}>K= 라벨</Btn>
          </div>
        </div>

        {/* 행2: K 토글 버튼 (개별 모드) */}
        {!useDense && (
          <div style={{display:"flex",gap:"6px",flexWrap:"wrap",alignItems:"center"}}>
            <span style={{fontSize:"13px",color:T.faint,flexShrink:0}}>SAC 선택:</span>
            {KL.map(k=>(
              <button key={k} onClick={()=>toggleK(k)}
                style={{background:visKs.has(k)?`${KC[k]}22`:"transparent",
                  border:`1.5px solid ${visKs.has(k)?KC[k]:T.border}`,
                  borderRadius:"6px",padding:"4px 9px",
                  cursor:animating?"not-allowed":"pointer",
                  color:visKs.has(k)?KC[k]:T.muted,
                  fontSize:"13px",fontWeight:700,transition:"all 0.15s",
                  opacity:animating?0.5:1}}>K={k}</button>
            ))}
            <button onClick={()=>{setVisKs(new Set(KL));resetDraw();}}
              style={{background:"rgba(255,255,255,0.04)",border:`1px solid ${T.border}`,
                borderRadius:"6px",padding:"4px 9px",cursor:"pointer",color:T.muted,fontSize:"13px"}}>전체</button>
            <button onClick={randomize}
              style={{background:`${T.blue}10`,border:`1px solid ${T.blue}40`,
                borderRadius:"6px",padding:"4px 9px",cursor:"pointer",color:T.blue,fontSize:"13px"}}>🎲 랜덤</button>
          </div>
        )}

        {/* 행3: 곡선 수 슬라이더 */}
        <div style={{display:"flex",alignItems:"center",gap:"12px",flexWrap:"wrap",
          paddingTop:"10px",borderTop:`1px solid ${T.border}`}}>
          <span style={{fontSize:"13px",color:T.muted,flexShrink:0}}>SAC 곡선 수:</span>
          <input type="range" min="3" max="50" step="1" value={denseN}
            onChange={e=>{const n=+e.target.value;setDenseN(n);setUseDense(n>9);resetDraw();}}
            style={{width:"160px",accentColor:T.teal,cursor:"pointer"}}/>
          <span style={{fontSize:"15px",fontWeight:700,color:T.teal,fontFamily:"monospace",minWidth:"42px"}}>{denseN}개</span>
          <span style={{fontSize:"13px",color:denseN>12?T.teal:T.faint,fontStyle:"italic"}}>
            {denseN<=9?"→ 슬라이더를 올리면 포락선이 점점 매끈해집니다":
             denseN<=20?`K를 ${denseN}개 배치 — 포락선 형태가 나타납니다`:
             denseN<=35?`K=${denseN}개 — LAC에 수렴 중입니다`:
             "K=50개 근접 — 거의 완벽한 LAC 포락선!"}
          </span>
        </div>
      </div>

      {/* SVG 그래프 */}
      <div style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:"12px",padding:"16px"}}>
        <div style={{fontSize:"13px",fontWeight:700,color:T.muted,marginBottom:"8px",textAlign:"center"}}>
          {useDense
            ?`SAC ${denseN}개의 하방 포락선 → ${denseN>=35?"거의 완벽한 LAC ✓":"LAC에 수렴 중"}`
            :`선택한 ${visKs.size}개 SAC의 하방경계(포락선) = LAC`}
        </div>
        <svg width="100%" viewBox={`0 0 ${SW3} ${SH3}`}
          onMouseMove={onSvgMove} onMouseLeave={()=>setHovK(null)}
          style={{cursor:"crosshair"}}>
          <defs>
            {/* LAC 그리기 애니: 클립으로 왼→오 reveal */}
            <clipPath id="envClip2">
              <rect x={0} y={-20} width={tX3v(animating?animQ:qView3+0.5)} height={GH3+50}/>
            </clipPath>
          </defs>
          <g transform={`translate(${MG3.left},${MG3.top})`}>
            {/* 그리드 */}
            {txs3.filter(v=>v<=qView3).map(v=><line key={v} x1={tX3v(v)} y1={0} x2={tX3v(v)} y2={GH3} stroke={T.grid}/>)}
            {tys3.map(v=><line key={v} x1={0} y1={tY3(v)} x2={GW3} y2={tY3(v)} stroke={T.grid}/>)}
            {/* 축 */}
            <line x1={0} y1={GH3} x2={GW3+12} y2={GH3} stroke={T.axis} strokeWidth="1.5"/>
            <line x1={0} y1={GH3} x2={0} y2={-10} stroke={T.axis} strokeWidth="1.5"/>
            <polygon points={`${GW3+12},${GH3} ${GW3+5},${GH3-5} ${GW3+5},${GH3+5}`} fill={T.axis}/>
            <polygon points={`0,-10 -5,-3 5,-3`} fill={T.axis}/>
            {txs3.filter(v=>v<=qView3).map(v=>(
              <g key={v}>
                <line x1={tX3v(v)} y1={GH3} x2={tX3v(v)} y2={GH3+5} stroke={T.axis}/>
                <text x={tX3v(v)} y={GH3+20} textAnchor="middle" fill={T.muted} fontSize="13" fontFamily="monospace">{v}</text>
              </g>
            ))}
            {tys3.map(v=>(
              <g key={v}>
                <line x1={0} y1={tY3(v)} x2={-5} y2={tY3(v)} stroke={T.axis}/>
                <text x={-10} y={tY3(v)+5} textAnchor="end" fill={T.muted} fontSize="13" fontFamily="monospace">{v.toFixed(1)}</text>
              </g>
            ))}
            <text x={GW3+16} y={GH3+6} fill={T.muted} fontSize="14" fontFamily="monospace">Q</text>
            <text x={-10} y={-14} textAnchor="middle" fill={T.muted} fontSize="14" fontFamily="monospace">AC</text>

            {/* ── SAC 곡선들 ── */}
            {useDense
              ? densePaths.map(({k,d},i)=>(
                  <g key={i}>
                    <path d={d} fill="none" stroke={denseColor(k)}
                      strokeWidth={denseN>35?"1.0":denseN>20?"1.4":"1.8"}
                      strokeDasharray="5,3"
                      opacity={denseN>35?"0.55":denseN>20?"0.65":"0.80"}/>
                    {showKLabel && denseN<=14 && minY(k)<=YMAX3 && (
                      <text x={tX3(k)} y={tY3(minY(k))-9}
                        textAnchor="middle" fill={denseColor(k)}
                        fontSize="13" fontFamily="monospace" opacity="0.8">K={k.toFixed(1)}</text>
                    )}
                  </g>
                ))
              : sacPaths.map(({k,d})=>{
                  const isHov=hovK===k;
                  const my=minY(k);
                  return (
                    <g key={k} onMouseEnter={()=>setHovK(k)} style={{cursor:"pointer"}}>
                      <path d={d} fill="none" stroke={KC[k]}
                        strokeWidth={isHov?4:2.2} strokeDasharray="10,5"
                        opacity={isHov?1:0.65}/>
                      {showKLabel && my<=YMAX3 && k<=QMAX3 && (()=>{
                        const cx=tX3v(k===1?7.0:k===2?9.0:k===5?15.5:k===6?18:k===7?21.0:k===8?23.5:1.5*k+7), cy=tY3(my);
                        if(cy<-8||cy>GH3+8) return null;
                        return (
                          <g>
                            <circle cx={cx} cy={cy} r={isHov?9:5} fill={KC[k]} opacity={0.9}/>
                            <text x={cx} y={cy-12}
                              textAnchor="middle" fill={KC[k]}
                              fontSize="13" fontFamily="monospace" fontWeight="700"
                              style={{paintOrder:"stroke",stroke:"rgba(10,15,20,0.85)",strokeWidth:"3px"}}>
                              K={k}
                            </text>
                          </g>
                        );
                      })()}
                    </g>
                  );
                })
            }

            {/* ── 포락선(LAC) — clipPath로 왼→오 reveal ── */}
            {showEnv && (
              <g>
                {/* 전체 경로 (흐리게 미리보기) */}
                <path d={fullEnvPath} fill="none" stroke={T.red}
                  strokeWidth="4.5" strokeLinecap="round" opacity="0.22"/>
                {/* clip으로 진행만큼만 표시 */}
                <path d={fullEnvPath} fill="none" stroke={T.red}
                  strokeWidth="6" strokeLinecap="round" opacity="1.0"
                  clipPath="url(#envClip2)"/>
                {/* 그리는 점 (연필 효과) */}
                {animating && (()=>{
                  const ey=envelopeAt(animQ);
                  if(ey<YMIN3||ey>YMAX3) return null;
                  return (
                    <g>
                      <circle cx={tX3(animQ)} cy={tY3(ey)} r={14} fill={T.green} opacity="0.15"/>
                      <circle cx={tX3(animQ)} cy={tY3(ey)} r={7} fill={T.green} opacity="0.9"/>
                    </g>
                  );
                })()}
                {/* 완성 라벨 */}
                {!animating && (
                  <text x={GW3-4} y={tY3(envelopeAt(QMAX3-0.1))-14}
                    textAnchor="end" fill={T.red} fontSize="15"
                    fontWeight="700" fontFamily="monospace"
                    style={{paintOrder:"stroke",stroke:"rgba(10,15,20,0.7)",strokeWidth:"3px"}}>
                    {useDense&&denseN>=35?"LAC (완성!)":"LAC (포락선)"}
                  </text>
                )}
              </g>
            )}

            {/* Q 수직선 + 호버 점 */}
            {(()=>{
              const ey=envelopeAt(hoverQ);
              return (
                <g>
                  <line x1={tX3v(hoverQ||qView3/2)} y1={0} x2={tX3v(hoverQ||qView3/2)} y2={GH3}
                    stroke="rgba(255,255,255,0.2)" strokeWidth="1.5" strokeDasharray="5,3"/>
                  {showEnv && !animating && hoverQ && ey>=YMIN3 && ey<=YMAX3 && (
                    <g>
                      <circle cx={tX3v(hoverQ)} cy={tY3(ey)} r={6} fill={T.red} opacity={0.9}/>
                      <line x1={0} y1={tY3(ey)} x2={tX3v(hoverQ)} y2={tY3(ey)}
                        stroke={T.red} strokeWidth="1" strokeDasharray="4,3" opacity="0.4"/>
                    </g>
                  )}
                </g>
              );
            })()}
          </g>
        </svg>
      </div>

      {/* Q 표시범위 슬라이더 (줌) */}
      <div style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:"10px",padding:"12px 18px"}}>
        <div style={{display:"flex",alignItems:"center",gap:"12px",marginBottom:"6px"}}>
          <span style={{fontSize:"13px",color:T.muted,flexShrink:0}}>표시 범위:</span>
          <input type="range" min="3" max={QMAX3} step="0.5" value={qView3}
            onChange={e=>setQView3(parseFloat(e.target.value))}
            style={{flex:1,accentColor:T.blue,cursor:"pointer"}}/>
          <span style={{fontSize:"15px",fontWeight:700,color:T.blue,fontFamily:"monospace",minWidth:"72px"}}>Q=0~{qView3.toFixed(0)}</span>
        </div>
        <div style={{fontSize:"13px",color:T.faint}}>
          💡 범위를 줄이면 왼쪽을 확대해서 볼 수 있습니다
          {hoverQ && showEnv && !animating && (
            <span style={{marginLeft:"16px",color:T.red,fontFamily:"monospace"}}>
              Q={hoverQ.toFixed(1)}: LAC={envelopeAt(hoverQ).toFixed(3)}
            </span>
          )}
        </div>
      </div>

      <div className="lac-cards" style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:"10px"}}>
        {[
          {color:T.blue,icon:"📐",title:"포락선 원리",body:"모든 K에서 SAC ≥ LAC. 각 Q에서 SAC들의 하방 경계 = LAC. (Δ=SAC-LAC ≥ 0 항상 성립)"},
          {color:T.green,icon:"✏️",title:"포락선 형성",body:"곡선 수 슬라이더를 50까지 올려보세요. K가 촘촘할수록 포락선이 매끈한 U자 LAC로 수렴합니다."},
          {color:T.orange,icon:"📉",title:"규모의 경제/비경제",body:"K=1~4: LAC 하락 (규모의 경제). K=4~9: LAC 상승 (규모의 비경제). K=4 최솟점 = 최적시설규모."},
        ].map((c,i)=><InfoCard key={i} {...c}/>)}
      </div>
    </div>
  );
}

// ── STEP 3: 산출량별 최적 시설규모 (Image 1) ──────────────────────────────────
// trueLAC = 진짜 포락선: 0.06667*(Q-4)^2 + 1.5
// SAC0(K=3), SAC1(K=4 optimal), SAC2(K=5)
// A=(1.39,1.787) B=(2,1.72) C=(4,1.5) D=(6,1.72) E=(6.61,1.787)
const S3={XMAX:18,YMIN:0,YMAX:4.0,SW:780,SH:380,MG:{top:24,right:44,bottom:50,left:64}};
S3.GW=S3.SW-S3.MG.left-S3.MG.right;S3.GH=S3.SH-S3.MG.top-S3.MG.bottom;
const s3tX=Q=>(Q/S3.XMAX)*S3.GW;
const s3tY=Y=>S3.GH*(1-(Y-S3.YMIN)/(S3.YMAX-S3.YMIN));
const s3lac=Q=>0.02024*(Q-13)*(Q-13)+1.5;
const s3sac=(Q,K)=>{const off=K===1?5.5:K===2?6:7;return 0.03*(Q-1.5*K-off)*(Q-1.5*K-off)+(0.14*(K-4)*(K-4)+1.5);};
const s3pts=Array.from({length:161},(_,i)=>+(i*0.05).toFixed(2)).filter(q=>q>0.02);
function s3path(fn){
  let d="",on=false;
  for(const q of s3pts){
    const y=fn(q);
    if(!isFinite(y)||y<S3.YMIN-0.05||y>S3.YMAX+0.1){on=false;continue;}
    const cy=s3tY(y).toFixed(2);
    d+=on?`L${s3tX(q).toFixed(2)},${cy}`:`M${s3tX(q).toFixed(2)},${cy}`;
    on=true;
  }
  return d;
}
const S3_Q1=8.4,S3_Q2=17.6,S3_Qc=13;

function Step3(){
  const [show0,setShow0]=useState(true);
  const [show1,setShow1]=useState(true);
  const [show2,setShow2]=useState(true);
  const [showPts,setShowPts]=useState(true);
  const pLAC=useMemo(()=>s3path(s3lac),[]);
  const pSAC0=useMemo(()=>s3path(q=>s3sac(q,3)),[]);
  const pSAC1=useMemo(()=>s3path(q=>s3sac(q,4)),[]);
  const pSAC2=useMemo(()=>s3path(q=>s3sac(q,5)),[]);
  const txs=[2,4,6,8,10,12,14,16,18];
  const tys=[0,0.5,1.0,1.5,2.0,2.5,3.0,3.5,4.0];

  function Dot({pt,color,label,anchor="start",dy=-14,dx=10,r=7}){
    const cx=s3tX(pt[0]),cy=s3tY(pt[1]);
    if(cy<-12||cy>S3.GH+12) return null;
    return (
      <g>
        <circle cx={cx} cy={cy} r={r+4} fill={color} opacity={0.18}/>
        <circle cx={cx} cy={cy} r={r} fill={color}/>
        <text x={cx+dx} y={cy+dy} fill={color} fontSize="14" fontWeight="700" fontFamily="monospace" textAnchor={anchor}>{label}</text>
      </g>
    );
  }

  const A=[S3_Q1,s3lac(S3_Q1)];
  const B=[11.5,1.64];
  const C=[S3_Qc,1.5];
  const D=[14.5,1.64];
  const E=[S3_Q2,s3lac(S3_Q2)];

  return (
    <div style={{display:"flex",flexDirection:"column",gap:"1.2rem"}}>

      {/* 직관 설명 */}
      <div style={{background:"rgba(251,191,36,0.06)",border:"1px solid rgba(251,191,36,0.25)",borderRadius:"8px",padding:"10px 16px",fontSize:"13px",color:"#fde68a",lineHeight:"1.8"}}>
        <span style={{fontWeight:700}}>💡 쉽게 말하면:</span>{" "}
        Q₁을 생산하려면 <em>"작은 공장(K₀)을 가득 돌리는 것"</em>이 최적입니다.
        Qc에서는 <em>"중간 공장(Kc)의 딱 최적 가동"</em>이 최적 — 이 점(C)에서만 SAC 최솟점 = LAC 최솟점이 일치합니다.
        Q₂에서는 <em>"큰 공장(K₂)을 부분 가동"</em>이 최적입니다.
        각 생산량마다 최적 규모가 다르기 때문에, LAC는 SAC들의 접점을 따라가는 곡선입니다.
      </div>

      <div style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:"12px",padding:"12px 16px",display:"flex",flexWrap:"wrap",gap:"10px",alignItems:"center"}}>
        <span style={{fontSize:"13px",color:T.muted}}>SAC 표시:</span>
        <Btn active={show0} color={T.orange} onClick={()=>setShow0(v=>!v)}>SAC₀(K=3) Q₁ 최적</Btn>
        <Btn active={show1} color={T.teal} onClick={()=>setShow1(v=>!v)}>SAC₁(K=4) 최적시설 ✓</Btn>
        <Btn active={show2} color={T.purple} onClick={()=>setShow2(v=>!v)}>SAC₂(K=5) Q₂ 최적</Btn>
        <div style={{marginLeft:"auto"}}>
          <Btn active={showPts} color={T.yellow} onClick={()=>setShowPts(v=>!v)}>접점 A~E</Btn>
        </div>
      </div>
      <div style={{background:"rgba(52,211,153,0.06)",border:"1px solid rgba(52,211,153,0.25)",borderRadius:"10px",padding:"10px 18px",fontSize:"13px",color:"#a7f3d0",lineHeight:"1.9"}}>
        <strong>💡 핵심:</strong>{" "}C점을 제외한 모든 접점에서{" "}
        <strong style={{color:T.yellow}}>SAC의 최솟점 ≠ LAC의 접점.</strong>{" "}
        C점(Qc)에서만 SAC₁ 최솟점 = LAC 최솟점 → 최적시설규모(Kc)의 최적생산량(Qc).
      </div>
      <div style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:"12px",padding:"16px"}}>
        <div style={{fontSize:"13px",fontWeight:700,color:T.muted,marginBottom:"8px",textAlign:"center"}}>
          단기평균비용(SAC)과 장기평균비용(LAC)의 관계 — 접합점과 최솟점
        </div>
        <svg width="100%" viewBox={`0 0 ${S3.SW} ${S3.SH}`}>
          <g transform={`translate(${S3.MG.left},${S3.MG.top})`}>
            {txs.map(v=><line key={v} x1={s3tX(v)} y1={0} x2={s3tX(v)} y2={S3.GH} stroke={T.grid}/>)}
            {tys.map(v=><line key={v} x1={0} y1={s3tY(v)} x2={S3.GW} y2={s3tY(v)} stroke={T.grid}/>)}
            <line x1={0} y1={S3.GH} x2={S3.GW+14} y2={S3.GH} stroke={T.axis} strokeWidth="1.5"/>
            <line x1={0} y1={S3.GH} x2={0} y2={-10} stroke={T.axis} strokeWidth="1.5"/>
            <polygon points={`${S3.GW+14},${S3.GH} ${S3.GW+7},${S3.GH-5} ${S3.GW+7},${S3.GH+5}`} fill={T.axis}/>
            <polygon points={`0,-10 -5,-3 5,-3`} fill={T.axis}/>
            {txs.map(v=>(
              <g key={v}>
                <line x1={s3tX(v)} y1={S3.GH} x2={s3tX(v)} y2={S3.GH+5} stroke={T.axis}/>
                <text x={s3tX(v)} y={S3.GH+20} textAnchor="middle" fill={T.muted} fontSize="13" fontFamily="monospace">{v}</text>
              </g>
            ))}
            {tys.map(v=>(
              <g key={v}>
                <line x1={0} y1={s3tY(v)} x2={-5} y2={s3tY(v)} stroke={T.axis}/>
                <text x={-10} y={s3tY(v)+4} textAnchor="end" fill={T.muted} fontSize="13" fontFamily="monospace">{v.toFixed(1)}</text>
              </g>
            ))}
            <text x={S3.GW+18} y={S3.GH+5} fill={T.muted} fontSize="13" fontFamily="monospace">Q</text>
            <text x={-8} y={-14} textAnchor="middle" fill={T.muted} fontSize="13" fontFamily="monospace">AC</text>
            {show0 && <path d={pSAC0} fill="none" stroke={T.orange} strokeWidth="2.8" strokeDasharray="10,5" opacity="0.85"/>}
            {show1 && <path d={pSAC1} fill="none" stroke={T.teal} strokeWidth="2.8" strokeDasharray="10,5" opacity="0.85"/>}
            {show2 && <path d={pSAC2} fill="none" stroke={T.purple} strokeWidth="2.8" strokeDasharray="10,5" opacity="0.85"/>}
            <path d={pLAC} fill="none" stroke={T.red} strokeWidth="5" strokeLinecap="round" opacity="0.95"/>
            {showPts && (
              <g>
                <line x1={s3tX(S3_Q1)} y1={0} x2={s3tX(S3_Q1)} y2={S3.GH} stroke={T.orange} strokeWidth="1.3" strokeDasharray="6,4" opacity="0.55"/>
                <text x={s3tX(S3_Q1)} y={S3.GH+38} textAnchor="middle" fill={T.orange} fontSize="13" fontWeight="700" fontFamily="monospace">Q₁</text>
                <line x1={s3tX(S3_Qc)} y1={0} x2={s3tX(S3_Qc)} y2={S3.GH} stroke={T.green} strokeWidth="1.5" strokeDasharray="6,4" opacity="0.6"/>
                <text x={s3tX(S3_Qc)} y={S3.GH+38} textAnchor="middle" fill={T.green} fontSize="13" fontWeight="700" fontFamily="monospace">Qc</text>
                <line x1={s3tX(S3_Q2)} y1={0} x2={s3tX(S3_Q2)} y2={S3.GH} stroke={T.purple} strokeWidth="1.3" strokeDasharray="6,4" opacity="0.55"/>
                <text x={s3tX(S3_Q2)} y={S3.GH+38} textAnchor="middle" fill={T.purple} fontSize="13" fontWeight="700" fontFamily="monospace">Q₂</text>
                <line x1={0} y1={s3tY(1.787)} x2={s3tX(S3_Q2+0.2)} y2={s3tY(1.787)} stroke={T.yellow} strokeWidth="1" strokeDasharray="4,4" opacity="0.35"/>
                <line x1={0} y1={s3tY(1.72)} x2={s3tX(6.3)} y2={s3tY(1.72)} stroke={T.teal} strokeWidth="1" strokeDasharray="4,4" opacity="0.3"/>
                <line x1={0} y1={s3tY(1.5)} x2={s3tX(S3_Qc+0.2)} y2={s3tY(1.5)} stroke={T.green} strokeWidth="1" strokeDasharray="4,4" opacity="0.35"/>
              </g>
            )}
            {showPts && show0 && <Dot pt={A} color={T.orange} label="A" dx={-22} dy={-14} anchor="end"/>}
            {showPts && show0 && <Dot pt={B} color={T.blue} label="B" dx={10} dy={-14}/>}
            {showPts && <Dot pt={C} color={T.green} label="C" r={9} dx={12} dy={-18}/>}
            {showPts && show2 && <Dot pt={D} color={T.blue} label="D" dx={10} dy={-14}/>}
            {showPts && show2 && <Dot pt={E} color={T.purple} label="E" dx={10} dy={-14}/>}
            {show0 && <text x={s3tX(4.5)} y={s3tY(2.5)} fill={T.orange} fontSize="13" fontWeight="700" fontFamily="monospace">SAC₀(K=3)</text>}
            {show1 && <text x={s3tX(9.2)} y={s3tY(1.58)} fill={T.teal} fontSize="13" fontWeight="700" fontFamily="monospace">SAC₁(K=4)</text>}
            {show2 && <text x={s3tX(13.0)} y={s3tY(2.5)} fill={T.purple} fontSize="13" fontWeight="700" fontFamily="monospace">SAC₂(K=5)</text>}
            <text x={S3.GW-4} y={s3tY(s3lac(7.95))-12} textAnchor="end" fill={T.red} fontSize="16" fontWeight="700" fontFamily="monospace">LAC</text>
          </g>
        </svg>
      </div>
      <div className="lac-cards" style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:"10px"}}>
        {[
          {color:T.orange,icon:"🔑",title:"Q₁ → A점: SAC₀ 하강 구간 접점",body:"Q₁에서 SAC₀(K₀)가 LAC에 접함(A). B는 SAC₀ 최솟점 → A는 B 왼쪽(하강 구간). SAC₀의 최솟점 ≠ LAC 접점."},
          {color:T.green,icon:"✅",title:"Qc → C점: 유일한 최솟점 일치",body:"C에서만 SAC₁ 최솟점 = LAC 최솟점. Kc = 최적시설규모(optimum scale of plant), Qc = 장기최적생산수준."},
          {color:T.purple,icon:"🔑",title:"Q₂ → E점: SAC₂ 상승 구간 접점",body:"Q₂에서 SAC₂(K₂)가 LAC에 접함(E). D는 SAC₂ 최솟점 → E는 D 오른쪽(상승 구간). SAC₂ 최솟점 ≠ LAC 접점."},
        ].map((c,i)=><InfoCard key={i} {...c}/>)}
      </div>
    </div>
  );
}

// ── STEP 4: LAC=LMC=SAC=SMC (Image 2) ──────────────────────────────────────
// K0=2(소규모), K1=3(중간), Kc=4(최적)
// SMC_K(Q) = 0.30Q^2 - 0.40KQ + 0.10K^2 + lacV(K)
// LMC(Q) = 0.200Q^2 - 1.0667Q + 2.5667
const S4={XMIN:0.3,XMAX:15,YMIN:0,YMAX:5.5,SW:820,SH:430,MG:{top:24,right:50,bottom:50,left:64}};
S4.GW=S4.SW-S4.MG.left-S4.MG.right;S4.GH=S4.SH-S4.MG.top-S4.MG.bottom;
const s4tX=Q=>S4.GW*(Q-S4.XMIN)/(S4.XMAX-S4.XMIN);
const s4tY=Y=>S4.GH*(1-(Y-S4.YMIN)/(S4.YMAX-S4.YMIN));
const s4lac=Q=>0.02024*(Q-13)*(Q-13)+1.5;
const s4lmc=Q=>0.06072*Q*Q-1.05253*Q+4.92072;
const s4sac=(Q,K)=>{const off=K===1?5.5:K===2?6:7;return 0.03*(Q-1.5*K-off)*(Q-1.5*K-off)+(0.14*(K-4)*(K-4)+1.5);};
const s4smc=(Q,K)=>{const off=K===1?5.5:K===2?6:7;return 0.03*(Q-1.5*K-off)*(3*Q-1.5*K-off)+(0.14*(K-4)*(K-4)+1.5);};
const s4qs=Array.from({length:130},(_,i)=>+(S4.XMIN+i*0.05).toFixed(2));
function s4path(fn){
  let d="",on=false;
  for(const q of s4qs){
    const y=fn(q);
    if(!isFinite(y)||y<S4.YMIN-0.05||y>S4.YMAX+0.15){on=false;continue;}
    const cy=s4tY(y).toFixed(2);
    d+=on?`L${s4tX(q).toFixed(2)},${cy}`:`M${s4tX(q).toFixed(2)},${cy}`;
    on=true;
  }
  return d;
}
const S4_Qa=10.0,S4_Qb=11.5,S4_Qc=13;

function Step4(){
  const [showK0,setShowK0]=useState(true);
  const [showK1,setShowK1]=useState(true);
  const [showKc,setShowKc]=useState(true);
  const [showLMC,setShowLMC]=useState(true);
  const [showPts,setShowPts]=useState(true);
  const txs4=[2,4,6,8,10,12,14];
  const tys4=[0,1,2,3,4,5];

  function Pt({x,y,color,label,anchor="start",dx=8,dy=-14,r=6}){
    const cx=s4tX(x),cy=s4tY(y);
    if(cy<-12||cy>S4.GH+12||cx<-12||cx>S4.GW+12) return null;
    return (
      <g>
        <circle cx={cx} cy={cy} r={r+4} fill={color} opacity={0.2}/>
        <circle cx={cx} cy={cy} r={r} fill={color}/>
        <text x={cx+dx} y={cy+dy} fill={color} fontSize="13" fontWeight="700" fontFamily="monospace" textAnchor={anchor}>{label}</text>
      </g>
    );
  }

  return (
    <div style={{display:"flex",flexDirection:"column",gap:"1.2rem"}}>

      {/* 직관 설명 */}
      <div style={{background:"rgba(251,191,36,0.06)",border:"1px solid rgba(251,191,36,0.25)",borderRadius:"8px",padding:"10px 16px",fontSize:"13px",color:"#fde68a",lineHeight:"1.8"}}>
        <span style={{fontWeight:700}}>💡 쉽게 말하면:</span>{" "}
        마라톤 선수가 일정 페이스(MC)로 달릴 때, 현재 평균 페이스(AC)보다 빠르면 평균이 올라가고
        느리면 내려갑니다. 단기(SMC=SAC)와 장기(LMC=LAC)가 동시에 최적인 순간,
        즉 <strong style={{color:"#fbbf24"}}>C점(Qc)에서 LAC=LMC=SAC=SMC</strong>가 성립합니다 — 이것이 장기완전경쟁균형입니다.
      </div>

      <div style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:"12px",padding:"12px 16px",display:"flex",flexWrap:"wrap",gap:"10px",alignItems:"center"}}>
        <span style={{fontSize:"13px",color:T.muted}}>규모 선택:</span>
        <Btn active={showK0} color={T.orange} onClick={()=>setShowK0(v=>!v)}>SAC₀+SMC₀ (K=K₀)</Btn>
        <Btn active={showK1} color={T.green} onClick={()=>setShowK1(v=>!v)}>SAC₁+SMC₁ (K=K₁)</Btn>
        <Btn active={showKc} color={T.blue} onClick={()=>setShowKc(v=>!v)}>SAC_C+SMC_C (K=Kc)</Btn>
        <Btn active={showLMC} color={T.red} onClick={()=>setShowLMC(v=>!v)}>LMC</Btn>
        <Btn active={showPts} color={T.yellow} onClick={()=>setShowPts(v=>!v)}>접점</Btn>
      </div>
      <div style={{background:"rgba(96,165,250,0.07)",border:"1px solid rgba(96,165,250,0.3)",borderRadius:"10px",padding:"11px 20px",textAlign:"center",fontSize:"15px",fontWeight:700,color:T.blue}}>
        💡 C점(Qc):{" "}<span style={{color:T.red}}>LAC = LMC</span>{" = "}<span style={{color:T.blue}}>SAC_C = SMC_C</span>{" ← 장기완전경쟁균형"}
      </div>
      <div style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:"12px",padding:"16px"}}>
        <div style={{fontSize:"13px",fontWeight:700,color:T.muted,marginBottom:"8px",textAlign:"center"}}>
          장기한계비용(LMC)과 단기비용곡선들의 관계
        </div>
        <svg width="100%" viewBox={`0 0 ${S4.SW} ${S4.SH}`}>
          <g transform={`translate(${S4.MG.left},${S4.MG.top})`}>
            {txs4.map(v=><line key={v} x1={s4tX(v)} y1={0} x2={s4tX(v)} y2={S4.GH} stroke={T.grid}/>)}
            {tys4.map(v=><line key={v} x1={0} y1={s4tY(v)} x2={S4.GW} y2={s4tY(v)} stroke={T.grid}/>)}
            <line x1={0} y1={S4.GH} x2={S4.GW+14} y2={S4.GH} stroke={T.axis} strokeWidth="1.5"/>
            <line x1={0} y1={S4.GH} x2={0} y2={-10} stroke={T.axis} strokeWidth="1.5"/>
            <polygon points={`${S4.GW+14},${S4.GH} ${S4.GW+7},${S4.GH-5} ${S4.GW+7},${S4.GH+5}`} fill={T.axis}/>
            <polygon points={`0,-10 -5,-3 5,-3`} fill={T.axis}/>
            {txs4.map(v=>(
              <g key={v}>
                <line x1={s4tX(v)} y1={S4.GH} x2={s4tX(v)} y2={S4.GH+5} stroke={T.axis}/>
                <text x={s4tX(v)} y={S4.GH+20} textAnchor="middle" fill={T.muted} fontSize="13" fontFamily="monospace">{v}</text>
              </g>
            ))}
            {tys4.map(v=>(
              <g key={v}>
                <line x1={0} y1={s4tY(v)} x2={-5} y2={s4tY(v)} stroke={T.axis}/>
                <text x={-10} y={s4tY(v)+4} textAnchor="end" fill={T.muted} fontSize="13" fontFamily="monospace">{v.toFixed(1)}</text>
              </g>
            ))}
            <text x={S4.GW+18} y={S4.GH+5} fill={T.muted} fontSize="13" fontFamily="monospace">Q</text>
            <text x={-8} y={-14} textAnchor="middle" fill={T.muted} fontSize="14" fontFamily="monospace">AC,MC</text>
            {showPts && (
              <g>
                <line x1={s4tX(S4_Qa)} y1={0} x2={s4tX(S4_Qa)} y2={S4.GH} stroke={T.orange} strokeWidth="1.2" strokeDasharray="5,4" opacity="0.5"/>
                <text x={s4tX(S4_Qa)} y={S4.GH+37} textAnchor="middle" fill={T.orange} fontSize="13" fontFamily="monospace">Q_a</text>
                <line x1={s4tX(S4_Qb)} y1={0} x2={s4tX(S4_Qb)} y2={S4.GH} stroke={T.green} strokeWidth="1.2" strokeDasharray="5,4" opacity="0.5"/>
                <text x={s4tX(S4_Qb)} y={S4.GH+37} textAnchor="middle" fill={T.green} fontSize="13" fontFamily="monospace">Q_b</text>
                <line x1={s4tX(S4_Qc)} y1={0} x2={s4tX(S4_Qc)} y2={S4.GH} stroke={T.blue} strokeWidth="1.8" strokeDasharray="6,3" opacity="0.65"/>
                <text x={s4tX(S4_Qc)} y={S4.GH+37} textAnchor="middle" fill={T.blue} fontSize="13" fontWeight="700" fontFamily="monospace">Qc</text>
              </g>
            )}
            {showK0 && (
              <g>
                <path d={s4path(q=>s4sac(q,2))} fill="none" stroke={T.orange} strokeWidth="2.5" opacity="0.9"/>
                <path d={s4path(q=>s4smc(q,2))} fill="none" stroke={T.orange} strokeWidth="1.8" strokeDasharray="9,4" opacity="0.7"/>
                <text x={s4tX(2.0)} y={s4tY(s4sac(2.0,2))-12} fill={T.orange} fontSize="13" fontWeight="700" fontFamily="monospace">SAC₀(K₀)</text>
                <text x={s4tX(1.5)} y={s4tY(s4smc(1.5,2))+18} fill={T.orange} fontSize="13" fontFamily="monospace" opacity="0.8">SMC₀(K₀)</text>
              </g>
            )}
            {showK1 && (
              <g>
                <path d={s4path(q=>s4sac(q,3))} fill="none" stroke={T.green} strokeWidth="2.5" opacity="0.9"/>
                <path d={s4path(q=>s4smc(q,3))} fill="none" stroke={T.green} strokeWidth="1.8" strokeDasharray="9,4" opacity="0.7"/>
                <text x={s4tX(3.5)} y={s4tY(s4sac(3.5,3))-12} fill={T.green} fontSize="13" fontWeight="700" fontFamily="monospace">SAC₁(K₁)</text>
                <text x={s4tX(2.5)} y={s4tY(s4smc(2.5,3))+18} fill={T.green} fontSize="13" fontFamily="monospace" opacity="0.8">SMC₁(K₁)</text>
              </g>
            )}
            {showKc && (
              <g>
                <path d={s4path(q=>s4sac(q,4))} fill="none" stroke={T.blue} strokeWidth="2.5" opacity="0.9"/>
                <path d={s4path(q=>s4smc(q,4))} fill="none" stroke={T.blue} strokeWidth="1.8" strokeDasharray="9,4" opacity="0.7"/>
                <text x={s4tX(9.5)} y={s4tY(s4sac(9.5,4))-12} fill={T.blue} fontSize="13" fontWeight="700" fontFamily="monospace">SAC_C(Kc)</text>
                <text x={s4tX(8.5)} y={s4tY(s4smc(8.5,4))+18} fill={T.blue} fontSize="13" fontFamily="monospace" opacity="0.8">SMC_C(Kc)</text>
              </g>
            )}
            <path d={s4path(s4lac)} fill="none" stroke={T.red} strokeWidth="5" strokeLinecap="round" opacity="0.9"/>
            <text x={s4tX(12.5)} y={s4tY(s4lac(12.5))-14} textAnchor="end" fill={T.red} fontSize="16" fontWeight="700" fontFamily="monospace">LAC</text>
            {showLMC && (
              <g>
                <path d={s4path(s4lmc)} fill="none" stroke={T.red} strokeWidth="3" strokeDasharray="12,5" opacity="0.8"/>
                <text x={s4tX(12.5)} y={s4tY(s4lmc(12.5))+20} textAnchor="end" fill={T.red} fontSize="14" fontWeight="700" fontFamily="monospace">LMC</text>
              </g>
            )}
            {showPts && showK0 && (
              <g>
                <Pt x={S4_Qa} y={s4sac(S4_Qa,2)} color={T.orange} label="a" dx={-16} dy={-14} anchor="end"/>
                <Pt x={S4_Qa} y={s4smc(S4_Qa,2)} color={T.orange} label="a′" dx={-16} dy={14} anchor="end" r={5}/>
              </g>
            )}
            {showPts && showK0 && <Pt x={S4_Qb} y={s4sac(S4_Qb,2)} color={T.orange} label="b" dx={8} dy={-14}/>}
            {showPts && showK1 && (
              <g>
                <Pt x={S4_Qb} y={s4sac(S4_Qb,3)} color={T.green} label="e" dx={8} dy={-14}/>
                <Pt x={S4_Qb} y={s4smc(S4_Qb,3)} color={T.green} label="e′" dx={8} dy={14} r={5}/>
              </g>
            )}
            <circle cx={s4tX(S4_Qc)} cy={s4tY(1.5)} r={22} fill={T.yellow} opacity={0.1}/>
            <circle cx={s4tX(S4_Qc)} cy={s4tY(1.5)} r={11} fill={T.yellow} opacity={0.25}/>
            <circle cx={s4tX(S4_Qc)} cy={s4tY(1.5)} r={6} fill={T.yellow}/>
            <text x={s4tX(S4_Qc)+14} y={s4tY(1.5)-18} fill={T.yellow} fontSize="16" fontWeight="700" fontFamily="monospace">C</text>
            <rect x={s4tX(6)} y={s4tY(2.9)} width="320" height="74" rx="8"
              fill="rgba(10,15,20,0.9)" stroke={T.red} strokeWidth="1.5"/>
            <text x={s4tX(6)+14} y={s4tY(2.9)+22} fill={T.text} fontSize="13" fontFamily="monospace">장기평균비용(LAC) = 장기한계비용(LMC)</text>
            <text x={s4tX(6)+14} y={s4tY(2.9)+44} fill={T.text} fontSize="13" fontFamily="monospace">= 단기평균비용(SAC_C) = 단기한계비용(SMC_C)</text>
            <text x={s4tX(6)+14} y={s4tY(2.9)+63} fill={T.yellow} fontSize="13" fontWeight="700" fontFamily="monospace">@ Q=Qc (장기완전경쟁균형)</text>
          </g>
        </svg>
      </div>
      <div className="lac-cards" style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:"10px"}}>
        {[
          {color:T.orange,icon:"🏭",title:"Q_a에서: a > a′",body:"Q_a에서 K₀ 사용 시 SAC₀(a) > SMC₀(a′). SAC 하락 중 → MC < AC. a': 추가 1단위 생산의 실제 비용, a: 현재 평균비용."},
          {color:T.green,icon:"⚙️",title:"Q_b에서: b > e > e′",body:"Q_b에서 K₁(SAC₁=e)이 K₀(SAC₀=b)보다 효율적. SMC₁(e′)은 더 낮아 추가 생산 여지. 장기적으로 K₁으로 전환 유리."},
          {color:T.yellow,icon:"⚖️",title:"Qc에서: LAC=LMC=SAC_C=SMC_C",body:"최적 Kc 규모로 Qc 생산 시 4개 비용 일치. 단기·장기 모두 최적인 유일한 점. 장기완전경쟁균형에서 P=LAC=LMC."},
        ].map((c,i)=><InfoCard key={i} {...c}/>)}
      </div>
    </div>
  );
}

// ── MAIN ──────────────────────────────────────────────────────────────────────
const TABS=[
  {id:"s1",label:"Step 1",sub:"단기비용 곡선 변화",color:T.blue},
  {id:"s2",label:"Step 2",sub:"SAC 포락선 = LAC",color:T.red},
  {id:"s3",label:"Step 3",sub:"산출량별 최적 시설규모",color:T.purple},
  {id:"s4",label:"Step 4",sub:"LAC = LMC = SAC = SMC",color:T.teal},
];
const SUB_DESC={
  s1:"K 증가 시 FC↑·VC↓ 두 효과가 TC와 ATC 곡선에 어떻게 반영되는지 확인합니다.",
  s2:"모든 SAC의 하방경계(포락선) = 진짜 LAC. 규모수익체증 구간(왼쪽)을 중심으로 확인합니다.",
  s3:"각 생산량 Q에서 최적 시설규모 K가 다릅니다. C점에서만 SAC 최솟점 = LAC 최솟점이 일치합니다.",
  s4:"장기균형에서 LAC = LMC = SAC = SMC. 4가지 비용이 만나는 C점이 장기완전경쟁균형입니다.",
};

export default function App(){
  const [tab,setTab]=useState("s1");
  const cur=TABS.find(t=>t.id===tab);
  return (
    <div className="lac-app" style={{fontFamily:"system-ui,-apple-system,'Segoe UI',sans-serif",background:T.bg,minHeight:"100vh",color:T.text,padding:"1.6rem",boxSizing:"border-box"}}>
      <style>{`
        /* ── 태블릿: 600~899px ── */
        @container (max-width:899px){
          .lac-app{padding:1.1rem !important}
        }
        /* ── 모바일 세로: ≤599px ── */
        @container (max-width:599px){
          .lac-app{padding:0.65rem !important}
          .lac-banner{font-size:13px !important;padding:8px 12px !important;line-height:1.6 !important;text-align:left !important}
          .lac-h1{font-size:19px !important}
          .lac-question{font-size:13px !important;padding:9px 14px !important;text-align:left !important}
          .lac-q-sub{display:block !important;font-size:13px !important;margin-top:4px !important}
          .lac-tabs{gap:5px !important;padding:6px !important}
          .lac-tab{padding:7px 4px !important}
          .lac-tab-label{font-size:13px !important}
          .lac-tab-sub{font-size:13px !important;margin-top:1px !important}
          .lac-curhdr{margin-bottom:0.7rem !important}
          .lac-cur-label{font-size:14px !important}
          .lac-cur-sub{font-size:13px !important}
          .lac-cards{grid-template-columns:1fr !important}
          .lac-chartrow{gap:10px !important}
          .lac-chartpanel{flex:1 1 100% !important;padding:12px !important}
          .lac-qrow{gap:8px !important}
          .lac-qrange{flex:1 1 100% !important;order:3;min-width:0 !important}
        }
        /* ── 모바일 가로: 높이 ≤499px ── */
        @media (max-height:499px) and (orientation:landscape){
          .lac-app{padding:0.5rem !important}
          .lac-banner{display:none !important}
          .lac-h1{font-size:16px !important}
          .lac-question{padding:7px 12px !important;font-size:13px !important}
          .lac-q-sub{font-size:13px !important}
        }
      `}</style>
      {/* 현실 사례 배너 */}
      <div className="lac-banner" style={{maxWidth:"1280px",margin:"0 auto 0.9rem",background:"rgba(251,191,36,0.06)",border:"1px solid rgba(251,191,36,0.22)",borderRadius:"10px",padding:"10px 22px",fontSize:"13px",color:"#fde68a",lineHeight:"1.8",textAlign:"center"}}>
        🏭 <strong>현실 배경:</strong> 공장 규모(K)를 한번 결정하면 단기에는 바꿀 수 없습니다.
        기업은 <em>어떤 규모의 공장</em>을 짓는 것이 장기적으로 비용을 최소화할 수 있을까요?
        → 그 답이 <strong style={{color:"#fbbf24"}}>장기평균비용(LAC)</strong>입니다.
      </div>

      <div style={{textAlign:"center",marginBottom:"0.8rem"}}>
        <div style={{display:"inline-block",background:"rgba(167,139,250,0.1)",border:"1px solid rgba(167,139,250,0.3)",borderRadius:"8px",padding:"4px 16px",fontSize:"13px",letterSpacing:"0.12em",color:T.purple,fontFamily:"monospace",marginBottom:"10px"}}>
          미시경제학 · 단기비용 → 장기비용
        </div>
        <h1 className="lac-h1" style={{fontSize:"clamp(22px,2.8vw,30px)",fontWeight:700,margin:"0",background:"linear-gradient(90deg,#e2e8f0,#a78bfa)",WebkitBackgroundClip:"text",WebkitTextFillColor:"transparent"}}>
          단기비용 → 장기평균비용(LAC) 형성 과정
        </h1>
      </div>

      {/* 핵심 질문 박스 */}
      <div className="lac-question" style={{maxWidth:"1280px",margin:"0 auto 1.1rem",background:"rgba(52,211,153,0.08)",border:"1px solid rgba(52,211,153,0.3)",borderRadius:"10px",padding:"11px 22px",fontSize:"15px",color:T.green,textAlign:"center"}}>
        💡 <strong>오늘의 핵심 질문</strong>{"  "}
        <span className="lac-q-sub" style={{color:T.text,fontSize:"14px"}}>수없이 많은 단기비용곡선(SAC)들의 <em>하방 경계</em>는 왜 매끈한 U자 장기비용(LAC)이 될까?</span>
      </div>
      <div className="lac-tabs" style={{maxWidth:"1280px",margin:"0 auto 1.2rem",display:"flex",gap:"8px",background:T.surface,border:`1px solid ${T.border}`,borderRadius:"14px",padding:"8px"}}>
        {TABS.map(t=>(
          <button key={t.id} className="lac-tab" onClick={()=>setTab(t.id)} style={{
            flex:1,background:tab===t.id?`${t.color}18`:"transparent",
            border:`1.5px solid ${tab===t.id?t.color:T.border}`,
            borderRadius:"10px",padding:"10px 8px",cursor:"pointer",
            color:tab===t.id?t.color:T.muted,transition:"all 0.2s",textAlign:"center"
          }}>
            <div className="lac-tab-label" style={{fontSize:"14px",fontWeight:700,marginBottom:"2px"}}>{t.label}</div>
            <div className="lac-tab-sub" style={{fontSize:"13px",opacity:0.8,marginTop:"2px"}}>{t.sub}</div>
          </button>
        ))}
      </div>
      <div className="lac-content" style={{maxWidth:"1280px",margin:"0 auto"}}>
        <div className="lac-curhdr" style={{display:"flex",alignItems:"center",gap:"12px",marginBottom:"1rem"}}>
          <div style={{width:"4px",height:"28px",background:cur.color,borderRadius:"2px",flexShrink:0}}/>
          <div style={{minWidth:0}}>
            <div className="lac-cur-label" style={{fontSize:"16px",fontWeight:700,color:cur.color}}>{cur.label} — {cur.sub}</div>
            <div className="lac-cur-sub" style={{fontSize:"13px",color:T.faint,marginTop:"3px"}}>{SUB_DESC[tab]}</div>
          </div>
        </div>
        {tab==="s1" && <Step1/>}
        {tab==="s2" && <Step2/>}
        {tab==="s3" && <Step3/>}
        {tab==="s4" && <Step4/>}
      </div>
      <div style={{textAlign:"center",marginTop:"1.6rem",fontSize:"12px",color:T.faint}}>
        단기비용 · SAC 포락선 · 최적 시설규모 · LAC=LMC=SAC=SMC · 규모의 경제 v7
      </div>
    </div>
  );
}
