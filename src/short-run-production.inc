<style>
#sr{max-width:1380px;margin:auto;padding:10px 16px;color:#e0ebf4;font:14px/1.5 system-ui,"Malgun Gothic",sans-serif;font-variant-numeric:tabular-nums}
#sr.large{font-size:16px}
#sr header,#sr nav,#sr .row,#sr figcaption{display:flex;align-items:center;flex-wrap:wrap;gap:8px}
#sr h1{font-size:1.45em;margin:0 auto 0 0}
#sr button{border:1px solid #365367;border-radius:7px;background:#152532;color:inherit;font:inherit;cursor:pointer;padding:6px 11px}
#sr button:hover,#sr button:focus-visible{border-color:#72e6d3}
#sr button[aria-pressed=true]{background:#146460;color:white;border-color:#51c8bd}
#sr nav{margin:10px 0}
#sr nav button{flex:1;white-space:nowrap;font-weight:650}
#sr .controls,#sr figure,#sr footer{background:#101c27;border:1px solid #243c4d;border-radius:10px;margin:0;min-width:0;padding:10px}
#sr [hidden],#sr[hidden],#root[hidden]{display:none!important}
#sr .controls>div{display:flex;gap:6px}#sr .controls label{flex:1;min-width:0}#sr .controls label input{margin-left:6px}#sr figcaption span{margin-left:5px}#sr .controls.single{grid-template-columns:1fr}
#sr .controls{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}
#sr label{display:flex;align-items:center;gap:7px;white-space:nowrap}
#sr input{accent-color:#51dcca;min-width:0}
#sr input[type=range]{width:70px;flex:1}
#sr input[type=number]{font:inherit;width:5em;padding:4px;background:#08141e;border:1px solid #456379;border-radius:5px;color:#a6f6ed}
#sr .row{margin:9px 0}
#sr .charts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
#sr figcaption{min-height:26px;font-weight:650}
#sr figcaption strong{margin-right:auto}
#sr svg{width:100%;display:block;touch-action:pan-y;cursor:crosshair}
#sr p{margin:6px 0;color:#b9cddb}
#sr .question{font-size:1.1em;font-weight:650;color:#fff}
#sr footer{margin-top:9px;border-left:3px solid #55dccc}
#sr output{color:#ffda86;font-weight:650}
#sr .key{color:#78dfd6}
#sr .more{padding:8px 0}
.compact #sr .more{display:none}
#compact-toolbar{flex-wrap:wrap}
@media(min-width:1000px){.compact #sr svg{max-height:clamp(255px,calc(100vh - 480px),380px);max-height:clamp(255px,calc(100dvh - 480px),380px)}}
@media(max-width:999px){#sr{padding:8px;font-size:13px}#sr .controls{gap:6px}#sr nav button{padding:6px}#sr input[type=number]{width:4.5em}#sr figcaption{min-height:46px}#sr figcaption strong{width:100%}}
@media(max-width:719px){#sr .controls,#sr .charts{grid-template-columns:1fr}#sr header h1{width:100%}#sr input[type=range]{flex:auto}#sr .row{gap:5px}#sr nav button{flex:auto}#compact-toolbar span{display:none}}
</style>
<main id="sr">
<header><h1>단기 생산함수와 비용곡선</h1>
<button id="srSize" aria-pressed="false">큰 글자</button><button id="srReset">초기화</button><button id="srFull">전체 화면</button></header>
<nav aria-label="학습 단계"></nav>
<div class="controls" role="group" aria-label="생산 및 비용 조건"></div>
<div class="row"><button id="srPlay">재생</button><button id="srStep">한 단계</button>
<button id="srI">I · MP 최대</button><button id="srC">C · AP 최대</button><button id="srD">D · ATC 최소</button>
<label><input id="srSlope" type="checkbox" checked>기울기</label>
<label><input id="srBase" type="checkbox">기본 비용과 비교</label>
<label><input id="srAll" type="checkbox">비용축 확대 해제</label></div>
<div class="row" id="srFilter"></div>
<p class="question"></p>
<div class="charts"><figure></figure><figure></figure></div>
<footer><output id="srRead"></output><div id="srWhy"></div></footer>
<div class="more"><b>계산과 해석</b>
<p>자본은 고정되고 노동만 조정합니다. 노동 한 단위의 가격은 w, 매기 지불하는 고정비용은 FC입니다. 노동 0~27단위와 생산량 0~11단위를 대응시킵니다. 그래프를 누르거나 슬라이더와 숫자 입력으로 이동하세요. I·C·D는 같은 생산점에 붙인 이름입니다.</p>
<p>AP = Q/L, MP = dQ/dL. TVC = wL, TC = FC + TVC. AVC = w/AP, AFC = FC/Q, ATC = AVC + AFC, MC = w/MP. 생산량 0에서 평균값은 정의되지 않고 MP와 MC는 오른쪽 기울기로 표시합니다.</p>
<p>기본 비용과 비교하면 임금 10, 고정비용 100일 때의 비용이 주황 점선으로 남습니다. A·B·C 계수를 조절하는 기존 실험은 상단 ‘비용식 실험’에서 이용하세요. 두 실험은 서로 다른 생산기술을 가정합니다.</p></div>
</main>
<script>
(()=>{
'use strict';
const el=id=>document.getElementById(id),main=el('sr'),find=s=>main.querySelector(s);
const fmt=x=>Number.isFinite(x)?x.toFixed(2):'—';
const Q=t=>t*(6+t*(26+t*(-35+14*t)));
const L=t=>t*(22+t*(-23+t*(16+12*t)))+8*t*(1-t)**2*(2*t-1)**2;
const dQ=t=>6+t*(52+t*(-105+56*t));
const dL=t=>22+t*(-46+t*(48+48*t))+8*(1-t)*(2*t-1)*(-10*t*t+9*t-1);
function point(t,w,f){
 const q=Q(t),l=L(t),mp=dQ(t)/dL(t),v=w*l;
 return {t,L:l,Q:q,TP:q,AP:l?q/l:null,MP:mp,TVC:v,TC:f+v,FC:f,AFC:q?f/q:null,AVC:q?v/q:null,ATC:q?(v+f)/q:null,MC:w/mp};
}
function inverse(fn,v,a=0,b=1){
 if(v<=fn(a))return a;
 if(v>=fn(b))return b;
 for(let j=0;j<55;j++){const m=(a+b)/2;if(fn(m)<v)a=m;else b=m}
 return (a+b)/2;
}
function extrema(w,f){
 let a=0,b=.5;
 const m=t=>dL(t)/dQ(t);
 for(let j=0;j<64;j++){
  const x=(2*a+b)/3,y=(a+2*b)/3;
  if(m(x)<m(y))b=y;else a=x;
 }
 return [(a+b)/2,.5,inverse(t=>w*(Q(t)*m(t)-L(t)),f,.5)];
}
window.shortRunModel={point,extrema};
const names=['1. 단기 생산','2. AP와 MP','3. 총비용 도출','4. 평균비용','5. 한계비용'];
const questions=['노동을 한 단위 더 투입할 때 생산량은 언제 가장 빠르게 늘어날까?','접선이 원점 연결선보다 가파르면 평균생산물은 어떻게 변할까?','같은 생산점을 비용 그래프에 옮기면 왜 굴곡이 뒤집힐까?','총비용곡선에서 직선을 어디서부터 그어야 AVC와 ATC를 구할 수 있을까?','한계비용은 왜 두 평균비용의 최저점을 차례로 지날까?'];
const colors={TP:'#78baff',AP:'#4ee0bf',MP:'#ff9379',TC:'#78baff',TVC:'#4ee0bf',FC:'#d7b6ff',AVC:'#4ee0bf',ATC:'#c7a3ff',AFC:'#f6be67',MC:'#ff876f'};
const dash={AP:'8 3',TVC:'7 4',AVC:'7 3',FC:'3 4',AFC:'3 4',ATC:'12 3 2 3'};
const specs=[['L','노동 L',27,.01],['Q','생산량 Q',11,.01],['W','임금 w',15,1,5],['F','고정비용 FC',200,10,0]];
let tab=0,t=.22,w=10,f=100,timer=0,tracing=false,active='AVC',rows,marks;
const base=Array.from({length:401},(_,i)=>point(i/400,10,100));
function recalc(){rows=base.map(p=>point(p.t,w,f));marks=extrema(w,f).map(x=>point(x,w,f))}
function stop(){clearInterval(timer);timer=0;el('srPlay').textContent='재생'}
function jump(v){stop();tracing=false;t=Math.min(1,Math.max(0,v));render()}
function setup(){
 find('nav').innerHTML=names.map((s,i)=>'<button data-step="'+i+'">'+s+'</button>').join('');
 find('nav').onclick=e=>{if(e.target.dataset.step!=null){tab=+e.target.dataset.step;switchTab()}};
 find('.controls').innerHTML=specs.map(([key,name,max,step,min=0])=>{
  const attrs=' min="'+min+'" max="'+max+'" step="'+step+'" aria-label="'+name;
  return '<div id="box'+key+'"><label>'+name+'<input type="range" id="slide'+key+'"'+attrs+' 조절"></label><input type="number" id="num'+key+'"'+attrs+' 입력"></div>';
 }).join('');
 for(const [key,name,max,step,min=0] of specs){
  for(const kind of ['slide','num']){
   const input=el(kind+key);
   input[kind==='num'?'onchange':'oninput']=()=>{
    if(!Number.isFinite(input.valueAsNumber)){render();return}
    const val=Math.max(min,Math.min(max,Math.round(input.valueAsNumber/step)*step));
    if(key==='L'||key==='Q')jump(inverse(key==='L'?L:Q,val));
    else{if(key==='W')w=val;else f=val;recalc();jump(t)}
   };
  }
 }
 ['I','C','D'].forEach((key,i)=>el('sr'+key).onclick=()=>jump(marks[i].t));
 for(const id of ['srBase','srSlope','srAll'])el(id).onchange=render;
 el('srStep').onclick=()=>jump(inverse(tab<2?L:Q,(tab<2?L(t):Q(t))+1));
 el('srPlay').onclick=()=>{
  if(timer){stop();el('srPlay').textContent='계속';return}
  if(!tracing||t>=1)t=0;
  tracing=true;el('srPlay').textContent='일시정지';
  timer=setInterval(()=>{t=Math.min(1,t+.006);if(t>=1){stop();tracing=false}render()},45);render()
 };
 el('srSize').onclick=()=>{el('srSize').setAttribute('aria-pressed',main.classList.toggle('large'));render()};
 el('srFull').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{el('srFull').textContent='전체 화면 권한 필요'}};
 document.addEventListener('fullscreenchange',()=>el('srFull').textContent=document.fullscreenElement?'전체 화면 종료':'전체 화면');
 el('srReset').onclick=()=>{
  tab=0;t=.22;w=10;f=100;active='AVC';main.classList.remove('large');el('srSize').setAttribute('aria-pressed','false');
  el('srBase').checked=el('srAll').checked=false;el('srSlope').checked=true;recalc();switchTab()
 };
 el('srMode').onclick=()=>{
  stop();main.hidden=!main.hidden;el('root').hidden=!main.hidden;
  el('srMode').textContent=main.hidden?'생산함수로 돌아가기':'비용식 실험';
  window.dispatchEvent(new Event('resize'))
 };
 main.querySelectorAll('figure').forEach(fig=>fig.onclick=e=>{
  const svg=fig.querySelector('svg');if(!svg.contains(e.target))return;
  const x=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse()).x;
  const labor=svg.dataset.axis==='L';
  const limit=tab===0&&fig===main.querySelectorAll("figure")[1]?Math.max(12,Math.ceil(L(t))):labor?27:11;
  jump(inverse(labor?L:Q,(x-48)/430*limit))
 });
 window.addEventListener('resize',render);
 recalc();switchTab()
}
function switchTab(){
 stop();tracing=false;
 find('nav').querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',i===tab));
 find('.question').textContent=questions[tab];
 el('srFilter').innerHTML=tab===3?['AVC','ATC','AFC','전체'].map(s=>'<button data-avg="'+s+'">'+s+'</button>').join(''):'';
 el('srFilter').hidden=tab!==3;
 el('srI').hidden=tab===3;
 el('srStep').textContent=tab<2?'노동 +1':'생산량 +1';
 el('srFilter').onclick=e=>{if(e.target.dataset.avg){active=e.target.dataset.avg;render()}};
 el('srD').hidden=tab<3;
 
 for(const key of ['W','F'])el('box'+key).hidden=tab<2;
 el('srBase').parentElement.hidden=tab<2;
 el('srAll').parentElement.hidden=tab<3;
 el('srSlope').parentElement.hidden=tab===2;
 render()
}
function chart(idx,title,axis,keys,top,p,zoom=false){
 const labor=axis==='L',end=labor?27:11,limit=zoom?Math.max(12,Math.ceil(p.L)):end;
 const X=x=>48+430*x/limit,Y=y=>265-244*y/top;
 const line=(x,y,u,v,c,d='',sw=1.6)=>'<path d="M'+X(x)+' '+Y(y)+'L'+X(u)+' '+Y(v)+'" stroke="'+c+'" stroke-width="'+sw+'" stroke-dasharray="'+d+'"/>';
 const fig=main.querySelectorAll('figure')[idx],clip='plot'+idx;
 const size=(main.classList.contains('large')?17:14)*(innerWidth<1000?1.25:1);
 let svg='<svg role="img" aria-label="'+title+'" data-axis="'+axis+'" viewBox="0 0 506 305" font-size="'+size+'" fill="#b5cbd9"><defs><clipPath id="'+clip+'"><rect x="47" y="19" width="434" height="248"/></clipPath></defs>';
 for(let j=0;j<=4;j++){
  const y=top*j/4;
  svg+=line(0,y,limit,y,'#26394a','',1)+'<text x="42" y="'+(Y(y)+5)+'" text-anchor="end">'+ +y.toFixed(2)+'</text>'
 }
 for(const x of labor?(zoom?[0,limit/3,2*limit/3,limit]:[0,5,10,15,20,27]):[0,2,4,6,8,11])
  svg+='<text x="'+X(x)+'" y="288" text-anchor="middle">'+ +x.toFixed(1)+'</text>';
 svg+='<text x="492" y="288">'+axis+'</text><g clip-path="url(#'+clip+')">'+line(0,0,0,top,'#648096')+line(0,0,limit,0,'#648096');
 const trace=idx===1&&tracing;
 function path(data,key,ref){
  const list=trace&&!ref?data.filter(r=>r.t<t).concat(p):data;
  const pts=list.filter(r=>r[key]!=null).map(r=>X(r[axis]).toFixed(2)+','+Y(r[key]).toFixed(2)).join(' ');
  return '<polyline points="'+pts+'" fill="none" stroke="'+(ref?'#ffb357':colors[key])+'" stroke-width="'+(ref?2:3)+'" stroke-dasharray="'+(ref?'4 5':dash[key]||'')+'"/>'
 }
 if(!labor&&el('srBase').checked)for(const key of keys)svg+=path(base,key,true);
 for(const key of keys)svg+=path(rows,key,false);
 svg+=line(p[axis],0,p[axis],top,'#ffce71','4 4');
 const tangent=(x,y,m)=>line(x-limit*.23,y-limit*.23*m,x+limit*.23,y+limit*.23*m,colors.MC);
 if(el('srSlope').checked&&tab!==2){
  if(keys.includes('TP')){
   if(p.L)svg+=line(0,0,p.L,p.Q,colors.AP,'6 4',2.4);
   svg+=tangent(p.L,p.Q,p.MP)
  }
  if(keys.includes('TC')&&tab===3&&p.Q){
   if(active==='ATC'||active==='전체')svg+=line(0,0,p.Q,p.TC,colors.ATC,'7 3',2.4);
   if(active==='AVC'||active==='전체')svg+=line(0,f,p.Q,p.TC,colors.AVC,'5 3',2.4);
   if(active==='AFC'||active==='전체')svg+=line(0,0,p.Q,f,colors.AFC,'3 3',2.4)
  }
  if(tab===4&&keys.includes('TC'))svg+=tangent(p.Q,p.TC,p.MC)
 }
 const key=keys[0];
 marks.forEach((r,j)=>{
  if(tab===3&&j===0||j===2&&tab<3||trace&&r.t>t||j===2&&f===0)return;
  const k=keys.includes('MP')?'MP':keys.includes('MC')?'MC':key;
  if(tab===3&&idx===1&&!keys.includes(j===1?'AVC':'ATC'))return;
  if(r[k]>top||r[axis]>limit)return;
  const x=X(r[axis]),y=Y(r[k]);
  svg+='<circle cx="'+x+'" cy="'+y+'" r="4" fill="#fff"/><text x="'+(x+6)+'" y="'+(y<45?y+21:y-10)+'" fill="#fff" font-weight="bold">'+'ICD'[j]+'</text>'
 });
 for(const k of keys)if(p[k]!=null)svg+='<circle cx="'+X(p[axis])+'" cy="'+Y(p[k])+'" r="6" fill="#101c27" stroke="'+colors[k]+'" stroke-width="3"/>';
 const legend=keys.map(k=>'<span style="color:'+colors[k]+'">'+k+' '+fmt(p[k])+(p[k]>top?' ↑':'')+'</span>').join('');
 fig.innerHTML='<figcaption><strong>'+title+'</strong>'+legend+'</figcaption>'+svg+'</g></svg>'
}
function render(){
 const p=point(t,w,f),all=el('srAll').checked;
 find('.controls').classList.toggle('single',tab<2);
 el('boxL').hidden=tab>=2;el('boxQ').hidden=tab<2;
 for(const [k] of specs){
  const val=k==='W'?w:k==='F'?f:fmt(p[k]);
  el('slide'+k).value=val;el('num'+k).value=val
 }
 el('srFilter').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.avg===active));
 const total=()=>chart(tab===2?1:0,'총비용과 가변비용','Q',tab===3?['TC','FC']:['TC','TVC','FC'],Math.max(400,Math.ceil((27*w+f)/100)*100),p);
 if(tab<3)chart(0,'총생산물','L',['TP'],12,p);
 if(tab===0)chart(1,'기울기 확대 · 노동 0~'+Math.max(12,Math.ceil(p.L)),'L',['TP'],Math.max(10,Math.ceil(p.Q)),p,true);
 if(tab===1)chart(1,'평균·한계생산물','L',['AP','MP'],1.2,p);
 if(tab>=2)total();
 const top=all?Math.max(120,Math.ceil(Math.max(p.ATC||0,8*w)/40)*40):Math.max(48,Math.ceil((marks[2].ATC+6)/8)*8);
 if(tab===3)chart(1,'단위당 비용','Q',active==='전체'?['AVC','ATC','AFC']:[active],top,p);
 if(tab===4)chart(1,'평균·한계비용','Q',['AVC','ATC','MC'],top,p);
 let text='L '+fmt(p.L)+' → Q '+fmt(p.Q);
 if(tab<2)text+='　|　AP '+fmt(p.AP)+'　·　MP '+fmt(p.MP);
 else if(tab===2)text+='　|　TVC = '+w+' × '+fmt(p.L)+' ≈ '+fmt(p.TVC)+'　·　TC '+fmt(p.TC);
 else if(tab===3)text+='　|　ATC '+fmt(p.ATC)+'　·　AVC '+fmt(p.AVC)+'　·　AFC '+fmt(p.AFC);
 else text+='　|　MP '+fmt(p.MP)+' → MC '+fmt(p.MC)+'　·　AP '+fmt(p.AP)+' → AVC '+fmt(p.AVC);
 el('srRead').textContent=text;
 if(tab>=3)el('srD').textContent=f?'D · ATC 최소':'D = C · ATC 최소';
 const cmp=(a,b)=>Math.abs(a-b)<1e-7?'=':a>b?'>':'<';
 const rel=(a,b)=>Math.abs(a-b)<1e-7?'최저점입니다':a>b?'상승합니다':'하락합니다';
 const avg={AVC:'FC 절편에서 TC 위의 점까지 그은 선의 기울기는 TVC/Q입니다.',ATC:'원점에서 TC 위의 점까지 그은 선의 기울기는 TC/Q입니다.',AFC:'원점에서 FC선 위의 점까지 그은 선의 기울기는 FC/Q입니다.',전체:'ATC = AFC + AVC. 같은 생산량에서 ATC와 AVC의 높이 차이가 AFC입니다.'};
 const why=[
 '원점 연결선의 기울기는 AP, 접선의 기울기는 MP입니다. '+(Math.abs(t-marks[0].t)<1e-6?'I에서 접선이 가장 가파릅니다.':t<marks[0].t?'I까지 MP가 증가합니다.':'I를 지나면 MP가 감소합니다.'),
 'MP '+cmp(p.MP,p.AP)+' AP. '+(Math.abs(t-.5)<1e-7?'C에서 두 기울기가 같고 AP가 최대입니다.':t<.5?'추가 노동의 생산성이 평균보다 높아 AP가 증가합니다.':'추가 노동의 생산성이 평균보다 낮아 AP가 감소합니다.'),
 '왼쪽의 노동량에 임금을 곱해 오른쪽의 TVC를 구합니다. I 이후에는 MP가 낮아져 한 단위 더 생산하는 비용이 커집니다.',
 avg[active],
 'MC '+cmp(p.MC,p.AVC)+' AVC이므로 AVC는 '+rel(p.MC,p.AVC)+'. MC '+cmp(p.MC,p.ATC)+' ATC이므로 ATC는 '+rel(p.MC,p.ATC)+'.'
 ];
 el('srWhy').textContent=(!p.Q?'생산량 0에서는 평균값이 정의되지 않습니다. TC는 고정비용과 같습니다.':why[tab])+(tab>=3?' ↑는 축 상한을 넘는 값입니다.':'')+(tab>=2&&el('srBase').checked?' 주황 점선은 w=10, FC=100입니다.':'')+(tab>=3&&!f?' FC가 0이면 C와 D가 일치합니다.':'')
}
setup()
})();
</script>
