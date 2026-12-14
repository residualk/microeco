"""Independent browser-output numerical checks, phase 1.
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
    loc.fill(str(value))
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
        browser.close()
finally:
    server.shutdown()
    (OUT/"model-report.json").write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding="utf-8")
    print(json.dumps(results,ensure_ascii=False,indent=2))
    failed = sum(r["status"]=="fail" for r in results)
    print(f"MODEL QA: {len(results)} cases, {failed} failed.")
raise SystemExit(bool(failed))
