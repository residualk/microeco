// Run from the repository root: npm install --no-save esbuild@0.25.5
// node qa/build_inferior.cjs
// Reuse the page's React 18 runtime. Only transform the JSX application.
// Generated formatting can differ between compilers.
const fs = require("node:fs");
const {transformSync} = require("esbuild");
const file = "inferior-good.html";
const html = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
const boundary = "var fm=Ft(Tn()),mf=Ft(rf());";
const start = html.indexOf(boundary);
const end = html.indexOf("})();\n</script>", start);
if(start < 0 || end < start || html.lastIndexOf(boundary) !== start)
  throw Error("Check React runtime boundaries");
const source = fs.readFileSync("src/Inferior-Good.jsx","utf8")
  .replace(/import\s+(\{[^}]+\})\s+from\s+"react";/, "const $1 = fm;")
  .replace("export default function App", "function App");
const {code} = transformSync(source, {
  loader: "jsx", jsxFactory: "fm.createElement", charset: "utf8", target: "es2020"
});
const app = "\n(function(){\n"+code+'\nmf.createRoot(document.getElementById("root")).render(fm.createElement(App));\n})();\n';
if(/<\/script/i.test(app)) throw Error("Unsafe inline script");
new Function(app);
fs.writeFileSync(file,html.slice(0,start+boundary.length)+app+html.slice(end));
