import { useState, useMemo } from "react";

const T = {
  bg:"#0a0f14", surface:"#111820", surface2:"#172030",
  border:"#1e2d3d", borderHi:"#2a4060",
  text:"#e8eef4", muted:"#6a8299", faint:"#3a5068",
  green:"#34d399", blue:"#60a5fa", purple:"#a78bfa",
  orange:"#fb923c", pink:"#f472b6", yellow:"#fbbf24",
  teal:"#2dd4bf", axis:"#2a3f52", grid:"rgba(42,63,82,0.45)",
};
const IQ = ["#fbbf24","#fb923c","#f87171","#c084fc","#60a5fa"];

const G_DEFS = [
  { id:"log",      name:"대수 변환",     formula:"Q = ln(1 + u)",  gStr:"g(u) = ln(1 + u)",       color:"#fb923c",
    inverse:(Q)=>Math.exp(Q)-1, qLevels:[0.4,0.8,1.2,1.6,2.0],
    proof:"g(t^n·u) = ln(1+t^n·u) ≠ t^n·ln(1+u)", spacing:"지수적으로 늘어나는 등량곡선 간격" },
  { id:"quad",     name:"이차 변환",     formula:"Q = u + θ·u²",   gStr:"g(u) = u + θ·u² (θ>0)", color:"#a78bfa",
    inverse:(Q,th)=>(-1+Math.sqrt(Math.max(0,1+4*th*Q)))/(2*th), qLevels:[0.5,1.0,1.5,2.0,2.5],
    proof:"g(t^n·u)=t^n·u+θ·t^{2n}·u² ≠ t^n(u+θu²)", spacing:"증가율이 감소하는 등량곡선 간격" },
  { id:"powermix", name:"혼합 차수 변환", formula:"Q = u^(1/3)+u", gStr:"g(u) = u^(1/3) + u",     color:"#f472b6",
    inverse:(Q)=>{ if(Q<=0)return 0; let u=Q/2; for(let i=0;i<100;i++){const s=Math.max(1e-6,u);const f=Math.pow(s,1/3)+s-Q;const fp=(1/3)*Math.pow(s,-2/3)+1;u=Math.max(1e-6,u-f/fp);if(Math.abs(f/fp)<1e-9)break;}return u; },
    qLevels:[0.5,1.0,1.5,2.0,2.5], proof:"(t^n·u)^(1/3)+t^n·u=t^(n/3)·u^(1/3)+t^n·u → 단일 차수 없음", spacing:"초기 촘촘, 후기 성긴 비균등 간격" },
  { id:"sigmoid",  name:"시그모이드 변환", formula:"Q = u/(1+u)",  gStr:"g(u) = u / (1+u)",       color:"#34d399",
    inverse:(Q)=>Q>=1?Infinity:Q/(1-Q), qLevels:[0.2,0.35,0.5,0.65,0.78],
    proof:"g(t^n·u)=t^n·u/(1+t^n·u) ≠ t^n·[u/(1+u)]", spacing:"Q→1에 수렴하며 간격 급격히 증가" },
];

function Slider({label,sym,value,min,max,step,onChange,color=T.blue}){
  return(
    <div style={{marginBottom:"13px"}}>
      <div style={{display:"flex",justifyContent:"space-between",marginBottom:"4px"}}>
        <span style={{fontSize:"14px",color:T.muted,fontFamily:"monospace"}}>{sym} — {label}</span>
        <span style={{fontSize:"15px",color,fontWeight:700,fontFamily:"monospace"}}>{value.toFixed(2)}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value}
        onChange={e=>onChange(parseFloat(e.target.value))}
        style={{width:"100%",accentColor:color,cursor:"pointer"}}/>
    </div>
  );
}
function ProofBox({children,highlight,color=T.text}){
  return(
    <div style={{background:highlight?`${color}10`:"rgba(255,255,255,0.025)",border:`1px solid ${highlight?color+"50":T.border}`,borderLeft:`3px solid ${highlight?color:T.border}`,borderRadius:"0 10px 10px 0",padding:"13px 16px",fontFamily:"monospace",fontSize:"14px",lineHeight:"2.0",color:highlight?color:T.text,marginBottom:"10px"}}>
      {children}
    </div>
  );
}
function Tag({children,color}){
  return(
    <span style={{display:"inline-block",padding:"3px 10px",background:`${color}18`,border:`1px solid ${color}44`,borderRadius:"99px",fontSize:"13px",color,fontFamily:"monospace",letterSpacing:"0.04em",marginRight:"5px",marginBottom:"4px"}}>
      {children}
    </span>
  );
}
function SecTitle({icon,title,color=T.blue}){
  return(
    <div style={{display:"flex",alignItems:"center",gap:"9px",marginBottom:"14px"}}>
      <span style={{fontSize:"15px"}}>{icon}</span>
      <span style={{fontSize:"15px",fontWeight:700,color,letterSpacing:"0.03em"}}>{title}</span>
    </div>
  );
}
function AnalogyBox({children}){
  return(
    <div style={{background:"rgba(251,191,36,0.06)",border:"1px solid rgba(251,191,36,0.25)",borderRadius:"10px",padding:"13px 16px",marginBottom:"14px",fontSize:"14px",color:"#fde68a",lineHeight:"1.85"}}>
      <span style={{fontWeight:700,fontSize:"15px",marginRight:"8px"}}>🍳 비유로 이해하기</span><br/>
      {children}
    </div>
  );
}

export default function HomotheticEP() {
  const [alpha,setAlpha]=useState(0.5);
  const [beta,setBeta]=useState(0.5);
  const [w,setW]=useState(2);
  const [r,setR]=useState(3);
  const [A,setA]=useState(1);
  const [selG,setSelG]=useState("log");
  const [theta,setTheta]=useState(0.15);
  const [hoverIdx,setHoverIdx]=useState(null);

  const gDef=G_DEFS.find(g=>g.id===selG);
  const Qlevels=gDef.qLevels;
  const epSlope=(beta*w)/(alpha*r);

  const SVG_W=370, SVG_H=340;
  const mg={top:20,right:18,bottom:48,left:52};
  const gW=SVG_W-mg.left-mg.right, gH=SVG_H-mg.top-mg.bottom;
  const Lmax=9, Kmax=9;
  const toX=l=>(l/Lmax)*gW, toY=k=>gH-(k/Kmax)*gH;
  const ticks=[0,2,4,6,8];

  const isoquantPath=(u_level)=>{
    if(!u_level||u_level<=0||!isFinite(u_level)) return "";
    const pts=[];
    for(let l=0.04;l<=Lmax;l+=0.07){
      const k=Math.pow(Math.max(0,u_level/(A*Math.pow(l,alpha))),1/beta);
      if(k>0&&k<=Kmax&&isFinite(k)) pts.push([toX(l),toY(k)]);
    }
    return pts.map((p,i)=>`${i===0?"M":"L"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
  };
  const isocostPath=(Cv)=>{
    if(!Cv||Cv<=0) return "";
    const lMax=Math.min(Cv/w,Lmax),k0=Math.min(Cv/r,Kmax),l0=Math.max(0,(Cv-r*Kmax)/w);
    return `M${toX(l0).toFixed(1)},${toY(k0).toFixed(1)} L${toX(lMax).toFixed(1)},${toY(Math.max(0,(Cv-w*lMax)/r)).toFixed(1)}`;
  };
  const epEndL=epSlope>0?Math.min(Lmax,Kmax/epSlope):Lmax;
  const epEndK=epSlope*epEndL;

  const optCD=useMemo(()=>Qlevels.map(Q=>{
    const u=Q,L=u>0?Math.pow(u/(A*Math.pow(epSlope,beta)),1/(alpha+beta)):0,K=epSlope*L;
    return{Q,u,L,K,C:w*L+r*K};
  }),[alpha,beta,w,r,A,epSlope,Qlevels]);

  const optHMT=useMemo(()=>Qlevels.map(Q=>{
    const u=gDef.id==="quad"?gDef.inverse(Q,theta):gDef.inverse(Q);
    if(!u||u<=0||!isFinite(u)) return{Q,u:0,L:0,K:0,C:0};
    const L=Math.pow(u/(A*Math.pow(epSlope,beta)),1/(alpha+beta)),K=epSlope*L;
    return{Q,u,L,K,C:w*L+r*K};
  }),[alpha,beta,w,r,A,epSlope,gDef,theta,Qlevels]);

  const Graph=({title,subtitle,opts,accentColor,tagLabel,note})=>(
    <div style={{background:T.surface,borderRadius:"12px",border:`1px solid ${T.border}`,borderTop:`3px solid ${accentColor}`,padding:"16px",flex:1}}>
      <div style={{display:"flex",alignItems:"center",gap:"8px",marginBottom:"6px",flexWrap:"wrap"}}>
        <span style={{fontSize:"15px",fontWeight:700,color:accentColor}}>{title}</span>
        <Tag color={accentColor}>{tagLabel}</Tag>
      </div>
      <div style={{fontSize:"13px",color:T.muted,fontFamily:"monospace",marginBottom:"4px"}}>{subtitle}</div>
      {note&&<div style={{fontSize:"13px",color:T.muted,marginBottom:"8px",lineHeight:"1.6",padding:"6px 10px",background:"rgba(255,255,255,0.02)",borderRadius:"6px"}}>{note}</div>}
      <svg width="100%" viewBox={`0 0 ${SVG_W} ${SVG_H}`}>
        <g transform={`translate(${mg.left},${mg.top})`}>
          {ticks.map(v=>(
            <g key={v}>
              <line x1={toX(v)} y1={0} x2={toX(v)} y2={gH} stroke={T.grid}/>
              <line x1={0} y1={toY(v)} x2={gW} y2={toY(v)} stroke={T.grid}/>
            </g>
          ))}
          {opts.map((o,i)=>o.L>0&&(
            <path key={`ic${i}`} d={isocostPath(o.C)} stroke={T.teal} strokeWidth="1.5" strokeDasharray="6,4" fill="none"
              opacity={hoverIdx===null||hoverIdx===i?0.65:0.15} style={{transition:"opacity 0.2s"}}/>
          ))}
          {opts.map((o,i)=>(
            <path key={`iq${i}`} d={isoquantPath(o.u)} stroke={IQ[i]} strokeWidth={hoverIdx===i?3:2} fill="none"
              opacity={hoverIdx===null||hoverIdx===i?1:0.25} style={{transition:"all 0.2s"}}/>
          ))}
          <line x1={toX(0)} y1={toY(0)} x2={toX(epEndL)} y2={toY(epEndK)} stroke={T.green} strokeWidth="3" strokeLinecap="round"/>
          <text x={toX(epEndL*0.52)+9} y={toY(epEndK*0.52)-9} fill={T.green} fontSize="13" fontFamily="Georgia" fontStyle="italic">확장경로</text>
          {opts.map((o,i)=>{
            if(!o.L||o.L>Lmax-0.1||o.K>Kmax-0.1) return null;
            const cx=toX(o.L),cy=toY(o.K),tip=cx>SVG_W*0.6;
            return(
              <g key={`op${i}`} style={{cursor:"pointer"}} onMouseEnter={()=>setHoverIdx(i)} onMouseLeave={()=>setHoverIdx(null)}>
                <circle cx={cx} cy={cy} r={11} fill={IQ[i]} opacity={0.12}/>
                <circle cx={cx} cy={cy} r={5} fill={IQ[i]}/>
                {hoverIdx===i&&(
                  <g>
                    <rect x={tip?cx-140:cx+8} y={cy-54} width={132} height={58} rx="6" fill={T.bg} stroke={IQ[i]} strokeWidth="1" opacity="0.97"/>
                    <text x={(tip?cx-140:cx+8)+9} y={cy-37} fill={IQ[i]} fontSize="13" fontFamily="monospace">Q={o.Q.toFixed(2)}  u={o.u.toFixed(3)}</text>
                    <text x={(tip?cx-140:cx+8)+9} y={cy-22} fill="#d1d5db" fontSize="13" fontFamily="monospace">L*={o.L.toFixed(3)}</text>
                    <text x={(tip?cx-140:cx+8)+9} y={cy-7}  fill="#d1d5db" fontSize="13" fontFamily="monospace">K*={o.K.toFixed(3)}  C*={o.C.toFixed(2)}</text>
                  </g>
                )}
              </g>
            );
          })}
          {opts.map((o,i)=>{
            if(!o.u||o.u<=0) return null;
            const l=0.32,k=Math.pow(o.u/(A*Math.pow(l,alpha)),1/beta);
            if(k>Kmax*0.96||k<0) return null;
            return <text key={`ql${i}`} x={toX(l)-22} y={toY(k)+5} fill={IQ[i]} fontSize="13" fontFamily="monospace" fontWeight="700">Q{i+1}</text>;
          })}
          <line x1={0} y1={gH} x2={gW+10} y2={gH} stroke={T.axis} strokeWidth="1.5"/>
          <line x1={0} y1={gH} x2={0} y2={-10} stroke={T.axis} strokeWidth="1.5"/>
          {ticks.filter(v=>v>0).map(v=>(
            <g key={v}>
              <line x1={toX(v)} y1={gH} x2={toX(v)} y2={gH+5} stroke={T.axis}/>
              <text x={toX(v)} y={gH+19} textAnchor="middle" fill={T.muted} fontSize="14" fontFamily="monospace">{v}</text>
              <line x1={0} y1={toY(v)} x2={-5} y2={toY(v)} stroke={T.axis}/>
              <text x={-9} y={toY(v)+5} textAnchor="end" fill={T.muted} fontSize="14" fontFamily="monospace">{v}</text>
            </g>
          ))}
          <text x={gW+16} y={gH+5} fill="#9ca3af" fontSize="17" fontFamily="Georgia" fontStyle="italic">L</text>
          <text x={-7} y={-16} fill="#9ca3af" fontSize="17" fontFamily="Georgia" fontStyle="italic">K</text>
          <text x={gW/2} y={gH+41} textAnchor="middle" fill={T.muted} fontSize="14">노동 (Labor)</text>
          <text x={-40} y={gH/2} textAnchor="middle" fill={T.muted} fontSize="14" transform={`rotate(-90,-40,${gH/2})`}>자본 (Capital)</text>
        </g>
      </svg>
    </div>
  );

  return(
    <div className="rtw-root" style={{fontFamily:"Georgia,serif",background:T.bg,minHeight:"100vh",color:T.text,padding:"2.5rem",boxSizing:"border-box"}}>
      <style>{`
        .rtw-grid3 { display:grid; grid-template-columns:1fr 1fr 1fr; gap:1.2rem; }
        .rtw-grid2 { display:grid; grid-template-columns:1fr 1fr; gap:1.4rem; max-width:1280px; margin:0 auto; }
        .rtw-gfn-grid { display:grid; grid-template-columns:1fr 1fr; gap:9px; }
        .rtw-param-grid { display:grid; grid-template-columns:1fr 1fr; gap:0 1.5rem; }
        .rtw-cmp-grid { display:grid; grid-template-columns:1fr 1fr; gap:10px; }
        .rtw-bottom3 { display:grid; grid-template-columns:repeat(3,1fr); gap:1.2rem; max-width:1280px; margin:2rem auto 0; }

        @container (max-width:900px){
          .rtw-grid2 { grid-template-columns:1fr; gap:1.2rem; }
          .rtw-grid3, .rtw-bottom3 { grid-template-columns:1fr; gap:1rem; }
          .rtw-root { padding:1.3rem !important; }
        }
        @container (max-width:600px){
          .rtw-root { padding:0.9rem !important; }
          .rtw-gfn-grid, .rtw-param-grid, .rtw-cmp-grid { grid-template-columns:1fr; gap:8px; }
        }
      `}</style>

      {/* 헤더 */}
      <div style={{textAlign:"center",marginBottom:"2rem"}}>
        <div style={{display:"inline-flex",gap:"10px",alignItems:"center",background:"rgba(167,139,250,0.08)",border:"1px solid rgba(167,139,250,0.3)",borderRadius:"8px",padding:"5px 18px",marginBottom:"14px"}}>
          <span style={{fontSize:"13px",letterSpacing:"0.14em",color:T.purple,fontFamily:"monospace"}}>동조함수 HOMOTHETIC</span>
          <span style={{color:T.faint}}>≠</span>
          <span style={{fontSize:"13px",letterSpacing:"0.14em",color:T.blue,fontFamily:"monospace"}}>동차함수 HOMOGENEOUS</span>
        </div>
        <h1 style={{fontSize:"clamp(22px,2.8vw,32px)",fontWeight:700,margin:"0 0 10px",background:"linear-gradient(90deg,#f0f4ff,#94a3b8)",WebkitBackgroundClip:"text",WebkitTextFillColor:"transparent"}}>
          동조함수의 확장경로 (Homothetic Expansion Path)
        </h1>
        <p style={{color:T.muted,fontSize:"14px",margin:"0 0 14px"}}>
          Q = g(A·L<sup>α</sup>·K<sup>β</sup>) 에서 g가 단조증가 변환 ⟹ 확장경로 보존 정리
        </p>
        <div style={{display:"inline-block",background:"rgba(52,211,153,0.08)",border:"1px solid rgba(52,211,153,0.3)",borderRadius:"10px",padding:"12px 24px",fontSize:"15px",color:T.green,lineHeight:"1.7"}}>
          💡 <strong>오늘의 핵심 질문</strong><br/>
          <span style={{color:T.text}}>"변환함수 g의 형태가 달라져도 확장경로는 같을까? — 왜 그럴까?"</span>
        </div>
      </div>

      {/* 비유 카드 */}
      <div style={{maxWidth:"1280px",margin:"0 auto 1.6rem"}}>
        <AnalogyBox>
          <span style={{color:"#fbbf24",fontWeight:700}}>동차함수</span> = 레시피 그대로 2인분 → 4인분 (모든 재료가 정확히 2배)<br/>
          <span style={{color:T.purple,fontWeight:700}}>동조함수</span> = 셰프가 조리법을 바꾸되, <span style={{color:T.green}}>재료 비율(K/L)은 동일</span>하게 유지<br/>
          <span style={{color:T.muted,fontSize:"13px"}}>→ g′(u)가 분자분모에서 약분되기 때문에, 변환 방식이 무엇이든 확장경로(K/L 비율)는 동일합니다</span>
        </AnalogyBox>
      </div>

      {/* 핵심 정리 */}
      <div style={{background:"linear-gradient(135deg,rgba(167,139,250,0.06),rgba(52,211,153,0.06))",border:"1px solid rgba(167,139,250,0.25)",borderRadius:"14px",padding:"1.4rem 1.8rem",maxWidth:"1280px",margin:"0 auto 1.8rem"}}>
        <div style={{fontSize:"15px",fontWeight:700,color:T.purple,marginBottom:"14px"}}>📌 핵심 정리: 단조변환과 MRTS 불변성</div>
        <div className="rtw-grid3">
          {[
            {step:"① 동조함수 정의",color:T.purple,body:<>u = A·L<sup>α</sup>·K<sup>β</sup><br/><span style={{color:T.purple}}>Q = g(u)</span><br/><span style={{color:T.muted,fontSize:"13px"}}>g: 엄격 단조증가 함수<br/>동차함수가 아니어도 됨</span></>},
            {step:"② 한계생산 & MRTS",color:T.orange,body:<>MP<sub>L</sub> = <span style={{color:T.orange}}>g′(u)</span> · α·u/L<br/>MP<sub>K</sub> = <span style={{color:T.orange}}>g′(u)</span> · β·u/K<br/>MRTS = MP<sub>L</sub>/MP<sub>K</sub> = <span style={{color:T.green,fontWeight:700}}>αK/(βL)</span><br/><span style={{color:T.muted,fontSize:"13px"}}>→ g′(u)가 약분되어 사라짐!</span></>},
            {step:"③ 확장경로 도출",color:T.green,body:<>g′(u) 소거 → MRTS = αK/(βL)<br/>MRTS = w/r 조건 대입<br/><span style={{fontSize:"16px",fontWeight:700}}>K = (βw/αr) · L</span><br/><span style={{color:T.muted,fontSize:"13px"}}>⟹ g의 형태와 무관! 항상 동일</span></>},
          ].map(item=>(
            <div key={item.step}>
              <div style={{fontSize:"13px",color:item.color,fontWeight:700,marginBottom:"7px"}}>{item.step}</div>
              <ProofBox highlight color={item.color}>{item.body}</ProofBox>
            </div>
          ))}
        </div>
      </div>

      {/* 두 그래프 비교 안내 */}
      <div style={{maxWidth:"1280px",margin:"0 auto 1rem",padding:"12px 18px",background:"rgba(96,165,250,0.06)",border:"1px solid rgba(96,165,250,0.2)",borderRadius:"10px",fontSize:"14px",color:T.muted,lineHeight:"1.7"}}>
        <span style={{color:T.blue,fontWeight:700}}>👇 두 그래프 비교 포인트</span>{"  "}
        아래 두 그래프는 <span style={{color:T.green}}>확장경로(초록선)가 동일</span>하지만 <span style={{color:T.orange}}>등량곡선 간격은 다릅니다</span>.
        g의 변환 방식이 바뀌어도 K/L 최적비율은 변하지 않는다는 것을 직접 확인하세요.
      </div>

      {/* 메인 레이아웃 */}
      <div className="rtw-grid2">

        {/* 좌: 두 그래프 */}
        <div style={{display:"flex",flexDirection:"column",gap:"1.2rem"}}>
          <Graph title="① 콥-더글라스 (동차함수 기준)"
            subtitle={`Q = A·L^α·K^β  (동차도 = ${(alpha+beta).toFixed(2)})`}
            note="기준이 되는 동차함수. 확장경로 기울기를 확인하세요."
            opts={optCD} accentColor={T.blue} tagLabel="동차함수 (Homogeneous)"/>
          <Graph title={`② ${gDef.name} (동조함수, 비동차)`}
            subtitle={gDef.gStr}
            note={`확장경로가 ①과 동일합니다 (K/L = ${epSlope.toFixed(3)}). 등량곡선 간격만 다릅니다.`}
            opts={optHMT} accentColor={gDef.color} tagLabel="동조함수 (Homothetic)"/>
        </div>

        {/* 우: 컨트롤 */}
        <div style={{display:"flex",flexDirection:"column",gap:"1.2rem"}}>

          <div style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:"12px",padding:"1.4rem"}}>
            <SecTitle icon="🔧" title="변환함수 g(u) 선택" color={T.purple}/>
            <div style={{fontSize:"13px",color:T.muted,marginBottom:"12px",lineHeight:"1.7"}}>
              아래 네 가지 g를 바꿔도 두 그래프의 확장경로(초록선)는 항상 동일합니다.
            </div>
            <div className="rtw-gfn-grid">
              {G_DEFS.map(g=>(
                <button key={g.id} onClick={()=>setSelG(g.id)} style={{background:selG===g.id?`${g.color}18`:"rgba(255,255,255,0.02)",border:`1.5px solid ${selG===g.id?g.color:T.border}`,borderRadius:"9px",padding:"12px 13px",cursor:"pointer",color:selG===g.id?g.color:T.muted,textAlign:"left",transition:"all 0.2s"}}>
                  <div style={{fontSize:"14px",fontWeight:700,marginBottom:"4px"}}>{g.name}</div>
                  <div style={{fontSize:"13px",fontFamily:"monospace",color:selG===g.id?g.color+"cc":"#4b5563"}}>{g.formula}</div>
                </button>
              ))}
            </div>
          </div>

          <div style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:"12px",padding:"1.4rem"}}>
            <SecTitle icon="❌" title="동차함수가 아님을 보임" color="#f87171"/>
            <div style={{background:"rgba(248,113,113,0.06)",border:"1px solid rgba(248,113,113,0.2)",borderRadius:"8px",padding:"10px 14px",fontSize:"13px",color:T.muted,marginBottom:"10px",lineHeight:"1.7"}}>
              동조함수이지만 동차함수가 아닌 이유를 수식으로 확인합니다.<br/>
              <span style={{color:"#f87171"}}>동차함수 조건: f(tL, tK) = t<sup>n</sup>·f(L,K)</span>
            </div>
            <ProofBox>
              <span style={{color:"#f87171"}}>{gDef.proof}</span><br/>
              <span style={{color:T.muted,fontSize:"13px"}}>∴ 어떤 n에 대해서도 동차함수 아님</span>
            </ProofBox>
            <div style={{fontSize:"13px",color:T.muted,lineHeight:"1.7",marginTop:"5px"}}>
              <span style={{color:gDef.color}}>【등량곡선 간격 특성】</span> {gDef.spacing}
            </div>
            {selG==="quad"&&(
              <div style={{marginTop:"12px"}}>
                <Slider label="이차항 계수" sym="θ" value={theta} min={0.05} max={0.5} step={0.05} onChange={setTheta} color={T.purple}/>
              </div>
            )}
          </div>

          <div style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:"12px",padding:"1.4rem"}}>
            <SecTitle icon="⚙️" title="파라미터 조정" color={T.blue}/>
            <div className="rtw-param-grid">
              <Slider label="노동 탄력성" sym="α" value={alpha} min={0.1} max={0.9} step={0.05} onChange={setAlpha} color={T.yellow}/>
              <Slider label="자본 탄력성" sym="β" value={beta}  min={0.1} max={0.9} step={0.05} onChange={setBeta}  color={T.purple}/>
              <Slider label="임금"       sym="w" value={w}     min={0.5} max={6}   step={0.25} onChange={setW}     color={T.blue}/>
              <Slider label="자본임대료"  sym="r" value={r}     min={0.5} max={6}   step={0.25} onChange={setR}     color={T.green}/>
              <Slider label="TFP"        sym="A" value={A}     min={0.2} max={3}   step={0.1}  onChange={setA}     color={T.orange}/>
            </div>
            <div style={{marginTop:"12px",background:`${T.green}09`,border:`1px solid ${T.green}30`,borderRadius:"10px",padding:"12px 16px",display:"flex",gap:"18px",flexWrap:"wrap",alignItems:"center"}}>
              <div>
                <div style={{fontSize:"13px",color:T.muted,marginBottom:"3px"}}>두 함수 공통 확장경로 기울기</div>
                <span style={{fontFamily:"monospace",fontSize:"17px",color:T.green,fontWeight:700}}>βw/αr = {epSlope.toFixed(4)}</span>
              </div>
              <div>
                <div style={{fontSize:"13px",color:T.muted,marginBottom:"3px"}}>확장경로 방정식</div>
                <span style={{fontSize:"14px",color:T.green}}>K = {epSlope.toFixed(3)} · L ✓</span>
              </div>
            </div>
          </div>

          <div style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:"12px",padding:"1.4rem"}}>
            <SecTitle icon="📊" title="Q수준별 최적 비교" color={T.text}/>
            <div style={{fontSize:"13px",color:T.muted,marginBottom:"10px",lineHeight:"1.7"}}>
              L*, K* 값은 다르지만 <span style={{color:T.green}}>K*/L* 비율은 두 경우 모두 동일</span>합니다.
            </div>
            <div className="rtw-cmp-grid">
              {[{label:"콥-더글라스 Q=u",color:T.blue,data:optCD},{label:`동조함수 Q=g(u)`,color:gDef.color,data:optHMT}].map(side=>(
                <div key={side.label}>
                  <div style={{fontSize:"13px",color:side.color,marginBottom:"5px",fontFamily:"monospace"}}>{side.label}</div>
                  <table style={{width:"100%",borderCollapse:"collapse",fontSize:"13px",fontFamily:"monospace"}}>
                    <thead>
                      <tr>{["Q","L*","K*"].map(h=><th key={h} style={{padding:"5px 7px",color:T.muted,textAlign:"right",borderBottom:`1px solid ${T.border}`}}>{h}</th>)}</tr>
                    </thead>
                    <tbody>
                      {side.data.map((o,i)=>(
                        <tr key={i} onMouseEnter={()=>setHoverIdx(i)} onMouseLeave={()=>setHoverIdx(null)}
                          style={{background:hoverIdx===i?`${side.color}12`:"transparent",cursor:"pointer"}}>
                          <td style={{padding:"4px 7px",color:IQ[i],textAlign:"right"}}>{o.Q.toFixed(2)}</td>
                          <td style={{padding:"4px 7px",color:T.text,textAlign:"right"}}>{o.L>0?o.L.toFixed(3):"—"}</td>
                          <td style={{padding:"4px 7px",color:T.text,textAlign:"right"}}>{o.K>0?o.K.toFixed(3):"—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
            <div style={{fontSize:"13px",color:T.muted,marginTop:"9px",lineHeight:"1.6"}}>
              ※ K*/L* = {epSlope.toFixed(3)} — 모든 Q 수준에서 동일 (동조함수의 핵심 특성)
            </div>
          </div>
        </div>
      </div>

      {/* 하단 카드 */}
      <div className="rtw-bottom3">
        {[
          {icon:"🔄",color:T.green,  title:"확장경로 — 동일",       body:"g′(u)가 MRTS 계산에서 약분되어 사라집니다. 단조변환의 종류에 관계없이 확장경로는 K = (βw/αr)·L로 항상 동일합니다."},
          {icon:"📏",color:T.orange, title:"등량곡선 간격 — 상이",   body:"같은 Q 증분에 대해 등량곡선 간격이 다릅니다. 비선형 g는 이 간격을 늘리거나 줄여 규모수익 패턴을 바꾸지만, K/L 비율은 건드리지 않습니다."},
          {icon:"❌",color:"#f87171",title:"규모수익 비례성 — 불성립", body:"동차함수는 투입 t배 → 산출 t^n배. 동조함수(비동차)는 이 비례성이 성립하지 않습니다. 규모에 따라 수익률이 달라집니다."},
        ].map(card=>(
          <div key={card.title} style={{background:T.surface,border:`1px solid ${T.border}`,borderTop:`3px solid ${card.color}`,borderRadius:"12px",padding:"1.4rem"}}>
            <div style={{fontSize:"22px",marginBottom:"10px"}}>{card.icon}</div>
            <div style={{fontSize:"15px",fontWeight:700,color:card.color,marginBottom:"10px"}}>{card.title}</div>
            <div style={{fontSize:"13px",color:T.muted,lineHeight:"1.8"}}>{card.body}</div>
          </div>
        ))}
      </div>

      <div style={{textAlign:"center",marginTop:"2.5rem",fontSize:"12px",color:T.faint}}>
        Homothetic Expansion Path · Non-Homogeneous Production Functions · Microeconomics
      </div>
    </div>
  );
}
