import { useState, useMemo, useEffect, useRef, useCallback } from "react";

const T={bg:"#0a0f14",surface:"#111820",border:"#1e2d3d",text:"#e8eef4",
  muted:"#6a8299",faint:"#3a5068",green:"#34d399",blue:"#60a5fa",
  purple:"#a78bfa",orange:"#fb923c",yellow:"#fbbf24",teal:"#2dd4bf",
  red:"#f87171",axis:"#2a3f52",grid:"rgba(42,63,82,0.4)"};

const GW=580,GH=500,MG={top:24,right:22,bottom:48,left:52};
const SW=GW+MG.left+MG.right,SH=GH+MG.top+MG.bottom,yAX=MG.top+GH;
const cvX=(x,XM)=>MG.left+(x/XM)*GW;
const cvY=(y,YM)=>MG.top+GH-(y/YM)*GH;

/* ── U = ln(x+y) + θy ── */
const Uln=(x,y,th)=>Math.log(x+y)+th*y;

// Marshallian demand, including both corners.
function demand(M,Px,Py,th){
  const C=(Py-Px)/(th*Px);
  const y=Py<=Px?M/Py:Math.max(0,Math.min(M/Py,M/(Py-Px)-1/th));
  const x=Math.max(0,(M-Py*y)/Px);
  return{x,y,C,corner:x<=1e-9?"x=0":y<=1e-9?"y=0":null};
}
// Hicksian demand: minimize expenditure along the original indifference curve.
function hicks(U0,Pn,Py,th){
  let lo=0,hi=Math.exp(U0);
  for(let j=0;j<80;j++){const mid=(lo+hi)/2;if(Math.log(mid)+th*mid<U0)lo=mid;else hi=mid;}
  const ymax=(lo+hi)/2;
  if(Py<=Pn)return{x:0,y:ymax,corner:"x=0"};
  const C2=(Py-Pn)/(th*Pn),y2=(U0-Math.log(C2))/th;
  if(y2<=0)return{x:Math.exp(U0),y:0,corner:"y=0"};
  if(y2>=ymax)return{x:0,y:ymax,corner:"x=0"};
  return{x:C2-y2,y:y2,corner:null};
}

// IC: y 파라미터화 → x = exp(U0-θy) - y
function mkIC(U0,th,XM,YM){
  let d="",on=false;
  for(let i=0;i<=280;i++){
    const y=YM*i/280;
    const x=Math.exp(U0-th*y)-y;
    if(x<0||x>XM*1.03||!isFinite(x)){on=false;continue;}
    const s=`${cvX(x,XM).toFixed(1)},${cvY(y,YM).toFixed(1)}`;
    d+=on?`L${s}`:`M${s}`;on=true;
  }
  return d;
}

function compute(M,Px,Py,Pn,th){
  const E1=demand(M,Px,Py,th); if(E1.corner) return null;
  const E3=demand(M,Pn,Py,th);
  const U1=Uln(E1.x,E1.y,th);
  const U3=Uln(E3.x,E3.y,th);
  const H=hicks(U1,Pn,Py,th);
  const Mc=Pn*H.x+Py*H.y;
  const SE=H.x-E1.x, IE=E3.x-H.x, PE=E3.x-E1.x;
  return{x1:E1.x,y1:E1.y,x2:H.x,y2:H.y,
    x3:E3.x,y3:E3.y,
    U1,U3,C1:E1.C,corner:H.corner,newCorner:E3.corner,SE,IE,PE,
    dxdM:-1/(Py-Px),
    BL1:{y0:M/Py,xi:M/Px,sl:Px/Py},
    BL2:{y0:M/Py,xi:M/Pn,sl:Pn/Py},
    BLC:{y0:Mc/Py,xi:Mc/Pn,sl:Pn/Py}};
}

function calcAxes(D){
  const xN=Math.max(D.x1,D.x2,D.x3,Math.exp(D.U1))*1.12;
  const yN=Math.max(D.y1,D.y2,D.y3,D.BL1.y0)*1.3;
  return{XM:Math.max(3,Math.ceil(xN)),YM:Math.max(3,Math.ceil(yN))};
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
      <span style={{color:vc,fontWeight:800,fontFamily:"monospace"}}>{val.toFixed(step<.1?2:1)}</span>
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

export default function App(){
  const[M,setM]=useState(20);const[Px,setPx]=useState(2);
  const[Py,setPy]=useState(4);const[th,setTh]=useState(0.15);
  const[pct,setPct]=useState(0.8);const Pn=Px*pct;
  const[step,setStep]=useState(0);const[fade,setFade]=useState(1);
  const[aPx,setAPx]=useState(Px);const[anim,setAnim]=useState(false);
  const rafRef=useRef(null);

  const Dnow=useMemo(()=>compute(M,Px,Py,Pn,th),[M,Px,Py,Pn,th]);
  const lastD=useRef(null);
  if(Dnow) lastD.current=Dnow;
  const D=Dnow||lastD.current;
  const invalid=!Dnow;
  const axes=useMemo(()=>D?calcAxes(D):{XM:15,YM:8},[D]);
  const{XM,YM}=axes;
  const{p1,p3,lbl1,lbl3}=useMemo(()=>{
    if(!D)return{p1:"",p3:"",lbl1:null,lbl3:null};
    const p1=mkIC(D.U1,th,XM,YM),p3=D.U3?mkIC(D.U3,th,XM,YM):"";
    const yL=YM*.3;
    const lbl1={x:Math.exp(D.U1-th*yL)-yL,y:yL};
    const lbl3=D.U3?{x:Math.exp(D.U3-th*(yL+.5))-(yL+.5),y:yL+.5}:null;
    return{p1,p3,lbl1,lbl3};
  },[D,th,XM,YM]);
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

  const sho=s=>!invalid&&step>=s,sF=s=>step>s?1:step===s?fade:0;
  const pCol=pct<1?T.green:pct>1?T.red:T.muted;
  const absPE=D?Math.max(Math.abs(D.PE),.001):1;

  const guides=D&&!invalid?[
    `소득확장경로(점선): x+y=C₁=${D.C1.toFixed(2)} — 소득이 늘수록 E₁이 왼쪽으로 이동(x 감소). 초기 내부해에서 ∂x/∂M=${D.dxdM.toFixed(3)} (열등재).`,
    `BL₂ 회전 완료. ②번으로 새 균형점을 확인하세요.`,
    `E₃(${D.x3.toFixed(2)},${D.y3.toFixed(2)}) ${D.newCorner?'모서리해 ('+D.newCorner+')':'내부해'} — 가격 ${Pn<Px?'하락':Pn>Px?'상승':'불변'}, x 수요 ${D.PE>1e-9?'증가':D.PE< -1e-9?'감소':'불변'} (PE=${D.PE.toFixed(3)}). ③으로 힉스 분해.`,
    `힉스 E₂=(${D.x2.toFixed(2)},${D.y2.toFixed(2)}) ${D.corner?'모서리해 ('+D.corner+')':'내부해'}. SE=${D.SE.toFixed(3)}, IE=${D.IE.toFixed(3)}, PE=${D.PE.toFixed(3)}. ${D.corner||D.newCorner?'모서리해를 포함하면 소득효과의 부호는 실제 두 소비묶음으로 판단합니다.':'내부해에서 x는 열등재: 가격 하락 시 IE<0, 상승 시 IE>0.'}`,
  ][step]:"";

  const panel={background:T.surface,border:`1px solid ${T.border}`,borderRadius:8};



  return(
  <div className={invalid?"model-invalid":""} style={{background:T.bg,color:T.text,
    fontFamily:'"Apple SD Gothic Neo","Noto Sans KR",system-ui,sans-serif',minHeight:"100vh"}}>
      <style>{`
  .model-invalid .hs-main{grid-template-columns:1fr!important}.model-invalid .hs-main>div:first-child,.model-invalid .hs-main~*,.model-invalid .model-result{display:none!important}
  @container (max-width:700px){
    .hs-main{grid-template-columns:1fr !important}
    .hs-cards,.hs-two{grid-template-columns:1fr !important}
  }
`}</style>
    <header style={{...panel,borderRadius:0,borderLeft:0,borderRight:0,borderTop:0,
      padding:"7px 12px",display:"flex",alignItems:"center",gap:10,flexWrap:"wrap"}}>
      <b style={{fontSize:"clamp(13px,1.5vw,18px)"}}>🎓 열등재 시뮬레이터</b>
      <span style={{background:"rgba(96,165,250,0.1)",border:"1px solid rgba(96,165,250,0.3)",
        borderRadius:5,padding:"2px 9px",fontSize:13,color:T.blue}}>
        U(x,y) = ln(x+y) + θy
      </span>
      <span className="model-result" style={{marginLeft:"auto",background:"rgba(251,191,36,0.12)",
        border:"1px solid rgba(251,191,36,0.4)",borderRadius:6,
        padding:"3px 12px",fontSize:13,fontWeight:800,color:T.yellow}}>
        ⚠️ 열등재 — ∂x/∂M = {D.dxdM.toFixed(3)} &lt; 0
      </span>
    </header>
    {invalid&&<div style={{background:"rgba(248,113,113,0.12)",border:"1px solid rgba(248,113,113,0.5)",color:T.red,padding:"8px 14px",fontSize:14,fontWeight:700}}>분석 범위 밖: 초기 소비묶음은 x&gt;0, y&gt;0인 내부해여야 합니다. Pᵧ&gt;Pₓ 및 초기 θ 범위를 확인하세요. 변화 후·보상 균형은 모서리해도 계산합니다.</div>}

    <div style={{padding:"6px 8px",display:"flex",flexDirection:"column",gap:6}}>
    <div className="hs-main" style={{display:"grid",gridTemplateColumns:"1fr 305px",gap:6,alignItems:"start"}}>

      {/* 그래프 */}
      <div style={{...panel,overflow:"hidden"}}>
        <div style={{padding:"5px 10px",borderBottom:`1px solid ${T.border}`,
          display:"flex",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:4}}>
          <span style={{fontSize:13,color:T.muted}}>
            θ={th.toFixed(2)} Pₓ={Px} Pᵧ={Py} M={M} | Pₓ'=<span style={{color:pCol,fontWeight:700}}>{Pn.toFixed(1)}</span>
          </span>
          <div style={{display:"flex",gap:7,fontSize:13}}>
            {[{c:T.blue,l:"BL₁/IC₁"},{c:T.teal,l:"소득확장경로",da:true},
              ...(sho(1)?[{c:T.green,l:"BL₂"}]:[]),
              ...(sho(2)?[{c:T.green,l:"IC₃"}]:[]),
              ...(sho(3)?[{c:T.orange,l:"BLC_H/E₂",da:true}]:[])
            ].map((o,i)=>(
              <span key={i} style={{display:"flex",alignItems:"center",gap:3,color:T.faint}}>
                <span style={{display:"inline-block",width:13,height:0,
                  borderTop:`2px ${o.da?"dashed":"solid"} ${o.c}`}}/>
                {o.l}
              </span>
            ))}
          </div>
        </div>
        <svg viewBox={`0 0 ${SW} ${SH}`} style={{width:"100%",height:"auto",display:"block"}}>
          <defs><clipPath id="gc"><rect x={MG.left-1} y={MG.top-3} width={GW+2} height={GH+5}/></clipPath></defs>
          {xTk.map(v=><line key={v} x1={toX(v)} y1={MG.top} x2={toX(v)} y2={yAX} stroke={T.grid} strokeWidth="1"/>)}
          {yTk.map(v=><line key={v} x1={MG.left} y1={toY(v)} x2={MG.left+GW} y2={toY(v)} stroke={T.grid} strokeWidth="1"/>)}

          {/* IC 곡선 */}
          <g clipPath="url(#gc)">
            <path d={p1} fill="none" stroke={T.blue} strokeWidth="2.2" opacity=".82"/>
            {sho(2)&&<path d={p3} fill="none" stroke={T.green} strokeWidth="2.2" opacity={.82*sF(2)}/>}
          </g>
          {lbl1&&lbl1.x>0&&lbl1.x<XM&&<text x={toX(lbl1.x)+5} y={toY(lbl1.y)} fill={T.blue} fontSize="13" fontWeight="700">IC₁</text>}
          {sho(2)&&lbl3&&lbl3.x>0&&lbl3.x<XM&&<text x={toX(lbl3.x)+5} y={toY(lbl3.y)} fill={T.green} fontSize="13" fontWeight="700" opacity={sF(2)}>IC₃</text>}

          {/* 소득확장경로: x+y = C1 */}
          <g clipPath="url(#gc)">
            {(()=>{
              const c=D.C1;
              const x0=Math.max(0,c-YM),y0=Math.min(c,YM);
              const x1c=Math.min(c,XM),y1c=Math.max(0,c-XM);
              return(<line x1={toX(x0)} y1={toY(y0)} x2={toX(x1c)} y2={toY(y1c)}
                stroke={T.teal} strokeWidth="1.5" strokeDasharray="6,3" opacity=".55"/>);
            })()}
          </g>
          <text x={toX(D.C1*.15)} y={toY(D.C1*.85)-6} fill={T.teal} fontSize="13" opacity=".7">
            소득확장경로
          </text>
          <text x={toX(D.C1*.15)} y={toY(D.C1*.85)+6} fill={T.teal} fontSize="13" opacity=".55">
            x+y=C₁
          </text>

          {/* 예산선 */}
          <g clipPath="url(#gc)">
            {!sho(1)&&<BLine y0={D.BL2.y0} sl={D.BL2.sl} color={T.green} sw={1} da="4,5" op={.25} XM={XM} toX={toX} toY={toY}/>}
            <BLine y0={D.BL1.y0} sl={D.BL1.sl} color={T.blue} sw={1.8} op={.76} XM={XM} toX={toX} toY={toY}/>
            {sho(1)&&<BLine y0={M/Py} sl={(anim?aPx:Pn)/Py} color={T.green} sw={2.2} op={.9} XM={XM} toX={toX} toY={toY}/>}
            {sho(3)&&<BLine y0={D.BLC.y0} sl={D.BLC.sl} color={T.orange} sw={1.7} da="8,3" op={.9*sF(3)} XM={XM} toX={toX} toY={toY}/>}
          </g>

          {/* 수직 점선 */}
          {[{x:D.x1,sh:true},{x:D.x3,sh:sho(2)},{x:D.x2,sh:sho(3)}].filter(o=>o.sh).map((o,i)=>(
            <line key={i} x1={toX(o.x)} y1={MG.top} x2={toX(o.x)} y2={yAX}
              stroke={T.faint} strokeWidth="1" strokeDasharray="3,3" opacity=".4"/>
          ))}

          {/* 균형점 */}
          <circle cx={toX(D.x1)} cy={toY(D.y1)} r="7" fill={T.blue} stroke={T.bg} strokeWidth="2"/>
          <text x={toX(D.x1)-14} y={toY(D.y1)-10} fill={T.blue} fontSize="14" fontWeight="800">E₁</text>
          {sho(2)&&<g opacity={sF(2)}>
            <circle cx={toX(D.x3)} cy={toY(D.y3)} r="7" fill={T.green} stroke={T.bg} strokeWidth="2"/>
            <text x={toX(D.x3)+9} y={toY(D.y3)-9} fill={T.green} fontSize="14" fontWeight="800">E₃</text>
          </g>}
          {sho(3)&&<g opacity={sF(3)}>
            <circle cx={toX(D.x2)} cy={toY(D.y2)} r="7" fill={T.orange} stroke={T.bg} strokeWidth="2"/>
            <text x={toX(D.x2)+9} y={toY(D.y2)+(D.corner?14:-10)} fill={T.orange} fontSize="13" fontWeight="800">
              E₂{D.corner?" (코너)":""}
            </text>
          </g>}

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
          {[{x:D.x1,l:"x₁",c:T.blue,dy:38},{x:D.x3,l:"x₃",c:T.green,sh:sho(2),dy:27,op:sF(2)},
            {x:D.x2,l:"x₂",c:T.orange,sh:sho(3),dy:38,op:sF(3)}].filter(o=>o.sh!==false).map((o,i)=>(
            <text key={i} x={toX(o.x)} y={yAX+o.dy} fill={o.c} fontSize="13"
              textAnchor="middle" fontWeight="700" opacity={o.op||1}>{o.l}</text>
          ))}
        </svg>
      </div>

      {/* 우측 패널 */}
      <div style={{display:"flex",flexDirection:"column",gap:6}}>
        <div style={{...panel,padding:"9px 11px"}}>
          <div style={{fontSize:13,color:T.yellow,fontWeight:800,marginBottom:7}}>📐 파라미터</div>
          <Sld lbl="θ (y 선호강도)" min={0.08} max={0.22} step={0.01} val={th} set={v=>{doReset();setTh(v);}} vc={T.yellow}/>
          <div style={{background:"rgba(251,191,36,0.07)",border:"1px solid rgba(251,191,36,0.25)",
            borderRadius:5,padding:"5px 9px",marginBottom:8,fontSize:13,color:T.muted}}>
            초기 내부해 θ 범위: <span style={{color:T.yellow,fontFamily:"monospace"}}>
              {((Py-Px)/M).toFixed(3)}</span> &lt; θ &lt; <span style={{color:T.yellow,fontFamily:"monospace"}}>
              {(Py*(Py-Px)/(M*Px)).toFixed(3)}</span>
          </div>
          <div style={{fontSize:13,color:T.faint,fontWeight:700,marginBottom:4,letterSpacing:".07em"}}>▸ 소득·가격</div>
          <Sld lbl="소득 M" min={12} max={40} step={1} val={M} set={v=>{doReset();setM(v);}}/>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:7}}>
            <Sld lbl="Pₓ (초기)" min={1} max={5} step={.5} val={Px} set={v=>{doReset();setPx(v);setPct(.8);}} vc={T.blue}/>
            <Sld lbl="Pᵧ (반드시 Pₓ 초과)" min={2} max={8} step={.5} val={Py} set={v=>{doReset();setPy(v);}} vc={T.muted}/>
          </div>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",marginBottom:3,marginTop:3}}>
            <span style={{fontSize:13,color:T.muted}}>새 가격 Pₓ'</span>
            <span style={{fontSize:18,fontWeight:800,color:pCol,fontFamily:"monospace"}}>{Pn.toFixed(1)}
              <span style={{fontSize:13,color:T.faint,marginLeft:3}}>({(pct*100).toFixed(0)}%)</span></span>
          </div>
          <input type="range" min={.65} max={1.3} step={.05} value={pct}
            onChange={e=>{doReset();setPct(parseFloat(e.target.value));}}
            style={{width:"100%",accentColor:pCol,height:3,cursor:"pointer"}}/>
          <div style={{display:"flex",justifyContent:"space-between",fontSize:13,color:T.faint,marginTop:2}}>
            <span>{(Px*.65).toFixed(1)}</span><span>Pₓ={Px}</span><span>{(Px*1.3).toFixed(1)}</span>
          </div>
        </div>

        <div style={{...panel,padding:"9px 11px"}}>
          <div style={{fontSize:13,color:T.teal,fontWeight:800,marginBottom:6}}>🎬 단계별 분석</div>
          <div style={{display:"flex",flexDirection:"column",gap:4}}>
            <button onClick={doReset} style={{background:"#0d1821",border:`1px solid ${T.border}`,
              color:T.muted,borderRadius:5,padding:"5px 9px",fontSize:13,cursor:"pointer",textAlign:"left"}}>↺ 초기화</button>
            {[{s:1,ic:"①",t:"변화된 예산선 BL₂",c:T.green},
              {s:2,ic:"②",t:"새 무차별곡선·선택점",c:T.teal},
              {s:3,ic:"③",t:"힉스 보상예산선",c:T.orange}].map(({s,ic,t,c})=>{
              const done=step>=s,ready=step===s-1,locked=step<s-1;
              return(<button key={s} onClick={()=>ready?goStep(s):done?setStep(s):null}
                disabled={invalid||locked} style={{background:done?`${c}18`:ready?"#0d1821":"#090e14",
                  border:`1px solid ${done?c:ready?T.border:T.faint}`,color:done?c:ready?T.text:T.faint,
                  borderRadius:5,padding:"7px 10px",textAlign:"left",fontSize:13,fontWeight:700,
                  cursor:locked?"not-allowed":"pointer",transition:"all .2s"}}>{ic} {t}</button>);
            })}
          </div>
        </div>
      </div>
    </div>

    {/* 효과크기 */}
    <div style={{...panel,padding:"8px 12px"}}>
      <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:sho(3)?7:0}}>
        <span style={{fontSize:13,color:T.orange,fontWeight:800}}>📊 힉스 분해 — 효과 비교</span>
        {!sho(3)&&<span style={{fontSize:13,color:T.faint}}>③ 이후 표시</span>}
      </div>
      {sho(3)&&(()=>{
        const op=sF(3);const s=Math.max(Math.abs(D.SE),Math.abs(D.IE),Math.abs(D.PE),.01);
        const Bar=({v,c})=>(
          <div style={{display:"flex",height:13,borderRadius:4,overflow:"hidden",border:`1px solid ${T.border}`}}>
            <div style={{position:"relative",flex:1,background:"#0a1018"}}>
              <div style={{position:"absolute",left:"0",top:1,bottom:1,borderRadius:2,background:c,opacity:.9,
                width:`${(Math.abs(v)/s)*100}%`}}/>
            </div>
          </div>);
        return(
        <div className="hs-cards" style={{opacity:op,display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:8}}>
          {[{lbl:"대체효과 SE",val:D.SE,c:T.orange,note:"가격 하락 시 ≥0, 상승 시 ≤0"},
            {lbl:"소득효과 IE",val:D.IE,c:D.IE>=0?T.green:T.red,note:D.IE< -1e-9?"음의 소득효과":D.IE>1e-9?"양의 소득효과":"소득효과 없음"},
            {lbl:"가격효과 PE",val:D.PE,c:D.PE>=0?T.green:T.red,note:"SE+IE"}
          ].map(({lbl,val,c,note},i)=>(
            <div key={i} style={{background:"#0d1621",borderRadius:7,padding:"8px 10px",border:`1px solid ${T.border}`}}>
              <div style={{fontSize:13,color:T.muted,marginBottom:2}}>{lbl}</div>
              <div style={{fontSize:16,fontWeight:900,fontFamily:"monospace",color:c,marginBottom:4}}>
                {val>=0?"+":""}{val.toFixed(3)}</div>
              <Bar v={val} c={c}/>
              <div style={{fontSize:13,color:T.faint,marginTop:3}}>{note}</div>
            </div>))}
          <div style={{gridColumn:"1/-1",background:"rgba(251,191,36,0.07)",
            border:"1px solid rgba(251,191,36,0.25)",borderRadius:5,padding:"6px 10px",fontSize:13,color:T.yellow}}>
            <b>효과 분해:</b> SE({D.SE>=0?"+":""}{D.SE.toFixed(2)}) + IE({D.IE>=0?"+":""}{D.IE.toFixed(2)}) = PE({D.PE>=0?"+":""}{D.PE.toFixed(2)})
            &nbsp;|&nbsp; {Pn===Px?"가격 불변":(Pn<Px&&D.PE>=-1e-9||Pn>Px&&D.PE<=1e-9)?"수요법칙 유지":"가격효과의 부호 확인"}
            {D.corner&&<span style={{color:T.orange}}> [보상 모서리해: {D.corner}]</span>}
            {D.newCorner&&<span style={{color:T.orange}}> [변화 후 모서리해: {D.newCorner}]</span>}
          </div>
        </div>);
      })()}
    </div>

    {/* 진행안내 */}
    <div style={{...panel,padding:"6px 11px",display:"flex",alignItems:"center",gap:9}}>
      <span style={{flexShrink:0,fontSize:13,fontWeight:700,color:T.yellow,
        background:"rgba(251,191,36,0.12)",border:"1px solid rgba(251,191,36,0.3)",
        borderRadius:4,padding:"2px 7px"}}>Step {step}/3</span>
      <span style={{fontSize:13,color:"#fde68a",lineHeight:1.45}}>{guides}</span>
    </div>

    {/* 정보카드 */}
    <div className="hs-cards" style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:6}}>
      {[{ic:"📐",c:T.blue,t:"이 함수의 핵심 성질",b:"x+y=C₁은 소득과 무관 (가격만의 함수). 소득 변화는 x↔y 구성만 바꿈. 초기 내부해 구간에서 x는 열등재."},
        {ic:"📉",c:T.yellow,t:"소득확장경로",b:"내부해 구간에서 x+y=C₁ 위를 좌우 이동. 소득↑→x 감소·y 증가 (왼쪽 이동). 기울기=−1의 직선."},
        {ic:"⚖️",c:T.orange,t:"힉스 분해",b:"가격 하락 시 SE≥0, 상승 시 SE≤0. 내부해에서 열등재의 IE는 반대 방향. 모서리해에서는 실제 부호를 확인. PE=SE+IE."}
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
