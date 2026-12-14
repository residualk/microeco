"""Independent browser CSV checks for the original insurance lab."""
import csv, math, json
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
    with page.expect_download() as download: page.locator("#csv").click()
    with open(download.value.path(),encoding="utf-8-sig",newline="") as f: return dict(csv.reader(f))

with sync_playwright() as p:
    browser=p.chromium.launch(headless=True,args=["--no-sandbox"])
    page=browser.new_page(accept_downloads=True,viewport={"width":1366,"height":768})
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto((ROOT/"insurance-market.html").as_uri())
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
    browser.close()
results.append({"case":"browser errors","status":"fail" if errors else "pass","errors":errors})
(OUT/"insurance-report.json").write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding="utf-8")
print(json.dumps(results,ensure_ascii=False,indent=2))
failed=sum(x["status"]=="fail" for x in results)
print(f"INSURANCE QA: {len(results)} cases, {failed} failed.")
raise SystemExit(bool(failed) or len(results)!=50)
