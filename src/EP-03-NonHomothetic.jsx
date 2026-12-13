import { useState, useMemo, useCallback } from "react";

// ─── 공통 수치 솔버 ───────────────────────────────────────────────────────────
function solveKNum(Qfn, L, q, p, K0 = 1.5) {
  if (L <= 0 || q <= 0) return NaN;
  let K = Math.max(0.02, K0);
  for (let i = 0; i < 150; i++) {
    const fv = Qfn(L, K, p) - q;
    if (!isFinite(fv)) { K *= 0.5; continue; }
    const h = K * 1e-5 + 1e-8;
    const df = (Qfn(L, K + h, p) - Qfn(L, K - h, p)) / (2 * h);
    if (Math.abs(df) < 1e-14) break;
    const raw = -fv / df;
    const step = Math.sign(raw) * Math.min(Math.abs(raw), K * 0.75);
    K = Math.max(0.005, K + step);
    if (Math.abs(step) < 1e-10) break;
  }
  return (K > 0 && K < 10 && isFinite(K)) ? K : NaN;
}

// MRTS=w/r AND Q=q 연립 2변수 뉴턴
function solve2D(Qfn, MRTSfn, q, wr, p, L0, K0, Lmax, Kmax) {
  let L = Math.max(0.05, L0), K = Math.max(0.05, K0);
  for (let iter = 0; iter < 200; iter++) {
    const f1 = MRTSfn(L, K, p) - wr;
    const f2 = Qfn(L, K, p) - q;
    if (!isFinite(f1) || !isFinite(f2)) break;
    if (Math.abs(f1) < 1e-9 && Math.abs(f2) < 1e-9) break;
    const hL = L * 1e-5 + 1e-8, hK = K * 1e-5 + 1e-8;
    const J11 = (MRTSfn(L+hL,K,p) - MRTSfn(L-hL,K,p)) / (2*hL);
    const J12 = (MRTSfn(L,K+hK,p) - MRTSfn(L,K-hK,p)) / (2*hK);
    const J21 = (Qfn(L+hL,K,p) - Qfn(L-hL,K,p)) / (2*hL);
    const J22 = (Qfn(L,K+hK,p) - Qfn(L,K-hK,p)) / (2*hK);
    const det = J11*J22 - J12*J21;
    if (Math.abs(det) < 1e-14) break;
    const dL = -(J22*f1 - J12*f2) / det;
    const dK = -(-J21*f1 + J11*f2) / det;
    const sc = Math.min(1, 0.6 / (Math.abs(dL)/(L+1e-9) + Math.abs(dK)/(K+1e-9) + 1e-9));
    L = Math.max(0.005, L + dL*sc);
    K = Math.max(0.005, K + dK*sc);
    if (L >= Lmax || K >= Kmax) break;
  }
  return [L, K];
}

// ─── 생산함수 정의 (진짜 비동조 3종) ─────────────────────────────────────────
//
// [핵심 원리] 동조성 조건: MRTS(tL, tK) = MRTS(L, K) for all t > 0
// 아래 세 함수는 모두 이 조건을 위반함
//
const F_DEFS = [
  {
    // ① Q = L^α + K^β  (α ≠ β)
    // MRTS = α·L^(α-1) / (β·K^(β-1))
    // 방사선 따라: MRTS(tL,tK) = α·(tL)^(α-1)/(β·(tK)^(β-1))
    //            = t^(α-β) · [α·L^(α-1)/(β·K^(β-1))]  ← α≠β이면 t 남음 → 비동조
    // 확장경로 해석해: K = [α·L^(α-1)/(β·wr)]^(1/(β-1))
    id: "asym_power",
    name: "비대칭 멱함수형",
    formula: "Q = L^α + K^β  (α ≠ β)",
    latex:   "Q = Lα + Kβ  (α ≠ β)",
    color: "#f97316",
    params: { alpha: 0.7, beta: 0.35 },
    paramDefs: [
      { key: "alpha", sym: "α", label: "노동 지수", min: 0.3, max: 0.95, step: 0.05 },
      { key: "beta",  sym: "β", label: "자본 지수", min: 0.1, max: 0.7,  step: 0.05 },
    ],
    Q: (L, K, p) => {
      if (L<=0||K<=0) return 0;
      return Math.pow(L, p.alpha) + Math.pow(K, p.beta);
    },
    MRTS: (L, K, p) => {
      if (L<=0||K<=0) return Infinity;
      const MPL = p.alpha * Math.pow(L, p.alpha - 1);
      const MPK = p.beta  * Math.pow(K, p.beta  - 1);
      return MPK > 1e-12 ? MPL / MPK : Infinity;
    },
    // 해석적 solveK: K^β = q - L^α → K = (q - L^α)^(1/β)
    solveK: (L, q, p) => {
      const rem = q - Math.pow(Math.max(0, L), p.alpha);
      return rem > 0 ? Math.pow(rem, 1 / p.beta) : NaN;
    },
    // 확장경로 해석해: MRTS=wr → K=[α·L^(α-1)/(β·wr)]^(1/(β-1))
    epK: (L, wr, p) => {
      const val = p.alpha * Math.pow(L, p.alpha-1) / (p.beta * wr);
      return val > 0 ? Math.pow(val, 1/(p.beta-1)) : NaN;
    },
    notHomotheticProof: "MRTS(tL,tK) = t^(α−β)·MRTS(L,K)  →  α≠β이면 t가 소거되지 않음",
    epNote: "K/L 비율이 L 증가에 따라 단조 변화 (α>β이면 감소, α<β이면 증가)",
    qLevels: [0.8, 1.4, 2.0, 2.8, 3.6],
  },
  {
    // ② 트랜스로그: ln Q = α·lnL + β·lnK + γ·lnL·lnK
    // MRTS = [(α + γ·lnK)·K] / [(β + γ·lnL)·L]
    // 방사선: MRTS(tL,tK) → lnL→lnL+lnt, lnK→lnK+lnt
    //   분자: (α + γ·(lnK+lnt))·tK
    //   분모: (β + γ·(lnL+lnt))·tL
    //   t 약분 후: γ·lnt 항이 남음 → 비동조
    // solveK 해석해: lnK·(β+γ·lnL) = lnQ - α·lnL → lnK = (lnQ-α·lnL)/(β+γ·lnL)
    id: "translog",
    name: "트랜스로그형",
    formula: "ln Q = α·lnL + β·lnK + γ·(lnL)(lnK)",
    latex:   "ln Q = α·lnL + β·lnK + γ·lnL·lnK",
    color: "#8b5cf6",
    params: { alpha: 0.4, beta: 0.4, gamma: 0.15 },
    paramDefs: [
      { key: "alpha", sym: "α", label: "노동 탄력성",  min: 0.2, max: 0.8,  step: 0.05 },
      { key: "beta",  sym: "β", label: "자본 탄력성",  min: 0.2, max: 0.8,  step: 0.05 },
      { key: "gamma", sym: "γ", label: "교차항 계수",  min: -0.15, max: 0.25, step: 0.025 },
    ],
    Q: (L, K, p) => {
      if (L<=0||K<=0) return 0;
      const lnL=Math.log(L), lnK=Math.log(K);
      return Math.exp(p.alpha*lnL + p.beta*lnK + p.gamma*lnL*lnK);
    },
    MRTS: (L, K, p) => {
      if (L<=0||K<=0) return Infinity;
      const lnL=Math.log(L), lnK=Math.log(K);
      const el = p.alpha + p.gamma*lnK;   // ∂lnQ/∂lnL
      const ek = p.beta  + p.gamma*lnL;   // ∂lnQ/∂lnK
      if (el<=0||ek<=0) return Infinity;
      return (el * K) / (ek * L);
    },
    // ★ 해석적 solveK: lnK = (lnQ - α·lnL) / (β + γ·lnL)
    solveK: (L, q, p) => {
      if (L<=0||q<=0) return NaN;
      const lnL=Math.log(L), lnQ=Math.log(q);
      const denom = p.beta + p.gamma * lnL;
      if (Math.abs(denom) < 1e-10) return NaN;
      const lnK = (lnQ - p.alpha * lnL) / denom;
      const K = Math.exp(lnK);
      return isFinite(K) && K > 0 ? K : NaN;
    },
    notHomotheticProof: "MRTS(tL,tK)에서 lnt 항이 남음: (α+γ(lnK+lnt))/(β+γ(lnL+lnt)) ≠ MRTS(L,K)",
    epNote: "γ>0이면 Q 증가 시 K/L 감소 (노동편향), γ<0이면 K/L 증가 (자본편향)",
    qLevels: [0.5, 1.0, 1.8, 2.8, 4.0],
  },
  {
    // ③ 스톤-게리: Q = (L−L₀)^α·(K−K₀)^β
    // MRTS = α(K−K₀)/[β(L−L₀)]
    // 방사선 (tL,tK): MRTS = α(tK−K₀)/[β(tL−L₀)] ≠ t·α(K−K₀)/[β(L−L₀)] → 비동조
    // 확장경로: MRTS=wr → K = (βwr/α)·(L−L₀)·(α/(βwr)) + K₀
    //         → K − K₀ = (αwr/β... 아니고:
    //         α(K−K₀)/[β(L−L₀)] = wr → K−K₀ = (βwr/α)·(L−L₀) ... 틀림
    //         실제: = (βwr·(L−L₀))/α × (1/wr) × wr
    //         MRTS = α(K−K₀)/[β(L−L₀)] = w/r
    //         → K−K₀ = (βw)/(αr) · (L−L₀)
    //         → K = (βw/αr)·(L−L₀) + K₀  [원점이 (L₀,K₀)로 이동한 직선]
    id: "stone_geary",
    name: "스톤-게리형",
    formula: "Q = (L−L₀)^α·(K−K₀)^β",
    latex:   "Q = (L−L₀)α·(K−K₀)β",
    color: "#ec4899",
    params: { alpha: 0.5, beta: 0.5, L0: 0.5, K0: 0.4 },
    paramDefs: [
      { key: "alpha", sym: "α", label: "노동 탄력성",    min: 0.1, max: 0.9, step: 0.05 },
      { key: "beta",  sym: "β", label: "자본 탄력성",    min: 0.1, max: 0.9, step: 0.05 },
      { key: "L0",   sym: "L₀", label: "노동 최소 필요량", min: 0.0, max: 1.5, step: 0.1 },
      { key: "K0",   sym: "K₀", label: "자본 최소 필요량", min: 0.0, max: 1.5, step: 0.1 },
    ],
    Q: (L, K, p) => {
      const la=L-p.L0, ka=K-p.K0;
      return (la>0&&ka>0) ? Math.pow(la,p.alpha)*Math.pow(ka,p.beta) : 0;
    },
    MRTS: (L, K, p) => {
      const la=L-p.L0, ka=K-p.K0;
      return (la>0&&ka>0) ? (p.alpha*ka)/(p.beta*la) : Infinity;
    },
    // 해석적 solveK: K−K₀ = (Q/(L−L₀)^α)^(1/β)
    solveK: (L, q, p) => {
      const la = L - p.L0;
      if (la<=0||q<=0) return NaN;
      return Math.pow(q / Math.pow(la, p.alpha), 1/p.beta) + p.K0;
    },
    notHomotheticProof: "MRTS = α(K−K₀)/[β(L−L₀)] → 방사선(tL,tK)에서 분자분모 비대칭 이동 → 변화",
    epNote: "확장경로: K=(βw/αr)·(L−L₀)+K₀  — 원점 아닌 (L₀,K₀)에서 출발하는 직선",
    qLevels: [0.5, 1.2, 2.2, 3.5, 5.0],
  },
];

// ─── 최적점: 등량곡선 스캔 → 2변수 뉴턴 ──────────────────────────────────────
function computeOptima(fDef, params, w, r, Lmax, Kmax) {
  const wr = w / r;
  return fDef.qLevels.map(q => {
    // 1단계: 등량곡선 Q=q 위를 L 격자로 스캔, MRTS≈wr인 점을 시드로
    let seedL=NaN, seedK=NaN, seedErr=Infinity;
    for (let L=0.08; L<=Lmax-0.1; L+=0.08) {
      const K = fDef.solveK(L, q, params);
      if (!isFinite(K)||K<=0||K>=Kmax) continue;
      const m = fDef.MRTS(L, K, params);
      if (!isFinite(m)) continue;
      const err = Math.abs(m - wr);
      if (err < seedErr) { seedErr=err; seedL=L; seedK=K; }
    }
    if (!isFinite(seedL)) return { q, L:0, K:0, C:0 };

    // 2단계: 2변수 뉴턴
    const [L, K] = solve2D(fDef.Q, fDef.MRTS, q, wr, params, seedL, seedK, Lmax, Kmax);

    // 수렴 검증
    if (Math.abs(fDef.MRTS(L,K,params)-wr)>0.05 ||
        Math.abs(fDef.Q(L,K,params)-q)>0.05 ||
        L<=0.01||K<=0.01||L>=Lmax||K>=Kmax)
      return { q, L:0, K:0, C:0 };

    return { q, L, K, C: w*L+r*K };
  });
}

// ─── 확장경로: MRTS(L,K)=w/r 만족하는 K를 L 격자로 추적 ──────────────────────
function computeEP(fDef, params, w, r, Lmax, Kmax) {
  const wr = w / r;
  const pts = [];
  let Kprev = null;
  for (let L=0.08; L<=Lmax; L+=0.06) {
    let K = Math.max(0.02, Kprev !== null ? Kprev : 1.0);
    for (let i=0; i<150; i++) {
      const m = fDef.MRTS(L, K, params);
      if (!isFinite(m)) { K*=0.8; continue; }
      const hK = K*1e-5+1e-8;
      const dm = (fDef.MRTS(L,K+hK,params)-fDef.MRTS(L,K-hK,params))/(2*hK);
      if (Math.abs(dm)<1e-14) break;
      const step = -(m-wr)/dm;
      K = Math.max(0.005, K + Math.sign(step)*Math.min(Math.abs(step),K*0.7));
      if (Math.abs(step)<1e-9) break;
    }
    if (K>0&&K<Kmax&&isFinite(K)&&fDef.Q(L,K,params)>0)
      { pts.push([L,K]); Kprev=K; }
  }
  return pts;
}

// ─── 색상 ─────────────────────────────────────────────────────────────────────
const C = {
  bg:"#0a0f14", surface:"#111820", border:"#1e2d3d",
  text:"#e8eef4", muted:"#6a8299", faint:"#3a5068",
  green:"#34d399", blue:"#60a5fa", purple:"#a78bfa",
  orange:"#fb923c", pink:"#f472b6", yellow:"#fbbf24",
  teal:"#2dd4bf",
  epColor:"#fbbf24", epRef:"#22d3ee", warn:"#f87171",
  axis:"#2a3f52", grid:"rgba(42,63,82,0.45)",
};
const ICOLS=["#fbbf24","#fb923c","#f472b6","#a78bfa","#34d399"];

// ─── 서브 컴포넌트 ─────────────────────────────────────────────────────────────
function Slab({label,value,color="#38bdf8"}){
  return(
    <div style={{display:"flex",flexDirection:"column",alignItems:"center",padding:"8px 16px",background:`${color}0a`,border:`1px solid ${color}30`,borderRadius:"8px"}}>
      <span style={{fontSize:"17px",fontWeight:700,color,fontFamily:"monospace"}}>{value}</span>
      <span style={{fontSize:"13px",color:C.muted,marginTop:"3px",whiteSpace:"nowrap"}}>{label}</span>
    </div>
  );
}
function Slider({label,sym,value,min,max,step,onChange,color="#38bdf8"}){
  return(
    <div style={{marginBottom:"10px"}}>
      <div style={{display:"flex",justifyContent:"space-between",marginBottom:"3px"}}>
        <span style={{fontSize:"14px",color:C.muted,fontFamily:"monospace"}}>{sym} — {label}</span>
        <span style={{fontSize:"15px",color,fontWeight:700,fontFamily:"monospace"}}>{value.toFixed(2)}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value}
        onChange={e=>onChange(parseFloat(e.target.value))}
        style={{width:"100%",accentColor:color,cursor:"pointer"}}/>
    </div>
  );
}
function ProofBox({children,color=C.text,highlight}){
  return(
    <div style={{background:highlight?`${color}08`:"rgba(255,255,255,0.015)",border:`1px solid ${highlight?color+"40":C.border}`,borderLeft:`3px solid ${highlight?color:C.border}`,borderRadius:"0 8px 8px 0",padding:"10px 14px",fontFamily:"monospace",fontSize:"14px",lineHeight:"1.9",color:highlight?color:C.text,marginBottom:"8px"}}>
      {children}
    </div>
  );
}
function Tag({children,color}){
  return(
    <span style={{display:"inline-block",padding:"3px 10px",background:`${color}18`,border:`1px solid ${color}44`,borderRadius:"99px",fontSize:"13px",color,fontFamily:"monospace",letterSpacing:"0.04em",marginRight:"4px"}}>
      {children}
    </span>
  );
}
function SecTitle({icon,title,color="#38bdf8"}){
  return(
    <div style={{display:"flex",alignItems:"center",gap:"8px",marginBottom:"12px"}}>
      <span>{icon}</span>
      <span style={{fontSize:"15px",fontWeight:700,color,letterSpacing:"0.03em"}}>{title}</span>
    </div>
  );
}

// ─── 메인 컴포넌트 ────────────────────────────────────────────────────────────
export default function NonHomotheticEP() {
  const [selF, setSelF] = useState("asym_power");
  const [w, setW] = useState(2.0);
  const [r, setR] = useState(3.0);
  const [extra, setExtra] = useState({});
  const [hover, setHover] = useState(null);

  const fDef = F_DEFS.find(f=>f.id===selF);
  const params = useMemo(()=>({...fDef.params,...(extra[selF]||{})}), [fDef,extra,selF]);
  const setP = useCallback((k,v)=>setExtra(prev=>({...prev,[selF]:{...(prev[selF]||{}),[k]:v}})),[selF]);

  const SVG_W=370, SVG_H=340;
  const mg={top:20,right:18,bottom:46,left:50};
  const gW=SVG_W-mg.left-mg.right, gH=SVG_H-mg.top-mg.bottom;
  const Lmax=8, Kmax=8;
  const toX=l=>(l/Lmax)*gW, toY=k=>gH-(k/Kmax)*gH;
  const ticks=[0,2,4,6,8];

  const isoquantPath = useCallback((q)=>{
    if(q<=0) return "";
    // 연속 세그먼트 수집: 인접 점 사이 K 비율이 4배 초과하면 새 세그먼트 시작
    const segments=[], cur=[];
    let prevK=null;
    for(let L=0.05;L<=Lmax;L+=0.05){
      const K=fDef.solveK(L,q,params);
      if(!isFinite(K)||K<=0||K>Kmax){ prevK=null; if(cur.length>=2) segments.push([...cur]); cur.length=0; continue; }
      if(prevK!==null && (K/prevK>5 || prevK/K>5)){ if(cur.length>=2) segments.push([...cur]); cur.length=0; }
      cur.push([toX(L),toY(K)]);
      prevK=K;
    }
    if(cur.length>=2) segments.push([...cur]);
    // 각 세그먼트를 독립 경로로 연결
    return segments.map(seg=>seg.map((p,i)=>`${i===0?"M":"L"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ")).join(" ");
  },[fDef,params]);

  const isocostPath = useCallback((Cv)=>{
    if(!Cv||Cv<=0) return "";
    const lMax=Math.min(Cv/w,Lmax), k0=Math.min(Cv/r,Kmax);
    const l0=Math.max(0,(Cv-r*Kmax)/w);
    return `M${toX(l0).toFixed(1)},${toY(k0).toFixed(1)} L${toX(lMax).toFixed(1)},${toY(Math.max(0,(Cv-w*lMax)/r)).toFixed(1)}`;
  },[w,r]);

  const epPts = useMemo(()=>computeEP(fDef,params,w,r,Lmax,Kmax),[fDef,params,w,r]);
  const epPath = useMemo(()=>{
    if(epPts.length<2) return "";
    return epPts.map(([L,K],i)=>`${i===0?"M":"L"}${toX(L).toFixed(1)},${toY(K).toFixed(1)}`).join(" ");
  },[epPts]);

  const refSlope=w/r, refEndL=Math.min(Lmax,Kmax/refSlope), refEndK=refSlope*refEndL;

  const optima=useMemo(()=>computeOptima(fDef,params,w,r,Lmax,Kmax),[fDef,params,w,r]);
  const klRatios=optima.filter(o=>o.L>0).map(o=>(o.K/o.L).toFixed(3));
  const klVaries=klRatios.length>1&&new Set(klRatios).size>1;

  return(
    <div className="rtw-root" style={{fontFamily:"Georgia,serif",background:C.bg,minHeight:"100vh",color:C.text,padding:"2rem",boxSizing:"border-box"}}>
      <style>{`
        .rtw-grid3 { display:grid; grid-template-columns:repeat(3,1fr); gap:1rem; }
        .rtw-grid-ep { display:grid; grid-template-columns:1fr 380px; gap:1.4rem; max-width:1280px; margin:0 auto; }
        .rtw-cmp2 { display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-top:12px; }
        .rtw-cmp3 { display:grid; grid-template-columns:1fr 1fr 1fr; gap:6px; margin-bottom:7px; align-items:start; }
        .rtw-cmp3-label { display:grid; grid-template-columns:1fr 1fr 1fr; gap:6px; margin-top:4px; }
        .rtw-bottom3 { display:grid; grid-template-columns:repeat(3,1fr); gap:1rem; max-width:1280px; margin:2rem auto 0; }

        @container (max-width:900px){
          .rtw-grid-ep { grid-template-columns:1fr; gap:1.2rem; }
          .rtw-grid3, .rtw-bottom3 { grid-template-columns:1fr; gap:1rem; }
          .rtw-root { padding:1.2rem !important; }
        }
        @container (max-width:600px){
          .rtw-root { padding:0.8rem !important; }
          .rtw-cmp2 { grid-template-columns:1fr; }
        }
      `}</style>

      {/* 헤더 */}
      <div style={{textAlign:"center",marginBottom:"2rem"}}>
        <div style={{display:"inline-flex",gap:"10px",alignItems:"center",background:"rgba(248,113,113,0.06)",border:"1px solid rgba(248,113,113,0.28)",borderRadius:"8px",padding:"4px 16px",marginBottom:"14px"}}>
          <span style={{fontSize:"13px",letterSpacing:"0.15em",color:"#f87171",fontFamily:"monospace"}}>비동조함수 NON-HOMOTHETIC</span>
          <span style={{color:"#374151"}}>≠</span>
          <span style={{fontSize:"13px",letterSpacing:"0.15em",color:"#94a3b8",fontFamily:"monospace"}}>동조함수 HOMOTHETIC</span>
        </div>
        <h1 style={{fontSize:"clamp(24px,2.8vw,32px)",fontWeight:700,margin:"0 0 8px",background:"linear-gradient(90deg,#fde68a,#f87171,#c084fc)",WebkitBackgroundClip:"text",WebkitTextFillColor:"transparent"}}>
          비동조함수의 확장경로 (Non-Homothetic Expansion Path)
        </h1>
        <p style={{color:C.muted,fontSize:"14px",margin:0}}>
          MRTS가 방사선을 따라 일정하지 않으면 확장경로는 원점 직선이 아닌 곡선이 됩니다
        </p>
      </div>

      {/* 현실 사례 배너 */}
      <div style={{maxWidth:"1280px",margin:"0 auto 1.4rem",background:"rgba(248,113,113,0.05)",border:"1px solid rgba(248,113,113,0.2)",borderRadius:"12px",padding:"14px 20px",fontSize:"14px",color:C.muted,lineHeight:"1.8"}}>
        <span style={{color:C.warn,fontWeight:700}}>🏭 현실 사례</span>{" "}
        저소득 국가 기업은 노동집약적으로, 고소득 국가 기업은 자본집약적으로 생산합니다.
        같은 기업도 규모가 커질수록 <span style={{color:C.epColor,fontWeight:700}}>K/L 비율이 달라지는 것</span>이 비동조함수의 핵심입니다.
        이를 <strong>편향적 기술진보</strong> 또는 <strong>소득효과에 의한 요소 수요 편향</strong>이라 합니다.
      </div>

      {/* 핵심 정리 */}
      <div style={{maxWidth:"1280px",margin:"0 auto 1.5rem",background:"linear-gradient(135deg,rgba(248,113,113,0.05),rgba(168,85,247,0.05))",border:"1px solid rgba(248,113,113,0.22)",borderRadius:"14px",padding:"1.2rem 1.5rem"}}>
        <SecTitle icon="📌" title="핵심 정리: 동조성 조건과 확장경로의 관계" color="#f87171"/>
        <div className="rtw-grid3">
          {[
            {step:"① 동조함수 조건",color:"#94a3b8",body:<>f(L,K) = g(h(L,K))<br/><span style={{color:"#94a3b8"}}>h: 동차함수, g: 단조증가</span><br/><span style={{color:C.muted,fontSize:"13px"}}>→ MRTS 방사선 따라 불변<br/>→ 확장경로 원점 직선</span></>},
            {step:"② 비동조의 MRTS",color:"#f87171",body:<><span style={{color:"#f87171"}}>MRTS(tL,tK) ≠ MRTS(L,K)</span><br/>방사선 확대 시 MRTS 변화<br/><span style={{color:C.muted,fontSize:"13px"}}>→ 비용최소 K/L이 Q마다 다름<br/>→ 확장경로 곡선</span></>},
            {step:"③ 비용최소화 조건",color:C.epColor,body:<>항상 성립: <span style={{color:C.epColor,fontWeight:700}}>MRTS = w/r</span><br/>But MRTS 자체가 방사선 따라<br/>변하므로 K/L이 규모 의존<br/><span style={{color:C.muted,fontSize:"13px"}}>→ 확장경로 = 곡선 또는 비원점 직선</span></>},
          ].map(item=>(
            <div key={item.step}>
              <div style={{fontSize:"13px",color:item.color,fontWeight:700,marginBottom:"8px"}}>{item.step}</div>
              <ProofBox highlight color={item.color}>{item.body}</ProofBox>
            </div>
          ))}
        </div>
      </div>

      {/* 메인 */}
      <div className="rtw-grid-ep">

        {/* 좌측: 그래프 + 테이블 */}
        <div style={{display:"flex",flexDirection:"column",gap:"1rem"}}>

          <div style={{background:C.surface,border:`1px solid ${C.border}`,borderTop:`3px solid ${fDef.color}`,borderRadius:"12px",padding:"16px"}}>
            <div style={{display:"flex",alignItems:"center",gap:"8px",marginBottom:"4px",flexWrap:"wrap"}}>
              <span style={{fontSize:"14px",fontWeight:700,color:fDef.color}}>{fDef.name}</span>
              <Tag color={fDef.color}>비동조함수</Tag>
              <Tag color={C.warn}>확장경로 곡선</Tag>
            </div>
            <div style={{fontSize:"13px",color:C.muted,fontFamily:"monospace",marginBottom:"10px"}}>{fDef.latex}</div>

            {klVaries&&(
              <div style={{display:"flex",gap:"8px",alignItems:"center",background:"rgba(251,191,36,0.07)",border:"1px solid rgba(251,191,36,0.3)",borderRadius:"8px",padding:"7px 12px",marginBottom:"10px",fontSize:"13px"}}>
                <span>⚠️</span>
                <span style={{color:"#fbbf24"}}>K*/L* 변화 감지: [{klRatios.join(", ")}] — 비동조성 확인됨</span>
              </div>
            )}

            <svg width="100%" viewBox={`0 0 ${SVG_W} ${SVG_H}`}>
              <g transform={`translate(${mg.left},${mg.top})`}>
                {ticks.map(v=>(
                  <g key={v}>
                    <line x1={toX(v)} y1={0} x2={toX(v)} y2={gH} stroke={C.grid}/>
                    <line x1={0} y1={toY(v)} x2={gW} y2={toY(v)} stroke={C.grid}/>
                  </g>
                ))}
                <line x1={toX(0)} y1={toY(0)} x2={toX(refEndL)} y2={toY(refEndK)} stroke={C.epRef} strokeWidth="1.5" strokeDasharray="7,5" opacity="0.45"/>
                <text x={toX(refEndL*0.42)+10} y={toY(refEndK*0.42)-7} fill={C.epRef} fontSize="15" fontFamily="monospace" opacity="0.7">참조 직선 (동조가정)</text>
                {optima.map((o,i)=>o.L>0&&(
                  <path key={`ic${i}`} d={isocostPath(o.C)} stroke="#0e7490" strokeWidth="1.5" strokeDasharray="5,4" fill="none" opacity={hover===null||hover===i?0.6:0.12} style={{transition:"opacity 0.2s"}}/>
                ))}
                {fDef.qLevels.map((q,i)=>(
                  <path key={`iq${i}`} d={isoquantPath(q)} stroke={ICOLS[i]} strokeWidth={hover===i?3:1.8} fill="none" opacity={hover===null||hover===i?1:0.22} style={{transition:"all 0.2s"}}/>
                ))}
                {epPath&&<path d={epPath} stroke={C.epColor} strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round"/>}
                <text x={toX(Lmax*0.25)+10} y={toY(Kmax*0.48)-10} fill={C.epColor} fontSize="15" fontFamily="Georgia" fontStyle="italic">확장경로</text>
                {optima.map((o,i)=>{
                  if(!o.L||o.L<=0||o.L>Lmax-0.1||o.K>Kmax-0.1) return null;
                  const cx=toX(o.L),cy=toY(o.K),tip=cx>SVG_W*0.55;
                  return(
                    <g key={`op${i}`} style={{cursor:"pointer"}} onMouseEnter={()=>setHover(i)} onMouseLeave={()=>setHover(null)}>
                      <circle cx={cx} cy={cy} r={10} fill={ICOLS[i]} opacity={0.1}/>
                      <circle cx={cx} cy={cy} r={5} fill={ICOLS[i]}/>
                      {hover===i&&(
                        <g>
                          <rect x={tip?cx-148:cx+8} y={cy-54} width={140} height={60} rx="6" fill={C.bg} stroke={ICOLS[i]} strokeWidth="1" opacity="0.97"/>
                          <text x={(tip?cx-148:cx+8)+8} y={cy-39} fill={ICOLS[i]} fontSize="15" fontFamily="monospace">Q = {o.q.toFixed(2)}</text>
                          <text x={(tip?cx-148:cx+8)+8} y={cy-27} fill="#d1d5db" fontSize="15" fontFamily="monospace">L* = {o.L.toFixed(3)},  K* = {o.K.toFixed(3)}</text>
                          <text x={(tip?cx-148:cx+8)+8} y={cy-15} fill={C.epColor} fontSize="15" fontFamily="monospace">K*/L* = {(o.K/o.L).toFixed(3)}  ← 변화!</text>
                          <text x={(tip?cx-148:cx+8)+8} y={cy-3} fill="#9ca3af" fontSize="15" fontFamily="monospace">C* = {o.C.toFixed(2)}</text>
                        </g>
                      )}
                    </g>
                  );
                })}
                {fDef.qLevels.map((q,i)=>{
                  const Ll=0.22, Kl=fDef.solveK(Ll,q,params);
                  if(!isFinite(Kl)||Kl>Kmax*0.97||Kl<0.05) return null;
                  return <text key={`ql${i}`} x={toX(Ll)-18} y={toY(Kl)+4} fill={ICOLS[i]} fontSize="15" fontFamily="monospace" fontWeight="700">Q{i+1}</text>;
                })}
                <line x1={0} y1={gH} x2={gW+10} y2={gH} stroke={C.axis} strokeWidth="1.5"/>
                <line x1={0} y1={gH} x2={0} y2={-10} stroke={C.axis} strokeWidth="1.5"/>
                {ticks.filter(v=>v>0).map(v=>(
                  <g key={v}>
                    <line x1={toX(v)} y1={gH} x2={toX(v)} y2={gH+5} stroke={C.axis}/>
                    <text x={toX(v)} y={gH+16} textAnchor="middle" fill={C.muted} fontSize="15" fontFamily="monospace">{v}</text>
                    <line x1={0} y1={toY(v)} x2={-5} y2={toY(v)} stroke={C.axis}/>
                    <text x={-8} y={toY(v)+4} textAnchor="end" fill={C.muted} fontSize="15" fontFamily="monospace">{v}</text>
                  </g>
                ))}
                <text x={gW+16} y={gH+4} fill="#9ca3af" fontSize="15" fontFamily="Georgia" fontStyle="italic">L</text>
                <text x={-6} y={-16} fill="#9ca3af" fontSize="15" fontFamily="Georgia" fontStyle="italic">K</text>
                <text x={gW/2} y={gH+38} textAnchor="middle" fill={C.muted} fontSize="15">노동 (Labor)</text>
                <text x={-38} y={gH/2} textAnchor="middle" fill={C.muted} fontSize="15" transform={`rotate(-90,-38,${gH/2})`}>자본 (Capital)</text>
              </g>
            </svg>
            <div style={{display:"flex",gap:"16px",marginTop:"8px",flexWrap:"wrap"}}>
              {[{color:C.epColor,label:"비동조 확장경로",dash:false},{color:C.epRef,label:"참조 직선 (동조가정)",dash:true},{color:"#0e7490",label:"등비용선",dash:true}].map(item=>(
                <div key={item.label} style={{display:"flex",alignItems:"center",gap:"6px"}}>
                  <svg width="24" height="10"><line x1="0" y1="5" x2="24" y2="5" stroke={item.color} strokeWidth="2" strokeDasharray={item.dash?"5,3":"none"}/></svg>
                  <span style={{fontSize:"13px",color:C.muted}}>{item.label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* 테이블 */}
          <div style={{background:C.surface,border:`1px solid ${C.border}`,borderRadius:"12px",padding:"16px"}}>
            <SecTitle icon="📊" title="산출량 수준별 최적 투입 비율" color={fDef.color}/>
            <table style={{width:"100%",borderCollapse:"collapse",fontSize:"14px",fontFamily:"monospace"}}>
              <thead>
                <tr>{["Q 수준","L*","K*","K*/L* 비율","비용 C*","비동조성"].map(h=>(
                  <th key={h} style={{padding:"7px 12px",color:C.muted,textAlign:"right",borderBottom:`1px solid ${C.border}`,fontWeight:600,fontSize:"13px"}}>{h}</th>
                ))}</tr>
              </thead>
              <tbody>
                {optima.map((o,i)=>{
                  const klR=o.L>0?o.K/o.L:null;
                  const prev=i>0&&optima[i-1].L>0?optima[i-1].K/optima[i-1].L:null;
                  const changed=klR&&prev&&Math.abs(klR-prev)>0.005;
                  return(
                    <tr key={i} onMouseEnter={()=>setHover(i)} onMouseLeave={()=>setHover(null)}
                      style={{background:hover===i?`${fDef.color}12`:"transparent",cursor:"pointer",transition:"background 0.15s"}}>
                      <td style={{padding:"6px 11px",color:ICOLS[i],textAlign:"right"}}>{o.q.toFixed(2)}</td>
                      <td style={{padding:"6px 11px",color:C.text,textAlign:"right"}}>{o.L>0?o.L.toFixed(3):"—"}</td>
                      <td style={{padding:"6px 11px",color:C.text,textAlign:"right"}}>{o.K>0?o.K.toFixed(3):"—"}</td>
                      <td style={{padding:"6px 11px",textAlign:"right",color:klR?C.epColor:C.muted,fontWeight:700}}>{klR?klR.toFixed(3):"—"}</td>
                      <td style={{padding:"6px 11px",color:C.muted,textAlign:"right"}}>{o.C>0?o.C.toFixed(2):"—"}</td>
                      <td style={{padding:"6px 11px",textAlign:"right"}}>{changed?<span style={{color:C.warn,fontSize:"13px"}}>↑ K/L 변화</span>:<span style={{color:C.muted,fontSize:"13px"}}>—</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div style={{fontSize:"13px",color:C.muted,marginTop:"10px",lineHeight:"1.6"}}>
              ※ 동조함수라면 K*/L* 비율이 모든 Q에서 동일. 위 값들이 다르면 비동조함수임이 확인됩니다.
            </div>
          </div>
        </div>

        {/* 우측 */}
        <div style={{display:"flex",flexDirection:"column",gap:"1rem"}}>

          <div style={{background:C.surface,border:`1px solid ${C.border}`,borderRadius:"12px",padding:"1.2rem"}}>
            <SecTitle icon="🔧" title="비동조 생산함수 선택" color="#a78bfa"/>
            <div style={{display:"flex",flexDirection:"column",gap:"8px"}}>
              {F_DEFS.map(f=>(
                <button key={f.id} onClick={()=>setSelF(f.id)} style={{background:selF===f.id?`${f.color}12`:"rgba(255,255,255,0.015)",border:`1.5px solid ${selF===f.id?f.color:C.border}`,borderLeft:`4px solid ${selF===f.id?f.color:C.border}`,borderRadius:"0 8px 8px 0",padding:"10px 14px",cursor:"pointer",color:selF===f.id?f.color:C.muted,textAlign:"left",transition:"all 0.18s"}}>
                  <div style={{fontSize:"14px",fontWeight:700,marginBottom:"3px"}}>{f.name}</div>
                  <div style={{fontSize:"13px",fontFamily:"monospace",color:selF===f.id?f.color+"bb":"#3d5060"}}>{f.formula}</div>
                </button>
              ))}
            </div>

          </div>

          <div style={{background:C.surface,border:`1px solid ${C.border}`,borderRadius:"12px",padding:"1.2rem"}}>
            <SecTitle icon="❌" title="동조성 불성립 증명" color="#f87171"/>
            <ProofBox highlight color="#f87171">
              <span style={{color:C.muted,fontSize:"13px"}}>동조성 조건: MRTS(tL,tK) = MRTS(L,K)</span><br/>
              <br/>
              <span style={{color:"#f87171"}}>{fDef.notHomotheticProof}</span><br/>
              <span style={{color:C.muted,fontSize:"13px"}}>∴ 비동조함수 → 확장경로 ≠ 원점 직선</span>
            </ProofBox>
            <div style={{fontSize:"13px",color:C.muted,lineHeight:"1.7",marginTop:"4px"}}>
              <span style={{color:fDef.color}}>【확장경로 특성】</span> {fDef.epNote}
            </div>
          </div>

          <div style={{background:C.surface,border:`1px solid ${C.border}`,borderRadius:"12px",padding:"1.2rem"}}>
            <SecTitle icon="⚙️" title="파라미터 조정" color="#38bdf8"/>
            <Slider label="임금" sym="w" value={w} min={0.5} max={6} step={0.25} onChange={setW} color="#60a5fa"/>
            <Slider label="자본임대료" sym="r" value={r} min={0.5} max={6} step={0.25} onChange={setR} color="#34d399"/>
            <div style={{height:"1px",background:C.border,margin:"8px 0"}}/>
            {fDef.paramDefs.map(pd=>(
              <Slider key={pd.key} label={pd.label} sym={pd.sym}
                value={params[pd.key]!==undefined?params[pd.key]:fDef.params[pd.key]}
                min={pd.min} max={pd.max} step={pd.step}
                onChange={v=>setP(pd.key,v)} color={fDef.color}/>
            ))}
            <div className="rtw-cmp2">
              <Slab label="w/r 비율" value={(w/r).toFixed(3)} color="#60a5fa"/>
              <Slab label="비동조성 감지" value={klVaries?"확인 ✓":"—"} color={klVaries?C.warn:C.muted}/>
            </div>
          </div>

          <div style={{background:C.surface,border:`1px solid ${C.border}`,borderRadius:"12px",padding:"1.2rem"}}>
            <SecTitle icon="⚖️" title="동조 vs 비동조 핵심 비교" color="#e2e8f0"/>
            {[
              {prop:"MRTS 방사선 불변",hom:"✓ 성립",non:"✗ 불성립",hc:"#4ade80",nc:"#f87171"},
              {prop:"확장경로 형태",hom:"원점 직선",non:"곡선/비원점 직선",hc:"#94a3b8",nc:C.epColor},
              {prop:"K*/L* 비율",hom:"Q 무관 일정",non:"Q 수준마다 다름",hc:"#94a3b8",nc:C.epColor},
              {prop:"소득효과",hom:"요소 균등 증가",non:"요소 간 비대칭",hc:"#94a3b8",nc:"#fb923c"},
            ].map((row,i)=>(
              <div key={i} className="rtw-cmp3">
                <div style={{fontSize:"13px",color:C.muted,paddingTop:"3px",lineHeight:"1.6"}}>{row.prop}</div>
                <div style={{fontSize:"13px",color:row.hc,fontFamily:"monospace",background:`${row.hc}0a`,border:`1px solid ${row.hc}22`,borderRadius:"5px",padding:"5px 8px",lineHeight:"1.5"}}>{row.hom}</div>
                <div style={{fontSize:"13px",color:row.nc,fontFamily:"monospace",background:`${row.nc}0a`,border:`1px solid ${row.nc}22`,borderRadius:"5px",padding:"5px 8px",lineHeight:"1.5"}}>{row.non}</div>
              </div>
            ))}
            <div className="rtw-cmp3-label">
              <div/><div style={{fontSize:"13px",color:C.muted,textAlign:"center"}}>동조함수</div>
              <div style={{fontSize:"13px",color:C.muted,textAlign:"center"}}>비동조함수</div>
            </div>
          </div>
        </div>
      </div>

      {/* 하단 카드 */}
      <div className="rtw-bottom3">
        {[
          {icon:"〰️",color:C.epColor,title:"확장경로 — 곡선",body:"MRTS가 방사선을 따라 변화하므로, MRTS=w/r 을 만족하는 (L*,K*)의 궤적이 직선이 아닌 곡선 형태가 됩니다."},
          {icon:"📐",color:"#f87171",title:"K/L 비율 — 산출량 의존",body:"동조함수에서는 K*/L*가 모든 Q에서 동일. 비동조함수에서는 Q가 증가함에 따라 이 비율이 체계적으로 변합니다."},
          {icon:"🌐",color:"#a78bfa",title:"경제적 함의",body:"비동조성은 소득효과에 의한 요소 수요 편향, 요소집약도별 소득탄력성 차이, 편향적 기술진보 분석의 핵심입니다."},
        ].map(card=>(
          <div key={card.title} style={{background:C.surface,border:`1px solid ${C.border}`,borderTop:`3px solid ${card.color}`,borderRadius:"12px",padding:"1.2rem"}}>
            <div style={{fontSize:"20px",marginBottom:"8px"}}>{card.icon}</div>
            <div style={{fontSize:"15px",fontWeight:700,color:card.color,marginBottom:"10px"}}>{card.title}</div>
            <div style={{fontSize:"13px",color:C.muted,lineHeight:"1.8"}}>{card.body}</div>
          </div>
        ))}
      </div>

      <div style={{textAlign:"center",marginTop:"2rem",fontSize:"13px",color:"#1c2430"}}>
        Non-Homothetic Expansion Path · Non-Homogeneous Production Functions · Microeconomics
      </div>
    </div>
  );
}
