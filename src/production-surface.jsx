import { createElement, Fragment, useState, useRef, useCallback, useEffect, useMemo } from "react";

// ══════════════════════════════════════════════════════════════════════
//  카메라 상수 — v6 동일 투영  (x→오른쪽-아래, y→오른쪽-위/깊이, U→수직)
// ══════════════════════════════════════════════════════════════════════
const XMAX = 8, YMAX = 8;
const VW = 524, VH = 510, PAD = 52;
const Dg = Math.PI / 180, AZ = -40 * Dg, EL = 40 * Dg;
const CA = Math.cos(AZ), SA = Math.sin(AZ), CE = Math.cos(EL), SE = Math.sin(EL);
const _raw = (x, y, u) => {
  const WX = y-4, WY = x-4;
  const ux = WX*CA - WY*SA, t = WX*SA + WY*CA;
  return { ux, uy: t*SE - u*CE, depth: t*CE + u*SE };
};

// BG_U : 단계별로 나타나는 등량곡선(IQ) 레벨
const BG_U = [4, 8, 12, 16, 20, 24];
const BG_C = ["#2dd4bf","#60a5fa","#4ade80","#facc15","#fb923c","#f472b6"];
const SC = "#fbbf24", EP_C = "#c084fc";
const U_MAX_SLIDER  = 24;   // 슬라이더·IC 최대 U
const DISPLAY_UMAX  = 30;   // 세 모드 공통 효용축 최대값 (U=30 으로 통일)

// 2D 패널 좌표
const P2 = { w:375, h:305, l:52, r:14, t:28, b:44, xM:10, yM:10 };
const gw2 = P2.w-P2.l-P2.r;
const tx2 = x => P2.l + (x/P2.xM)*gw2;
const ty2 = y => P2.h-P2.b - (y/P2.yM)*(P2.h-P2.t-P2.b);

const mkLine = (fn, N=46) => {
  const pts = Array.from({length:N+1}, (_,i) => {
    const {px,py} = fn(i/N); return `${px.toFixed(1)},${py.toFixed(1)}`;
  });
  return `M${pts[0]} ${pts.slice(1).map(p=>`L${p}`).join(" ")}`;
};

// ══════════════════════════════════════════════════════════════════════
//  buildMode — 효용함수별 기하학 사전계산
//  U(x,y) = A·(xy)^(h/2)    h차 동차 대칭 Cobb-Douglas
//
//  h=1.0 : 규모수익불변 (CRS) — 투입 t배 → 산출 정확히 t배  (IQ 등간격)
//  h=0.6 : 규모수익체감 (DRS) — 투입 t배 → 산출 t^0.6배     (IQ 간격 증가)
//  h=2.0 : 규모수익체증 (IRS) — 투입 t배 → 산출 t²배        (IQ 간격 감소)
// ══════════════════════════════════════════════════════════════════════
function buildMode(h, A) {
  const ufn     = (x, y) => A * Math.pow(Math.max(0, x*y), h/2);
  const xy_of_k = k       => Math.pow(k/A, 2/h);
  const isoy    = (x, k)  => xy_of_k(k) / x;
  const umax    = ufn(XMAX, YMAX);

  // 비균등 화면 배율 자동계산 — 세 모드 동일 U=30 기준으로 통일
  const _pts = [];
  for (let x=0; x<=8; x+=0.4)
    for (let y=0; y<=8; y+=0.4)
      _pts.push(_raw(x, y, Math.min(ufn(x, y), DISPLAY_UMAX)));   // ← U=30 캡
  [[9.8,0,0],[0,9.8,0],[0,0,DISPLAY_UMAX+4],[0,0,0]].forEach(([x,y,u]) => _pts.push(_raw(x,y,u)));
  const _ux = _pts.map(p=>p.ux), _uy = _pts.map(p=>p.uy);
  const miX=Math.min(..._ux), maX=Math.max(..._ux);
  const miY=Math.min(..._uy), maY=Math.max(..._uy);
  const SX=(VW-2*PAD)/(maX-miX), SZ=(VH-2*PAD)/(maY-miY);
  const OX=PAD-miX*SX, OY=PAD-miY*SZ;
  const proj = (x, y, u) => {
    const r = _raw(x, y, u);
    return { px: OX+r.ux*SX, py: OY+r.uy*SZ, depth: r.depth };
  };

  // 등량곡선(IQ) — 3D 생산곡면 위 / 바닥 그림자
  // 하한 0.005: 모든 IQ가 생산곡면 L끝(≈7.96)까지 균일하게 표시됨
  const mkC3D = (k, floor=false, N=160) => {
    const xy_k = xy_of_k(k);
    const xLo = Math.max(0.005, xy_k/YMAX), xHi = Math.min(XMAX-0.04, xy_k/0.005);
    if (xLo >= xHi) return "";
    const pts = [];
    for (let i=0; i<=N; i++) {
      const x = xLo+(xHi-xLo)*i/N, y = isoy(x, k);
      if (y<0.005||y>YMAX) continue;
      const {px,py} = proj(x, y, floor ? 0 : k);
      pts.push(`${px.toFixed(1)},${py.toFixed(1)}`);
    }
    return pts.length ? `M${pts[0]} ${pts.slice(1).map(p=>`L${p}`).join(" ")}` : "";
  };

  // 등량곡선(IQ) — 2D 패널
  const mkC2D = (k, N=80) => {
    const xy_k = xy_of_k(k);
    const xLo = Math.max(0.14, xy_k/P2.yM), xHi = Math.min(P2.xM-0.1, xy_k/0.14);
    if (xLo >= xHi) return "";
    const pts = [];
    for (let i=0; i<=N; i++) {
      const x = xLo+(xHi-xLo)*i/N, y = isoy(x, k);
      if (y<0.14||y>P2.yM-0.1) continue;
      pts.push(`${tx2(x).toFixed(1)},${ty2(y).toFixed(1)}`);
    }
    return pts.length ? `M${pts[0]} ${pts.slice(1).map(p=>`L${p}`).join(" ")}` : "";
  };

  // 법선 기반 램버트 음영 (h에 따라 편미분 계수 달라짐)
  const shade = (x, y) => {
    const u = ufn(x, y);
    if (u < 1e-9 || x < 0.01 || y < 0.01) return 0.28;
    const fx=(h/2)*u/x, fy=(h/2)*u/y;
    let nx=-fx, ny=-fy, nz=1;
    const L=Math.hypot(nx,ny,nz); nx/=L; ny/=L; nz/=L;
    const lx=0.40, ly=-0.32, lz=0.86, Ll=Math.hypot(lx,ly,lz);
    return 0.26 + 0.74*Math.max(0, (nx*lx+ny*ly+nz*lz)/Ll);
  };
  // 색상 램프 — DISPLAY_UMAX=30 기준으로 세 모드 동일 스케일
  const hcol = u => { const t=Math.min(1,u/DISPLAY_UMAX); return [46+t*128|0, 84+t*150|0, 150+t*66|0]; };

  // 곡면 쿼드 40×40 — DISPLAY_UMAX 초과 쿼드는 렌더링에서 제외
  const Nq=40, step=XMAX/Nq, quads=[];
  for (let i=0; i<Nq; i++) for (let j=0; j<Nq; j++) {
    const x0=0.03+i*step, x1=x0+step, y0=0.03+j*step, y1=y0+step;
    const cs = [[x0,y0],[x1,y0],[x1,y1],[x0,y1]].map(([x,y])=>proj(x,y,ufn(x,y)));
    const xc=(x0+x1)/2, yc=(y0+y1)/2, uc=ufn(xc,yc), li=shade(xc,yc);
    if (uc > DISPLAY_UMAX) continue;                                // ← U>30 스킵
    let [r,g,b] = hcol(uc);
    r=Math.min(255,r*li|0); g=Math.min(255,g*li|0); b=Math.min(255,b*li|0);
    const d = `M${cs[0].px.toFixed(1)},${cs[0].py.toFixed(1)} `
            + cs.slice(1).map(c=>`L${c.px.toFixed(1)},${c.py.toFixed(1)}`).join(" ")+"Z";
    quads.push({
      d, uc,  // uc 저장: selU >= uc 일 때만 렌더링
      fill: `rgb(${r},${g},${b})`,
      stroke: `rgba(${Math.min(255,r+22)},${Math.min(255,g+26)},${Math.min(255,b+30)},0.5)`,
      depth: (cs[0].depth+cs[1].depth+cs[2].depth+cs[3].depth)/4,
    });
  }
  quads.sort((a,b) => b.depth-a.depth);

  const gridX  = [1,2,3,4,5,6,7,8].map(xk => mkLine(t=>proj(xk, YMAX*t, ufn(xk, YMAX*t))));
  const gridY  = [1,2,3,4,5,6,7,8].map(yk => mkLine(t=>proj(XMAX*t, yk, ufn(XMAX*t, yk))));
  const ep3D   = mkLine(t=>proj(XMAX*0.99*t, XMAX*0.99*t, ufn(XMAX*0.99*t, XMAX*0.99*t)));
  const epf3D  = mkLine(t=>proj(XMAX*0.99*t, XMAX*0.99*t, 0));
  const floorPath = [[0,0],[XMAX,0],[XMAX,YMAX],[0,YMAX]]
    .map(([x,y])=>proj(x,y,0)).map((p,i)=>`${i?"L":"M"}${p.px.toFixed(1)},${p.py.toFixed(1)}`).join("")+"Z";

  const bg3D = BG_U.map(u => mkC3D(u));
  const bg2D = BG_U.map(u => mkC2D(u));

  return { h, A, umax, ufn, isoy, xy_of_k, proj,
           quads, gridX, gridY, ep3D, epf3D, floorPath, bg3D, bg2D, mkC3D, mkC2D };
}

// ── 세 가지 동차 유형 (모듈 로드 시 사전계산) ─────────────────────────
const MODES = [
  {
    ...buildMode(1.0, 4.0),
    label:"규모수익불변 (CRS)", hLabel:"h = 1", color:"#60a5fa",
    desc:"Q(tL,tK) = t · Q(L,K)",
    note:"IQ 등간격 — 투입 t배 → 산출 정확히 t배",
  },
  {
    ...buildMode(0.6, 7.5),
    label:"규모수익체감 (DRS)", hLabel:"h = 0.6", color:"#4ade80",
    desc:"Q(tL,tK) = t^0.6 · Q(L,K)",
    note:"IQ 간격 증가 — 투입 t배 → 산출 t^0.6배",
  },
  {
    ...buildMode(2.0, 0.8),
    label:"규모수익체증 (IRS)", hLabel:"h = 2", color:"#fb923c",
    desc:"Q(tL,tK) = t² · Q(L,K)  (Q = 0.8LK)",
    note:"IQ 간격 감소 — 투입 t배 → 산출 t²배",
  },
];

// ══════════════════════════════════════════════════════════════════════
//  COMPONENT
// ══════════════════════════════════════════════════════════════════════
function ProductionMap({initialMode=0} = {}) {
  const [modeIdx, setModeIdx] = useState(initialMode);
  const [selU,   setSelU]    = useState(0);   // 초기 0 → 아무것도 표시 안 됨
  const [anim,   setAnim]    = useState(false);
  const [showEP, setShowEP]  = useState(true);
  const uRef=useRef(0), ivRef=useRef(null);
  const mode = MODES[modeIdx];

  const stop = useCallback(() => {
    clearInterval(ivRef.current); ivRef.current=null; setAnim(false);
  }, []);

  const play = useCallback(() => {
    stop(); uRef.current=0; setSelU(0); setAnim(true);
    ivRef.current = setInterval(() => {
      uRef.current = Math.round((uRef.current+0.3)*100)/100;
      if (uRef.current >= U_MAX_SLIDER) {
        uRef.current=U_MAX_SLIDER; setSelU(U_MAX_SLIDER); stop();
      } else {
        setSelU(uRef.current);
      }
    }, 28);
  }, [stop]);

  useEffect(() => () => stop(), [stop]);

  // 모드 변경 → 초기화
  const handleMode = useCallback((idx) => {
    stop(); setModeIdx(idx); setSelU(0); uRef.current=0;
  }, [stop]);

  // +1 단위 스텝
  const stepU = useCallback(() => {
    if (anim) return;
    setSelU(v => {
      const next = Math.min(U_MAX_SLIDER, Math.floor(v) + 1);
      uRef.current = next;
      return next;
    });
  }, [anim]);

  // 리셋
  const resetU = useCallback(() => {
    stop(); setSelU(0); uRef.current=0;
  }, [stop]);

  // ── 동적 곡선 (선택 U 레벨) ──────────────────────────────────────
  const p3    = useMemo(() => selU>0 ? mode.mkC3D(selU) : "",       [selU, modeIdx]);
  const pF    = useMemo(() => selU>0 ? mode.mkC3D(selU, true) : "", [selU, modeIdx]);
  const p2sel = useMemo(() => selU>0 ? mode.mkC2D(selU) : "",       [selU, modeIdx]);

  const cpPath = useMemo(() => {
    if (selU <= 0) return "";
    const cs = [[0,0],[XMAX,0],[XMAX,YMAX],[0,YMAX]].map(([x,y])=>mode.proj(x,y,selU));
    return cs.map(({px,py},i)=>`${i?"L":"M"}${px.toFixed(1)},${py.toFixed(1)}`).join("")+"Z";
  }, [selU, modeIdx]);

  const drops = useMemo(() => {
    if (selU < 0.5) return [];
    const xy_k=mode.xy_of_k(selU);
    const xLo=Math.max(0.3,xy_k/YMAX), xHi=Math.min(XMAX-0.1,xy_k/0.3);
    if (xLo >= xHi) return [];
    const lines=[];
    for (let k=0; k<=12; k++) {
      const x=xLo+(xHi-xLo)*k/12, y=mode.isoy(x,selU);
      if (y<0.3||y>YMAX) continue;
      const t=mode.proj(x,y,selU), b=mode.proj(x,y,0);
      lines.push(<line key={k} x1={t.px} y1={t.py} x2={b.px} y2={b.py}
        stroke={SC} strokeWidth="0.8" strokeDasharray="3,2.5" opacity="0.5"/>);
    }
    return lines;
  }, [selU, modeIdx]);

  const epX   = Math.sqrt(Math.max(0, mode.xy_of_k(selU)));
  const ep3Pt = (selU>0 && epX<=XMAX) ? mode.proj(epX,epX,selU) : null;
  const ep2Pt = (selU>0 && epX<=P2.xM && epX<=P2.yM) ? {sx:tx2(epX),sy:ty2(epX)} : null;
  const isOnBg = BG_U.some(u => Math.abs(u-selU)<0.35);

  const aO=mode.proj(0,0,0), aX=mode.proj(XMAX+1.8,0,0),
        aY=mode.proj(0,YMAX+1.8,0), aU=mode.proj(0,0,DISPLAY_UMAX+5);

  // 2D 레이블 위치
  const label2D = (u) => {
    const xy_k = mode.xy_of_k(u);
    const xLo2=Math.max(0.14,xy_k/P2.yM), xHi2=Math.min(P2.xM-0.1,xy_k/0.14);
    if (xLo2 >= xHi2) return null;
    let xL = Math.min(P2.xM-0.5, Math.max(xLo2+0.1, xy_k));
    let yL = mode.isoy(xL, u);
    if (yL < 0.35 || yL > P2.yM-0.4) {
      xL = (xLo2+xHi2)*0.72; yL = mode.isoy(xL, u);
    }
    return (yL>=0.35&&yL<=P2.yM-0.4&&xL<=P2.xM-0.3) ? {xL,yL} : null;
  };

  // 현재까지 나타난 BG IC 수
  const visibleCount = BG_U.filter(u => u <= selU).length;

  return (
    <div className="s-wrap" style={{
      background:"#0b0f14", color:"#dde4ed",
      fontFamily:"'IBM Plex Mono','Menlo','Courier New',monospace",
      padding:"20px 22px", borderRadius:"18px", maxWidth:"1060px",
      margin:"0 auto", userSelect:"none", boxSizing:"border-box",
    }}>
      <style>{`
        /* ══════════════════════════════════════════════════════════
           반응형 모바일 대응  ·  GUIDELINE-Responsive-Mobile 기반
           핵심: SVG viewBox 자동 스케일 + flexWrap으로 레이아웃 처리
           JS/좌표계 수정 없이 CSS만으로 4단계 반응형 달성
           ══════════════════════════════════════════════════════════ */

        /* ─── 태블릿 (≤ 899px) ─────────────────────────────────── */
        @container (max-width: 899px) {
          .s-wrap  { padding: 14px 16px !important; }
          .s-modes { gap: 6px !important; }
          .s-mbtn  { padding: 8px 11px !important; }
        }

        /* ─── 모바일 세로 (≤ 699px) ────────────────────────────── */
        @container (max-width: 699px) {
          .s-wrap   { padding: 12px 13px !important; }
          .s-title  { font-size: clamp(15px,5vw,20px) !important; }
          .s-sub    { font-size: 13px !important; }
          .s-modes  { gap: 5px !important; margin-bottom: 10px !important; }
          .s-mbtn   { padding: 7px 10px !important; }
          .s-mlbl   { font-size: 13px !important; }
          .s-mh     { font-size: 13px !important; }
          .s-mdesc  { display: none !important; }
          .s-main   { gap: 10px !important; }
          .s-3d     { flex: none !important; max-width: 100% !important; }
          .s-right  { flex: none !important; width: 100% !important; }
          .s-ctrl   { max-height: 55vh; overflow-y: auto;
                      -webkit-overflow-scrolling: touch; }
          .s-cards  { display: none !important; }
        }

        /* ─── 모바일 가로 (높이 ≤ 499px + landscape) ───────────── */
        @media (max-height: 499px) and (orientation: landscape) {
          .s-wrap  { padding: 8px 10px !important; }
          .s-title { font-size: 14px !important; }
          .s-sub   { display: none !important; }
          .s-modes { gap: 4px !important; margin-bottom: 6px !important; }
          .s-mbtn  { padding: 5px 8px !important; flex: 0 0 auto !important; }
          .s-mlbl  { font-size: 13px !important; }
          .s-mh    { font-size: 13px !important; }
          .s-mdesc { display: none !important; }
          .s-main  { gap: 8px !important; }
          .s-3d    { flex: 1 1 auto !important; min-width: 0 !important; }
          .s-right { flex: 0 0 200px !important; width: 200px !important; }
          .s-ctrl  { max-height: calc(100vh - 80px); overflow-y: auto;
                      -webkit-overflow-scrolling: touch; }
          .s-cards { display: none !important; }
        }
      `}</style>

      {/* ── 타이틀 ── */}
      <div style={{textAlign:"center",marginBottom:"14px"}}>
        <div className="s-title" style={{
          fontSize:"clamp(20px,2.4vw,28px)", fontWeight:700,
          color:"#60a5fa", letterSpacing:"0.06em", lineHeight:1.3,
        }}>
          생산곡면과 등량곡선(IQ, Isoquant) 도출
        </div>
        <div className="s-sub" style={{fontSize:"13px",color:"#596475",marginTop:"5px"}}>
          Q(L,K) = A·(LK)^(h/2) &nbsp;·&nbsp; 대칭 Cobb-Douglas &nbsp;·&nbsp; 바닥 = LK 투입 평면, 높이 = 산출량(Q)
        </div>
      </div>

      {/* ── 동차 유형 선택 버튼 ── */}
      <div className="s-modes" style={{display:"flex",gap:"8px",marginBottom:"14px",flexWrap:"wrap"}}>
        {MODES.map((m,i) => {
          const active = i===modeIdx;
          return (
            <button className="s-mbtn" key={i} onClick={()=>handleMode(i)} style={{
              flex:"1 1 200px", padding:"10px 14px",
              background: active ? m.color+"1a" : "#121820",
              border:`2px solid ${active ? m.color : "#1e2d3d"}`,
              borderRadius:"10px", cursor:"pointer", textAlign:"left",
              transition:"border-color 0.15s,background 0.15s",
            }}>
              <div className="s-mlbl" style={{fontSize:"15px",fontWeight:700,color:active?m.color:"#596475"}}>
                {i===0?"①":i===1?"②":"③"} {m.label}
              </div>
              <div className="s-mh" style={{fontSize:"13px",color:active?m.color+"cc":"#3a4a5a",marginTop:"3px"}}>
                {m.hLabel}
              </div>
              <div className="s-mdesc" style={{fontSize:"13px",color:active?m.color+"aa":"#2a3a4a",marginTop:"2px",fontStyle:"italic"}}>
                {m.desc}
              </div>
            </button>
          );
        })}
      </div>

      {/* ── 메인 레이아웃 ── */}
      <div className="s-main" style={{display:"flex",gap:"12px",flexWrap:"wrap",alignItems:"flex-start"}}>

        {/* ───────── 3D 생산곡면 ───────── */}
        <div className="s-3d" style={{flex:"1 1 auto",minWidth:0,maxWidth:"524px",background:"#121820",borderRadius:"12px",
          border:`1px solid ${mode.color}33`,padding:"8px 10px"}}>
          <div style={{fontSize:"14px",color:mode.color,marginBottom:"5px",
            textAlign:"center",fontWeight:600,letterSpacing:"0.03em"}}>
            ① 생산곡면 — {mode.label} (h={mode.h.toFixed(1)}) &nbsp;|&nbsp; L→오른쪽, K→위(깊이), Q→높이
          </div>
          <svg viewBox="0 0 524 510" style={{display:"block",width:"100%",height:"auto"}}>
            <defs>
              <filter id="glw" x="-30%" y="-30%" width="160%" height="160%">
                <feGaussianBlur stdDeviation="2.8" result="b"/>
                <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
              </filter>
              <filter id="glwEP" x="-30%" y="-30%" width="160%" height="160%">
                <feGaussianBlur stdDeviation="1.8" result="b"/>
                <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
              </filter>
              <radialGradient id="floorGrad" cx="50%" cy="45%" r="70%">
                <stop offset="0%" stopColor="#15233c"/>
                <stop offset="100%" stopColor="#0c1422"/>
              </radialGradient>
            </defs>

            {/* 바닥 — 항상 표시 (투입 공간 기준선) */}
            <path d={mode.floorPath} fill="url(#floorGrad)" stroke="rgba(70,100,140,0.7)" strokeWidth="1"/>

            {/* 곡면 쿼드 — 초기부터 항상 표시 (생산곡면 먼저 보이기) */}
            {mode.quads.map((q,i) => (
              <path key={i} d={q.d} fill={q.fill} stroke={q.stroke} strokeWidth="0.35"/>
            ))}

            {/* 메시 격자 — 항상 표시 */}
            {mode.gridX.map((d,i) => (
              <path key={"gx"+i} d={d} fill="none" stroke="rgba(170,210,240,0.22)" strokeWidth="0.6"/>
            ))}
            {mode.gridY.map((d,i) => (
              <path key={"gy"+i} d={d} fill="none" stroke="rgba(170,210,240,0.22)" strokeWidth="0.6"/>
            ))}

            {/* 절단면 (U=selU 수평 단면) */}
            {cpPath && <path d={cpPath} fill="rgba(96,165,250,0.07)" stroke="#60a5fa" strokeWidth="1" strokeDasharray="5,3"/>}

            {/* 낙하선 */}
            {drops}

            {/* 확장경로 — 투입 증가에 따른 비용 최소화 경로 (w=r) */}
            {showEP && <path d={mode.epf3D} fill="none" stroke={EP_C} strokeWidth="1.1" strokeDasharray="4,2.5" opacity="0.48"/>}
            {showEP && <path d={mode.ep3D}  fill="none" stroke={EP_C} strokeWidth="2.4" filter="url(#glwEP)" opacity="0.92"/>}

            {/* 등량곡선(IQ) — U 레벨 통과 시 순차 생성 */}
            {BG_U.map((u,i) => {
              if (u > selU) return null;   // 아직 통과 전 → 숨김
              const active = Math.abs(u-selU) < 0.5;
              return (
                <path key={u} d={mode.bg3D[i]} fill="none" stroke={BG_C[i]}
                  strokeWidth={active?2.8:1.9}
                  opacity={active?1:0.72}
                  filter={active?"url(#glw)":undefined}/>
              );
            })}

            {/* 바닥 그림자 + 현재 등량곡선(IQ) */}
            {pF && <path d={pF} fill="none" stroke={SC} strokeWidth="1.1" strokeDasharray="4,3" opacity="0.4"/>}
            {p3 && <path d={p3} fill="none" stroke={SC} strokeWidth="3.0" filter="url(#glw)"/>}

            {/* 확장경로 접점 */}
            {showEP && ep3Pt && (
              <circle cx={ep3Pt.px} cy={ep3Pt.py} r={5.5}
                fill={EP_C} stroke="#0b0f14" strokeWidth="1.4" filter="url(#glwEP)"/>
            )}

            {/* 축 */}
            <line x1={aO.px} y1={aO.py} x2={aX.px} y2={aX.py} stroke="#6a7a8a" strokeWidth="1.3"/>
            <line x1={aO.px} y1={aO.py} x2={aY.px} y2={aY.py} stroke="#6a7a8a" strokeWidth="1.3"/>
            <line x1={aO.px} y1={aO.py} x2={aU.px} y2={aU.py} stroke="#6a7a8a" strokeWidth="1.3"/>
            <text x={aX.px+5}  y={aX.py+15} fill="#9aabbc" fontSize="14" fontStyle="italic" fontFamily="Georgia,serif">L</text>
            <text x={aY.px+7}  y={aY.py-3}  fill="#9aabbc" fontSize="14" fontStyle="italic" fontFamily="Georgia,serif">K</text>
            <text x={aU.px-18} y={aU.py+5}  fill="#9aabbc" fontSize="14" fontStyle="italic" fontFamily="Georgia,serif">Q</text>

            {/* 눈금 */}
            {[2,4,6,8].map(v=>{const p=mode.proj(v,0,0);return(
              <g key={"xt"+v}>
                <circle cx={p.px} cy={p.py} r="1.5" fill="#33445a"/>
                <text x={p.px+2} y={p.py+14} fill="#52647a" fontSize="13" textAnchor="middle">{v}</text>
              </g>);})}
            {[2,4,6,8].map(v=>{const p=mode.proj(0,v,0);return(
              <g key={"yt"+v}>
                <circle cx={p.px} cy={p.py} r="1.5" fill="#33445a"/>
                <text x={p.px+7} y={p.py+4} fill="#52647a" fontSize="13">{v}</text>
              </g>);})}
            {[10,20,30].map(v=>{const p=mode.proj(0,0,v);return(
              <g key={"ut"+v}>
                <line x1={p.px-4} y1={p.py} x2={p.px+4} y2={p.py} stroke="#33445a" strokeWidth="1"/>
                <text x={p.px-9} y={p.py+5} fill="#52647a" fontSize="13" textAnchor="end">{v}</text>
              </g>);})}

            {/* 현재 효용 수준 표시 */}
            {selU > 0 && (()=>{const p=mode.proj(0,0,selU); return(
              <text x={p.px-10} y={p.py-7} fill="#93c5fd" fontSize="13" fontWeight="bold" textAnchor="end">
                Q = {selU.toFixed(1)}
              </text>);})()}

            {/* 초기 안내 — 곡면은 보이지만 IC는 아직 없음 */}
            {selU === 0 && (
              <text x={aO.px+14} y={aO.py-18} fill="#3a5570"
                fontSize="13" fontStyle="italic">
                ↑ 산출량 수준을 높이면 등량곡선(IQ)이 나타납니다
              </text>
            )}
          </svg>
        </div>

        {/* ───────── 우측: 2D + 컨트롤 ───────── */}
        <div className="s-right" style={{flex:"1 1 360px",display:"flex",flexDirection:"column",gap:"12px",minWidth:0}}>

          {/* 2D 등량곡선(IQ) 지도 */}
          <div style={{background:"#121820",borderRadius:"12px",border:"1px solid #1e2d3d",padding:"8px 10px"}}>
            <div style={{fontSize:"14px",color:"#596475",marginBottom:"4px",textAlign:"center"}}>
              ② 등량곡선(IQ) 지도 — {mode.label}
            </div>
            <div style={{fontSize:"13px",color:mode.color,textAlign:"center",marginBottom:"5px",fontWeight:500}}>
              {mode.note}
            </div>
            <svg viewBox={`0 0 ${P2.w} ${P2.h}`} style={{display:"block",width:"100%",height:"auto"}}>
              <defs>
                <filter id="glw2">
                  <feGaussianBlur stdDeviation="2.8" result="b"/>
                  <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
                </filter>
              </defs>

              {/* 격자 */}
              {[2,4,6,8].map(v=>(
                <g key={v}>
                  <line x1={tx2(v)} y1={P2.t} x2={tx2(v)} y2={P2.h-P2.b} stroke="#1a2230" strokeWidth="0.6"/>
                  <line x1={P2.l} y1={ty2(v)} x2={P2.w-P2.r} y2={ty2(v)} stroke="#1a2230" strokeWidth="0.6"/>
                  <text x={tx2(v)} y={P2.h-P2.b+14} fill="#3a4a5a" fontSize="13" textAnchor="middle">{v}</text>
                  <text x={P2.l-8} y={ty2(v)+4} fill="#3a4a5a" fontSize="13" textAnchor="end">{v}</text>
                </g>
              ))}
              <line x1={P2.l} y1={P2.t} x2={P2.l} y2={P2.h-P2.b+2} stroke="#283848" strokeWidth="1.4"/>
              <line x1={P2.l-2} y1={P2.h-P2.b} x2={P2.w-P2.r+6} y2={P2.h-P2.b} stroke="#283848" strokeWidth="1.4"/>
              <text x={P2.w-P2.r+7} y={P2.h-P2.b+5} fill="#8899aa" fontSize="14" fontStyle="italic" fontFamily="Georgia,serif">L</text>
              <text x={P2.l} y={P2.t-9} fill="#8899aa" fontSize="14" fontStyle="italic" fontFamily="Georgia,serif">K</text>

              {/* 확장경로 — 초기부터 표시 */}
              {showEP && <>
                <line x1={tx2(0)} y1={ty2(0)} x2={tx2(9.7)} y2={ty2(9.7)}
                  stroke={EP_C} strokeWidth="1.3" strokeDasharray="5,3" opacity="0.6"/>
                <text x={tx2(8.5)+4} y={ty2(8.5)-8} fill={EP_C} fontSize="13" opacity="0.8">확장경로</text>
              </>}

              {/* 등량곡선(IQ) — U 레벨 통과 시 순차 생성 */}
              {BG_U.map((u,i) => {
                if (u > selU) return null;  // 아직 미생성
                const active = Math.abs(u-selU) < 0.35;
                const xi = Math.sqrt(Math.max(0, mode.xy_of_k(u)));
                const lbl = label2D(u);
                return (
                  <g key={u}>
                    <path d={mode.bg2D[i]} fill="none" stroke={BG_C[i]}
                      strokeWidth={active?2.6:1.8} opacity={active?1:0.55}
                      filter={active?"url(#glw2)":undefined}/>
                    {lbl && (
                      <text x={tx2(lbl.xL)+4} y={ty2(lbl.yL)}
                        fill={BG_C[i]} fontSize="13" opacity={active?1:0.65}>
                        IQ (Q={u})
                      </text>
                    )}
                    {showEP && xi<=P2.xM && xi<=P2.yM && (
                      <circle cx={tx2(xi)} cy={ty2(xi)} r={active?4.5:3.2}
                        fill={active?BG_C[i]:"none"} stroke={BG_C[i]}
                        strokeWidth="1.3" opacity={active?1:0.48}/>
                    )}
                  </g>
                );
              })}

              {/* 현재 U 레벨 등량곡선(IQ) — BG 외 연속값일 때 */}
              {!isOnBg && p2sel && selU > 0 && (()=>{
                const lbl = label2D(selU);
                return (
                  <g>
                    <path d={p2sel} fill="none" stroke={SC} strokeWidth="2.6" filter="url(#glw2)"/>
                    {lbl && (
                      <text x={tx2(lbl.xL)+4} y={ty2(lbl.yL)}
                        fill={SC} fontSize="13" fontWeight="bold">
                        IQ (Q={selU.toFixed(1)})
                      </text>
                    )}
                  </g>
                );
              })()}

              {/* 확장경로 접점 */}
              {showEP && ep2Pt && selU>0 && epX<=P2.xM && epX<=P2.yM && (
                <circle cx={ep2Pt.sx} cy={ep2Pt.sy} r={5.5}
                  fill={SC} stroke="#0b0f14" strokeWidth="1.5" filter="url(#glw2)"/>
              )}

              {/* 초기 안내 */}
              {selU === 0 && (
                <text x={P2.l+(P2.w-P2.l-P2.r)/2} y={P2.h/2} fill="#3a4a5a"
                  fontSize="14" textAnchor="middle">산출량 수준을 높여보세요</text>
              )}
            </svg>
          </div>

          {/* 컨트롤 패널 */}
          <div className="s-ctrl" style={{background:"#121820",borderRadius:"12px",border:"1px solid #1e2d3d",padding:"14px 16px"}}>

            {/* 효용 수준 표시 */}
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",marginBottom:"8px"}}>
              <span style={{fontSize:"14px",color:"#596475"}}>산출량 수준 (Q)</span>
              <span style={{fontSize:"17px",fontWeight:700,color:SC}}>
                {selU > 0 ? selU.toFixed(1) : "—"}
              </span>
            </div>

            {/* 슬라이더 */}
            <input type="range" min={0} max={U_MAX_SLIDER} step={0.5} value={selU}
              onChange={e=>{if(!anim){const v=+e.target.value;setSelU(v);uRef.current=v;}}}
              style={{width:"100%",accentColor:SC,cursor:"pointer"}}/>
            <div style={{display:"flex",justifyContent:"space-between",fontSize:"13px",color:"#3a4a5a",marginTop:"3px"}}>
              <span>0</span>
              <span style={{color:"#3a5068"}}>
                IQ 생성: {visibleCount}/{BG_U.length}개
              </span>
              <span>{U_MAX_SLIDER}</span>
            </div>

            {/* 버튼 행: +1단위 / 리셋 */}
            <div style={{display:"flex",gap:"8px",marginTop:"10px"}}>
              <button onClick={stepU} disabled={anim} style={{
                flex:1,padding:"9px",background:"#1e3a2a",
                border:"1px solid #2a5a3a",borderRadius:"8px",
                color:anim?"#3a4a5a":"#4ade80",fontSize:"14px",
                fontFamily:"inherit",cursor:anim?"not-allowed":"pointer",fontWeight:700,
              }}>
                ＋1 단위
              </button>
              <button onClick={resetU} style={{
                padding:"9px 14px",background:"#1a2230",
                border:"1px solid #2a3a4a",borderRadius:"8px",
                color:"#596475",fontSize:"14px",
                fontFamily:"inherit",cursor:"pointer",
              }}>
                초기화
              </button>
            </div>

            {/* 확장경로 토글 */}
            <div style={{display:"flex",alignItems:"center",gap:"9px",marginTop:"12px",marginBottom:"10px",cursor:"pointer"}}
              onClick={()=>setShowEP(!showEP)}>
              <div style={{width:"34px",height:"18px",borderRadius:"9px",
                background:showEP?"rgba(192,132,252,0.22)":"#1a2230",
                border:`1px solid ${showEP?EP_C:"#2a3a4a"}`,position:"relative",flexShrink:0}}>
                <div style={{position:"absolute",top:"3px",left:showEP?"17px":"3px",
                  width:"10px",height:"10px",borderRadius:"50%",
                  background:showEP?EP_C:"#3a4a5a",transition:"left 0.18s"}}/>
              </div>
              <span style={{fontSize:"14px",color:showEP?EP_C:"#3a4a5a"}}>확장경로 표시</span>
            </div>

            {/* 자동 재생 */}
            <button onClick={anim?stop:play} style={{
              width:"100%",padding:"10px",background:anim?"#151d28":"#1d4ed8",
              border:`1px solid ${anim?"#2a3a4a":"#3b82f6"}`,borderRadius:"8px",
              color:anim?"#596475":"#e2e8f0",fontSize:"14px",fontFamily:"inherit",
              cursor:"pointer",fontWeight:600,
            }}>
              {anim?"⏹  정지":"▶  등량곡선(IQ) 자동 생성"}
            </button>
          </div>
        </div>
      </div>

      {/* ── 하단 정보 카드 ── */}
      <div className="s-cards" style={{display:"flex",gap:"10px",marginTop:"14px",flexWrap:"wrap"}}>
        {[
          {
            icon:"✂️", col:"#60a5fa",
            title:"수평 절단 = 등량곡선(IQ)",
            body:selU>0
              ? `산출량 Q=${selU.toFixed(1)} 에서 수평으로 자른\n단면의 경계선 = 등량곡선(IQ)\nLK = ${mode.xy_of_k(selU).toFixed(2)}`
              : "산출량 수준을 높이면\n수평 절단면이 나타납니다",
          },
          {
            icon:"📐", col:mode.color,
            title:`${mode.h.toFixed(1)}차 동차함수 — ${mode.label}`,
            body:selU>0
              ? `${mode.desc}\n비용최소화점(w=r): L = K = ${epX.toFixed(2)}\n${mode.note}`
              : `${mode.desc}\n\n${mode.note}`,
          },
          {
            icon:"🗺️", col:"#4ade80",
            title:"등량곡선(IQ) 방정식",
            body:selU>0
              ? `LK = ${mode.xy_of_k(selU).toFixed(2)}\n↔  K = ${mode.xy_of_k(selU).toFixed(2)} / L\n(직각쌍곡선)`
              : `K = c / L  (직각쌍곡선)\nc = (Q/A)^(2/h)`,
          },
        ].map(({icon,col,title,body}) => (
          <div key={title} style={{flex:"1 1 190px",background:"#121820",borderRadius:"10px",
            border:"1px solid #1e2d3d",borderTop:`2px solid ${col}`,padding:"12px 14px"}}>
            <div style={{fontSize:"14px",fontWeight:700,color:col,marginBottom:"5px"}}>{icon} {title}</div>
            <div style={{fontSize:"13px",color:"#7a8a9a",lineHeight:1.7,whiteSpace:"pre-line"}}>{body}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* Basic principle and four-tab shell. Kept identical in the source and standalone bundle. */
function makeProductionLab(React, modes, MapPanel) {
  const {createElement: e, useState, useEffect} = React;
  const stageNames = ["생산곡면", "동일 산출량의 생산요소 조합", "수평 절단", "평면 투영", "산출량 수준 변경"];
  const descriptions = [
    "높이는 산출량 Q(L,K)입니다. 서로 다른 생산요소 조합이 같은 높이에 있을 수 있을까요?",
    "A, B, C는 서로 다른 생산요소 조합이지만 같은 높이에 놓입니다. 노란 곡선 위의 모든 생산요소 조합도 같은 산출량을 생산합니다.",
    "같은 높이의 수평면과 생산곡면이 만나는 교선 위의 모든 점은 동일한 산출량을 생산합니다.",
    "교선과 세 점을 노동·자본 평면에 수직으로 투영하면 등량곡선이 됩니다. 세 점만 이은 선이 아니라 같은 산출량을 생산하는 모든 생산요소 조합의 집합입니다.",
    "산출량 수준이나 세 조합을 바꾸어 보세요. 같은 산출량 수준에서 조합은 달라도 하나의 등량곡선에 놓입니다."
  ];
  const factors = [[.5,1,2],[.625,1.2,1.6],[.8,1.25,1.8]];
  const pointColors = ["#5eead4","#facc15","#f9a8d4"];
  const f = n => Number(n.toFixed(3)).toString();
  const css = [
    ".us-lab{max-width:1440px;margin:auto;padding:8px 12px;color:#dde4ed;font:13px system-ui,'Malgun Gothic',sans-serif;line-height:1.45;min-width:0}",
    ".us-heading{font-size:20px;font-weight:700;color:#93c5fd;text-align:center;margin:0 0 6px}",
    ".us-tabs,.us-steps,.us-actions{display:flex;flex-wrap:wrap;gap:5px;margin:6px 0}",
    ".us-tabs button,.us-steps button,.us-actions button,.us-level button{flex:1 1 auto;min-width:0;background:#182632;color:#dbeafe;border:1px solid #536a7f;border-radius:6px;padding:6px 9px;font:inherit;cursor:pointer}",
    ".us-tabs button[aria-pressed=true],.us-steps button[aria-pressed=true]{border-color:#5eead4;background:#183e40;color:#99f6e4;font-weight:700}",
    ".us-lab button:focus-visible,.us-lab input:focus-visible{outline:2px solid #facc15;outline-offset:2px}",
    ".us-lab button:disabled{opacity:.5;cursor:default}",
    ".us-lab .s-modes,.us-lab .s-wrap>div:first-of-type:has(.s-title){display:none!important}",
    ".us-lab .s-wrap{padding:4px 0!important;max-width:none!important}",
    ".us-basic{min-width:0}.us-layout{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:8px;align-items:start}",
    ".us-panel{background:#121820;border:1px solid #35475c;border-radius:9px;padding:7px;min-width:0}",
    ".us-panel h3{margin:0 0 3px;text-align:center;font-size:14px;color:#a5d8e6}",
    ".us-panel svg{display:block;width:100%;height:auto;max-height:390px}",
    ".us-explain{padding:6px 9px;border-left:3px solid #5eead4;background:#172b32;margin:6px 0;color:#e5edf6}",
    ".us-table{width:min(100%,640px);margin:4px auto 0;border-collapse:collapse;font-variant-numeric:tabular-nums;text-align:center;table-layout:fixed}",
    ".us-table th,.us-table td{padding:2px 5px;border-bottom:1px solid #344357}.us-table th:first-child,.us-table td:first-child{text-align:left}",
    ".us-formula{color:#fde68a;font-weight:600;margin:4px 0;text-align:center}",
    ".us-level{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:6px auto;max-width:850px}.us-level input{flex:1 1 140px;min-width:0;accent-color:#5eead4}.us-level button{flex:0 0 auto}",
    ".us-ordinal{padding:5px 8px;color:#c6d5e3;background:#17232c;border-radius:5px;margin:3px 0}",
    "html:not(.compact) .us-panel svg{max-height:510px}",
    "@media(min-width:900px){html.compact .us-panel svg{max-height:clamp(225px,calc(100vh - 480px),390px)}html.compact .us-basic .us-table th,html.compact .us-basic .us-table td{padding:1px 5px}}",
    "@media(max-width:679px){.us-layout{grid-template-columns:minmax(0,1fr)}.us-heading{font-size:17px}.us-tabs button{flex:1 1 42%}.us-steps button{flex:1 1 29%}}",
    "@media(min-width:680px) and (max-width:999px){html.compact.econviz-embedded #root>.us-lab{height:auto!important;overflow:visible!important;display:block!important}}"
  ].join("\n");
  // Rotate basic-tab camera so positive y points toward one o'clock.
  // Compress only the displayed U dimension, preserving the xy plane and y-axis direction.
  // Other tabs retain their camera; the underlying utility function is unchanged.
  const basicSurface=(()=>{
    const m=modes[0], az=-70*Math.PI/180, el=40*Math.PI/180;
    const ca=Math.cos(az),sa=Math.sin(az),ce=Math.cos(el),se=Math.sin(el),zScale=.36;
    const raw=(x,y,u)=>{
      const wx=y-4,wy=x-4,ux=wx*ca-wy*sa,t=wx*sa+wy*ca;
      return {ux,uy:t*se-u*ce*zScale,depth:t*ce+u*se*zScale};
    };
    const bounds=[];
    for(let i=0;i<=40;i++)for(let j=0;j<=40;j++){
      const x=i/5,y=j/5; bounds.push(raw(x,y,m.ufn(x,y)));
    }
    [[9.8,0,0],[0,9.8,0],[0,0,35],[0,0,0]].forEach(p=>bounds.push(raw(...p)));
    const minX=Math.min(...bounds.map(p=>p.ux)),maxX=Math.max(...bounds.map(p=>p.ux));
    const minY=Math.min(...bounds.map(p=>p.uy)),maxY=Math.max(...bounds.map(p=>p.uy));
    const scale=Math.min(420/(maxX-minX),406/(maxY-minY));
    const ox=(524-scale*(minX+maxX))/2,oy=(510-scale*(minY+maxY))/2;
    const proj=(x,y,u)=>{
      const r=raw(x,y,u);
      return {px:ox+scale*r.ux,py:oy+scale*r.uy,depth:r.depth};
    };
    const path=points=>points.map((p,i)=>(i?"L":"M")+p.px.toFixed(2)+","+p.py.toFixed(2)).join(" ");
    const quads=[];
    for(let i=0;i<40;i++)for(let j=0;j<40;j++){
      const x=i/5,y=j/5,w=.2,u=m.ufn(x+w/2,y+w/2),t=Math.min(1,u/32);
      const corners=[[x,y],[x+w,y],[x+w,y+w],[x,y+w]].map(([a,b])=>proj(a,b,m.ufn(a,b)));
      const nx=-u/(2*(x+w/2)),ny=-u/(2*(y+w/2)),norm=Math.hypot(nx,ny,1);
      const shade=.34+.66*Math.max(0,(nx*.40-ny*.32+.86)/(norm*Math.hypot(.40,.32,.86)));
      const rgb=[46+128*t,84+150*t,150+66*t].map(v=>Math.round(v*shade));
      quads.push({d:path(corners)+"Z",fill:"rgb("+rgb.join(",")+")",stroke:"rgba(170,210,240,.19)",depth:corners.reduce((v,p)=>v+p.depth,0)/4});
    }
    quads.sort((a,b)=>b.depth-a.depth);
    const gridX=[],gridY=[];
    for(let v=1;v<=8;v++){
      gridX.push(path(Array.from({length:81},(_,i)=>proj(v,i/10,m.ufn(v,i/10)))));
      gridY.push(path(Array.from({length:81},(_,i)=>proj(i/10,v,m.ufn(i/10,v)))));
    }
    return {proj,quads,gridX,gridY,floorPath:path([[0,0],[8,0],[8,8],[0,8]].map(([x,y])=>proj(x,y,0)))+"Z"};
  })();
  function Basic() {
    const [stage,setStage] = useState(0);
    const [level,setLevel] = useState(8);
    const [preset,setPreset] = useState(0);
    const [playing,setPlaying] = useState(false);
    const mode = modes[0], c=mode.xy_of_k(level), t=Math.sqrt(c);
    const pts=factors[preset].map((k,i)=>({label:"ABC"[i],x:t*k,y:t/k,color:pointColors[i]}));
    const p3=basicSurface.proj;
    const p2=(x,y)=>({px:42+x*39,py:337-y*39});
    const xyPath=(project,u)=>Array.from({length:161},(_,i)=>{
      const x=c/8+(8-c/8)*i/160, p=project(x,c/x,u);
      return (i?"L":"M")+p.px.toFixed(2)+","+p.py.toFixed(2);
    }).join(" ");
    const plane=[[0,0],[8,0],[8,8],[0,8]].map(([x,y],i)=>{
      const p=p3(x,y,level);return (i?"L":"M")+p.px+","+p.py;
    }).join(" ")+"Z";
    const line=(a,b,props={})=>e("line",{x1:a.px,y1:a.py,x2:b.px,y2:b.py,stroke:"#9aafc2",strokeWidth:1.2,...props});
    const label=(p,txt,props={})=>e("text",{x:p.px,y:p.py,fill:"#dbeafe",fontSize:14,...props},txt);
    const marker=(p,name,col,props={},offset=null)=>e("g",props,
      e("circle",{cx:p.px,cy:p.py,r:5.5,fill:col,stroke:"#0b0f14",strokeWidth:1.5}),
      label(p,name,{x:p.px+(offset?.[0]??9),y:p.py+(offset?.[1]??-8),fill:col,fontWeight:700,stroke:"#0b0f14",strokeWidth:2.5,paintOrder:"stroke"}));
    useEffect(()=>{
      if(!playing)return;
      if(stage===4){setPlaying(false);return;}
      const id=setTimeout(()=>setStage(s=>Math.min(4,s+1)),1500);
      return ()=>clearTimeout(id);
    },[playing,stage]);
    const chooseStage=n=>{setPlaying(false);setStage(n);};
    const reset=()=>{setPlaying(false);setStage(0);setLevel(8);setPreset(0);};
    const o=p3(0,0,0), xx=p3(9.8,0,0), yy=p3(0,9.8,0), uu=p3(0,0,35);
    const graph3=e("svg",{viewBox:"38 0 448 510",role:"img","aria-label":"3차원 생산곡면과 수평 절단 및 수직 투영 (산출량축 표시 배율 조정)"},
      e("path",{d:basicSurface.floorPath,fill:"#15233c",stroke:"#738da8"}),
      basicSurface.quads.map((q,i)=>e("path",{key:"q"+i,d:q.d,fill:q.fill,stroke:q.stroke,strokeWidth:.35})),
      [...basicSurface.gridX,...basicSurface.gridY].map((d,i)=>e("path",{key:"g"+i,d,fill:"none",stroke:"#b2d1e8",opacity:.26,strokeWidth:.65})),
      line(o,xx),line(o,yy),line(o,uu),
      label(xx,"L",{x:xx.px+4,y:xx.py+12}),label(yy,"K",{x:yy.px+7,y:yy.py-3}),label(uu,"Q",{x:uu.px-18,y:uu.py+5}),
      [2,4,6,8].flatMap(v=>[label(p3(v,0,0),v,{key:"L"+v,y:p3(v,0,0).py+15,fill:"#aabed1",fontSize:12,textAnchor:"middle"}),label(p3(0,v,0),v,{key:"K"+v,x:p3(0,v,0).px-7,y:p3(0,v,0).py+3,fill:"#aabed1",fontSize:12,textAnchor:"end",stroke:"#0b0f14",strokeWidth:2,paintOrder:"stroke"})]),
      [4,8,12,16,24,30].filter(v=>stage<1||v!==level).map(v=>label(p3(0,0,v),v,{key:"u"+v,x:p3(0,0,v).px-9,textAnchor:"end",fill:"#dbeafe",fontSize:12,stroke:"#0b0f14",strokeWidth:2,paintOrder:"stroke"})),
      stage>=2&&e("path",{"data-testid":"us-plane",d:plane,fill:"#60a5fa",fillOpacity:.15,stroke:"#93c5fd",strokeDasharray:"5 3",strokeWidth:1.4}),
      stage>=1&&e("g",null,line(p3(0,0,level),p3(0,8,level),{stroke:"#facc15",strokeDasharray:"4 4",opacity:.85}),line(p3(0,0,level),p3(8,0,level),{stroke:"#facc15",strokeDasharray:"4 4",opacity:.85}),label(p3(0,0,level),"Q = "+level,{x:p3(0,0,level).px-10,y:p3(0,0,level).py-5,textAnchor:"end",fill:"#fde68a",fontWeight:700,stroke:"#0b0f14",strokeWidth:3,paintOrder:"stroke"})),
      stage>=1&&e("path",{d:xyPath(p3,level),fill:"none",stroke:"#0b0f14",strokeWidth:5.5,opacity:.85}),
      stage>=1&&e("path",{"data-testid":"us-intersection",d:xyPath(p3,level),fill:"none",stroke:"#facc15",strokeWidth:3.2}),
      stage>=3&&e("path",{"data-testid":"us-floor-curve",d:xyPath(p3,0),fill:"none",stroke:"#5eead4",strokeWidth:2.7,strokeDasharray:"6 3"}),
      stage>=3&&pts.map(p=>e("g",{key:"drop"+p.label},
        line(p3(p.x,p.y,level),p3(p.x,p.y,0),{stroke:p.color,strokeWidth:2,strokeDasharray:"5 3","data-testid":"us-drop"}),
        marker(p3(p.x,p.y,0),p.label+"′",p.color,{},p.label==="A"?[-18,-9]:p.label==="B"?[-16,16]:[9,15]))),
      stage>=1&&pts.map(p=>marker(p3(p.x,p.y,mode.ufn(p.x,p.y)),p.label,p.color,{key:p.label,"data-testid":"us-top-point"},p.label==="A"?[-18,-9]:p.label==="B"?[5,-12]:[9,5]))
    );
    const graph2=e("svg",{viewBox:"0 0 380 370",role:"img","aria-label":"2차원 노동·자본 평면의 등량곡선"},
      [2,4,6,8].flatMap(v=>[
        line(p2(v,0),p2(v,8),{key:"xg"+v,stroke:"#344357",strokeWidth:.7}),
        line(p2(0,v),p2(8,v),{key:"yg"+v,stroke:"#344357",strokeWidth:.7}),
        label(p2(v,0),v,{key:"L"+v,y:354,textAnchor:"middle",fontSize:12}),
        label(p2(0,v),v,{key:"K"+v,x:32,textAnchor:"end",fontSize:12})]),
      line(p2(0,0),p2(8.25,0)),line(p2(0,0),p2(0,8.25)),
      label(p2(8.25,0),"L",{y:355}),label(p2(0,8.25),"K",{x:30}),label(p2(0,0),"0",{x:30,y:354,fontSize:12}),
      stage>=3&&e("path",{"data-testid":"us-2d-curve",d:xyPath(p2,0),fill:"none",stroke:"#5eead4",strokeWidth:2.8}),
      stage>=3&&pts.map(p=>marker(p2(p.x,p.y),p.label+"′",p.color,{key:p.label,"data-testid":"us-2d-point"})),
      stage<3&&e("text",{x:195,y:179,fill:"#aabed1",fontSize:13,textAnchor:"middle"},"평면 투영 단계에서 나타납니다")
    );
    return e("section",{className:"us-basic","data-stage":stage,"data-level":level,"data-preset":preset},
      e("div",{className:"us-steps","aria-label":"도출 단계"},stageNames.map((name,i)=>e("button",{key:i,type:"button","data-step":i,"aria-pressed":stage===i,onClick:()=>chooseStage(i)},["⓪","①","②","③","④"][i]+" "+name))),
      e("div",{className:"us-explain","aria-live":"polite"},descriptions[stage]),
      e("div",{className:"us-layout"},
        e("div",{className:"us-panel"},e("h3",null,"3차원 생산곡면 · Q = 4√(LK)"),graph3),
        e("div",{className:"us-panel"},e("h3",null,"2차원 노동·자본 평면"),graph2)),
      stage>=1&&e("table",{className:"us-table","aria-label":"세 생산요소 조합의 산출량 비교"},
        e("thead",null,e("tr",null,["생산요소 조합","L","K","산출량 Q"].map(v=>e("th",{key:v,scope:"col"},v)))),
        e("tbody",null,pts.map(p=>e("tr",{key:p.label,"data-x":p.x,"data-y":p.y,"data-u":mode.ufn(p.x,p.y)},
          e("th",{scope:"row",style:{color:p.color}},p.label),e("td",null,f(p.x)),e("td",null,f(p.y)),e("td",null,f(mode.ufn(p.x,p.y))))))),
      stage>=1&&e("div",{className:"us-formula"}, "Q = "+level+"  ⇔  LK = "+f(c)+(stage>=3?"  ⇔  K = "+f(c)+" / L":"")),
      stage===4&&e("div",{className:"us-level"},e("label",{htmlFor:"us-level"},"산출량 수준 Q = "+level),e("input",{id:"us-level",type:"range",min:4,max:16,step:4,value:level,onChange:v=>setLevel(Number(v.target.value))}),e("span",null,"4–16"),e("button",{type:"button",onClick:()=>setPreset(p=>(p+1)%factors.length)},"다른 세 조합")),
      e("div",{className:"us-actions"},
        e("button",{type:"button",disabled:stage===0,onClick:()=>chooseStage(stage-1)},"이전 단계"),
        e("button",{type:"button",disabled:stage===4,onClick:()=>chooseStage(stage+1)},"다음 단계"),
        e("button",{type:"button",onClick:()=>{if(playing){setPlaying(false);}else{setStage(0);setPlaying(true);}}},playing?"자동 재생 정지":"전체 과정 자동 재생"),
        e("button",{type:"button",onClick:reset},"초기화")),
      stage===4&&e("div",{className:"us-ordinal"},"같은 등량곡선 위의 생산요소 조합은 동일한 산출량을 생산합니다. 더 높은 등량곡선은 더 많은 산출량을 나타냅니다. 표시 좌표는 소수 셋째 자리까지 반올림합니다.")
    );
  }
  return function ProductionLab(){
    const [tab,setTab]=useState({i:-1,version:0});
    const pick=i=>setTab(v=>({i,version:v.version+1}));
    return e("div",{className:"us-lab"},
      e("style",null,css),
      e("h1",{className:"us-heading"},"생산곡면과 등량곡선"),
      e("nav",{className:"us-tabs","aria-label":"학습 탭"},
        e("button",{type:"button",className:"us-basic-tab","aria-pressed":tab.i===-1,onClick:()=>pick(-1)},"① 기본 원리"),
        modes.map((m,i)=>e("button",{key:i,type:"button",className:"s-mbtn","aria-pressed":tab.i===i,onClick:()=>pick(i)},["②","③","④"][i]+" "+["선형 동차","체감 동차","체증 동차"][i]+" ("+m.hLabel+")"))),
      tab.i===-1?e(Basic,{key:"basic"+tab.version}):e(React.Fragment,null,
        e("div",{className:"us-ordinal"},"같은 투입 비율을 유지하는 방사선(예: L=K)을 따라 동일한 산출량 증가분에 대응하는 등량곡선 간격을 비교합니다. Q(tL,tK)=t^h Q(L,K). 대칭 생산함수와 동일한 요소가격(w=r)에서만 L=K를 비용최소화 확장경로로 해석합니다."),
        e(MapPanel,{key:"map"+tab.version,initialMode:tab.i}))
    );
  };
}

export default makeProductionLab({createElement,Fragment,useState,useEffect},MODES,ProductionMap);
