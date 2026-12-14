"""Independent browser-output numerical checks, phases 1 and 2.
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

ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = ROOT / "qa-results"
OUT.mkdir(exist_ok=True)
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

def short_cost_case(page,params,mode):
    FC,A,B,C=params
    page.locator(".rtw-tabs button").nth(mode).click()
    ranges=page.locator("#root input[type=range]")
    for i,v in enumerate(params):set_range(ranges.nth(i),v)
    svg=page.locator('.rtw-main-grid svg[viewBox="0 0 500 290"]').first
    svg.scroll_into_view_if_needed()
    box=svg.bounding_box()
    assert box,"missing graph"
    obs=[]
    for target in [2,5,8]:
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
    page,errors=load(browser,file)
    for mode in range(4):
        for params in [(.5,.5,2,3,1),(.4,.6,3,2,1.5)]:
            check(file,f"transform {mode}, {params}",lambda mode=mode,params=params:homothetic_case(page,mode,params))
    check(file,"browser errors",lambda:assert_no_errors(errors))
    page.close()
    file="expansion-path-nonhomothetic.html"
    page,errors=load(browser,file)
    for mode in range(3):
        check(file,f"nonhomothetic model {mode}",lambda mode=mode:nonhomothetic_case(page,mode))
    check(file,"browser errors",lambda:assert_no_errors(errors))
    page.close()
    file="short-run-cost.html"
    page,errors=load(browser,file)
    for params in [(100,1,9,30),(80,1.5,6,40)]:
        for mode in [1,2]:
            check(file,f"cost mode {mode}, {params}",lambda mode=mode,params=params:short_cost_case(page,params,mode))
    check(file,"browser errors",lambda:assert_no_errors(errors))
    page.close()
    file="long-run-cost.html"
    page=browser.new_page(viewport={"width":1366,"height":768})
    errors=[]
    page.on("pageerror",lambda exc:errors.append(str(exc)))
    page.goto(URL+"/"+file,wait_until="domcontentloaded")
    page.locator(".lac-tab").first.wait_for()
    page.locator("#compact-toggle").click()
    check(file,"discrete SAC envelope",lambda:long_cost_case(page))
    check(file,"browser errors",lambda:assert_no_errors(errors))
    page.close()

def assert_no_errors(errors):
    assert not errors, str(errors)
    return {"errors":errors}

try:
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True,args=["--no-sandbox"])
        file = "expansion-path-cobb-douglas.html"
        page, errors = load(browser,file)
        for params in [(.5,.5,2,3,1),(.3,.4,4,2,1.5),(.7,.6,1.5,4,2)]:
            check(file,f"cost minimization {params}",lambda params=params:cobb_case(page,params))
        check(file,"browser errors",lambda: assert_no_errors(errors))
        page.close()
        for file in ["production-surface.html","utility-surface.html"]:
            page, errors = load(browser,file)
            for mode,(h,A) in enumerate([(1,4),(.6,7.5),(2,.8)]):
                for level in [4,8,12]:
                    check(file,f"h={h}, level={level}",lambda mode=mode,h=h,A=A,level=level:surface_case(page,file,mode,h,A,level))
            check(file,"browser errors",lambda: assert_no_errors(errors))
            page.close()
        phase2(browser)
        browser.close()
finally:
    server.shutdown()
    (OUT/"model-report.json").write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding="utf-8")
    print(json.dumps(results,ensure_ascii=False,indent=2))
    failed = sum(r["status"]=="fail" for r in results)
    print(f"MODEL QA: {len(results)} cases, {failed} failed.")
raise SystemExit(bool(failed))
