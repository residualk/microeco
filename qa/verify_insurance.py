"""Independent browser CSV checks for the original insurance lab."""
import csv, math, json, io
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/"qa-results"
OUT.mkdir(exist_ok=True)
results=[]
def near(got,want):
    if math.isnan(want):
        assert got=="", repr(got)
    else:
        assert math.isclose(float(got),want,rel_tol=1e-8,abs_tol=2e-5),(got,want)
def ce(model,a,p,d,m,i):
    x,y=4000-m,4000-d-m+i
    if model=="sqrt": return ((1-p)*math.sqrt(x)+p*math.sqrt(y))**2
    if model=="log": return math.exp((1-p)*math.log(x)+p*math.log(y))
    if model=="linear" or a==0: return (1-p)*x+p*y
    return -math.log((1-p)*math.exp(-a*.001*x)+p*math.exp(-a*.001*y))/(a*.001)
def k_contract(model,pl,ph):
    lo,hi=0,3000
    for _ in range(80):
        mid=(lo+hi)/2
        if ce(model,2,ph,3000,pl*mid,mid)<4000-3000*ph: lo=mid
        else: hi=mid
    return (lo+hi)/2
def verify(tab,d):
    def n(key): return float(d[key])
    def check(key,v): near(d[key],v)
    if tab=="utility":
        p=n("사고확률(%)")/100; loss=n("손실")
        e=4000-p*loss; c=ce(d["효용함수"],n("ρ(×.001)"),p,loss,0,0)
        for key,v in {"E":e,"CE":c,"RP":e-c,"최대 완전보험료":4000-c}.items(): check(key,v)
    elif tab=="optimal":
        p,r,i,a=n("p")/100,n("r")/100,n("i"),n("a")
        model=d["model"]; c=lambda j:ce(model,a,p,3000,r*j,j)
        # Concave utility: maximize independently by derivative bisection.
        def marginal(y):
            if model=="sqrt": return .5/math.sqrt(y)
            if model=="log": return 1/y
            if model=="linear" or a==0: return 1
            return a*.001*math.exp(-a*.001*y)
        def der(j): return -(1-p)*r*marginal(4000-r*j)+p*(1-r)*marginal(1000+(1-r)*j)
        lo,hi=0,3000
        for _ in range(75):
            mid=(lo+hi)/2
            if der(mid)>0: lo=mid
            else: hi=mid
        best=(lo+hi)/2
        check("CE",c(i));check("E",4000-3000*p+(p-r)*i);check("최적 CE",c(best))
        assert abs(c(n("최적 보험금"))-c(best))<2e-5
    elif tab=="risk":
        N,p,r,loss=n("가구 수"),n("사고확률 %")/100,n("상관계수"),n("건당 손실 억 원")
        var=loss**2*p*(1-p)*(N+N*(N-1)*r)
        for key,v in {"총 기대손실 억 원":N*p*loss,"총손실 표준편차 억 원":math.sqrt(var),"평균손실 표준편차 억 원":math.sqrt(var)/N,"가구당 공정보험료 만 원":p*loss*10000}.items():check(key,v)
    elif tab in ("market","product"):
        product=tab=="product"
        model=d["효용함수" if product else "model"]; base=d["비교 기준" if product else "base"]
        pl,ph=(.01,.05) if product else (n("pl")/100,n("ph")/100)
        w=n("저위험자 비중 %" if product else "w");m=n("M" if product else "m");i=n("I" if product else "i")
        k=k_contract(model,pl,ph); pool=4000-3000*(w*pl+(100-w)*ph)/100
        h=4000-3000*ph
        old=[max(ce(model,2,p,3000,0,0),*( [pool] if base=="pool" else [h,ce(model,2,p,3000,pl*k,k)])) for p in (pl,ph)]
        new=[ce(model,2,p,3000,m,i) for p in (pl,ph)]
        nl=w if new[0]>old[0]+1e-8 else 0;nh=100-w if new[1]>old[1]+1e-8 else 0
        avg=i*(nl*pl+nh*ph)/(nl+nh) if nl+nh else math.nan
        profit=m-avg-(n("운영비용") if product else 0)
        for key,v in {"저위험 기존 CE":old[0],"고위험 기존 CE":old[1]}.items():check(key,v)
        if product:
            for key,v in {"저위험 신규 CE":new[0],"고위험 신규 CE":new[1],"저위험 신규 인원":nl,"고위험 신규 인원":nh,"평균 기대보험금":avg,"1인당 기대이윤":profit,"총 기대이윤":profit*(nl+nh) if nl+nh else 0}.items():check(key,v)
        else:
            for key,v in {"K 보험금":k,"K 보험료":pl*k,"신규 저위험 CE":new[0],"신규 고위험 CE":new[1],"신규 저위험 수":nl,"신규 고위험 수":nh,"가입자당 기대보험금":avg,"가입자당 기대이윤":profit}.items():check(key,v)
    elif tab=="exit":
        nl,nh,requested=n("nl"),n("nh"),n("requested")
        left=0 if d["rule"]=="mandatory" else min(nl,requested)
        rem=nl+nh-left;avg=(30*(nl-left)+150*nh)/rem
        for key,v in {"n":left,"remaining":rem,"avg":avg,"profit":n("m")-avg,"total":rem*(n("m")-avg)}.items():check(key,v)
    elif tab=="welfare":
        w=n("저위험자 비중 %");rp=n("위험프리미엄");cost=n("추가 운영비용")
        pool=(30*w+150*(100-w))/100
        for key,v in {"공동 평균 기대보험금":pool,"손익분기 보험료":pool+cost,"저위험 CE 변화":rp+30-pool-cost,"고위험 CE 변화":150-pool-cost}.items():check(key,v)
    elif tab=="moral":
        price=n("s")/100*n("mc");a,b,mc=n("a"),n("b"),n("mc")
        q=max(0,(a-price)/b);star=max(0,(a-mc)/b)
        surplus=lambda x:(a-mc)*x-b*x*x/2
        for key,v in {"price":price,"q":q,"star":star,"dwl":surplus(star)-surplus(q),"spend":mc*q,"patient":price*q,"insurer":(mc-price)*q}.items():check(key,v)

def exported(page):
    # Capture the actual Blob produced by the CSV button, independently of Chromium
    # download throttling. No application calculation functions are called.
    raw=page.evaluate("""async () => {
        const original=URL.createObjectURL;
        let blob=null;
        URL.createObjectURL=function(value){blob=value;return original.call(URL,value)};
        try {
            const linkClick=HTMLAnchorElement.prototype.click;
            HTMLAnchorElement.prototype.click=function(){
                if(!this.download) return linkClick.call(this);
            };
            try {document.getElementById('csv').click()}
            finally {HTMLAnchorElement.prototype.click=linkClick}
            if(!blob) throw Error('CSV button did not generate a Blob');
            if(!blob.type.includes('text/csv')) throw Error('Unexpected CSV MIME type');
            return await blob.text();
        } finally {URL.createObjectURL=original}
    }""")
    return dict(csv.reader(io.StringIO(raw.lstrip("\ufeff"))))

def real_download(page):
    # Fresh browser context: separately verify actual user-visible file delivery.
    with page.expect_download(timeout=15000) as download:
        page.locator("#csv").click()
    item=download.value
    assert item.suggested_filename.endswith(".csv"),item.suggested_filename
    with open(item.path(),encoding="utf-8-sig",newline="") as f:
        data=dict(csv.reader(f))
    assert data==exported(page), "Downloaded file differs from generated CSV"


with sync_playwright() as p:
    browser=p.chromium.launch(headless=True,args=["--no-sandbox"])
    page=browser.new_page(accept_downloads=True,viewport={"width":1366,"height":768})
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto((ROOT/"insurance-market.html").as_uri())
    page.get_by_role("button",name="기존 강의 49사례").click()
    tabs={"utility":5,"optimal":5,"risk":4,"market":9,"exit":6,"welfare":4,"product":12,"moral":4}
    for tab,count in tabs.items():
        page.locator(f'[data-tab="{tab}"]').click()
        assert page.locator("#compactPreset option").count()==count+1,tab
        for i in range(count):
            result={"module":tab,"preset":i}
            try:
                page.locator("#compactPreset").select_option(str(i))
                verify(tab,exported(page))
                result["status"]="pass"
            except Exception as e:
                result.update(status="fail",error=str(e))
            results.append(result)
    # Explicit boundary and interaction cases: check exported inputs, not only derived values.
    def boundary(tab, inputs, expected):
        page.locator(f'[data-tab="{tab}"]').click()
        page.locator("#reset").click()
        for key,value in inputs.items():
            el=page.locator("#"+key)
            if el.evaluate("(e)=>e.tagName")=="SELECT": el.select_option(str(value))
            else:
                el.fill(str(value))
                el.press("Tab")
        d=exported(page)
        for key,value in expected.items():
            if isinstance(value,str): assert d[key]==value,(key,d[key],value)
            else: near(d[key],value)
        verify(tab,d)

    boundaries=[
      ("utility",{"model":"linear","p":100,"d":3900},{"효용함수":"linear","사고확률(%)":100,"손실":3900,"CE":100}),
      ("optimal",{"model":"linear","p":50,"r":50},{"model":"linear","p":50,"r":50,"최적 CE":2500}),
      ("risk",{"n":1000,"p":0,"r":1},{"가구 수":1000,"사고확률 %":0,"총손실 표준편차 억 원":0}),
      ("risk",{"n":1000,"p":100,"r":1},{"사고확률 %":100,"총손실 표준편차 억 원":0}),
      ("market",{"m":800,"i":0},{"m":800,"i":0,"신규 저위험 수":0,"신규 고위험 수":0}),
      ("exit",{"nl":10,"nh":1,"n":10,"rule":"mandatory"},{"nl":10,"requested":10,"n":0,"remaining":11}),
      ("welfare",{"base":"full","w":50,"c":5},{"비교 기준":"full","위험프리미엄":0,"저위험 CE 변화":-65,"고위험 CE 변화":55}),
      ("product",{"m":180,"i":0,"w":100},{"M":180,"I":0,"저위험 신규 인원":0,"고위험 신규 인원":0,"총 기대이윤":0}),
      ("moral",{"s":100,"a":20,"mc":180},{"q":0,"star":0,"dwl":0}),
      ("moral",{"s":0,"a":20,"b":10,"mc":100},{"q":2,"star":0,"dwl":180}),
    ]
    for tab,inputs,expected in boundaries:
        result={"module":tab,"boundary":inputs}
        try:
            boundary(tab,inputs,expected)
            result["status"]="pass"
        except Exception as e: result.update(status="fail",error=str(e))
        results.append(result)
    def interaction():
        page.locator('[data-tab="risk"]').click()
        page.locator("#reset").click()
        initial=exported(page)
        page.locator("#nRange").focus()
        page.locator("#nRange").press("End")
        assert float(page.locator("#n").input_value())==1000
        near(exported(page)["가구 수"],1000)
        page.locator("#compactToggle").click()
        assert page.locator("#compactToggle").get_attribute("aria-pressed")=="false"
        near(exported(page)["가구 수"],1000)
        page.locator("#compactToggle").click()
        page.locator("#lecture").click()
        assert page.locator("body").evaluate("(e)=>e.classList.contains('lecture')")
        page.locator("#lecture").click()
        page.locator("#reset").click()
        assert exported(page)==initial
        page.locator("#student").click()
        assert not page.locator("#result").is_visible()
        page.locator("#prediction").fill("test")
        page.locator("#reveal").click()
        assert page.locator("#result").is_visible()
        assert exported(page)["예측 및 해석"]=="test"
        page.locator("#hideResult").click()
        assert not page.locator("#result").is_visible()
        page.locator("#student").click()
        assert page.locator("#result").is_visible()
    try:
        interaction()
        results.append({"case":"range, reset, compact, lecture and student modes","status":"pass"})
    except Exception as e:
        results.append({"case":"range, reset, compact, lecture and student modes","status":"fail","error":str(e)})
    # Native download is a distinct check, not a substitute for model validation.
    for tab in tabs:
        fresh=browser.new_page(accept_downloads=True,viewport={"width":1366,"height":768})
        result={"module":tab,"case":"native CSV download in fresh context"}
        try:
            fresh.goto((ROOT/"insurance-market.html").as_uri()+"#"+tab)
            real_download(fresh)
            result["status"]="pass"
        except Exception as e: result.update(status="fail",error=str(e))
        finally: fresh.close()
        results.append(result)
    # New default course: test the actual CSV, not an alternate calculation API.
    page.goto((ROOT/"insurance-market.html").as_uri())
    page.reload()
    page.set_default_timeout(5000)
    def unit(n,step=None):
        page.locator(f'[data-unit="{n}"]').click()
        if step is not None: page.locator(f'[data-step="{step}"]').click()
    def setting(key,value):
        page.locator(f'input[type=number][data-key="{key}"]').fill(str(value))
    def eq(key,value):
        near(exported(page)[key],value)
    unit(0)
    eq("기대소득 E",3400);eq("기대효용 EU",50);eq("확실성등가 CE",2500);eq("위험프리미엄 RP",900)
    setting("d",0);eq("위험프리미엄 RP",0)
    page.locator("#reset").click()
    unit(1,3)
    eq("확실성등가",2500)
    setting('dx',100)
    eq("확실성등가",2500)
    eq("건강 시 소득",2500)
    page.locator('[data-step-next]').click()
    eq("저위험 IC 기울기",-7/12)
    page.locator('[data-step-back]').click()
    eq("건강 시 소득",2500)
    unit(4,4)
    assert "가입자당 이윤" not in exported(page)
    page.locator('[data-step-next]').click()
    eq("P 잔류자당 이윤",-1920)
    page.locator('[data-follow]').click()
    assert page.locator('[data-unit="5"]').get_attribute('aria-selected')=='true'
    unit(5,3)
    page.get_by_text('K 경계 찾기',exact=True).click()
    eq("고위험 J − H",0)
    unit(6,0)
    page.get_by_text('Q 사례로',exact=True).click()
    eq("실제 이탈",80)
    eq("잔류자 평균 기대보험금",4200)
    page.locator('[data-step-next]').click()
    eq("실제 이탈",0)
    eq("잔류자 평균 기대보험금",2280)
    unit(6,2)
    assert '위험 제거' in page.locator('.graph').inner_text()
    before=exported(page)['저위험 ΔCE']
    page.locator('[data-step-next]').click()
    near(exported(page)['저위험 ΔCE'],float(before))
    page.locator('#reset').click()
    unit(1,4)
    eq("저위험 IC 기울기",-7/12);eq("고위험 IC 기울기",-3/28)
    setting("i",6000);eq("저위험 CE",3400);eq("고위험 CE",3400)
    unit(2,1);eq("최적 보험금",2400)
    setting("r",50);eq("최적 보험금",6000)
    unit(4,5);eq("가입자당 이윤",360);eq("P 잔류자당 이윤",-1920)
    unit(5,4)
    k=float(exported(page)["K 보험금"])
    near((.3*math.sqrt(6400-.3*k)+.7*math.sqrt(400+.7*k))**2,2200)
    unit(5,5);eq("가입자당 이윤",-80)
    setting("w",85);eq("가입자당 이윤",40)
    unit(6,0);eq("실제 이탈",40)
    unit(6,1);eq("실제 이탈",0)
    unit(6,2)
    eq("저위험 ΔCE",4240-(.7*math.sqrt(6400-.3*k)+.3*math.sqrt(400+.7*k))**2)
    eq("고위험 ΔCE",2040)
    unit(7);eq("가입자당 이윤",40)
    setting("c",60);eq("가입자당 이윤",-20)
    page.locator("#student").click()
    assert not page.locator(".results").count()
    page.locator("#prediction").fill("A3")
    page.locator("#show").click()
    assert exported(page)["예측 및 해석"]=="A3"
    real_download(page)
    page.locator("#student").click()
    # The comparison line differs from the no-insurance expected income.
    unit(1,1)
    setting('p',42);setting('level',-180)
    eq('B의 기대소득',3880);eq('기대소득',3700)
    page.get_by_text('B를 통과',exact=True).click()
    eq('기대소득',3880)
    page.locator('#reset').click()
    unit(2,1)
    page.locator('#reset').click()
    unit(2,1)
    assert '4,800' in page.locator('.coord-x text').all_text_contents()
    assert '1,200' in page.locator('.coord-y text').all_text_contents()
    unit(2,2)
    assert '2,400' in page.locator('.coord-x text').all_text_contents()
    assert '2,700' in page.locator('.coord-y text').all_text_contents()
    unit(6)
    page.locator('#reset').click()
    unit(6,2)
    page.get_by_text('소득 평면에서 비교',exact=True).click()
    assert '4,120' in page.locator('.coord-y text').all_text_contents()
    assert 'K' in page.locator('.graph svg text').all_text_contents()
    eq('사회보험 CE',4120)
    unit(6,3);setting('w',85);eq('사회보험 CE',4240)
    assert float(exported(page)['저위험 ΔCE'])>0
    page.locator('input[data-key=full]').check()
    eq('저위험 ΔCE',-360)
    page.locator('#reset').click()
    def pick(x,y):
        svg=page.locator('svg[data-pick]')
        svg.scroll_into_view_if_needed()
        px,py=svg.evaluate("""(el,xy)=>{
            const [a,b,w]=el.dataset.pick.split(',').map(Number)
            const z=new DOMPoint(70+430*(xy[0]-a)/w,464-430*(xy[1]-b)/w).matrixTransform(el.getScreenCTM())
            return [z.x,z.y]
        }""",[x,y])
        page.mouse.click(px,py)
    def amounts():
        return [int(page.locator(f'input[type=number][data-key="{v}"]').input_value()) for v in ('m','i')]
    unit(6);page.locator('#reset').click();unit(6,2)
    page.get_by_text('소득 평면에서 비교',exact=True).click()
    for step in (2,3):
        unit(6,step)
        baseline=exported(page)
        pick(4600,3400)
        assert abs(float(exported(page)['C 보험료'])-1800)<60
        setting('ci',4800);setting('cm',1800)
        eq('저위험 C − 사회보험',(.7*math.sqrt(4600)+.3*math.sqrt(3400))**2-4120)
        eq('고위험 C − 사회보험',(.3*math.sqrt(4600)+.7*math.sqrt(3400))**2-4120)
        page.locator('.graph').get_by_text('확대',exact=True).click()
        pick(4200,4200);eq('C 보험금',6000)
        for label in ('사회보험 CE','저위험 ΔCE','고위험 ΔCE'):
            eq(label,float(baseline[label]))
        page.get_by_text('비교계약 지우기',exact=True).click()
        assert 'C 보험료' not in exported(page)
    page.locator('#reset').click()
    for n,j in [(4,4),(4,5),(7,0),(7,1)]:
        unit(n);page.locator('#reset').click();unit(n,j)
        pick(5000,3000)
        m,i=amounts()
        assert abs(m-1400)<60 and abs(i-4000)<100,(n,j,m,i)
        eq('신규 저위험 CE',(.7*math.sqrt(6400-m)+.3*math.sqrt(400+i-m))**2)
        pick(3000,5000)
        assert amounts()==[m,i]
        assert '계약을 유지' in page.locator('[data-pick-hint]').inner_text()
        pick(4200,4200)
        assert amounts()[1]==6000
        page.locator('.graph').get_by_text('확대',exact=True).click()
        pick(4500,3900)
        m,i=amounts()
        assert abs(m-1900)<30 and abs(i-5400)<40
        setting('m',1750)
        assert amounts()==[1750,i]
        page.locator('#reset').click()
    for n,j,xs,ys in [
        (1,2,['4,900','6,400'],['3,400','1,900','400']),
        (4,4,['4,600','6,400'],['4,600','4,120','3,400','2,200','400']),
        (5,4,['6,089','6,400'],['4,600','2,200','1,127','400'])]:
        unit(n)
        page.locator('#reset').click()
        unit(n,j)
        graph=page.locator('.graph')
        assert graph.locator('.coord-x text').all_text_contents()==xs
        assert graph.locator('.coord-y text').all_text_contents()==ys
        if n==4:
            setting('w',99)
            yy=graph.locator('.coord-y text').evaluate_all("els=>els.map(el=>+el.getAttribute('y'))")
            assert all(v-u>=19 for u,v in zip(yy,yy[1:]))
        graph.get_by_text('좌표 표시',exact=True).click()
        assert not graph.locator('.coord-x,.coord-y').count()
        page.locator('#reset').click()
    for width,height in [(1366,768),(1440,900),(760,850),(390,844)]:
        page.set_viewport_size(dict(width=width,height=height))
        for n in range(9):
            unit(n)
            guide=page.locator('header a[href*="insurance-market-guide.pdf"]')
            assert guide.is_visible() and guide.get_attribute("target")=="_blank"
            base=[2,3,5,6,7,8,9,11,12][n]
            if n in (3,8): assert guide.get_attribute("href").endswith(f"#page={base}")
            for j,step in enumerate(page.locator('[data-step]').all()):
                step.click()
                pg=base+int((n==1 and j>=3) or (n==6 and j>=2))
                assert guide.get_attribute("href")==f"guides/insurance-market-guide.pdf#page={pg}"
                assert (ROOT/guide.get_attribute("href").split("#")[0]).is_file()
                assert page.locator('.graph svg').count()==1
                assert not page.locator('.graph').evaluate("e=>/NaN|Infinity/.test(e.innerHTML)")
                assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+2")
            page.screenshot(path=str(OUT/f"a3-{width}-{n}.png"))
    assert not errors,errors
    results.append({"case":"A3 course, numeric, CSV and responsive checks","status":"pass"})
    browser.close()
results.append({"case":"browser errors","status":"fail" if errors else "pass","errors":errors})
(OUT/"insurance-report.json").write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding="utf-8")
print(json.dumps(results,ensure_ascii=False,indent=2))
failed=sum(x["status"]=="fail" for x in results)
print(f"INSURANCE QA: {len(results)} cases, {failed} failed.")
raise SystemExit(bool(failed) or len(results)!=70)
