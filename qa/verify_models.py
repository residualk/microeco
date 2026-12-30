"""Independent browser-output numerical checks, phases 1–4.
Run from repository root after installing Playwright Chromium.
Expected values are computed in Python, not imported from the page's model.
"""
import functools
import http.server
import json
import math
import pathlib
import re
import threading
from playwright.sync_api import sync_playwright
from scope import selected_topics, report_dir

ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = report_dir(ROOT)
OUT.mkdir(parents=True,exist_ok=True)
topics=selected_topics(ROOT)
expected_files={p.name for p in ROOT.glob("*.html") if p.name not in {"index.html","insurance-market.html"}}
if topics is not None:
    expected_files={name for name in expected_files if pathlib.Path(name).stem in topics}
if not expected_files:
    raise SystemExit("Empty model selection")
def wanted(file):
    return file in expected_files
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass
server = http.server.ThreadingHTTPServer(
    ("127.0.0.1", 0), functools.partial(Quiet, directory=str(ROOT)))
threading.Thread(target=server.serve_forever, daemon=True).start()
URL = f"http://127.0.0.1:{server.server_address[1]}"
results = []

def check(file, case, fn):
    row = {"file": file, "case": case}
    try:
        row["observations"] = fn()
        row["status"] = "pass"
    except Exception as exc:
        row.update(status="fail", error=str(exc))
    results.append(row)

def close(actual, expected, decimals, label):
    assert math.isfinite(actual), f"{label}: non-finite output {actual}"
    assert abs(actual-expected) <= 0.5*10**(-decimals)+1e-8, (
        f"{label}: displayed {actual}, expected {expected:.9f}")

def load(browser, file):
    page = browser.new_page(viewport={"width": 1366, "height": 768})
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.goto(URL+"/"+file, wait_until="domcontentloaded", timeout=20000)
    if file=="short-run-cost.html":
        page.locator("#srMode").click()
    if file in ("utility-surface.html", "production-surface.html"):
        page.locator(".us-basic").wait_for()
    else:
        page.locator("#root input[type=range]").first.wait_for()
    page.locator("#compact-toggle").click()
    page.wait_for_timeout(150)
    return page, errors

def set_range(loc, value):
    loc.fill(format(value, "g"))
    assert abs(float(loc.input_value())-value) < 1e-8, "range input rejected value"

def cobb_case(page, params):
    alpha,beta,w,r,A = params
    ranges = page.locator(".rtw-params-grid input[type=range]")
    assert ranges.count() == 5, "unexpected parameter controls"
    for i,v in enumerate(params):
        set_range(ranges.nth(i), v)
    page.wait_for_timeout(150)
    rows = page.locator("table tbody tr")
    assert rows.count() == 5, "unexpected output rows"
    obs = []
    # Cost shares from the Lagrange conditions:
    # wL/C=alpha/(alpha+beta), rK/C=beta/(alpha+beta).
    share = alpha/(alpha+beta)
    for i,q in enumerate([.5,1,1.5,2,2.5]):
        vals = [float(t.strip()) for t in rows.nth(i).locator("td").all_inner_texts()]
        assert len(vals) == 5, "unexpected output columns"
        C = (q/(A*(share/w)**alpha*((1-share)/r)**beta))**(1/(alpha+beta))
        L = share*C/w
        K = (1-share)*C/r
        expected = [q,L,K,K/L,C]
        for name,actual,want,d in zip(["Q","L*","K*","K*/L*","C*"],vals,expected,[1,3,3,3,3]):
            close(actual,want,d,name)
        obs.append({"Q":q,"displayed":vals,"expected":expected})
    return {"parameters":params,"rows":obs}


def utility_source_sync(file="utility-surface.html"):
    marker="/* Basic principle and four-tab shell."
    def shared(path):
        content=(ROOT/path).read_text(encoding="utf-8")
        start=content.index(marker)
        end=content.index("\n}",start)+2
        return content[start:end]
    assert shared("src/"+file.replace(".html",".jsx"))==shared(file)
    return {"shared_source_matches_bundle":True}

def utility_basic_case(page, level, preset):
    page.locator(".us-basic-tab").click()
    basic=page.locator(".us-basic")
    assert basic.get_attribute("data-stage")=="0"
    assert page.get_by_test_id("us-top-point").count()==0
    assert page.get_by_test_id("us-2d-curve").count()==0
    basic.locator('[data-step="1"]').click()
    assert page.get_by_test_id("us-top-point").count()==3
    assert page.get_by_test_id("us-plane").count()==0
    assert page.get_by_test_id("us-intersection").count()==1
    basic.locator('[data-step="2"]').click()
    assert page.get_by_test_id("us-plane").count()==1
    assert page.get_by_test_id("us-intersection").count()==1
    assert page.get_by_test_id("us-2d-curve").count()==0
    basic.locator('[data-step="3"]').click()
    assert page.get_by_test_id("us-drop").count()==3
    assert page.get_by_test_id("us-2d-point").count()==3
    assert page.get_by_test_id("us-floor-curve").count()==1
    basic.locator('[data-step="4"]').click()
    set_range(page.locator("#us-level"),level)
    for _ in range(preset):
        page.get_by_role("button",name="다른 세 조합",exact=True).click()
    assert int(basic.get_attribute("data-level"))==level
    rows=basic.locator("tbody tr").all()
    assert len(rows)==3
    pairs=[]
    for row in rows:
        x,y,u=(float(row.get_attribute("data-"+k)) for k in ("x","y","u"))
        assert 0<x<=8 and 0<y<=8
        assert math.isclose(x*y,(level/4)**2,rel_tol=1e-12)
        assert math.isclose(4*math.sqrt(x*y),u,rel_tol=1e-12)
        assert math.isclose(u,level,rel_tol=1e-12)
        pairs.append((x,y))
    assert len(set(pairs))==3
    if preset==0:
        assert pairs==[(level/8,level/2),(level/4,level/4),(level/2,level/8)]
    # Independent coordinate test on every point sampled in the projected curve.
    path=page.get_by_test_id("us-2d-curve").get_attribute("d")
    samples=re.findall(r"[ML]([0-9.]+),([0-9.]+)",path)
    assert len(samples)==161
    for px,py in samples:
        x=(float(px)-42)/39
        y=(337-float(py))/39
        assert abs(x*y-(level/4)**2)<.003
    # Each vertical segment must connect the actual top and floor markers.
    drops=page.get_by_test_id("us-drop").all()
    top=page.get_by_test_id("us-top-point").all()
    projected=page.get_by_test_id("us-2d-point").all()
    for (x,y),drop,marker,point in zip(pairs,drops,top,projected):
        x1,y1,x2,y2=(float(drop.get_attribute(k)) for k in ("x1","y1","x2","y2"))
        assert abs(x1-x2)<1e-9 and y2>y1
        circ=marker.locator("circle")
        assert abs(float(circ.get_attribute("cx"))-x1)<1e-9
        assert abs(float(circ.get_attribute("cy"))-y1)<1e-9
        floor=drop.locator("..").locator("circle")
        assert abs(float(floor.get_attribute("cx"))-x2)<1e-9
        assert abs(float(floor.get_attribute("cy"))-y2)<1e-9
        p2=point.locator("circle")
        assert abs(float(p2.get_attribute("cx"))-(42+39*x))<1e-9
        assert abs(float(p2.get_attribute("cy"))-(337-39*y))<1e-9
    page.get_by_role("button",name="초기화",exact=True).click()
    assert basic.get_attribute("data-stage")=="0"
    assert basic.get_attribute("data-level")=="8"
    assert basic.get_attribute("data-preset")=="0"
    return {"level":level,"preset":preset,"pairs":pairs,"steps":True,"reset":True}

def utility_auto_case(page):
    page.locator(".us-basic-tab").click()
    page.get_by_role("button",name="전체 과정 자동 재생",exact=True).click()
    page.locator('.us-basic[data-stage="4"]').wait_for(timeout=10000)
    page.get_by_role("button",name="전체 과정 자동 재생",exact=True).wait_for()
    page.locator(".s-mbtn").nth(0).click()
    assert page.locator(".us-basic").count()==0
    assert float(page.locator(".s-ctrl input[type=range]").input_value())==0
    page.locator(".us-basic-tab").click()
    assert page.locator('.us-basic[data-stage="0"]').count()==1
    return {"autoplay":True,"tab_reset":True}

def surface_case(page, file, mode, h, A, level):
    page.locator(".s-mbtn").nth(mode).click()
    slider = page.locator(".s-ctrl input[type=range]")
    assert float(slider.input_value()) == 0, "mode switch must reset level"
    before = page.locator(".s-main svg path").evaluate_all("(els)=>els.map(e=>e.getAttribute('d'))")
    set_range(slider,level)
    page.wait_for_timeout(120)
    text = page.locator(".s-cards").inner_text()
    product = re.search(r"(?:LK|xy)\s*=\s*(\d+(?:\.\d+)?)",text)
    pair = re.search(r"(?:L\s*=\s*K|x\s*=\s*y)\s*=\s*(\d+(?:\.\d+)?)",text)
    assert product and pair, f"missing numerical explanation: {text}"
    expected = (level/A)**(2/h)
    close(float(product.group(1)),expected,2,"input product")
    close(float(pair.group(1)),math.sqrt(expected),2,"diagonal intersection")
    after = page.locator(".s-main svg path").evaluate_all("(els)=>els.map(e=>e.getAttribute('d'))")
    assert after != before, "SVG paths did not change with level"
    page.get_by_role("button",name="＋1 단위",exact=True).click()
    assert float(slider.input_value()) == min(float(slider.get_attribute("max")),math.floor(level)+1), "+1 control failed"
    page.get_by_role("button",name="초기화",exact=True).click()
    assert float(slider.input_value()) == 0, "reset failed"
    return {"h":h,"A":A,"level":level,"product_displayed":float(product.group(1)),
            "product_expected":expected,"diagonal_displayed":float(pair.group(1)),
            "diagonal_expected":math.sqrt(expected),"graph_changed":True,"reset":True}


def read_rows(table):
    return [r.locator("td").all_inner_texts() for r in table.locator("tbody tr").all()]

def bisect_increasing(fn, target):
    lo,hi=0.,1.
    while fn(hi)<target:
        hi*=2
        assert hi<1e12,"cannot bracket solution"
    for _ in range(100):
        mid=(lo+hi)/2
        if fn(mid)<target:lo=mid
        else:hi=mid
    return (lo+hi)/2

def homothetic_case(page,mode,params):
    page.locator(".rtw-gfn-grid button").nth(mode).click()
    alpha,beta,w,r,A=params
    ranges=page.locator(".rtw-param-grid input[type=range]")
    assert ranges.count()==5
    if mode==1:
        set_range(page.locator("#root input[type=range]").first,.25)
    for i,v in enumerate(params):set_range(ranges.nth(i),v)
    tables=page.locator(".rtw-cmp-grid table")
    assert tables.count()==2
    levels=[[.4,.8,1.2,1.6,2],[.5,1,1.5,2,2.5],[.5,1,1.5,2,2.5],[.2,.35,.5,.65,.78]][mode]
    transform=[math.log1p,lambda u:u+.25*u*u,lambda u:u**(1/3)+u,lambda u:u/(1+u)][mode]
    obs=[]
    for j in range(2):
        rows=read_rows(tables.nth(j))
        assert len(rows)==len(levels)
        for row,q in zip(rows,levels):
            u=q if j==0 else bisect_increasing(transform,q)
            share=alpha/(alpha+beta)
            cost=(u/(A*(share/w)**alpha*((1-share)/r)**beta))**(1/(alpha+beta))
            expected=[q,share*cost/w,(1-share)*cost/r]
            actual=list(map(float,row))
            for name,x,y,d in zip(["Q","L","K"],actual,expected,[2,3,3]):
                close(x,y,d,name)
            obs.append({"table":j,"displayed":actual,"expected":expected})
    return {"mode":mode,"parameters":params,"rows":obs}

def nonhomothetic_case(page,mode):
    name=["비대칭 멱함수형","트랜스로그형","스톤-게리형"][mode]
    page.get_by_role("button",name=re.compile(name)).click()
    ranges=page.locator("#root input[type=range]")
    w,r=2.,2. if mode==1 else 3.
    set_range(ranges.nth(0),w)
    set_range(ranges.nth(1),r)
    rows=read_rows(page.locator("#root table").first)
    levels=[[.8,1.4,2,2.8,3.6],[.5,1,1.8,2.8,4],[.5,1.2,2.2,3.5,5]][mode]
    assert len(rows)==len(levels)
    obs=[]
    for row,q in zip(rows,levels):
        if mode==0:
            a,b=.7,.35
            def inputs(lam):
                return ((lam*a/w)**(1/(1-a)),(lam*b/r)**(1/(1-b)))
            lam=bisect_increasing(lambda x:inputs(x)[0]**a+inputs(x)[1]**b,q)
            L,K=inputs(lam)
        elif mode==1:
            # Symmetric stationary point on positive marginal product branch.
            L=K=math.exp(2*math.log(q)/(.8+math.sqrt(.8**2+.6*math.log(q))))
        else:
            cost=2*q*math.sqrt(w*r)
            L=.5+cost/(2*w)
            K=.4+cost/(2*r)
        if max(L,K)>=8 or min(L,K)<=.01:
            obs.append({"Q":q,"status":"outside plotted domain","expected":[L,K],"displayed":row})
            continue
        actual=list(map(float,row[:5]))
        expected=[q,L,K,K/L,w*L+r*K]
        for label,x,y,d in zip(["Q","L","K","K/L","C"],actual,expected,[2,3,3,3,2]):
            close(x,y,d,label)
        obs.append({"Q":q,"displayed":actual,"expected":expected})
    assert any(isinstance(x.get("displayed"),list) and "status" not in x for x in obs),"no in-domain results"
    return {"mode":name,"rows":obs}

def firm_case(page):
    observed=page.evaluate("""()=>{
      const {solve,prices}=window.firmModel;
      return [...prices,...Array.from({length:121},(_,i)=>i/2),13.33332,13.33334].map(p=>{
        const {opts,max,low,high}=solve(p);
        return [p,opts.map(r=>r.Q),max,low&&low.Q,high&&high.Q]
      })
    }""")
    grid=[]
    for j in range(20001):
        t=j/20000
        grid.append((6*t+26*t**2-35*t**3+14*t**4,100+10*(30*t-71*t**2+120*t**3-84*t**4+32*t**5)))
    for p,opts,profit,low,high in observed:
        top,q=max((p*x-c,x) for x,c in grid)
        assert abs(top-profit)<1e-5,(p,profit,top)
        assert min(abs(q-x) for x in opts)<.001,(q,opts)
        if abs(p-40/3)<1e-10:
            assert len(opts)==2 and abs(opts[1]-6)<1e-7 and opts[0]==0
        else:
            assert len(opts)==1 and ((p<40/3)==(opts[0]==0))
    assert abs(observed[0][3]-2.2473)<.0001 and abs(observed[0][4]-4.7606)<.0001
    assert abs(observed[3][2])<1e-8 and abs(observed[2][2]+55.32)<.01
    for k in range(4):
        page.locator('nav button').nth(k).click()
        page.locator('#choices button').nth([0,4,2,1][k]).click()
        if k==0:
            page.locator('#lower').click()
            assert '2.25' in page.locator('#facts').inner_text()
            page.locator('#upper').click()
            assert '-118.18' in page.locator('#facts').inner_text()
            page.locator('#best').click()
            assert '0.00' in page.locator('#facts').inner_text()
        if k==1:assert page.locator('figure').last.locator('svg g rect').count()==1
        if k==2:assert '-55.32' in page.locator('#result').inner_text()
        if k in (2,3):
            page.locator('#choices button').nth(2).click()
            for ps,profit_on in [(False,False),(False,True),(True,False),(True,True)]:
                page.locator('#showPS').set_checked(ps)
                page.locator('#showProfit').set_checked(profit_on)
                assert page.locator('rect[data-area="ps"]').count()==int(ps)
                assert page.locator('rect[data-area="profit"]').count()==int(profit_on)
            if k==3:page.locator('#choices button').nth(1).click()
        if k==3:
            page.locator('#record').click()
            page.locator('#series').click()
            page.locator('#show').check()
            assert page.locator('#history button').count()==6
            assert '0.00 또는 6.00' in page.locator('#result').inner_text()
            for j, expected_ps in enumerate([0,0,44.67886,100,165.65706,302.72849]):
                page.locator('#choices button').nth(j).click()
                areas=page.evaluate("""() => {
                    const r=document.querySelector('rect[data-area="ps"]');
                    const p=[...(document.querySelector('polygon[data-area="ps"]')?.points||[])];
                    const scale=11*64/(430*360);
                    const sum=p.reduce((s,a,i)=>{
                        const b=p[(i+1)%p.length];
                        return s+a.x*b.y-a.y*b.x;
                    },0);
                    return [r?r.width.baseVal.value*r.height.baseVal.value*scale:0,Math.abs(sum)*scale/2];
                }""")
                assert all(abs(x-expected_ps)<.005 for x in areas), (j,areas)
            assert page.locator('polygon[data-area="ps"]').count()==1
            page.locator('#choices button').nth(1).click()
        for w,h in [(1366,768),(1440,900),(390,844),(760,850)]:
            page.set_viewport_size({'width':w,'height':h})
            page.wait_for_timeout(90)
            bounds=page.evaluate('[document.body.scrollWidth,document.body.offsetHeight]')
            assert bounds[0]<=w+3,(k,w,bounds)
            if w>=1366:assert bounds[1]<=h+3,(k,w,bounds)
            if w in (1366,390):page.screenshot(path=str(OUT/f'firm-{k+1}-{w}.png'),full_page=True)
        page.set_viewport_size({'width':1366,'height':768})
    page.locator('#clear').click()
    assert not page.locator('#history button').count()
    page.locator('[data-ui=reset]').click()
    assert page.locator('#price').input_value()=='10'
    page.locator('#trial').click()
    page.locator('#choices button').nth(2).click()
    page.locator('#qn').fill('6')
    page.locator('#qn').press('Enter')
    for i in range(3):
        page.locator('nav button').nth(i).click()
        assert page.locator('#qn').input_value()=='6'
        assert page.locator('#solution').is_hidden()
        assert '7.27' not in page.locator('body').inner_text()
        assert '40.00' in page.locator('#result').inner_text()
    page.locator('#answer').click()
    assert '7.27' in page.locator('#result').inner_text()
    page.locator('#keep').click()
    page.locator('nav button').nth(3).click()
    assert '7.27' in page.locator('#history').inner_text()
    page.locator('nav button').nth(1).click()
    page.locator('#choices button').nth(1).click()
    assert page.locator('#qn').input_value()=='6'
    assert page.locator('#keep').is_hidden()
    page.locator('#answer').click()
    assert '0.00 또는 6.00' in page.locator('#result').inner_text()
    page.locator('[data-ui=reset]').click()
    assert page.locator('#best').is_visible()
    return {'prices':len(observed),'layouts':16,'presets':observed[:6]}


def production_cost_case(page):
    # Independently expand the labor polynomial and use central differences.
    def labor(t):return 30*t-71*t**2+120*t**3-84*t**4+32*t**5
    def output(t):return 6*t+26*t**2-35*t**3+14*t**4
    observed=page.evaluate("""() => [5,10,15].flatMap(w=>[0,100,200].map(f=>{
      const {point,extrema}=window.shortRunModel;
      return {w,f,points:Array.from({length:101},(_,j)=>point(j/100,w,f)),
              marks:extrema(w,f).map(t=>point(t,w,f))};
    }))""")
    for row in observed:
        w,f=row['w'],row['f']
        for j,p in enumerate(row['points']):
            t=j/100
            h=1e-5
            q,l=output(t),labor(t)
            mp=(output(t+h)-output(t-h))/(labor(t+h)-labor(t-h))
            assert mp>0
            expected=dict(L=l,Q=q,TVC=w*l,TC=f+w*l,MP=mp,MC=w/mp)
            if j:expected.update(AP=q/l,AVC=w*l/q,ATC=(w*l+f)/q,AFC=f/q)
            else:assert all(p[key] is None for key in ('AP','AVC','ATC','AFC'))
            for key,val in expected.items():
                assert abs(p[key]-val)<1e-5,(j,key,p[key],val)
        i,c,d=row['marks']
        assert abs(i['Q']-3.41880569)<1e-6 and abs(c['Q']-6)<1e-8
        assert abs(c['L']-8)<1e-8 and abs(c['MP']-c['AP'])<1e-9
        assert abs(c['MC']-c['AVC'])<1e-8 and abs(d['MC']-d['ATC'])<1e-8
        for p,key in [(i,'MC'),(c,'AVC'),(d,'ATC')]:
            assert p[key]<=min(r[key] for r in row['points'][1:])+1e-8
    page.locator('#compact-toggle').click()
    page.locator('#srC').click()
    assert 'L 8.00'  in page.locator('#srRead').inner_text()
    for j in range(5):
        page.locator(f'#sr [data-step="{j}"]').click()
        assert page.locator('#sr svg:visible').count()==2
        assert 'Q 6.00' in page.locator('#srRead').inner_text()
        for width,height in [(1366,768),(1440,900),(390,844),(760,850)]:
            page.set_viewport_size({'width':width,'height':height})
            page.wait_for_timeout(80)
            bounds=page.locator('#sr').evaluate('e=>[e.scrollWidth,e.clientWidth,e.offsetHeight+document.querySelector("#compact-toolbar").offsetHeight]')
            assert bounds[0]<=bounds[1]+3,(j,width,bounds)
            if width>=1366:assert bounds[2]<=height+3,(j,width,bounds)
            if width in (1366,390):
                page.screenshot(path=str(OUT/f'short-run-{j+1}-{width}.png'),full_page=True)
        page.set_viewport_size({'width':1366,'height':768})
        if j==3:
            for key in ('AVC','ATC','AFC','전체'):
                page.locator(f'#sr [data-avg="{key}"]').click()
    page.locator('#srD').click()
    assert 'Q 8.08' in page.locator('#srRead').inner_text()
    page.locator('#srC').click()
    page.locator('#srBase').check()
    set_range(page.locator('#slideF'),150)
    assert '38.33' in page.locator('#sr figcaption').last.inner_text()
    set_range(page.locator('#slideW'),15)
    assert 'MC 20.00' in page.locator('#srRead').inner_text()
    page.locator('#srPlay').click()
    page.wait_for_timeout(200)
    page.locator('#srReset').click()
    assert not page.locator('#srBase').is_checked()
    assert page.locator('#slideW').input_value()=='10'
    page.locator('#compact-toggle').click()
    return {'points':909,'stages':5,'layouts':20}


def short_cost_case(page,params,mode,targets=(2,5,8)):
    FC,A,B,C=params
    page.locator(".rtw-tabs button").nth(mode).click()
    ranges=page.locator("#root input[type=range]")
    for i,v in enumerate(params):set_range(ranges.nth(i),v)
    svg=page.locator('.rtw-main-grid svg[viewBox="0 0 500 290"]').first
    svg.scroll_into_view_if_needed()
    box=svg.bounding_box()
    assert box,"missing graph"
    obs=[]
    for target in targets:
        svg.hover(position={"x":box["width"]*(54+418*target/11)/500,"y":box["height"]*.5})
        page.wait_for_timeout(100)
        def val(label):
            loc=page.locator("#root span").filter(has_text=re.compile("^"+re.escape(label)+"$"))
            assert loc.count(),f"missing label {label}; page text: {page.locator(chr(35)+chr(114)+chr(111)+chr(111)+chr(116)).inner_text()[-1000:]}"
            values=loc.evaluate_all(r"(els)=>els.map(e=>e.nextElementSibling?.textContent).filter(t=>t&&/^[-+]?\d+(\.\d+)?$/.test(t))")
            assert values,f"missing numeric result for {label}"
            return float(values[0])
        q=val("Q")
        # Pointer coordinates are rounded to device pixels.
        assert abs(q-target)<=.15,f"pointer Q={q}, target={target}"
        vc=A*q**3-B*q*q+C*q
        mc=3*A*q*q-2*B*q+C
        expected={"TC":FC+vc,"ATC":(FC+vc)/q,"AVC":vc/q}
        expected.update({"AFC":FC/q} if mode==1 else {"MC":mc})
        actual={k:val(k) for k in expected}
        for k in expected:close(actual[k],expected[k],1 if k=="TC" else 2,k)
        obs.append({"Q":q,"displayed":actual,"expected":expected})
    return {"parameters":params,"mode":mode,"rows":obs}

def long_cost_case(page):
    page.locator(".lac-tab").nth(1).click()
    page.get_by_role("button",name=re.compile("LAC 그리기")).click()
    page.get_by_role("button",name=re.compile("일시정지")).click()
    svg=page.locator('#root svg[viewBox="0 0 860 400"]')
    assert svg.count()==1,"unexpected envelope graph count"
    svg.scroll_into_view_if_needed()
    box=svg.bounding_box()
    assert box,"missing envelope graph"
    obs=[]
    for target in [4,6,9]:
        svg.hover(position={"x":box["width"]*(70+746*target/12)/860,"y":box["height"]*.5})
        page.wait_for_timeout(100)
        match=re.search(r"Q=(\d+(?:\.\d+)?):\s*LAC=(\d+(?:\.\d+)?)",page.locator("#root").inner_text())
        assert match,"missing LAC hover output"
        q,actual=map(float,match.groups())
        assert abs(q-target)<=.15,f"pointer Q={q}, target={target}"
        expected=min(.03*(q-center)**2+.14*(k-4)**2+1.5 for k,center in [(1,7),(3,11.5),(6,18)])
        close(actual,expected,3,"lower envelope")
        obs.append({"Q":q,"displayed":actual,"expected":expected})
    return {"selected_K":[1,3,6],"rows":obs}

def phase2(browser):
    file="expansion-path-homothetic.html"
    if wanted(file):
        page,errors=load(browser,file)
        for mode in range(4):
            for params in [(.5,.5,2,3,1),(.4,.6,3,2,1.5)]:
                check(file,f"transform {mode}, {params}",lambda mode=mode,params=params:homothetic_case(page,mode,params))
        check(file,"browser errors",lambda:assert_no_errors(errors))
        page.close()
    file="expansion-path-nonhomothetic.html"
    if wanted(file):
        page,errors=load(browser,file)
        for mode in range(3):
            check(file,f"nonhomothetic model {mode}",lambda mode=mode:nonhomothetic_case(page,mode))
        check(file,"browser errors",lambda:assert_no_errors(errors))
        page.close()
    file="short-run-cost.html"
    if wanted(file):
        page,errors=load(browser,file)
        page.locator('#srMode').click()
        check(file,"production and cost identities",lambda:production_cost_case(page))
        page.locator('#srMode').click()
        for params in [(100,1,9,30),(80,1.5,6,40)]:
            for mode in [1,2]:
                check(file,f"cost mode {mode}, {params}",lambda mode=mode,params=params:short_cost_case(page,params,mode))
        check(file,"browser errors",lambda:assert_no_errors(errors))
        page.close()
    file="long-run-cost.html"
    if wanted(file):
        page=browser.new_page(viewport={"width":1366,"height":768})
        errors=[]
        page.on("pageerror",lambda exc:errors.append(str(exc)))
        page.goto(URL+"/"+file,wait_until="domcontentloaded")
        page.locator(".lac-tab").first.wait_for()
        page.locator("#compact-toggle").click()
        check(file,"discrete SAC envelope",lambda:long_cost_case(page))
        check(file,"browser errors",lambda:assert_no_errors(errors))
        page.close()


def cost_boundary_case(page):
    ranges=page.locator("#root input[type=range]")
    page.locator(".rtw-tabs button").nth(2).click()
    # Start from a fresh default state; move C to its admissible minimum.
    set_range(ranges.nth(0),100)
    set_range(ranges.nth(3),27)
    def state():
        values=[float(ranges.nth(i).input_value()) for i in range(4)]
        _,a,b,c=values
        assert c+1e-9>=b*b/(3*a),f"inadmissible state {values}"
        return values
    assert state()==[100,1,9,27]
    assert float(ranges.nth(1).get_attribute("min"))==1
    assert float(ranges.nth(2).get_attribute("max"))==9
    assert float(ranges.nth(3).get_attribute("min"))==27
    obs=short_cost_case(page,(100,1,9,27),2,targets=[2,3,5,8])
    zero=obs["rows"][1]
    assert zero["Q"]==3 and zero["displayed"]["MC"]==0
    transitions=[]
    # Real keyboard interaction at the linked slider bounds.
    for index,key in [(1,"Home"),(2,"End"),(3,"Home"),(3,"End"),(1,"Home"),(2,"End"),(2,"Home"),(3,"Home"),(1,"End")]:
        loc=ranges.nth(index)
        loc.focus()
        loc.press(key)
        page.wait_for_timeout(80)
        transitions.append({"control":index,"key":key,"values":state()})
    return {"boundary_outputs":obs,"transitions":transitions}

def choose_steps(page,steps):
    for step in steps:
        page.get_by_role("button",name=re.compile("^"+step)).click()
        page.wait_for_timeout(900)

def read_effects(page):
    result={}
    for label,key in [("대체효과 SE","SE"),("소득효과 IE","IE"),("가격효과 PE","PE")]:
        loc=page.get_by_text(label,exact=True)
        assert loc.count()==1,f"missing or ambiguous {label}"
        val=loc.evaluate(r"""e=>{let t=e.parentElement.innerText;return t.match(/[-+]?\d+(?:\.\d+)?/)?.[0]}""")
        assert val is not None,f"missing value for {label}"
        result[key]=float(val)
    return result

def compare_effects(actual,expected):
    for k,v in expected.items():close(actual[k],v,3,k)
    return {"displayed":actual,"expected":expected}

def giffen_case(page,params):
    b,M,px,py,pnew=params
    ranges=page.locator("#root input[type=range]")
    for i,v in enumerate(params):set_range(ranges.nth(i),v)
    page.get_by_role("button",name="처음 단계",exact=True).click()
    def u(x,y):return y-b*math.exp((8.4-1.2*x-y)/b)
    def marshall(p):
        x=golden_max(lambda t:u(t,(M-p*t)/py),0,M/p)
        return x,(M-p*x)/py
    x1,y1=marshall(px)
    x3,y3=marshall(pnew)
    target=u(x1,y1)
    def ordinate(x):
        lo,hi=0,30
        for _ in range(65):
            mid=(lo+hi)/2
            if u(x,mid)<target:lo=mid
            else:hi=mid
        return hi
    def cost(x):return pnew*x+py*ordinate(x)
    x2=golden_max(lambda t:-cost(t),0,cost(x1)/pnew)
    choose_steps(page,["①","②","③"])
    obs=compare_effects(read_effects(page),{"SE":x2-x1,"IE":x3-x2,"PE":x3-x1})
    rows=page.locator(".bundle")
    assert rows.count()==3
    for i,(x,y,m) in enumerate([(x1,y1,M),(x2,ordinate(x2),cost(x2)),(x3,y3,M)]):
        row=rows.nth(i)
        close(float(row.locator("strong").inner_text()),x,3,"x")
        for key,v in zip(["x","y","income"],[x,y,m]):
            assert abs(float(row.get_attribute("data-"+key))-v)<2e-5
    slope=(marshall(px+.001)[0]-marshall(px-.001)[0])/.002
    observed=float(page.locator(".model-result").inner_text().split("=")[-1])
    assert abs(observed-slope)<.001
    if px!=pnew:
        page.get_by_role("button",name="수요곡선",exact=True).click()
        assert page.locator("[data-demand]").is_visible()
        page.get_by_role("button",name="소비묶음",exact=True).click()
    return {"parameters":params,"x1":x1,"x2":x2,"x3":x3,"price_derivative":slope,**obs}

def golden_max(fn,lo,hi):
    # Numerical optimization of a concave objective on a closed interval.
    for _ in range(100):
        a=lo+(hi-lo)/3
        b=hi-(hi-lo)/3
        if fn(a)<fn(b):lo=a
        else:hi=b
    return (lo+hi)/2

def inferior_case(page,params):
    B,M,px,py,pnew=params
    ranges=page.locator("#root input[type=range]")
    for i,v in enumerate(params):set_range(ranges.nth(i),v)
    assert B*py/2<M<B*py
    def marshall(p):
        # Optimize directly on the budget without using the analytical demand.
        def utility(y):return math.sqrt(max(0,(M-py*y)/p))/(B-y)
        y=golden_max(utility,0,M/py)
        return (M-py*y)/p,y
    x1,y1=marshall(px)
    x3,y3=marshall(pnew)
    U=math.sqrt(x1)/(B-y1)
    # The old indifference curve has y = B - sqrt(x)/U.
    def cost(x):return pnew*x+py*(B-math.sqrt(x)/U)
    x2=golden_max(lambda x:-cost(x),0,(U*B)**2)
    y2=B-math.sqrt(x2)/U
    choose_steps(page,["①","②","③"])
    obs=compare_effects(read_effects(page),{"SE":x2-x1,"IE":x3-x2,"PE":x3-x1})
    bundles=[[x1,y1],[x2,y2],[x3,y3]]
    rows=page.locator(".bundle")
    assert rows.count()==3
    for i,(x,y) in enumerate(bundles):
        row=rows.nth(i)
        close(float(row.locator("strong").inner_text()),x,3,"x")
        assert abs(float(row.get_attribute("data-y"))-y)<2e-5
        assert abs(float(row.get_attribute("data-income"))-[M,cost(x2),M][i])<2e-5
    assert page.locator('[data-layer="ic"] path').count()==(1 if px==pnew else 2)
    assert page.locator("svg circle title").count()==(2 if px==pnew else 4)
    assert ("보상 모서리해" in page.locator("#root").inner_text())==(y2<1e-5)
    return {"parameters":params,"bundles":bundles,"cost":cost(x2),**obs}

def inferior_controls(page,giffen=False):
    ranges=page.locator("#root input[type=range]")
    def preset(label):
        page.get_by_role("button",name=label,exact=True).click()
    def amounts(*values):
        assert [float(s) for s in page.locator(".bundle strong").all_inner_texts()]==list(values)
    def layers(b,c):
        for k,on in [("budget",b),("ic",c)]:
            assert page.locator(".layer."+k).get_attribute("aria-pressed")==str(on).lower()
            assert page.locator(f'[data-layer="{k}"]').count()==int(on)
    preset("소득 증가")
    amounts(4,2)
    assert "소득확장경로" not in page.locator("#root").inner_text()
    preset("현재 소득을 기준으로 저장")
    val=page.locator(".value").nth(1)
    val.fill("30")
    val.press("Enter")
    amounts(2,4)
    val.fill("999")
    val.press("Tab")
    assert val.input_value()=="30"
    for k,b,c in [("ic",1,0),("budget",0,0),("ic",0,1),("budget",1,1)]:
        page.locator(".layer."+k).press("Enter")
        layers(bool(b),bool(c))
        amounts(2,4)
    if giffen:
        for name,x2,x3 in [("가격 하락",4.537,3.468),("하락 확대",4.794,3.326),("가격 상승",3.238,5.064)]:
            preset(name)
            amounts(4)
            choose_steps(page,["①","②","③"])
            amounts(4,x2,x3)
            preset("처음 단계")
            amounts(4)
        preset("↺ 초기화")
        layers(True,True)
        assert [float(ranges.nth(i).input_value()) for i in range(5)]==[.54,30,3,5,2]
        return {"presets":4,"layer_combinations":4,"reset":True}
    for name,x2,x3 in [("가격 하락",9,6),("가격 상승",1,2)]:
        preset(name)
        amounts(4)
        choose_steps(page,["①","②","③"])
        amounts(4,x2,x3)
        compare_effects(read_effects(page),{"SE":x2-4,"IE":x3-x2,"PE":x3-4})
        preset("처음 단계")
        amounts(4)
    for m in [21,42,48]:
        set_range(ranges.nth(1),m)
        assert page.get_by_text("분석 범위 밖:",exact=False).is_visible()
        assert page.locator(".bundle").count()==0
        assert page.get_by_role("button",name=re.compile("^①")).is_disabled()
    preset("가격 상승")
    page.locator(".layer.ic").click()
    page.get_by_role("button",name=re.compile("^①")).click()
    page.get_by_role("button",name=re.compile("초기화")).click()
    page.wait_for_timeout(650)
    layers(True,True)
    amounts(4)
    assert [float(ranges.nth(i).input_value()) for i in range(5)]==[7,30,3,6,2]
    assert page.get_by_role("button",name=re.compile("^②")).is_disabled()
    return {"presets":3,"layer_combinations":4,"bounds":3,"reset":True}

def hicks_slutsky_case(page,params):
    M,px,py,alpha,beta,ratio=params
    ranges=page.locator("#root input[type=range]")
    for i,v in enumerate(params):set_range(ranges.nth(i),v)
    pnew=px*ratio
    share=alpha/(alpha+beta)
    x1,y1=share*M/px,(1-share)*M/py
    x3=share*M/pnew
    # Expenditure function from Cobb-Douglas cost shares.
    U=x1**alpha*y1**beta
    EH=(U/((share/pnew)**alpha*((1-share)/py)**beta))**(1/(alpha+beta))
    x2=share*EH/pnew
    ES=pnew*x1+py*y1
    x4=share*ES/pnew
    expected={"SE_H":x2-x1,"IE_H":x3-x2,"SE_S":x4-x1,"IE_S":x3-x4}
    choose_steps(page,["①","②","③","④"])
    text=page.locator("#root").inner_text()
    actual={}
    for key in expected:
        m=re.search(r"\b"+key+r":\s*([-+]?\d+\.\d+)",text)
        assert m,f"missing {key}"
        actual[key]=float(m.group(1))
    obs=compare_effects(actual,expected)
    close(actual["SE_H"]+actual["IE_H"],x3-x1,2,"Hicks total")
    close(actual["SE_S"]+actual["IE_S"],x3-x1,2,"Slutsky total")
    return {"parameters":params,"PE":x3-x1,"Hicks_expenditure":EH,"Slutsky_expenditure":ES,**obs}

def invalid_recovery(page,file):
    ranges=page.locator("#root input[type=range]")
    price=ranges.nth(3)  # Pᵧ
    original=float(price.input_value())
    set_range(price,3 if file=="giffen-good.html" else 4)
    assert page.get_by_text("분석 범위 밖:",exact=False).is_visible()
    assert not page.locator(".hs-main>div").first.is_visible()
    assert page.get_by_role("button",name=re.compile("^①")).is_disabled()
    set_range(price,original)
    assert page.locator(".hs-main>div").first.is_visible()
    assert page.get_by_role("button",name=re.compile("^①")).is_enabled()
    return {"invalid_hidden":True,"recovered":True}

def phase3(browser):
    suites=[
        ("giffen-good.html",giffen_case,[(.54,30,3,5,p) for p in (2,1.5,4,3,3.1)]+[(.9,30,3,5,1),(.4,31,3,5,4)]),
        ("inferior-good.html",inferior_case,[(7,30,3,6,2),(7,30,3,6,6),(7,30,3,6,3),
          (7,30,3,6,3.1),(7,30,3,6,.5),(7,30,3,6,10),(7,22,3,6,1.5),
          (7,41,3,6,6),(6.5,27,2.5,5.5,1.7),(9,48,5,8,7.5)]),
        ("hicks-slutsky.html",hicks_slutsky_case,[(40,4,4,.4,.6,.5),(40,4,4,.4,.6,1.5),(40,4,4,.4,.6,1.)])
    ]
    for file,fn,cases in suites:
        if not wanted(file): continue
        for params in cases:
            page,errors=load(browser,file)
            def run():
                obs=fn(page,params)
                assert_no_errors(errors)
                return obs
            check(file,f"consumer choice {params}",run)
            page.close()
    for file in ["giffen-good.html","inferior-good.html"]:
        if not wanted(file): continue
        page,errors=load(browser,file)
        check(file,"presets and income comparison",lambda:inferior_controls(page,file=="giffen-good.html"))
        check(file,"invalid parameter recovery",lambda:invalid_recovery(page,file))
        check(file,"recovery browser errors",lambda:assert_no_errors(errors))
        page.close()


def open_box(browser,file):
    page=browser.new_page(viewport={"width":1366,"height":768})
    errors=[]
    page.on("pageerror",lambda exc:errors.append(str(exc)))
    page.goto(URL+"/"+file,wait_until="domcontentloaded",timeout=20000)
    page.get_by_role("button",name=re.compile("^①")).first.wait_for()
    page.locator("#compact-toggle").click()
    page.wait_for_timeout(150)
    return page,errors

def info_pair(page,label):
    loc=page.get_by_text(label,exact=True)
    assert loc.count()==1,f"ambiguous or missing {label}"
    value=loc.evaluate("e=>e.nextElementSibling.textContent")
    return [float(x) for x in re.findall(r"[-+]?\d+(?:\.\d+)?",value)]

def box_contract(a,b,x,W=20,H=20):
    # Solve equality of marginal utility/product ratios.
    p,q=a/(1-a),b/(1-b)
    return q*H*x/(p*(W-x)+q*x)

def box_trade_case(page,production):
    a,b=(.75,.25) if production else (.65,.35)
    labels=("사과생산: 노동/자본","옷생산: 노동/자본") if production else ("철수: 사과/옷","영희: 사과/옷")
    start=info_pair(page,labels[0])
    page.get_by_role("button",name=re.compile("중간 지점")).click()
    confirm=page.get_by_role("button",name=re.compile("확정 → 다음 라운드"))
    page.wait_for_timeout(2000)
    assert confirm.is_enabled(),"mutual improvement cannot be confirmed"
    x,y=info_pair(page,labels[0])
    xb,yb=info_pair(page,labels[1])
    assert abs(x+xb-20)<=.011 and abs(y+yb-20)<=.011,"resource totals"
    # Displayed x,y are rounded; bound the true contract ordinate.
    assert box_contract(a,b,x-.005)-.005<=y<=box_contract(a,b,x+.005)+.005
    def u(x,y,a):return x**a*y**(1-a)
    assert u(x,y,a)>u(*start,a)+.01
    assert u(xb,yb,b)>u(20-start[0],20-start[1],b)+.01
    confirm.click()
    page.wait_for_timeout(500)
    assert info_pair(page,"현재 라운드")==[1],"confirm must advance from round 0 to 1"
    page.get_by_role("button",name=re.compile("한 라운드 되돌리기")).click()
    assert info_pair(page,"현재 라운드")==[0],"undo must restore round 0"
    return {"initial":start,"improved":[x,y],"other":[xb,yb]}

def box_curve_case(page,production):
    a,b=(.75,.25) if production else (.65,.35)
    page.get_by_role("button",name=re.compile("^② 계약곡선")).click()
    page.get_by_role("button",name=re.compile("전체 계약곡선 보기")).click()
    loc=page.locator("#root input[type=range]")
    obs=[]
    for x in [.3,5,10,15,19.7]:
        set_range(loc,x)
        y=box_contract(a,b,x)
        expected=a/(1-a)*y/x
        txt=page.locator("#root").inner_text()
        prefix="RTS" if production else "MRS"
        names=["사과생산","옷생산"] if production else ["철수","영희"]
        actual=[]
        for name in names:
            m=re.search(prefix+r"\s*"+name+r"\s*=\s*(\d+\.\d+)",txt)
            assert m,f"missing {prefix} {name}"
            v=float(m.group(1));close(v,expected,4,name);actual.append(v)
        obs.append({"x":x,"y":y,"common_rate":expected,"displayed":actual})
    return obs

def calibration(n):
    # Legacy n measures curvature of a reference CRS frontier only.
    def kfrac(l,a):
        return (1-a)**2*l/(a*a*(1-l)+(1-a)**2*l)
    def half(a):
        lo,hi=0.,1.
        for _ in range(65):
            l=(lo+hi)/2
            if l**a*kfrac(l,a)**(1-a)<.5:lo=l
            else:hi=l
        l=(lo+hi)/2
        return (1-l)**(1-a)*(1-kfrac(l,a))**a
    target=(1-.5**n)**(1/n)
    lo,hi=.5,.995
    for _ in range(65):
        m=(lo+hi)/2
        if half(m)<target:lo=m
        else:hi=m
    alpha=(lo+hi)/2
    return alpha

def efficient_outputs(a,ces,xmax,ymax,t):
    # At labor share t, solve for capital with the common contract locus.
    k=box_contract(a,1-a,t,1,1)
    w=a*a/(a*a+(1-a)**2)
    def produce(l,k):
        unit=l*k/(w*k+(1-w)*l) if ces else l**a*k**(1-a)
        return (unit**2)**(1/3)
    return k*20,xmax*produce(t,k),ymax*produce(1-k,1-t)

def ppf_case(page,n,xmax,ymax,ces):
    controls=page.locator(".ec-body2 details input")
    for i,v in enumerate([n,xmax,ymax]):
        set_range(controls.nth(i),v)
    a=calibration(n)
    page.get_by_role("button",name="CES (σ=½)" if ces else "콥·더글라스",exact=True).click()
    def out(t): return efficient_outputs(a,ces,xmax,ymax,t)
    for t in (.25,.5,.8):
        set_range(page.locator(".ec-body2 input").first,t)
        L,K=info_pair(page,"Lx,Kx")
        X,Y=info_pair(page,"Qx,Qy")
        mrt=info_pair(page,"MRT")[0]
        k,x,y=out(t)
        _,xl,yl=out(t-.000001)
        _,xr,yr=out(t+.000001)
        for v,e,d,label in [(L,t*20,2,"Lx"),(K,k,2,"Kx"),(X,x,2,"Qx"),(Y,y,2,"Qy"),(mrt,(yl-yr)/(xr-xl),3,"MRT")]:
            close(v,e,d,label)
    # Check feasible resource-box bounds under asymmetric productivity.
    svg=page.locator("#root svg").first
    geometry=svg.evaluate("""el=>{const r=Array.from(el.querySelectorAll('rect')).find(r=>r.getAttribute('stroke-width')==='1.6');return r?{x:+r.getAttribute('x'),y:+r.getAttribute('y'),w:+r.getAttribute('width'),h:+r.getAttribute('height')}:null}""")
    assert geometry and geometry["x"]>=0 and geometry["y"]>=0 and geometry["x"]+geometry["w"]<=480 and geometry["y"]+geometry["h"]<=460, str(geometry)
    return {"n":n,"intercepts":[xmax,ymax],"factor_totals":[20,20],"ces":ces,"output":[X,Y],"MRT":mrt}

def economy_lesson(page,ces):
    page.get_by_role("button",name="초기화").click()
    def generic_goods():
        body=page.locator("#root").inner_text()
        assert "X재" in body and "Y재" in body
        assert not any(word in body for word in ("사과","옷","벌")),body
    generic_goods()
    assert page.get_by_text("Qx (X재 생산량)",exact=True).is_visible()
    assert page.get_by_text("Qy (Y재 생산량)",exact=True).is_visible()
    curves=page.locator(".ec-body2 path[visibility]")
    def revealed():
        return curves.evaluate_all("els=>els.map(e=>getComputedStyle(e).visibility==='visible')")
    assert revealed()==[True,True]
    assert page.get_by_role("button",name="콥·더글라스",exact=True).get_attribute("aria-pressed")=="true"
    locus=curves.first.get_attribute("d")
    frontier=curves.last.get_attribute("d")
    if ces:
        page.get_by_role("button",name="CES (σ=½)",exact=True).click()
        assert curves.first.get_attribute("d")==locus and curves.last.get_attribute("d")!=frontier
    page.get_by_text("기록 지우기",exact=True).click()
    assert revealed()==[False,False]
    for value in [.25,.5,.8]:
        set_range(page.locator(".ec-body2 input").first,value)
        page.get_by_role("button",name=re.compile("^현재 점 기록")).click()
    assert page.locator(".ec-body2 svg g circle").count()==6
    assert revealed()==[False,False]
    page.get_by_text("계약곡선 연결",exact=True).click()
    assert revealed()==[True,False]
    page.get_by_text("PPF 연결",exact=True).click()
    assert revealed()==[True,True]
    page.get_by_text("계약곡선 숨기기",exact=True).click()
    assert revealed()==[False,True]
    page.get_by_text("기록 지우기",exact=True).click()
    assert revealed()==[False,False]
    page.get_by_text("세 점 예시",exact=True).click()
    assert page.locator(".ec-body2 svg g circle").count()==6
    page.get_by_text("계약곡선 연결",exact=True).click()
    page.get_by_text("PPF 연결",exact=True).click()
    page.get_by_role("button",name=re.compile(r"^B ")).click()
    base=info_pair(page.locator(".panel:visible"),"Qx,Qy")
    page.get_by_role("button",name=re.compile("^② 생산량")).click()
    assert info_pair(page.locator(".panel:visible"),"Qx,Qy")==base
    generic_goods()
    page.get_by_text("교환 가능 영역",exact=True).click()
    assert page.locator("polygon").is_visible()
    page.get_by_text("계약곡선 위 C",exact=True).click()
    def values(row):
        return [float(x) for x in row.locator("td").all_text_contents()]
    initial=[values(row) for row in page.locator("tbody tr").all()]
    assert len(initial)==2 and initial[0][2]==initial[1][2]
    page.get_by_role("button",name=re.compile("^③ MRT")).click()
    assert info_pair(page.locator(".panel:visible"),"Qx,Qy")==base
    for i in (0,1):
        page.locator(".trial button").nth(i).click()
        generic_goods()
        assert page.locator(".trial th").all_inner_texts()[1:3]==["X재","Y재"]
        rows=page.locator(".trial tbody tr").all()
        assert len(rows)==2
        totals=[0.,0.]
        for j,row in enumerate(rows):
            x,y,u,v=map(float,re.findall(r"\d+\.\d+",row.inner_text()))
            w=[.65,.35][j]
            assert abs(x**w*y**(1-w)-v)<.002
            assert abs(initial[j][0]**w*initial[j][1]**(1-w)-u)<.01
            assert (v>u)==bool(i)
            totals[0]+=x
            totals[1]+=y
        assert abs(totals[0]-base[0]-(i-.5))<.007
        # Independently compute efficient output at the new X by solving for labor.
        lo,hi=0.,1.
        for _ in range(50):
            l=(lo+hi)/2
            _,x,y=efficient_outputs(.70960524261,ces,20,20,l)
            if x<totals[0]:lo=l
            else:hi=l
        assert abs(y-totals[1])<.004
    return {"production":base,"allocation":initial,"trial_outputs":totals}

def economy_convergence(page):
    page.get_by_role("button",name=re.compile("^③ MRT")).click()
    initial=info_pair(page.locator(".panel:visible"),"차이 |MRT−MRS|")[0]
    button=page.get_by_role("button",name=re.compile("자동으로 효율점 찾기"))
    if button.is_enabled():
        button.click()
        page.get_by_text("MRT ≈ MRS — 효율조건에 근접",exact=False).wait_for(timeout=35000)
        page.wait_for_timeout(500)
    X,Y=info_pair(page.locator(".panel:visible"),"Qx,Qy")
    mrt=info_pair(page.locator(".panel:visible"),"MRT")[0]
    mrs=info_pair(page.locator(".panel:visible"),"MRS(중간점)")[0]
    gap=info_pair(page.locator(".panel:visible"),"차이 |MRT−MRS|")[0]
    assert X>0 and Y>0
    assert gap<=.005*max(mrt,mrs,.1)+.001
    assert gap<=initial+.001
    # Independently find the individually rational contract interval in
    # normalized coordinates; compare its midpoint's common MRS.
    a,b=.65,.35
    u0=.30**a*.66**(1-a)
    v0=.70**b*.34**(1-b)
    def u(x):
        y=box_contract(a,b,x,1,1)
        return x**a*y**(1-a)
    def v(x):
        y=box_contract(a,b,x,1,1)
        return (1-x)**b*(1-y)**(1-b)
    def root(fn,target,increasing):
        lo,hi=0.,1.
        for _ in range(70):
            mid=(lo+hi)/2
            if (fn(mid)<target)==increasing:lo=mid
            else:hi=mid
        return (lo+hi)/2
    low,high=root(u,u0,True),root(v,v0,False)
    assert low<high
    cx=(low+high)/2
    expected=a/(1-a)*box_contract(a,b,cx,1,1)/cx*Y/X
    # Allow only display rounding of Qx, Qy and MRS.
    assert abs(mrs-expected)<=.00051+expected*(.005/max(X-.005,.001)+.005/max(Y-.005,.001)),f"MRS {mrs}, exact midpoint {expected}"
    return {"initial_gap":initial,"final_gap":gap,"output":[X,Y],"MRT":mrt,"MRS":mrs,"exact_midpoint_MRS":expected}

def insurance_contract_exploration(page):
    cases = [(w,d,p,r) for w,d in [(6400,6000),(4000,3990),(8000,1000),(8000,7990)]
             for p in (.05,.3,.5,.7,.95) for r in (.01,p,2/3,.9,.99)]
    for inv,selector in [(False,'#sqrt'),(True,'#inv')]:
        page.click(selector)
        rows=page.evaluate("""cases=>cases.map(([w,d,p,r])=>{
            const i=optimum(w,d,p,r)
            return [i,evaluateContract(w,d,p,i,r*i),[0,d/2,d].map(j=>bounds(w,d,p,j))]
        })""",cases)
        for (w,d,p,r),(i,a,limits) in zip(cases,rows):
            def ce(j,m):
                x,y=w-m,w-d+j-m
                return x*y/(p*x+(1-p)*y) if inv else ((1-p)*math.sqrt(x)+p*math.sqrt(y))**2
            assert 0<=i<=d and abs(a['ce']-ce(i,r*i))<1e-7
            assert abs(a['eu']-(-1/ce(i,r*i) if inv else math.sqrt(ce(i,r*i))))<1e-8
            assert abs(a['E']-(w-p*d+(p-r)*i))<1e-7
            assert abs(a['profit']-(r-p)*i)<1e-7
            assert a['ce']+1e-7>=max(ce(d*k/2000,r*d*k/2000) for k in range(2001))
            for j,(lo,hi) in zip((0,d/2,d),limits):
                assert abs(lo-p*j)<1e-7 and abs(ce(j,hi)-ce(0,0))<1e-7
    assert page.is_hidden('#opt') and not page.locator('#compare table').count()
    assert page.get_attribute('#D','max')=='6390'
    for key in ('W','D'):
        assert page.get_attribute('#'+key+'Bar','step')=='10'
        page.fill('#'+key,'5516')
        page.press('#'+key,'Tab')
        assert page.input_value('#'+key)=='5520'
        page.click('#localReset')
    page.click('#third')
    def choose_x(height):
        page.evaluate("""height=>{
          const svg=document.querySelector('#plane')
          const box=svg.querySelector('clipPath rect')
          const point=new DOMPoint(64+box.width.baseVal.value*4800/8500,height)
                       .matrixTransform(svg.getScreenCTM())
          for(const type of ['pointermove','click']){
            svg.dispatchEvent(new PointerEvent(type,{clientX:point.x,clientY:point.y}))
          }
        }""",height)
        return int(page.input_value('#I'))
    first=choose_x(70)
    assert abs(first-2400)<30 and choose_x(285)==first
    page.click('#localReset')
    assert page.input_value('#I')=='3000' and page.input_value('#r')=='50'

    page.click('#ceAnswer')
    assert page.evaluate("""()=>{
        const f=document.querySelector('#plane circle')
        const m=document.querySelector('#plane .star').transform.baseVal[0].matrix
        return Math.hypot(f.cx.baseVal.value-m.e,f.cy.baseVal.value-m.f)<.001
    }""")
    page.click('#third')
    page.click('#both')
    assert all(v in page.inner_text('#diff') for v in ('5,126.49','2,400'))
    page.click('#pair')
    for model,values in [('#inv',('6,000','5,126.49','4,333.33')),('#sqrt',('6,000','2,400','0'))]:
        page.click(model)
        for button,amount in zip(('fair','third','high'),values):
            page.click('#'+button)
            assert page.locator('#compare tr').nth(1).locator('td').last.inner_text()==amount
    page.click('#showCurve')
    page.click('#zoom')
    page.click('[data-ui="reset"]')
    page.click('#two')
    page.click('#none')
    page.click('#full')
    assert page.input_value('#I')=='6000' and page.input_value('#M')=='3000'
    page.click('#area')
    assert not page.locator('#certainty,#certaintyB').count()
    for key,ident,caption in [('consumer','certaintyB','CE(B)'),('current','certainty','CE(A)')]:
        page.click('#'+key)
        assert page.locator('#'+ident).get_attribute('fill')=='none'
        assert caption in page.locator('#plane').text_content()
    page.click('#reveal')
    assert '5,647.06' in page.inner_text('#limits')
    page.click('#sqrt')
    assert '3,000' in page.inner_text('#limits') and '3,900' in page.inner_text('#limits')
    for m,status in [(2999,'보험회사'),(3000,'양측'),(3300,'양측'),(3900,'양측'),(3901,'가입자')]:
        page.fill('#M',str(m))
        page.press('#M','Tab')
        assert status in page.inner_text('#verdict')
    page.click('#none')
    assert '거래 없음' in page.inner_text('#verdict')
    page.click('#localReset')
    assert page.is_visible('#trade') and page.input_value('#M')=='1500'
    assert not page.is_checked('#area') and not page.is_visible('#rangeBox')
    page.click('[data-ui="reset"]')
    assert page.input_value('#I')=='3000' and page.input_value('#r')=='50'


def cost_minimization(page):
    def tab(n):
        page.locator("nav button").nth(n-1).click()

    def set_num(key, value):
        field = page.locator("#"+key+"N")
        field.fill(str(value))
        field.press("Enter")

    def outputs():
        return page.locator("#stats b").all_text_contents()

    assert page.locator("nav button").count() == 7
    tab(3)
    for i, x in enumerate([5, 5, 5, 10, 25, 25, 20, 15]):
        page.locator(".steps button").nth(i).click()
        close(float(outputs()[1]), 4*math.sqrt(x*(60-2*x)), 3, f"stage {i}")
    page.select_option("#pair", "10")
    page.locator(".steps button").nth(3).click()
    close(float(outputs()[1]), 4*math.sqrt(11*38), 3, "narrow pair")
    tab(4)
    page.click("#try")
    page.click("#area")
    set_num("x", 3)
    set_num("y", 7)
    before = outputs()[0]
    page.click("#answer")
    assert outputs()[0] == before and "(3, 7)" in before
    for k in range(5):
        tab(4)
        page.select_option("#model", str(k))
        for w,r in [(4,2),(1,6),(6,1),(1,1)]:
            set_num("p",w)
            set_num("q",r)
            L,K,Q = map(float,page.locator("#result tr").last.locator("td").all_text_contents()[1:])
            assert abs(w*L+r*K-120) < .006, (k,w,r,L,K)
            def production(labor):
                capital = max(0,(120-w*labor)/r)
                return [4*math.sqrt(labor*capital), (math.sqrt(labor)+math.sqrt(capital))**2,
                        8*labor*capital/(labor+capital), 3*labor+capital, min(labor,capital)][k]
            assert max(production(120*i/(1000*w)) for i in range(1001)) <= Q+.00051, (k,w,r,Q)
            if k < 3:
                ratio = (w/r)**[1,2,.5][k]
                close(L,120/(w+r*ratio),3,"interior labor")
            if k == 4:
                close(K,120/(w+r),3,"kink")
        page.click("#bridge")
        assert "최소비용 120" in page.inner_text("#result")
        page.click("#along")
        assert "NaN" not in page.inner_html("#plot")
    tab(5)
    page.click("#try")
    for cash, possible in [(7.99, False), (8, True), (10, True)]:
        set_num("cash",cash)
        assert ("목표 달성 가능" in outputs()[-1]) == possible, outputs()
        assert "최소비용 8" not in page.inner_text("#result")
        page.click("#answer")
        assert "E (1, 4)" in page.inner_text("#result")
        assert float(outputs()[1]) == cash
    page.click("#along")
    page.check("#costChart")
    for x in [.5,.8,1,1.6,2,4]:
        set_num("pos",x)
        vals = outputs()
        close(float(vals[2]),4*x+4/x,3,"isoquant cost")
        page.click("#answer")
        assert outputs() == vals and page.locator("#costExtra svg").is_visible()
    tab(6)
    set_num("p",3)
    set_num("q",1)
    assert "선분 전체" in page.inner_text("#result")
    set_num("p",4)
    assert "자본만" in page.inner_text("#result")
    set_num("p",2)
    assert "노동만" in page.inner_text("#result")
    tab(7)
    assert page.locator("#traits tr").count() == 5
    page.select_option("#probe","0.25")
    page.click('#traits button[data-k="2"]')
    assert page.input_value("#model") == "2" and float(page.input_value("#y")) == 2.5
    page.click("[data-ui=reset]")
    assert page.input_value("#model") == "0"
    return {"models":5,"price_cases":20,"isoquant_points":6,"stages":8}


def utility_maximization(page):
    # Independent budget-line enumeration, including both endpoints.
    cases = [{"k":k,"p":p,"q":q,"m":m,"a":a,"b":b}
             for k in range(6) for p,q in [(1,6),(4,2),(6,1)]
             for m in (60,120,180)
             for a in ((.2,.5,.8) if k<3 else (1,32,80) if k==5 else (1,2,5))
             for b in ((1,5) if k in (3,4) else (1,))]
    actual=page.evaluate("cs=>cs.map(c=>{const e=solve(c);return [e.x,e.y,utility(c,e.x,e.y)]})",cases)
    for c,(x,y,u) in zip(cases,actual):
        k,a,b,m,p,q=(c[j] for j in ("k","a","b","m","p","q"))
        f=(lambda t,v:t**a*v**(1-a),lambda t,v:a*math.sqrt(t)+(1-a)*math.sqrt(v),
           lambda t,v:1/(a/t+(1-a)/v) if t*v else 0,lambda t,v:a*t+b*v,
           lambda t,v:min(a*t,b*v),lambda t,v:a*math.log1p(t)+v)[k]
        assert min(x,y)>=0 and abs(p*x+q*y-m)<1e-7 and abs(f(x,y)-u)<1e-7,c
        assert max(f(m*i/(2000*p),m*(2000-i)/(2000*q)) for i in range(2001))<=u+1e-7,c
    tabs=page.locator("nav button")
    assert page.evaluate("geo.X===80 && geo.Y===80 && geo.R-geo.L >= $('plot').clientWidth-61")
    tabs.nth(2).click()
    for i,(x,y) in enumerate([(5,50),(5,50),(5,50),(10,40),(25,10),(25,10),(20,20),(15,30)]):
        page.locator(".steps button").nth(i).click()
        assert page.evaluate("[s.x,s.y]")==[x,y]
        assert page.evaluate("Array.from(document.querySelectorAll('svg [stroke]')).every(el=>parseFloat(getComputedStyle(el).strokeWidth)<=2)")
        if i in (3,6):
            assert page.evaluate("""() => {
                const lines = [...document.querySelectorAll('#plot polyline')];
                const ic = lines.find(el => el.getAttribute('stroke')===moved);
                const tangent = lines.find(el => el.getAttribute('stroke')===orange);
                return moved!==orange && moved!==blue && ic && tangent &&
                    !ic.getAttribute('stroke-dasharray') && !!tangent.getAttribute('stroke-dasharray');
            }""")
    page.select_option("#pair","10")
    page.locator(".steps button").nth(3).click()
    assert page.evaluate("[s.x,s.y]")==[11,38]
    page.check("#same")
    assert page.evaluate("geo.X===geo.Y && Math.abs((geo.R-geo.L)-(geo.B-geo.T))<0.01")
    tabs.nth(5).click()
    assert page.locator("#traits tr").count()==6
    assert page.evaluate("[1,0,2].map(k=>mrs(preset(k),10,40))")==[2,4,16]
    page.select_option("#probe","1")
    page.click('#traits button[data-k="4"]')
    assert page.evaluate("[tab,s.k,s.x,s.y]")==[0,4,10,10]
    assert "미정의" in page.inner_text("#result")
    tabs.nth(3).click()
    page.click("#try")
    page.fill("#xN","13")
    page.press("#xN","Tab")
    assert "21.213" not in page.inner_text("body") and page.evaluate("s.y")==34
    page.click("#answer")
    assert "21.213" in page.inner_text("#result")
    page.click("#area")
    page.fill("#yN","60")
    page.press("#yN","Tab")
    assert "구입 불가능" in page.inner_text("#result") and "21.213" not in page.inner_text("#result")
    tabs.nth(4).click()
    page.fill("#aN","2")
    page.press("#aN","Tab")
    assert "예산선 전체" in page.inner_text("#result")
    page.click('[data-ui="reset"]')
    assert page.evaluate("[tab,s.k,s.x,s.y]")==[0,0,10,40]
    return len(cases)

def phase4(browser):
    for file,production in [("edgeworth-exchange.html",False),("edgeworth-production.html",True)]:
        if not wanted(file): continue
        page,errors=open_box(browser,file)
        check(file,"mutual improvement, feasibility and undo",lambda:box_trade_case(page,production))
        check(file,"contract curve five interior allocations",lambda:box_curve_case(page,production))
        check(file,"browser errors",lambda:assert_no_errors(errors))
        page.close()
    file="economy-wide-efficiency.html"
    if wanted(file):
        page,errors=open_box(browser,file)
        page.locator(".ec-body2 summary").click()
        for ces in (False,True):
            for n,x,y in [(n,20,20) for n in (1.15,2,3,5)]+[(1.1,30,6),(1.1,6,30),(2,30,10),(5,10,30)]:
                check(file,f"CES={ces}, n={n}, intercepts={x}/{y}",lambda:ppf_case(page,n,x,y,ces))
        for ces in (False,True):
            check(file,f"CES={ces} production, exchange, welfare",lambda:economy_lesson(page,ces))
            check(file,f"CES={ces} convergence and midpoint",lambda:economy_convergence(page))
        check(file,"browser errors",lambda:assert_no_errors(errors))
        page.close()

def assert_no_errors(errors):
    assert not errors, str(errors)
    return {"errors":errors}

def price_consumption(page):
    for k in range(3):
        page.select_option("#model",index=k)
        for m in (60,120,180):
            set_range(page.locator("#income"),m)
            for p in (1,1.75,2,3.35,4):
                set_range(page.locator("#price"),p)
                # Independent one-dimensional utility maximization on the budget.
                def utility(x):
                    y=(m-p*x)/2
                    return (math.sqrt(x)+math.sqrt(y),math.sqrt(x*y),x*y/(x+y))[k]
                lo,hi=0,m/p
                for _ in range(80):
                    a,b=(2*lo+hi)/3,(lo+2*hi)/3
                    if utility(a)<utility(b):lo=a
                    else:hi=b
                x=(lo+hi)/2
                for name,expected in (("own",x),("cross",(m-p*x)/2)):
                    value=float(page.locator("#"+name).inner_text().split()[2])
                    assert abs(value-expected)<.0051,(m,p,k,name,value,expected)
                assert abs(float(page.locator("#number").input_value())-p)<1e-8,(m,p,k)
    page.fill("#number","2.5")
    page.locator("#number").press("Tab")
    assert page.locator("#price").input_value()=="2.5"
    page.click("#past")
    assert page.locator("#xy path").count()==5, "four contours plus PCC"
    page.click("#ic")
    page.click("#budget")
    assert page.locator("#xy path").count()==1
    def counts():
        return page.evaluate("""()=>['xy','xp','yp'].map(id=>document.querySelectorAll('#'+id+' circle').length)""")
    for k in range(3):
        page.click("[data-ui=reset]")
        page.select_option("#model",index=k)
        for s,p in enumerate([4,2,1]):
            page.locator("#steps button").nth(s).click()
            assert counts()==[s+1,s,s],(k,s,counts())
            assert page.locator("#rows tr").count()==s+1
            assert page.is_disabled("#showP")== (s<2)
            assert page.is_disabled("#joinX") and page.is_disabled("#joinY")
            if s==2:page.click("#showP")
            assert page.locator("#xy path").count()==1+int(s==2)
            for name,want in [("showX",[s+1,s+1,s]),("showY",[s+1]*3)]:
                page.click("#"+name)
                assert counts()==want,(k,s,name,counts())
                assert float(page.locator("#price").input_value())==p
                if k==0:page.screenshot(path=str(OUT/f"pcc-stage-{s}-{name}.png"),full_page=True)
                assert page.locator("#"+name).evaluate("b=>getComputedStyle(b).backgroundColor")== "rgb(8, 108, 112)", name
                assert page.locator("#xp path,#yp path").count()==0
                assert page.is_enabled("#joinX")== (s==2)
                assert page.is_enabled("#joinY")== (s==2 and name=="showY")
            assert page.is_disabled("#hnext")
            if s==2:
                page.click("#joinX")
                assert page.is_disabled("#hnext")
                assert page.locator("#xp path").count()==1 and not page.locator("#yp path").count()
                page.click("#joinY")
                assert page.locator("#yp path").count()==1
            if not k and s:
                delta=page.locator("#delta").inner_text()
                assert ("X +20" if s==1 else "X +50") in delta and "Y -10" in delta,delta
        # Independent cost minimization on the initial indifference curve.
        for n in range(1,6):
            page.click("#hnext")
            assert page.locator("#xy .compensated").count()==(1 if n<3 else 2)
            assert page.locator("#xp .compensated").count()==min(2,n//2)
            assert page.locator("#xp path:not(.compensated)").count()==1+int(n==5)
            assert page.locator("#yp path").count()==1
            p=2 if n<3 else 1
            A=[(10,40),(15,30),(120/(4+2*math.sqrt(2)),60/(1+math.sqrt(2)))][k]
            assert page.locator("#price").input_value()=="1"
            assert page.is_checked("#past")
            assert page.locator("#xy path:not(.compensated)").count()>=4
            u=A[0]*A[1]/sum(A)
            def y(x):
                if k==0:return (math.sqrt(A[0])+math.sqrt(A[1])-math.sqrt(x))**2
                if k==1:return A[0]*A[1]/x
                return u*x/(x-u)
            lo,hi=(u+.001 if k==2 else .001),90
            for _ in range(75):
                a,b=(2*lo+hi)/3,(lo+2*hi)/3
                if p*a+2*y(a)<p*b+2*y(b):hi=b
                else:lo=a
            actual=list(map(float,re.findall(r"[0-9.]+",page.inner_text("#delta"))))
            for v,w in zip(actual,[lo,y(lo),p*lo+2*y(lo)],strict=True):
                assert abs(v-w)<.0051,(n,k,v,w)
            if k==0 or n==5:page.screenshot(path=str(OUT/f"pcc-hicks-{k}-{n}.png"),full_page=True)
        page.click("#backH")
        assert page.locator("#xp path:not(.compensated)").count()==1
        page.click("#exitH")
        assert not page.locator(".compensated").count()
        assert page.locator("#price").input_value()=="1"
        page.locator("#steps button").nth(1).click()
        page.click("#showY")
        assert counts()==[2,1,2]
        page.click("#showX")
        assert counts()==[2,2,2]
    page.click("#play")
    page.wait_for_function("document.querySelectorAll('#yp circle').length===1",timeout=9000)
    page.wait_for_function("document.querySelectorAll('#yp circle').length===3 && document.querySelector('#showP').getAttribute('aria-pressed')==='true' && document.querySelectorAll('#xp path,#yp path').length===2",timeout=30000)
    page.click("[data-ui=large]")
    page.screenshot(path=str(OUT/"pcc-large.png"),full_page=True)
    page.click("[data-ui=large]")
    page.click("[data-ui=reset]")
    assert page.locator("#model").evaluate("e=>e.selectedIndex")==0
    assert page.locator("#bundle").inner_text()=="A (10, 40)"
    assert counts()==[1,0,0]
    page.click("#all")
    page.click("[data-p='1']")
    assert page.locator("#bundle").inner_text()=="C (80, 20)"
    return "45 optima, toggles, stages, autoplay, reset and table"

def welfare_case(page):
    # Minimize spending along XY = U² independently by ternary search.
    def spend(price,u2):
        lo,hi=0,500
        def cost(x): return price*x+2*u2/x
        for _ in range(100):
            a,b=(2*lo+hi)/3,(lo+2*hi)/3
            if cost(a)<cost(b): hi=b
            else: lo=a
        return cost((lo+hi)/2)
    assert page.locator("label[for=pN]").inner_text().startswith("X재 최초 가격")
    assert page.locator("label[for=qN]").inner_text().startswith("X재 변경 가격")
    assert page.locator("#fixed-y-price").inner_text()=="Y재 가격 Pᵧ = 2 (고정)"
    tabs=page.locator("nav button")
    for i,label in [(1,"C ("),(2,"D (")]:
        tabs.nth(i).click()
        page.click("#next")
        assert label in page.inner_text("#out")
    tabs.nth(3).click()
    for p,q,m in [(4,2,120),(2,4,120),(2,4,90),(4,2,150),(2.5,2.5,100),(3.5,4,140)]:
        for k,val in zip("pqm",(p,q,m)):
            page.fill("#"+k+"N",str(val))
            page.press("#"+k+"N","Tab")
            assert float(page.input_value("#"+k))==val
        for key,r,old in [("cv",q,p),("ev",p,q)]:
            expected=abs(m-spend(r,m*m/(8*old)))
            close(float(page.inner_text("#"+key)),expected,2,key)
    page.click("#reverse")
    assert page.input_value("#p")=="4" and page.input_value("#q")=="3.5"
    page.click("[data-ui=reset]")
    assert page.input_value("#m")=="120" and tabs.first.get_attribute("aria-pressed")=="true"
    return "6 price pairs, expenditure minima, tangencies displayed, reversal and reset"

def welfare_practice_case(page):
    # Independent expected expenditure: first solve the tangency Y/X=price/2,
    # then impose X*Y = target utility squared. Do not call the simulator model.
    tabs=page.locator("nav button")
    page.click("[data-ui=reset]")
    pairs=[(4,2,120),(2,4,120),(2,4,90),(4,2,150),(2.5,2.5,100),(3.5,4,140)]
    scale=page.locator("#fixed-scale")
    baseline=scale.evaluate("g=>g.outerHTML")
    assert scale.locator("text").all_text_contents()==[str(x) for x in (*range(10,81,10),*range(20,121,20))]
    for p,q,m in pairs:
        tabs.nth(0).click()
        for k,val in zip("pqm",(p,q,m)):
            page.fill("#"+k+"N",str(val))
            page.press("#"+k+"N","Tab")
        for i,r,old in [(1,q,p),(2,p,q)]:
            tabs.nth(i).click()
            assert scale.evaluate("g=>g.outerHTML")==baseline
            if page.locator("#practice-toggle").get_attribute("aria-pressed")=="false":
                assert page.inner_text("#next")=="조정 예산선 보기"
                page.click("#practice-toggle")
            assert page.input_value("#trialN")==str(m)
            assert page.inner_text("#math")==""
            assert page.locator("[data-point=trial]").count()==1
            assert page.locator("#out .focus").count()==0
            u2=m*m/(8*old)
            x=math.sqrt(2*u2/r)
            y=u2/x
            target=r*x+2*y
            near=round(target,1)
            low=max(m/2,near-5)
            high=min(2*m,near+5)
            for w in [m/2,2*m,low,high,near]:
                page.fill("#trialN",str(w))
                page.press("#trialN","Tab")
                assert scale.evaluate("g=>g.outerHTML")==baseline
                close(float(page.inner_text("#trial-u")),w/math.sqrt(8*r),2,"trial utility")
                status=page.inner_text("#trial-status")
                assert ("매우 가까움" if abs(w-target)<=.1+1e-8 else "낮은 효용" if w<target else "높은 효용") in status
            page.click("#next")
            assert scale.evaluate("g=>g.outerHTML")==baseline
            assert page.locator("[data-point=trial]").count()==0
            assert ("CV" if i==1 else "EV") in page.inner_text("#out .focus")
            assert ("EV =" if i==1 else "CV =") not in page.inner_text("#math")
            shown=page.inner_text("#out .focus strong").split()[1]
            close(float(shown),abs(target-m),2,"exact adjustment")
            page.click("#trial-reset")
            assert page.input_value("#trialN")==str(m)
            assert page.inner_text("#next")=="정답 확인"
            assert page.inner_text("#math")==""
    page.locator("#trial").fill("160")
    assert page.input_value("#trialN")=="160"
    page.click("#reverse")
    assert page.input_value("#trialN")=="140"
    page.click("#practice-toggle")
    assert page.locator("#practice-controls").is_hidden()
    assert page.inner_text("#next")=="조정 예산선 보기"
    page.click("#next")
    assert "D (" in page.inner_text("#out")
    page.click("[data-ui=reset]")
    assert page.locator("#practice-toggle").is_hidden()
    return "12 CV/EV trials: utility, limits, exact amounts, answer concealment, condition and mode resets"

def engel_case(page):
    for k in range(4):
        page.select_option("#model",index=k)
        for j in range(7):
            page.locator("#steps button").nth(j).click()
            assert page.locator("svg circle").count()==3*min(j,3)
            assert page.locator('path[stroke="#08777b"]').count()==max(0,j-3)
        for income in range(60,181):
            t=income/2
            def utility(x):
                y=t-x
                return (math.sqrt(x*y),-12*math.exp(-x/12)+0.25*math.log1p(4*y),
                        math.log(x)+math.exp(y/28), math.sqrt(x)*y/(96-y))[k]
            lo,hi=0,t
            for _ in range(65):
                a,b=(2*lo+hi)/3,(lo+2*hi)/3
                if utility(a)<utility(b): lo=a
                else: hi=b
            q=page.evaluate("m=>optimum(m)",income)
            assert abs(q["x"]-(lo+hi)/2)<1e-4 and abs(q["x"]+q["y"]-t)<1e-8
            if k==1:
                assert 0<q["ex"]<1<q["ey"]
            if k==2:
                assert q["ex"]<0 and q["ey"]>1
            x_iso=page.evaluate("m=>{const q=optimum(m);return iso(q,q.y)}",income)
            assert abs(x_iso-q["x"])<1e-7
        page.click('[data-m="120"]')
        assert page.input_value("#income")=="120"
    page.check("#elastic")
    assert "전환점" in page.inner_text("#xpEta") and "사치재" in page.inner_text("#ypEta")
    assert page.locator("#xp .tangent line").last.evaluate("l=>l.y1.baseVal.value===l.y2.baseVal.value")
    assert page.inner_text("#own")=="X = 12" and "X 0 " in " ".join(page.inner_text("#delta").split())
    page.click("[data-ui=reset]")
    assert page.locator("svg circle").count()==0
    page.select_option("#model",index=3)
    page.click("#play")
    page.wait_for_function("60 < +document.querySelector('#income').value && +document.querySelector('#income').value < 120")
    page.click("#play")
    value=page.input_value("#income")
    assert 60<int(value)<120 and page.locator('path[stroke="#62aba8"]').count()==3
    page.wait_for_timeout(180)
    assert page.input_value("#income")==value
    page.click("#play")
    page.wait_for_function("document.querySelector('#income').value==='120'")
    assert page.inner_text("#own")=="X = 12"
    page.wait_for_function("+document.querySelector('#income').value>135")
    assert float(page.inner_text("#own").split()[-1])<12
    page.wait_for_function("document.querySelectorAll('path[stroke=\"#08777b\"]').length===3")
    assert page.input_value("#income")=="180"
    page.click("#play")
    page.click("[data-ui=reset]")
    assert page.input_value("#income")=="60" and page.evaluate("timer===null")
    page.check("#elastic")
    assert "① A" in page.inner_text("#xpEta")
    for k,labels in enumerate([("단위탄력적","단위탄력적"),("필요재","사치재"),
                               ("열등재","사치재"),("열등재","사치재")]):
        page.select_option("#model",index=k)
        page.click("#all")
        for axis,label in zip(("xp","yp"),labels):
            assert label in page.inner_text("#"+axis+"Eta")
            assert page.locator("#"+axis+" .tangent").count()==1
        for m in (60,120,180):
            page.click(f'[data-m="{m}"]')
            for axis in ("xp","yp"):
                ratio=page.locator("#"+axis).evaluate("""svg=>{
                    const coords=sel=>['x1','y1','x2','y2'].map(a=>+svg.querySelector(sel).getAttribute(a));
                    const [x,y,u,v]=coords('.ray line'), [a,b,c,d]=coords('.tangent line');
                    if(!(x<u && y>v))throw Error('positive income and quantity expected');
                    return ((d-b)/(c-a))/((v-y)/(u-x))
                }""")
                dq=page.evaluate("([m,key])=>(optimum(m+.001)[key]-optimum(m-.001)[key])/.002",[m,axis[0]])
                qty=page.evaluate("([m,key])=>optimum(m)[key]",[m,axis[0]])
                assert abs(ratio-dq*m/qty)<1e-6
    page.uncheck("#elastic")
    assert not page.locator(".tangent,svg .ray,.eta:visible").count()
    return "484 optima, 28 stages, turning point, continuous playback, pause, resume, elasticity and reset"

try:
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True,args=["--no-sandbox"])
        file = "expansion-path-cobb-douglas.html"
        if wanted(file):
            page, errors = load(browser,file)
            for params in [(.5,.5,2,3,1),(.3,.4,4,2,1.5),(.7,.6,1.5,4,2)]:
                check(file,f"cost minimization {params}",lambda params=params:cobb_case(page,params))
            check(file,"browser errors",lambda: assert_no_errors(errors))
            page.close()
        for file in ["production-surface.html","utility-surface.html"]:
            if not wanted(file): continue
            page, errors = load(browser,file)
            if file in ("utility-surface.html", "production-surface.html"):
                check(file,"shared source and standalone code match",lambda:utility_source_sync(file))
                for level in [4,8,12,16]:
                    for preset in range(3):
                        check(file,f"basic level={level}, preset={preset}",lambda level=level,preset=preset:utility_basic_case(page,level,preset))
                check(file,"basic autoplay and tab reset",lambda:utility_auto_case(page))
            for mode,(h,A) in enumerate([(1,4),(.6,7.5),(2,.8)]):
                for level in [4,8,12]:
                    check(file,f"h={h}, level={level}",lambda mode=mode,h=h,A=A,level=level:surface_case(page,file,mode,h,A,level))
            check(file,"browser errors",lambda: assert_no_errors(errors))
            page.close()
        file="insurance-contract-exploration.html"
        if wanted(file):
            page=browser.new_page(viewport={"width":1366,"height":768})
            errors=[]
            page.on("pageerror",lambda e:errors.append(str(e)))
            page.goto(URL+"/"+file)
            check(file,"insurance choices and acceptance",lambda:insurance_contract_exploration(page))
            check(file,"browser errors",lambda:assert_no_errors(errors))
            page.close()
        file="cost-minimization.html"
        if wanted(file):
            page=browser.new_page(viewport={"width":1366,"height":768})
            errors=[]
            page.on("pageerror",lambda e:errors.append(str(e)))
            page.goto(URL+"/"+file)
            check(file,"isoquant, tangency, boundaries and duality",lambda:cost_minimization(page))
            check(file,"browser errors",lambda:assert_no_errors(errors))
            page.close()
        file="utility-maximization.html"
        if wanted(file):
            page=browser.new_page(viewport={"width":1366,"height":768})
            errors=[]
            page.on("pageerror",lambda e:errors.append(str(e)))
            page.goto(URL+"/"+file)
            check(file,"six models and exploration",lambda:utility_maximization(page))
            check(file,"browser errors",lambda:assert_no_errors(errors))
            page.close()
        file="cv-ev.html"
        if wanted(file):
            page=browser.new_page()
            errors=[]
            page.on("pageerror",lambda e:errors.append(str(e)))
            page.goto(URL+"/"+file)
            check(file,"welfare measures",lambda:welfare_case(page))
            check(file,"optional student exploration",lambda:welfare_practice_case(page))
            check(file,"browser errors",lambda:assert_no_errors(errors))
            page.close()
        file="engel-curve.html"
        if wanted(file):
            page=browser.new_page(viewport={"width":1366,"height":768})
            errors=[]
            page.on("pageerror",lambda e:errors.append(str(e)))
            page.goto(URL+"/"+file)
            check(file,"optima and controls",lambda:engel_case(page))
            check(file,"browser errors",lambda:assert_no_errors(errors))
            page.close()
        file="price-consumption.html"
        if wanted(file):
            page=browser.new_page(viewport={"width":1366,"height":768})
            errors=[]
            page.on("pageerror",lambda e:errors.append(str(e)))
            page.goto(URL+"/"+file)
            check(file,"optima and controls",lambda:price_consumption(page))
            check(file,"browser errors",lambda:assert_no_errors(errors))
            page.close()
        file="competitive-firm.html"
        if wanted(file):
            page=browser.new_page(viewport={"width":1366,"height":768})
            errors=[]
            page.on("pageerror",lambda e:errors.append(str(e)))
            page.goto(URL+"/"+file)
            check(file,"profit and short-run supply",lambda:firm_case(page))
            check(file,"browser errors",lambda:assert_no_errors(errors))
            page.close()
        phase2(browser)
        file="short-run-cost.html"
        if wanted(file):
            page,errors=load(browser,file)
            check(file,"linked parameter boundaries",lambda:cost_boundary_case(page))
            check(file,"boundary browser errors",lambda:assert_no_errors(errors))
            page.close()
        phase3(browser)
        phase4(browser)
        browser.close()
finally:
    server.shutdown()
    (OUT/"model-report.json").write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding="utf-8")
    print(json.dumps(results,ensure_ascii=False,indent=2))
    failed = sum(r["status"]=="fail" for r in results)
    print(f"MODEL QA: {len(results)} cases, {failed} failed.")
actual_files={r["file"] for r in results}
if actual_files!=expected_files:
    print("MODEL COVERAGE MISMATCH", sorted(expected_files-actual_files), sorted(actual_files-expected_files))
raise SystemExit(bool(failed) or not results or actual_files!=expected_files)
