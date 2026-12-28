// Run with Node and Playwright from qa/engel-workbook or a standalone test folder.
const {chromium}=require('playwright'), assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),url=require('node:url');
const root=fs.existsSync(path.join(__dirname,'engel-curve.html'))?__dirname:path.join(__dirname,'../..');
const out=process.env.PROOF||fs.mkdtempSync(path.join(require('node:os').tmpdir(),'engel-'));
const book=path.join(root,'workbooks/engel-curve-workbook.html');
const goto=f=>url.pathToFileURL(f).href;
(async()=>{
 const b=await chromium.launch(process.env.CHROME?{channel:'chrome'}:{});
 try{
 const p=await b.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
 p.setDefaultTimeout(4500);
 await p.goto(goto(fs.existsSync(book)?book:path.join(root,'engel-curve-workbook.html')));
 const read=s=>p.innerText(s), click=s=>p.click(s), fill=(s,x)=>p.fill(s,x);
 assert.equal(await p.locator('input:checked').count(),0);
 assert.equal(await p.locator('#missing a').count(),21);
 assert.deepEqual(await p.evaluate(()=>spec),require('./activity-spec.json'));
 assert.deepEqual(await p.evaluate(()=>schema),require('./activity.schema.json'));
 for(const id of ['E01','E02','E03','E04']){
 const steps=await p.locator('#'+id+' h3').allTextContents();
 assert.deepEqual(steps.map(x=>x.trim()[0]),['1','2','3','4','5']);
 assert.equal(await p.locator('#'+id+' .checklist input').count(),3);
 assert.match(steps[0],/초기 상태/);assert.match(steps[1],/탐구 질문/);assert.equal(await p.locator('[name='+id+'p]').count(),id==='E01'?3:0);
 }
 assert(await p.evaluate(()=>document.querySelector('#E01x60').compareDocumentPosition(document.querySelector('[name=E01p]'))&Node.DOCUMENT_POSITION_FOLLOWING));
 assert(await p.evaluate(()=>document.querySelector('[name=E01p]').compareDocumentPosition(document.querySelector('#E01x120'))&Node.DOCUMENT_POSITION_FOLLOWING));
 await fill('#E01x60','15');assert.equal(await read('#mirrorX'),'15');
 await fill('#E01x60','');assert.match(await read('#mirrorX'),/참조/);
 await click('[name=E01p][value=double]');assert.match(await read('#E01predview'),/두 배/);
 await p.reload();
 for(const width of [1366,1440,760,390,320]){
 await p.setViewportSize({width,height:width===1366?768:900});
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 if([1366,390].includes(width)){await p.evaluate(()=>window.scrollTo(0,0));await p.screenshot({path:path.join(out,width+'.png')});}
 }
 await p.locator('#E02 .checklist').scrollIntoViewIfNeeded();await p.screenshot({path:path.join(out,'self-check-mobile.png')});await p.setViewportSize({width:1366,height:900});await p.pdf({path:path.join(out,'a.pdf'),preferCSSPageSize:true,printBackground:true});
 console.log(out);
 await click('#E01r');await click('[name=E01p][value=unsure]');
 for(const k of ['x60','x120','y60','y120'])await fill('#E01'+k,'−1');
 assert.match(await read('#missing'),/E01 기록/);
 await click('#E01r');await fill('#E01x60','0');assert.doesNotMatch(await read('#missing'),/E01 기록/);
 await click('#save');await p.reload();await click('#restore');assert.equal(await p.inputValue('#E01x60'),'0');
 assert.equal(await p.inputValue('#E01y60'),'-1');
 await fill('#E01x60','');assert.match(await read('#missing'),/E01 기록/);
 await click('#send');assert.match(await read('#message'),/가명/);
 for(const type of ['partial','complete']){
 const file=path.join(__dirname,'example-'+type+'.json');
 await p.setInputFiles('#file',file);
 await p.waitForFunction(()=>document.querySelector('#message').textContent);console.log(await read('#message'),errors);await p.waitForFunction(t=>document.querySelector('#status').textContent.startsWith(t),type==='partial'?'일부':'완료');
 assert.equal(await p.inputValue('#code'),require(file).submission_code);
 assert.equal(await p.locator('#missing a').count(),type==='partial'?3:0);
 const down=p.waitForEvent('download');await click('#send');const d=await down;
 await d.saveAs(path.join(out,type+'.json'));
 assert.deepEqual(JSON.parse(fs.readFileSync(await d.path(),'utf8')),require(file));
 }
 await click('#E02r');assert.match(await read('#E02tip'),/일치/);
 await fill('#E02ex120','0.56');assert.match(await read('#E02tip'),/다시 읽어/);await fill('#E02ex120','0.61');
 await click('#E04r');assert.match(await read('#E04tip'),/140/);
 await fill('#E04x140','11.424');assert.match(await read('#E04tip'),/일치/);
 await fill('#reflection','  ');assert.match(await read('#status'),/^일부/);
 const raw=JSON.stringify(require('./example-complete.json'));
 for(const s of [raw.slice(0,-1),raw.replace('2.0','1.0'),raw.replace('2.2.0','2.1.0'),raw.replace('{','{"schema_version":"2.0",'),raw.replace('12.42','1e999')]){
 await p.evaluate(s=>restore(s),s);assert.match(await read('#message'),/확인 필요/);assert.equal(await p.inputValue('#reflection'),'  ');
 }
 await p.evaluate(s=>restore(s),raw.replace(/소득 120[^"]+/,'<img src=x>'));assert.equal(await p.locator('img').count(),0);
 await p.setViewportSize({width:1366,height:768});await p.goto(goto(path.join(root,'engel-curve.html')));
 for(let i=0;i<4;i++){
 await p.selectOption('#model',{index:i});
 for(let j=0;j<7;j++){await click('#steps button:nth-child('+(j+1)+')');assert.equal(await p.locator('svg circle').count(),3*Math.min(j,3))}
 const points=await p.evaluate(()=>Array.from({length:121},(_,i)=>optimum(60+i)));
 for(const {x,y,M,ex,ey} of points){
 const demand=m=>{let l=0,h=m/2;const u=a=>{const c=m/2-a;return [Math.sqrt(a*c),-12*Math.exp(-a/12)+.25*Math.log1p(4*c),Math.log(a)+Math.exp(c/28),Math.sqrt(a)*c/(96-c)][i]};
 for(let n=0;n<70;n++){let a=(2*l+h)/3,b=(l+2*h)/3;if(u(a)<u(b))l=a;else h=b}return (l+h)/2};
 assert(Math.abs(demand(M)-x)<.0001&&Math.abs(x+y-M/2)<1e-8);
 const dx=(demand(M+.05)-demand(M-.05))/.1;
 assert(Math.abs(dx*M/x-ex)<.01&&Math.abs((.5-dx)*M/y-ey)<.01);
 }
 }
 await p.check('#elastic');await click('[data-m="120"]');assert.match(await read('#xpEta'),/전환점/);
 assert.match(await read('#xpEta'),/원점 연결선/);assert.match(await read('#xpEta'),/0\.00/);
 for(const [model,x,y] of [[1,'+0.61','+2.46'],[2,'−2.47','+1.23']]){
 await p.selectOption('#model',{index:model});await click('#steps button:nth-child(3)');assert((await read('#xpEta')).includes(x));assert((await read('#ypEta')).includes(y));
 }
 await p.selectOption('#model',{index:3});
 await click('#play');await p.waitForFunction(()=>+document.querySelector('#income').value>60);await click('#play');
 const m=await p.inputValue('#income');await p.waitForTimeout(200);assert.equal(await p.inputValue('#income'),m);await click('#play');
 await p.waitForFunction(m=>+document.querySelector('#income').value>m,+m);await click('[data-ui=reset]');assert.equal(await p.inputValue('#income'),'60');
 assert.deepEqual(errors,[]);console.log('PASS');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
