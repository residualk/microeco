import React, { useState, useMemo, useCallback, useRef, useEffect } from "react";

/* =========================================================================
   디자인 토큰 (소비·생산 파일과 동일)
   ========================================================================= */
const T = {
  bg: "#0a0f14",
  surface: "#111820",
  border: "#1e2d3d",
  text: "#e8eef4",
  muted: "#a8bfd2",
  faint: "#809db4",
  green: "#34d399",
  blue: "#60a5fa",
  purple: "#a78bfa",
  orange: "#fb923c",
  pink: "#f472b6",
  yellow: "#fbbf24",
  teal: "#2dd4bf",
  red: "#f87171",
  axis: "#2a3f52",
  grid: "rgba(42,63,82,0.4)",
};

const EPS = 1e-4;
const clampPos = v => Math.max(EPS, v);

/* =========================================================================
   생산 측 수학 — "단일 고정 에지워스 상자"의 진짜 계약곡선 → PPF
   ─────────────────────────────────────────────────────────────────────────
   설계 핵심:
   - 노동 L·자본 K의 총량을 하나의 상자 (LT,KT)로 고정한다. 모든 생산점이 같은 상자
     안에 있어야 굴절 없는 진짜 계약곡선이 된다. 상자 크기 자체에 본질적 의미는 없다.
   - 곡률은 콥-더글라스 지수 AX(=사과생산 노동집약도, AY=1-AX)가 정한다.
     AX가 0.5→1로 갈수록 PPF가 더 강하게 휜다. 사용자에겐 "곡률 n"으로 환산해 노출.
   - PPF 절편(Qx_max,Qy_max)은 상자 모양(LT,KT)이 정한다(1차동차):
       Qx_max = LT^AX · KT^(1-AX),  Qy_max = LT^(1-AX) · KT^AX
     → 비대칭 절편을 원하면 LT,KT를 비대칭으로 잡으면 된다. 사용자가 절편을 직접
       지정하면 boxForIntercepts로 LT,KT를 역산한다.
   - 곡률(AX)은 상자 크기·모양과 무관하다(검증됨) → 곡률과 절편을 독립 조절 가능.
   ========================================================================= */
const DEF_LT = 24, DEF_KT = 24;   // 기본 상자(대칭). 탭에서 절편 슬라이더로 덮어씀.

// 목표 절편 (qxMax,qyMax)와 AX로부터 상자 (LT,KT) 역산.
//   ln Qxmax = AX·lnLT + (1-AX)·lnKT
//   ln Qymax = (1-AX)·lnLT + AX·lnKT   → 선형연립 (det = AX²-(1-AX)²)
function boxForIntercepts(qxMax, qyMax, AX) {
  const lX = Math.log(qxMax), lY = Math.log(qyMax);
  const det = AX * AX - (1 - AX) * (1 - AX);
  return { LT: Math.exp((AX * lX - (1 - AX) * lY) / det), KT: Math.exp((AX * lY - (1 - AX) * lX) / det) };
}

// 곡률 슬라이더 n(1~5) → 콥-더글라스 지수 AX. (곡률은 상자모양 무관이라 대칭상자로 측정)
function curvRatioForAX(AX) {
  // Match the normalized PPF at Qx/Qx_max = 1/2 without a grid approximation.
  const a = AX / (1 - AX), b = 1 / a;
  const k = l => b*l/(a*(1-l)+b*l);
  let lo = 0, hi = 1;
  for (let i=0; i<60; i++) {
    const l=(lo+hi)/2;
    if (l**AX*k(l)**(1-AX)<0.5) lo=l; else hi=l;
  }
  const l=(lo+hi)/2;
  return (1-l)**(1-AX)*(1-k(l))**AX;
}
function axForCurvN(n) {
  const target = Math.pow(1 - Math.pow(0.5, n), 1 / n);
  let lo = 0.5, hi = 0.995;
  for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (curvRatioForAX(m) < target) lo = m; else hi = m; }
  return (lo + hi) / 2;
}

// ---- 단일상자 모델 (계약곡선·PPF·MRT). 모든 함수가 상자 box={LT,KT}를 인자로 받음 ----
// 효율조건 RTS_X=RTS_Y, Lx+Ly=LT, Kx+Ky=KT →
//   Kx = b·KT·Lx / ( a·(LT-Lx) + b·Lx ),  a=AX/(1-AX), b=(1-AX)/AX
function contractKx(Lx, AX, box) {
  const { LT, KT } = box;
  const a = AX / (1 - AX), b = (1 - AX) / AX;
  return (b * KT * Lx) / (a * (LT - Lx) + b * Lx);
}
const prodQX = (Lx, Kx, AX) => Math.pow(Math.max(0, Lx), AX) * Math.pow(Math.max(0, Kx), 1 - AX);
const prodQY = (Ly, Ky, AX) => Math.pow(Math.max(0, Ly), 1 - AX) * Math.pow(Math.max(0, Ky), AX);
function ppfFromLx(Lx, AX, box) {
  const { LT, KT } = box;
  const lx = Math.max(0, Math.min(LT, Lx));
  const Kx = contractKx(lx, AX, box);
  return { Lx: lx, Kx, qx: prodQX(lx, Kx, AX), qy: prodQY(LT - lx, KT - Kx, AX) };
}
function lxForQx(targetQx, AX, box) {
  let lo = 0, hi = box.LT;
  for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (ppfFromLx(m, AX, box).qx < targetQx) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
// PPF 절편 (닫힌형, 1차동차)
const qxMaxOf = (AX, box) => Math.pow(box.LT, AX) * Math.pow(box.KT, 1 - AX);
const qyMaxOf = (AX, box) => Math.pow(box.LT, 1 - AX) * Math.pow(box.KT, AX);
function prodMRT(targetQx, AX, box) {
  const p = ppfFromLx(lxForQx(targetQx, AX, box), AX, box);
  // Interior efficient allocation: MRT = MP_L,Y / MP_L,X.
  return ((1-AX)/AX) * (p.qy/p.qx) * (p.Lx/(box.LT-p.Lx));
}



/* =========================================================================
   소비 측 수학 — 소비측면 파일과 동일한 선호, 단 박스 크기(Wc,Hc)는 가변
   (생산 결과로 나온 산출량이 곧 나눠 가질 총량이 되므로)
   ========================================================================= */
const CA = 0.65, CE = 0.35;    // 철수·영희의 사과 선호비중 (소비측면 파일과 동일 파라미터)
const cp_ = CA / (1 - CA), cq_ = CE / (1 - CE);

function consContractY(cx, Wc, Hc) {
  return (cq_ * Hc * cx) / (cp_ * Wc - (cp_ - cq_) * cx);
}
function consMRS(cx, Wc, Hc) {
  const cy = consContractY(cx, Wc, Hc);
  return (CA / (1 - CA)) * (clampPos(cy) / clampPos(cx));
}
// 소비계약곡선 위에서 MRS가 목표값(=MRT)과 같아지는 지점을 찾기 (MRS는 cx에 대해 단조증가).
// 단, 박스 모양(Wc:Hc 비율)에 따라 도달가능한 MRS 범위가 [MRS(저점), MRS(고점)]처럼
// 유한한 구간으로 제한되는 경우가 있다 — 그 범위 밖의 목표는 이 박스 안에서는 절대 맞출 수 없다.
// [현재 미호출] 탭2가 "구간 중간점 자동채택 + gap 기반 안내"로 바뀌며 직접 호출은 빠졌지만,
// "도달가능 MRS 범위가 유한"이라는 개념을 담은 함수라 향후 토글/대체 정규화용으로 보존한다.
function findConsForMRT(targetMRT, Wc, Hc) {
  const lo0 = 0.02 * Wc, hi0 = 0.98 * Wc;
  const mrsLo = consMRS(lo0, Wc, Hc), mrsHi = consMRS(hi0, Wc, Hc);
  if (targetMRT <= mrsLo) return { cx: lo0, cy: consContractY(lo0, Wc, Hc), achievable: false, reason: "low" };
  if (targetMRT >= mrsHi) return { cx: hi0, cy: consContractY(hi0, Wc, Hc), achievable: false, reason: "high" };
  let lo = lo0, hi = hi0;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (consMRS(mid, Wc, Hc) < targetMRT) lo = mid; else hi = mid;
  }
  const cx = (lo + hi) / 2;
  return { cx, cy: consContractY(cx, Wc, Hc), achievable: true };
}

/* =========================================================================
   SVG 좌표계 — 임의의 박스 크기(Wb,Hb)에 맞춰 매핑
   ========================================================================= */
const SW = 480, SH = 460;
const MG = { top: 30, right: 36, bottom: 46, left: 56 };
const GW = SW - MG.left - MG.right, GH = SH - MG.top - MG.bottom;

// 박스 크기(Wc,Hc)에 매개변수화된 소비측 효용함수·무차별곡선 — 임의의 초기배분점에서 거래 탐색용
function consUA(x, y) { return Math.pow(clampPos(x), CA) * Math.pow(clampPos(y), 1 - CA); }
function consUE(x, y, Wc, Hc) { return Math.pow(clampPos(Wc - x), CE) * Math.pow(clampPos(Hc - y), 1 - CE); }
function consICA_y(x, k) { return Math.pow(k / Math.pow(clampPos(x), CA), 1 / (1 - CA)); }
function consICE_y(x, k, Wc, Hc) { return Hc - Math.pow(k / Math.pow(clampPos(Wc - x), CE), 1 / (1 - CE)); }

// 임의의 초기배분점(ref)에서 상호개선이 가능한 렌즈(영역)를 탐색 — 소비파일의 findLensInfo와 동일한 원리, 박스크기 매개변수화
function findLensInfoGen(ref, Wc, Hc) {
  const kA=consUA(ref.x,ref.y), kE=consUE(ref.x,ref.y,Wc,Hc);
  const root=(fn,target,increasing)=>{
    let lo=0,hi=Wc;
    for(let i=0;i<64;i++){
      const x=(lo+hi)/2;
      if((fn(x)<target)===increasing) lo=x; else hi=x;
    }
    return (lo+hi)/2;
  };
  // Normalize utilities to avoid absolute epsilon distorting small boxes.
  const ua=x=>x**CA*consContractY(x,Wc,Hc)**(1-CA);
  const ue=x=>(Wc-x)**CE*(Hc-consContractY(x,Wc,Hc))**(1-CE);
  const lo=root(ua,kA,true), hi=root(ue,kE,false);
  if(hi-lo<=1e-10*Wc) return {exists:false};
  const mid=(lo+hi)/2, f=x=>consICA_y(x,kA)-consICE_y(x,kE,Wc,Hc);
  let inside=mid,outside=mid>ref.x?Wc-EPS:EPS;
  for(let i=0;i<64;i++){
    const x=(inside+outside)/2;
    if(f(x)<0) inside=x; else outside=x;
  }
  return {exists:true,kA,kE,closeX:(inside+outside)/2,interval:[lo,hi]};
}
function findReachableSegmentGen(ref,lensInfo,Wc,Hc) {
  return lensInfo.exists ? {found:true,widest:lensInfo.interval} : {found:false};
}

function makeBoxProj(Wb, Hb) {
  const toPx = x => MG.left + (x / Wb) * GW;
  const toPy = y => SH - MG.bottom - (y / Hb) * GH;
  const fromPx = (px, py) => ({
    x: (Math.max(MG.left, Math.min(MG.left + GW, px)) - MG.left) / GW * Wb,
    y: Hb * (SH - MG.bottom - Math.max(MG.top, Math.min(SH - MG.bottom, py))) / GH,
  });
  return { toPx, toPy, fromPx };
}

function mkPath(proj, fn, x0, x1, Hb, N = 140) {
  let d = "", on = false;
  for (let i = 0; i <= N; i++) {
    const x = x0 + (x1 - x0) * i / N;
    const y = fn(x);
    if (!isFinite(y) || y < -Hb * 0.08 || y > Hb * 1.08) { on = false; continue; }
    const px = proj.toPx(x), py = proj.toPy(Math.max(0, Math.min(Hb, y)));
    d += (on ? "L" : "M") + px.toFixed(1) + "," + py.toFixed(1);
    on = true;
  }
  return d;
}

function tangentSeg(proj, x0, y0, slope, halfLen, Wb, Hb) {
  const norm = Math.sqrt(1 + slope * slope);
  const dx = halfLen / norm, dy = slope * dx;
  const x1 = Math.max(EPS, Math.min(Wb - EPS, x0 - dx));
  const y1 = Math.max(EPS, Math.min(Hb - EPS, y0 - dy));
  const x2 = Math.max(EPS, Math.min(Wb - EPS, x0 + dx));
  const y2 = Math.max(EPS, Math.min(Hb - EPS, y0 + dy));
  return { x1: proj.toPx(x1), y1: proj.toPy(y1), x2: proj.toPx(x2), y2: proj.toPy(y2) };
}

// 접점 (x0,y0)를 "반드시" 지나는 접선 선분. 박스를 벗어나면 양끝 방향별로
// 각자 박스에 닿을 때까지만 줄인다(접점은 항상 보존). tangentSeg의 독립 clamp가
// 접점을 벗어나게 만드는 문제를 피한다.
function tangentSegThrough(proj, x0, y0, slope, halfLen, Wb, Hb) {
  const norm = Math.sqrt(1 + slope * slope);
  const ux = 1 / norm, uy = slope / norm; // 단위 방향벡터 (박스 좌표)
  // 점 (x0,y0)에서 방향 (sx*ux, sx*uy)로 t만큼 갈 때 박스[EPS,Wb-EPS]×[EPS,Hb-EPS] 안에 머무는 최대 t
  const maxT = (sgn) => {
    let t = halfLen;
    const vx = sgn * ux, vy = sgn * uy;
    if (vx > 1e-9) t = Math.min(t, (Wb - EPS - x0) / vx);
    else if (vx < -1e-9) t = Math.min(t, (EPS - x0) / vx);
    if (vy > 1e-9) t = Math.min(t, (Hb - EPS - y0) / vy);
    else if (vy < -1e-9) t = Math.min(t, (EPS - y0) / vy);
    return Math.max(0, t);
  };
  const tP = maxT(+1), tN = maxT(-1);
  return {
    x1: proj.toPx(x0 - tN * ux), y1: proj.toPy(y0 - tN * uy),
    x2: proj.toPx(x0 + tP * ux), y2: proj.toPy(y0 + tP * uy),
  };
}

function niceTicks(min, max, target = 5) {
  const range = Math.max(1e-6, max - min);
  const raw = range / target;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  let step;
  if (norm < 1.5) step = mag; else if (norm < 3) step = 2 * mag; else if (norm < 7) step = 5 * mag; else step = 10 * mag;
  const start = Math.ceil(min / step) * step;
  const out = [];
  for (let v = start; v <= max + step * 1e-6; v += step) out.push(Math.round(v * 1e6) / 1e6);
  return out;
}

/* =========================================================================
   메인 컴포넌트
   ========================================================================= */
export default function EconomyWideEfficiency() {
  const [tab,go]=useState(0), [key,reset]=useState(0);
  const [n,setN]=useState(1.15), [qxInt,setQxInt]=useState(20), [qyInt,setQyInt]=useState(20);
  const [lxFrac,setLxFrac]=useState(.5);
  const shared={n,setN,qxInt,setQxInt,qyInt,setQyInt,lxFrac,setLxFrac,go};
  const questions=[
    "사과 부문에 노동을 더 배분하면 두 생산량은 어떻게 달라질까?",
    "생산한 사과와 옷을 두 사람이 어떻게 나누면 교환의 이득이 사라질까?",
    "생산과 교환이 각각 효율적이어도 두 사람 모두 더 좋아질 수 있을까?"
  ];
  return <div className="lesson" style={S.page}>
    <style>{CSS}</style>
    <header><h1>경제 전체의 효율성</h1>
      {["① 생산계약곡선 → PPF","② 생산량 → 소비 상자","③ MRT와 MRS 비교"].map((s,i)=>
        <button key={s} aria-pressed={i===tab} onClick={()=>go(i)}>{s}</button>)}
      <button onClick={()=>{go(0);setN(1.15);setQxInt(20);setQyInt(20);setLxFrac(.5);reset(key+1)}}>초기화</button>
    </header>
    <h2>{questions[tab]}</h2>
    <main key={key}>
      <div hidden={tab!==0}><PPFTab {...shared}/></div>
      {tab!==0 && <MRTTab {...shared} stage={tab}/>}
    </main>
    <p className="detail">사과 생산함수는 Lₓ<sup>A</sup> Kₓ<sup>1−A</sup>, 옷 생산함수는 Lᵧ<sup>1−A</sup> Kᵧ<sup>A</sup>입니다. 곡률 n은 사과를 최대 생산량의 절반만큼 생산할 때의 옷 생산량을 기준으로 지수 A를 정합니다. 절편을 바꾸면 총노동과 총자본도 다시 계산합니다. 철수와 영희의 효용함수는 각각 x<sup>0.65</sup> y<sup>0.35</sup>, x<sup>0.35</sup> y<sup>0.65</sup>입니다.</p>
  </div>;
}

function Trial({x,y,c,ax,box,max}) {
  const [sign,choose]=useState(0);
  // Keep apple shares, solve for the clothes that preserve each original utility.
  const step=Math.min(.5,x/4,(max-x)/4);
  const X=x+sign*step, Y=ppfFromLx(lxForQx(X,ax,box),ax,box).qy;
  const a=c.y*(x/X)**(CA/(1-CA)), b=(y-c.y)*(x/X)**(CE/(1-CE));
  const extra=Y-a-b;
  const cx=c.x*X/x, cy=Y*a/(a+b);
  const rows=[["철수",c.x,c.y,cx,cy,CA],["영희",x-c.x,y-c.y,X-cx,Y-cy,CE]];
  const f=v=>v.toFixed(3);
  return <section className="trial">
    <strong>생산을 바꿔 두 사람의 효용 비교하기</strong>
    <div className="actions">{[-1,1].map(d=><button key={d} aria-pressed={sign===d} onClick={()=>choose(sign===d?0:d)}>사과 {d<0?"−":"+"}{+step.toFixed(4)} 실험</button>)}</div>
    {!sign ? <p>먼저 방향을 예측하세요. 두 실험 모두 현재 생산점 P에서 출발합니다. 각자 사과를 받는 비율은 그대로 둡니다.</p> :
    <div aria-live="polite">
      사과 {f(x)} → {f(X)} · 옷 {f(y)} → {f(Y)}
      <p>원래 효용에 필요한 옷은 철수 {f(a)}벌, 영희 {f(b)}벌입니다. 생산량과 비교하면 <b>{f(Math.abs(extra))}벌 {extra>0?"남음":"부족"}</b></p>
      <div style={{background:"#0c1820",display:"flex",height:12,margin:"6px 0"}} aria-label="원래 효용에 필요한 옷과 생산량의 차이">
        <div style={{width:100*Math.min(Y,a+b)/Math.max(Y,a+b)+"%",background:"#7297b4"}}/>
        <div style={{flex:1,background:extra>0?T.green:T.orange}}/>
      </div>
      <table><thead><tr><th>배분</th><th>사과</th><th>옷</th><th>효용 변화</th></tr></thead>
      <tbody>{rows.map(([name,u,v,U,V,w])=><tr key={name}><th>{name}</th><td>{f(U)}</td><td>{f(V)}</td><td>{f(u**w*v**(1-w))} → {f(U**w*V**(1-w))}</td></tr>)}</tbody></table>
      <b style={{color:extra>0?T.green:T.orange}}>{extra>0?"두 사람 모두 효용 증가 · 파레토 개선":"이 변화로는 두 사람의 기존 효용을 함께 유지할 수 없습니다."}</b>
      <p>필요한 옷의 비율대로 생산한 옷을 나눴습니다. 결과는 이 배분 방식과 변화 폭에 한정됩니다.</p>
    </div>}
  </section>;
}

function PPFTab({n,setN,qxInt,setQxInt,qyInt,setQyInt,lxFrac,setLxFrac,go}) {
  const [curve,showCurve]=useState(false);
  const [marks,setMarks]=useState([]),[shown,reveal]=useState(false);
  useEffect(()=>{setMarks([]);showCurve(false);reveal(false)},[n,qxInt,qyInt]);
  const [dragging, setDragging] = useState(false);
  const panelRef = useRef(null);

  // 곡률 n → 콥-더글라스 지수 AX
  const AX = useMemo(() => axForCurvN(n), [n]);
  // 절편 (qxInt,qyInt) → 상자 (LT,KT) 역산
  const box = useMemo(() => boxForIntercepts(qxInt, qyInt, AX), [qxInt, qyInt, AX]);
  const LT = box.LT, KT = box.KT;
  const Lx = lxFrac * LT;

  const cur = useMemo(() => ppfFromLx(Lx, AX, box), [Lx, AX, box]);
  const qxMax = qxInt, qyMax = qyInt;

  // 두 단계 모두 같은 산출량 축척을 쓴다. 생산점 이동 중에는 축을 고정한다.
  const AXIS_MAX = Math.max(qxInt,qyInt)*1.08;
  const L_AXIS = LT * 1.1, K_AXIS = KT * 1.1;
  const projLK = useMemo(() => makeBoxProj(L_AXIS, K_AXIS), [L_AXIS,K_AXIS]);
  const projPPF = useMemo(() => makeBoxProj(AXIS_MAX, AXIS_MAX), [AXIS_MAX]);

  const contractPath = useMemo(
    () => mkPath(projLK, lx => contractKx(lx, AX, box), EPS, LT - EPS, KT, 200),
    [projLK, AX, box, LT, KT]
  );
  const ppfPath = useMemo(() => {
    const N = 200, pts = [];
    for (let i = 0; i <= N; i++) {
      const p = ppfFromLx((i / N) * LT, AX, box);
      pts.push(`${i === 0 ? "M" : "L"}${projPPF.toPx(p.qx).toFixed(1)},${projPPF.toPy(p.qy).toFixed(1)}`);
    }
    return pts.join(" ");
  }, [projPPF, AX, box, LT]);

  const xIsoKx = useCallback(lx => Math.pow(cur.qx / Math.pow(Math.max(0, lx), AX), 1 / (1 - AX)), [cur.qx, AX]);
  const yIsoKx = useCallback(lx => {
    const Ly = LT - lx; if (Ly <= 0) return NaN;
    const Ky = Math.pow(cur.qy / Math.pow(Ly, 1 - AX), 1 / AX);
    return KT - Ky;
  }, [cur.qy, AX, LT, KT]);

  const rts = useMemo(() => (AX / (1 - AX)) * (cur.Kx / cur.Lx), [AX, cur.Kx, cur.Lx]);

  // Sample both sides of the exact tangency and clip to feasible inputs.
  const isoPath = fn => {
    const pts=[];
    for(const end of [0,LT]){
      let edge=end;
      if(!(fn(edge)>=0 && fn(edge)<=KT)){
        let a=cur.Lx,b=end;
        for(let i=0;i<50;i++){
          const x=(a+b)/2,k=fn(x);
          if(k>=0 && k<=KT)a=x; else b=x;
        }
        edge=a;
      }
      const side=Array.from({length:181},(_,i)=>{
        const x=cur.Lx+(edge-cur.Lx)*i/180;
        const k=fn(x);
        return projLK.toPx(x).toFixed(2)+","+projLK.toPy(Math.min(KT,Math.max(0,k))).toFixed(2);
      });
      pts.push(...(end===0?side.reverse():side.slice(1)));
    }
    return "M"+pts.join(" L");
  };
  const xIsoPath=isoPath(xIsoKx),yIsoPath=isoPath(yIsoKx);
  const commonTangent=tangentSegThrough(projLK,cur.Lx,cur.Kx,-rts,.38*Math.hypot(1,rts)/Math.hypot(1/LT,rts/KT),LT,KT);

  const labelPts = useMemo(() => {
    const fracs = marks;
    return fracs.map(f => ppfFromLx(f * LT, AX, box));
  }, [AX, box, LT,marks]);

  // 왼쪽 상자에서 드래그 → Lx 비율로
  const moveAt = useCallback((clientX, clientY) => {
    const rect = panelRef.current.getBoundingClientRect();
    const px = ((clientX - rect.left) / rect.width) * SW;
    const py = ((clientY - rect.top) / rect.height) * SH;
    const p = projLK.fromPx(px, py);
    setLxFrac(Math.max(0.001, Math.min(0.999, p.x / LT)));
  }, [projLK, LT]);
  const startDrag = useCallback(e => { e.preventDefault(); const t = e.touches ? e.touches[0] : e; moveAt(t.clientX, t.clientY); setDragging(true); }, [moveAt]);
  useEffect(() => {
    if (!dragging) return;
    const move = e => { e.preventDefault(); const t = e.touches ? e.touches[0] : e; moveAt(t.clientX, t.clientY); };
    const up = () => setDragging(false);
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
    window.addEventListener("touchmove", move, { passive: false });
    window.addEventListener("touchend", up);
    return () => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
      window.removeEventListener("touchmove", move);
      window.removeEventListener("touchend", up);
    };
  }, [dragging, moveAt]);

  const ticksL = niceTicks(0, L_AXIS, 6), ticksK = niceTicks(0, K_AXIS, 6);
  const ticksPPFx = niceTicks(0, AXIS_MAX, 6);
  const ticksPPFy = niceTicks(0, AXIS_MAX, 6);

  return (
    <div className="ec-body2" style={S.body2}>
      <div className="panel" style={S.gbox}>
        <div style={S.panelTitle}>요소 배분 · {curve?"생산계약곡선":"두 등량곡선의 접점"}　<span style={{color:T.blue}}>사과</span> · <span style={{color:T.pink}}>옷</span> 등량곡선</div>
        <svg className="plot" ref={panelRef} viewBox={`0 0 ${SW} ${SH}`} style={{ display: "block", width: "100%", height: "auto", touchAction: "none" }}>
          {ticksL.map(v => (<line key={"gx" + v} x1={projLK.toPx(v)} y1={projLK.toPy(0)} x2={projLK.toPx(v)} y2={projLK.toPy(K_AXIS)} stroke={T.grid} strokeWidth="1" />))}
          {ticksK.map(v => (<line key={"gy" + v} x1={projLK.toPx(0)} y1={projLK.toPy(v)} x2={projLK.toPx(L_AXIS)} y2={projLK.toPy(v)} stroke={T.grid} strokeWidth="1" />))}
          {/* 에지워스 상자 테두리 — 실제 LT×KT 크기로(상자가 커지고 작아지는 게 보임) */}
          <rect x={projLK.toPx(0)} y={projLK.toPy(KT)} width={projLK.toPx(LT) - projLK.toPx(0)} height={projLK.toPy(0) - projLK.toPy(KT)} fill="none" stroke={T.muted} strokeWidth="1.6" />
          <path visibility={curve?"visible":"hidden"} d={contractPath} fill="none" stroke={T.purple} strokeWidth="2.8" />
          {labelPts.map((p, i) => (
            <g key={"lab" + i}>
              <circle cx={projLK.toPx(p.Lx)} cy={projLK.toPy(p.Kx)} r="3.5" fill={T.muted} />
              <text x={projLK.toPx(p.Lx) + 6} y={projLK.toPy(p.Kx) - 6} fontSize="15" fill={T.muted}>{"ABC"[i]}</text>
            </g>
          ))}
          <path d={xIsoPath} fill="none" stroke={T.blue} strokeWidth="2.2" opacity="0.95" />
          <path d={yIsoPath} fill="none" stroke={T.pink} strokeWidth="2.2" opacity="0.95" />
          {/* 접점에서의 공통 접선 (두 등량곡선이 공유) */}
          <line x1={commonTangent.x1} y1={commonTangent.y1} x2={commonTangent.x2} y2={commonTangent.y2}
            stroke={T.orange} strokeWidth="2.4" strokeDasharray="7,4" opacity="0.9" />
          <rect x={projLK.toPx(0)} y={projLK.toPy(K_AXIS)} width={GW} height={GH} fill="none" stroke={T.axis} strokeWidth="1.6" />
          {ticksL.map(v => (<text key={"tx" + v} x={projLK.toPx(v)} y={projLK.toPy(0) + 18} textAnchor="middle" fontSize="15" fill={T.muted}>{v}</text>))}
          {ticksK.map(v => (<text key={"ty" + v} x={projLK.toPx(0) - 10} y={projLK.toPy(v) + 4} textAnchor="end" fontSize="15" fill={T.muted}>{v}</text>))}
          <text x={projLK.toPx(L_AXIS / 2)} y={projLK.toPy(0) + 36} textAnchor="middle" fontSize="15" fill={T.text}>Lx (사과생산 노동)</text>
          <text x={projLK.toPx(0) - 36} y={projLK.toPy(K_AXIS / 2)} textAnchor="middle" fontSize="15" fill={T.text}
            transform={`rotate(-90 ${projLK.toPx(0) - 36} ${projLK.toPy(K_AXIS / 2)})`}>Kx (사과생산 자본)</text>
          <text x={projLK.toPx(0) + 3} y={projLK.toPy(0) - 5} fontSize="15" fill={T.faint}>사과</text>
          <text x={projLK.toPx(LT) - 3} y={projLK.toPy(KT) + 13} textAnchor="end" fontSize="15" fill={T.faint}>옷</text>
          <rect x={MG.left} y={MG.top} width={GW} height={GH} fill="transparent" onMouseDown={startDrag} onTouchStart={startDrag} style={{ cursor: "crosshair" }} />
          <circle cx={projLK.toPx(cur.Lx)} cy={projLK.toPy(cur.Kx)} r="7" fill={T.orange} stroke={T.bg} strokeWidth="1.6" style={{ pointerEvents: "none" }} />
        </svg>

        <label>사과 부문 노동 비중 {+(100*lxFrac).toFixed(1)}%
        <input style={{width:"100%"}} type="range" min=".001" max=".999" step=".001" value={lxFrac} onChange={e=>setLxFrac(+e.target.value)}/></label>
        <div className="actions">
          <button disabled={marks.length>=3||marks.some(v=>Math.abs(v-lxFrac)<.001)} onClick={()=>setMarks([...marks,lxFrac])}>현재 점 기록 ({marks.length}/3)</button>
          <button onClick={()=>{setMarks([.25,.5,.8]);setLxFrac(.8);showCurve(false);reveal(false)}}>세 점 예시</button>
          <button aria-pressed={curve} onClick={()=>showCurve(!curve)}>{curve?"계약곡선 숨기기":"계약곡선 연결"}</button>
          <button onClick={()=>reveal(!shown)}>{shown?"PPF 숨기기":"PPF 연결"}</button>
          <button onClick={()=>{setMarks([]);showCurve(false);reveal(false)}}>기록 지우기</button>
        </div>
        <div>{marks.length===0?"주황색 접점을 옮겨 세 점을 기록한 뒤 두 곡선을 연결하세요.":marks.map((v,i)=>{
          const p=ppfFromLx(v*LT,AX,box);
          return <button key={i} onClick={()=>setLxFrac(v)}>{'ABC'[i]} ({p.qx.toFixed(2)}, {p.qy.toFixed(2)})</button>
        })}</div>
        <p className="detail">보라색 생산계약곡선 위에서 두 부문의 등량곡선이 접합니다. 각 배분에서 얻은 사과와 옷의 생산량이 오른쪽 점의 좌표입니다. PPF는 모든 효율적 배분을 계산해 그립니다.</p>
      </div>

      <div className="panel" style={S.gbox}>
        <div style={S.panelTitle}>산출량 · 사과와 옷의 생산 조합</div>
        <svg className="plot" viewBox={`0 0 ${SW} ${SH}`} style={{ display: "block", width: "100%", height: "auto" }}>
          {ticksPPFx.map(v => (<line key={"gx" + v} x1={projPPF.toPx(v)} y1={projPPF.toPy(0)} x2={projPPF.toPx(v)} y2={projPPF.toPy(AXIS_MAX)} stroke={T.grid} strokeWidth="1" />))}
          {ticksPPFy.map(v => (<line key={"gy" + v} x1={projPPF.toPx(0)} y1={projPPF.toPy(v)} x2={projPPF.toPx(AXIS_MAX)} y2={projPPF.toPy(v)} stroke={T.grid} strokeWidth="1" />))}
          <path visibility={shown?"visible":"hidden"} d={ppfPath} fill="none" stroke={T.teal} strokeWidth="2.8" />
          {labelPts.map((p, i) => (
            <g key={"lab" + i}>
              <circle cx={projPPF.toPx(p.qx)} cy={projPPF.toPy(p.qy)} r="3.5" fill={T.muted} />
              <text x={projPPF.toPx(p.qx) + 6} y={projPPF.toPy(p.qy) - 6} fontSize="15" fill={T.muted}>{"ABC"[i]}</text>
            </g>
          ))}
          {/* MRT 접선 */}
          {shown && (() => {
            const seg = tangentSegThrough(projPPF, cur.qx, cur.qy, -prodMRT(cur.qx, AX, box), AXIS_MAX * 0.16, AXIS_MAX, AXIS_MAX);
            return <line x1={seg.x1} y1={seg.y1} x2={seg.x2} y2={seg.y2} stroke={T.orange} strokeWidth="2.2" opacity="0.85" />;
          })()}
          <rect x={projPPF.toPx(0)} y={projPPF.toPy(AXIS_MAX)} width={GW} height={GH} fill="none" stroke={T.axis} strokeWidth="1.6" />
          {ticksPPFx.map(v => (<text key={"tx" + v} x={projPPF.toPx(v)} y={projPPF.toPy(0) + 18} textAnchor="middle" fontSize="15" fill={T.muted}>{v}</text>))}
          {ticksPPFy.map(v => (<text key={"ty" + v} x={projPPF.toPx(0) - 10} y={projPPF.toPy(v) + 4} textAnchor="end" fontSize="15" fill={T.muted}>{v}</text>))}
          <text x={projPPF.toPx(AXIS_MAX / 2)} y={projPPF.toPy(0) + 36} textAnchor="middle" fontSize="15" fill={T.text}>Qx (사과)</text>
          <text x={projPPF.toPx(0) - 36} y={projPPF.toPy(AXIS_MAX / 2)} textAnchor="middle" fontSize="15" fill={T.text}
            transform={`rotate(-90 ${projPPF.toPx(0) - 36} ${projPPF.toPy(AXIS_MAX / 2)})`}>Qy (옷)</text>
          <path d={`M${projPPF.toPx(0)} ${projPPF.toPy(cur.qy)} H${projPPF.toPx(cur.qx)} V${projPPF.toPy(0)}`} stroke={T.orange} strokeDasharray="5 5" fill="none"/>
          <circle cx={projPPF.toPx(cur.qx)} cy={projPPF.toPy(cur.qy)} r="7" fill={T.orange} stroke={T.bg} strokeWidth="1.6" />
        </svg>
        <div style={S.infoBar}>
          <div style={S.infoItem}><span style={S.infoKey}>Lx,Kx</span><span style={S.infoVal}>{cur.Lx.toFixed(2)} / {cur.Kx.toFixed(2)}</span></div>
          <div style={S.infoDiv} />
          <div style={S.infoItem}><span style={S.infoKey}>Qx,Qy</span><span style={S.infoVal}>{cur.qx.toFixed(2)} / {cur.qy.toFixed(2)}</span></div>
          <div style={S.infoDiv} />
          <div style={S.infoItem}><span style={S.infoKey}>MRT</span><span style={{ ...S.infoVal, color: T.orange }}>{prodMRT(cur.qx, AX, box).toFixed(3)}</span></div>
        </div>

        <button className="next" onClick={()=>go(1)}>선택한 생산량으로 소비 상자 만들기 →</button>
        <details><summary>생산 조건 변경 · AX = {AX.toFixed(3)}</summary>
        <input aria-label="곡률" type="range" min={1.1} max={5} step={0.05} value={n} onChange={e => setN(parseFloat(e.target.value))} style={{ width: "100%" }} />
        <div style={S.sliderVal}>PPF 곡률 n = {n.toFixed(2)} (콥-더글라스 지수 AX = {AX.toFixed(3)})</div>
        <div style={{ display: "flex", gap: 12 }}>
          <div style={{ flex: 1 }}>
            <input aria-label="사과 최대 생산량" type="range" min={6} max={30} step={1} value={qxInt} onChange={e => setQxInt(parseFloat(e.target.value))} style={{ width: "100%" }} />
            <div style={S.sliderVal}>가로절편 Qx<sub>max</sub> = {qxInt}</div>
          </div>
          <div style={{ flex: 1 }}>
            <input aria-label="옷 최대 생산량" type="range" min={6} max={30} step={1} value={qyInt} onChange={e => setQyInt(parseFloat(e.target.value))} style={{ width: "100%" }} />
            <div style={S.sliderVal}>세로절편 Qy<sub>max</sub> = {qyInt}</div>
          </div>
        </div>

        </details>
      </div>
    </div>
  );
}

function MRTTab({n,setN,qxInt,setQxInt,qyInt,setQyInt,lxFrac,setLxFrac,go,stage}) {
  const [compare,setCompare]=useState(false);
  const [phase,setPhase]=useState(0);
  const [prodXFrac,setProdXFrac]=useState(()=>{
    const ax=axForCurvN(n), b=boxForIntercepts(qxInt,qyInt,ax);
    return ppfFromLx(lxFrac*b.LT,ax,b).qx/qxInt;
  });
  const [endowFrac] = useState({ fx: 0.30, fy: 0.66 });    // 초기배분 g의 (상자 대비) 비율
  const [dragProd, setDragProd] = useState(false);
  const [auto, setAuto] = useState(false);                  // 자동 수렴 진행 중?
  const [gapHist, setGapHist] = useState([]);               // |MRT-MRS| 격차 추이 기록
  const panelRef = useRef(null);
  const autoRef = useRef(null);

  const AX = useMemo(() => axForCurvN(n), [n]);
  const box = useMemo(() => boxForIntercepts(qxInt, qyInt, AX), [qxInt, qyInt, AX]);
  const qxMax = qxInt;

  const prodX = prodXFrac * qxMax;
  const Wc = prodX;
  const Hc = useMemo(() => ppfFromLx(lxForQx(prodX, AX, box), AX, box).qy, [prodX, AX, box]);
  const mrt = useMemo(() => prodMRT(prodX, AX, box), [prodX, AX, box]);

  // 초기배분점 g (현재 상자 기준)
  const endowPoint = useMemo(() => ({ x: endowFrac.fx * Wc, y: endowFrac.fy * Hc }), [endowFrac, Wc, Hc]);

  // g에서 출발해 교환으로 도달 가능한 계약곡선 구간(렌즈 ∩ 계약곡선)
  const lensInfo = useMemo(() => findLensInfoGen(endowPoint, Wc, Hc), [endowPoint, Wc, Hc]);
  const segment = useMemo(() => findReachableSegmentGen(endowPoint, lensInfo, Wc, Hc), [endowPoint, lensInfo, Wc, Hc]);

  // ★ 핵심 가정: 소비교환은 "달성가능 구간의 중간점"에서 균형을 이룬다.
  //   이 점은 계약곡선 위이므로 MRS_철수 = MRS_영희 가 자동으로 성립한다.
  const consEq = useMemo(() => {
    if (!segment.found) return { found: false };
    const cx = (segment.widest[0] + segment.widest[1]) / 2;
    const cy = consContractY(cx, Wc, Hc);
    const mrs = (CA / (1 - CA)) * (clampPos(cy) / clampPos(cx)); // 계약곡선 위 공통 MRS
    return { found: true, x: cx, y: cy, mrs };
  }, [segment, Wc, Hc]);

  // 경제 전체 효율성 판정: 소비균형점의 MRS 와 생산점의 MRT 비교
  const mrsNow = consEq.found ? consEq.mrs : null;
  const gap = mrsNow !== null ? mrt - mrsNow : null;        // gap<0 ⇒ MRT<MRS ⇒ 사과 더 생산
  const fullyEfficient = gap !== null && Math.abs(gap) < 0.005 * Math.max(mrt, mrsNow, 0.1);
  const prodDirection = gap !== null && !fullyEfficient ? (gap > 0 ? "down" : "up") : null;

  // 생산점이 바뀔 때마다 격차 기록 (추이 그래프용)
  useEffect(() => {
    if (mrsNow === null) return;
    setGapHist(h => {
      const last = h[h.length - 1];
      const g = Math.abs(mrt - mrsNow);
      if (last && Math.abs(last.prodX - prodX) < 1e-6) return h;
      const next = [...h, { prodX, gap: g }];
      return next.length > 40 ? next.slice(next.length - 40) : next;
    });
  }, [prodX, mrt, mrsNow]);

  /* ---- 좌표계 (PPF 실제 크기에 맞춤; 소비상자 Wc×Hc는 그 안에 겹쳐 그림) ---- */
  const qyMax = qyInt;
  const AXIS_MAX = Math.max(qxInt,qyInt)*1.08;
  const VW = AXIS_MAX, VH = AXIS_MAX;
  const proj = useMemo(() => makeBoxProj(VW, VH), [VW, VH]);
  const ppfCurvePath = useMemo(() => {
    const N = 200, pts = [];
    for (let i = 0; i <= N; i++) {
      const p = ppfFromLx((i / N) * box.LT, AX, box);
      pts.push(`${i === 0 ? "M" : "L"}${proj.toPx(p.qx).toFixed(1)},${proj.toPy(p.qy).toFixed(1)}`);
    }
    return pts.join(" ");
  }, [proj, AX, box]);
  const consCurvePath = useMemo(() => mkPath(proj, x => consContractY(x, Wc, Hc), EPS, Wc - EPS, VH, 140), [proj, Wc, Hc, VH]);
  const ppfTangent = useMemo(() => tangentSegThrough(proj, Wc, Hc, -mrt, AXIS_MAX * 0.16, VW, VH), [proj, Wc, Hc, mrt, VW, VH]);
  const consTangent = useMemo(
    () => (consEq.found ? tangentSegThrough(proj, consEq.x, consEq.y, -mrsNow, AXIS_MAX * 0.16, VW, VH) : null),
    [proj, consEq, mrsNow]
  );

  // 초기배분 기준 무차별곡선 + 도달가능 구간 path
  const icRangeRef = useMemo(() => {
    if (!lensInfo.exists) return [Math.max(EPS, endowPoint.x - Wc * 0.18), Math.min(Wc - EPS, endowPoint.x + Wc * 0.18)];
    const lo = Math.min(endowPoint.x, lensInfo.closeX), hi = Math.max(endowPoint.x, lensInfo.closeX);
    const pad = Math.max((hi - lo) * 0.4, Wc * 0.04);
    return [Math.max(EPS, lo - pad), Math.min(Wc - EPS, hi + pad)];
  }, [endowPoint, lensInfo, Wc]);
  const icRefAPath = useMemo(() => mkPath(proj, x => consICA_y(x, consUA(endowPoint.x, endowPoint.y)), icRangeRef[0], icRangeRef[1], VH, 80), [proj, endowPoint, icRangeRef, VH]);
  const icRefEPath = useMemo(() => mkPath(proj, x => consICE_y(x, consUE(endowPoint.x, endowPoint.y, Wc, Hc), Wc, Hc), icRangeRef[0], icRangeRef[1], VH, 80), [proj, endowPoint, Wc, Hc, icRangeRef, VH]);
  const segPath = useMemo(() => (segment.found ? mkPath(proj, x => consContractY(x, Wc, Hc), segment.widest[0], segment.widest[1], VH, 80) : ""), [proj, segment, Wc, Hc, VH]);

  /* ---- 생산점 이동 ---- */
  const stepProd = useCallback(delta => {
    setProdXFrac(f => {
      const x = Math.max(Math.min(f*qxMax,.6), Math.min(Math.max(f*qxMax,qxMax-.6), f * qxMax + delta));
      return x / qxMax;
    });
  }, [qxMax]);

  // 드래그로 생산점 직접 이동
  const moveProd = useCallback((clientX, clientY) => {
    const rect = panelRef.current.getBoundingClientRect();
    const px = ((clientX - rect.left) / rect.width) * SW;
    const py = ((clientY - rect.top) / rect.height) * SH;
    const p = proj.fromPx(px, py);
    setProdXFrac(Math.max(0.6 / qxMax, Math.min((qxMax - 0.6) / qxMax, p.x / qxMax)));
  }, [proj, qxMax]);
  const startDragProd = useCallback(e => { e.preventDefault(); setAuto(false); const t = e.touches ? e.touches[0] : e; moveProd(t.clientX, t.clientY); setDragProd(true); }, [moveProd]);
  useEffect(() => {
    if (!dragProd) return;
    const move = e => { e.preventDefault(); const t = e.touches ? e.touches[0] : e; moveProd(t.clientX, t.clientY); };
    const up = () => setDragProd(false);
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
    window.addEventListener("touchmove", move, { passive: false });
    window.addEventListener("touchend", up);
    return () => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
      window.removeEventListener("touchmove", move);
      window.removeEventListener("touchend", up);
    };
  }, [dragProd, moveProd]);

  /* ---- 임의의 생산점 px(=Qx)에서 gap = MRT − MRS(중간점) 를 계산하는 헬퍼 ---- */
  const gapAt = useCallback(px => {
    const Hc2 = ppfFromLx(lxForQx(px, AX, box), AX, box).qy, mrt2 = prodMRT(px, AX, box);
    const ep = { x: endowFrac.fx * px, y: endowFrac.fy * Hc2 };
    const li = findLensInfoGen(ep, px, Hc2);
    const sg = findReachableSegmentGen(ep, li, px, Hc2);
    if (!sg.found) return null;
    const cx = (sg.widest[0] + sg.widest[1]) / 2;
    const cy = consContractY(cx, px, Hc2);
    const mrs = (CA / (1 - CA)) * (clampPos(cy) / clampPos(cx));
    return { gap: mrt2 - mrs, mrt: mrt2, mrs };
  }, [AX, box, endowFrac]);

  /* ---- 자동 수렴 (A): gap 부호에 따라 생산점을 밀어 MRT=MRS 로 ----
     부호가 바뀌는 순간(=균형을 지나친 순간) 이분법으로 gap=0 지점을 정밀하게 스냅한다.
     이렇게 하지 않으면 적응 스텝의 해상도(±0.12)만큼 균형점을 살짝 못 밟아 |MRT−MRS|가
     0.01 안팎에서 멈춘다 — 그건 모형의 한계가 아니라 정지 기준이 헐거웠던 탓이다. */
  useEffect(() => {
    if (!auto) return;
    autoRef.current = setInterval(() => {
      setProdXFrac(frac => {
        const px = frac * qxMax;
        const here = gapAt(px);
        if (!here) { setAuto(false); return frac; }
        if (Math.abs(here.gap) < 1e-4) { setAuto(false); return frac; }
        const dir = here.gap < 0 ? +1 : -1; // gap<0 ⇒ 사과 더 생산(오른쪽)
        const stepSize = Math.min(0.6, Math.max(0.12, Math.abs(here.gap) * 0.35));
        let next = Math.max(0.6, Math.min(qxMax - 0.6, px + dir * stepSize));
        if (Math.abs(next-px)<1e-10) { setAuto(false); return frac; }
        const there = gapAt(next);
        if (there && Math.sign(there.gap) !== Math.sign(here.gap)) {
          let lo = px, hi = next, flo = here.gap;
          for (let i = 0; i < 60; i++) {
            const mid = (lo + hi) / 2;
            const sm = gapAt(mid);
            if (!sm) break;
            if (Math.sign(sm.gap) === Math.sign(flo)) lo = mid; else hi = mid;
          }
          setAuto(false);
          return ((lo + hi) / 2) / qxMax;
        }
        return next / qxMax;
      });
    }, 180);
    return () => clearInterval(autoRef.current);
  }, [auto, gapAt, qxMax]);

  const comparison=tangentSegThrough(proj,Wc,Hc,-mrsNow,AXIS_MAX*.16,VW,VH);
  const boxPx = { x: proj.toPx(0), y: proj.toPy(Hc), w: proj.toPx(Wc) - proj.toPx(0), h: proj.toPy(0) - proj.toPy(Hc) };


  // 격차 추이 미니그래프 좌표
  const gapMax = Math.max(0.5, ...gapHist.map(d => d.gap));
  const GGW = 360, GGH = 84, GPADL = 30, GPADB = 18;


  useEffect(()=>{setAuto(false)},[stage]);
  useEffect(()=>{setLxFrac(lxForQx(Wc,AX,box)/box.LT)},[Wc,AX,box]);
  const z=phase===2?consEq:endowPoint;
  const showC=phase===2||stage===2;
  
  const edge=(fn,reverse)=>Array.from({length:81},(_,i)=>{
    const x=endowPoint.x+(lensInfo.closeX-endowPoint.x)*(reverse?80-i:i)/80;
    return proj.toPx(x)+","+proj.toPy(fn(x));
  });
  const region=edge(x=>consICA_y(x,lensInfo.kA),false).concat(edge(x=>consICE_y(x,lensInfo.kE,Wc,Hc),true));
  return <div className="mix">
    <div className="panel" style={S.gbox}>
      <strong>생산점 P (드래그) · 소비 상자 {showC?"· 교환 후 배분 C":""}</strong>
        <svg className="plot" ref={panelRef} viewBox={`0 0 ${SW} ${SH}`} style={{ display: "block", width: "100%", height: "auto", touchAction: "none" }}>
          {niceTicks(0, VW, 6).map(v => (<line key={"gx" + v} x1={proj.toPx(v)} y1={proj.toPy(0)} x2={proj.toPx(v)} y2={proj.toPy(VH)} stroke={T.grid} strokeWidth="1" />))}
          {niceTicks(0, VH, 6).map(v => (<line key={"gy" + v} x1={proj.toPx(0)} y1={proj.toPy(v)} x2={proj.toPx(VW)} y2={proj.toPy(v)} stroke={T.grid} strokeWidth="1" />))}

          <path d={ppfCurvePath} fill="none" stroke={T.purple} strokeWidth="2.8" />
          <line x1={proj.toPx(0)} y1={proj.toPy(Hc)} x2={proj.toPx(Wc)} y2={proj.toPy(Hc)} stroke={T.faint} strokeWidth="1.4" strokeDasharray="4,4" />
          <line x1={proj.toPx(Wc)} y1={proj.toPy(Hc)} x2={proj.toPx(Wc)} y2={proj.toPy(0)} stroke={T.faint} strokeWidth="1.4" strokeDasharray="4,4" />

          <rect x={boxPx.x} y={boxPx.y} width={boxPx.w} height={boxPx.h} fill={T.surface} fillOpacity="0.6" stroke={T.muted} strokeWidth="1.4" />

          <clipPath id="inside"><rect x={boxPx.x} y={boxPx.y} width={boxPx.w} height={boxPx.h}/></clipPath>
        {stage===1&&phase===1&&<g clipPath="url(#inside)">
          <polygon points={region.join(" ")} fill={T.green} fillOpacity=".32"/>
          <path d={icRefAPath} fill="none" stroke={T.blue} strokeWidth="1.6" strokeDasharray="4,3" opacity="0.85" />
          <path d={icRefEPath} fill="none" stroke={T.pink} strokeWidth="1.6" strokeDasharray="4,3" opacity="0.85" />
</g>}
        {showC&&<>
          <path d={consCurvePath} fill="none" stroke={T.teal} strokeWidth="2" strokeDasharray="2,4" opacity="0.7" />
          {segment.found && <path d={segPath} fill="none" stroke={T.yellow} strokeWidth="3.6" strokeLinecap="round" opacity="0.95" />}


          <g clipPath="url(#inside)">
            <path d={mkPath(proj,x=>consICA_y(x,consUA(consEq.x,consEq.y)),EPS,Wc,Hc,400)} stroke={T.blue} strokeWidth="2" fill="none"/>
            <path d={mkPath(proj,x=>consICE_y(x,consUE(consEq.x,consEq.y,Wc,Hc),Wc,Hc),EPS,Wc,Hc,400)} stroke={T.pink} strokeWidth="2" fill="none"/>
          </g>
        </>}
        {stage===2&&<>
          {compare && <line {...comparison} stroke={T.green} strokeWidth="3" strokeDasharray="8 4"/>}
          <line x1={ppfTangent.x1} y1={ppfTangent.y1} x2={ppfTangent.x2} y2={ppfTangent.y2} stroke={T.orange} strokeWidth="2.4" opacity="0.95" />
          {consTangent && <line x1={consTangent.x1} y1={consTangent.y1} x2={consTangent.x2} y2={consTangent.y2} stroke={T.green} strokeDasharray="8 4" strokeWidth="3" opacity="0.95" />}
</>}
          <rect x={proj.toPx(0)} y={proj.toPy(VH)} width={GW} height={GH} fill="none" stroke={T.axis} strokeWidth="1.6" />
          {niceTicks(0, VW, 6).map(v => (<text key={"tx" + v} x={proj.toPx(v)} y={proj.toPy(0) + 18} textAnchor="middle" fontSize="15" fill={T.muted}>{v}</text>))}
          {niceTicks(0, VH, 6).map(v => (<text key={"ty" + v} x={proj.toPx(0) - 10} y={proj.toPy(v) + 4} textAnchor="end" fontSize="15" fill={T.muted}>{v}</text>))}
          <text x={proj.toPx(VW / 2)} y={proj.toPy(0) + 36} textAnchor="middle" fontSize="15" fill={T.text}>사과 생산량 Qx</text>
          <text x={proj.toPx(0) - 36} y={proj.toPy(VH / 2)} textAnchor="middle" fontSize="15" fill={T.text}
            transform={`rotate(-90 ${proj.toPx(0) - 36} ${proj.toPy(VH / 2)})`}>옷 생산량 Qy</text>

          {/* 생산점 드래그 영역 (PPF 곡선 부근) */}
          <rect x={MG.left} y={MG.top} width={GW} height={GH} fill="transparent" onMouseDown={startDragProd} onTouchStart={startDragProd} style={{ cursor: "crosshair" }} />

          <rect x={proj.toPx(endowPoint.x) - 5} y={proj.toPy(endowPoint.y) - 5} width="10" height="10" fill={T.surface} stroke={T.muted} strokeWidth="2" style={{ pointerEvents: "none" }} />
          <text x={proj.toPx(endowPoint.x)} y={proj.toPy(endowPoint.y) - 11} textAnchor="middle" fontSize="15" fill={T.muted} style={{ pointerEvents: "none" }}>g</text>
          {showC && (
            <>
              <circle cx={proj.toPx(consEq.x)} cy={proj.toPy(consEq.y)} r="6" fill={T.green} stroke={T.bg} strokeWidth="1.6" style={{ pointerEvents: "none" }} />
              <text x={proj.toPx(consEq.x) + 8} y={proj.toPy(consEq.y) + 4} fontSize="15" fontWeight="700" fill={T.green} style={{ pointerEvents: "none" }}>C</text>
            </>
          )}
          <circle cx={proj.toPx(Wc)} cy={proj.toPy(Hc)} r="7" fill={T.orange} stroke={T.bg} strokeWidth="1.6" style={{ pointerEvents: "none" }} />
          <text x={proj.toPx(Wc)} y={proj.toPy(Hc) - 12} textAnchor="middle" fontSize="15" fontWeight="700" fill={T.orange} style={{ pointerEvents: "none" }}>P</text>
        </svg>

        <div style={S.infoBar}><div style={S.infoItem}><span style={S.infoKey}>Qx,Qy</span><span style={S.infoVal}>{Wc.toFixed(2)} / {Hc.toFixed(2)}</span></div></div>
        {stage===2&&<>
        <div style={S.btnRow}>
          <button disabled={Wc<=.6} style={S.btn} onClick={() => { setAuto(false); stepProd(-0.5); }}>◀ 사과 생산 줄이기</button>
          <button disabled={Wc>=qxMax-.6} style={S.btn} onClick={() => { setAuto(false); stepProd(0.5); }}>사과 생산 늘리기 ▶</button>
          <button style={fullyEfficient ? S.btn : S.btnPrimary} onClick={() => setAuto(a => !a)} disabled={fullyEfficient}>
            {auto ? "⏸ 멈추기" : "▶ 자동으로 효율점 찾기"}
          </button>
        </div>

        <label><input type="checkbox" checked={compare} onChange={e=>setCompare(e.target.checked)}/> C의 접선을 P로 평행이동해 비교</label>
        <details><summary>생산 조건 변경</summary>
        <input aria-label="곡률" type="range" min={1.1} max={5} step={0.05} value={n} onChange={e => { setAuto(false); setN(parseFloat(e.target.value)); setGapHist([]); }} style={{ width: "100%" }} />
        <div style={S.sliderVal}>PPF 곡률 n = {n.toFixed(2)}</div>
        <div style={{ display: "flex", gap: 12 }}>
          <div style={{ flex: 1 }}>
            <input aria-label="사과 최대 생산량" type="range" min={6} max={30} step={1} value={qxInt} onChange={e => { setAuto(false); setQxInt(parseFloat(e.target.value)); setGapHist([]); }} style={{ width: "100%" }} />
            <div style={S.sliderVal}>가로절편 Qx<sub>max</sub> = {qxInt}</div>
          </div>
          <div style={{ flex: 1 }}>
            <input aria-label="옷 최대 생산량" type="range" min={6} max={30} step={1} value={qyInt} onChange={e => { setAuto(false); setQyInt(parseFloat(e.target.value)); setGapHist([]); }} style={{ width: "100%" }} />
            <div style={S.sliderVal}>세로절편 Qy<sub>max</sub> = {qyInt}</div>
          </div>
        </div>
</details>
        </>}
        <p className="detail">g에서 철수는 사과의 30%, 옷의 66%를 받습니다. 생산점 이동 시 같은 비율로 g와 계약곡선 위 C를 다시 정합니다. C는 교환을 설명하기 위한 예시이며 경쟁균형을 구한 결과는 아닙니다.</p>
      </div>
      <div className="panel" style={S.gbox}>
        {stage===1 ? <>
          <strong>생산점 P가 영희의 원점이 됩니다</strong>
          <p>상자의 가로는 사과 {Wc.toFixed(2)}개, 세로는 옷 {Hc.toFixed(2)}벌입니다. 철수는 왼쪽 아래에서, 영희는 오른쪽 위에서 읽습니다.</p>
          <div className="actions">{["상자와 초기배분 g","교환 가능 영역","계약곡선 위 C"].map((s,i)=><button key={i} aria-pressed={phase===i} onClick={()=>setPhase(i)}>{s}</button>)}</div>
          <table><thead><tr><th>{phase===2?"교환 후 C":"초기배분 g"}</th><th>사과</th><th>옷</th><th>MRS</th></tr></thead>
            <tbody>{[["철수",z.x,z.y,CA],["영희",Wc-z.x,Hc-z.y,CE]].map(([s,x,y,w])=><tr key={s}><th>{s}</th><td>{x.toFixed(2)}</td><td>{y.toFixed(2)}</td><td>{(w*y/((1-w)*x)).toFixed(3)}</td></tr>)}</tbody>
          </table>
          <div className="explain">{[
            "철수와 영희가 사과 한 개를 옷으로 평가하는 비율이 다릅니다. 누가 사과를 더 받고 싶을까요?",
            "파란 점선은 철수, 분홍 점선은 영희의 초기 무차별곡선입니다. 두 곡선 사이의 색칠한 영역 안쪽에서는 두 사람 모두 더 높은 효용을 얻습니다.",
            "노란 구간은 두 사람 모두 처음보다 나빠지지 않는 계약곡선 부분입니다. 가로좌표의 중간에 있는 C를 예로 택했습니다. 두 무차별곡선은 C에서 접합니다."
          ][phase]}</div>
          {phase===2 && <p>두 사람의 MRS가 같습니다. 그렇다면 생산할 사과와 옷의 비율도 적절할까요?</p>}
          <button className="next" onClick={()=>go(2)}>③ 생산비용과 소비자 평가 비교 →</button>
        </> : <>
          <strong>사과 한 개의 한계가치와 기회비용 · 옷 단위</strong>
          <div className="numbers">
            <div><span>MRT</span><b style={{color:T.orange}}>{mrt.toFixed(3)}</b></div>
            <div><span>MRS(중간점)</span><b style={{color:T.green}}>{mrsNow.toFixed(3)}</b></div>
            <div><span>차이 |MRT−MRS|</span><b>{Math.abs(gap).toFixed(3)}</b></div>
          </div>
          <p>주황 실선은 P에서의 생산 기회비용, 초록 점선은 C에서의 공통 한계대체율을 나타냅니다. 기울기의 절댓값을 비교하세요.</p>
          {fullyEfficient && <b style={{color:T.yellow}}>MRT ≈ MRS — 효율조건에 근접 (허용오차 0.5%)</b>}
          <Trial key={[n,Wc,Hc].join("/")} x={Wc} y={Hc} c={consEq} ax={AX} box={box} max={qxMax}/>
          <details><summary>조정 방향 해설</summary>
            {fullyEfficient?"두 접선이 거의 평행합니다.":prodDirection==="up"?"MRS > MRT입니다. 사과 생산을 조금 늘리면 소비자가 내놓을 의향이 있는 옷이 생산에 필요한 옷보다 많습니다.":"MRT > MRS입니다. 사과 생산을 조금 줄이면 소비자에게 보상하고도 옷이 남을 수 있습니다."}
          </details>
        <details open={auto||gapHist.length>1}><summary>생산점 이동에 따른 |MRT − MRS| 변화</summary>
        <svg viewBox={`0 0 ${GGW} ${GGH}`} style={{ display: "block", width: "100%", maxWidth: 400, margin: "0 auto", height: "auto", background: "#0d1520", borderRadius: 8, border: `1px solid ${T.border}` }}>
          <line x1={GPADL} y1={6} x2={GPADL} y2={GGH - GPADB} stroke={T.axis} strokeWidth="1" />
          <line x1={GPADL} y1={GGH - GPADB} x2={GGW - 8} y2={GGH - GPADB} stroke={T.axis} strokeWidth="1" />
          <text x={6} y={12} fontSize="9" fill={T.muted}>{gapMax.toFixed(1)}</text>
          <text x={6} y={GGH - GPADB} fontSize="9" fill={T.muted}>0</text>
          {gapHist.length > 1 && (
            <polyline
              fill="none" stroke={T.green} strokeWidth="2"
              points={gapHist.map((d, i) => {
                const x = GPADL + (i / Math.max(1, gapHist.length - 1)) * (GGW - GPADL - 8);
                const y = (GGH - GPADB) - (d.gap / gapMax) * (GGH - GPADB - 6);
                return `${x.toFixed(1)},${y.toFixed(1)}`;
              }).join(" ")}
            />
          )}
          {gapHist.map((d, i) => {
            const x = GPADL + (i / Math.max(1, gapHist.length - 1)) * (GGW - GPADL - 8);
            const y = (GGH - GPADB) - (d.gap / gapMax) * (GGH - GPADB - 6);
            return <circle key={i} cx={x} cy={y} r="2.4" fill={i === gapHist.length - 1 ? T.yellow : T.green} />;
          })}
          <text x={(GGW + GPADL) / 2} y={GGH - 4} textAnchor="middle" fontSize="9.5" fill={T.muted}>조정 횟수 →</text>
        </svg>

        </details>
        <p className="detail">자동 탐색은 각 생산점에서 새로 선택한 C의 공통 MRS와 MRT를 맞춥니다. 탐색 중 두 사람의 효용이 계속 증가한다고 보장할 수 없습니다.</p>
      </>}
    </div>
  </div>;
}
const S = {
  page: { background: T.bg, color: T.text, minHeight: "100vh", fontFamily: "-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif", padding: "20px 26px 28px" },
  hdr: { marginBottom: 14 },
  h1: { fontSize: "clamp(20px,2.6vw,28px)", fontWeight: 800, marginBottom: 4 },
  sub: { fontSize: 14, color: T.muted, marginBottom: 14 },
  tabs: { display: "flex", gap: 6 },
  tab: { padding: "9px 16px", borderRadius: "8px 8px 0 0", border: "1px solid transparent", background: "transparent", color: "#5a7e98", cursor: "pointer", fontSize: 13, fontFamily: "inherit", fontWeight: 600 },
  tabOn: { padding: "9px 16px", borderRadius: "8px 8px 0 0", border: `1px solid ${T.border}`, borderBottom: "none", background: T.surface, color: T.text, cursor: "pointer", fontSize: 13, fontFamily: "inherit", fontWeight: 700 },
  question: { background: "rgba(52,211,153,0.08)", border: "1px solid rgba(52,211,153,0.3)", borderRadius: 10, padding: "10px 20px", fontSize: 14, color: T.green, marginBottom: 16 },
  body2: { display: "flex", gap: 16, flexWrap: "wrap" },
  body2col: { display: "flex", flexDirection: "column", gap: 16 },
  gbox: { flex: "1 1 420px", minWidth: 0, background: T.surface, borderRadius: 12, border: `1px solid ${T.border}`, padding: 16 },
  panelTitle: { fontSize: 14, fontWeight: 700, marginBottom: 8, color: T.text },
  btnRow: { display: "flex", gap: 8, marginBottom: 8, flexWrap: "wrap", justifyContent: "center" },
  btn: { padding: "9px 16px", borderRadius: 7, border: `1px solid ${T.border}`, background: "#0d1520", color: T.text, fontSize: 13.5, cursor: "pointer", fontFamily: "inherit", fontWeight: 600 },
  btnPrimary: { padding: "9px 16px", borderRadius: 7, border: `1px solid ${T.green}`, background: "rgba(52,211,153,0.12)", color: T.green, fontSize: 13.5, cursor: "pointer", fontFamily: "inherit", fontWeight: 700 },
  note: { background: "rgba(96,165,250,0.07)", border: "1px solid rgba(96,165,250,0.3)", borderRadius: 8, padding: "9px 14px", fontSize: 13, color: "#bfdbfe", lineHeight: 1.6, marginBottom: 10 },
  sliderVal: { fontSize: 13, color: T.muted, textAlign: "center", margin: "2px 0 4px" },
  verdictBadge: { textAlign: "center", fontSize: 13.5, fontWeight: 700, border: "1px solid", borderRadius: 8, padding: "8px 10px", marginBottom: 10 },
  intuition: { background: "rgba(251,191,36,0.06)", border: "1px solid rgba(251,191,36,0.25)", borderRadius: 8, padding: "9px 14px", fontSize: 13, color: "#fde68a", lineHeight: 1.6, marginTop: 8 },
  infoBar: { display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", justifyContent: "center", background: "#0d1520", border: `1px solid ${T.border}`, borderRadius: 8, padding: "9px 14px", margin: "10px 0 0" },
  infoItem: { display: "flex", flexDirection: "column", alignItems: "center", minWidth: 70 },
  infoKey: { fontSize: 13, color: T.muted },
  infoVal: { fontSize: 14, fontWeight: 700 },
  infoDiv: { width: 1, height: 22, background: T.border },
  footer: { fontSize: 12, color: T.faint, textAlign: "center", marginTop: 18 },
};

const CSS = `
.lesson{max-width:1440px;margin:auto;padding:12px!important;min-height:0!important}
.lesson header,.actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.lesson h1{margin:0 auto 0 0;font-size:22px}
.lesson h2{font-size:19px;margin:8px 0;padding:8px 15px;background:#102927;border-left:4px solid #44dabe}
.lesson p{margin:6px 0}.compact .trial{padding:9px;margin:6px 0}.compact .trial p{margin:4px 0}.compact .trial td,.compact .trial th{padding:3px 2px}
.lesson button[aria-pressed=true],.lesson .next{background:#12504b;border-color:#4bceb6;color:#ecfff9}
.lesson button{font-size:15px}
.lesson .ec-body2,.mix{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px!important}
.lesson .panel{padding:12px!important}.ec-body2 .actions button{padding:6px 8px;font-size:14px}
.lesson svg{display:block;margin:auto;max-width:100%}
.lesson .plot{width:min(100%,530px)!important}
.compact .lesson .plot{width:min(100%,max(310px,calc(100dvh - 404px)),490px)!important}
.embedded.compact .lesson .plot{width:min(100%,355px)!important}
.compact .lesson .detail{display:none}
.actions{margin:8px 0}
.lesson table{width:100%;text-align:center;border-collapse:collapse;font-size:15px}
.lesson td,.lesson th{padding:5px 2px;border-bottom:1px solid #335060}
.lesson th{color:#97dbd0}
.trial,.explain{background:#192c3b;padding:12px;border-radius:8px;margin:10px 0;font-size:15px}
.lesson .numbers{display:flex;gap:8px;justify-content:space-evenly;flex-wrap:wrap;background:#0a141c;padding:8px}
.numbers b{display:block;font-size:21px}
.lesson summary{cursor:pointer;color:#b6ccdf;margin-top:6px}.lesson input{margin:4px 0}
@media(max-width:900px){.lesson button{font-size:14px;padding:6px}.lesson table{font-size:13px}}
@media(max-width:679px){.lesson .ec-body2,.mix{grid-template-columns:minmax(0,1fr)}.lesson h1{width:100%}.lesson h2{font-size:16px}.lesson{padding:7px!important}.lesson .panel{padding:9px!important}.lesson .plot{width:100%!important}}
`;
