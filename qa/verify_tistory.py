"""Check all lesson post generators and their real generated iframe bridge.
The public Pages origin is simulated locally; no public deployment is needed.
"""
import json, pathlib, threading, http.server, socketserver, re
from playwright.sync_api import sync_playwright
from scope import selected_topics, report_dir
ROOT=pathlib.Path.cwd()
OUT=report_dir(ROOT);OUT.mkdir(parents=True,exist_ok=True)
repo="microeco" if (ROOT/"insurance-market.html").exists() else "ecodpa"
expected={p.stem for p in ROOT.glob("*.html") if p.stem!="index"}
topics=selected_topics(ROOT)
origin="https://residualk.github.io"
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
server=socketserver.ThreadingTCPServer(("127.0.0.1",0),Quiet)
threading.Thread(target=server.serve_forever,daemon=True).start()
url=f"http://127.0.0.1:{server.server_address[1]}"
results=[]
def check(name,fn):
    try:results.append({"case":name,"status":"pass","observations":fn()})
    except Exception as e:results.append({"case":name,"status":"fail","error":str(e)})
try:
    with sync_playwright() as p:
        browser=p.chromium.launch(headless=True,args=["--no-sandbox"])
        ctx=browser.new_context(accept_downloads=True,permissions=["clipboard-read","clipboard-write"],viewport={"width":1366,"height":768})
        page=ctx.new_page();errors=[];page.on("pageerror",lambda e:errors.append(str(e)))
        page.goto(url+"/templates/tistory-posts.html")
        ids=page.evaluate("DATA.map(d=>d[0])")
        pilot=set(page.evaluate("typeof PILOT_V12==='undefined'?[]:Object.keys(PILOT_V12)"))
        manuals=page.evaluate("Object.fromEntries(Object.entries(PILOT_V12).filter(([id,p])=>p.operationGuide).map(([id,p])=>[id,{pages:p.guidePages||2,core:p.core.length,extra:p.extra.length}]))")
        def coverage():
            assert len(ids)==len(set(ids)) and set(ids)==expected,(ids,expected)
            assert page.locator("#topic option").count()==len(expected)
            assert set(manuals)==set(ids)-({"insurance-market"} if repo=="microeco" else {"causal-inference"})
            for slug,meta in manuals.items():
                pdf=ROOT/"guides"/(slug+"-guide.pdf")
                guide=ROOT/"guides"/(slug+"-guide.html")
                assert pdf.is_file() and guide.is_file(), slug
                pdf_bytes=pdf.read_bytes()
                assert pdf_bytes.startswith(b"%PDF-") and len(re.findall(rb"/Type\s*/Page\b",pdf_bytes))==meta["pages"], slug
                assert guide.read_text(encoding="utf-8").count('class="sheet"')==meta["pages"],slug
            return len(ids)
        check("all source files covered",coverage)
        snippets={}
        for i,slug in enumerate(ids):
            if topics is not None and slug not in topics: continue
            def generate():
                page.locator("#topic").select_option(str(i))
                html=page.locator("#code").input_value()
                parsed=page.evaluate("""html=>{const d=new DOMParser().parseFromString(html,'text/html');return {frameTitle:d.querySelector('iframe')?.title,duplicate:!!d.querySelector('section > h2'),headings:[...d.querySelectorAll('h3')].map(e=>e.textContent),src:d.querySelector('iframe')?.src,link:d.querySelector('a')?.href,experiments:d.querySelectorAll('ol li').length,core:d.querySelectorAll('section > article').length,answers:d.querySelectorAll('article details:not([open])').length,extra:[...d.querySelectorAll('section > details > summary')].map(e=>e.textContent),script:d.querySelectorAll('script').length,body:d.querySelector('section')?.textContent}}""",html)
                assert not parsed["duplicate"] and page.locator("#preview section > h2").count()==0
                assert parsed["frameTitle"]==page.evaluate("i=>DATA[i][1]",i)+" 시뮬레이터"
                assert page.locator("#preview").inner_text().strip().startswith(parsed["headings"][0])
                assert parsed["body"].strip().startswith(parsed["headings"][0])
                if slug=="insurance-market" and page.evaluate("typeof INSURANCE_V12!=='undefined'"):
                    assert parsed["headings"]==["핵심 질문","모듈별 강의 실험","다음 질문"]
                    mods=page.locator("#preview details.insurance-module")
                    assert mods.count()==9 and parsed["answers"]==18
                    for j in range(9):
                        m=mods.nth(j)
                        assert m.get_attribute("open") is None and m.locator("article").count()==2
                        m.locator("summary").first.click()
                        assert m.get_attribute("open") is not None
                        m.locator("article details summary").first.click()
                        assert m.locator("article details").first.get_attribute("open") is not None
                        m.locator("article details summary").first.click()
                        m.locator("summary").first.click()
                elif slug in pilot:
                    if slug in manuals:
                        meta=manuals[slug]
                        assert parsed["headings"]==["핵심 질문","강의 예제 다시 보기","자유 탐색"]
                        assert parsed["core"]==meta["core"] and parsed["answers"]==meta["core"]+meta["extra"] and parsed["extra"]==["더 살펴보기"]
                        assert f"{origin}/{repo}/guides/{slug}-guide.pdf" in html
                        assert f"PDF {meta['pages']}쪽" in html
                        assert "확인할 내용" in html and "예측</strong>" not in html
                    else:
                        assert parsed["headings"]==["핵심 질문","강의 중 핵심 실험","다음 질문"]
                        assert parsed["core"]>=2 and parsed["answers"]>=3 and parsed["extra"]==["학생 자율 실험"]
                    assert page.locator("#preview article details").first.is_visible()
                    page.locator("#preview article details summary").first.click()
                    assert page.locator("#preview article details").first.get_attribute("open") is not None
                    page.locator("#preview article details summary").first.click()
                else:
                    assert parsed["headings"]==["학습 목표","조작 방법","추천 실험","복습 질문"]
                assert parsed["src"]==parsed["link"]==f"{origin}/{repo}/{slug}.html"
                assert (parsed["answers"] if slug=="insurance-market" and parsed["answers"] else parsed["core"] if slug in pilot else parsed["experiments"])>=2 and parsed["script"]==1 and len(parsed["body"])>100
                assert not errors,errors
                snippets[slug]=html
                return {"experiments":parsed["experiments"],"url":parsed["src"]}
            check("generate "+slug,generate)
        def clipboard():
            page.locator("#copy").click()
            page.wait_for_function("document.getElementById('status').textContent.length>0")
            assert page.locator("#status").inner_text()=="복사 완료"
            assert page.evaluate("navigator.clipboard.readText()").replace("\r\n", "\n")==page.locator("#code").input_value()
            return "exact match after Windows newline normalization"
        check("copy HTML",clipboard)
        def download():
            with page.expect_download() as info:page.locator("#download").click()
            d=info.value
            assert d.suggested_filename==ids[int(page.locator("#topic").input_value())]+"-tistory.html"
            assert pathlib.Path(d.path()).read_text(encoding="utf-8")==page.locator("#code").input_value()
            return d.suggested_filename
        check("save HTML",download)
        def mobile():
            page.set_viewport_size({"width":390,"height":844})
            assert page.evaluate("document.documentElement.scrollWidth")<=393
            page.locator("#topic").select_option("0")
            assert ids[0]+".html" in page.locator("#code").input_value()
            return "390px"
        check("mobile selection",mobile)
        def bridge():
            # Two generated snippets on one parent; real cross-origin child windows.
            # Route interception replaces Pages responses with a controlled fixture.
            host=ctx.new_page()
            fixture="""<script>addEventListener('message',e=>{if(e.data?.type==='econviz-ping')parent.postMessage({type:'econviz-height',h:620},'*')});</script>"""
            host.route(origin+"/**",lambda r:r.fulfill(content_type="text/html",body=fixture))
            host.goto(url+"/templates/tistory-posts.html")
            for i in range(2):
                if ids[i] not in snippets:
                    page.locator("#topic").select_option(str(i))
                    snippets[ids[i]]=page.locator("#code").input_value()
            host.set_content(snippets[ids[0]]+snippets[ids[1]])
            host.wait_for_function("[...document.querySelectorAll('iframe')].every(f=>f.style.height==='620px')")
            frames=host.frames[1:]
            assert len(frames)==2
            frames[0].evaluate("parent.postMessage({type:'econviz-height',h:1234},'*')")
            host.wait_for_function("document.querySelector('iframe').style.height==='1234px'")
            assert host.locator("iframe").nth(1).evaluate("e=>e.style.height")=="620px"
            for h in [-1,0,30001,"700"]:
                frames[0].evaluate("h=>parent.postMessage({type:'econviz-height',h},'*')",h)
            host.evaluate("window.postMessage({type:'econviz-height',h:999},'*')")
            host.wait_for_timeout(150)
            assert host.locator("iframe").first.evaluate("e=>e.style.height")=="1234px"
            frames[0].evaluate("parent.postMessage({type:'econviz-height',h:480},'*')")
            host.wait_for_function("document.querySelector('iframe').style.height==='480px'")
            host.close()
            return "ping, independent resize, invalid height/origin rejection, shrink"
        check("generated iframe bridge",bridge)
        ctx.close();browser.close()
finally:server.shutdown()
(OUT/"tistory-posts.json").write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding="utf-8")
print(json.dumps(results,ensure_ascii=False,indent=2))
failed=sum(r["status"]!="pass" for r in results)
print(f"TISTORY QA: {len(results)} cases, {failed} failed.")
generated={r["case"].removeprefix("generate ") for r in results if r["case"].startswith("generate ")}
raise SystemExit(bool(failed) or generated!=(expected if topics is None else topics))
