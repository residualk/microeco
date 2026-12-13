import { useState, useMemo, useEffect, useRef, useCallback } from "react";

const T = {
  bg:"#0a0f14", surface:"#111820", border:"#1e2d3d",
  text:"#e8eef4", muted:"#6a8299", faint:"#3a5068",
  green:"#34d399", blue:"#60a5fa", purple:"#a78bfa",
  orange:"#fb923c", pink:"#f472b6", yellow:"#fbbf24",
  teal:"#2dd4bf", red:"#f87171", axis:"#2a3f52",
  grid:"rgba(42,63,82,0.4)",
};

// ── 비용 함수 VC = A·Q³ − B·Q² + C·Q ────────────────────────────────────────
const QMAX = 11;
function vc(Q,A,B,C){ return A*Q*Q*Q - B*Q*Q + C*Q; }
function mc(Q,A,B,C){ return 3*A*Q*Q - 2*B*Q + C; }
function tc(Q,FC,A,B,C){ return FC + Math.max(0, vc(Q,A,B,C)); }
function avg(Q,FC,A,B,C){
  if(Q<=0) return null;
  const VC=Math.max(0,vc(Q,A,B,C)), TC=FC+VC;
  return { Q, AFC:FC/Q, AVC:VC/Q, ATC:TC/Q, MC:Math.max(0,mc(Q,A,B,C)) };
}

// ── SVG 레이아웃 ──────────────────────────────────────────────────────────────
const SW=500, SH=290, MG={top:16,right:28,bottom:44,left:54};
const GW=SW-MG.left-MG.right, GH=SH-MG.top-MG.bottom;
const toX=q=>(q/QMAX)*GW;

function mkPath(pts, getter, toY, yMax){
  let d="", on=false;
  pts.forEach(p=>{
    const y=getter(p);
    if(!isFinite(y)||y<-5||y>yMax*1.4){on=false;return;}
    d+=on?`L${toX(p.Q).toFixed(1)},${toY(y).toFixed(1)}`:`M${toX(p.Q).toFixed(1)},${toY(y).toFixed(1)}`;
    on=true;
  });
  return d;
}

function Grid({toY,ticksY}){
  return(
    <g>
      {[1,2,3,4,5,6,7,8,9,10,11].map(v=>(
        <line key={v} x1={toX(v)} y1={0} x2={toX(v)} y2={GH} stroke={T.grid}/>
      ))}
      {ticksY.map(v=>(
        <line key={v} x1={0} y1={toY(v)} x2={GW} y2={toY(v)} stroke={T.grid}/>
      ))}
      <line x1={0} y1={GH} x2={GW+8} y2={GH} stroke={T.axis} strokeWidth="1.5"/>
      <line x1={0} y1={GH} x2={0}    y2={-6}  stroke={T.axis} strokeWidth="1.5"/>
      {[2,4,6,8,10].map(v=>(
        <g key={v}>
          <line x1={toX(v)} y1={GH} x2={toX(v)} y2={GH+4} stroke={T.axis}/>
          <text x={toX(v)} y={GH+16} textAnchor="middle" fill={T.muted} fontSize="13" fontFamily="monospace">{v}</text>
        </g>
      ))}
      {ticksY.filter(v=>v>0).map(v=>(
        <g key={v}>
          <line x1={0} y1={toY(v)} x2={-4} y2={toY(v)} stroke={T.axis}/>
          <text x={-7} y={toY(v)+4} textAnchor="end" fill={T.muted} fontSize="13" fontFamily="monospace">{v}</text>
        </g>
      ))}
      <text x={GW/2} y={GH+36} textAnchor="middle" fill={T.muted} fontSize="13">생산량 (Q)</text>
    </g>
  );
}

function Leg({color,label,dash,thick}){
  return(
    <div style={{display:"flex",alignItems:"center",gap:"6px"}}>
      <svg width="26" height="10">
        <line x1="0" y1="5" x2="26" y2="5" stroke={color}
          strokeWidth={thick?3:2} strokeDasharray={dash?"6,3":"none"}/>
      </svg>
      <span style={{fontSize:"13px",color:T.muted}}>{label}</span>
    </div>
  );
}

function IBox({color,title,body}){
  return(
    <div style={{background:`${color}08`,border:`1px solid ${color}22`,
      borderLeft:`3px solid ${color}`,borderRadius:"0 8px 8px 0",padding:"9px 12px"}}>
      <div style={{fontSize:"13px",fontWeight:700,color,marginBottom:"3px"}}>{title}</div>
      <div style={{fontSize:"13px",color:T.muted,lineHeight:"1.6"}}>{body}</div>
    </div>
  );
}

function Slider({label,sym,value,min,max,step,onChange,color}){
  return(
    <div style={{marginBottom:"12px"}}>
      <div style={{display:"flex",justifyContent:"space-between",marginBottom:"3px"}}>
        <span style={{fontSize:"14px",color:T.muted,fontFamily:"monospace"}}>{sym} — {label}</span>
        <span style={{fontSize:"15px",color,fontWeight:700,fontFamily:"monospace"}}>{value}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value}
        onChange={e=>onChange(parseFloat(e.target.value))}
        style={{width:"100%",accentColor:color,cursor:"pointer"}}/>
    </div>
  );
}

// 두 SVG 사이 가로 정보 바 — 핵심 수치를 한 줄로 표시
function InfoBar({q, FC, pA, pB, pC, mode, color}){
  if(!q||q<0.3) return (
    <div style={{height:"36px",display:"flex",alignItems:"center",justifyContent:"center",
      fontSize:"13px",color:"#3a5068",fontFamily:"monospace",
      borderTop:`1px solid #1e2d3d`,borderBottom:`1px solid #1e2d3d`,
      margin:"0",padding:"0 16px"}}>
      ▶ 재생하거나 마우스를 그래프 위에 올리세요
    </div>
  );
  const m = avg(q, FC, pA, pB, pC);
  if(!m) return null;
  const TC_ = tc(q, FC, pA, pB, pC);
  const MC_ = Math.max(0, mc(q, pA, pB, pC));
  const rel = MC_<m.ATC-0.5?"MC < ATC → ATC 하락 중"
            : MC_>m.ATC+0.5?"MC > ATC → ATC 상승 중"
            : "MC ≈ ATC  (최저점 근방)";
  const items = mode==="avg"
    ? [
        {label:"Q",          val:q.toFixed(1),       color:"#e8eef4"},
        {label:"TC",         val:TC_.toFixed(1),     color:"#60a5fa"},
        {label:"기울기=TC/Q", val:m.ATC.toFixed(2),  color:"#fbbf24"},
        {label:"ATC",        val:m.ATC.toFixed(2),   color:"#34d399"},
        {label:"AVC",        val:m.AVC.toFixed(2),   color:"#2dd4bf"},
        {label:"AFC",        val:m.AFC.toFixed(2),   color:"#fb923c"},
      ]
    : [
        {label:"Q",   val:q.toFixed(1),    color:"#e8eef4"},
        {label:"TC",  val:TC_.toFixed(1),  color:"#60a5fa"},
        {label:"MC",  val:MC_.toFixed(2),  color:"#f87171"},
        {label:"ATC", val:m.ATC.toFixed(2),color:"#34d399"},
        {label:"AVC", val:m.AVC.toFixed(2),color:"#2dd4bf"},
        {label:rel,   val:"",              color:"#fbbf24"},
      ];
  return(
    <div style={{
      display:"flex", alignItems:"center", gap:"0",
      borderTop:`1px solid ${color}30`, borderBottom:`1px solid ${color}30`,
      background:`${color}06`, margin:"6px 0", padding:"7px 0",
      overflowX:"auto", flexWrap:"nowrap",
    }}>
      {items.map((item,i)=>(
        <div key={i} style={{
          display:"flex", flexDirection:"column", alignItems:"center",
          padding:"0 14px",
          borderRight: i<items.length-1 ? `1px solid #1e2d3d` : "none",
          flexShrink:0,
        }}>
          <span style={{fontSize:"13px",color:"#6a8299",fontFamily:"monospace",
            marginBottom:"2px",whiteSpace:"nowrap"}}>{item.label}</span>
          {item.val
            ? <span style={{fontSize:"15px",color:item.color,fontWeight:700,
                fontFamily:"monospace"}}>{item.val}</span>
            : <span style={{fontSize:"13px",color:item.color,fontFamily:"monospace",
                whiteSpace:"nowrap"}}>{item.label}</span>
          }
        </div>
      ))}
    </div>
  );
}

function PlayBar({q,playing,color,onPlay,onStop,onReset,onStep}){
  const pct=Math.round((q/QMAX)*100);
  return(
    <div style={{display:"flex",alignItems:"center",gap:"8px",
      background:`${color}08`,border:`1px solid ${color}25`,
      borderRadius:"10px",padding:"10px 14px",marginBottom:"12px",flexWrap:"wrap"}}>
      {/* 재생/일시정지 */}
      <button onClick={playing?onStop:onPlay} style={{
        background:playing?"rgba(248,113,113,0.15)":`${color}18`,
        border:`1.5px solid ${playing?"#f87171":color}`,
        borderRadius:"8px",padding:"7px 16px",cursor:"pointer",
        color:playing?"#f87171":color,fontSize:"14px",fontWeight:700,minWidth:"96px"}}>
        {playing?"⏸ 일시정지": q>=QMAX?"▶ 재생":"▶ 계속"}
      </button>
      {/* +1 단위 버튼 */}
      <button onClick={onStep} disabled={playing||q>=QMAX} style={{
        background:playing||q>=QMAX?"rgba(255,255,255,0.03)":`${color}18`,
        border:`1.5px solid ${playing||q>=QMAX?color+"30":color}`,
        borderRadius:"8px",padding:"7px 14px",cursor:playing||q>=QMAX?"not-allowed":"pointer",
        color:playing||q>=QMAX?color+"40":color,
        fontSize:"14px",fontWeight:700,whiteSpace:"nowrap",
        transition:"all 0.15s"}}>
        +1 단위
      </button>
      {/* 처음부터 */}
      <button onClick={onReset} style={{
        background:"rgba(255,255,255,0.03)",border:`1px solid ${color}35`,
        borderRadius:"8px",padding:"7px 11px",cursor:"pointer",
        color:T.muted,fontSize:"13px"}}>↺</button>
      {/* 진행바 */}
      <div style={{flex:1,minWidth:"90px"}}>
        <div style={{height:"5px",background:"rgba(255,255,255,0.06)",borderRadius:"3px",overflow:"hidden"}}>
          <div style={{height:"100%",width:`${pct}%`,background:color,
            borderRadius:"3px",transition:"width 0.04s linear"}}/>
        </div>
        <div style={{display:"flex",justifyContent:"space-between",marginTop:"3px"}}>
          <span style={{fontSize:"13px",color:T.muted,fontFamily:"monospace"}}>Q=0</span>
          <span style={{fontSize:"13px",color,fontFamily:"monospace",fontWeight:700}}>
            Q = {q>=QMAX?QMAX:q.toFixed(1)}
          </span>
          <span style={{fontSize:"13px",color:T.muted,fontFamily:"monospace"}}>Q={QMAX}</span>
        </div>
      </div>
    </div>
  );
}

// ── 메인 ─────────────────────────────────────────────────────────────────────
export default function ShortRunCostV3(){
  const [FC,setFC]=useState(100);
  const [pA,setpA]=useState(1);
  const [pB,setpB]=useState(9);
  const [pC,setpC]=useState(30);
  const [tab,setTab]=useState(0);
  const [hoverQ,setHoverQ]=useState(null);

  // 애니메이션
  const [animQ,setAnimQ]=useState(QMAX);
  const [playing,setPlaying]=useState(false);
  const animRef=useRef(null);
  const aqRef=useRef(QMAX);

  const stopAnim=useCallback(()=>{
    setPlaying(false);
    if(animRef.current){clearInterval(animRef.current);animRef.current=null;}
  },[]);

  const startAnim=useCallback(()=>{
    aqRef.current=0.1; setAnimQ(0.1); setPlaying(true);
  },[]);

  const resetAnim=useCallback(()=>{
    stopAnim(); aqRef.current=QMAX; setAnimQ(QMAX);
  },[stopAnim]);

  // +1 단위씩 증가 (재생 중 아닐 때만)
  const stepAnim=useCallback(()=>{
    if(playing) return;
    const cur = aqRef.current >= QMAX ? 0.1 : aqRef.current;
    const next = Math.min(QMAX, parseFloat((cur + 1).toFixed(1)));
    aqRef.current = next;
    setAnimQ(next);
    setHoverQ(next);   // InfoPanel 표시를 위해 hoverQ도 동기화
  },[playing]);

  useEffect(()=>{
    if(playing){
      animRef.current=setInterval(()=>{
        const nxt=aqRef.current+0.12;
        if(nxt>=QMAX){
          aqRef.current=QMAX; setAnimQ(QMAX); setPlaying(false);
          clearInterval(animRef.current); animRef.current=null;
        } else {
          aqRef.current=parseFloat(nxt.toFixed(2));
          setAnimQ(parseFloat(nxt.toFixed(2)));
        }
      },30);
    }
    return ()=>{if(animRef.current){clearInterval(animRef.current);animRef.current=null;}};
  },[playing]);

  useEffect(()=>{resetAnim();},[tab]);

  // 전체/애니 포인트
  const pts=useMemo(()=>{
    const arr=[];
    for(let q=0.1;q<=QMAX;q=parseFloat((q+0.1).toFixed(1))){
      const a=avg(q,FC,pA,pB,pC);
      if(a) arr.push({...a, TC:tc(q,FC,pA,pB,pC), VC:Math.max(0,vc(q,pA,pB,pC)), FC});
    }
    return arr;
  },[FC,pA,pB,pC]);

  const ptA=useMemo(()=>pts.filter(p=>p.Q<=animQ+0.05),[pts,animQ]);

  // Y축 범위
  const tcMax=tc(QMAX,FC,pA,pB,pC);
  const Yt=Math.ceil(Math.max(400,tcMax*1.1)/100)*100;
  const minATC=useMemo(()=>{
    let b=pts[0];
    pts.forEach(p=>{if(p.Q>0.5&&p.ATC<b.ATC)b=p;});
    return b;
  },[pts]);
  const Ya=Math.ceil(Math.max(80,minATC.ATC*3)/20)*20;

  const toYt=y=>GH-Math.min(1.05,Math.max(0,y/Yt))*GH;
  const toYa=y=>GH-Math.min(1.05,Math.max(0,y/Ya))*GH;
  const ticksT=[100,200,300,400].filter(v=>v<=Yt);
  const ticksA=[25,50,75,100].filter(v=>v<=Ya);

  const QI=pB/(3*pA), QC=pB/(2*pA);

  const onMov=(e,minQ=0.2)=>{
    if(playing) return;
    const r=e.currentTarget.getBoundingClientRect();
    const q=Math.max(minQ,Math.min(QMAX-0.1,(e.clientX-r.left)/r.width*SW-MG.left)/GW*QMAX);
    setHoverQ(parseFloat(q.toFixed(1)));
  };

  const TABS=[
    {label:"① 총비용",    sub:"TC · VC · FC",     color:T.blue},
    {label:"② 평균비용",  sub:"ATC · AVC · AFC",  color:T.green},
    {label:"③ 한계비용",  sub:"MC + 접선 애니",    color:T.red},
  ];

  // ── 공통 접선 렌더러 ─────────────────────────────────────────────────────────
  const TangentLayer=({q,toY,yMax})=>{
    if(!q||q<0.3) return null;
    const TC_=tc(q,FC,pA,pB,pC);
    const MC_=mc(q,pA,pB,pC);
    if(!isFinite(MC_)||MC_<=0) return null;
    const x1=Math.max(0.05, q - TC_/MC_);
    const x2=Math.min(QMAX, q + (yMax-TC_)/Math.max(0.1,MC_));
    const tip=toX(q)>GW*0.55;
    return(
      <g>
        <line x1={toX(x1)} y1={toY(MC_*(x1-q)+TC_)}
              x2={toX(x2)} y2={toY(MC_*(x2-q)+TC_)}
          stroke={T.pink} strokeWidth="2.5" strokeDasharray="8,4"/>
        <circle cx={toX(q)} cy={toY(TC_)} r={8} fill={T.pink} opacity={0.2}/>
        <circle cx={toX(q)} cy={toY(TC_)} r={5} fill={T.pink}/>
        <line x1={toX(q)} y1={toY(TC_)} x2={toX(q)} y2={GH}
          stroke={T.pink} strokeWidth="1" strokeDasharray="4,3" opacity="0.5"/>
        {/* 툴팁 → 고정 InfoPanel로 이동 */}
      </g>
    );
  };

  return(
    <div className="rtw-root" style={{fontFamily:"Georgia,serif",background:T.bg,minHeight:"100vh",
      color:T.text,padding:"2rem",boxSizing:"border-box"}}>
      <style>{`
        .rtw-tabs { display:flex; gap:8px; max-width:1280px; margin:0 auto 1.2rem; flex-wrap:wrap; }
        .rtw-main-grid { display:grid; grid-template-columns:1fr 330px; gap:1.2rem; max-width:1280px; margin:0 auto; }
        .rtw-info2 { display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-top:10px; }
        .rtw-bottom3 { display:grid; grid-template-columns:repeat(3,1fr); gap:1.1rem; max-width:1280px; margin:1.6rem auto 0; }
        .rtw-playbar { flex-wrap:wrap; }

        @container (max-width:900px){
          .rtw-main-grid { grid-template-columns:1fr; gap:1.2rem; }
          .rtw-bottom3 { grid-template-columns:1fr; gap:1rem; }
          .rtw-root { padding:1.2rem !important; }
        }
        @container (max-width:600px){
          .rtw-root { padding:0.8rem !important; }
          .rtw-tabs { flex-direction:column; }
          .rtw-tabs > button { min-width:0 !important; }
          .rtw-info2 { grid-template-columns:1fr; }
        }
      `}</style>

      {/* 헤더 */}
      <div style={{textAlign:"center",marginBottom:"1.6rem"}}>
        <div style={{display:"inline-block",background:"rgba(96,165,250,0.1)",
          border:"1px solid rgba(96,165,250,0.3)",borderRadius:"8px",
          padding:"4px 16px",fontSize:"13px",letterSpacing:"0.14em",
          color:T.blue,fontFamily:"monospace",marginBottom:"10px"}}>
          미시경제학 · 단기비용이론
        </div>
        <h1 style={{fontSize:"clamp(22px,2.8vw,30px)",fontWeight:700,margin:"0 0 8px",
          background:"linear-gradient(90deg,#e2e8f0,#94a3b8)",
          WebkitBackgroundClip:"text",WebkitTextFillColor:"transparent"}}>
          단기 생산비용 곡선
        </h1>
        <p style={{color:T.muted,fontSize:"14px",margin:"0 0 10px"}}>
          VC = AQ³ − BQ² + CQ (역-S자형) · 평균비용 · 한계비용 · 접선 애니메이션
        </p>
        <div style={{display:"inline-block",background:"rgba(52,211,153,0.08)",
          border:"1px solid rgba(52,211,153,0.3)",borderRadius:"10px",
          padding:"9px 20px",fontSize:"15px",color:T.green,lineHeight:"1.7"}}>
          💡 <strong>탭 ②③</strong>의 <strong>▶ 재생</strong> 버튼을 누르면
          <span style={{color:T.text}}> 곡선이 완성되는 과정을 볼 수 있습니다</span>
        </div>
      </div>

      {/* 탭 */}
      <div className="rtw-tabs">
        {TABS.map((t,i)=>(
          <button key={i} onClick={()=>setTab(i)} style={{
            background:tab===i?`${t.color}15`:"rgba(255,255,255,0.02)",
            border:`2px solid ${tab===i?t.color:T.border}`,
            borderRadius:"10px",padding:"9px 16px",cursor:"pointer",
            color:tab===i?t.color:T.muted,fontSize:"14px",
            fontWeight:tab===i?700:400,transition:"all 0.2s",flex:"1",minWidth:"130px"}}>
            <div style={{fontWeight:700,marginBottom:"2px"}}>{t.label}</div>
            <div style={{fontSize:"13px",opacity:0.8}}>{t.sub}</div>
          </button>
        ))}
      </div>

      {/* 메인 그리드 */}
      <div className="rtw-main-grid">

        {/* ── 좌: 그래프 ── */}
        <div>

          {/* 탭0: 총비용 */}
          {tab===0&&(
            <div style={{background:T.surface,border:`1px solid ${T.border}`,
              borderTop:`3px solid ${T.blue}`,borderRadius:"14px",padding:"1.3rem"}}>
              <div style={{fontSize:"16px",fontWeight:700,color:T.blue,marginBottom:"6px"}}>
                총비용곡선 (Total Cost Curves)
              </div>
              <div style={{fontSize:"13px",color:T.muted,marginBottom:"10px",lineHeight:"1.7"}}>
                TC = FC + VC — 역-S자형 VC에서 <strong style={{color:T.purple}}>변곡점(Q={QI.toFixed(1)})</strong>을
                기준으로 기울기가 감소→증가합니다.
              </div>
              <div style={{display:"flex",gap:"12px",marginBottom:"10px",flexWrap:"wrap"}}>
                <Leg color={T.blue}   label="TC" thick/>
                <Leg color={T.teal}   label="VC" thick/>
                <Leg color={T.orange} label="FC" dash/>
              </div>
              <svg width="100%" viewBox={`0 0 ${SW} ${SH}`}
                onMouseMove={e=>onMov(e,0.3)} onMouseLeave={()=>setHoverQ(null)}>
                <g transform={`translate(${MG.left},${MG.top})`}>
                  <Grid toY={toYt} ticksY={ticksT}/>
                  <line x1={toX(0)} y1={toYt(FC)} x2={toX(QMAX)} y2={toYt(FC)}
                    stroke={T.orange} strokeWidth="2" strokeDasharray="8,4"/>
                  <text x={GW+4} y={toYt(FC)+5} fill={T.orange} fontSize="13" fontFamily="monospace">FC</text>
                  <path d={mkPath(pts,p=>p.VC,toYt,Yt)} stroke={T.teal} strokeWidth="2.5" fill="none"/>
                  <path d={mkPath(pts,p=>p.TC,toYt,Yt)} stroke={T.blue} strokeWidth="3"   fill="none"/>
                  <text x={GW+4} y={toYt(tc(QMAX,FC,pA,pB,pC))+5} fill={T.blue} fontSize="13" fontFamily="monospace">TC</text>
                  <text x={GW+4} y={toYt(Math.max(0,vc(QMAX,pA,pB,pC)))+5} fill={T.teal} fontSize="13" fontFamily="monospace">VC</text>
                  {/* 변곡점 I */}
                  {QI>0&&QI<QMAX&&(()=>{
                    const y=tc(QI,FC,pA,pB,pC), yv=Math.max(0,vc(QI,pA,pB,pC));
                    return(
                      <g>
                        <line x1={toX(QI)} y1={0} x2={toX(QI)} y2={GH}
                          stroke={T.purple} strokeWidth="1" strokeDasharray="5,4" opacity="0.55"/>
                        <circle cx={toX(QI)} cy={toYt(y)}  r={5} fill={T.purple}/>
                        <circle cx={toX(QI)} cy={toYt(yv)} r={5} fill={T.purple}/>
                        <text x={toX(QI)+5} y={toYt(y)-8} fill={T.purple} fontSize="13" fontFamily="monospace">I</text>
                      </g>
                    );
                  })()}
                  {/* 호버 */}
                  {hoverQ&&(()=>{
                    const TC_=tc(hoverQ,FC,pA,pB,pC), VC_=Math.max(0,vc(hoverQ,pA,pB,pC));
                    const x=toX(hoverQ), tip=x>GW*0.55;
                    return(
                      <g>
                        <circle cx={x} cy={toYt(TC_)} r={5} fill={T.blue}/>
                        <circle cx={x} cy={toYt(VC_)} r={5} fill={T.teal}/>
                        <line x1={x} y1={toYt(TC_)} x2={x} y2={toYt(VC_)}
                          stroke={T.orange} strokeWidth="1.5" strokeDasharray="4,3"/>
                        <rect x={tip?x-148:x+8} y={toYt(TC_)-6} width={140} height={68} rx="6"
                          fill={T.bg} stroke={T.blue} strokeWidth="1" opacity="0.97"/>
                        <text x={(tip?x-148:x+8)+9} y={toYt(TC_)+10}  fill={T.blue}   fontSize="13" fontFamily="monospace">TC={TC_.toFixed(1)}</text>
                        <text x={(tip?x-148:x+8)+9} y={toYt(TC_)+26}  fill={T.teal}   fontSize="13" fontFamily="monospace">VC={VC_.toFixed(1)}</text>
                        <text x={(tip?x-148:x+8)+9} y={toYt(TC_)+42}  fill={T.orange} fontSize="13" fontFamily="monospace">FC={FC}</text>
                        <text x={(tip?x-148:x+8)+9} y={toYt(TC_)+58}  fill={T.muted}  fontSize="13" fontFamily="monospace">Q={hoverQ}</text>
                      </g>
                    );
                  })()}
                </g>
              </svg>
              <div className="rtw-info2">
                <IBox color={T.orange} title="고정비용 (FC)" body={`항상 ${FC}. 생산량과 무관. 수평선.`}/>
                <IBox color={T.teal}   title="변동비용 (VC)" body="역-S자형. 변곡점 전 체감, 후 체증."/>
                <IBox color={T.blue}   title="총비용 (TC)"   body="TC = FC + VC. VC를 FC만큼 위로 이동."/>
                <IBox color={T.purple} title={`변곡점 I (Q=${QI.toFixed(1)})`} body="이 점에서 기울기(=MC)가 최솟값."/>
              </div>
            </div>
          )}

          {/* 탭1: 평균비용 */}
          {tab===1&&(
            <div style={{background:T.surface,border:`1px solid ${T.border}`,
              borderTop:`3px solid ${T.green}`,borderRadius:"14px",padding:"1.3rem"}}>
              <div style={{fontSize:"16px",fontWeight:700,color:T.green,marginBottom:"6px"}}>
                평균비용곡선 (Average Cost Curves)
              </div>
              <div style={{fontSize:"13px",color:T.muted,marginBottom:"10px",lineHeight:"1.7"}}>
                <strong style={{color:T.yellow}}>평균비용 = 원점→TC 직선의 기울기</strong>.
                ▶ 재생하면 직선 기울기 변화와 함께 ATC 곡선이 완성됩니다.
              </div>
              <PlayBar q={animQ} playing={playing} color={T.green}
                onPlay={startAnim} onStop={stopAnim} onReset={resetAnim} onStep={stepAnim}/>
              <div style={{display:"flex",gap:"12px",marginBottom:"8px",flexWrap:"wrap"}}>
                <Leg color={T.green}  label="ATC" thick/><Leg color={T.teal} label="AVC"/>
                <Leg color={T.orange} label="AFC" dash/><Leg color={T.yellow} label="원점→TC 직선" dash/>
              </div>
              {/* 위: TC + 원점 직선 */}
              <div style={{position:"relative"}}>
              <svg width="100%" viewBox={`0 0 ${SW} ${SH}`}
                onMouseMove={e=>onMov(e,0.5)} onMouseLeave={()=>setHoverQ(null)}>
                <g transform={`translate(${MG.left},${MG.top})`}>
                  <Grid toY={toYt} ticksY={ticksT}/>
                  {/* TC 전체 흐리게 */}
                  <path d={mkPath(pts,p=>p.TC,toYt,Yt)} stroke={T.blue} strokeWidth="2" fill="none" opacity="0.22"/>
                  {/* TC 진행분 */}
                  <path d={mkPath(ptA,p=>p.TC,toYt,Yt)} stroke={T.blue} strokeWidth="3" fill="none"/>
                  <text x={GW+4} y={toYt(tc(QMAX,FC,pA,pB,pC))+5} fill={T.blue} fontSize="13" fontFamily="monospace" opacity="0.35">TC</text>
                  {/* 원점 직선 */}
                  {(()=>{
                    const q=playing?animQ:(hoverQ||animQ);
                    if(q<0.3) return null;
                    const TC_=tc(q,FC,pA,pB,pC);
                    const slope=TC_/q;
                    const extQ=Math.min(QMAX,Yt/slope);
                    return(
                      <g>
                        <line x1={toX(0)} y1={toYt(0)} x2={toX(extQ)} y2={toYt(slope*extQ)}
                          stroke={T.yellow} strokeWidth="2" strokeDasharray="6,4" opacity="0.85"/>
                        <circle cx={toX(q)} cy={toYt(TC_)} r={7} fill={T.yellow} opacity={0.25}/>
                        <circle cx={toX(q)} cy={toYt(TC_)} r={4} fill={T.yellow}/>
                        {/* 툴팁 → 고정 InfoPanel로 이동 */}
                      </g>
                    );
                  })()}
                </g>
              </svg>
              </div>
              {/* 아래: ATC/AVC/AFC */}
              <InfoBar q={playing?animQ:hoverQ} FC={FC} pA={pA} pB={pB} pC={pC} mode="avg" color={T.green}/>
              <div style={{position:"relative"}}>
                <svg width="100%" viewBox={`0 0 ${SW} ${SH}`}
                  onMouseMove={e=>onMov(e,0.5)} onMouseLeave={()=>setHoverQ(null)}>
                  <g transform={`translate(${MG.left},${MG.top})`}>
                    <Grid toY={toYa} ticksY={ticksA}/>
                    {/* 흐린 전체 */}
                    <path d={mkPath(pts,p=>p.AFC,toYa,Ya)} stroke={T.orange} strokeWidth="1.5" strokeDasharray="6,3" fill="none" opacity="0.15"/>
                    <path d={mkPath(pts,p=>p.AVC,toYa,Ya)} stroke={T.teal}   strokeWidth="2"   fill="none" opacity="0.15"/>
                    <path d={mkPath(pts,p=>p.ATC,toYa,Ya)} stroke={T.green}  strokeWidth="2"   fill="none" opacity="0.15"/>
                    {/* 진행분 */}
                    <path d={mkPath(ptA,p=>p.AFC,toYa,Ya)} stroke={T.orange} strokeWidth="2" strokeDasharray="6,3" fill="none"/>
                    <path d={mkPath(ptA,p=>p.AVC,toYa,Ya)} stroke={T.teal}   strokeWidth="2.5" fill="none"/>
                    <path d={mkPath(ptA,p=>p.ATC,toYa,Ya)} stroke={T.green}  strokeWidth="3.5" fill="none"/>
                    {/* 진행 끝점 */}
                    {animQ<QMAX&&(()=>{
                      const m=avg(animQ,FC,pA,pB,pC);
                      if(!m||m.ATC>Ya) return null;
                      return(
                        <g>
                          <circle cx={toX(animQ)} cy={toYa(m.ATC)} r={6} fill={T.green} opacity={0.85}/>
                          <circle cx={toX(animQ)} cy={toYa(m.AVC)} r={5} fill={T.teal}  opacity={0.85}/>
                        </g>
                      );
                    })()}
                    {/* 라벨 */}
                    {(()=>{
                      const q=9, m=avg(q,FC,pA,pB,pC); if(!m) return null;
                      return(
                        <g>
                          <text x={toX(q)+4} y={toYa(m.AFC)+5}  fill={T.orange} fontSize="14" fontFamily="monospace">AFC</text>
                          <text x={toX(q)+4} y={toYa(m.AVC)-6}  fill={T.teal}   fontSize="14" fontFamily="monospace">AVC</text>
                          <text x={toX(q)+4} y={toYa(m.ATC)-6}  fill={T.green}  fontSize="14" fontFamily="monospace">ATC</text>
                        </g>
                      );
                    })()}
                    {/* C점 */}
                    {QC<=animQ&&QC<QMAX&&(()=>{
                      const m=avg(QC,FC,pA,pB,pC); if(!m||m.AVC>Ya) return null;
                      return(
                        <g>
                          <circle cx={toX(QC)} cy={toYa(m.AVC)} r={7} fill={T.teal} opacity={0.25}/>
                          <circle cx={toX(QC)} cy={toYa(m.AVC)} r={4} fill={T.teal}/>
                          <text x={toX(QC)} y={toYa(m.AVC)-12} textAnchor="middle"
                            fill={T.teal} fontSize="14" fontWeight="700" fontFamily="monospace">C</text>
                        </g>
                      );
                    })()}
                    {/* D점 */}
                    {minATC.Q<=animQ&&minATC.ATC<Ya&&(
                      <g>
                        <circle cx={toX(minATC.Q)} cy={toYa(minATC.ATC)} r={7} fill={T.green} opacity={0.25}/>
                        <circle cx={toX(minATC.Q)} cy={toYa(minATC.ATC)} r={4} fill={T.green}/>
                        <text x={toX(minATC.Q)} y={toYa(minATC.ATC)-12} textAnchor="middle"
                          fill={T.green} fontSize="14" fontWeight="700" fontFamily="monospace">D</text>
                      </g>
                    )}
                    {/* 호버 수직선만 (값은 고정패널로) */}
                    {!playing&&hoverQ&&(()=>{
                      const x=toX(hoverQ);
                      const m=avg(hoverQ,FC,pA,pB,pC); if(!m) return null;
                      return(
                        <g>
                          <line x1={x} y1={0} x2={x} y2={GH} stroke={T.muted} strokeWidth="1" strokeDasharray="4,3" opacity="0.4"/>
                          <circle cx={x} cy={toYa(m.ATC)} r={4} fill={T.green}/>
                          <circle cx={x} cy={toYa(m.AVC)} r={4} fill={T.teal}/>
                        </g>
                      );
                    })()}
                  </g>
                </svg>
              </div>
            </div>
          )}

          {/* 탭2: 한계비용 */}
          {tab===2&&(
            <div style={{background:T.surface,border:`1px solid ${T.border}`,
              borderTop:`3px solid ${T.red}`,borderRadius:"14px",padding:"1.3rem"}}>
              <div style={{fontSize:"16px",fontWeight:700,color:T.red,marginBottom:"6px"}}>
                한계비용곡선 (Marginal Cost Curve)
              </div>
              <div style={{fontSize:"13px",color:T.muted,marginBottom:"10px",lineHeight:"1.7"}}>
                <strong style={{color:T.red}}>MC = TC 접선의 기울기</strong>.
                ▶ 재생하면 접선이 이동하면서 MC 곡선이 완성됩니다.
              </div>
              <PlayBar q={animQ} playing={playing} color={T.red}
                onPlay={startAnim} onStop={stopAnim} onReset={resetAnim} onStep={stepAnim}/>
              <div style={{display:"flex",gap:"12px",marginBottom:"8px",flexWrap:"wrap"}}>
                <Leg color={T.blue}  label="TC" thick/><Leg color={T.pink} label="접선 (기울기=MC)" dash thick/>
                <Leg color={T.red}   label="MC" thick/><Leg color={T.green} label="ATC"/><Leg color={T.teal} label="AVC"/>
              </div>
              {/* 위: TC + 접선 */}
              <div style={{position:"relative"}}>
              <svg width="100%" viewBox={`0 0 ${SW} ${SH}`}
                onMouseMove={e=>onMov(e,0.3)} onMouseLeave={()=>setHoverQ(null)}>
                <g transform={`translate(${MG.left},${MG.top})`}>
                  <Grid toY={toYt} ticksY={ticksT}/>
                  {/* TC 흐린 전체 */}
                  <path d={mkPath(pts,p=>p.TC,toYt,Yt)} stroke={T.blue} strokeWidth="2" fill="none" opacity="0.22"/>
                  {/* TC 진행분 */}
                  <path d={mkPath(ptA,p=>p.TC,toYt,Yt)} stroke={T.blue} strokeWidth="3" fill="none"/>
                  <text x={GW+4} y={toYt(tc(QMAX,FC,pA,pB,pC))+5} fill={T.blue} fontSize="13" fontFamily="monospace" opacity="0.35">TC</text>
                  {/* 변곡점 I */}
                  {QI>0&&QI<QMAX&&QI<=animQ&&(()=>{
                    const y=tc(QI,FC,pA,pB,pC);
                    return(
                      <g>
                        <line x1={toX(QI)} y1={0} x2={toX(QI)} y2={GH}
                          stroke={T.purple} strokeWidth="1" strokeDasharray="5,4" opacity="0.5"/>
                        <circle cx={toX(QI)} cy={toYt(y)} r={5} fill={T.purple}/>
                        <text x={toX(QI)+5} y={toYt(y)-8} fill={T.purple} fontSize="13" fontFamily="monospace">I</text>
                      </g>
                    );
                  })()}
                  {/* 접선 */}
                  <TangentLayer q={playing?animQ:(hoverQ||animQ)} toY={toYt} yMax={Yt}/>
                </g>
              </svg>
              </div>
              {/* 아래: MC + AVC + ATC */}
              <InfoBar q={playing?animQ:hoverQ} FC={FC} pA={pA} pB={pB} pC={pC} mode="mc" color={T.red}/>
              <div style={{position:"relative"}}>
                <svg width="100%" viewBox={`0 0 ${SW} ${SH}`}
                  onMouseMove={e=>onMov(e,0.3)} onMouseLeave={()=>setHoverQ(null)}>
                  <g transform={`translate(${MG.left},${MG.top})`}>
                    <Grid toY={toYa} ticksY={ticksA}/>
                    {/* 흐린 전체 */}
                    <path d={mkPath(pts,p=>p.AVC,toYa,Ya)} stroke={T.teal}  strokeWidth="2" fill="none" opacity="0.15"/>
                    <path d={mkPath(pts,p=>p.ATC,toYa,Ya)} stroke={T.green} strokeWidth="2" fill="none" opacity="0.15"/>
                    <path d={mkPath(pts,p=>p.MC, toYa,Ya)} stroke={T.red}   strokeWidth="2" fill="none" opacity="0.15"/>
                    {/* 진행분 */}
                    <path d={mkPath(ptA,p=>p.AVC,toYa,Ya)} stroke={T.teal}  strokeWidth="2.5" fill="none" opacity="0.85"/>
                    <path d={mkPath(ptA,p=>p.ATC,toYa,Ya)} stroke={T.green} strokeWidth="2.5" fill="none" opacity="0.85"/>
                    <path d={mkPath(ptA,p=>p.MC, toYa,Ya)} stroke={T.red}   strokeWidth="3.5" fill="none"/>
                    {/* MC 끝점 */}
                    {animQ<QMAX&&(()=>{
                      const m=avg(animQ,FC,pA,pB,pC);
                      if(!m||m.MC>Ya) return null;
                      return <circle cx={toX(animQ)} cy={toYa(m.MC)} r={7} fill={T.pink} opacity={0.9}/>;
                    })()}
                    {/* 라벨 */}
                    {(()=>{
                      const q=9, m=avg(q,FC,pA,pB,pC); if(!m) return null;
                      return(
                        <g>
                          <text x={toX(q)+4} y={toYa(m.AVC)-6}  fill={T.teal}  fontSize="14" fontFamily="monospace">AVC</text>
                          <text x={toX(q)+4} y={toYa(m.ATC)-6}  fill={T.green} fontSize="14" fontFamily="monospace">ATC</text>
                          <text x={toX(q)+4} y={toYa(m.MC)-6}   fill={T.red}   fontSize="14" fontFamily="monospace">MC</text>
                        </g>
                      );
                    })()}
                    {/* C점 */}
                    {QC<=animQ&&(()=>{
                      const m=avg(QC,FC,pA,pB,pC); if(!m||m.AVC>Ya) return null;
                      return(
                        <g>
                          <line x1={toX(QC)} y1={0} x2={toX(QC)} y2={GH} stroke={T.teal} strokeWidth="1" strokeDasharray="5,4" opacity="0.45"/>
                          <circle cx={toX(QC)} cy={toYa(m.AVC)} r={7} fill={T.teal} opacity={0.25}/>
                          <circle cx={toX(QC)} cy={toYa(m.AVC)} r={4} fill={T.teal}/>
                          <text x={toX(QC)} y={toYa(m.AVC)-12} textAnchor="middle"
                            fill={T.teal} fontSize="14" fontWeight="700" fontFamily="monospace">C</text>
                        </g>
                      );
                    })()}
                    {/* D점 */}
                    {minATC.Q<=animQ&&minATC.ATC<Ya&&(
                      <g>
                        <line x1={toX(minATC.Q)} y1={0} x2={toX(minATC.Q)} y2={GH} stroke={T.green} strokeWidth="1" strokeDasharray="5,4" opacity="0.45"/>
                        <circle cx={toX(minATC.Q)} cy={toYa(minATC.ATC)} r={7} fill={T.green} opacity={0.25}/>
                        <circle cx={toX(minATC.Q)} cy={toYa(minATC.ATC)} r={4} fill={T.green}/>
                        <text x={toX(minATC.Q)} y={toYa(minATC.ATC)-12} textAnchor="middle"
                          fill={T.green} fontSize="14" fontWeight="700" fontFamily="monospace">D</text>
                      </g>
                    )}
                    {/* 현재 Q 수직선 */}
                    {(()=>{
                      const q=playing?animQ:(hoverQ||null);
                      if(!q) return null;
                      const m=avg(q,FC,pA,pB,pC);
                      if(!m||m.MC>Ya*1.1) return null;
                      const x=toX(q), tip=x>GW*0.6;
                      return(
                        <g>
                          <line x1={x} y1={0} x2={x} y2={GH} stroke={T.pink} strokeWidth="1.5" strokeDasharray="4,3" opacity="0.6"/>
                          <circle cx={x} cy={toYa(m.MC)}  r={7} fill={T.pink}  opacity={0.2}/>
                          <circle cx={x} cy={toYa(m.MC)}  r={4} fill={T.pink}/>
                          <circle cx={x} cy={toYa(m.ATC)} r={4} fill={T.green}/>
                          <circle cx={x} cy={toYa(m.AVC)} r={4} fill={T.teal}/>
                          {/* 툴팁 → 고정 InfoPanel로 이동 */}
                        </g>
                      );
                    })()}
                  </g>
                </svg>
              </div>
              <div className="rtw-info2">
                <IBox color={T.pink}   title="접선 기울기 = MC" body="위 TC 그래프의 접선 기울기가 아래 MC 곡선 값과 같습니다."/>
                <IBox color={T.purple} title={`변곡점 I (Q=${QI.toFixed(1)})`} body="MC 최솟값. 이후 접선이 점점 가팔라집니다."/>
                <IBox color={T.teal}   title={`C점 — AVC 최저 (Q≈${QC.toFixed(1)})`} body="MC = AVC. 이전엔 MC<AVC이므로 AVC 하락."/>
                <IBox color={T.green}  title={`D점 — ATC 최저 (Q≈${minATC.Q.toFixed(1)})`} body="MC = ATC. ATC의 최저점. 항상 C보다 오른쪽."/>
              </div>
            </div>
          )}
        </div>

        {/* 우: 수식 + 슬라이더 */}
        <div style={{display:"flex",flexDirection:"column",gap:"1.1rem"}}>

          <div style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:"12px",padding:"1.3rem"}}>
            <div style={{fontSize:"15px",fontWeight:700,color:T.purple,marginBottom:"12px"}}>📐 핵심 수식</div>
            {[
              {l:"VC", c:T.teal,   e:`${pA}Q³ − ${pB}Q² + ${pC}Q`},
              {l:"TC", c:T.blue,   e:`${FC} + VC`},
              {l:"MC", c:T.red,    e:`${3*pA}Q² − ${2*pB}Q + ${pC}`},
              {l:"AVC",c:T.teal,   e:`${pA}Q² − ${pB}Q + ${pC}`},
              {l:"ATC",c:T.green,  e:`${FC}/Q + AVC`},
              {l:"AFC",c:T.orange, e:`${FC}/Q`},
            ].map(r=>(
              <div key={r.l} style={{display:"flex",gap:"8px",alignItems:"baseline",
                marginBottom:"6px",fontFamily:"monospace",fontSize:"14px"}}>
                <span style={{color:r.c,fontWeight:700,minWidth:"38px"}}>{r.l}</span>
                <span style={{color:T.faint}}>=</span>
                <span style={{color:T.text}}>{r.e}</span>
              </div>
            ))}
            <div style={{height:"1px",background:T.border,margin:"10px 0"}}/>
            {[
              {l:"변곡점 Q_I", c:T.purple, v:`B/3A = ${QI.toFixed(2)}`},
              {l:"AVC최저 Q_C",c:T.teal,   v:`B/2A = ${QC.toFixed(2)}`},
              {l:"ATC최저 Q_D",c:T.green,  v:`≈ ${minATC.Q.toFixed(2)}`},
            ].map(r=>(
              <div key={r.l} style={{display:"flex",justifyContent:"space-between",
                padding:"5px 9px",marginBottom:"4px",
                background:`${r.c}08`,border:`1px solid ${r.c}20`,borderRadius:"7px"}}>
                <span style={{fontSize:"13px",color:r.c,fontWeight:600}}>{r.l}</span>
                <span style={{fontSize:"13px",color:T.text,fontFamily:"monospace"}}>{r.v}</span>
              </div>
            ))}
          </div>

          <div style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:"12px",padding:"1.3rem"}}>
            <div style={{fontSize:"15px",fontWeight:700,color:T.blue,marginBottom:"6px"}}>⚙️ 파라미터</div>
            <div style={{fontSize:"13px",color:T.muted,marginBottom:"12px"}}>
              VC = <span style={{color:T.red,fontFamily:"monospace"}}>A</span>Q³ −
              <span style={{color:T.teal,fontFamily:"monospace"}}> B</span>Q² +
              <span style={{color:T.blue,fontFamily:"monospace"}}> C</span>Q
            </div>
            <Slider label="고정비용"         sym="FC" value={FC} min={20}  max={200} step={5}   onChange={setFC} color={T.orange}/>
            <Slider label="3차 계수 (가파름)"  sym="A"  value={pA} min={0.3} max={3}   step={0.1}  onChange={setpA} color={T.red}/>
            <Slider label="2차 계수 (변곡점)" sym="B"  value={pB} min={3}   max={18}  step={0.5}  onChange={setpB} color={T.teal}/>
            <Slider label="1차 계수 (초기MC)" sym="C"  value={pC} min={10}  max={60}  step={1}    onChange={setpC} color={T.blue}/>
            <div style={{marginTop:"10px",background:"rgba(251,191,36,0.05)",
              border:"1px solid rgba(251,191,36,0.22)",borderRadius:"8px",
              padding:"9px 12px",fontSize:"13px",color:"#fde68a",lineHeight:"1.8"}}>
              💡 <strong>FC↑</strong> → ATC·AFC만 상승, AVC·MC 불변<br/>
              💡 <strong>B↑</strong> → 변곡점 오른쪽 이동<br/>
              💡 <strong>A↑</strong> → 비용 더 빠르게 증가
            </div>
          </div>

          <div style={{background:T.surface,border:`1px solid ${T.border}`,
            borderTop:`3px solid ${T.red}`,borderRadius:"12px",padding:"1.3rem"}}>
            <div style={{fontSize:"15px",fontWeight:700,color:T.red,marginBottom:"8px"}}>
              🎓 MC·ATC 관계 — 직관
            </div>
            <div style={{fontSize:"13px",color:T.muted,lineHeight:"1.85"}}>
              <span style={{color:T.yellow,fontWeight:700}}>📝 성적 비유</span><br/>
              이번 시험(MC) {"<"} 평균(ATC) → 평균 <strong>하락</strong><br/>
              이번 시험(MC) {">"} 평균(ATC) → 평균 <strong>상승</strong><br/>
              이번 시험 = 평균 → <strong style={{color:T.green}}>평균 최저점 (D점)</strong>
              <div style={{marginTop:"8px",padding:"8px 10px",
                background:"rgba(248,113,113,0.07)",borderRadius:"6px"}}>
                ∴ MC 곡선은 AVC(C점)·ATC(D점) <strong style={{color:T.red}}>최저점 통과</strong>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 하단 */}
      <div className="rtw-bottom3">
        {[
          {icon:"📊",color:T.blue, title:"TC = FC + VC (역-S자형)",
           body:"역-S자 VC에서 변곡점 전 체감·후 체증. 이 형태에서 U자형 MC·AVC·ATC가 도출됩니다."},
          {icon:"📐",color:T.green,title:"평균비용 = 원점 직선 기울기",
           body:"원점에서 TC 위의 점을 이은 직선 기울기가 ATC. 기울기 최소 점이 ATC 최저점 D."},
          {icon:"⚡",color:T.red,  title:"MC는 C(AVC최저)·D(ATC최저) 통과",
           body:"MC<평균이면 평균 하락, MC>평균이면 상승. MC는 AVC 최저점 C를 먼저, ATC 최저점 D를 나중에 지납니다."},
        ].map(card=>(
          <div key={card.title} style={{background:T.surface,border:`1px solid ${T.border}`,
            borderTop:`3px solid ${card.color}`,borderRadius:"12px",padding:"1.2rem"}}>
            <div style={{fontSize:"22px",marginBottom:"8px"}}>{card.icon}</div>
            <div style={{fontSize:"15px",fontWeight:700,color:card.color,marginBottom:"7px"}}>{card.title}</div>
            <div style={{fontSize:"13px",color:T.muted,lineHeight:"1.8"}}>{card.body}</div>
          </div>
        ))}
      </div>

      <div style={{textAlign:"center",marginTop:"2rem",fontSize:"12px",color:T.faint}}>
        Short-Run Cost Curves v3 · Animation · TC · MC · ATC · AVC · AFC · Microeconomics
      </div>
    </div>
  );
}
