import pathlib, unittest, os
from unittest.mock import patch
from scope import plan, labs, selected_topics, SOURCE_MAP

ROOT=pathlib.Path(__file__).resolve().parents[1]
AVAILABLE=labs(ROOT)
TOPIC="utility-surface" if "utility-surface" in AVAILABLE else "mean-variability"

class ScopeTests(unittest.TestCase):
    def test_topic(self):
        p=plan([TOPIC+".html"],AVAILABLE)
        self.assertEqual(p["topics"],[TOPIC])
        self.assertTrue(p["regular"] and p["tistory"])
        self.assertFalse(p["insurance"])
    def test_docs(self):
        p=plan(["README.md","HANDOFF.md","templates/DESIGN-GUIDE.md"],AVAILABLE)
        self.assertEqual(p["mode"],"docs-only")
        self.assertFalse(p["browser"])
    def test_cumulative(self):
        self.assertEqual(plan([TOPIC+".html","HANDOFF.md"],AVAILABLE)["topics"],[TOPIC])
    def test_posts(self):
        p=plan(["templates/tistory-posts.html"],AVAILABLE)
        self.assertEqual(p["post_topics"],"*")
        self.assertTrue(p["tistory"])
        self.assertFalse(p["regular"] or p["insurance"])
    def test_combined(self):
        p=plan([TOPIC+".html","templates/tistory-posts.html"],AVAILABLE)
        self.assertEqual(p["topics"],[TOPIC])
        self.assertEqual(p["post_topics"],"*")
    def test_source_mapping(self):
        for path,topic in SOURCE_MAP.items():
            self.assertIn(topic,AVAILABLE)
            self.assertEqual(plan([path],AVAILABLE)["topics"],[topic])
    def test_unknown_and_manual(self):
        for paths in [["templates/lab-ui.js"],["templates/lab-ui.css"],["qa/verify_models.py"],[".github/workflows/browser-qa.yml"],["src/unknown.jsx"],["removed.html"],["index.html"]]:
            p=plan(paths,AVAILABLE)
            self.assertEqual(p["mode"],"full")
            self.assertTrue(p["regular"] and p["tistory"])
            self.assertEqual(p["insurance"],"insurance-market" in AVAILABLE)
        self.assertEqual(plan([],AVAILABLE,force=True)["mode"],"full")
    def test_insurance(self):
        if "insurance-market" not in AVAILABLE: self.skipTest("no insurance lab")
        p=plan(["insurance-market.html"],AVAILABLE)
        self.assertTrue(p["insurance"] and p["tistory"])
        self.assertFalse(p["regular"])
    def test_select(self):
        for value in ['[]','["unknown"]','"wrong"']:
            with patch.dict(os.environ,QA_TOPICS=value):
                with self.assertRaises(ValueError): selected_topics(ROOT)
        with patch.dict(os.environ,QA_TOPICS='["'+TOPIC+'"]'):
            self.assertEqual(selected_topics(ROOT),{TOPIC})

if __name__=="__main__": unittest.main()
