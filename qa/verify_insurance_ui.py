"""Insurance-specific layout probes; screenshots are evidence, not visual certification."""
import functools, http.server, json, pathlib, threading
from playwright.sync_api import sync_playwright

ROOT=pathlib.Path(__file__).resolve().parents[1]
OUT=ROOT/"qa-results"/"insurance-ui"
OUT.mkdir(parents=True,exist_ok=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
server=http.server.ThreadingHTTPServer(("127.0.0.1",0),functools.partial(Quiet,directory=str(ROOT)))
threading.Thread(target=server.serve_forever,daemon=True).start()
url=f"http://127.0.0.1:{server.server_address[1]}"
tabs=["utility","optimal","risk","market","exit","welfare","product","moral"]
results=[]
def inspect(ctx):
    return ctx.evaluate("""()=>{
      const visible=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(e).visibility!=='hidden'};
      return {width:document.documentElement.scrollWidth,viewport:innerWidth,
        height:document.documentElement.scrollHeight,bodyHeight:document.body.getBoundingClientRect().height,
        charts:[...document.querySelectorAll('#result svg')].filter(visible).length,
        controls:[...document.querySelectorAll('.controls input,.controls select')].filter(visible).length,
        detailText:document.querySelector('#result').innerText.length,
        compact:document.body.classList.contains('compact')};
    }""")
try:
    with sync_playwright() as p:
        browser=p.chromium.launch(headless=True,args=["--no-sandbox"])
        for label,width,height,embed in [("pc1366",1366,768,False),("pc1440",1440,900,False),("mobile390",390,844,False),("iframe760",760,900,True)]:
            page=browser.new_page(viewport={"width":width,"height":height})
            errors=[]
            page.on("pageerror",lambda e:errors.append(str(e)))
            if embed:
                page.goto(url+"/insurance-market.html#legacy")
                page.set_content("""<style>body{margin:0}iframe{display:block;width:100%;border:0}</style><script>
                  window.heights=[];window.addEventListener('message',e=>{
                    const f=document.querySelector('iframe');
                    if(f&&e.source===f.contentWindow&&e.origin===location.origin&&e.data?.type==='econviz-height'&&Number.isFinite(e.data.h)&&e.data.h>0){
                      heights.push(e.data.h);f.style.height=e.data.h+'px';
                    }
                  });</script><iframe src="/insurance-market.html#legacy" style="height:800px"></iframe>""")
                ctx=page.frame_locator("iframe")
                ctx.locator("#module h2").wait_for()
                # FrameLocator exposes locators; use the actual Frame for evaluate.
                ctx=page.frames[-1]
            else:
                page.goto(url+"/insurance-market.html#legacy")
                ctx=page
            for tab in tabs:
                result={"viewport":label,"module":tab,"flags":[]}
                try:
                    ctx.locator(f'[data-tab="{tab}"]').click()
                    for mode in ["compact","detail"]:
                        if (ctx.locator("#compactToggle").get_attribute("aria-pressed")=="true") != (mode=="compact"):
                            ctx.locator("#compactToggle").click()
                        if embed:
                            ctx.evaluate("()=>parent.postMessage({type:'qa-probe'},'*')")
                            page.evaluate("()=>document.querySelector('iframe').contentWindow.postMessage({type:'econviz-ping'},location.origin)")
                            page.wait_for_timeout(250)
                        s=inspect(ctx)
                        result[mode]=s
                        assert s["compact"]==(mode=="compact"),s
                        assert s["charts"]>0 and s["controls"]>0,s
                        if s["width"]>s["viewport"]+3: result["flags"].append(mode+":horizontal_overflow")
                        if embed:
                            heights=page.evaluate("()=>window.heights.slice(-8)")
                            result[mode]["heightMessages"]=heights
                            if not heights or abs(heights[-1]-s["bodyHeight"])>5: result["flags"].append(mode+":height_message")
                            if mode=="compact" and heights and heights[-1]>850: result["flags"].append("compact:above_provisional_target")
                        page.screenshot(path=str(OUT/f"{label}-{tab}-{mode}.png"),full_page=True,animations="disabled")
                    ctx.locator("#compactToggle").click()
                    after=inspect(ctx)
                    if after["detailText"]!=result["compact"]["detailText"]:result["flags"].append("compact_roundtrip_text")
                    result["status"]="pass"
                except Exception as e:
                    result.update(status="fail",error=str(e))
                results.append(result)
            results.append({"viewport":label,"case":"page errors","status":"fail" if errors else "pass","errors":errors})
            page.close()
        browser.close()
finally:
    server.shutdown()
    (OUT/"report.json").write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding="utf-8")
    print(json.dumps(results,ensure_ascii=False,indent=2))
failed=sum(r["status"]=="fail" for r in results)
flags=sum(len(r.get("flags",[])) for r in results)
print(f"INSURANCE UI: {len(results)} cases, {failed} failed, {flags} review flags.")
raise SystemExit(bool(failed) or len(results)!=36)
