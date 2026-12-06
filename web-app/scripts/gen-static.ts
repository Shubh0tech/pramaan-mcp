/**
 * Generates the data for the static GitHub Pages demo from the REAL engine:
 * runs the demo bundle through parser.py + auditor.ts and writes the report as JSON, plus the
 * Skills list and a copy of the 4 synthetic PDFs. Output goes to web-app/public (git-ignored).
 */
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { listSkills } from "../../mcp-server/src/skills.js";
import { AuditTaskManager, DEMO_FILES } from "../../mcp-server/src/tasks.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PUB = path.resolve(HERE, "..", "public");
mkdirSync(path.join(PUB, "static-data"), { recursive: true });
mkdirSync(path.join(PUB, "demo-files"), { recursive: true });

const tasks = new AuditTaskManager();
const task = tasks.submit(DEMO_FILES);
const done = await tasks.wait(task.task_id);
if (!done || done.state !== "completed" || !done.report) throw new Error(`demo audit failed: ${done?.error}`);

writeFileSync(
  path.join(PUB, "static-data", "audit.json"),
  JSON.stringify({ files: DEMO_FILES.map((f) => path.basename(f)), report: done.report }),
);
const skills = await listSkills();
writeFileSync(
  path.join(PUB, "static-data", "skills.json"),
  JSON.stringify({ skills: skills.map((s) => ({ name: s.name, uri: `skill://pramaan/${s.name}/SKILL.md`, description: s.description })) }),
);
for (const f of DEMO_FILES) copyFileSync(f, path.join(PUB, "demo-files", path.basename(f)));
console.log(`static data written: ${done.report.findings.length} findings`);
