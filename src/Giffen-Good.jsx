import { useState, useMemo, useEffect, useRef, useCallback } from "react";

const T={bg:"#0a0f14",surface:"#111820",border:"#1e2d3d",text:"#e8eef4",
  muted:"#6a8299",faint:"#3a5068",green:"#34d399",blue:"#60a5fa",
  purple:"#a78bfa",orange:"#fb923c",yellow:"#fbbf24",teal:"#2dd4bf",
  red:"#f87171",axis:"#2a3f52",grid:"rgba(42,63,82,0.4)"};

const GW=580,GH=500,MG={top:24,right:22,bottom:66,left:52};
const SW=GW+MG.left+MG.right,SH=GH+MG.top+MG.bottom,yAX=MG.top+GH;
const cvX=(x,XM)=>MG.left+(x/XM)*GW;
const cvY=(y,YM)=>MG.top+GH-(y/YM)*GH;

/* ── U = min{y+B, A(x+y)},  A>1 ── */
// 최적: 항상 kink에서  y+B = A(x+y) = U
// x* = [M(1-A)+Py·B] / [Px(1-A)+Py·A]   → ∂x/∂Px > 0 기펜재!
// y* = (Ax*-B)/(1-A)                       → ∂x/∂M  < 0 열등재!
// SE = 0 (레온티에프 무대체), IE = PE

function demand(M,Px,Py,A,B){
  const D=Px*(1-A)+Py*A, N=M*(1-A)+Py*B;
  if(D<=0||N<=0||N/D<=0) return null;
  const x=N/D, y=(A*x-B)/(1-A);
  if(x<=0||y<=0) return null;
  return{x,y};
}

const Ugif=(x,y,A,B)=>Math.min(y+B,A*(x+y));

// L자형 IC: kink에서 꺾이는 두 선분
// ① 내리막(슬로프): x+y = U₀/A  (kink까지)
// ② 수평: y = U₀-B        (kink 오른쪽)
function mkIC(U0,A,B,XM,YM){
  const yk=U0-B, xk=U0/A-yk;
  if(yk<0||yk>YM||xk<0) return "";
  const yTop=Math.min(U0/A,YM);
  const xTop=Math.max(U0/A-yTop,0);
  const pts=[
    `M${cvX(xTop,XM).toFixed(1)},${cvY(yTop,YM).toFixed(1)}`,
    `L${cvX(xk,XM).toFixed(1)},${cvY(yk,YM).toFixed(1)}`,
    `L${cvX(XM,XM).toFixed(1)},${cvY(yk,YM).toFixed(1)}`
  ];
  return pts.join(" ");
}

function compute(M,Px,Py,Pn,A,B){
  const E1=demand(M,Px,Py,A,B); if(!E1) return null;
  const E3=demand(M,Pn,Py,A,B);
  const U1=Ugif(E1.x,E1.y,A,B);
  const U3=E3?Ugif(E3.x,E3.y,A,B):null;
  const PE=E3?E3.x-E1.x:0;
  // 슬러츠키 (SE=0이므로 E4=E1)
  const Ms=Pn*E1.x+Py*E1.y;
  const dxdM=(1-A)/(Px*(1-A)+Py*A);
  const dxdPx=-((M*(1-A)+Py*B)*(1-A))/Math.pow(Px*(1-A)+Py*A,2);
  // 소득확장경로 kink locus: y=(Ax-B)/(1-A) = -[A/(A-1)]x + B/(A-1)
  const epSlope=A/(1-A);  // 음수 (A>1)
  const epIntercept=-B/(1-A); // 양수
  return{x1:E1.x,y1:E1.y,x3:E3?.x??0,y3:E3?.y??0,
    U1,U3,PE,SE:0,IE:PE,dxdM,dxdPx,
    BL1:{y0:M/Py,xi:M/Px,sl:Px/Py},BL2:{y0:M/Py,xi:M/Pn,sl:Pn/Py},
    Ms,epSlope,epIntercept};
}

function calcAxes(D,A,B){
  const yMax=Math.max(D.y1,D.y3,(D.U1+2-B),(D.BL1.y0))*1.2;
  const xMax=Math.max(D.x1,D.x3)*1.8;
  return{XM:Math.max(3,Math.ceil(xMax)),YM:Math.max(4,Math.ceil(yMax))};
}

function getTicks(v){
  if(!v||v<=0||!isFinite(v))return[];
  const r=v/6,m=Math.pow(10,Math.floor(Math.log10(r)));
  const s=Math.ceil(r/m)*m;const a=[];
  for(let t=s;t<=v*.97;t+=s)a.push(+(t.toFixed(6)));return a;
}

function Sld({lbl,min,max,step,val,set,vc=T.text}){
  return(<div style={{marginBottom:5}}>
    <div style={{display:"flex",justifyContent:"space-between",fontSize:13,marginBottom:2}}>
      <span style={{color:T.muted}}>{lbl}</span>
      <span style={{color:vc,fontWeight:800,fontFamily:"monospace"}}>{val.toFixed(step<1?1:0)}</span>
    </div>
    <input type="range" min={min} max={max} step={step} value={val}
      onChange={e=>set(parseFloat(e.target.value))}
      style={{width:"100%",accentColor:vc,height:3,cursor:"pointer"}}/>
  </div>);
}

function BLine({y0,sl,color,sw,da,op,XM,toX,toY}){
  const xi=y0/sl,ex=Math.min(xi,XM),ey=ex<xi?Math.max(0,y0-sl*XM):0;
  return(<line x1={toX(0)} y1={toY(y0)} x2={toX(ex)} y2={toY(ey)}
    stroke={color} strokeWidth={sw} opacity={op||1} strokeDasharray={da||undefined}/>);
}

/* 수요곡선 미니 SVG (Px에 따른 x* 변화) */
function DemandCurve({M,Py,A,B,Px,Pn,toXd,toYd,W,H}){
  const PxArr=Array.from({length:50},(_,i)=>0.5+i*(Px*2.5-0.5)/49);
  const pts=PxArr.map(p=>{const d=demand(M,p,Py,A,B);return d?{p,x:d.x}:null;}).filter(Boolean);
  if(pts.length<2) return null;
  let d="";
  pts.forEach((pt,i)=>{
    const sx=(pt.p/(Px*2.5))*W+10, sy=H-(pt.x/Math.max(...pts.map(p=>p.x))+.05)*H*.9;
    d+=i===0?`M${sx.toFixed(1)},${sy.toFixed(1)}`:`L${sx.toFixed(1)},${sy.toFixed(1)}`;
  });
  const cur=demand(M,Px,Py,A,B);
  const nw=demand(M,Pn,Py,A,B);
  const xMax=Math.max(...pts.map(p=>p.x));
  const sx1=(Px/(Px*2.5))*W+10, sy1=H-((cur?.x||0)/xMax)*(H*.9);
  const sx3=(Pn/(Px*2.5))*W+10, sy3=H-((nw?.x||0)/xMax)*(H*.9);
  return(
    <g>
      <path d={d} fill="none" stroke={T.red} strokeWidth="2.5"/>
      {cur&&<circle cx={sx1} cy={sy1} r="5" fill={T.blue}/>}
      {nw&&<circle cx={sx3} cy={sy3} r="5" fill={T.green}/>}
      <text x={W*.45} y={H+14} fill={T.muted} fontSize="9" textAnchor="middle">Pₓ →</text>
      <text x={8} y={H*.5} fill={T.muted} fontSize="9" textAnchor="middle" transform={`rotate(-90,8,${H*.5})`}>x 수요</text>
      <text x={W*.5} y={14} fill={T.red} fontSize="10" fontWeight="700" textAnchor="middle">수요곡선 우상향 ↗ (기펜재!)</text>
    </g>);
}

export default function App(){
  const[M,setM]=useState(24);const[Px,setPx]=useState(4);
  const[Py,setPy]=useState(4);const[A,setA]=useState(1.5);
  const[B,setB]=useState(5);const[pct,setPct]=useState(0.5);
  const Pn=Px*pct;
  const[step,setStep]=useState(0);const[fade,setFade]=useState(1);
  const[aPx,setAPx]=useState(Px);const[anim,setAnim]=useState(false);
  const rafRef=useRef(null);

  const Dnow=useMemo(()=>compute(M,Px,Py,Pn,A,B),[M,Px,Py,Pn,A,B]);
  const lastD=useRef(null);
  if(Dnow) lastD.current=Dnow;
  const D=Dnow||lastD.current;
  const invalid=!Dnow;
  const axes=useMemo(()=>D?calcAxes(D,A,B):{XM:6,YM:12},[D,A,B]);
  const{XM,YM}=axes;

  // 배경 IC들 (U1 주변 5~6개)
  const bgICs=useMemo(()=>{
    if(!D) return[];
    const step=(D.U3||D.U1)-D.U1;
    const levels=[-3,-2,-1,0,1,2].map(i=>D.U1+i*Math.max(Math.abs(step)*.8,.5));
    return levels.map(u=>({u,d:mkIC(u,A,B,XM,YM),main:(u===D.U1)}));
  },[D,A,B,XM,YM]);

  const p3=useMemo(()=>D&&D.U3?mkIC(D.U3,A,B,XM,YM):"",[D,A,B,XM,YM]);

  const toX=useCallback(x=>cvX(x,XM),[XM]);
  const toY=useCallback(y=>cvY(y,YM),[YM]);
  const xTk=useMemo(()=>getTicks(XM),[XM]);
  const yTk=useMemo(()=>getTicks(YM),[YM]);

  useEffect(()=>{if(!anim)setAPx(Pn);},[Pn,anim]);

  const goStep=useCallback((t)=>{
    if(rafRef.current)cancelAnimationFrame(rafRef.current);
    setStep(t);setFade(0);const dur=700;let t0=null;
    if(t===1){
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
  },[Px,Pn]);

  const doReset=useCallback(()=>{
    if(rafRef.current)cancelAnimationFrame(rafRef.current);
    setStep(0);setFade(1);setAPx(Pn);setAnim(false);
  },[Pn]);

  const sho=s=>step>=s,sF=s=>step>s?1:step===s?fade:0;
  const pCol=pct<1?T.green:pct>1?T.red:T.muted;
  const panel={background:T.surface,border:`1px solid ${T.border}`,borderRadius:8};

  const guides=D?[
    `소득확장경로(점선): 기펜재 균형점은 항상 이 선 위에 있고, 소득↑→x 감소(왼쪽 이동). ∂x/∂M=${D.dxdM.toFixed(3)} < 0. L자 IC의 꺾임이 대체효과=0의 이유.`,
    `BL₂ 회전 완료. ②를 눌러 기펜 역설을 확인하세요.`,
    `⚠️ 기펜 역설! 가격↓(${Px}→${Pn.toFixed(1)}) → x 수요↓ (${D.x1.toFixed(2)}→${D.x3.toFixed(2)}), PE=${D.PE.toFixed(3)}<0. 소득효과(IE=${D.IE.toFixed(3)})가 대체효과(SE=0)를 압도.`,
    `SE=0 (레온티에프 무대체): IC 꺾임에서 항상 소비. 가격변화의 전부가 소득효과. 수요곡선 미니차트를 확인하세요.`,
  ][step]:"";



  return(
  <div style={{background:T.bg,color:T.text,
    fontFamily:'"Apple SD Gothic Neo","Noto Sans KR",system-ui,sans-serif',minHeight:"100vh"}}>
      <style>{`
  @container (max-width:700px){
    .hs-main{grid-template-columns:1fr !important}
    .hs-cards,.hs-two{grid-template-columns:1fr !important}
  }
`}</style>
    <header style={{...panel,borderRadius:0,borderLeft:0,borderRight:0,borderTop:0,
      padding:"7px 12px",display:"flex",alignItems:"center",gap:10,flexWrap:"wrap"}}>
      <b style={{fontSize:"clamp(13px,1.5vw,18px)"}}>🎓 기펜재 시뮬레이터</b>
      <span style={{background:"rgba(248,113,113,0.1)",border:"1px solid rgba(248,113,113,0.3)",
        borderRadius:5,padding:"2px 9px",fontSize:13,color:T.red}}>
        U(x,y) = min&#123;y+B, A(x+y)&#125;
      </span>
      <span style={{marginLeft:"auto",background:"rgba(248,113,113,0.12)",
        border:"1px solid rgba(248,113,113,0.4)",borderRadius:6,
        padding:"3px 12px",fontSize:13,fontWeight:800,color:T.red}}>
        🔴 기펜재 — ∂x/∂Pₓ = {D.dxdPx.toFixed(3)} &gt; 0
      </span>
    </header>
    {invalid&&<div style={{background:"rgba(248,113,113,0.12)",border:"1px solid rgba(248,113,113,0.5)",color:T.red,padding:"8px 14px",fontSize:14,fontWeight:700}}>⚠️ 이 조합에서는 기펜재 균형이 없습니다. 직전 그래프를 보여 줍니다 — 슬라이더를 되돌려 주세요.</div>}

    <div style={{padding:"6px 8px",display:"flex",flexDirection:"column",gap:6}}>
    <div className="hs-main" style={{display:"grid",gridTemplateColumns:"1fr 305px",gap:6,alignItems:"start"}}>

      {/* 그래프 */}
      <div style={{...panel,overflow:"hidden"}}>
        <div style={{padding:"5px 10px",borderBottom:`1px solid ${T.border}`,
          display:"flex",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:4}}>
          <span style={{fontSize:13,color:T.muted}}>
            A={A.toFixed(1)} B={B.toFixed(0)} Pₓ={Px} Pᵧ={Py} M={M} | Pₓ'=<span style={{color:pCol,fontWeight:700}}>{Pn.toFixed(1)}</span>
          </span>
          <div style={{display:"flex",gap:7,fontSize:13}}>
            {[{c:T.blue,l:"IC₁(L자)",sh:true},{c:T.teal,l:"소득확장경로",sh:true,da:true},
              ...(sho(1)?[{c:T.green,l:"BL₂"}]:[]),
              ...(sho(2)?[{c:T.green,l:"IC₃(L자)"}]:[])
            ].filter(o=>o.sh).map((o,i)=>(
              <span key={i} style={{display:"flex",alignItems:"center",gap:3,color:T.faint}}>
                <span style={{display:"inline-block",width:13,height:0,
                  borderTop:`2px ${o.da?"dashed":"solid"} ${o.c}`}}/>
                {o.l}
              </span>))}
          </div>
        </div>

        <svg viewBox={`0 0 ${SW} ${SH}`} style={{width:"100%",height:"auto",display:"block"}}>
          <defs><clipPath id="gc3"><rect x={MG.left-1} y={MG.top-3} width={GW+2} height={GH+5}/></clipPath></defs>
          {xTk.map(v=><line key={v} x1={toX(v)} y1={MG.top} x2={toX(v)} y2={yAX} stroke={T.grid} strokeWidth="1"/>)}
          {yTk.map(v=><line key={v} x1={MG.left} y1={toY(v)} x2={MG.left+GW} y2={toY(v)} stroke={T.grid} strokeWidth="1"/>)}

          {/* 배경 IC들 */}
          <g clipPath="url(#gc3)">
            {bgICs.map(({u,d,main})=>
              main ? null :
              <path key={u} d={d} fill="none" stroke={T.blue} strokeWidth={1} opacity=".22"/>
            )}
            {/* IC₁ 강조 */}
            {bgICs.filter(o=>o.main).map(({u,d})=>
              <path key={u} d={d} fill="none" stroke={T.blue} strokeWidth="2.5" opacity=".85"/>
            )}
            {/* IC₃ */}
            {sho(2)&&<path d={p3} fill="none" stroke={T.green} strokeWidth="2.5" opacity={.85*sF(2)}/>}
          </g>

          {/* IC 라벨 */}
          {(()=>{
            const yk=D.U1-B, xk=D.U1/A-yk;
            return yk>0&&yk<YM&&xk>0?(
              <text x={toX(xk)+8} y={toY(yk)-6} fill={T.blue} fontSize="13" fontWeight="700">IC₁</text>
            ):null;
          })()}
          {sho(2)&&D.U3&&(()=>{
            const yk=D.U3-B, xk=D.U3/A-yk;
            return yk>0&&yk<YM&&xk>0?(
              <text x={toX(xk)+8} y={toY(yk)-6} fill={T.green} fontSize="13" fontWeight="700" opacity={sF(2)}>IC₃</text>
            ):null;
          })()}

          {/* 소득확장경로: kink locus y = epSlope·x + epIntercept */}
          <g clipPath="url(#gc3)">
            {(()=>{
              const m=D.epSlope, c=D.epIntercept;
              // x 범위 내에서 유효 선분 그리기 (x>0, y>0)
              const x0=0, y0=c; // x=0 일 때 y
              const xMax2=Math.min(XM, (YM-c)/m > 0 ? (YM-c)/m : XM);
              const xEnd=(-c/m>0&&-c/m<XM)?-c/m:XM; // y=0 이 되는 x
              const x1e=Math.min(xEnd,XM), y1e=m*x1e+c;
              if(y0>0&&y0<YM){
                return(<line x1={toX(x0)} y1={toY(Math.min(y0,YM))}
                  x2={toX(x1e)} y2={toY(Math.max(y1e,0))}
                  stroke={T.teal} strokeWidth="1.5" strokeDasharray="7,3" opacity=".55"/>);
              } return null;
            })()}
          </g>
          {(()=>{
            const c=D.epIntercept, m=D.epSlope;
            const xL=XM*.15, yL=m*xL+c;
            return yL>0&&yL<YM&&xL>0&&xL<XM?(
              <text x={toX(xL)+5} y={toY(yL)-5} fill={T.teal} fontSize="13" opacity=".7">
                소득확장경로
              </text>):null;
          })()}

          {/* 예산선 */}
          <g clipPath="url(#gc3)">
            {!sho(1)&&<BLine y0={D.BL2.y0} sl={D.BL2.sl} color={T.green} sw={1} da="4,5" op={.25} XM={XM} toX={toX} toY={toY}/>}
            <BLine y0={D.BL1.y0} sl={D.BL1.sl} color={T.blue} sw={1.8} op={.76} XM={XM} toX={toX} toY={toY}/>
            {sho(1)&&<BLine y0={M/Py} sl={(anim?aPx:Pn)/Py} color={T.green} sw={2.2} op={.9} XM={XM} toX={toX} toY={toY}/>}
          </g>

          {/* 수직 점선 */}
          {[{x:D.x1,sh:true},{x:D.x3,sh:sho(2)}].filter(o=>o.sh).map((o,i)=>(
            <line key={i} x1={toX(o.x)} y1={MG.top} x2={toX(o.x)} y2={yAX}
              stroke={T.faint} strokeWidth="1" strokeDasharray="3,3" opacity=".4"/>
          ))}

          {/* 균형점 */}
          <circle cx={toX(D.x1)} cy={toY(D.y1)} r="7" fill={T.blue} stroke={T.bg} strokeWidth="2"/>
          <text x={toX(D.x1)-14} y={toY(D.y1)-10} fill={T.blue} fontSize="14" fontWeight="800">E₁</text>
          {sho(2)&&<g opacity={sF(2)}>
            <circle cx={toX(D.x3)} cy={toY(D.y3)} r="7" fill={T.green} stroke={T.bg} strokeWidth="2"/>
            <text x={toX(D.x3)-16} y={toY(D.y3)+18} fill={T.green} fontSize="14" fontWeight="800">E₃</text>
            {/* 기펜 역설 강조 */}
            {D.PE<0&&<text x={(toX(D.x1)+toX(D.x3))/2} y={toY(Math.max(D.y1,D.y3))-30}
              fill={T.red} fontSize="13" fontWeight="800" textAnchor="middle" opacity={sF(2)}>
              ⚠️ 가격↓, 수요↓!
            </text>}
          </g>}

          {/* 가격↓→수요↓ 화살표 */}
          {sho(2)&&D.PE<0&&(()=>{
            const ay=yAX+58,op=sF(2);
            const x1p=toX(D.x1), x3p=toX(D.x3);
            return(<g opacity={op}>
              <line x1={x1p} y1={ay} x2={x3p+8} y2={ay} stroke={T.red} strokeWidth="2.5"/>
              <polygon points={`${x3p+8},${ay-4} ${x3p},${ay} ${x3p+8},${ay+4}`} fill={T.red}/>
              <text x={(x1p+x3p)/2} y={ay-6} fill={T.red} fontSize="13" textAnchor="middle" fontWeight="700">
                PE={D.PE.toFixed(2)}&lt;0
              </text>
            </g>);
          })()}

          {/* 축 */}
          <line x1={MG.left} y1={yAX} x2={MG.left+GW+12} y2={yAX} stroke={T.axis} strokeWidth="2"/>
          <line x1={MG.left} y1={MG.top-6} x2={MG.left} y2={yAX} stroke={T.axis} strokeWidth="2"/>
          <text x={MG.left+GW+15} y={yAX+5} fill={T.muted} fontSize="15" fontWeight="700">x</text>
          <text x={MG.left-12} y={MG.top-9} fill={T.muted} fontSize="15" fontWeight="700">y</text>
          <text x={MG.left-14} y={yAX+14} fill={T.muted} fontSize="13">O</text>
          {xTk.map(v=><g key={v}><line x1={toX(v)} y1={yAX-2} x2={toX(v)} y2={yAX+5} stroke={T.axis} strokeWidth="1.5"/>
            <text x={toX(v)} y={yAX+16} fill={T.muted} fontSize="13" textAnchor="middle">{v}</text></g>)}
          {yTk.map(v=><g key={v}><line x1={MG.left-4} y1={toY(v)} x2={MG.left+3} y2={toY(v)} stroke={T.axis} strokeWidth="1.5"/>
            <text x={MG.left-6} y={toY(v)+4} fill={T.muted} fontSize="13" textAnchor="end">{v}</text></g>)}
          {[{x:D.x1,l:"x₁",c:T.blue,dy:38},{x:D.x3,l:"x₃",c:T.green,sh:sho(2),dy:27,op:sF(2)}
          ].filter(o=>o.sh!==false).map((o,i)=>(
            <text key={i} x={toX(o.x)} y={yAX+o.dy} fill={o.c} fontSize="13"
              textAnchor="middle" fontWeight="700" opacity={o.op||1}>{o.l}</text>
          ))}
        </svg>
      </div>

      {/* 우측 패널 */}
      <div style={{display:"flex",flexDirection:"column",gap:6}}>
        <div style={{...panel,padding:"9px 11px"}}>
          <div style={{fontSize:13,color:T.red,fontWeight:800,marginBottom:7}}>📐 파라미터</div>
          <div style={{fontSize:13,color:T.faint,fontWeight:700,marginBottom:4,letterSpacing:".07em"}}>▸ 효용함수</div>
          <Sld lbl="A (필수 A > 1)" min={1.1} max={3} step={.1} val={A} set={v=>{doReset();setA(v);}} vc={T.red}/>
          <Sld lbl="B (기저소비)" min={1} max={12} step={1} val={B} set={v=>{doReset();setB(v);}} vc={T.orange}/>
          <div style={{background:"rgba(248,113,113,0.07)",border:"1px solid rgba(248,113,113,0.25)",
            borderRadius:5,padding:"5px 9px",marginBottom:8,fontSize:13}}>
            <span style={{color:T.muted}}>∂x/∂M = </span>
            <span style={{color:T.yellow,fontFamily:"monospace"}}>{D.dxdM.toFixed(3)}</span>
            <span style={{color:T.muted}}> (열등재) | ∂x/∂Pₓ = </span>
            <span style={{color:T.red,fontFamily:"monospace"}}>{D.dxdPx.toFixed(3)}</span>
            <span style={{color:T.muted}}> (기펜재)</span>
          </div>
          <div style={{fontSize:13,color:T.faint,fontWeight:700,marginBottom:4,letterSpacing:".07em"}}>▸ 소득·가격</div>
          <Sld lbl="소득 M" min={10} max={40} step={1} val={M} set={setM}/>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:7}}>
            <Sld lbl="Pₓ (초기)" min={1} max={8} step={.5} val={Px} set={v=>{setPx(v);setPct(.5);}} vc={T.blue}/>
            <Sld lbl="Pᵧ" min={1} max={8} step={.5} val={Py} set={setPy} vc={T.muted}/>
          </div>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",marginBottom:3,marginTop:3}}>
            <span style={{fontSize:13,color:T.muted}}>새 가격 Pₓ'</span>
            <span style={{fontSize:18,fontWeight:800,color:pCol,fontFamily:"monospace"}}>{Pn.toFixed(1)}
              <span style={{fontSize:13,color:T.faint,marginLeft:3}}>({(pct*100).toFixed(0)}%)</span></span>
          </div>
          <input type="range" min={.3} max={1.6} step={.05} value={pct}
            onChange={e=>setPct(parseFloat(e.target.value))}
            style={{width:"100%",accentColor:pCol,height:3,cursor:"pointer"}}/>
        </div>

        <div style={{...panel,padding:"9px 11px"}}>
          <div style={{fontSize:13,color:T.teal,fontWeight:800,marginBottom:6}}>🎬 단계별 분석</div>
          <div style={{display:"flex",flexDirection:"column",gap:4}}>
            <button onClick={doReset} style={{background:"#0d1821",border:`1px solid ${T.border}`,
              color:T.muted,borderRadius:5,padding:"5px 9px",fontSize:13,cursor:"pointer",textAlign:"left"}}>↺ 초기화</button>
            {[{s:1,ic:"①",t:"변화된 예산선 BL₂",c:T.green},
              {s:2,ic:"②",t:"새 균형 E₃ — 기펜 확인!",c:T.red},
              {s:3,ic:"③",t:"SE=0 분해",c:T.orange}].map(({s,ic,t,c})=>{
              const done=step>=s,ready=step===s-1,locked=step<s-1;
              return(<button key={s} onClick={()=>ready?goStep(s):done?setStep(s):null}
                disabled={locked} style={{background:done?`${c}18`:ready?"#0d1821":"#090e14",
                  border:`1px solid ${done?c:ready?T.border:T.faint}`,color:done?c:ready?T.text:T.faint,
                  borderRadius:5,padding:"7px 10px",textAlign:"left",fontSize:13,fontWeight:700,
                  cursor:locked?"not-allowed":"pointer",transition:"all .2s"}}>{ic} {t}</button>);
            })}
          </div>
        </div>
      </div>
    </div>

    {/* 분석 패널 */}
    <div className="hs-two" style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:6}}>
      {/* 효과 분해 */}
      <div style={{...panel,padding:"8px 12px"}}>
        <span style={{fontSize:13,color:T.orange,fontWeight:800}}>📊 효과 분해</span>
        {!sho(2)&&<span style={{fontSize:13,color:T.faint,marginLeft:8}}>② 이후 표시</span>}
        {sho(2)&&(
          <div style={{marginTop:7,opacity:sF(2)}}>
            {[{lbl:"대체효과 SE",val:0,c:T.muted,note:"항상 0 — L자 IC는 대체불가"},
              {lbl:"소득효과 IE",val:D.IE,c:T.red,note:`(${D.IE<0?"−":"+"}) 순수 소득효과`},
              {lbl:"가격효과 PE",val:D.PE,c:T.red,note:"SE+IE = IE (대체=0이므로)"}
            ].map(({lbl,val,c,note},i)=>(
              <div key={i} style={{display:"flex",justifyContent:"space-between",
                alignItems:"center",marginBottom:6}}>
                <div style={{fontSize:13,color:T.muted,width:100}}>{lbl}</div>
                <div style={{flex:1,height:11,background:"#0d1620",borderRadius:3,margin:"0 8px",
                  border:`1px solid ${T.border}`,position:"relative"}}>
                  <div style={{position:"absolute",left:val===0?"50%":(val<0?"auto":"50%"),
                    right:val===0?"50%":(val>0?"auto":"50%"),
                    width:`${Math.abs(val/Math.max(Math.abs(D.PE),.001))*50}%`,
                    top:1,bottom:1,borderRadius:2,background:c,opacity:.9}}/>
                  <div style={{position:"absolute",left:"50%",top:0,bottom:0,width:1,background:T.faint,opacity:.5}}/>
                </div>
                <span style={{fontSize:13,fontFamily:"monospace",color:c,fontWeight:800,width:65,textAlign:"right"}}>
                  {val===0?"0":val>=0?"+"+val.toFixed(3):val.toFixed(3)}</span>
              </div>
            ))}
            <div style={{background:"rgba(248,113,113,0.1)",border:"1px solid rgba(248,113,113,0.3)",
              borderRadius:5,padding:"6px 10px",fontSize:13,color:T.red,marginTop:4}}>
              <b>기펜 메커니즘:</b> 대체효과 SE=0 (L자 IC) → 소득효과만 작용 → IE&lt;0 → PE&lt;0
            </div>
          </div>
        )}
      </div>

      {/* 수요곡선 */}
      <div style={{...panel,padding:"8px 12px"}}>
        <span style={{fontSize:13,color:T.red,fontWeight:800}}>📈 수요곡선 (우상향)</span>
        {!sho(3)&&<span style={{fontSize:13,color:T.faint,marginLeft:8}}>③ 이후 표시</span>}
        {sho(3)&&(
          <div style={{marginTop:7,opacity:sF(3)}}>
            <svg viewBox="0 0 280 160" style={{width:"100%",height:"auto",maxHeight:300,display:"block",margin:"0 auto"}}>
              <DemandCurve M={M} Py={Py} A={A} B={B} Px={Px} Pn={Pn}
                W={260} H={140}/>
            </svg>
            <div style={{fontSize:13,color:T.muted,marginTop:3,textAlign:"center"}}>
              <span style={{color:T.blue}}>●</span> 현재(Pₓ={Px})&nbsp;&nbsp;
              <span style={{color:T.green}}>●</span> 변화 후(Pₓ'={Pn.toFixed(1)})&nbsp;&nbsp;
              <span style={{color:T.red}}>—</span> 수요곡선 (우상향 = 기펜재!)
            </div>
          </div>
        )}
      </div>
    </div>

    {/* 진행안내 */}
    <div style={{...panel,padding:"6px 11px",display:"flex",alignItems:"center",gap:9}}>
      <span style={{flexShrink:0,fontSize:13,fontWeight:700,color:T.red,
        background:"rgba(248,113,113,0.12)",border:"1px solid rgba(248,113,113,0.3)",
        borderRadius:4,padding:"2px 7px"}}>Step {step}/3</span>
      <span style={{fontSize:13,color:"#fde68a",lineHeight:1.45}}>{guides}</span>
    </div>

    {/* 정보카드 */}
    <div className="hs-cards" style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:6}}>
      {[{ic:"🔲",c:T.blue,t:"L자형 IC의 의미",b:"min{y+B, A(x+y)}: 두 요소 중 작은 것이 효용을 결정. 항상 kink에서 소비 → 대체효과=0."},
        {ic:"📉",c:T.yellow,t:"열등재+기펜재",b:"A>1이면 소득↑→x↓ (열등재). 대체효과=0이므로 소득효과=가격효과 → 기펜 역설."},
        {ic:"⚠️",c:T.red,t:"수요곡선 우상향",b:"가격↑→수요↑ (수요법칙 위반!). 현실 예: 19세기 아일랜드 감자, 중국 쌀 시장."}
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
