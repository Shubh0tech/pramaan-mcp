#!/usr/bin/env node
/**
 * Run every test suite and write a clean summary to docs/TEST_RESULTS.md.
 * Usage: npm run test:report
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TMP = path.join(os.tmpdir(), `pramaan-report-${process.pid}`);
mkdirSync(TMP, { recursive: true });
const PYTHON = process.env.PRAMAAN_PYTHON ?? "python";
const run = (cmd, args) => spawnSync(cmd, args, { cwd: ROOT, encoding: "utf8", shell: process.platform === "win32" });

// 1. Pytest -> JUnit XML
const junit = path.join(TMP, "pytest.xml");
run(PYTHON, ["demo-pack/generate_demo_pdfs.py"]);
const py = run(PYTHON, ["-m", "pytest", "tests/py", "-q", `--junitxml=${junit}`]);
const xml = readFileSync(junit, "utf8");
const pyCases = [...xml.matchAll(/<testcase classname="([^"]+)" name="([^"]+)"[^>]*?(\/>|>([\s\S]*?)<\/testcase>)/g)].map((m) => ({
  file: `tests/py/${m[1].split(".").pop()}.py`,
  name: m[2].replace(/&quot;/g, '"').replace(/&amp;/g, "&"),
  ok: !/<(failure|error)/.test(m[4] ?? ""),
}));

// 2. Vitest -> JSON
const vjson = path.join(TMP, "vitest.json");
const ts = run("npx", ["vitest", "run", "--reporter=json", `--outputFile=${vjson}`]);
const v = JSON.parse(readFileSync(vjson, "utf8"));
const tsCases = v.testResults.flatMap((f) =>
  f.assertionResults.map((a) => ({
    file: path.relative(ROOT, f.name).replace(/\\/g, "/"),
    name: [...a.ancestorTitles, a.title].join(" › "),
    ok: a.status === "passed",
  })),
);

// 3. Type checks and build
const types = run("npx", ["tsc", "-p", "tsconfig.tests.json"]).status === 0 && run("npx", ["tsc", "-p", "tsconfig.tests.web.json"]).status === 0;
const build = run("npm", ["run", "build"]).status === 0;

const all = [...pyCases, ...tsCases];
const failed = all.filter((c) => !c.ok);
const byFile = new Map();
for (const c of all) byFile.set(c.file, [...(byFile.get(c.file) ?? []), c]);

const now = new Date().toISOString().replace("T", " ").slice(0, 16);
const lines = [
  "# Pramaan — Test Results",
  "",
  `Generated ${now} UTC by \`npm run test:report\` on Node ${process.version}, ${os.platform()}.`,
  "",
  "| Suite | Passed | Failed |",
  "|---|---:|---:|",
  `| Pytest (parser, demo pack, edge-case PDFs) | ${pyCases.filter((c) => c.ok).length} | ${pyCases.filter((c) => !c.ok).length} |`,
  `| Vitest (auditor, MCP server, tasks, edge cases, web bridge, viewer) | ${tsCases.filter((c) => c.ok).length} | ${tsCases.filter((c) => !c.ok).length} |`,
  `| **Total** | **${all.length - failed.length}** | **${failed.length}** |`,
  "",
  `- Type checks (tests + web): ${types ? "pass" : "FAIL"}`,
  `- Production build (MCP server + web app): ${build ? "pass" : "FAIL"}`,
  "",
  "## Every test",
  "",
];
for (const [file, cases] of [...byFile.entries()].sort()) {
  lines.push(`### \`${file}\` (${cases.length})`, "");
  for (const c of cases) lines.push(`- ${c.ok ? "✅" : "❌"} ${c.name}`);
  lines.push("");
}
mkdirSync(path.join(ROOT, "docs"), { recursive: true });
writeFileSync(path.join(ROOT, "docs", "TEST_RESULTS.md"), lines.join("\n"));
rmSync(TMP, { recursive: true, force: true });

console.log(`${all.length - failed.length}/${all.length} tests passed; types ${types ? "ok" : "FAIL"}; build ${build ? "ok" : "FAIL"}`);
console.log("Wrote docs/TEST_RESULTS.md");
process.exit(failed.length || !types || !build || py.status !== 0 || ts.status !== 0 ? 1 : 0);
