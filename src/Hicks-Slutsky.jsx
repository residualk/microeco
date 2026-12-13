import { useState, useMemo, useEffect, useRef, useCallback } from "react";

const T={
  bg:"#0a0f14",surface:"#111820",surfHi:"#16212e",
  border:"#1e2d3d",text:"#e8eef4",muted:"#6a8299",faint:"#3a5068",
  green:"#34d399",blue:"#60a5fa",purple:"#a78bfa",
  orange:"#fb923c",yellow:"#fbbf24",teal:"#2dd4bf",red:"#f87171",
  axis:"#2a3f52",grid:"rgba(42,63,82,0.4)",
};

const GW=580,GH=510;
const MG={top:24,right:22,bottom:52,left:52};
const SW=GW+MG.left+MG.right;
const SH=GH+MG.top+MG.bottom;
const yAX=MG.top+GH;
const cvX=(x,XM)=>MG.left+(x/XM)*GW;
const cvY=(y,YM)=>MG.top+GH-(y/YM)*GH;

function getTicks(v){
  if(!v||v<=0||!isFinite(v))return[];
  const raw=v/6,mag=Math.pow(10,Math.floor(Math.log10(raw)));
  const s=Math.ceil(raw/mag)*mag;const a=[];
  for(let t=s;t<=v*.97;t+=s)a.push(+(t.toFixed(6)));
  return a;
}

function mkIC(A,icb,XM,YM){
  let d="",on=false;
  for(let x=.15;x<=XM*.995;x+=.05){
    const y=A*Math.pow(x,-icb);
    if(!isFinite(y)||y<0||y>YM*1.03){on=false;continue;}
    const s=`${cvX(x,XM).toFixed(1)},${cvY(y,YM).toFixed(1)}`;
    d+=on?`L${s}`:`M${s}`;on=true;
  }
  return d;
}

function compute(M,Px,Py,Pn,al,be){
  const s=al+be;
  const x1=al*M/(s*Px),y1=be*M/(s*Py);
  const U1=Math.pow(Math.max(x1,1e-9),al)*Math.pow(Math.max(y1,1e-9),be);
  const x3=al*M/(s*Pn),y3=be*M/(s*Py);
  const U3=Math.pow(Math.max(x3,1e-9),al)*Math.pow(Math.max(y3,1e-9),be);
  const icb=al/be,A1=Math.pow(U1,1/be),A3=Math.pow(U3,1/be);
  // 극단값 보호
  const safeA=(v)=>isFinite(v)&&v>0?v:1e6;
  const rh=A1*al*Py/(be*Pn);
  const x2=Math.pow(Math.max(rh,1e-9),be/s),y2=be*Pn*x2/(al*Py);
  const Mc_H=Pn*x2+Py*y2;
  const M_S=Pn*x1+Py*y1;
  const x4=al*M_S/(s*Pn),y4=be*M_S/(s*Py);
  const U_S=Math.pow(Math.max(x4,1e-9),al)*Math.pow(Math.max(y4,1e-9),be);
  const A_S=safeA(Math.pow(U_S,1/be));
  return{
    x1,y1,x2,y2,x3,y3,x4,y4,A1:safeA(A1),A3:safeA(A3),A_S,icb,
    SE_H:x2-x1,IE_H:x3-x2,SE_S:x4-x1,IE_S:x3-x4,PE:x3-x1,M_S,
    BL1:{y0:M/Py,xi:M/Px,sl:Px/Py},BL2:{y0:M/Py,xi:M/Pn,sl:Pn/Py},
    BLC_H:{y0:Mc_H/Py,xi:Mc_H/Pn,sl:Pn/Py},
    BLC_S:{y0:M_S/Py,xi:M_S/Pn,sl:Pn/Py},
  };
}

function calcAxes(D){
  // 안전 처리: NaN·Infinity 방지
  const safe=(v,fb)=>isFinite(v)&&v>0?v:fb;
  const xN=safe(Math.max(D.BL1.xi,D.BL2.xi,Math.max(D.x3,D.x4)*1.1)*1.18, 20);
  const yN=safe(Math.max(D.BL1.y0,D.BLC_H.y0,D.BLC_S.y0,D.y1)*1.35, 15);
  const XMraw=Math.ceil(Math.max(xN, yN*GW/GH));
  const YMraw=Math.ceil(yN);
  // 너무 극단적인 범위 방지 (축 비율이 5배 이상 벌어지지 않도록)
  const ratio=XMraw/YMraw;
  const XM=ratio>5?Math.ceil(YMraw*5):XMraw;
  const YM=ratio<0.2?Math.ceil(XMraw*5):YMraw;
  return{XM,YM};
}

function Sld({lbl,min,max,step,val,set,vc=T.text}){
  return(
    <div style={{marginBottom:5}}>
      <div style={{display:"flex",justifyContent:"space-between",marginBottom:2,fontSize:13}}>
        <span style={{color:T.muted}}>{lbl}</span>
        <span style={{color:vc,fontWeight:800,fontFamily:"monospace"}}>{val.toFixed(step<.1?2:1)}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={val}
        onChange={e=>set(parseFloat(e.target.value))}
        style={{width:"100%",accentColor:vc,height:3,cursor:"pointer"}}/>
    </div>
  );
}

function BLine({y0,sl,color,sw,da,op,XM,toX,toY}){
  const xi=y0/sl,ex=Math.min(xi,XM),ey=ex<xi?Math.max(0,y0-sl*XM):0;
  return (
    <line x1={toX(0)} y1={toY(y0)} x2={toX(ex)} y2={toY(ey)}
      stroke={color} strokeWidth={sw} opacity={op||1}
      strokeDasharray={da||undefined}/>
  );
}

export default function App(){
  const[M,setM]=useState(40);const[Px,setPx]=useState(4);
  const[Py,setPy]=useState(4);const[al,setAl]=useState(0.4);
  const[be,setBe]=useState(0.6);const[pct,setPct]=useState(0.5);
  const Pn=Px*pct;

  const[step,setStep]=useState(0);
  const[method,setMethod]=useState('hicks'); // 'hicks' | 'slutsky' (step3 토글)
  const[fade,setFade]=useState(1);
  const[aPx,setAPx]=useState(Px);const[anim,setAnim]=useState(false);
  const rafRef=useRef(null);

  const D=useMemo(()=>compute(M,Px,Py,Pn,al,be),[M,Px,Py,Pn,al,be]);
  const{XM,YM}=useMemo(()=>calcAxes(D),[D]);
  const p1=useMemo(()=>mkIC(D.A1,D.icb,XM,YM),[D.A1,D.icb,XM,YM]);
  const p3=useMemo(()=>mkIC(D.A3,D.icb,XM,YM),[D.A3,D.icb,XM,YM]);
  const pS=useMemo(()=>mkIC(D.A_S,D.icb,XM,YM),[D.A_S,D.icb,XM,YM]);
  const toX=useCallback(x=>cvX(x,XM),[XM]);
  const toY=useCallback(y=>cvY(y,YM),[YM]);
  const xTk=useMemo(()=>getTicks(XM),[XM]);
  const yTk=useMemo(()=>getTicks(YM),[YM]);

  useEffect(()=>{if(!anim)setAPx(Pn);},[Pn,anim]);

  const goStep=useCallback((target)=>{
    if(rafRef.current)cancelAnimationFrame(rafRef.current);
    setStep(target);setFade(0);
    const dur=700;let t0=null;
    if(target===1){
      setAPx(Px);setAnim(true);
      const from=Px,to=Pn;
      const loop=t=>{
        if(!t0)t0=t;
        const p=Math.min((t-t0)/dur,1),e=1-Math.pow(1-p,3);
        setAPx(from+(to-from)*e);setFade(e);
        if(p<1)rafRef.current=requestAnimationFrame(loop);
        else{setAPx(to);setFade(1);setAnim(false);}
      };
      rafRef.current=requestAnimationFrame(loop);
    }else{
      const loop=t=>{
        if(!t0)t0=t;
        const p=Math.min((t-t0)/dur,1);
        setFade(p);if(p<1)rafRef.current=requestAnimationFrame(loop);
        else setFade(1);
      };
      rafRef.current=requestAnimationFrame(loop);
    }
  },[Px,Pn]);

  const doReset=useCallback(()=>{
    if(rafRef.current)cancelAnimationFrame(rafRef.current);
    setStep(0);setFade(1);setAPx(Pn);setAnim(false);setMethod('hicks');
  },[Pn]);

  const sho=s=>step>=s;
  const sF=s=>step>s?1:step===s?fade:0;
  const livePn=anim?aPx:Pn;
  const pCol=pct<1?T.green:pct>1?T.red:T.muted;

  // 그래프에서 힉스 요소 표시 조건
  const showH=sho(3)&&(method==='hicks'||step>=4);
  // 그래프에서 슬러츠키 요소 표시 조건
  const showS=sho(3)&&(method==='slutsky'||step>=4);
  const hOp=(method==='hicks'||step>=4)?sF(3):0;
  const sOp=(method==='slutsky'||step>=4)?sF(3):0;

  const lblY=YM*.52;
  const ic1Lx=D.icb>0?Math.min(XM*.88,Math.pow(Math.max(D.A1/lblY,1e-9),1/D.icb)):1;
  const ic3Lx=D.icb>0?Math.min(XM*.88,Math.pow(Math.max(D.A3/lblY,1e-9),1/D.icb)):1;
  const icSLx=D.icb>0?Math.min(XM*.88,Math.pow(Math.max(D.A_S/lblY,1e-9),1/D.icb)):1;

  const absPE=Math.max(Math.abs(D.PE),0.001);

  // 진행안내
  const g3H=`힉스 보상예산선(BLC_H, 주황): U₁을 유지하는 최소지출 접점 E₂(${D.x2.toFixed(2)},${D.y2.toFixed(2)}). '슬러츠키' 버튼으로 전환하세요.`;
  const g3S=`슬러츠키 보상예산선(BLC_S, 보라): E₁을 살 수 있는 소득으로 보상. 새 균형 E₄(${D.x4.toFixed(2)},${D.y4.toFixed(2)}). '힉스'로 전환 가능.`;
  const guides=[
    "초기 조건(M·Pₓ·Pᵧ·α·β) 변경 시 BL₁·IC₁·E₁ 즉시 반영. Pₓ'를 설정하고 ① 버튼으로 시작하세요.",
    `BL₂가 y절편(${(M/Py).toFixed(1)})을 축으로 ${pct<1?"바깥":"안쪽"}으로 회전. ② 버튼으로 새 균형점 E₃를 확인하세요.`,
    `새 예산선에서 E₃(${D.x3.toFixed(2)},${D.y3.toFixed(2)}) 확인. ③ 버튼으로 보상예산선을 표시하세요.`,
    method==='hicks'?g3H:g3S,
    `비교 분석: SE_S(${D.SE_S>=0?"+":""}${D.SE_S.toFixed(2)}) ≥ SE_H(${D.SE_H>=0?"+":""}${D.SE_H.toFixed(2)}) — ${D.PE>=0?"가격 하락: 슬러츠키 SE가":"가격 상승: SE의 크기는 힉스가"} ${Math.abs(D.SE_S-D.SE_H).toFixed(3)} 더 큼 (x₄≥x₂) | PE = ${D.PE>=0?"+":""}${D.PE.toFixed(2)} 동일`,
  ][step]||"";

  const panel={background:T.surface,border:`1px solid ${T.border}`,borderRadius:8};

  return(
    <div style={{background:T.bg,color:T.text,
      fontFamily:'"Apple SD Gothic Neo","Noto Sans KR",system-ui,sans-serif',minHeight:"100vh"}}>
      <style>{`
  @container (max-width:700px){
    .hs-main{grid-template-columns:1fr !important}
    .hs-cards,.hs-two{grid-template-columns:1fr !important}
  }
`}</style>

      {/* 헤더 */}
      <header style={{...panel,borderRadius:0,borderLeft:0,borderRight:0,borderTop:0,
        padding:"7px 12px",display:"flex",alignItems:"center",gap:10,flexWrap:"wrap"}}>
        <b style={{fontSize:"clamp(13px,1.5vw,18px)",letterSpacing:"-0.02em"}}>
          🎓 힉스·슬러츠키 분해 비교 시뮬레이터
        </b>
        <span style={{background:"rgba(52,211,153,0.08)",border:"1px solid rgba(52,211,153,0.3)",
          borderRadius:5,padding:"2px 9px",fontSize:13,color:T.green}}>
          U(x,y)=x^α·y^β
        </span>
      </header>

      <div style={{padding:"6px 8px",display:"flex",flexDirection:"column",gap:6}}>

        {/* Row1: 그래프 + 우측 */}
        <div className="hs-main" style={{display:"grid",gridTemplateColumns:"1fr 305px",gap:6,alignItems:"start"}}>

          {/* 그래프 */}
          <div style={{...panel,overflow:"hidden"}}>
            <div style={{padding:"5px 10px",borderBottom:`1px solid ${T.border}`,
              display:"flex",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:4}}>
              <span style={{fontSize:13,color:T.muted}}>
                U=x^{al.toFixed(1)}·y^{be.toFixed(1)} | M={M} Pₓ={Px} Pᵧ={Py} | Pₓ'=<span style={{color:pCol,fontWeight:700}}>{Pn.toFixed(1)}</span>
              </span>
              <div style={{display:"flex",gap:7,fontSize:13,flexWrap:"wrap"}}>
                {[
                  {c:T.blue,l:"BL₁/IC₁",sh:true,da:false},
                  {c:T.green,l:"BL₂/IC₃",sh:sho(1),da:false},
                  {c:T.orange,l:"BLC_H/E₂",sh:showH,da:true},
                  {c:T.purple,l:"BLC_S/IC_S/E₄",sh:showS,da:true},
                ].filter(o=>o.sh).map((o,i)=>(
                  <span key={i} style={{display:"flex",alignItems:"center",gap:3,color:T.faint}}>
                    <span style={{display:"inline-block",width:13,height:0,borderTop:`2px ${o.da?"dashed":"solid"} ${o.c}`}}/>
                    {o.l}
                  </span>
                ))}
              </div>
            </div>

            <svg viewBox={`0 0 ${SW} ${SH}`} style={{width:"100%",height:"auto",display:"block"}}>
              <defs>
                <clipPath id="gc"><rect x={MG.left-1} y={MG.top-3} width={GW+2} height={GH+5}/></clipPath>
              </defs>

              {xTk.map(v=><line key={v} x1={toX(v)} y1={MG.top} x2={toX(v)} y2={yAX} stroke={T.grid} strokeWidth="1"/>)}
              {yTk.map(v=><line key={v} x1={MG.left} y1={toY(v)} x2={MG.left+GW} y2={toY(v)} stroke={T.grid} strokeWidth="1"/>)}

              {/* IC 곡선 */}
              <g clipPath="url(#gc)">
                <path d={p1} fill="none" stroke={T.blue} strokeWidth="2.2" opacity=".82"/>
                {sho(2)&&<path d={p3} fill="none" stroke={T.green} strokeWidth="2.2" opacity={.82*sF(2)}/>}
                {showS&&<path d={pS} fill="none" stroke={T.purple} strokeWidth="1.5" strokeDasharray="5,3" opacity={.75*sOp}/>}
              </g>
              {ic1Lx>0.2&&ic1Lx<XM&&<text x={toX(ic1Lx)+4} y={toY(lblY)-4} fill={T.blue} fontSize="13" fontWeight="700">IC₁</text>}
              {sho(2)&&ic3Lx>0.2&&ic3Lx<XM&&<text x={toX(ic3Lx)+4} y={toY(lblY)-4} fill={T.green} fontSize="13" fontWeight="700" opacity={sF(2)}>IC₃</text>}
              {showS&&icSLx>0.2&&icSLx<XM&&<text x={toX(icSLx)+4} y={toY(lblY)+14} fill={T.purple} fontSize="13" fontWeight="700" opacity={sOp}>IC_S</text>}

              {/* 예산선 */}
              <g clipPath="url(#gc)">
                {!sho(1)&&<BLine y0={D.BL2.y0} sl={D.BL2.sl} color={T.green} sw={1} da="4,5" op={.28} XM={XM} toX={toX} toY={toY}/>}
                <BLine y0={D.BL1.y0} sl={D.BL1.sl} color={T.blue} sw={1.8} op={.76} XM={XM} toX={toX} toY={toY}/>
                {sho(1)&&<BLine y0={M/Py} sl={livePn/Py} color={T.green} sw={2.2} op={.9} XM={XM} toX={toX} toY={toY}/>}
                {showH&&<BLine y0={D.BLC_H.y0} sl={D.BLC_H.sl} color={T.orange} sw={1.7} da="8,3" op={.9*hOp} XM={XM} toX={toX} toY={toY}/>}
                {showS&&<BLine y0={D.BLC_S.y0} sl={D.BLC_S.sl} color={T.purple} sw={1.7} da="8,3" op={.9*sOp} XM={XM} toX={toX} toY={toY}/>}
              </g>

              {/* 라벨 */}
              {D.BL1.xi<=XM&&<text x={toX(D.BL1.xi)} y={yAX+24} fill={T.blue} fontSize="13" textAnchor="middle" opacity=".5">M/Pₓ</text>}
              {sho(1)&&D.BL2.xi<=XM&&<text x={toX(D.BL2.xi)} y={yAX+35} fill={T.green} fontSize="13" textAnchor="middle" opacity={.5*sF(1)}>M/Pₓ'</text>}
              <text x={MG.left-4} y={toY(D.BL1.y0)-4} fill={T.muted} fontSize="13" textAnchor="end" opacity=".4">M/Pᵧ</text>

              {/* 수직 점선 */}
              {[
                {x:D.x1,sh:true,op:1},
                {x:D.x3,sh:sho(2),op:sF(2)},
                {x:D.x2,sh:showH,op:hOp},
                {x:D.x4,sh:showS,op:sOp},
              ].filter(o=>o.sh).map((o,i)=>(
                <line key={i} x1={toX(o.x)} y1={MG.top} x2={toX(o.x)} y2={yAX}
                  stroke={T.faint} strokeWidth="1" strokeDasharray="3,3" opacity={o.op*.6}/>
              ))}

              {/* 균형점 */}
              <circle cx={toX(D.x1)} cy={toY(D.y1)} r="7" fill={T.blue} stroke={T.bg} strokeWidth="2"/>
              <text x={toX(D.x1)-16} y={toY(D.y1)-10} fill={T.blue} fontSize="14" fontWeight="800">E₁</text>

              {sho(2)&&<g opacity={sF(2)}>
                <circle cx={toX(D.x3)} cy={toY(D.y3)} r="7" fill={T.green} stroke={T.bg} strokeWidth="2"/>
                <text x={toX(D.x3)+9} y={toY(D.y3)-9} fill={T.green} fontSize="14" fontWeight="800">E₃</text>
              </g>}

              {showH&&<g opacity={hOp}>
                <circle cx={toX(D.x2)} cy={toY(D.y2)} r="7" fill={T.orange} stroke={T.bg} strokeWidth="2"/>
                <text x={toX(D.x2)+9} y={toY(D.y2)-10} fill={T.orange} fontSize="13" fontWeight="800">E₂</text>
              </g>}

              {showS&&<g opacity={sOp}>
                <circle cx={toX(D.x4)} cy={toY(D.y4)} r="7" fill={T.purple} stroke={T.bg} strokeWidth="2"/>
                <text x={toX(D.x4)+9} y={toY(D.y4)+16} fill={T.purple} fontSize="13" fontWeight="800">E₄</text>
              </g>}

              {/* 축 */}
              <line x1={MG.left} y1={yAX} x2={MG.left+GW+12} y2={yAX} stroke={T.axis} strokeWidth="2"/>
              <line x1={MG.left} y1={MG.top-6} x2={MG.left} y2={yAX} stroke={T.axis} strokeWidth="2"/>
              <text x={MG.left+GW+15} y={yAX+5} fill={T.muted} fontSize="15" fontWeight="700">x</text>
              <text x={MG.left-12} y={MG.top-9} fill={T.muted} fontSize="15" fontWeight="700">y</text>
              <text x={MG.left-14} y={yAX+14} fill={T.muted} fontSize="13">O</text>

              {xTk.map(v=><g key={v}>
                <line x1={toX(v)} y1={yAX-2} x2={toX(v)} y2={yAX+5} stroke={T.axis} strokeWidth="1.5"/>
                <text x={toX(v)} y={yAX+16} fill={T.muted} fontSize="13" textAnchor="middle">{v}</text>
              </g>)}
              {yTk.map(v=><g key={v}>
                <line x1={MG.left-4} y1={toY(v)} x2={MG.left+3} y2={toY(v)} stroke={T.axis} strokeWidth="1.5"/>
                <text x={MG.left-6} y={toY(v)+4} fill={T.muted} fontSize="13" textAnchor="end">{v}</text>
              </g>)}

              {/* x축 균형 위치 (힉스 위 / 슬러츠키 아래 엇갈림) */}
              {[
                {x:D.x1,l:"x₁",c:T.blue,sh:true,dy:38},
                {x:D.x3,l:"x₃",c:T.green,sh:sho(2),dy:38,op:sF(2)},
                {x:D.x2,l:"x₂",c:T.orange,sh:showH,dy:26,op:hOp},
                {x:D.x4,l:"x₄",c:T.purple,sh:showS,dy:50,op:sOp},
              ].filter(o=>o.sh).map((o,i)=>(
                <text key={i} x={toX(o.x)} y={yAX+o.dy} fill={o.c} fontSize="13"
                  textAnchor="middle" fontWeight="700" opacity={o.op||1}>{o.l}</text>
              ))}
            </svg>
          </div>

          {/* 우측 패널 */}
          <div style={{display:"flex",flexDirection:"column",gap:6}}>

            {/* 초기조건 + 가격 */}
            <div style={{...panel,padding:"9px 11px"}}>
              <div style={{fontSize:13,color:T.blue,fontWeight:800,marginBottom:7}}>📐 x재 가격 조정</div>
              <div style={{fontSize:13,color:T.faint,fontWeight:700,marginBottom:4,letterSpacing:".07em"}}>▸ 초기 조건</div>
              <Sld lbl="소득 M" min={10} max={80} step={2} val={M} set={setM} vc={T.text}/>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:7}}>
                <Sld lbl="Pₓ (초기)" min={1} max={10} step={.5} val={Px} set={v=>{setPx(v);setPct(.5);}} vc={T.blue}/>
                <Sld lbl="Pᵧ" min={1} max={10} step={.5} val={Py} set={setPy} vc={T.muted}/>
              </div>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:7}}>
                <Sld lbl="α" min={.1} max={5} step={.1} val={al} set={setAl} vc={T.teal}/>
                <Sld lbl="β" min={.1} max={5} step={.1} val={be} set={setBe} vc={T.purple}/>
              </div>
              <div style={{borderTop:`1px solid ${T.border}`,margin:"6px 0 5px"}}/>
              <div style={{fontSize:13,color:T.faint,fontWeight:700,marginBottom:4,letterSpacing:".07em"}}>▸ 가격 변화</div>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",marginBottom:3}}>
                <span style={{fontSize:13,color:T.muted}}>새 가격 Pₓ'</span>
                <span style={{fontSize:19,fontWeight:800,color:pCol,fontFamily:"monospace"}}>{Pn.toFixed(1)}<span style={{fontSize:13,color:T.faint,marginLeft:3}}>({(pct*100).toFixed(0)}%)</span></span>
              </div>
              <input type="range" min={.25} max={2} step={.05} value={pct}
                onChange={e=>setPct(parseFloat(e.target.value))}
                style={{width:"100%",accentColor:pCol,height:3,cursor:"pointer"}}/>
              <div style={{display:"flex",justifyContent:"space-between",fontSize:13,color:T.faint,marginTop:2}}>
                <span>{(Px*.25).toFixed(1)}(25%)</span>
                <span>Pₓ={Px}</span>
                <span>{(Px*2).toFixed(1)}(200%)</span>
              </div>
              <div style={{background:`${pCol}11`,border:`1px solid ${pCol}33`,borderRadius:5,
                padding:"4px 8px",marginTop:5,fontSize:13,display:"flex",alignItems:"center",gap:6}}>
                <span style={{color:T.blue,fontFamily:"monospace",fontWeight:700}}>{Px}</span>
                <span style={{color:T.faint}}>→</span>
                <span style={{color:pCol,fontFamily:"monospace",fontWeight:700}}>{Pn.toFixed(1)}</span>
                <span style={{color:T.faint,fontSize:13}}>({pct<1?"↓ 하락":pct>1?"↑ 상승":"= 불변"})</span>
              </div>
            </div>

            {/* 단계별 분석 */}
            <div style={{...panel,padding:"9px 11px"}}>
              <div style={{fontSize:13,color:T.teal,fontWeight:800,marginBottom:6}}>🎬 단계별 분석</div>
              <div style={{display:"flex",flexDirection:"column",gap:4}}>
                <button onClick={doReset} style={{background:"#0d1821",border:`1px solid ${T.border}`,
                  color:T.muted,borderRadius:5,padding:"5px 9px",fontSize:13,fontWeight:600,cursor:"pointer",textAlign:"left"}}>
                  ↺ 초기화
                </button>

                {/* ① ② */}
                {[
                  {s:1,ic:"①",t:"변화된 예산선 BL₂",c:T.green},
                  {s:2,ic:"②",t:"새 무차별곡선·선택점",c:T.teal},
                ].map(({s,ic,t,c})=>{
                  const done=step>=s,ready=step===s-1,locked=step<s-1;
                  return(
                    <button key={s} onClick={()=>ready?goStep(s):done?setStep(s):null}
                      disabled={locked} style={{
                        background:done?`${c}18`:ready?"#0d1821":"#090e14",
                        border:`1px solid ${done?c:ready?T.border:T.faint}`,
                        color:done?c:ready?T.text:T.faint,
                        borderRadius:5,padding:"7px 10px",textAlign:"left",
                        fontSize:13,fontWeight:700,cursor:locked?"not-allowed":"pointer",transition:"all .2s",
                      }}>{ic} {t}</button>
                  );
                })}

                {/* ③ 보상예산선 + 힉스/슬러츠키 토글 */}
                <div>
                  <button onClick={()=>step===2?goStep(3):null}
                    disabled={step<2} style={{
                      width:"100%",
                      background:step>=3?`${T.orange}18`:step===2?"#0d1821":"#090e14",
                      border:`1px solid ${step>=3?T.orange:step===2?T.border:T.faint}`,
                      color:step>=3?T.orange:step===2?T.text:T.faint,
                      borderRadius:5,padding:"7px 10px",textAlign:"left",
                      fontSize:13,fontWeight:700,cursor:step<2?"not-allowed":"pointer",transition:"all .2s",
                    }}>③ 보상예산선</button>

                  {/* 힉스 / 슬러츠키 토글 (step >= 3) */}
                  {sho(3)&&(
                    <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:4,marginTop:4}}>
                      {[
                        {key:'hicks',lbl:'힉스',c:T.orange,
                         sub:`E₂(${D.x2.toFixed(2)},${D.y2.toFixed(2)})`},
                        {key:'slutsky',lbl:'슬러츠키',c:T.purple,
                         sub:`E₄(${D.x4.toFixed(2)},${D.y4.toFixed(2)})`},
                      ].map(({key,lbl,c,sub})=>{
                        const active=method===key&&step<4;
                        return(
                          <button key={key}
                            onClick={()=>step<4?setMethod(key):null}
                            style={{
                              background:active?`${c}22`:"#0d1821",
                              border:`1px solid ${active?c:step>=4?`${c}55`:T.border}`,
                              color:active?c:step>=4?`${c}99`:T.muted,
                              borderRadius:5,padding:"6px 5px",fontSize:13,fontWeight:700,
                              cursor:step>=4?"default":"pointer",textAlign:"center",
                              opacity:step>=4?0.6:1,
                            }}>
                            <div>{lbl}</div>
                            <div style={{fontSize:13,fontWeight:400,opacity:.7,marginTop:1}}>{sub}</div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* ④ 비교 분석 */}
                {(()=>{
                  const s=4,done=step>=4,ready=step===3,locked=step<3;
                  return(
                    <button onClick={()=>ready?goStep(4):done?setStep(4):null}
                      disabled={locked} style={{
                        background:done?`${T.purple}18`:ready?"#0d1821":"#090e14",
                        border:`1px solid ${done?T.purple:ready?T.border:T.faint}`,
                        color:done?T.purple:ready?T.text:T.faint,
                        borderRadius:5,padding:"7px 10px",textAlign:"left",
                        fontSize:13,fontWeight:700,cursor:locked?"not-allowed":"pointer",transition:"all .2s",
                      }}>④ 비교 분석</button>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>

        {/* 효과크기 패널 */}
        <div style={{...panel,padding:"8px 12px"}}>
          <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:sho(3)?7:0}}>
            <span style={{fontSize:13,color:T.purple,fontWeight:800}}>
              📊 {step>=4?"효과크기 비교 (힉스 vs 슬러츠키)":step>=3?`효과크기 — ${method==='hicks'?"힉스":"슬러츠키"} 분해`:"효과크기"}
            </span>
            {!sho(3)&&<span style={{fontSize:13,color:T.faint}}>③ 보상예산선 표시 후 나타납니다</span>}
          </div>

          {/* step3: 단독 분해 표시 */}
          {sho(3)&&step<4&&(()=>{
            const iH=method==='hicks';
            const SE=iH?D.SE_H:D.SE_S, IE=iH?D.IE_H:D.IE_S;
            const seC=iH?T.orange:T.purple, ieC=iH?T.red:"#d47";
            const seLbl=`SE${iH?"_H":"_S"}`, ieLbl=`IE${iH?"_H":"_S"}`;
            return(
              <div>
                <div style={{display:"flex",justifyContent:"space-between",fontSize:13,marginBottom:3}}>
                  <span style={{color:seC,fontFamily:"monospace",fontWeight:700}}>{seLbl}: {SE>=0?"+":""}{SE.toFixed(3)}</span>
                  <span style={{color:ieC,fontFamily:"monospace",fontWeight:700}}>{ieLbl}: {IE>=0?"+":""}{IE.toFixed(3)}</span>
                </div>
                <div style={{display:"flex",height:20,borderRadius:4,overflow:"hidden",gap:1,marginBottom:5}}>
                  <div style={{flex:Math.max(Math.abs(SE),.001),background:seC,opacity:.9,
                    display:"flex",alignItems:"center",justifyContent:"center"}}>
                    <span style={{fontSize:13,color:iH?"#000":"#fff",fontWeight:700,opacity:.7}}>
                      {((Math.abs(SE)/absPE)*100).toFixed(0)}%
                    </span>
                  </div>
                  <div style={{flex:Math.max(Math.abs(IE),.001),background:ieC,opacity:.9,
                    display:"flex",alignItems:"center",justifyContent:"center"}}>
                    <span style={{fontSize:13,color:"#fff",fontWeight:700,opacity:.8}}>
                      {((Math.abs(IE)/absPE)*100).toFixed(0)}%
                    </span>
                  </div>
                </div>
                <div style={{display:"flex",justifyContent:"space-between",fontSize:13,marginBottom:2}}>
                  <span style={{color:T.muted}}>가격효과 PE = {seLbl} + {ieLbl}</span>
                  <span style={{color:D.PE>=0?T.green:T.red,fontWeight:800,fontFamily:"monospace"}}>{D.PE>=0?"+":""}{D.PE.toFixed(3)}</span>
                </div>
                <div style={{height:20,background:D.PE>=0?T.green:T.red,borderRadius:4,opacity:.9,
                  display:"flex",alignItems:"center",paddingLeft:8}}>
                  <span style={{fontSize:13,color:"#000",fontWeight:700,opacity:.7}}>
                    {SE>=0?"+":""}{SE.toFixed(2)} + {IE>=0?"+":""}{IE.toFixed(2)} = {D.PE>=0?"+":""}{D.PE.toFixed(2)} ✓
                  </span>
                </div>
              </div>
            );
          })()}

          {/* step4: 비교 분석 */}
          {step>=4&&(
            <div style={{opacity:sF(4)}}>
              {/* 힉스 행 */}
              <div style={{display:"grid",gridTemplateColumns:"52px 1fr",gap:6,marginBottom:5}}>
                <div style={{display:"flex",alignItems:"center",justifyContent:"flex-end",fontSize:13,color:T.orange,fontWeight:700}}>힉스</div>
                <div>
                  <div style={{display:"flex",justifyContent:"space-between",fontSize:13,marginBottom:2}}>
                    <span style={{color:T.orange,fontFamily:"monospace"}}>SE_H: {D.SE_H>=0?"+":""}{D.SE_H.toFixed(3)}</span>
                    <span style={{color:T.red,fontFamily:"monospace"}}>IE_H: {D.IE_H>=0?"+":""}{D.IE_H.toFixed(3)}</span>
                  </div>
                  <div style={{display:"flex",height:20,borderRadius:4,overflow:"hidden",gap:1}}>
                    <div style={{flex:Math.max(Math.abs(D.SE_H),.001),background:T.orange,opacity:.9,
                      display:"flex",alignItems:"center",justifyContent:"center"}}>
                      <span style={{fontSize:13,color:"#000",fontWeight:700,opacity:.7}}>{((Math.abs(D.SE_H)/absPE)*100).toFixed(0)}%</span>
                    </div>
                    <div style={{flex:Math.max(Math.abs(D.IE_H),.001),background:T.red,opacity:.9,
                      display:"flex",alignItems:"center",justifyContent:"center"}}>
                      <span style={{fontSize:13,color:"#fff",fontWeight:700,opacity:.8}}>{((Math.abs(D.IE_H)/absPE)*100).toFixed(0)}%</span>
                    </div>
                  </div>
                </div>
              </div>
              {/* 슬러츠키 행 */}
              <div style={{display:"grid",gridTemplateColumns:"52px 1fr",gap:6,marginBottom:5}}>
                <div style={{display:"flex",alignItems:"center",justifyContent:"flex-end",fontSize:13,color:T.purple,fontWeight:700}}>슬러츠키</div>
                <div>
                  <div style={{display:"flex",justifyContent:"space-between",fontSize:13,marginBottom:2}}>
                    <span style={{color:T.purple,fontFamily:"monospace"}}>SE_S: {D.SE_S>=0?"+":""}{D.SE_S.toFixed(3)}</span>
                    <span style={{color:"#d47",fontFamily:"monospace"}}>IE_S: {D.IE_S>=0?"+":""}{D.IE_S.toFixed(3)}</span>
                  </div>
                  <div style={{display:"flex",height:20,borderRadius:4,overflow:"hidden",gap:1}}>
                    <div style={{flex:Math.max(Math.abs(D.SE_S),.001),background:T.purple,opacity:.9,
                      display:"flex",alignItems:"center",justifyContent:"center"}}>
                      <span style={{fontSize:13,color:"#fff",fontWeight:700,opacity:.8}}>{((Math.abs(D.SE_S)/absPE)*100).toFixed(0)}%</span>
                    </div>
                    <div style={{flex:Math.max(Math.abs(D.IE_S),.001),background:"#d47",opacity:.9,
                      display:"flex",alignItems:"center",justifyContent:"center"}}>
                      <span style={{fontSize:13,color:"#fff",fontWeight:700,opacity:.8}}>{((Math.abs(D.IE_S)/absPE)*100).toFixed(0)}%</span>
                    </div>
                  </div>
                </div>
              </div>
              {/* PE 행 */}
              <div style={{display:"grid",gridTemplateColumns:"52px 1fr",gap:6,marginBottom:5}}>
                <div style={{display:"flex",alignItems:"center",justifyContent:"flex-end",fontSize:13,color:T.muted}}>PE</div>
                <div>
                  <div style={{display:"flex",justifyContent:"space-between",fontSize:13,marginBottom:2}}>
                    <span style={{color:T.muted}}>가격효과 (힉스 = 슬러츠키)</span>
                    <span style={{color:D.PE>=0?T.green:T.red,fontWeight:800,fontFamily:"monospace"}}>{D.PE>=0?"+":""}{D.PE.toFixed(3)}</span>
                  </div>
                  <div style={{height:20,background:D.PE>=0?T.green:T.red,borderRadius:4,opacity:.9,
                    display:"flex",alignItems:"center",paddingLeft:8}}>
                    <span style={{fontSize:13,color:"#000",fontWeight:700,opacity:.7}}>
                      SE + IE = {D.PE>=0?"+":""}{D.PE.toFixed(2)} ✓
                    </span>
                  </div>
                </div>
              </div>
              {/* 비교 인사이트 */}
              <div style={{background:"rgba(45,212,191,0.07)",border:"1px solid rgba(45,212,191,0.25)",
                borderRadius:5,padding:"6px 10px",fontSize:13,color:T.teal}}>
                <b>핵심:</b>{" "}SE_S({D.SE_S>=0?"+":""}{D.SE_S.toFixed(2)}) ≥ SE_H({D.SE_H>=0?"+":""}{D.SE_H.toFixed(2)})
                {" — "}{D.PE>=0?"가격 하락: 슬러츠키 SE가":"가격 상승: SE의 크기는 힉스가"} {Math.abs(D.SE_S-D.SE_H).toFixed(3)}만큼 더 큼 (항상 x₄≥x₂)
              </div>
            </div>
          )}
        </div>

        {/* 진행안내 */}
        <div style={{...panel,padding:"6px 11px",display:"flex",alignItems:"center",gap:9}}>
          <span style={{flexShrink:0,fontSize:13,fontWeight:700,color:T.orange,
            background:"rgba(251,146,60,0.12)",border:"1px solid rgba(251,146,60,0.3)",
            borderRadius:4,padding:"2px 7px"}}>Step {step}/4</span>
          <span style={{fontSize:13,color:"#fde68a",lineHeight:1.45}}>{guides}</span>
        </div>

        {/* 정보카드 */}
        <div className="hs-cards" style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:6}}>
          {[
            {ic:"🔄",c:T.green,t:"예산선 회전 ①",b:"Pₓ 변화 → y절편 축 회전. 기울기 -Pₓ/Pᵧ → -Pₓ'/Pᵧ"},
            {ic:"📐",c:T.orange,t:"보상예산선 ③ 토글",b:"힉스(주황): IC₁ 접점 E₂. 슬러츠키(보라): E₁ 통과점 E₄. 항상 x₄≥x₂."},
            {ic:"⚖️",c:T.purple,t:"비교 분석 ④",b:"항상 x₄≥x₂(SE_S≥SE_H, IE_S≤IE_H), PE는 동일. 가격 하락이면 슬러츠키 SE가 더 크고, 가격 상승이면 SE의 크기는 힉스가 더 큽니다."},
          ].map(({ic,c,t,b},i)=>(
            <div key={i} style={{...panel,borderTop:`2px solid ${c}`,padding:"8px 10px"}}>
              <div style={{fontSize:14,marginBottom:3}}>{ic}</div>
              <div style={{fontSize:13,fontWeight:700,color:T.text,marginBottom:3}}>{t}</div>
              <div style={{fontSize:13,color:T.muted,lineHeight:1.5}}>{b}</div>
            </div>
          ))}
        </div>

      </div>
    </div>
  );
}
