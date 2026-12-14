"""Browser smoke tests for the compact UI branch. Run from repository root.
Requires Python playwright and Chromium: python -m pip install playwright;
python -m playwright install chromium; python qa/verify_ui.py
"""
import json, pathlib, re, subprocess, threading, http.server, socketserver
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path.cwd()
OUT=ROOT/"qa-results"; OUT.mkdir(exist_ok=True)
files=[p for p in sorted(ROOT.glob("*.html")) if p.name not in {"index.html","insurance-market.html"}]+list(ROOT.glob("templates/*-template.html"))
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
server=socketserver.ThreadingTCPServer(("127.0.0.1",0),Quiet)
threading.Thread(target=server.serve_forever,daemon=True).start()
url=f"http://127.0.0.1:{server.server_address[1]}"
sizes=[(1366,768),(1440,900),(390,844)]
results=[]
def inspect(page):
    return page.evaluate("""()=>({height:document.documentElement.scrollHeight,width:document.documentElement.scrollWidth,viewport_width:innerWidth,viewport_height:innerHeight,charts:[...document.querySelectorAll('canvas,svg')].filter(e=>e.getBoundingClientRect().width>100&&e.getBoundingClientRect().height>50).length,controls:[...document.querySelectorAll('button,input,select')].filter(e=>e.getBoundingClientRect().width&&e.getBoundingClientRect().height).length})""")
def first_range(page):
    loc=page.locator('input[type=range]:visible:not([disabled])').first
    if not loc.count(): return "no range"
    old=loc.input_value()
    loc.focus();loc.press('ArrowRight');page.wait_for_timeout(80)
    if loc.input_value()==old:loc.press('ArrowLeft')
    changed=loc.input_value()!=old
    return "changed" if changed else "unchanged (inspect)"
def toggle(page):
    b=page.locator('#compact-toggle,button[data-ui=detail]').first
    if not b.count():return "missing"
    before=b.inner_text();b.click();page.wait_for_timeout(100);after=b.inner_text()
    b.click();page.wait_for_timeout(100)
    return "pass" if before!=after and b.inner_text()==before else "fail"
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True,args=['--no-sandbox'])
    for f in files:
        for w,h in sizes:
            page=browser.new_page(viewport={"width":w,"height":h},device_scale_factor=1)
            errors=[];page.on("pageerror",lambda e:errors.append(str(e)))
            row={"file":str(f.relative_to(ROOT)),"viewport":f"{w}x{h}"}
            try:
                page.goto(url+"/"+row["file"],wait_until="domcontentloaded",timeout=20000)
                page.wait_for_timeout(350)
                row.update(inspect(page))
                row["range"]=first_range(page)
                row["toggle"]=toggle(page)
                if w==1366:
                    page.screenshot(path=str(OUT/(f.stem+"-1366.png")),full_page=True,timeout=10000)
                row["errors"]=errors
            except Exception as e:row["exception"]=str(e);row["errors"]=errors
            results.append(row);page.close()
        # actual 760px iframe with height-message handshake
        page=browser.new_page(viewport={"width":900,"height":900})
        errors=[];page.on("pageerror",lambda e:errors.append(str(e)))
        row={"file":str(f.relative_to(ROOT)),"viewport":"iframe-760"}
        try:
            page.goto(url+"/",wait_until="domcontentloaded")
            page.set_content("""<script>window.msg=[];addEventListener('message',e=>{if(e.data&&e.data.type==='econviz-height'){msg.push(e.data.h);document.querySelector('iframe').style.height=e.data.h+'px'}})</script><iframe width='760' height='500' style='border:0'></iframe>""")
            page.locator("iframe").evaluate("(e,u)=>e.src=u",url+"/"+row["file"])
            page.wait_for_timeout(700)
            frame=page.frames[-1]
            frame.evaluate("parent.postMessage({type:'qa-probe'},'*')")
            row["height_messages"]=page.evaluate("window.msg")
            row["frame_controls"]=frame.locator("button:visible,input:visible").count()
            row["errors"]=errors
        except Exception as e:row["exception"]=str(e);row["errors"]=errors
        results.append(row);page.close()
    browser.close()
server.shutdown()
(OUT/"report.json").write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding="utf-8")
print(json.dumps(results,ensure_ascii=False,indent=2))
# explicit failure conditions, with page dimensions reported separately for human review
fail=[]
for r in results:
    if r.get("errors") or r.get("exception") or r.get("toggle") in ("fail","missing") or r.get("controls",1)==0 or (r["viewport"]=="iframe-760" and not r.get("height_messages")):
        fail.append(r)
    elif r["viewport"]!="iframe-760" and r.get("width",0)>int(r["viewport"].split("x")[0])+3:
        fail.append(r)
desktop_overflow=[r for r in results if r["viewport"] in ("1366x768","1440x900") and r.get("height",0)>r.get("viewport_height",0)+3]
print("DESKTOP_OVERFLOW:",json.dumps([{"file":r["file"],"viewport":r["viewport"],"height":r["height"]} for r in desktop_overflow],ensure_ascii=False))
print(f"SMOKE: {len(results)} cases, {len(fail)} flagged; {len(desktop_overflow)} desktop layouts exceed viewport. Visual review and model-specific numerical checks still required.")
raise SystemExit(bool(fail))
