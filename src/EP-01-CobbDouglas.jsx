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
const QLEVELS = [0.5, 1.0, 1.5, 2.0, 2.5];

function Slider({ label, sym, value, min, max, step, onChange, color=T.blue }) {
  return (
    <div style={{ marginBottom:"14px" }}>
      <div style={{ display:"flex", justifyContent:"space-between", marginBottom:"5px" }}>
        <span style={{ fontSize:"14px", color:T.muted, fontFamily:"monospace" }}>{sym} — {label}</span>
        <span style={{ fontSize:"15px", color, fontWeight:700, fontFamily:"monospace" }}>{value.toFixed(2)}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value}
        onChange={e=>onChange(parseFloat(e.target.value))}
        style={{ width:"100%", accentColor:color, cursor:"pointer" }}/>
    </div>
  );
}

function MathBox({ children, highlight, color=T.green }) {
  return (
    <div style={{
      background: highlight ? `${color}10` : "rgba(255,255,255,0.025)",
      border: `1px solid ${highlight ? color+"50" : T.border}`,
      borderLeft: `3px solid ${highlight ? color : T.border}`,
      borderRadius:"0 10px 10px 0", padding:"13px 16px",
      fontFamily:"monospace", fontSize:"14px", lineHeight:"2.0",
      color: highlight ? color : T.text, marginBottom:"10px",
    }}>{children}</div>
  );
}

function IntuitBox({ children }) {
  return (
    <div style={{
      background:"rgba(251,191,36,0.06)", border:"1px solid rgba(251,191,36,0.25)",
      borderRadius:"8px", padding:"9px 14px", marginBottom:"8px",
      fontSize:"13px", color:"#fde68a", lineHeight:"1.75",
    }}>
      <span style={{ fontWeight:700, marginRight:"6px" }}>💡 쉽게 말하면:</span>{children}
    </div>
  );
}

function StepBadge({ n, text, color=T.blue }) {
  return (
    <div style={{ display:"flex", alignItems:"center", gap:"10px", margin:"16px 0 8px" }}>
      <div style={{ width:"26px", height:"26px", borderRadius:"50%", background:color,
        display:"flex", alignItems:"center", justifyContent:"center",
        fontSize:"13px", fontWeight:800, color:"#000", flexShrink:0 }}>{n}</div>
      <span style={{ fontSize:"15px", color, fontWeight:700, letterSpacing:"0.02em" }}>{text}</span>
    </div>
  );
}

function CardRow({ icon, title, body, color }) {
  return (
    <div style={{ background:T.surface, border:`1px solid ${T.border}`, borderTop:`3px solid ${color}`, borderRadius:"12px", padding:"1.3rem" }}>
      <div style={{ fontSize:"22px", marginBottom:"10px" }}>{icon}</div>
      <div style={{ fontSize:"15px", fontWeight:700, color, marginBottom:"10px" }}>{title}</div>
      <div style={{ fontSize:"13px", color:T.muted, lineHeight:"1.8" }}>{body}</div>
    </div>
  );
}

export default function CDExpansionPath() {
  const [alpha, setAlpha] = useState(0.5);
  const [beta,  setBeta]  = useState(0.5);
  const [w, setW] = useState(2);
  const [r, setR] = useState(3);
  const [A, setA] = useState(1);
  const [activeQ, setActiveQ] = useState(null);

  const SVG_W=480, SVG_H=420;
  const mg={top:24, right:24, bottom:54, left:58};
  const gW=SVG_W-mg.left-mg.right, gH=SVG_H-mg.top-mg.bottom;
  const Lmax=10, Kmax=10;
  const toX=l=>(l/Lmax)*gW, toY=k=>gH-(k/Kmax)*gH;
  const ticks=[0,2,4,6,8,10];

  const epSlope=(beta*w)/(alpha*r);
  const epEndL=Math.min(Lmax, epSlope>0 ? Kmax/epSlope : Lmax);
  const epEndK=epSlope*epEndL;

  const opts=useMemo(()=>QLEVELS.map(Q=>{
    const L=Math.pow(Q/(A*Math.pow(epSlope,beta)),1/(alpha+beta));
    const K=epSlope*L;
    return{Q,L,K,C:w*L+r*K};
  }),[alpha,beta,w,r,A,epSlope]);

  const isoquantPath=Q=>{
    const pts=[];
    for(let l=0.05;l<=Lmax;l+=0.08){
      const k=Math.pow(Q/(A*Math.pow(l,alpha)),1/beta);
      if(k>=0&&k<=Kmax&&isFinite(k)) pts.push([toX(l),toY(k)]);
    }
    return pts.map((p,i)=>`${i===0?"M":"L"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
  };

  const isocostPath=C_=>{
    const lMax=Math.min(C_/w,Lmax), k0=Math.min(C_/r,Kmax), l0=Math.max(0,(C_-r*Kmax)/w);
    return `M${toX(l0).toFixed(1)},${toY(k0).toFixed(1)} L${toX(lMax).toFixed(1)},${toY(Math.max(0,(C_-w*lMax)/r)).toFixed(1)}`;
  };

  const crsLabel=Math.abs(alpha+beta-1)<0.01?"불변 (CRS)":alpha+beta>1?"체증 (IRS)":"체감 (DRS)";

  return (
    <div className="rtw-root" style={{ fontFamily:"Georgia,serif", background:T.bg, minHeight:"100vh", color:T.text, padding:"2.5rem", boxSizing:"border-box" }}>
      <style>{`
        .rtw-grid2 { display:grid; grid-template-columns:1fr 1fr; gap:1.8rem; max-width:1280px; margin:0 auto; }
        .rtw-bottom3 { display:grid; grid-template-columns:repeat(3,1fr); gap:1.2rem; max-width:1280px; margin:2rem auto 0; }
        .rtw-params-grid { display:grid; grid-template-columns:1fr 1fr; gap:0 1.8rem; }

        @container (max-width:900px){
          .rtw-grid2 { grid-template-columns:1fr; gap:1.2rem; }
          .rtw-bottom3 { grid-template-columns:1fr; gap:1rem; }
          .rtw-root { padding:1.3rem !important; }
        }
        @container (max-width:600px){
          .rtw-root { padding:0.9rem !important; }
          .rtw-params-grid { grid-template-columns:1fr; gap:0; }
          .rtw-h1 { font-size:22px !important; }
        }
      `}</style>

      {/* 헤더 */}
      <div style={{ textAlign:"center", marginBottom:"2rem" }}>
        <div style={{ display:"inline-block", background:"rgba(96,165,250,0.1)", border:"1px solid rgba(96,165,250,0.35)", borderRadius:"8px", padding:"5px 18px", fontSize:"13px", letterSpacing:"0.14em", color:T.blue, fontFamily:"monospace", marginBottom:"14px" }}>
          미시경제학 · Microeconomics
        </div>
        <h1 className="rtw-h1" style={{ fontSize:"clamp(24px,3vw,34px)", fontWeight:700, margin:"0 0 10px", background:"linear-gradient(90deg,#e2e8f0,#94a3b8)", WebkitBackgroundClip:"text", WebkitTextFillColor:"transparent", lineHeight:1.2 }}>
          확장경로 (Expansion Path)
        </h1>
        <p style={{ color:T.muted, fontSize:"15px", margin:"0 0 14px" }}>
          콥-더글라스 생산함수 · 비용 최소화 · 그래프 분석
        </p>
        {/* 핵심 질문 */}
        <div style={{ display:"inline-block", background:"rgba(52,211,153,0.08)", border:"1px solid rgba(52,211,153,0.3)", borderRadius:"10px", padding:"12px 24px", fontSize:"15px", color:T.green, lineHeight:"1.7" }}>
          💡 <strong>오늘의 핵심 질문</strong><br/>
          <span style={{ color:T.text }}>"생산량을 늘릴 때 노동과 자본을 어떤 비율로 늘려야 비용이 최소가 될까?"</span>
        </div>
      </div>

      {/* 현실 사례 배너 */}
      <div style={{ maxWidth:"1280px", margin:"0 auto 1.8rem", background:"rgba(96,165,250,0.06)", border:"1px solid rgba(96,165,250,0.2)", borderRadius:"12px", padding:"14px 20px", fontSize:"14px", color:T.muted, lineHeight:"1.8" }}>
        <span style={{ color:T.blue, fontWeight:700 }}>🏭 현실 사례</span>{"  "}
        삼성이 반도체 공장을 늘릴 때, 기계(자본)와 직원(노동)을 어떤 비율로 늘려야 비용이 최소가 될까요?
        콥-더글라스 생산함수에서는 <span style={{ color:T.green, fontWeight:700 }}>생산량이 몇 배가 되어도 최적 K/L 비율은 항상 일정</span>합니다.
        그 비율을 연결한 선이 바로 <strong style={{ color:T.green }}>확장경로</strong>입니다.
      </div>

      {/* 메인 그리드 */}
      <div className="rtw-grid2">

        {/* 좌: 수학적 풀이 */}
        <div style={{ background:T.surface, border:`1px solid ${T.border}`, borderRadius:"14px", padding:"1.8rem", overflowY:"auto" }}>
          <div style={{ fontSize:"16px", fontWeight:700, color:T.blue, marginBottom:"18px" }}>📐 수학적 풀이</div>

          <StepBadge n="1" text="생산함수 설정" color={T.blue}/>
          <MathBox>
            Q = A · L<sup>α</sup> · K<sup>β</sup><br/>
            <span style={{ color:T.muted, fontSize:"13px" }}>A={A.toFixed(1)}, α={alpha.toFixed(2)}, β={beta.toFixed(2)}</span><br/>
            <span style={{ color:T.yellow }}>Q = {A.toFixed(1)} · L<sup>{alpha.toFixed(2)}</sup> · K<sup>{beta.toFixed(2)}</sup></span>
          </MathBox>

          <StepBadge n="2" text="비용함수 (등비용선)" color={T.blue}/>
          <MathBox>
            C = w·L + r·K<br/>
            <span style={{ color:T.muted, fontSize:"13px" }}>w={w.toFixed(1)} (임금), r={r.toFixed(1)} (자본임대료)</span><br/>
            <span style={{ color:T.teal }}>K = C/{r.toFixed(1)} − ({w.toFixed(1)}/{r.toFixed(1)})·L</span>
          </MathBox>

          <StepBadge n="3" text="라그랑지안 설정" color={T.blue}/>
          <IntuitBox>비용을 줄이되, 목표 생산량은 반드시 맞춰야 한다는 제약을 하나의 수식으로 묶은 것</IntuitBox>
          <MathBox>
            ℒ = wL + rK − λ(Q − A·L<sup>α</sup>·K<sup>β</sup>)<br/>
            <span style={{ color:T.muted, fontSize:"13px" }}>비용 최소화 + 생산량 제약</span>
          </MathBox>

          <StepBadge n="4" text="1계 최적 조건 (FOC)" color={T.blue}/>
          <IntuitBox>1원을 노동에 쓸 때와 자본에 쓸 때의 생산 증가 효과가 같아야 비용이 최소</IntuitBox>
          <MathBox>
            ∂ℒ/∂L = w − λ·α·(Q/L) = 0<br/>
            ∂ℒ/∂K = r − λ·β·(Q/K) = 0<br/>
            <span style={{ color:T.muted, fontSize:"13px" }}>→ 두 식을 나누면:</span><br/>
            <span style={{ color:T.orange }}>w/r = (α·K) / (β·L)</span>
          </MathBox>

          <StepBadge n="5" text="MRTS = 요소가격비" color={T.blue}/>
          <IntuitBox>등량곡선의 기울기(MRTS)와 등비용선의 기울기(w/r)가 딱 일치하는 점 = 접점 = 최적점</IntuitBox>
          <MathBox>
            MRTS<sub>LK</sub> = MP<sub>L</sub>/MP<sub>K</sub> = α·K / β·L<br/>
            α·K / (β·L) = w/r<br/>
            <span style={{ color:T.pink, fontWeight:700 }}>K = (β·w / α·r) · L</span>
          </MathBox>

          <StepBadge n="6" text="확장경로 도출" color={T.green}/>
          <MathBox highlight color={T.green}>
            <div style={{ fontSize:"17px", fontWeight:700 }}>K = (β·w / α·r) · L</div>
            <div style={{ borderTop:`1px solid ${T.green}30`, marginTop:"8px", paddingTop:"8px" }}>
              K = ({beta.toFixed(2)}×{w.toFixed(1)} / {alpha.toFixed(2)}×{r.toFixed(1)}) · L = <strong>{epSlope.toFixed(3)} · L</strong>
            </div>
            <div style={{ fontSize:"13px", color:T.muted, marginTop:"6px" }}>→ 원점을 지나는 직선 (콥-더글라스의 특성)</div>
          </MathBox>

          {/* K/L 불변 강조 */}
          <div style={{ background:"rgba(52,211,153,0.08)", border:"2px solid rgba(52,211,153,0.35)", borderRadius:"10px", padding:"13px 16px", marginBottom:"14px", fontSize:"14px", color:T.green, lineHeight:"1.8" }}>
            <div style={{ fontWeight:700, fontSize:"15px", marginBottom:"6px" }}>⭐ 핵심 포인트</div>
            생산량이 2배, 3배 늘어도 <strong>기계/직원 비율(K/L)은 항상 {epSlope.toFixed(3)}으로 일정</strong>!<br/>
            <span style={{ color:T.muted, fontSize:"13px" }}>이것이 콥-더글라스의 직선 확장경로가 의미하는 것입니다.</span>
          </div>

          <StepBadge n="7" text="최적 투입량 (Q 수준별)" color={T.blue}/>
          <MathBox>
            L* = [Q / (A·(βw/αr)<sup>β</sup>)]<sup>1/(α+β)</sup><br/>
            K* = (βw/αr) · L* ,  C* = w·L* + r·K*
          </MathBox>

          <div style={{ marginTop:"14px", overflowX:"auto" }}>
            <table style={{ width:"100%", borderCollapse:"collapse", fontSize:"14px", fontFamily:"monospace" }}>
              <thead>
                <tr style={{ borderBottom:`1px solid ${T.border}` }}>
                  {["Q","L*","K*","K*/L*","C*"].map(h=>(
                    <th key={h} style={{ padding:"8px 10px", color:T.muted, textAlign:"right", fontWeight:600 }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {opts.map((o,i)=>(
                  <tr key={i} onMouseEnter={()=>setActiveQ(o.Q)} onMouseLeave={()=>setActiveQ(null)}
                    style={{ background:activeQ===o.Q?"rgba(244,114,182,0.09)":"transparent", cursor:"pointer", transition:"background 0.2s" }}>
                    <td style={{ padding:"7px 10px", color:IQ[i], textAlign:"right", fontWeight:700 }}>{o.Q.toFixed(1)}</td>
                    <td style={{ padding:"7px 10px", color:T.text, textAlign:"right" }}>{o.L.toFixed(3)}</td>
                    <td style={{ padding:"7px 10px", color:T.text, textAlign:"right" }}>{o.K.toFixed(3)}</td>
                    <td style={{ padding:"7px 10px", color:T.green, textAlign:"right", fontWeight:700 }}>{(o.K/o.L).toFixed(3)}</td>
                    <td style={{ padding:"7px 10px", color:T.teal, textAlign:"right" }}>{o.C.toFixed(3)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div style={{ fontSize:"13px", color:T.muted, marginTop:"8px" }}>
              ※ K*/L* 열의 값이 모두 동일 → 확장경로가 직선임을 확인
            </div>
          </div>
        </div>

        {/* 우: 그래프 + 컨트롤 */}
        <div style={{ display:"flex", flexDirection:"column", gap:"1.4rem" }}>

          <div style={{ background:T.surface, border:`1px solid ${T.border}`, borderRadius:"14px", padding:"1.5rem" }}>
            <div style={{ fontSize:"16px", fontWeight:700, color:T.green, marginBottom:"6px" }}>📈 그래프적 풀이</div>
            <div style={{ fontSize:"13px", color:T.muted, marginBottom:"14px", lineHeight:"1.7" }}>
              슬라이더로 w, r을 바꾸면 확장경로 기울기가 변합니다. 먼저 그래프로 결론을 확인하고, 좌측 수식으로 이유를 확인하세요.
            </div>
            <div style={{ display:"flex", flexWrap:"wrap", gap:"12px", marginBottom:"14px" }}>
              {[
                {color:IQ[2], label:"등량곡선 (Isoquant)", dash:false},
                {color:T.teal, label:"등비용선 (Isocost)", dash:true},
                {color:T.green, label:"확장경로", dash:false},
                {color:T.pink, label:"최적점", dot:true},
              ].map(item=>(
                <div key={item.label} style={{ display:"flex", alignItems:"center", gap:"6px" }}>
                  {item.dot
                    ? <div style={{ width:"10px", height:"10px", borderRadius:"50%", background:item.color }}/>
                    : <svg width="24" height="10"><line x1="0" y1="5" x2="24" y2="5" stroke={item.color} strokeWidth="2.5" strokeDasharray={item.dash?"5,3":"none"}/></svg>
                  }
                  <span style={{ fontSize:"13px", color:T.muted }}>{item.label}</span>
                </div>
              ))}
            </div>

            <svg width="100%" viewBox={`0 0 ${SVG_W} ${SVG_H}`}>
              <defs>
                <marker id="arr" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
                  <path d="M0,0 L0,6 L8,3 z" fill={T.axis}/>
                </marker>
              </defs>
              <g transform={`translate(${mg.left},${mg.top})`}>
                {ticks.map(v=>(
                  <g key={v}>
                    <line x1={toX(v)} y1={0} x2={toX(v)} y2={gH} stroke={T.grid}/>
                    <line x1={0} y1={toY(v)} x2={gW} y2={toY(v)} stroke={T.grid}/>
                  </g>
                ))}
                {opts.map((o,i)=>(
                  <path key={`ic${i}`} d={isocostPath(o.C)} stroke={T.teal} strokeWidth={activeQ===o.Q?2.5:1.5} strokeDasharray="6,4" fill="none"
                    opacity={activeQ===null||activeQ===o.Q?0.75:0.2} style={{transition:"opacity 0.25s"}}/>
                ))}
                {QLEVELS.map((Q,i)=>(
                  <path key={`iq${i}`} d={isoquantPath(Q)} stroke={IQ[i]} strokeWidth={activeQ===Q?3:2} fill="none"
                    opacity={activeQ===null||activeQ===Q?1:0.25} style={{transition:"all 0.25s"}}/>
                ))}
                <line x1={toX(0)} y1={toY(0)} x2={toX(epEndL)} y2={toY(epEndK)} stroke={T.green} strokeWidth="3" strokeLinecap="round"/>
                <text x={toX(epEndL*0.58)+9} y={toY(epEndK*0.58)-9} fill={T.green} fontSize="14" fontFamily="Georgia" fontStyle="italic">확장경로</text>
                {opts.map((o,i)=>{
                  const cx=toX(o.L), cy=toY(o.K), isAct=activeQ===o.Q, tip=cx>SVG_W*0.55;
                  return(
                    <g key={`op${i}`} style={{cursor:"pointer"}} opacity={activeQ===null||isAct?1:0.25}
                      onMouseEnter={()=>setActiveQ(o.Q)} onMouseLeave={()=>setActiveQ(null)}>
                      <circle cx={cx} cy={cy} r={isAct?11:6} fill={T.pink} opacity={0.25}/>
                      <circle cx={cx} cy={cy} r={isAct?6:4} fill={T.pink}/>
                      {isAct&&(
                        <g>
                          <rect x={tip?cx-150:cx+9} y={cy-52} width={142} height={56} rx="6"
                            fill={T.bg} stroke={T.pink} strokeWidth="1" opacity="0.97"/>
                          <text x={(tip?cx-150:cx+9)+9} y={cy-34} fill={T.pink} fontSize="13" fontFamily="monospace">
                            Q={o.Q.toFixed(1)}  K/L={epSlope.toFixed(3)}
                          </text>
                          <text x={(tip?cx-150:cx+9)+9} y={cy-19} fill="#d1d5db" fontSize="13" fontFamily="monospace">
                            L*={o.L.toFixed(2)},  K*={o.K.toFixed(2)}
                          </text>
                          <text x={(tip?cx-150:cx+9)+9} y={cy-4} fill={T.teal} fontSize="13" fontFamily="monospace">
                            C*={o.C.toFixed(2)}
                          </text>
                        </g>
                      )}
                    </g>
                  );
                })}
                {QLEVELS.map((Q,i)=>{
                  const l=0.45, k=Math.pow(Q/(A*Math.pow(l,alpha)),1/beta);
                  if(k>Kmax*0.95||!isFinite(k)) return null;
                  return <text key={`ql${i}`} x={toX(l)-22} y={toY(k)+5} fill={IQ[i]} fontSize="14" fontFamily="monospace" fontWeight="700">Q{i+1}</text>;
                })}
                <line x1={0} y1={gH} x2={gW+10} y2={gH} stroke={T.axis} strokeWidth="1.5" markerEnd="url(#arr)"/>
                <line x1={0} y1={gH} x2={0} y2={-10} stroke={T.axis} strokeWidth="1.5" markerEnd="url(#arr)"/>
                {ticks.filter(v=>v>0).map(v=>(
                  <g key={v}>
                    <line x1={toX(v)} y1={gH} x2={toX(v)} y2={gH+5} stroke={T.axis}/>
                    <text x={toX(v)} y={gH+19} textAnchor="middle" fill={T.muted} fontSize="14" fontFamily="monospace">{v}</text>
                    <line x1={0} y1={toY(v)} x2={-5} y2={toY(v)} stroke={T.axis}/>
                    <text x={-10} y={toY(v)+5} textAnchor="end" fill={T.muted} fontSize="14" fontFamily="monospace">{v}</text>
                  </g>
                ))}
                <text x={gW+16} y={gH+5} fill={T.text} fontSize="17" fontFamily="Georgia" fontStyle="italic">L</text>
                <text x={-7} y={-16} fill={T.text} fontSize="17" fontFamily="Georgia" fontStyle="italic">K</text>
                <text x={gW/2} y={gH+43} textAnchor="middle" fill={T.muted} fontSize="14">노동 (Labor)</text>
                <text x={-43} y={gH/2} textAnchor="middle" fill={T.muted} fontSize="14" transform={`rotate(-90,-43,${gH/2})`}>자본 (Capital)</text>
              </g>
            </svg>
          </div>

          {/* 파라미터 */}
          <div style={{ background:T.surface, border:`1px solid ${T.border}`, borderRadius:"14px", padding:"1.5rem" }}>
            <div style={{ fontSize:"16px", fontWeight:700, color:T.purple, marginBottom:"6px" }}>⚙️ 파라미터 조정</div>
            <div style={{ fontSize:"13px", color:T.muted, marginBottom:"14px" }}>슬라이더를 움직이면 그래프와 수식이 실시간으로 바뀝니다.</div>
            <div className="rtw-params-grid">
              <Slider label="노동 산출탄력성" sym="α" value={alpha} min={0.1} max={0.9} step={0.05} onChange={setAlpha} color={T.yellow}/>
              <Slider label="자본 산출탄력성" sym="β" value={beta}  min={0.1} max={0.9} step={0.05} onChange={setBeta}  color={T.purple}/>
              <Slider label="임금 (Wage)"     sym="w" value={w}     min={0.5} max={6}   step={0.25} onChange={setW}     color={T.blue}/>
              <Slider label="자본임대료"       sym="r" value={r}     min={0.5} max={6}   step={0.25} onChange={setR}     color={T.green}/>
              <Slider label="총요소생산성"     sym="A" value={A}     min={0.2} max={3}   step={0.1}  onChange={setA}     color={T.orange}/>
            </div>
            <div style={{ marginTop:"14px", background:`${T.green}09`, border:`1px solid ${T.green}30`, borderRadius:"10px", padding:"12px 16px", display:"flex", gap:"18px", flexWrap:"wrap", alignItems:"center" }}>
              <div>
                <div style={{ fontSize:"13px", color:T.muted, marginBottom:"3px" }}>확장경로 기울기 (K/L 최적비율)</div>
                <span style={{ fontFamily:"monospace", fontSize:"17px", color:T.green, fontWeight:700 }}>K/L = βw/αr = {epSlope.toFixed(4)}</span>
              </div>
              <div>
                <div style={{ fontSize:"13px", color:T.muted, marginBottom:"3px" }}>규모수익</div>
                <span style={{ fontSize:"14px", color:T.orange, fontFamily:"monospace" }}>{crsLabel} (α+β={( alpha+beta).toFixed(2)})</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 하단 카드 */}
      <div className="rtw-bottom3">
        <CardRow icon="📌" color={T.green} title="확장경로의 특성"
          body="콥-더글라스 생산함수의 확장경로는 항상 원점을 지나는 직선입니다. 생산량이 몇 배가 되어도 최적 K/L 비율은 항상 동일하게 유지됩니다."/>
        <CardRow icon="⚖️" color={T.blue} title="비용 최소화 조건"
          body="최적점에서 등량곡선의 기울기(MRTS)와 등비용선의 기울기(w/r)가 일치합니다. 그래프에서는 두 곡선이 딱 접하는 지점입니다."/>
        <CardRow icon="📊" color={T.pink} title="확장경로 = 장기비용 최소화 궤적"
          body="확장경로는 각 생산량 수준에서 비용을 최소화하는 투입 조합의 집합입니다. 기업의 장기 생산 계획과 비용 구조의 기초가 됩니다."/>
      </div>

      <div style={{ textAlign:"center", marginTop:"2.5rem", fontSize:"12px", color:T.faint }}>
        Expansion Path · Cobb-Douglas · Isocost Analysis · Microeconomics
      </div>
    </div>
  );
}
