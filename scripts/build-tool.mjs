// Puts Machine Maker, everything it needs and its example into one folder, dist-tool/machine-maker, that any site can copy.
import { cp, mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
const at = (...p) => path.join(path.dirname(fileURLToPath(import.meta.url)), "..", ...p); const out = (...p) => at("dist-tool/machine-maker", ...p);
await rm(out(), { recursive: true, force: true }); await mkdir(out("js"), { recursive: true });
for (const f of ["index.js", "machine-view.js", "machine-spec.js"]) await cp(at("tools/machine-maker", f), out("js", f));
for (const f of ["studio.js", "simple.js", "guide.js", "manual.js"]) await cp(at("sites/puffy/js", f), out("js", f)); // the same files Puffy uses
await cp(at("tools/machine-maker/example"), out("example"), { recursive: true }); await cp(at("tools/machine-maker/README.md"), out("README.md")); await cp(at("LICENSE"), out("LICENSE"));
for (const f of ["three.module.js", "three.core.js"]) await cp(at("node_modules/three/build", f), out("vendor/three", f));
for (const f of ["controls/OrbitControls.js", "geometries/RoundedBoxGeometry.js"]) await cp(at("node_modules/three/examples/jsm", f), out("vendor/three/addons", f));
await cp(at("node_modules/three/LICENSE"), out("vendor/three/LICENSE"));
for (const [from, to] of [["legacy/build/pdf.min.mjs", "pdf.js"], ["legacy/build/pdf.worker.min.mjs", "pdf.worker.js"], ["LICENSE", "LICENSE"]]) await cp(at("node_modules/pdfjs-dist", from), out("vendor/pdf", to));
console.log("machine-maker: built in dist-tool/machine-maker");
