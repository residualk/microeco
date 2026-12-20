"""Conservative QA routing: cumulative branch diff, never just the last push."""
import json, os, pathlib, subprocess

DOCS={"README.md","HANDOFF.md","NEW-LAB-WORKFLOW.md","templates/DESIGN-GUIDE.md","qa/MODEL-QA.md"}
POSTS={"templates/tistory-posts.html","templates/tistory-post-example.html"}
SOURCE_MAP={
    "src/EP-01-CobbDouglas.jsx":"expansion-path-cobb-douglas",
    "src/EP-02-Homothetic.jsx":"expansion-path-homothetic",
    "src/EP-03-NonHomothetic.jsx":"expansion-path-nonhomothetic",
    "src/EconomyWide-Efficiency.jsx":"economy-wide-efficiency",
    "src/EdgeworthBox-Exchange.jsx":"edgeworth-exchange",
    "src/Giffen-Good.jsx":"giffen-good",
    "src/Hicks-Slutsky.jsx":"hicks-slutsky",
    "src/Inferior-Good.jsx":"inferior-good",
    "src/LongRunCost-LAC.jsx":"long-run-cost",
    "src/ProductionBox-Reallocation.jsx":"edgeworth-production",
    "src/short-run-production.inc":"short-run-cost",
    "src/ShortRun-Cost.jsx":"short-run-cost",
    "src/production-surface.jsx":"production-surface",
    "src/utility-surface.jsx":"utility-surface",
}
def labs(root):
    return {p.stem for p in root.glob("*.html") if p.stem!="index"}

def selected_topics(root):
    raw=os.environ.get("QA_TOPICS","*")
    if raw=="*": return None
    values=json.loads(raw)
    if not isinstance(values,list) or not values or any(not isinstance(v,str) for v in values):
        raise ValueError("QA_TOPICS must be '*' or a nonempty JSON list")
    result=set(values)
    if result-labs(root): raise ValueError("Unknown QA_TOPICS: "+str(result-labs(root)))
    return result

def report_dir(root):
    return pathlib.Path(os.environ.get("QA_RESULTS_DIR",str(root/"qa-results")))

def plan(changed, available, force=False, reason=""):
    changed=set(changed)
    topics=set()
    post_all=bool(changed & POSTS)
    unknown=[]
    for path in sorted(changed-DOCS-POSTS):
        stem=SOURCE_MAP.get(path)
        if stem is None and "/" not in path and path.endswith(".html"):
            stem=path[:-5]
        if stem in available:
            topics.add(stem)
        else:
            unknown.append(path)
    full=force or bool(unknown)
    policy=any(p.startswith("qa/") and p not in DOCS or p.startswith(".github/workflows/") for p in changed)
    regular=full or bool(topics-{"insurance-market"})
    insurance="insurance-market" in available and (full or "insurance-market" in topics)
    tistory=full or post_all or bool(topics)
    return dict(mode="full" if full else "scoped" if regular or insurance or tistory else "docs-only",
        changed=sorted(changed), reason=reason or ("unknown/shared paths: "+", ".join(unknown) if unknown else "classified cumulative changes"),
        topics="*" if full else sorted(topics),
        post_topics="*" if full or post_all else sorted(topics),
        regular=regular, insurance=insurance, tistory=tistory, browser=regular or insurance or tistory, policy=policy)

def main():
    root=pathlib.Path(__file__).resolve().parents[1]
    available=labs(root)
    manual=os.environ.get("GITHUB_EVENT_NAME")=="workflow_dispatch"
    try:
        base=subprocess.check_output(["git","merge-base","origin/main","HEAD"],cwd=root,text=True).strip()
        changed=subprocess.check_output(["git","diff","--no-renames","--name-only","-z",base,"HEAD"],cwd=root).decode().split("\0")
        result=plan([p for p in changed if p],available,force=manual,reason="manual full run" if manual else "")
        result["base"]=base
    except (subprocess.SubprocessError,UnicodeError) as exc:
        result=plan([],available,force=True,reason="diff unavailable: "+str(exc))
    result["head"]=subprocess.check_output(["git","rev-parse","HEAD"],cwd=root,text=True).strip()
    out=report_dir(root);out.mkdir(parents=True,exist_ok=True)
    data=json.dumps(result,ensure_ascii=False,indent=2)
    (out/"scope.json").write_text(data,encoding="utf-8")
    print(data)
    if os.environ.get("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"],"a",encoding="utf-8") as stream:
            for key in ("mode","topics","post_topics","regular","insurance","tistory","browser","policy"):
                val=result[key]
                stream.write(key+"="+(val if isinstance(val,str) else json.dumps(val))+"\n")
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"],"a",encoding="utf-8") as stream:
            stream.write("## QA scope\n\n"+"\n".join("- "+k+": "+str(result[k]) for k in ("mode","reason","topics","post_topics","regular","insurance","tistory","changed"))+"\n")

if __name__=="__main__": main()
