import { useState, useMemo, useCallback, useRef, useEffect } from "react";

/* =========================================================================
   디자인 토큰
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

/* =========================================================================
   경제 모델 — 2인(철수·영희) 2재화(사과·옷) 교환경제
   콥-더글라스 비대칭 선호. 45도 대각선에 가깝되 곡률은 유지되도록 a,b 설정.
   ========================================================================= */
const W = 20, H = 20;          // 총 사과량, 총 옷량
const PA = 0.65, PB = 0.35;    // 철수의 사과 선호비중 a, 영희의 사과 선호비중 b
const P_ = PA / (1 - PA), Q_ = PB / (1 - PB);
const EPS = 1e-4;
const MARGIN = 0.3;
const clampPos = v => Math.max(EPS, v);

const UA = (x, y) => Math.pow(clampPos(x), PA) * Math.pow(clampPos(y), 1 - PA);
const UE = (x, y) => Math.pow(clampPos(W - x), PB) * Math.pow(clampPos(H - y), 1 - PB);
const MRSA = (x, y) => (PA / (1 - PA)) * (clampPos(y) / clampPos(x));
const MRSE = (x, y) => (PB / (1 - PB)) * (clampPos(H - y) / clampPos(W - x));

// 계약곡선 해석해 (MRS_A = MRS_E 를 풀어 유도)
const contractY = x => (Q_ * H * x) / (P_ * W - (P_ - Q_) * x);

const icA_y = (x, kA) => Math.pow(kA / Math.pow(clampPos(x), PA), 1 / (1 - PA));
const icE_y = (x, kE) => H - Math.pow(kE / Math.pow(clampPos(W - x), PB), 1 / (1 - PB));

function clampPoint(p) {
  return {
    x: Math.max(MARGIN, Math.min(W - MARGIN, p.x)),
    y: Math.max(MARGIN, Math.min(H - MARGIN, p.y)),
  };
}
function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

/* ---- 렌즈(상호개선영역) 탐색: 임의의 기준점에 대해 일반적으로 동작 ---- */
function findLensInfo(ref) {
  const kA = UA(ref.x, ref.y), kE = UE(ref.x, ref.y);
  const f = x => icA_y(x, kA) - icE_y(x, kE);
  const d = 0.02 * W;
  let dir = 0;
  if (f(Math.min(W - EPS, ref.x + d)) < -1e-9) dir = 1;
  else if (f(Math.max(EPS, ref.x - d)) < -1e-9) dir = -1;
  if (dir === 0) return { exists: false, kA, kE };

  const end = dir > 0 ? W - EPS : EPS;
  const N = 400;
  let prevX = ref.x, prevF = f(ref.x), closeX = end;
  for (let i = 1; i <= N; i++) {
    const x = ref.x + (end - ref.x) * i / N;
    const fx = f(x);
    if (prevF < 0 && fx >= 0) {
      let lo = prevX, hi = x;
      for (let k = 0; k < 60; k++) {
        const mid = (lo + hi) / 2;
        if (f(mid) < 0) lo = mid; else hi = mid;
      }
      closeX = (lo + hi) / 2;
      break;
    }
    prevX = x; prevF = fx;
  }
  return { exists: true, dir, kA, kE, closeX };
}

/* ---- 렌즈 내부에서 계약곡선이 실제로 지나가는 구간(들)을 찾는다 ---- */
function findReachableSegment(ref, lensInfo) {
  if (!lensInfo.exists) return { found: false, hasLens: false };
  const { kA, kE, closeX } = lensInfo;
  const lo = Math.min(ref.x, closeX), hi = Math.max(ref.x, closeX);
  const M = 260;
  let segs = [], curStart = null;
  for (let i = 0; i <= M; i++) {
    const x = lo + (hi - lo) * i / M;
    if (x <= EPS || x >= W - EPS) continue;
    const ya = icA_y(x, kA), ye = icE_y(x, kE);
    const bLo = Math.min(ya, ye), bHi = Math.max(ya, ye);
    const cy = contractY(x);
    const inside = cy >= bLo && cy <= bHi;
    if (inside && curStart === null) curStart = x;
    if (!inside && curStart !== null) { segs.push([curStart, x]); curStart = null; }
  }
  if (curStart !== null) segs.push([curStart, hi]);
  if (segs.length === 0) return { found: false, hasLens: true };
  segs.sort((s1, s2) => (s2[1] - s2[0]) - (s1[1] - s1[0]));
  const [s, e] = segs[0];
  return { found: true, hasLens: true, widest: [s, e], xMid: (s + e) / 2 };
}

/* ---- 무차별곡선이 화면 전체에 걸쳐 너무 길게 그려지지 않도록,
   기준점·교차점(렌즈 경계)·그리고 지금 탐색 중인 점(point)을 모두 포함하는
   적당한 길이로만 그릴 범위를 계산. 렌즈가 없는(이미 효율적인) 기준점이라도
   point가 멀어지면 그만큼 범위가 따라가며, 항상 그려질 최소 전체 길이를 보장. ---- */
const IC_MIN_TOTAL = W * 0.14;
const IC_MIN_TOTAL_NO_LENS = W * 0.36; // 기준점 자체가 이미 효율적(렌즈 없음)일 때의 기본 최소폭 — 더 넉넉하게

function computeICRange(reference, point, lensInfo) {
  let lo, hi;
  if (!lensInfo.exists) {
    lo = reference.x; hi = reference.x;
  } else {
    lo = Math.min(reference.x, lensInfo.closeX);
    hi = Math.max(reference.x, lensInfo.closeX);
  }
  // 지금 탐색 중인 point도 항상 시야에 포함되도록 범위를 넓힌다
  lo = Math.min(lo, point.x);
  hi = Math.max(hi, point.x);
  const pad = Math.max((hi - lo) * 0.6, W * 0.025);
  let rangeLo = lo - pad, rangeHi = hi + pad;
  const minTotal = lensInfo.exists ? IC_MIN_TOTAL : IC_MIN_TOTAL_NO_LENS;
  if (rangeHi - rangeLo < minTotal) {
    const cx = (rangeLo + rangeHi) / 2;
    rangeLo = cx - minTotal / 2;
    rangeHi = cx + minTotal / 2;
  }
  return [Math.max(EPS, rangeLo), Math.min(W - EPS, rangeHi)];
}

/* =========================================================================
   SVG 좌표계 — 뷰 윈도우(view)에 따라 동적으로 매핑 (수동 확대용)
   ========================================================================= */
const SW = 580, SH = 546;
const MG = { top: 36, right: 60, bottom: 50, left: 60 };
const GW = 460, GH = 460;
const FULL_VIEW = { x0: 0, y0: 0, x1: W, y1: H };

function makeProj(view) {
  const spanX = Math.max(1e-6, view.x1 - view.x0);
  const spanY = Math.max(1e-6, view.y1 - view.y0);
  const toPx = x => MG.left + ((x - view.x0) / spanX) * GW;
  const toPy = y => SH - MG.bottom - ((y - view.y0) / spanY) * GH;
  const fromPx = (px, py) => ({
    x: view.x0 + ((px - MG.left) / GW) * spanX,
    y: view.y0 + ((SH - MG.bottom - py) / GH) * spanY,
  });
  return { toPx, toPy, fromPx, view };
}

// "보기 좋은" 눈금 값 자동 생성 (확대 정도에 따라 0.5 / 1 / 2 / 5 단위로 전환)
function niceTicks(min, max, target = 5) {
  const range = Math.max(1e-6, max - min);
  const raw = range / target;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  let step;
  if (norm < 1.5) step = mag;
  else if (norm < 3) step = 2 * mag;
  else if (norm < 7) step = 5 * mag;
  else step = 10 * mag;
  const start = Math.ceil(min / step) * step;
  const out = [];
  for (let v = start; v <= max + step * 1e-6; v += step) out.push(Math.round(v * 1e6) / 1e6);
  return out;
}

function mkCurvePath(proj, yFn, x0, x1, N = 140) {
  let d = "", on = false;
  const yMin = proj.view.y0 - (proj.view.y1 - proj.view.y0) * 0.4;
  const yMax = proj.view.y1 + (proj.view.y1 - proj.view.y0) * 0.4;
  for (let i = 0; i <= N; i++) {
    const x = x0 + (x1 - x0) * i / N;
    const y = yFn(x);
    if (!isFinite(y) || y < yMin || y > yMax) { on = false; continue; }
    const px = proj.toPx(x), py = proj.toPy(y);
    d += (on ? "L" : "M") + px.toFixed(1) + "," + py.toFixed(1);
    on = true;
  }
  return d;
}

// 접선 + Δx/Δy 브래킷용 좌표 계산 — 점(px,py)을 지나는 기울기 slope 직선 위에서
// "접선을 따라 일정한 유클리드 길이(halfLenEuclid)"만큼 떨어진 두 점을 구한다.
// (단순히 x축 기준 고정폭을 쓰면 기울기가 가파른 점에서 dx가 작아도 dy가 커져
//  실제 곡선에서 멀리 벗어나 버리므로, dx = halfLenEuclid/√(1+slope²) 로 보정한다)
function tangentBracket(px, py, slope, halfLenEuclid) {
  const norm = Math.sqrt(1 + slope * slope);
  const dx = halfLenEuclid / norm;
  let xL = Math.max(EPS, px - dx);
  let xR = Math.min(W - EPS, px + dx);
  let yL = py + slope * (xL - px);
  let yR = py + slope * (xR - px);
  yL = Math.max(EPS, Math.min(H - EPS, yL));
  yR = Math.max(EPS, Math.min(H - EPS, yR));
  return { xL, yL, xR, yR };
}

function mkLensPath(proj, ref, lensInfo) {
  if (!lensInfo.exists) return "";
  const { kA, kE, closeX } = lensInfo;
  const lo = Math.min(ref.x, closeX), hi = Math.max(ref.x, closeX);
  const N = 56;
  const upper = [], lower = [];
  for (let i = 0; i <= N; i++) {
    const x = lo + (hi - lo) * i / N;
    const ya = icA_y(x, kA), ye = icE_y(x, kE);
    upper.push([x, Math.max(0, Math.min(H, Math.max(ya, ye)))]);
    lower.push([x, Math.max(0, Math.min(H, Math.min(ya, ye)))]);
  }
  const pts = upper.concat(lower.slice().reverse());
  return pts.map(([x, y], i) => {
    const px = proj.toPx(x), py = proj.toPy(y);
    return (i === 0 ? "M" : "L") + px.toFixed(1) + "," + py.toFixed(1);
  }).join(" ") + " Z";
}

/* ---- 적응형 확대(zoom) 윈도우 계산 ---- */
function clampView(cx, cy, span) {
  span = Math.min(span, W);
  let x0 = cx - span / 2, x1 = cx + span / 2;
  let y0 = cy - span / 2, y1 = cy + span / 2;
  if (x0 < 0) { x1 -= x0; x0 = 0; }
  if (x1 > W) { x0 -= (x1 - W); x1 = W; }
  if (y0 < 0) { y1 -= y0; y0 = 0; }
  if (y1 > H) { y0 -= (y1 - H); y1 = H; }
  x0 = Math.max(0, x0); y0 = Math.max(0, y0);
  x1 = Math.min(W, x1); y1 = Math.min(H, y1);
  return { x0, y0, x1, y1 };
}

// 수동 확대 — 사용자가 +/- 로 단계를 직접 선택 (자동 판정 없음)
const ZOOM_LEVELS = [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];

function computeManualView(reference, zoomIdx) {
  const span = W / ZOOM_LEVELS[zoomIdx];
  return clampView(reference.x, reference.y, span);
}

/* =========================================================================
   메인 컴포넌트
   ========================================================================= */
export default function EdgeworthExchange() {
  const [tab, setTab] = useState("trade");
  const [history, setHistory] = useState([{ x: 5, y: 14 }]);
  const [point, setPoint] = useState({ x: 5, y: 14 });
  const [showFullCurve, setShowFullCurve] = useState(false);
  const [dragging, setDragging] = useState(null);
  const [playing, setPlaying] = useState(false);
  const [zoomIdx, setZoomIdx] = useState(0); // ZOOM_LEVELS 인덱스, 0 = 전체보기(1×)
  const [view, setView] = useState(FULL_VIEW);
  const [revealT, setRevealT] = useState(1); // 0~1, 거래 확정 시 0에서 시작해 곡선이 점진적으로 그려짐
  const svgRef = useRef(null);
  const animRef = useRef(null);
  const zoomAnimRef = useRef(null);
  const revealAnimRef = useRef(null);
  const dragRef = useRef(null);
  const viewRef = useRef(FULL_VIEW);
  useEffect(() => { dragRef.current = dragging; }, [dragging]);
  useEffect(() => { viewRef.current = view; }, [view]);

  const reference = history[history.length - 1];
  const locked = history.length > 1;

  const lensInfo = useMemo(() => findLensInfo(reference), [reference]);
  const segment = useMemo(() => findReachableSegment(reference, lensInfo), [reference, lensInfo]);

  // 과거(=현재 기준점 이전) 라운드들의 무차별곡선·도달가능구간 — 항상 흐리게 유지
  const historicalData = useMemo(() => {
    return history.slice(0, -1).map(p => {
      const li = findLensInfo(p);
      const seg = findReachableSegment(p, li);
      const range = computeICRange(p, p, li);
      return { p, li, seg, range };
    });
  }, [history]);

  // 현재 도달가능구간의 두 끝점 분류: 어느 쪽이 "철수 이득 0"/"영희 이득 0" 인지
  const extremeInfo = useMemo(() => {
    if (!segment.found) return null;
    const [s, e] = segment.widest;
    const kA0 = UA(reference.x, reference.y), kE0 = UE(reference.x, reference.y);
    const classify = x => {
      const y = contractY(x);
      const dA = Math.abs(UA(x, y) - kA0), dE = Math.abs(UE(x, y) - kE0);
      return dA < dE ? "A" : "E"; // 'A' = 철수 효용 불변(철수 이득 0), 'E' = 영희 효용 불변(영희 이득 0)
    };
    const sType = classify(s), eType = classify(e);
    const zeroForA = sType === "A" ? s : e;  // 철수 이득 0 지점 (영희만 이득)
    const zeroForE = sType === "E" ? s : e;  // 영희 이득 0 지점 (철수만 이득)
    return { zeroForA, zeroForE };
  }, [segment, reference]);

  /* ---- 수동 확대: zoomIdx가 바뀌거나 기준점이 바뀔 때 부드럽게 전환 ---- */
  const targetView = useMemo(
    () => computeManualView(reference, zoomIdx),
    [reference, zoomIdx]
  );
  useEffect(() => {
    if (zoomAnimRef.current) { clearInterval(zoomAnimRef.current); zoomAnimRef.current = null; }
    const start = { ...viewRef.current };
    const end = targetView;
    const changeAmt = Math.abs(start.x0 - end.x0) + Math.abs(start.x1 - end.x1) + Math.abs(start.y0 - end.y0) + Math.abs(start.y1 - end.y1);
    if (changeAmt < 1e-3) return;
    let t = 0;
    zoomAnimRef.current = setInterval(() => {
      t += 0.025; // 이전 속도로 복원
      if (t >= 1) {
        setView(end);
        clearInterval(zoomAnimRef.current); zoomAnimRef.current = null;
        return;
      }
      const e = 1 - Math.pow(1 - t, 3);
      setView({
        x0: start.x0 + (end.x0 - start.x0) * e,
        x1: start.x1 + (end.x1 - start.x1) * e,
        y0: start.y0 + (end.y0 - start.y0) * e,
        y1: start.y1 + (end.y1 - start.y1) * e,
      });
    }, 20);
  }, [targetView]);
  useEffect(() => () => { if (zoomAnimRef.current) clearInterval(zoomAnimRef.current); }, []);

  const proj = useMemo(() => makeProj(view), [view]);

  // 과거 라운드들의 흐린 무차별곡선·도달구간 path
  const historicalPaths = useMemo(() => historicalData.map(hd => ({
    icA: mkCurvePath(proj, x => icA_y(x, UA(hd.p.x, hd.p.y)), hd.range[0], hd.range[1], 80),
    icE: mkCurvePath(proj, x => icE_y(x, UE(hd.p.x, hd.p.y)), hd.range[0], hd.range[1], 80),
    seg: hd.seg.found ? mkCurvePath(proj, contractY, hd.seg.widest[0], hd.seg.widest[1], 60) : "",
  })), [proj, historicalData]);

  const lensPath = useMemo(() => mkLensPath(proj, reference, lensInfo), [proj, reference, lensInfo]);
  const segmentPath = useMemo(
    () => (segment.found ? mkCurvePath(proj, contractY, segment.widest[0], segment.widest[1], 90) : ""),
    [proj, segment]
  );
  // 무차별곡선은 기준점·렌즈경계·지금 탐색 중인 점(point)을 모두 포함하는 범위로만 — 화면 전체로 늘어지지 않게
  const icFullRange = useMemo(() => computeICRange(reference, point, lensInfo), [reference, point, lensInfo]);
  const icSampleRange = useMemo(() => {
    const cx = reference.x;
    return [
      cx + (icFullRange[0] - cx) * revealT,
      cx + (icFullRange[1] - cx) * revealT,
    ];
  }, [icFullRange, reference, revealT]);

  const verdict = useMemo(() => {
    const kA0 = UA(reference.x, reference.y), kE0 = UE(reference.x, reference.y);
    const kA1 = UA(point.x, point.y), kE1 = UE(point.x, point.y);
    const dA = kA1 - kA0, dE = kE1 - kE0;
    const eps = 2e-3;
    const mrsA = MRSA(point.x, point.y), mrsE = MRSE(point.x, point.y);
    const efficient = Math.abs(mrsA - mrsE) < 0.025 * Math.max(mrsA, mrsE, 0.1);
    let status = "same";
    if (Math.abs(dA) >= eps || Math.abs(dE) >= eps) {
      status = (dA >= -eps && dE >= -eps) ? "improve" : "worse";
    }
    return {
      dA, dE, mrsA, mrsE, efficient: efficient && status !== "worse", status,
      aGain: dA > eps, eGain: dE > eps, // 이득(양수 변화)을 본 쪽만 — 손해/무변화는 false
    };
  }, [point, reference]);

  const icRefAPath = useMemo(
    () => mkCurvePath(proj, x => icA_y(x, UA(reference.x, reference.y)), icSampleRange[0], icSampleRange[1]),
    [proj, reference, icSampleRange]
  );
  const icRefEPath = useMemo(
    () => mkCurvePath(proj, x => icE_y(x, UE(reference.x, reference.y)), icSampleRange[0], icSampleRange[1]),
    [proj, reference, icSampleRange]
  );
  const contractFullPath = useMemo(() => mkCurvePath(proj, contractY, EPS, W - EPS, 200), [proj]);

  const icPointAPath = useMemo(
    () => mkCurvePath(proj, x => icA_y(x, UA(point.x, point.y)), icSampleRange[0], icSampleRange[1]),
    [proj, point, icSampleRange]
  );
  const icPointEPath = useMemo(
    () => mkCurvePath(proj, x => icE_y(x, UE(point.x, point.y)), icSampleRange[0], icSampleRange[1]),
    [proj, point, icSampleRange]
  );

  /* ---- 드래그 처리 ---- */
  useEffect(() => {
    if (!dragging) return;
    const move = e => {
      e.preventDefault();
      const t = e.touches ? e.touches[0] : e;
      const rect = svgRef.current.getBoundingClientRect();
      const px = ((t.clientX - rect.left) / rect.width) * SW;
      const py = ((t.clientY - rect.top) / rect.height) * SH;
      const p = clampPoint(makeProj(viewRef.current).fromPx(px, py));
      if (dragRef.current === "ref" && !locked) { setHistory([p]); setPoint(p); }
      else if (dragRef.current === "point") { setPoint(p); }
    };
    const up = () => setDragging(null);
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
  }, [dragging, locked]);

  const startDragPoint = useCallback(e => {
    if (playing) return;
    e.preventDefault();
    const t = e.touches ? e.touches[0] : e;
    const rect = svgRef.current.getBoundingClientRect();
    const px = ((t.clientX - rect.left) / rect.width) * SW;
    const py = ((t.clientY - rect.top) / rect.height) * SH;
    setPoint(clampPoint(makeProj(viewRef.current).fromPx(px, py)));
    setDragging("point");
  }, [playing]);

  const startDragRef = useCallback(e => {
    if (playing || locked) return;
    e.preventDefault();
    e.stopPropagation();
    setDragging("ref");
  }, [playing, locked]);

  /* ---- 라운드 컨트롤 ---- */
  const stopAnim = useCallback(() => {
    setPlaying(false);
    if (animRef.current) { clearInterval(animRef.current); animRef.current = null; }
  }, []);

  const canConfirm = verdict.status === "improve" && dist(point, reference) > 0.08;

  const snapReveal = useCallback(() => {
    if (revealAnimRef.current) { clearInterval(revealAnimRef.current); revealAnimRef.current = null; }
    setRevealT(1);
  }, []);

  const startReveal = useCallback(() => {
    if (revealAnimRef.current) clearInterval(revealAnimRef.current);
    setRevealT(0);
    let t = 0;
    revealAnimRef.current = setInterval(() => {
      t += 0.0133; // 약 1.5초 동안 그려지도록
      if (t >= 1) {
        setRevealT(1);
        clearInterval(revealAnimRef.current); revealAnimRef.current = null;
        return;
      }
      setRevealT(1 - Math.pow(1 - t, 3));
    }, 20);
  }, []);
  useEffect(() => () => { if (revealAnimRef.current) clearInterval(revealAnimRef.current); }, []);

  const confirmRound = useCallback(() => {
    if (!canConfirm) return;
    stopAnim();
    setHistory(h => [...h, { x: point.x, y: point.y }]);
    startReveal(); // 새 기준점의 무차별곡선이 점진적으로 그려지며, 변화 속도를 체감하게 함
  }, [canConfirm, point, stopAnim, startReveal]);

  const undoRound = useCallback(() => {
    stopAnim();
    snapReveal();
    setHistory(h => {
      if (h.length <= 1) return h;
      const nh = h.slice(0, -1);
      setPoint(nh[nh.length - 1]);
      return nh;
    });
  }, [stopAnim, snapReveal]);

  const resetAllRounds = useCallback(() => {
    stopAnim();
    snapReveal();
    setHistory(h => { setPoint(h[0]); return [h[0]]; });
  }, [stopAnim, snapReveal]);

  const setStart = useCallback(p => {
    stopAnim();
    snapReveal();
    const c = clampPoint(p);
    setHistory([c]); setPoint(c);
  }, [stopAnim, snapReveal]);

  const randomStart = useCallback(() => {
    const isSkewed = (v, total) => { const r = v / total; return r <= 0.3 || r >= 0.7; };
    let best = null, bestW = -1;
    for (let i = 0; i < 40; i++) {
      const cand = { x: MARGIN + Math.random() * (W - 2 * MARGIN), y: MARGIN + Math.random() * (H - 2 * MARGIN) };
      if (!isSkewed(cand.x, W) || !isSkewed(cand.y, H)) continue; // 균등분배에 가까운 결과는 제외 (최소 7:3 스큐)
      const li = findLensInfo(cand);
      const w = li.exists ? Math.abs(li.closeX - cand.x) : 0;
      if (w > bestW) { bestW = w; best = cand; }
      if (w / W > 0.2) break;
    }
    setStart(best || { x: 5, y: 14 });
  }, [setStart]);

  const resetPoint = useCallback(() => { stopAnim(); setPoint(reference); }, [reference, stopAnim]);

  const zoomIn = useCallback(() => setZoomIdx(i => Math.min(ZOOM_LEVELS.length - 1, i + 1)), []);
  const zoomOut = useCallback(() => setZoomIdx(i => Math.max(0, i - 1)), []);
  const zoomReset = useCallback(() => setZoomIdx(0), []);

  // 줌 전환과 동일한 속도/이징(ease-out cubic, t+=0.025/20ms)을 쓰는 범용 이동 애니메이션
  // — 이동 중 실시간으로 이득 보는 쪽의 점선 곡선이 함께 움직임 (아래 렌더링부의 aGain/eGain 규칙 참고)
  const animateTo = useCallback((targetX) => {
    stopAnim();
    setPlaying(true);
    const x0 = reference.x, y0 = reference.y;
    const x1 = targetX, y1 = contractY(targetX);
    const kA = UA(reference.x, reference.y), kE = UE(reference.x, reference.y);
    const yaT = icA_y(x1, kA), yeT = icE_y(x1, kE);
    const bLoT = Math.min(yaT, yeT), bHiT = Math.max(yaT, yeT);
    const frac = bHiT > bLoT ? (y1 - bLoT) / (bHiT - bLoT) : 0.5;
    let t = 0;
    animRef.current = setInterval(() => {
      t += 0.025; // 이전 속도로 복원
      if (t >= 1) {
        setPoint({ x: x1, y: y1 });
        clearInterval(animRef.current); animRef.current = null; setPlaying(false);
        return;
      }
      const e = 1 - Math.pow(1 - t, 3);
      const x = x0 + (x1 - x0) * e;
      const ya = icA_y(x, kA), ye = icE_y(x, kE);
      const bLo = Math.min(ya, ye), bHi = Math.max(ya, ye);
      const y = bHi > bLo ? bLo + frac * (bHi - bLo) : y1;
      setPoint({ x, y: Math.max(0, Math.min(H, y)) });
    }, 20);
  }, [reference, stopAnim]);

  const playMid = useCallback(() => { if (segment.found) animateTo(segment.xMid); }, [segment, animateTo]);
  const playExtremeA = useCallback(() => { if (extremeInfo) animateTo(extremeInfo.zeroForA); }, [extremeInfo, animateTo]);
  const playExtremeE = useCallback(() => { if (extremeInfo) animateTo(extremeInfo.zeroForE); }, [extremeInfo, animateTo]);

  useEffect(() => () => { if (animRef.current) clearInterval(animRef.current); }, []);

  /* ---- 표시값 ---- */
  const fmt = v => v.toFixed(2);
  const verdictColor = verdict.efficient ? T.yellow : verdict.status === "improve" ? T.green
    : verdict.status === "worse" ? T.red : T.muted;
  const verdictText = verdict.efficient ? "🎉 계약곡선 도달! 더 이상 개선 불가 (파레토 효율적)"
    : verdict.status === "improve" ? "✅ 파레토 개선 — 둘 다 이전보다 좋아짐 (아직 최적은 아닐 수 있음)"
    : verdict.status === "worse" ? "❌ 누군가 손해 — 거래가 성립하지 않음"
    : "⏸ 아직 거래 전 (현재 기준점과 동일)";

  return (
    <div style={S.page}>
      <style>{CSS}</style>
      <div style={S.hdr}>
        <h1 style={S.h1}>에지워스 상자: 교환과 파레토 최적</h1>
        <p style={S.sub}>철수와 영희, 사과와 옷을 직접 맞바꿔보며 "파레토 개선"과 "계약곡선"을 체험합니다</p>
        <div style={S.tabs}>
          <button style={tab === "trade" ? S.tabOn : S.tab} onClick={() => setTab("trade")}>① 거래 체험</button>
          <button style={tab === "curve" ? S.tabOn : S.tab} onClick={() => setTab("curve")}>② 계약곡선 위 탐색</button>
        </div>
      </div>

      <div style={S.question}>
        💡 <strong>오늘의 핵심 질문</strong>{"  "}
        <span style={{ color: T.text }}>
          {tab === "trade"
            ? "출발점이 다르면, 거래를 통해 도달하는 효율적인 지점도 달라질까?"
            : "더 이상 그 누구도 손해 없이는 개선이 불가능한 지점, 그 자리는 어디일까?"}
        </span>
      </div>

      {tab === "trade" ? (
        <TradeTab
          history={history} reference={reference} locked={locked} point={point}
          lensInfo={lensInfo} lensPath={lensPath} segment={segment} segmentPath={segmentPath}
          icRefAPath={icRefAPath} icRefEPath={icRefEPath}
          icPointAPath={icPointAPath} icPointEPath={icPointEPath}
          historicalPaths={historicalPaths} extremeInfo={extremeInfo}
          showFullCurve={showFullCurve} setShowFullCurve={setShowFullCurve}
          contractFullPath={contractFullPath}
          proj={proj} view={view}
          zoomIdx={zoomIdx} zoomIn={zoomIn} zoomOut={zoomOut} zoomReset={zoomReset}
          verdict={verdict} verdictColor={verdictColor} verdictText={verdictText}
          svgRef={svgRef} startDragPoint={startDragPoint} startDragRef={startDragRef}
          resetPoint={resetPoint} canConfirm={canConfirm} confirmRound={confirmRound}
          undoRound={undoRound} resetAllRounds={resetAllRounds}
          setStart={setStart} randomStart={randomStart}
          playMid={playMid} playExtremeA={playExtremeA} playExtremeE={playExtremeE}
          stopAnim={stopAnim} playing={playing} fmt={fmt}
        />
      ) : <CurveTab />}

      <div style={S.footer}>철수: U = 사과^0.65·옷^0.35 (사과 선호) &nbsp;|&nbsp; 영희: U = 사과^0.35·옷^0.65 (옷 선호) &nbsp;|&nbsp; 총 사과 20, 총 옷 20</div>
    </div>
  );
}

/* =========================================================================
   탭1: 거래 체험 (다단계 라운드 + 수동 확대)
   ========================================================================= */
function TradeTab(props) {
  const {
    history, reference, locked, point, lensInfo, lensPath, segment, segmentPath,
    icRefAPath, icRefEPath, icPointAPath, icPointEPath, historicalPaths, extremeInfo,
    showFullCurve, setShowFullCurve, contractFullPath, proj, view,
    zoomIdx, zoomIn, zoomOut, zoomReset, verdict, verdictColor, verdictText,
    svgRef, startDragPoint, startDragRef, resetPoint, canConfirm, confirmRound,
    undoRound, resetAllRounds, setStart, randomStart, playMid, playExtremeA, playExtremeE,
    stopAnim, playing, fmt,
  } = props;

  const { toPx, toPy } = proj;
  const xTicks = useMemo(() => niceTicks(view.x0, view.x1, 6), [view]);
  const yTicks = useMemo(() => niceTicks(view.y0, view.y1, 6), [view]);
  const round = history.length - 1;
  const showOrigin = view.x0 < W * 0.03 && view.y0 < H * 0.03;
  const showCorner = view.x1 > W * 0.97 && view.y1 > H * 0.97;

  // MRS 접선(철수/영희 각각 별도로 보이기/숨기기) + Δx/Δy 브래킷
  const [showTangentA, setShowTangentA] = useState(false);
  const [showTangentE, setShowTangentE] = useState(false);
  // 접선을 따라 일정한 유클리드 길이만큼만 — 기울기가 가파른 점(예: 초기배분점)에서도
  // 실제 무차별곡선과 멀어지지 않도록 함. 줌 배율에 따라 같이 줄어듦.
  const tangentHalfLen = (view.x1 - view.x0) * 0.075;
  const tangentA = useMemo(
    () => tangentBracket(point.x, point.y, -MRSA(point.x, point.y), tangentHalfLen),
    [point, tangentHalfLen]
  );
  const tangentE = useMemo(
    () => tangentBracket(point.x, point.y, -MRSE(point.x, point.y), tangentHalfLen),
    [point, tangentHalfLen]
  );

  // 접선 + Δx/Δy 브래킷을 그리는 헬퍼 — 철수/영희 공용.
  // style="bottomLeft": Δy는 왼쪽(수직)·Δx는 아래(수평), 모서리는 좌하단(xL,yR) — 철수용
  // style="topRight":  Δx는 위(수평)·Δy는 오른쪽(수직), 모서리는 우상단(xR,yL) — 영희용
  function renderTangentVisual(t, color, key, style) {
    const x1px = toPx(t.xL), y1px = toPy(t.yL); // 왼쪽-위 점
    const x2px = toPx(t.xR), y2px = toPy(t.yR); // 오른쪽-아래 점
    // 접선 전체 길이를 기존의 2배로 — 브래킷(Δx,Δy) 끝점은 그대로 두고 양끝 연장만 늘림
    // (기존 총길이 배수 1+2×0.12=1.24 → 목표 2배인 2.48이 되도록 연장계수 0.74로 설정)
    const extX = (x2px - x1px) * 0.74, extY = (y2px - y1px) * 0.74;
    const cornerX = style === "topRight" ? x2px : x1px;
    const cornerY = style === "topRight" ? y1px : y2px;
    return (
      <g key={key}>
        {/* 접선 — 브래킷보다 살짝만 더 길게 연장 */}
        <line x1={x1px - extX} y1={y1px - extY} x2={x2px + extX} y2={y2px + extY}
          stroke={color} strokeWidth="1.6" opacity="0.95" />
        {/* 직각 브래킷 두 변 */}
        <line x1={x1px} y1={y1px} x2={cornerX} y2={cornerY} stroke={T.muted} strokeWidth="1.3" />
        <line x1={cornerX} y1={cornerY} x2={x2px} y2={y2px} stroke={T.muted} strokeWidth="1.3" />
        {style === "topRight" ? (
          <>
            <text x={(x1px + cornerX) / 2} y={y1px - 8} textAnchor="middle" fontSize="13" fontStyle="italic" fill={T.text}>Δx</text>
            <text x={cornerX + 10} y={(cornerY + y2px) / 2 + 4} textAnchor="start" fontSize="13" fontStyle="italic" fill={T.text}>Δy</text>
          </>
        ) : (
          <>
            <text x={x1px - 10} y={(y1px + cornerY) / 2 + 4} textAnchor="end" fontSize="13" fontStyle="italic" fill={T.text}>Δy</text>
            <text x={(cornerX + x2px) / 2} y={cornerY + 18} textAnchor="middle" fontSize="13" fontStyle="italic" fill={T.text}>Δx</text>
          </>
        )}
      </g>
    );
  }

  return (
    <div className="ec-body" style={S.body}>
      {/* 좌측: 그래프 */}
      <div style={S.gbox}>
        <div style={S.zoomBadge}>
          <button style={S.zoomToggle} disabled={zoomIdx === 0} onClick={zoomOut}>− 축소</button>
          <span>{ZOOM_LEVELS[zoomIdx].toFixed(1)}×</span>
          <button style={S.zoomToggle} disabled={zoomIdx === ZOOM_LEVELS.length - 1} onClick={zoomIn}>+ 확대</button>
          {zoomIdx > 0 && <button style={S.zoomToggle} onClick={zoomReset}>전체보기</button>}
        </div>
        <svg
          ref={svgRef} viewBox={`0 0 ${SW} ${SH}`}
          style={{ display: "block", width: "100%", height: "auto", touchAction: "none" }}
        >
          {xTicks.map(v => (<line key={"gx" + v} x1={toPx(v)} y1={toPy(view.y0)} x2={toPx(v)} y2={toPy(view.y1)} stroke={T.grid} strokeWidth="1" />))}
          {yTicks.map(v => (<line key={"gy" + v} x1={toPx(view.x0)} y1={toPy(v)} x2={toPx(view.x1)} y2={toPy(v)} stroke={T.grid} strokeWidth="1" />))}

          {showFullCurve && <path d={contractFullPath} fill="none" stroke={T.purple} strokeWidth="1.6" strokeDasharray="2,5" opacity="0.35" />}

          {/* 과거 라운드들 — 초기상태는 긴 점선, 중간 이전선택은 촘촘한 점선으로 구분 */}
          {historicalPaths.map((hp, i) => {
            const isInitial = i === 0;
            const dash = isInitial ? "5,2.5" : "1.5,3.5";
            const op = isInitial ? 0.6 : 0.48;
            return (
              <g key={"hist-curve" + i} opacity={op}>
                <path d={hp.icA} fill="none" stroke={T.blue} strokeWidth="1.5" strokeDasharray={dash} />
                <path d={hp.icE} fill="none" stroke={T.pink} strokeWidth="1.5" strokeDasharray={dash} />
                {hp.seg && <path d={hp.seg} fill="none" stroke={T.yellow} strokeWidth="2.8" strokeDasharray={dash} strokeLinecap="round" opacity="0.85" />}
              </g>
            );
          })}

          {lensInfo.exists && <path d={lensPath} fill={T.green} fillOpacity="0.16" stroke="none" />}

          {/* 기준점 곡선 — 항상 실선, 항상 고정 표시 (드래그해도 변하지 않음) */}
          <path d={icRefAPath} fill="none" stroke={T.blue} strokeWidth="1.8" opacity="0.95" />
          <path d={icRefEPath} fill="none" stroke={T.pink} strokeWidth="1.8" opacity="0.95" />

          {segment.found && <path d={segmentPath} fill="none" stroke={T.yellow} strokeWidth="4" strokeLinecap="round" opacity="0.95" />}
          {segment.found && <circle cx={toPx(segment.widest[0])} cy={toPy(contractY(segment.widest[0]))} r="4" fill={T.yellow} opacity="0.95" />}
          {segment.found && <circle cx={toPx(segment.widest[1])} cy={toPy(contractY(segment.widest[1]))} r="4" fill={T.yellow} opacity="0.95" />}

          {/* 후보점(point) 곡선 — 이득을 보는 사람만 점선으로 추가 표시. 둘 다 이득이면 둘 다, 한쪽만 이득이면 그 한쪽만.
              접점(효율적 지점)이면 더 길게 그려 접함을 분명히 보여줌 */}
          {verdict.aGain && <path d={icPointAPath} fill="none" stroke={T.blue} strokeWidth={verdict.efficient ? "2.4" : "2"} strokeDasharray="4,3" opacity="0.9" />}
          {verdict.eGain && <path d={icPointEPath} fill="none" stroke={T.pink} strokeWidth={verdict.efficient ? "2.4" : "2"} strokeDasharray="4,3" opacity="0.9" />}

          {/* MRS 접선 — 철수/영희 각각 독립적으로 보이기/숨기기 */}
          {showTangentA && renderTangentVisual(tangentA, T.orange, "tangentA", "bottomLeft")}
          {showTangentE && renderTangentVisual(tangentE, T.teal, "tangentE", "topRight")}

          <rect x={toPx(0)} y={toPy(H)} width={toPx(W) - toPx(0)} height={toPy(0) - toPy(H)} fill="none" stroke={T.axis} strokeWidth="1.6" />
          {xTicks.map(v => (<text key={"tx" + v} x={toPx(v)} y={toPy(view.y0) + 20} textAnchor="middle" fontSize="13" fill={T.muted}>{v}</text>))}
          {yTicks.map(v => (<text key={"ty" + v} x={toPx(view.x0) - 12} y={toPy(v) + 4} textAnchor="end" fontSize="13" fill={T.muted}>{v}</text>))}
          <text x={toPx((view.x0 + view.x1) / 2)} y={toPy(view.y0) + 40} textAnchor="middle" fontSize="14" fill={T.text}>사과 (개)</text>
          <text x={toPx(view.x0) - 40} y={toPy((view.y0 + view.y1) / 2)} textAnchor="middle" fontSize="14" fill={T.text}
            transform={`rotate(-90 ${toPx(view.x0) - 40} ${toPy((view.y0 + view.y1) / 2)})`}>옷 (벌)</text>
          {showOrigin && <text x={toPx(0) - 4} y={toPy(0) + 38} textAnchor="end" fontSize="13" fontWeight="700" fill={T.blue}>철수 (0,0)</text>}
          {showCorner && <text x={toPx(W) + 4} y={toPy(H) - 14} textAnchor="start" fontSize="13" fontWeight="700" fill={T.pink}>영희 ({W},{H})</text>}

          <rect x={MG.left} y={MG.top} width={GW} height={GH} fill="transparent"
            onMouseDown={startDragPoint} onTouchStart={startDragPoint} style={{ cursor: "crosshair" }} />

          {history.map((h, i) => i === 0 ? null : (
            <line key={"trail" + i} x1={toPx(history[i - 1].x)} y1={toPy(history[i - 1].y)}
              x2={toPx(h.x)} y2={toPy(h.y)} stroke={T.faint} strokeWidth="1.4" strokeDasharray="3,3" />
          ))}
          {history.map((h, i) => (
            <g key={"hist" + i}>
              <circle cx={toPx(h.x)} cy={toPy(h.y)} r={i === history.length - 1 ? 6 : 4}
                fill={i === history.length - 1 ? T.surface : T.faint}
                stroke={i === history.length - 1 ? T.muted : "none"} strokeWidth="1.8" />
              <text x={toPx(h.x)} y={toPy(h.y) - (i === history.length - 1 ? 12 : 9)} textAnchor="middle"
                fontSize="13" fill={T.muted}>{i === 0 ? "초기" : `${i}차`}</text>
            </g>
          ))}

          {!locked && (
            <g onMouseDown={startDragRef} onTouchStart={startDragRef} style={{ cursor: "grab" }}>
              <rect x={toPx(reference.x) - 5} y={toPy(reference.y) - 5} width="10" height="10"
                fill={T.surface} stroke={T.muted} strokeWidth="2" />
            </g>
          )}

          <circle cx={toPx(point.x)} cy={toPy(point.y)} r="6.5" fill={verdictColor} stroke={T.bg} strokeWidth="1.6"
            style={{ cursor: playing ? "default" : "grab" }} />
        </svg>

        <div style={S.infoBar}>
          <div style={S.infoItem}><span style={S.infoKey}>현재 라운드</span><span style={S.infoVal}>{round}{round > 0 ? "차 거래 후" : "(초기)"}</span></div>
          <div style={S.infoDiv} />
          <div style={S.infoItem}><span style={S.infoKey}>철수: 사과/옷</span><span style={S.infoVal}>{fmt(point.x)} / {fmt(point.y)}</span></div>
          <div style={S.infoDiv} />
          <div style={S.infoItem}><span style={S.infoKey}>영희: 사과/옷</span><span style={S.infoVal}>{fmt(W - point.x)} / {fmt(H - point.y)}</span></div>
          <div style={S.infoDiv} />
          <div style={S.infoItem}><span style={S.infoKey}>MRS<sub>철수</sub></span><span style={{ ...S.infoVal, color: verdict.efficient ? T.yellow : T.text }}>{fmt(verdict.mrsA)}</span></div>
          <div style={S.infoDiv} />
          <div style={S.infoItem}><span style={S.infoKey}>MRS<sub>영희</sub></span><span style={{ ...S.infoVal, color: verdict.efficient ? T.yellow : T.text }}>{fmt(verdict.mrsE)}</span></div>
          <div style={S.infoDiv} />
          <div style={S.infoItem}><span style={S.infoKey}>철수 효용변화</span><span style={{ ...S.infoVal, color: verdict.dA >= -1e-3 ? T.green : T.red }}>{verdict.dA >= 0 ? "+" : ""}{fmt(verdict.dA)}</span></div>
          <div style={S.infoDiv} />
          <div style={S.infoItem}><span style={S.infoKey}>영희 효용변화</span><span style={{ ...S.infoVal, color: verdict.dE >= -1e-3 ? T.green : T.red }}>{verdict.dE >= 0 ? "+" : ""}{fmt(verdict.dE)}</span></div>
          <div style={S.infoDiv} />
          <div style={S.infoItem}><span style={S.infoKey}>남은 개선여지</span>
            <span style={{ ...S.infoVal, color: !lensInfo.exists ? T.faint : (segment.found ? T.yellow : T.muted) }}>
              {!lensInfo.exists ? "없음" : segment.found ? fmt(Math.abs(segment.widest[1] - segment.widest[0])) : "탐색중"}
            </span>
          </div>
        </div>

        <div style={{ ...S.verdictBadge, borderColor: verdictColor, color: verdictColor }}>{verdictText}</div>

        <div style={S.intuition}>
          <span style={{ fontWeight: 700 }}>💡 쉽게 말하면:</span> 실선은 <b>기준점에 고정된 곡선</b>입니다.
          박스를 드래그해 새 지점을 탐색하면, 그 지점에서 <b>이득을 보는 사람의 곡선만</b> 점선으로 추가
          표시됩니다 — 둘 다 이득이면 점선 둘 다, 한쪽만 이득이면 그 한쪽만 점선으로 움직입니다. 손해 보는
          쪽은 점선이 따로 안 생기고 실선 그대로 남습니다. 접하는 효율적 지점에서는 그 모습이 잘 보이도록
          점선이 더 길게 그려집니다. 위 정보창의 MRS<sub>철수</sub>·MRS<sub>영희</sub> 두 값이 같아지는
          순간이 바로 그 접점이고, 노란색으로 강조됩니다.
        </div>
      </div>

      {/* 우측: 컨트롤 패널 */}
      <div style={S.ctrl}>
        <div style={S.card}>
          <div style={S.cardTitle}>① 초기배분 정하기</div>
          <div style={S.cardDesc}>
            {locked ? "라운드가 시작되어 출발점이 잠겼습니다. 새 출발점을 고르면 거래 기록이 초기화됩니다."
              : "사각형 마커를 드래그하거나, 아래 버튼으로 출발점을 골라보세요."}
          </div>
          <div style={S.note}>균등분배에 가까운 출발점은 교환 동기가 약해 제외했습니다 — 두 재화 모두
            최소 7:3 이상 차이나는 지점만 프리셋·무작위에 사용됩니다.</div>
          <div style={S.presetGrid}>
            <button style={S.presetBtn} onClick={() => setStart({ x: 14, y: 16 })}>철수가 많이(14,16)</button>
            <button style={S.presetBtn} onClick={() => setStart({ x: 5, y: 14 })}>영희가 사과 많이(5,14)</button>
            <button style={S.presetBtn} onClick={() => setStart({ x: 16, y: 4 })}>철수가 사과 많이(16,4)</button>
            <button style={S.presetBtn} onClick={randomStart}>무작위 🎲</button>
          </div>
        </div>

        <div style={S.card}>
          <div style={S.cardTitle}>② 거래 진행 — 현재 {round}차</div>
          <div style={S.cardDesc}>박스를 클릭·드래그해 원(●) 마커를 옮기면 "거래 제안"이 됩니다.</div>
          <div style={S.btnRow}>
            <button style={canConfirm ? S.btnPrimary : S.btnDisabled} disabled={!canConfirm} onClick={confirmRound}>
              ✓ 이 거래 확정 → 다음 라운드
            </button>
          </div>
          <div style={S.btnRow}>
            <button style={S.btn} onClick={resetPoint}>↺ 제안 취소(기준점으로)</button>
            <button style={S.btn} disabled={history.length <= 1} onClick={undoRound}>◀ 한 라운드 되돌리기</button>
          </div>
          <div style={S.btnRow}>
            <button style={S.btn} disabled={history.length <= 1} onClick={resetAllRounds}>처음부터 다시(같은 출발점)</button>
          </div>
          <div style={{ fontSize: 13, color: T.muted, marginBottom: 6 }}>도달 구간 안 특정 지점으로 이동해보기 (이득 0 지점은 초기상태에서만):</div>
          <div style={S.btnRow}>
            <button style={S.btn} disabled={!segment.found || playing} onClick={playMid}>▶ 중간 지점</button>
            <button style={S.btn} disabled={!extremeInfo || playing || locked} onClick={playExtremeA}>▶ 철수 이득 0</button>
            <button style={S.btn} disabled={!extremeInfo || playing || locked} onClick={playExtremeE}>▶ 영희 이득 0</button>
            {playing && <button style={S.btn} onClick={stopAnim}>■ 정지</button>}
          </div>
          {!lensInfo.exists && <div style={S.note}>이 지점은 이미 계약곡선 위입니다 — 더 이상 개선할 거래가 없습니다 🎉</div>}
        </div>

        <div style={S.card}>
          <div style={S.cardTitle}>MRS 접선 보기</div>
          <div style={S.cardDesc}>
            지금 위치(점)에서 각자의 무차별곡선에 접하는 직선과, 그 기울기(=MRS)를 이루는
            Δx·Δy를 따로 켜고 끌 수 있습니다.
          </div>
          <div style={S.btnRow}>
            <button style={showTangentA ? S.btnPrimary : S.btn} onClick={() => setShowTangentA(v => !v)}>
              {showTangentA ? "철수 접선 숨기기" : "철수 접선 보기"}
            </button>
            <button style={showTangentE ? S.btnPrimary : S.btn} onClick={() => setShowTangentE(v => !v)}>
              {showTangentE ? "영희 접선 숨기기" : "영희 접선 보기"}
            </button>
          </div>
        </div>

        <div style={S.card}>
          <div style={S.cardTitle}>③ 전체 계약곡선</div>
          <div style={S.cardDesc}>여러 출발점을 시도해보면, 그때마다 다른 굵은 구간이 나타납니다.
            모두 모으면 아래 곡선 전체가 됩니다.</div>
          <button style={S.btn} onClick={() => setShowFullCurve(v => !v)}>{showFullCurve ? "전체 계약곡선 숨기기" : "전체 계약곡선 보기 (참고)"}</button>
        </div>

        <div style={S.card}>
          <div style={S.cardTitle}>핵심 포인트</div>
          <ul style={S.pointList}>
            <li>긴 점선=초기배분 기록, 촘촘한 점선=중간 이전선택 (모두 과거 라운드)</li>
            <li>지금 탐색 중인 지점에서 이득 보는 사람의 곡선만 점선으로 추가 표시</li>
            <li>"이득 0" 버튼(초기상태에서만) = 한쪽만 이득 보는 가장 극단적인 거래</li>
            <li>한 번의 거래가 항상 최적에 도달하는 것은 아님</li>
          </ul>
        </div>
      </div>
    </div>
  );
}

/* =========================================================================
   탭2: 계약곡선 위 탐색
   여러 출발점에서 도달가능 구간을 하나씩 "기록"하며 조각을 모으면,
   그 조각들이 합쳐져 전체 계약곡선이 드러난다. 이후 슬라이더로 MRS 탐색.
   ========================================================================= */
function CurveTab() {
  const [endow, setEndow] = useState({ x: 16, y: 4 });
  const [recorded, setRecorded] = useState([]); // 기록된 구간들: [[s,e], ...]
  const [showFullCurve, setShowFullCurve] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [sliderX, setSliderX] = useState(10);
  const svgRef = useRef(null);
  const proj = useMemo(() => makeProj(FULL_VIEW), []);
  const { toPx, toPy } = proj;

  const lensInfo = useMemo(() => findLensInfo(endow), [endow]);
  const segment = useMemo(() => findReachableSegment(endow, lensInfo), [endow, lensInfo]);
  const icRange = useMemo(() => computeICRange(endow, endow, lensInfo), [endow, lensInfo]);

  const lensPath = useMemo(() => mkLensPath(proj, endow, lensInfo), [proj, endow, lensInfo]);
  const icAPath = useMemo(
    () => mkCurvePath(proj, x => icA_y(x, UA(endow.x, endow.y)), icRange[0], icRange[1]),
    [proj, endow, icRange]
  );
  const icEPath = useMemo(
    () => mkCurvePath(proj, x => icE_y(x, UE(endow.x, endow.y)), icRange[0], icRange[1]),
    [proj, endow, icRange]
  );
  const segPath = useMemo(
    () => (segment.found ? mkCurvePath(proj, contractY, segment.widest[0], segment.widest[1], 80) : ""),
    [proj, segment]
  );
  const recordedPaths = useMemo(
    () => recorded.map(r => mkCurvePath(proj, contractY, r[0], r[1], 60)),
    [proj, recorded]
  );

  // 지금까지 모은 구간(기록 + 현재 라이브 구간)이 전체 곡선의 몇 %를 덮었는지
  const coverage = useMemo(() => {
    const segs = recorded.slice();
    if (segment.found) segs.push(segment.widest);
    if (segs.length === 0) return 0;
    const sorted = segs.slice().sort((a, b) => a[0] - b[0]);
    let covered = 0, curLo = sorted[0][0], curHi = sorted[0][1];
    for (let i = 1; i < sorted.length; i++) {
      const [s, e] = sorted[i];
      if (s <= curHi) curHi = Math.max(curHi, e);
      else { covered += curHi - curLo; curLo = s; curHi = e; }
    }
    covered += curHi - curLo;
    return Math.min(1, covered / (W - 2 * EPS));
  }, [recorded, segment]);

  const recordSegment = useCallback(() => {
    if (!segment.found) return;
    setRecorded(r => [...r, segment.widest]);
  }, [segment]);
  const resetRecorded = useCallback(() => setRecorded([]), []);
  const randomEndow = useCallback(() => {
    setEndow({ x: MARGIN + Math.random() * (W - 2 * MARGIN), y: MARGIN + Math.random() * (H - 2 * MARGIN) });
  }, []);

  /* ---- 출발점 드래그 처리 ---- */
  const startDrag = useCallback(e => {
    e.preventDefault();
    const t = e.touches ? e.touches[0] : e;
    const rect = svgRef.current.getBoundingClientRect();
    const px = ((t.clientX - rect.left) / rect.width) * SW;
    const py = ((t.clientY - rect.top) / rect.height) * SH;
    setEndow(clampPoint(proj.fromPx(px, py)));
    setDragging(true);
  }, [proj]);
  useEffect(() => {
    if (!dragging) return;
    const move = e => {
      e.preventDefault();
      const t = e.touches ? e.touches[0] : e;
      const rect = svgRef.current.getBoundingClientRect();
      const px = ((t.clientX - rect.left) / rect.width) * SW;
      const py = ((t.clientY - rect.top) / rect.height) * SH;
      setEndow(clampPoint(proj.fromPx(px, py)));
    };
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
  }, [dragging, proj]);

  /* ---- 슬라이더 기반 MRS 탐색 (전체 곡선 위) ---- */
  const sliderY = useMemo(() => Math.min(H - 0.05, Math.max(0.05, contractY(sliderX))), [sliderX]);
  const kA = useMemo(() => UA(sliderX, sliderY), [sliderX, sliderY]);
  const kE = useMemo(() => UE(sliderX, sliderY), [sliderX, sliderY]);
  const mrsA = MRSA(sliderX, sliderY), mrsE = MRSE(sliderX, sliderY);
  const contractFull = useMemo(() => mkCurvePath(proj, contractY, EPS, W - EPS, 200), [proj]);
  const ticks = niceTicks(0, W, 7);

  // 슬라이더 지점에서 서로 접하는 두 무차별곡선 — 계약곡선 위 점은 항상 렌즈가 없으므로(이미 효율적)
  // computeICRange가 자동으로 넉넉한 기본폭을 보장해준다
  const sliderRange = useMemo(
    () => computeICRange({ x: sliderX, y: sliderY }, { x: sliderX, y: sliderY }, { exists: false }),
    [sliderX, sliderY]
  );
  const sliderICAPath = useMemo(
    () => mkCurvePath(proj, x => icA_y(x, kA), sliderRange[0], sliderRange[1]),
    [proj, kA, sliderRange]
  );
  const sliderICEPath = useMemo(
    () => mkCurvePath(proj, x => icE_y(x, kE), sliderRange[0], sliderRange[1]),
    [proj, kE, sliderRange]
  );
  // 접선(=MRS선): 기울기 -MRS로 슬라이더 점을 지나는 아주 짧은 직선 — 곡선 전체와 비교되지 않고
  // "이 점에서만" 방향이 같다는 국소적인 느낌을 주기 위해 길이를 짧게 유지
  const tangentLine = useMemo(() => {
    const slope = -mrsA; // dy/dx = -MRS (철수·영희 MRS는 이 점에서 같음)
    const halfLen = (sliderRange[1] - sliderRange[0]) * 0.32;
    const norm = Math.sqrt(1 + slope * slope);
    const dx = halfLen / norm, dy = slope * dx;
    return {
      x1: Math.max(EPS, Math.min(W - EPS, sliderX - dx)),
      y1: Math.max(EPS, Math.min(H - EPS, sliderY - dy)),
      x2: Math.max(EPS, Math.min(W - EPS, sliderX + dx)),
      y2: Math.max(EPS, Math.min(H - EPS, sliderY + dy)),
    };
  }, [sliderX, sliderY, mrsA, sliderRange]);

  return (
    <div className="ec-body" style={S.body}>
      <div style={S.gbox}>
        <svg
          ref={svgRef} viewBox={`0 0 ${SW} ${SH}`}
          style={{ display: "block", width: "100%", height: "auto", touchAction: "none" }}
        >
          {ticks.map(v => (<line key={"gx" + v} x1={toPx(v)} y1={toPy(0)} x2={toPx(v)} y2={toPy(H)} stroke={T.grid} strokeWidth="1" />))}
          {ticks.map(v => (<line key={"gy" + v} x1={toPx(0)} y1={toPy(v)} x2={toPx(W)} y2={toPy(v)} stroke={T.grid} strokeWidth="1" />))}

          {/* 기록된(과거) 구간들 — 점선, 청록색으로 누적 표시 */}
          {recordedPaths.map((d, i) => (
            <path key={"rec" + i} d={d} fill="none" stroke={T.teal} strokeWidth="3" strokeDasharray="1.5,3" strokeLinecap="round" opacity="0.7" />
          ))}

          {/* 지금 출발점의 라이브 렌즈·무차별곡선·도달구간 — 전체 계약곡선을 볼 때는 모두 숨김(과정 → 결과로 전환) */}
          {!showFullCurve && lensInfo.exists && <path d={lensPath} fill={T.green} fillOpacity="0.14" stroke="none" />}
          {!showFullCurve && <path d={icAPath} fill="none" stroke={T.blue} strokeWidth="1.8" strokeDasharray="5,4" opacity="0.85" />}
          {!showFullCurve && <path d={icEPath} fill="none" stroke={T.pink} strokeWidth="1.8" strokeDasharray="5,4" opacity="0.85" />}
          {!showFullCurve && segment.found && <path d={segPath} fill="none" stroke={T.yellow} strokeWidth="4" strokeLinecap="round" opacity="0.95" />}

          {/* 전체 계약곡선 — 토글 시 모은 구간들과 무관하게 굵은 실선으로 분명하게, 맨 위에 표시 */}
          {showFullCurve && <path d={contractFull} fill="none" stroke={T.purple} strokeWidth="3" opacity="0.95" />}

          <rect x={toPx(0)} y={toPy(H)} width={GW} height={GH} fill="none" stroke={T.axis} strokeWidth="1.6" />
          {ticks.map(v => (<text key={"tx" + v} x={toPx(v)} y={toPy(0) + 20} textAnchor="middle" fontSize="13" fill={T.muted}>{v}</text>))}
          {ticks.map(v => (<text key={"ty" + v} x={toPx(0) - 12} y={toPy(v) + 4} textAnchor="end" fontSize="13" fill={T.muted}>{v}</text>))}
          <text x={toPx(W / 2)} y={toPy(0) + 40} textAnchor="middle" fontSize="14" fill={T.text}>사과 (개)</text>
          <text x={toPx(0) - 40} y={toPy(H / 2)} textAnchor="middle" fontSize="14" fill={T.text}
            transform={`rotate(-90 ${toPx(0) - 40} ${toPy(H / 2)})`}>옷 (벌)</text>
          <text x={toPx(0) - 4} y={toPy(0) + 38} textAnchor="end" fontSize="13" fontWeight="700" fill={T.blue}>철수</text>
          <text x={toPx(W) + 4} y={toPy(H) - 14} textAnchor="start" fontSize="13" fontWeight="700" fill={T.pink}>영희</text>

          {/* 드래그 가능 배경(출발점 이동용) */}
          <rect x={MG.left} y={MG.top} width={GW} height={GH} fill="transparent"
            onMouseDown={startDrag} onTouchStart={startDrag} style={{ cursor: "crosshair" }} />

          {/* MRS 탐색(접하는 두 무차별곡선 + MRS선 + 탐색점) — 전체 계약곡선 보기일 때만 표시 */}
          {showFullCurve && (
            <>
              <path d={sliderICAPath} fill="none" stroke={T.blue} strokeWidth="1.8" strokeDasharray="5,4" opacity="0.8" />
              <path d={sliderICEPath} fill="none" stroke={T.pink} strokeWidth="1.8" strokeDasharray="5,4" opacity="0.8" />
              {/* 접선(=MRS선) — 더 얇고 길게, 무차별곡선과 다른 색(초록)으로 */}
              <line x1={toPx(tangentLine.x1)} y1={toPy(tangentLine.y1)} x2={toPx(tangentLine.x2)} y2={toPy(tangentLine.y2)}
                stroke={T.green} strokeWidth="1.6" strokeLinecap="round" opacity="1" />
              <circle cx={toPx(sliderX)} cy={toPy(sliderY)} r="4.5" fill={T.green} stroke={T.bg} strokeWidth="1.4" />
            </>
          )}

          {/* 출발점 마커 (드래그 가능) */}
          <rect x={toPx(endow.x) - 5} y={toPy(endow.y) - 5} width="10" height="10"
            fill={T.surface} stroke={T.muted} strokeWidth="2" style={{ cursor: "grab" }} />
        </svg>

        <div style={S.intuition}>
          <span style={{ fontWeight: 700 }}>💡 쉽게 말하면:</span> 사각형 출발점을 드래그하면 그 위치에서
          도달 가능한 구간(굵은 노란선)이 보입니다. "이 구간 기록하기"로 저장하고 다른 출발점을 또
          시도해보면, 청록색 점선 구간들이 쌓이면서 결국 전체 계약곡선(보라색)과 같아집니다 — 출발점이
          달라도 도달하는 건 언제나 같은 하나의 곡선 위라는 뜻입니다.
        </div>
      </div>

      <div style={S.ctrl}>
        <div style={S.card}>
          <div style={S.cardTitle}>① 출발점에서 구간 모으기</div>
          <div style={S.cardDesc}>사각형을 드래그해 임의의 점을 골라 도달구간을 확인하세요.</div>
          <div style={S.btnRow}>
            <button style={S.btn} onClick={randomEndow}>무작위 출발점 🎲</button>
          </div>
          <div style={S.btnRow}>
            <button style={segment.found ? S.btnPrimary : S.btnDisabled} disabled={!segment.found} onClick={recordSegment}>✓ 이 구간 기록하기</button>
            <button style={S.btn} disabled={recorded.length === 0} onClick={resetRecorded}>기록 초기화</button>
          </div>
          {!lensInfo.exists && <div style={S.note}>이 출발점은 이미 계약곡선 위입니다 — 도달구간이 없습니다.</div>}
        </div>

        <div style={S.card}>
          <div style={S.cardTitle}>② 전체 계약곡선까지 모았나요?</div>
          <div style={S.cardDesc}>지금까지 모은 구간이 전체 곡선의 약 <b style={{ color: T.teal }}>{(coverage * 100).toFixed(0)}%</b>를 덮었습니다.</div>
          <button style={S.btn} onClick={() => setShowFullCurve(v => !v)}>{showFullCurve ? "전체 계약곡선 숨기기" : "전체 계약곡선 보기 (정답 확인)"}</button>
        </div>

        <div style={S.card}>
          <div style={S.cardTitle}>③ 전체 곡선 위에서 MRS 탐색</div>
          <div style={S.cardDesc}>초록색 점을 슬라이더로 움직여보세요. 그 지점에서 철수(파란 점선)와 영희(분홍 점선)의
            무차별곡선이 서로 접하고, 얇고 긴 초록 접선이 그 순간의 공통 MRS 방향을 나타냅니다.</div>
          {!showFullCurve && <div style={S.note}>먼저 위 ②에서 "전체 계약곡선 보기"를 켜야 보입니다.</div>}
          <input type="range" min={0.3} max={19.7} step={0.05} value={sliderX}
            onChange={e => setSliderX(parseFloat(e.target.value))} style={{ width: "100%" }} />
          <div style={S.sliderVal}>철수 (사과 {sliderX.toFixed(2)}, 옷 {sliderY.toFixed(2)})</div>
        </div>

        <div style={S.card}>
          <div style={S.cardTitle}>접점에서의 수치 확인</div>
          <div style={S.formula}>MRS<sub>철수</sub> = {mrsA.toFixed(4)}</div>
          <div style={S.formula}>MRS<sub>영희</sub> = {mrsE.toFixed(4)}</div>
          <div style={{ ...S.note, borderColor: T.green, color: T.green }}>두 값이 항상 일치합니다 — 이것이 계약곡선의 정의입니다.
            슬라이더를 움직여도(x가 달라져도) 이 값들은 매번 다시 계산되지만, 두 값이 같다는 사실은 항상 유지됩니다.</div>
        </div>

        <div style={S.card}>
          <div style={S.cardTitle}>계약곡선 해석해</div>
          <div style={{ ...S.formula, fontSize: 13 }}>y = (q·H·x) / (p·W − (p−q)·x)</div>
          <div style={S.cardDesc}>p = a/(1−a), q = b/(1−b) — 콥-더글라스 선호의 MRS를 서로 같다고 놓고 풀면 닫힌 형태로 유도됩니다.</div>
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
  body: { display: "flex", gap: 16, alignItems: "flex-start" },
  gbox: { flex: 1, minWidth: 0, background: T.surface, borderRadius: 12, border: `1px solid ${T.border}`, padding: 16, position: "relative" },
  ctrl: { width: 290, flexShrink: 0, display: "flex", flexDirection: "column", gap: 12 },
  card: { background: T.surface, border: `1px solid ${T.border}`, borderRadius: 10, padding: "13px 15px" },
  cardTitle: { fontSize: 15, fontWeight: 700, marginBottom: 6 },
  cardDesc: { fontSize: 13, color: T.muted, lineHeight: 1.5, marginBottom: 8 },
  presetGrid: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 },
  presetBtn: { padding: "8px 6px", borderRadius: 7, border: `1px solid ${T.border}`, background: "#0d1520", color: T.text, fontSize: 13, cursor: "pointer", fontFamily: "inherit" },
  btnRow: { display: "flex", gap: 8, marginBottom: 8, flexWrap: "wrap" },
  btn: { padding: "8px 12px", borderRadius: 7, border: `1px solid ${T.border}`, background: "#0d1520", color: T.text, fontSize: 13, cursor: "pointer", fontFamily: "inherit" },
  btnPrimary: { padding: "8px 12px", borderRadius: 7, border: `1px solid ${T.green}`, background: "rgba(52,211,153,0.12)", color: T.green, fontSize: 13, cursor: "pointer", fontFamily: "inherit", fontWeight: 700 },
  btnDisabled: { padding: "8px 12px", borderRadius: 7, border: `1px solid ${T.border}`, background: "#0d1520", color: T.faint, fontSize: 13, cursor: "not-allowed", fontFamily: "inherit", fontWeight: 700 },
  note: { fontSize: 13, color: T.yellow, border: "1px solid rgba(251,191,36,0.3)", background: "rgba(251,191,36,0.06)", borderRadius: 7, padding: "7px 10px", marginTop: 4 },
  formula: { fontSize: 16, fontFamily: "monospace", color: T.text, background: "#0d1520", borderRadius: 7, padding: "8px 10px", marginBottom: 8, textAlign: "center" },
  pointList: { margin: 0, paddingLeft: 18, fontSize: 13, color: T.text, lineHeight: 1.8 },
  infoBar: { display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", justifyContent: "center", background: "#0d1520", border: `1px solid ${T.border}`, borderRadius: 8, padding: "9px 14px", margin: "10px 0" },
  infoItem: { display: "flex", flexDirection: "column", alignItems: "center", minWidth: 70 },
  infoKey: { fontSize: 13, color: T.muted },
  infoVal: { fontSize: 14, fontWeight: 700 },
  infoDiv: { width: 1, height: 22, background: T.border },
  verdictBadge: { textAlign: "center", fontSize: 13.5, fontWeight: 700, border: "1px solid", borderRadius: 8, padding: "8px 10px", marginBottom: 10 },
  intuition: { background: "rgba(251,191,36,0.06)", border: "1px solid rgba(251,191,36,0.25)", borderRadius: 8, padding: "9px 14px", fontSize: 13, color: "#fde68a", lineHeight: 1.6 },
  sliderVal: { fontSize: 13, color: T.muted, marginTop: 6, textAlign: "center" },
  footer: { fontSize: 12, color: T.faint, textAlign: "center", marginTop: 18 },
  zoomBadge: { position: "absolute", top: 10, right: 10, zIndex: 2, display: "flex", gap: 8, alignItems: "center", background: "rgba(13,21,32,0.85)", border: `1px solid ${T.border}`, borderRadius: 7, padding: "5px 9px", fontSize: 13, color: T.muted },
  zoomToggle: { padding: "3px 8px", borderRadius: 5, border: `1px solid ${T.border}`, background: "#0d1520", color: T.text, fontSize: 13, cursor: "pointer", fontFamily: "inherit" },
};

const CSS = `
@container (max-width: 760px) {
  .ec-body { flex-direction: column !important; }
}
input[type=range] { height: 6px; cursor: pointer; accent-color: ${T.green}; }
button { transition: filter 0.15s; }
button:hover:not(:disabled) { filter: brightness(1.15); }
button:disabled { opacity: 0.45; cursor: not-allowed; }
`;
