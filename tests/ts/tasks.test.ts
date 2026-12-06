import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

import { beforeAll, describe, expect, it } from "vitest";

import type { ParseBundle } from "../../mcp-server/src/auditor.js";
import { AuditTaskManager, DEMO_FILES, REPO_ROOT, runPythonParser } from "../../mcp-server/src/tasks.js";
import { cleanBundle, demoBundle } from "./fixtures.js";

const PYTHON = process.env.PRAMAAN_PYTHON ?? "python";

beforeAll(() => {
  if (!DEMO_FILES.every(existsSync)) {
    execFileSync(PYTHON, [path.join(REPO_ROOT, "demo-pack", "generate_demo_pdfs.py")]);
  }
});

describe("AuditTaskManager (async background tasks)", () => {
  it("returns a queued task_id at once, then completes with a report", async () => {
    const m = new AuditTaskManager(async () => demoBundle());
    const t = m.submit(["a.pdf"]);
    expect(t.state).toBe("queued");
    expect(t.task_id).toMatch(/^[0-9a-f-]{36}$/);
    const done = await m.wait(t.task_id);
    expect(done).toMatchObject({ state: "completed", progress: 100 });
    expect(done?.report?.verdict).toBe("REJECTION_RISK");
  });

  it("keeps concurrent tasks separate", async () => {
    let n = 0;
    const m = new AuditTaskManager(async (): Promise<ParseBundle> => (n++ % 2 === 0 ? demoBundle() : cleanBundle()));
    const ids = Array.from({ length: 6 }, () => m.submit(["x.pdf"]).task_id);
    expect(new Set(ids).size).toBe(6);
    const results = await Promise.all(ids.map((id) => m.wait(id)));
    const verdicts = results.map((r) => r?.report?.verdict);
    expect(verdicts.filter((v) => v === "READY")).toHaveLength(3);
    expect(verdicts.filter((v) => v === "REJECTION_RISK")).toHaveLength(3);
  });

  it("records a parser crash as a failed task instead of throwing", async () => {
    const m = new AuditTaskManager(async () => {
      throw new Error("python not found");
    });
    const t = m.submit(["a.pdf"]);
    expect(await m.wait(t.task_id)).toMatchObject({ state: "failed", error: "python not found", report: null });
  });

  it("rejects an empty submission and unknown ids", () => {
    const m = new AuditTaskManager(async () => demoBundle());
    expect(() => m.submit([])).toThrow();
    expect(m.get("nope")).toBeUndefined();
  });
});

describe("end to end with the real Python parser", () => {
  it("audits the generated demo pack and finds both traps", async () => {
    const m = new AuditTaskManager((p) => runPythonParser(p, { python: PYTHON }));
    const t = m.submit(DEMO_FILES);
    const done = await m.wait(t.task_id);
    expect(done?.state).toBe("completed");
    const critical = done!.report!.findings.filter((f) => f.severity === "CRITICAL").map((f) => f.code);
    expect(critical.sort()).toEqual(["NAME_DRIFT", "NEAR_EXPIRY"]);
  }, 30_000);

  it("reports a missing file as a parse error, not a crash", async () => {
    const out = await runPythonParser([DEMO_FILES[2], path.join(REPO_ROOT, "demo-pack", "does_not_exist.pdf")], { python: PYTHON });
    expect(out.documents).toHaveLength(1);
    expect(out.errors[0].type).toBe("PDF_NOT_FOUND");
  }, 30_000);
});
