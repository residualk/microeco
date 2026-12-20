"""Browser smoke tests for the compact UI branch. Run from repository root.
Requires Python playwright and Chromium: python -m pip install playwright;
python -m playwright install chromium; python qa/verify_ui.py
"""
import json, pathlib, re, subprocess, threading, http.server, socketserver
from playwright.sync_api import sync_playwright
from scope import selected_topics, report_dir
ROOT=pathlib.Path.cwd()
OUT=report_dir(ROOT); OUT.mkdir(parents=True,exist_ok=True)
files=[p for p in sorted(ROOT.glob("*.html")) if p.name not in {"index.html","insurance-market.html"}]+list(ROOT.glob("templates/*-template.html"))
topics=selected_topics(ROOT)
if topics is not None:
    files=[p for p in files if p.parent==ROOT and p.stem in topics]
    if {p.stem for p in files} != topics-{"insurance-market"} or not files:
        raise SystemExit("Invalid or empty UI selection")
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

# Diagnostic probes: a matching button label alone does not establish content restoration.
def snapshot(context):
    return context.evaluate("""()=>{
        const root=document.documentElement;
        const visible=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none'};
        const selector=e=>e.id?'#'+e.id:e.tagName.toLowerCase()+'.'+[...e.classList].slice(0,2).join('.');
        const els=[...document.querySelectorAll('body *')].filter(e=>!e.closest('svg,math,script,style')&&visible(e));
        const clipped=[],scrollable=[];
        for(const e of els){
            if(e.clientHeight<20||e.clientWidth<20)continue;
            const s=getComputedStyle(e),dy=e.scrollHeight-e.clientHeight,dx=e.scrollWidth-e.clientWidth;
            // A scaled child may have large untransformed scroll dimensions even when fully visible.
            if(e.id==='fit'||e.id==='hold'){
                const child=e.querySelector(':scope > #root, :scope > #stage')||e.firstElementChild;
                if(child&&getComputedStyle(child).transform!=='none'){
                    const a=e.getBoundingClientRect(),b=child.getBoundingClientRect();
                    const visualDx=Math.max(0,a.left-b.left,b.right-a.right),visualDy=Math.max(0,a.top-b.top,b.bottom-a.bottom);
                    if(visualDx>4||visualDy>4)clipped.push({element:selector(e),dy:Math.round(visualDy),dx:Math.round(visualDx),measurement:'transformed-bounds'});
                    continue;
                }
            }
            if(dy>4&&['hidden','clip'].includes(s.overflowY)||dx>4&&['hidden','clip'].includes(s.overflowX))clipped.push({element:selector(e),dy,dx});
            if(dy>4&&['auto','scroll'].includes(s.overflowY)||dx>4&&['auto','scroll'].includes(s.overflowX))scrollable.push({element:selector(e),dy,dx});
        }
        const graphs=[...document.querySelectorAll('svg,canvas')].filter(e=>visible(e)&&!e.closest('.katex')&&e.getBoundingClientRect().width>100).map(e=>({width:Math.round(e.getBoundingClientRect().width),height:Math.round(e.getBoundingClientRect().height)}));
        return {mode:[...root.classList].sort().join(' '),visible_text:document.body.innerText.length,body_height:Math.ceil(document.body.getBoundingClientRect().height),document_height:root.scrollHeight,document_width:root.scrollWidth,viewport_height:innerHeight,viewport_width:innerWidth,controls:[...document.querySelectorAll('button,input,select')].filter(visible).length,graphs,clipped:clipped.slice(0,20),scrollable:scrollable.slice(0,20)};
    }""")

def probe_modes(context, page, row, stem, suffix, embedded=False):
    button=context.locator('#compact-toggle,button[data-ui=detail]').first
    before=snapshot(context)
    row["compact"]=before
    if embedded:
        row["compact_messages"]=page.evaluate("window.msg.slice()")
    page.screenshot(path=str(OUT/(stem+"-"+suffix+"-compact.png")),full_page=True,timeout=15000)
    if not button.count():
        row["mode_cycle"]="missing"
        return
    label=button.inner_text()
    button.click()
    page.wait_for_timeout(550)
    detail=snapshot(context)
    row["detail"]=detail
    if stem in ("giffen-good","inferior-good"):row["detail_layout"]=consumer_layout(context)
    changed=button.inner_text()!=label and detail["mode"]!=before["mode"]
    if embedded:
        row["detail_messages"]=page.evaluate("window.msg.slice()")
    page.screenshot(path=str(OUT/(stem+"-"+suffix+"-detail.png")),full_page=True,timeout=15000)
    button.click()
    page.wait_for_timeout(550)
    after=snapshot(context)
    row["restored"]=after
    row["mode_cycle"]="pass" if changed and button.inner_text()==label and after["mode"]==before["mode"] else "fail"
    row["content_delta"]=detail["visible_text"]-before["visible_text"]
    row["controls_delta"]=detail["controls"]-before["controls"]
    if embedded:
        row["restored_messages"]=page.evaluate("window.msg.slice()")
        row["frame_document_overflow"]=max(0,after["document_height"]-after["viewport_height"])
        row["frame_horizontal_overflow"]=max(0,after["document_width"]-after["viewport_width"])
    # These are diagnostic warnings, not universal pass/fail rules:
    # some pages legitimately use scrollable panels or have identical text in both modes.
    row["review_flags"]=[]
    if detail["clipped"]:row["review_flags"].append("detail_overflow_hidden")
    if after["clipped"]:row["review_flags"].append("compact_overflow_hidden")
    if row["content_delta"]<0:row["review_flags"].append("detail_less_visible_text")
    if after["visible_text"]!=before["visible_text"]:row["review_flags"].append("text_not_restored_exactly")
    if embedded:
        if row["frame_document_overflow"]>3:row["review_flags"].append("iframe_vertical_overflow")
        if row["frame_horizontal_overflow"]>3:row["review_flags"].append("iframe_horizontal_overflow")
        messages=row["restored_messages"]
        if messages and messages[-1]>850:row["review_flags"].append("iframe_above_provisional_target")
        if detail["body_height"]>before["body_height"]+3 and len(row["detail_messages"])<=len(row["compact_messages"]):row["review_flags"].append("detail_height_message_missing")



def utility_tabs(context,page,stem,suffix):
    basic=context.locator(".us-basic")
    assert basic.count()==1
    basic.locator('[data-step="4"]').click()
    assert context.get_by_test_id("us-drop").count()==3
    page.wait_for_timeout(150)
    state=snapshot(context)
    assert state["document_width"]<=state["viewport_width"]+3
    page.screenshot(path=str(OUT/(stem+"-"+suffix+"-derivation.png")),full_page=True)
    for i in range(3):
        context.locator(".s-mbtn").nth(i).click()
        assert context.locator(".us-basic").count()==0
        assert context.locator(".s-main svg").count()==2
        assert float(context.locator(".s-ctrl input[type=range]").input_value())==0
        page.wait_for_timeout(100)
        state=snapshot(context)
        assert state["document_width"]<=state["viewport_width"]+3
        page.screenshot(path=str(OUT/(stem+"-"+suffix+"-map"+str(i)+".png")),full_page=True)
    context.locator(".us-basic-tab").click()
    assert basic.get_attribute("data-stage")=="0"
    return "pass"

def template_controls(page,stem):
    micro=stem.startswith("microeco")
    default=60 if micro else 25
    r=page.locator("#range");v=page.locator("#value")
    def check(n):
        assert float(r.input_value())==n and float(v.input_value())==n
        expected=n/2 if micro else 20/n**.5
        assert abs(float(page.locator("#kpi2").inner_text())-expected)<=.00501
    page.locator('[data-ui="reset"]').click();check(default)
    v.fill("80");v.press("Tab");check(80)
    r.focus();r.press("ArrowLeft");check(79)
    v.fill("");v.press("Tab");check(79)
    v.fill("999");v.press("Tab");check(100)
    d=page.locator(".lab-details");b=page.locator('[data-ui="detail"]')
    assert not d.evaluate("e=>e.open")
    b.click();assert d.evaluate("e=>e.open")
    b.click();assert not d.evaluate("e=>e.open")
    d.locator("summary").click();b.click();b.click();assert d.evaluate("e=>e.open")
    d.locator("summary").click()
    large=page.locator('[data-ui="large"]')
    old=page.evaluate("getComputedStyle(document.documentElement).fontSize")
    large.click();assert page.evaluate("getComputedStyle(document.documentElement).fontSize")!=old
    large.click();assert page.evaluate("getComputedStyle(document.documentElement).fontSize")==old
    page.locator('[data-ui="reset"]').click();check(default)
    return "pass"

def consumer_layout(context):
    boxes=context.evaluate("""()=>['.controls','.diagram','.compare'].map(sel=>{
      const {left,right,top,bottom}=document.querySelector(sel).getBoundingClientRect();
      return {left,right,top,bottom};
    })""")
    controls,chart,compare=boxes
    assert controls["right"]<=chart["left"]+1 or controls["bottom"]<=chart["top"]+1,boxes
    if context.evaluate("document.querySelector('#root').clientWidth>1080"):
        assert controls["right"]<=chart["left"]+1 and chart["right"]<=compare["left"]+1,boxes
    else:
        assert chart["bottom"]<=compare["top"]+1,boxes
    return boxes

def consumer_steps(context,page,stem,suffix):
    context.get_by_role("button",name="가격 하락",exact=True).click()
    graph=context.locator(".diagram svg")
    for step in ["①","②","③"]:
        context.get_by_role("button",name=re.compile("^"+step)).click()
        page.wait_for_timeout(620)
    assert context.locator(".bundle").count()==3
    assert graph.locator("circle").count()==(3 if stem=="giffen-good" else 4)
    measures=context.evaluate("""()=>{
      const svg=document.querySelector('.diagram svg');
      const pts=[...svg.querySelectorAll('circle')].filter(e=>Number(e.getAttribute('cx'))>52).map(e=>e.getBoundingClientRect().x).sort((a,b)=>a-b);
      return {gap:Math.min(pts[1]-pts[0],pts[2]-pts[1]),width:document.documentElement.scrollWidth-innerWidth,
        height:document.documentElement.scrollHeight, bottom:svg.getBoundingClientRect().bottom};
    }""")
    assert measures["width"]<=3 and measures["gap"]>10,measures
    measures["layout"]=consumer_layout(context)
    page.screenshot(path=str(OUT/(stem+"-"+suffix+"-decomposition.png")),full_page=True)
    return measures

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
                if f.stem=="price-consumption":
                    page.click("#all")
                    for k in [1,2,0]:
                        page.select_option("#model",index=k)
                        page.wait_for_timeout(120)
                        xy,xp,yp=[page.locator("#"+name+" circle").nth(1).bounding_box() for name in ("xy","xp","yp")]
                        assert abs(xy["x"]-xp["x"])<1
                        if w>700:assert abs(xp["y"]-yp["y"])<1
                        if w==1366:page.screenshot(path=str(OUT/f"pcc-{k}.png"),full_page=True)
                    page.click("[data-ui=reset]")
                row["range"]=first_range(page)
                row["toggle"]=toggle(page)
                if w in (1366,390):
                    probe_modes(page,page,row,f.stem,str(w))
                if f.stem in ("utility-surface","production-surface"):row["utility_tabs"]=utility_tabs(page,page,f.stem,str(w))
                if f.stem in ("giffen-good","inferior-good"):row["decomposition"]=consumer_steps(page,page,f.stem,str(w))
                if f.stem.endswith("-template"):row["template_controls"]=template_controls(page,f.stem)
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
            probe_modes(frame,page,row,f.stem,"iframe-760",embedded=True)
            if f.stem in ("giffen-good","inferior-good"):row["decomposition"]=consumer_steps(frame,page,f.stem,"iframe-760")
            if f.stem in ("utility-surface","production-surface"):row["utility_tabs"]=utility_tabs(frame,page,f.stem,"iframe-760")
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
    if r.get("errors") or r.get("exception") or r.get("toggle") in ("fail","missing") or r.get("mode_cycle") in ("fail","missing") or r.get("controls",1)==0 or (r["viewport"]=="iframe-760" and not r.get("height_messages")):
        fail.append(r)
    elif r["viewport"]!="iframe-760" and r.get("width",0)>int(r["viewport"].split("x")[0])+3:
        fail.append(r)
desktop_overflow=[r for r in results if r["viewport"] in ("1366x768","1440x900") and r.get("height",0)>r.get("viewport_height",0)+3]
print("DESKTOP_OVERFLOW:",json.dumps([{"file":r["file"],"viewport":r["viewport"],"height":r["height"]} for r in desktop_overflow],ensure_ascii=False))
review=[{"file":r["file"],"viewport":r["viewport"],"flags":r["review_flags"]} for r in results if r.get("review_flags")]
print("REVIEW_FLAGS:",json.dumps(review,ensure_ascii=False))
print(f"SMOKE: {len(results)} cases, {len(fail)} flagged; {len(desktop_overflow)} desktop layouts exceed viewport. Visual review and model-specific numerical checks still required.")
raise SystemExit(bool(fail) or len(results)!=4*len(files) or not results)
