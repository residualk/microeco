import { useState, useMemo, useCallback, useRef, useEffect } from "react";

/* =========================================================================
   디자인 토큰 (소비·생산 파일과 동일)
   ========================================================================= */
const T = {
  bg: "#0a0f14",
  surface: "#111820",
  border: "#1e2d3d",
  text: "#e8eef4",
  muted: "#6a8299",
  faint: "#3a5068",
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
function curvRatioForAX(AX, N = 220) {
  const LT = DEF_LT, KT = DEF_KT, AY = 1 - AX, a = AX / (1 - AX), b = AY / (1 - AY);
  const cK = Lx => (b * KT * Lx) / (a * (LT - Lx) + b * Lx);
  const qx = (Lx, Kx) => Math.pow(Math.max(0, Lx), AX) * Math.pow(Math.max(0, Kx), 1 - AX);
  const qy = (Ly, Ky) => Math.pow(Math.max(0, Ly), AY) * Math.pow(Math.max(0, Ky), 1 - AY);
  let qxMax = 0, qyMax = 0, half = null;
  const pts = [];
  for (let i = 0; i <= N; i++) {
    const Lx = Math.max(1e-6, Math.min(LT - 1e-6, (i / N) * LT));
    const Kx = cK(Lx);
    const X = qx(Lx, Kx), Y = qy(LT - Lx, KT - Kx);
    pts.push([X, Y]); if (X > qxMax) qxMax = X; if (Y > qyMax) qyMax = Y;
  }
  let bd = Infinity;
  for (const [X, Y] of pts) { const d = Math.abs(X - qxMax / 2); if (d < bd) { bd = d; half = Y / qyMax; } }
  return half;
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
  const lx = Math.max(EPS, Math.min(LT - EPS, Lx));
  const Kx = contractKx(lx, AX, box);
  return { Lx: lx, Kx, qx: prodQX(lx, Kx, AX), qy: prodQY(LT - lx, KT - Kx, AX) };
}
function lxForQx(targetQx, AX, box) {
  let lo = EPS, hi = box.LT - EPS;
  for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (ppfFromLx(m, AX, box).qx < targetQx) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
// PPF 절편 (닫힌형, 1차동차)
const qxMaxOf = (AX, box) => Math.pow(box.LT, AX) * Math.pow(box.KT, 1 - AX);
const qyMaxOf = (AX, box) => Math.pow(box.LT, 1 - AX) * Math.pow(box.KT, AX);
function prodMRT(targetQx, AX, box, h = 0.05) {
  const xm = qxMaxOf(AX, box);
  const lo = Math.max(EPS, targetQx - h), hi = Math.min(xm - EPS, targetQx + h);
  const pa = ppfFromLx(lxForQx(lo, AX, box), AX, box), pb = ppfFromLx(lxForQx(hi, AX, box), AX, box);
  return -(pb.qy - pa.qy) / (pb.qx - pa.qx);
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
  const kA = consUA(ref.x, ref.y), kE = consUE(ref.x, ref.y, Wc, Hc);
  const f = x => consICA_y(x, kA) - consICE_y(x, kE, Wc, Hc);
  const d = 0.02 * Wc;
  let dir = 0;
  if (f(Math.min(Wc - EPS, ref.x + d)) < -1e-9) dir = 1;
  else if (f(Math.max(EPS, ref.x - d)) < -1e-9) dir = -1;
  if (dir === 0) return { exists: false };
  const end = dir > 0 ? Wc - EPS : EPS;
  const N = 300;
  let prevX = ref.x, prevF = f(ref.x), closeX = end;
  for (let i = 1; i <= N; i++) {
    const x = ref.x + (end - ref.x) * i / N;
    const fx = f(x);
    if (prevF < 0 && fx >= 0) {
      let lo = prevX, hi = x;
      for (let k = 0; k < 50; k++) { const mid = (lo + hi) / 2; if (f(mid) < 0) lo = mid; else hi = mid; }
      closeX = (lo + hi) / 2;
      break;
    }
    prevX = x; prevF = fx;
  }
  return { exists: true, kA, kE, closeX };
}
// 렌즈 안에서 계약곡선이 실제로 지나가는 도달가능 구간
function findReachableSegmentGen(ref, lensInfo, Wc, Hc) {
  if (!lensInfo.exists) return { found: false };
  const { kA, kE, closeX } = lensInfo;
  const lo = Math.min(ref.x, closeX), hi = Math.max(ref.x, closeX);
  const M = 200;
  let segs = [], curStart = null;
  for (let i = 0; i <= M; i++) {
    const x = lo + (hi - lo) * i / M;
    if (x <= EPS || x >= Wc - EPS) continue;
    const ya = consICA_y(x, kA), ye = consICE_y(x, kE, Wc, Hc);
    const bLo = Math.min(ya, ye), bHi = Math.max(ya, ye);
    const cy = consContractY(x, Wc, Hc);
    const inside = cy >= bLo && cy <= bHi;
    if (inside && curStart === null) curStart = x;
    if (!inside && curStart !== null) { segs.push([curStart, x]); curStart = null; }
  }
  if (curStart !== null) segs.push([curStart, hi]);
  if (segs.length === 0) return { found: false };
  segs.sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]));
  return { found: true, widest: segs[0] };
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
  const [tab, setTab] = useState("ppf");

  return (
    <div style={S.page}>
      <style>{CSS}</style>
      <div style={S.hdr}>
        <h1 style={S.h1}>경제전체의 효율성: MRT = MRS</h1>
        <p style={S.sub}>생산가능곡선(PPF) 위 생산점을 고르면, 그 산출량이 소비 에지워스 상자의 크기가 됩니다 — 생산의 MRT와 소비의 MRS가 같아야 경제 전체가 효율적입니다</p>
        <div style={S.tabs}>
          <button style={tab === "ppf" ? S.tabOn : S.tab} onClick={() => setTab("ppf")}>① PPF ↔ 계약곡선: 거꾸로 찾기</button>
          <button style={tab === "mrt" ? S.tabOn : S.tab} onClick={() => setTab("mrt")}>② MRT = MRS 맞춰보기</button>
        </div>
      </div>

      <div style={S.question}>
        💡 <strong>오늘의 핵심 질문</strong>{"  "}
        <span style={{ color: T.text }}>
          {tab === "ppf"
            ? "PPF와 생산계약곡선은 같은 효율성을 두 가지로 표현한 것일 뿐이다 — 그렇다면 PPF를 먼저 정하고, 그걸 만드는 노동·자본 배분을 거꾸로 찾을 수 있을까?"
            : "생산을 어떻게 정해도, 소비배분이 그에 맞지 않으면 경제 전체는 비효율적이다 — 무엇을 맞춰야 할까?"}
        </span>
      </div>

      {tab === "ppf" ? <PPFTab /> : <MRTTab />}

      <div style={S.footer}>
        {tab === "ppf"
          ? "PPF 모양은 자유롭게 정함(곡률 n) — 그걸 만드는 노동·자본 배분은 거꾸로 계산 (특정 박스 크기에 묶이지 않음)"
          : "사과생산: Qx = 노동^0.75·자본^0.25 \u00a0|\u00a0 옷생산: Qy = 노동^0.25·자본^0.75 \u00a0|\u00a0 총 노동 20, 총 자본 20 \u00a0|\u00a0 소비자(철수·영희) 사과 선호비중 0.65/0.35"}
      </div>
    </div>
  );
}

/* =========================================================================
   탭1: PPF ↔ 계약곡선, 거꾸로 찾기
   PPF(곡률 자유 조절)를 먼저 정하고, 그 점을 효율적으로 만드는 노동·자본
   배분(Lx,Kx)을 거꾸로 찾아 두 등량곡선이 접하는 모습으로 확인한다.
   특정 박스 크기(예: 20×20)나 콥-더글라스 자체가 "기준"이라는 뜻은 아니다 —
   PPF와 생산계약곡선이 같은 효율성의 두 표현이라는 게 핵심이고, 이 방향(PPF→배분)
   으로도 똑같이 풀린다는 걸 보여주는 것이 목적이다.
   ========================================================================= */
/* =========================================================================
   탭1: 생산계약곡선 → PPF
   (역으로 찾은) 생산계약곡선 위에서 점을 드래그하면, 그에 대응하는 PPF 위의
   점이 함께 움직인다 — 계약곡선 위 각 점이 PPF 위 각 점과 정확히 같은
   배분을 가리킨다는 것을 양방향에 표시된 수량(Qx)으로 확인한다.
   ========================================================================= */
function PPFTab() {
  const [n, setN] = useState(2);          // 곡률 슬라이더 (내부적으로 AX로 환산)
  const [qxInt, setQxInt] = useState(20); // PPF 가로절편(사과 최대생산)
  const [qyInt, setQyInt] = useState(20); // PPF 세로절편(옷 최대생산)
  const [lxFrac, setLxFrac] = useState(0.5); // 계약곡선 위 위치(상자 대비 비율)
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

  // 좌표계: 축을 고정(0~AXIS_MAX)으로 둬서, 절편/상자가 바뀌면 그래프가 실제로
  // 커지거나 작아지는 게 보이게 한다(축이 따라 움직이면 변화가 안 보이는 착시 방지).
  const AXIS_MAX = 30;
  const projLK = useMemo(() => makeBoxProj(AXIS_MAX, AXIS_MAX), []);
  const projPPF = useMemo(() => makeBoxProj(AXIS_MAX, AXIS_MAX), []);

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

  const xIsoKx = useCallback(lx => Math.pow(cur.qx / Math.pow(Math.max(EPS, lx), AX), 1 / (1 - AX)), [cur.qx, AX]);
  const yIsoKx = useCallback(lx => {
    const Ly = LT - lx; if (Ly <= EPS) return NaN;
    const Ky = Math.pow(cur.qy / Math.pow(Ly, 1 - AX), 1 / AX);
    return KT - Ky;
  }, [cur.qy, AX, LT, KT]);

  const rts = useMemo(() => (AX / (1 - AX)) * (cur.Kx / cur.Lx), [AX, cur.Kx, cur.Lx]);

  const isoPaths = useMemo(() => {
    const sx = projLK.toPx(1) - projLK.toPx(0);
    const sy = projLK.toPy(0) - projLK.toPy(1);
    const HALF_PX = 50;
    const denom = Math.hypot(sx, rts * sy) || 1;
    const halfLx = (HALF_PX / denom);
    const build = (fn) => {
      const lo = Math.max(EPS, cur.Lx - halfLx), hi = Math.min(LT - EPS, cur.Lx + halfLx);
      const N = 60, pts = [];
      for (let i = 0; i <= N; i++) {
        const lx = lo + (hi - lo) * (i / N);
        const kx = fn(lx);
        if (!isFinite(kx) || kx < -2 || kx > KT + 2) continue;
        pts.push(`${pts.length === 0 ? "M" : "L"}${projLK.toPx(lx).toFixed(1)},${projLK.toPy(kx).toFixed(1)}`);
      }
      return { d: pts.join(" "), lo, hi };
    };
    return { x: build(xIsoKx), y: build(yIsoKx), halfLx };
  }, [projLK, xIsoKx, yIsoKx, cur.Lx, rts, LT, KT]);
  const xIsoPath = isoPaths.x.d;
  const yIsoPath = isoPaths.y.d;

  const commonTangent = useMemo(
    () => tangentSegThrough(projLK, cur.Lx, cur.Kx, -rts, Math.max(isoPaths.halfLx * 1.15, 1.2), LT, KT),
    [projLK, cur.Lx, cur.Kx, rts, isoPaths.halfLx, LT, KT]
  );

  const xLabLx = isoPaths.x.lo + (isoPaths.x.hi - isoPaths.x.lo) * 0.12;
  const yLabLx = isoPaths.y.lo + (isoPaths.y.hi - isoPaths.y.lo) * 0.85;

  const labelPts = useMemo(() => {
    const fracs = [0.12, 0.3, 0.5, 0.7, 0.88];
    return fracs.map(f => ppfFromLx(f * LT, AX, box));
  }, [AX, box, LT]);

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

  const ticksLK = niceTicks(0, AXIS_MAX, 6);
  const ticksPPFx = niceTicks(0, AXIS_MAX, 6);
  const ticksPPFy = niceTicks(0, AXIS_MAX, 6);

  return (
    <div className="ec-body2" style={S.body2}>
      <div style={S.gbox}>
        <div style={S.panelTitle}>① 생산계약곡선 — 한 에지워스 상자 안의 노동·자본 배분 (드래그)</div>
        <svg ref={panelRef} viewBox={`0 0 ${SW} ${SH}`} style={{ display: "block", width: "100%", height: "auto", touchAction: "none" }}>
          {ticksLK.map(v => (<line key={"gx" + v} x1={projLK.toPx(v)} y1={projLK.toPy(0)} x2={projLK.toPx(v)} y2={projLK.toPy(AXIS_MAX)} stroke={T.grid} strokeWidth="1" />))}
          {ticksLK.map(v => (<line key={"gy" + v} x1={projLK.toPx(0)} y1={projLK.toPy(v)} x2={projLK.toPx(AXIS_MAX)} y2={projLK.toPy(v)} stroke={T.grid} strokeWidth="1" />))}
          {/* 에지워스 상자 테두리 — 실제 LT×KT 크기로(상자가 커지고 작아지는 게 보임) */}
          <rect x={projLK.toPx(0)} y={projLK.toPy(KT)} width={projLK.toPx(LT) - projLK.toPx(0)} height={projLK.toPy(0) - projLK.toPy(KT)} fill="none" stroke={T.muted} strokeWidth="1.6" />
          <path d={contractPath} fill="none" stroke={T.purple} strokeWidth="2.8" />
          {labelPts.map((p, i) => (
            <g key={"lab" + i}>
              <circle cx={projLK.toPx(p.Lx)} cy={projLK.toPy(p.Kx)} r="3.5" fill={T.muted} />
              <text x={projLK.toPx(p.Lx) + 6} y={projLK.toPy(p.Kx) - 6} fontSize="13" fill={T.muted}>Qx={p.qx.toFixed(1)}</text>
            </g>
          ))}
          <path d={xIsoPath} fill="none" stroke={T.blue} strokeWidth="2.2" opacity="0.95" />
          <path d={yIsoPath} fill="none" stroke={T.pink} strokeWidth="2.2" opacity="0.95" />
          {/* 접점에서의 공통 접선 (두 등량곡선이 공유) */}
          <line x1={commonTangent.x1} y1={commonTangent.y1} x2={commonTangent.x2} y2={commonTangent.y2}
            stroke={T.orange} strokeWidth="1.8" strokeDasharray="5,4" opacity="0.9" />
          <text x={projLK.toPx(xLabLx)} y={projLK.toPy(Math.min(KT - 1, xIsoKx(xLabLx))) - 8} textAnchor="middle" fontSize="13" fontWeight="700" fill={T.blue}>Qx={cur.qx.toFixed(1)}</text>
          <text x={projLK.toPx(yLabLx)} y={projLK.toPy(Math.max(1, yIsoKx(yLabLx))) - 8} textAnchor="middle" fontSize="13" fontWeight="700" fill={T.pink}>Qy={cur.qy.toFixed(1)}</text>
          <rect x={projLK.toPx(0)} y={projLK.toPy(AXIS_MAX)} width={GW} height={GH} fill="none" stroke={T.axis} strokeWidth="1.6" />
          {ticksLK.map(v => (<text key={"tx" + v} x={projLK.toPx(v)} y={projLK.toPy(0) + 18} textAnchor="middle" fontSize="13" fill={T.muted}>{v}</text>))}
          {ticksLK.map(v => (<text key={"ty" + v} x={projLK.toPx(0) - 10} y={projLK.toPy(v) + 4} textAnchor="end" fontSize="13" fill={T.muted}>{v}</text>))}
          <text x={projLK.toPx(AXIS_MAX / 2)} y={projLK.toPy(0) + 36} textAnchor="middle" fontSize="13" fill={T.text}>Lx (사과생산 노동)</text>
          <text x={projLK.toPx(0) - 36} y={projLK.toPy(AXIS_MAX / 2)} textAnchor="middle" fontSize="13" fill={T.text}
            transform={`rotate(-90 ${projLK.toPx(0) - 36} ${projLK.toPy(AXIS_MAX / 2)})`}>Kx (사과생산 자본)</text>
          <text x={projLK.toPx(0) + 3} y={projLK.toPy(0) - 5} fontSize="13" fill={T.faint}>철수↙</text>
          <text x={projLK.toPx(LT) - 3} y={projLK.toPy(KT) + 13} textAnchor="end" fontSize="13" fill={T.faint}>영희↗</text>
          <rect x={MG.left} y={MG.top} width={GW} height={GH} fill="transparent" onMouseDown={startDrag} onTouchStart={startDrag} style={{ cursor: "crosshair" }} />
          <circle cx={projLK.toPx(cur.Lx)} cy={projLK.toPy(cur.Kx)} r="7" fill={T.orange} stroke={T.bg} strokeWidth="1.6" style={{ pointerEvents: "none" }} />
        </svg>
      </div>

      <div style={S.gbox}>
        <div style={S.panelTitle}>② 그 배분이 만드는 PPF 위의 점</div>
        <svg viewBox={`0 0 ${SW} ${SH}`} style={{ display: "block", width: "100%", height: "auto" }}>
          {ticksPPFx.map(v => (<line key={"gx" + v} x1={projPPF.toPx(v)} y1={projPPF.toPy(0)} x2={projPPF.toPx(v)} y2={projPPF.toPy(AXIS_MAX)} stroke={T.grid} strokeWidth="1" />))}
          {ticksPPFy.map(v => (<line key={"gy" + v} x1={projPPF.toPx(0)} y1={projPPF.toPy(v)} x2={projPPF.toPx(AXIS_MAX)} y2={projPPF.toPy(v)} stroke={T.grid} strokeWidth="1" />))}
          <path d={ppfPath} fill="none" stroke={T.teal} strokeWidth="2.8" />
          {labelPts.map((p, i) => (
            <g key={"lab" + i}>
              <circle cx={projPPF.toPx(p.qx)} cy={projPPF.toPy(p.qy)} r="3.5" fill={T.muted} />
              <text x={projPPF.toPx(p.qx) + 6} y={projPPF.toPy(p.qy) - 6} fontSize="13" fill={T.muted}>Qx={p.qx.toFixed(1)}</text>
            </g>
          ))}
          {/* MRT 접선 */}
          {(() => {
            const seg = tangentSegThrough(projPPF, cur.qx, cur.qy, -prodMRT(cur.qx, AX, box), AXIS_MAX * 0.16, AXIS_MAX, AXIS_MAX);
            return <line x1={seg.x1} y1={seg.y1} x2={seg.x2} y2={seg.y2} stroke={T.orange} strokeWidth="2.2" opacity="0.85" />;
          })()}
          <rect x={projPPF.toPx(0)} y={projPPF.toPy(AXIS_MAX)} width={GW} height={GH} fill="none" stroke={T.axis} strokeWidth="1.6" />
          {ticksPPFx.map(v => (<text key={"tx" + v} x={projPPF.toPx(v)} y={projPPF.toPy(0) + 18} textAnchor="middle" fontSize="13" fill={T.muted}>{v}</text>))}
          {ticksPPFy.map(v => (<text key={"ty" + v} x={projPPF.toPx(0) - 10} y={projPPF.toPy(v) + 4} textAnchor="end" fontSize="13" fill={T.muted}>{v}</text>))}
          <text x={projPPF.toPx(AXIS_MAX / 2)} y={projPPF.toPy(0) + 36} textAnchor="middle" fontSize="13" fill={T.text}>Qx (사과)</text>
          <text x={projPPF.toPx(0) - 36} y={projPPF.toPy(AXIS_MAX / 2)} textAnchor="middle" fontSize="13" fill={T.text}
            transform={`rotate(-90 ${projPPF.toPx(0) - 36} ${projPPF.toPy(AXIS_MAX / 2)})`}>Qy (옷)</text>
          <circle cx={projPPF.toPx(cur.qx)} cy={projPPF.toPy(cur.qy)} r="7" fill={T.orange} stroke={T.bg} strokeWidth="1.6" />
          <text x={projPPF.toPx(cur.qx)} y={projPPF.toPy(cur.qy) - 13} textAnchor="middle" fontSize="13" fontWeight="700" fill={T.orange}>Qx={cur.qx.toFixed(1)}</text>
        </svg>
        <div style={S.infoBar}>
          <div style={S.infoItem}><span style={S.infoKey}>Lx,Kx</span><span style={S.infoVal}>{cur.Lx.toFixed(2)} / {cur.Kx.toFixed(2)}</span></div>
          <div style={S.infoDiv} />
          <div style={S.infoItem}><span style={S.infoKey}>Qx,Qy</span><span style={S.infoVal}>{cur.qx.toFixed(2)} / {cur.qy.toFixed(2)}</span></div>
          <div style={S.infoDiv} />
          <div style={S.infoItem}><span style={S.infoKey}>MRT</span><span style={{ ...S.infoVal, color: T.orange }}>{prodMRT(cur.qx, AX, box).toFixed(3)}</span></div>
        </div>
        <input type="range" min={1} max={5} step={0.1} value={n} onChange={e => setN(parseFloat(e.target.value))} style={{ width: "100%" }} />
        <div style={S.sliderVal}>PPF 곡률 n = {n.toFixed(1)} (콥-더글라스 지수 AX = {AX.toFixed(3)})</div>
        <div style={{ display: "flex", gap: 12 }}>
          <div style={{ flex: 1 }}>
            <input type="range" min={6} max={30} step={1} value={qxInt} onChange={e => setQxInt(parseFloat(e.target.value))} style={{ width: "100%" }} />
            <div style={S.sliderVal}>가로절편 Qx<sub>max</sub> = {qxInt}</div>
          </div>
          <div style={{ flex: 1 }}>
            <input type="range" min={6} max={30} step={1} value={qyInt} onChange={e => setQyInt(parseFloat(e.target.value))} style={{ width: "100%" }} />
            <div style={S.sliderVal}>세로절편 Qy<sub>max</sub> = {qyInt}</div>
          </div>
        </div>
        <div style={S.intuition}>
          <span style={{ fontWeight: 700 }}>💡 쉽게 말하면:</span> 왼쪽은 <b>하나의 고정된 에지워스 상자</b>입니다. 그 안에서
          노동·자본을 효율적으로 나누는 자취(보라색 계약곡선)는 왼쪽 아래 모서리(철수)에서 오른쪽 위 모서리(영희)까지
          매끄럽게 이어집니다 — 굴절이 없습니다. 이 계약곡선 위의 각 점에서 사과·옷 생산량을 읽어 산출량 공간에 그대로
          옮긴 것이 오른쪽 PPF입니다. 점을 드래그하면 양쪽 주황 점이 함께 움직입니다 — <b>계약곡선과 PPF는 같은
          효율성을 노동·자본 공간과 산출량 공간에서 각각 본 것</b>일 뿐입니다. 곡률 n을 키우면(=AX를 1쪽으로) 사과생산이
          더 노동집약적이 되어 PPF가 더 강하게 휩니다. 두 절편 슬라이더로 사과·옷의 최대생산량을
          따로 정하면(예: 20과 39) 45°선에 대칭이 아닌 <b>비대칭 PPF</b>도 만들 수 있습니다.
        </div>
      </div>
    </div>
  );
}



/* =========================================================================
   탭2: MRT = MRS 맞춰보기 — 경제전체의 효율성
   ========================================================================= */
function MRTTab() {
  const [n, setN] = useState(2.5);                          // PPF 곡률
  const [qxInt, setQxInt] = useState(20);                  // PPF 가로절편
  const [qyInt, setQyInt] = useState(20);                  // PPF 세로절편
  const [prodXFrac, setProdXFrac] = useState(0.5);         // 생산점 위치(절편 대비 비율)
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
  const AXIS_MAX = 30;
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
      const x = Math.max(0.6, Math.min(qxMax - 0.6, f * qxMax + delta));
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

  const boxPx = { x: proj.toPx(0), y: proj.toPy(Hc), w: proj.toPx(Wc) - proj.toPx(0), h: proj.toPy(0) - proj.toPy(Hc) };
  const verdictColor = fullyEfficient ? T.yellow : !consEq.found ? T.muted : T.green;

  // 격차 추이 미니그래프 좌표
  const gapMax = Math.max(0.5, ...gapHist.map(d => d.gap));
  const GGW = 360, GGH = 84, GPADL = 30, GPADB = 18;

  return (
    <div style={S.body2col}>
      <div style={S.gbox}>
        <div style={S.panelTitle}>생산점 a를 옮기면 박스·초기배분·소비균형이 모두 다시 잡힙니다 — MRT와 MRS가 나란해질 때까지</div>
        <svg ref={panelRef} viewBox={`0 0 ${SW} ${SH}`} style={{ display: "block", width: "100%", height: "auto", touchAction: "none" }}>
          {niceTicks(0, VW, 6).map(v => (<line key={"gx" + v} x1={proj.toPx(v)} y1={proj.toPy(0)} x2={proj.toPx(v)} y2={proj.toPy(VH)} stroke={T.grid} strokeWidth="1" />))}
          {niceTicks(0, VH, 6).map(v => (<line key={"gy" + v} x1={proj.toPx(0)} y1={proj.toPy(v)} x2={proj.toPx(VW)} y2={proj.toPy(v)} stroke={T.grid} strokeWidth="1" />))}

          <path d={ppfCurvePath} fill="none" stroke={T.purple} strokeWidth="2.8" />
          <line x1={proj.toPx(0)} y1={proj.toPy(Hc)} x2={proj.toPx(Wc)} y2={proj.toPy(Hc)} stroke={T.faint} strokeWidth="1.4" strokeDasharray="4,4" />
          <line x1={proj.toPx(Wc)} y1={proj.toPy(Hc)} x2={proj.toPx(Wc)} y2={proj.toPy(0)} stroke={T.faint} strokeWidth="1.4" strokeDasharray="4,4" />

          <rect x={boxPx.x} y={boxPx.y} width={boxPx.w} height={boxPx.h} fill={T.surface} fillOpacity="0.6" stroke={T.muted} strokeWidth="1.4" />
          <path d={consCurvePath} fill="none" stroke={T.teal} strokeWidth="2" strokeDasharray="2,4" opacity="0.7" />
          {segment.found && <path d={segPath} fill="none" stroke={T.yellow} strokeWidth="3.6" strokeLinecap="round" opacity="0.95" />}
          <path d={icRefAPath} fill="none" stroke={T.blue} strokeWidth="1.6" strokeDasharray="4,3" opacity="0.85" />
          <path d={icRefEPath} fill="none" stroke={T.pink} strokeWidth="1.6" strokeDasharray="4,3" opacity="0.85" />

          {/* g(초기배분) ↔ 소비균형점(구간 중간) 잇는 거래선 */}
          {consEq.found && (
            <line x1={proj.toPx(endowPoint.x)} y1={proj.toPy(endowPoint.y)} x2={proj.toPx(consEq.x)} y2={proj.toPy(consEq.y)} stroke={T.faint} strokeWidth="1.6" />
          )}

          <line x1={ppfTangent.x1} y1={ppfTangent.y1} x2={ppfTangent.x2} y2={ppfTangent.y2} stroke={T.orange} strokeWidth="2.4" opacity="0.95" />
          {consTangent && <line x1={consTangent.x1} y1={consTangent.y1} x2={consTangent.x2} y2={consTangent.y2} stroke={T.green} strokeWidth="2.4" opacity="0.95" />}

          <rect x={proj.toPx(0)} y={proj.toPy(VH)} width={GW} height={GH} fill="none" stroke={T.axis} strokeWidth="1.6" />
          {niceTicks(0, VW, 6).map(v => (<text key={"tx" + v} x={proj.toPx(v)} y={proj.toPy(0) + 18} textAnchor="middle" fontSize="13" fill={T.muted}>{v}</text>))}
          {niceTicks(0, VH, 6).map(v => (<text key={"ty" + v} x={proj.toPx(0) - 10} y={proj.toPy(v) + 4} textAnchor="end" fontSize="13" fill={T.muted}>{v}</text>))}
          <text x={proj.toPx(VW / 2)} y={proj.toPy(0) + 36} textAnchor="middle" fontSize="13" fill={T.text}>사과 생산량 Qx</text>
          <text x={proj.toPx(0) - 36} y={proj.toPy(VH / 2)} textAnchor="middle" fontSize="13" fill={T.text}
            transform={`rotate(-90 ${proj.toPx(0) - 36} ${proj.toPy(VH / 2)})`}>옷 생산량 Qy</text>
          <text x={proj.toPx(0) - 4} y={proj.toPy(0) + 16} textAnchor="end" fontSize="13" fontWeight="700" fill={T.blue}>철수(O)</text>
          <text x={proj.toPx(Wc) + 4} y={proj.toPy(Hc) - 10} textAnchor="start" fontSize="13" fontWeight="700" fill={T.pink}>영희 = 생산점 a</text>

          {/* 생산점 드래그 영역 (PPF 곡선 부근) */}
          <rect x={MG.left} y={MG.top} width={GW} height={GH} fill="transparent" onMouseDown={startDragProd} onTouchStart={startDragProd} style={{ cursor: "crosshair" }} />

          <rect x={proj.toPx(endowPoint.x) - 5} y={proj.toPy(endowPoint.y) - 5} width="10" height="10" fill={T.surface} stroke={T.muted} strokeWidth="2" style={{ pointerEvents: "none" }} />
          <text x={proj.toPx(endowPoint.x)} y={proj.toPy(endowPoint.y) - 11} textAnchor="middle" fontSize="13" fill={T.muted} style={{ pointerEvents: "none" }}>g</text>
          {consEq.found && (
            <>
              <circle cx={proj.toPx(consEq.x)} cy={proj.toPy(consEq.y)} r="6" fill={T.green} stroke={T.bg} strokeWidth="1.6" style={{ pointerEvents: "none" }} />
              <text x={proj.toPx(consEq.x) + 8} y={proj.toPy(consEq.y) + 4} fontSize="13" fontWeight="700" fill={T.green} style={{ pointerEvents: "none" }}>소비균형(중간점)</text>
            </>
          )}
          <circle cx={proj.toPx(Wc)} cy={proj.toPy(Hc)} r="7" fill={T.orange} stroke={T.bg} strokeWidth="1.6" style={{ pointerEvents: "none" }} />
          <text x={proj.toPx(Wc)} y={proj.toPy(Hc) - 12} textAnchor="middle" fontSize="13" fontWeight="700" fill={T.orange} style={{ pointerEvents: "none" }}>a</text>
        </svg>
        <input type="range" min={1} max={5} step={0.1} value={n} onChange={e => { setAuto(false); setN(parseFloat(e.target.value)); setGapHist([]); }} style={{ width: "100%" }} />
        <div style={S.sliderVal}>PPF 곡률 n = {n.toFixed(1)}</div>
        <div style={{ display: "flex", gap: 12 }}>
          <div style={{ flex: 1 }}>
            <input type="range" min={6} max={30} step={1} value={qxInt} onChange={e => { setAuto(false); setQxInt(parseFloat(e.target.value)); setGapHist([]); }} style={{ width: "100%" }} />
            <div style={S.sliderVal}>가로절편 Qx<sub>max</sub> = {qxInt}</div>
          </div>
          <div style={{ flex: 1 }}>
            <input type="range" min={6} max={30} step={1} value={qyInt} onChange={e => { setAuto(false); setQyInt(parseFloat(e.target.value)); setGapHist([]); }} style={{ width: "100%" }} />
            <div style={S.sliderVal}>세로절편 Qy<sub>max</sub> = {qyInt}</div>
          </div>
        </div>
        <div style={S.intuition}>
          <span style={{ fontWeight: 700 }}>💡 쉽게 말하면:</span> 생산점 <b>a</b>(주황)를 정하면 산출량이 그대로 소비상자가 되고,
          그 안 초기배분 <b>g</b>에서 교환하면 노란 구간(도달가능한 계약곡선)이 생깁니다. 여기서는 <b>그 구간의 중간점</b>을
          소비균형(초록)으로 잡습니다 — 계약곡선 위라 두 사람의 MRS가 같습니다. 이제 그 <b>MRS(초록 접선)</b>와
          생산의 <b>MRT(주황 접선)</b>가 나란해지도록 <b>생산점 a를 옮기면</b>, 상자도 g도 노란 구간도 중간점도 전부 다시
          잡히면서 두 접선의 차이가 줄어듭니다. 둘이 평행해지는 순간이 경제 전체의 파레토 효율입니다.
        </div>
        <div style={S.infoBar}>
          <div style={S.infoItem}><span style={S.infoKey}>Qx,Qy</span><span style={S.infoVal}>{Wc.toFixed(2)} / {Hc.toFixed(2)}</span></div>
          <div style={S.infoDiv} />
          <div style={S.infoItem}><span style={S.infoKey}>MRT</span><span style={{ ...S.infoVal, color: T.orange }}>{mrt.toFixed(3)}</span></div>
          <div style={S.infoDiv} />
          <div style={S.infoItem}><span style={S.infoKey}>MRS(중간점)</span><span style={{ ...S.infoVal, color: T.green }}>{mrsNow !== null ? mrsNow.toFixed(3) : "—"}</span></div>
          <div style={S.infoDiv} />
          <div style={S.infoItem}><span style={S.infoKey}>차이 |MRT−MRS|</span><span style={{ ...S.infoVal, color: fullyEfficient ? T.yellow : T.red }}>{gap !== null ? Math.abs(gap).toFixed(3) : "—"}</span></div>
        </div>
        <div style={S.btnRow}>
          <button style={S.btn} onClick={() => { setAuto(false); stepProd(-0.5); }}>◀ 사과 생산 줄이기</button>
          <button style={S.btn} onClick={() => { setAuto(false); stepProd(0.5); }}>사과 생산 늘리기 ▶</button>
          <button style={fullyEfficient ? S.btn : S.btnPrimary} onClick={() => setAuto(a => !a)} disabled={fullyEfficient}>
            {auto ? "⏸ 멈추기" : "▶ 자동으로 균형 찾기"}
          </button>
        </div>
      </div>

      <div style={S.gbox}>
        <div style={S.panelTitle}>지금 상태 진단</div>
        <div style={{ ...S.verdictBadge, borderColor: verdictColor, color: verdictColor }}>
          {!consEq.found
            ? "이 생산점에서는 g에서 개선되는 거래 구간이 잡히지 않습니다 — 생산점을 옮겨보세요"
            : fullyEfficient
              ? "🎉 MRT = MRS — 경제 전체가 파레토 효율적입니다!"
              : "소비는 효율적(MRS 일치) — 그러나 MRT와는 아직 다릅니다"}
        </div>
        {consEq.found && !fullyEfficient && (
          <div style={S.note}>
            MRT({mrt.toFixed(2)}) {gap > 0 ? ">" : "<"} MRS({mrsNow.toFixed(2)}) — <b>사과(X재) 생산을 {prodDirection === "down" ? "줄이세요" : "늘리세요"}</b>.
            {prodDirection === "down"
              ? " 사과 1단위를 덜 만들면 옷을 더 많이 만들 수 있는데, 소비자는 그만큼 옷을 높게 평가하지 않습니다."
              : " 사과 1단위를 더 만드는 데 드는 옷의 희생이, 소비자가 느끼는 가치보다 작습니다."}
          </div>
        )}

        {/* 격차 추이 미니 그래프 */}
        <div style={{ ...S.panelTitle, marginTop: 14, fontSize: 13 }}>거래·생산 조정에 따른 |MRT − MRS| 변화</div>
        <svg viewBox={`0 0 ${GGW} ${GGH}`} style={{ display: "block", width: "100%", maxWidth: 640, margin: "0 auto", height: "auto", background: "#0d1520", borderRadius: 8, border: `1px solid ${T.border}` }}>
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

        <div style={S.intuition}>
          <span style={{ fontWeight: 700 }}>💡 쉽게 말하면:</span> MRT(생산, "사과 1개 더 만들려면 옷을 얼마나 포기해야 하나")와
          MRS(소비, "사람들이 사과 1개를 옷 몇 개로 느끼나")가 다르면, 생산을 바꿔 모두를 더 행복하게 만들 여지가 남아
          있습니다. 위 그래프의 초록선이 0으로 내려가 노란 점이 바닥에 닿는 순간 — 더는 개선할 수 없는 MRT=MRS,
          경제 전체의 파레토 효율입니다.
        </div>
      </div>
    </div>
  );
}

/* =========================================================================
   스타일
   ========================================================================= */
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
@container (max-width: 900px) {
  .ec-body2 { flex-direction: column !important; }
}
button { transition: filter 0.15s; }
button:hover:not(:disabled) { filter: brightness(1.15); }
button:disabled { opacity: 0.45; cursor: not-allowed; }
`;
