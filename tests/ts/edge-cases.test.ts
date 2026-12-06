/**
 * QA stress tests on real PDFs through the real Python parser:
 * scanned blank PDF, malformed date, non-matching scheme PDF, income boundary, concurrent tasks.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { beforeAll, describe, expect, it } from "vitest";

import { type AuditReport, UNVERIFIED } from "../../mcp-server/src/auditor.js";
import { createServer } from "../../mcp-server/src/index.js";
import { AuditTaskManager, DEMO_FILES, REPO_ROOT, runPythonParser } from "../../mcp-server/src/tasks.js";

const PYTHON = process.env.PRAMAAN_PYTHON ?? "python";
const EDGE = mkdtempSync(path.join(os.tmpdir(), "pramaan-edge-"));
const e = (name: string) => path.join(EDGE, name);
const [SCHEME, INCOME, MARKSHEET, DOMICILE] = DEMO_FILES;

beforeAll(() => {
  if (!DEMO_FILES.every(existsSync)) {
    execFileSync(PYTHON, [path.join(REPO_ROOT, "demo-pack", "generate_demo_pdfs.py")]);
  }
  execFileSync(PYTHON, [path.join(REPO_ROOT, "tests", "fixtures", "make_edge_pdfs.py"), EDGE]);
}, 60_000);

const tasks = new AuditTaskManager((p) => runPythonParser(p, { python: PYTHON }));
async function audit(files: string[]): Promise<AuditReport> {
  const done = await tasks.wait(tasks.submit(files).task_id);
  expect(done?.state).toBe("completed");
  return done!.report!;
}
const codes = (r: AuditReport) => r.findings.map((f) => f.code);
const finding = (r: AuditReport, code: string) => r.findings.find((f) => f.code === code);

describe("edge case: scanned blank PDF", () => {
  it("is reported as unreadable and the rest of the bundle is still audited", async () => {
    const r = await audit([SCHEME, INCOME, MARKSHEET, DOMICILE, e("edge_blank_scan.pdf")]);
    expect(finding(r, "UNREADABLE_EMPTY_PDF")).toMatchObject({ severity: "WARNING", rule_citation: UNVERIFIED });
    expect(r.parse_errors[0]).toMatchObject({ type: "EMPTY_PDF", filename: "edge_blank_scan.pdf" });
    expect(codes(r)).toEqual(expect.arrayContaining(["NEAR_EXPIRY", "NAME_DRIFT"]));
  });

  it("a bundle of only a blank scan fails safe: nothing is guessed", async () => {
    const r = await audit([e("edge_blank_scan.pdf")]);
    expect(r.documents).toEqual([]);
    expect(r.verdict).toBe("REJECTION_RISK");
    expect(codes(r)).toEqual(expect.arrayContaining(["SCHEME_RULES_MISSING", "INCOME_CERTIFICATE_MISSING", "NAME_MISSING"]));
    expect(r.findings.every((f) => f.rule_citation === UNVERIFIED)).toBe(true);
    expect(r.requires_elicitation).toBe(false);
  });
});

describe("edge case: malformed date format", () => {
  it("is flagged for a human, never treated as valid or expired", async () => {
    const r = await audit([SCHEME, e("edge_income_malformed_date.pdf"), MARKSHEET, DOMICILE]);
    const f = r.findings.find((x) => x.check === "EXPIRY_BUFFER" && x.evidence[0]?.filename === "edge_income_malformed_date.pdf");
    expect(f).toMatchObject({ code: "DATE_MALFORMED", severity: "WARNING", requires_elicitation: false });
    expect(f?.evidence[0].value).toBe("31/31/2026");
    expect(r.verdict).toBe("NEEDS_REVIEW");
  });
});

describe("edge case: non-matching scheme PDF", () => {
  it("never cites another scheme's clause as support for our rules", async () => {
    const r = await audit([e("edge_other_scheme_rules.pdf"), INCOME, MARKSHEET, DOMICILE]);
    expect(r.documents[0].doc_type).toBe("scheme_rules");
    expect(finding(r, "SCHEME_RULES_NOT_MATCHED")?.severity).toBe("WARNING");
    // Clause 2.1 and 3.2 exist in that PDF but say nothing about income or validity.
    expect(r.findings.every((f) => f.rule_citation === UNVERIFIED)).toBe(true);
    expect(r.rules.from_document).toEqual({ income_limit_inr: false, min_validity_days: false, cutoff_date: false, min_cgpa: false });
  });
});

describe("edge case: income boundary from real certificates", () => {
  it("INR 2,50,000 passes and the clean bundle is READY", async () => {
    const r = await audit([SCHEME, e("edge_income_exact_limit.pdf"), MARKSHEET, DOMICILE]);
    expect(finding(r, "INCOME_WITHIN_LIMIT")?.params).toMatchObject({ income_inr: 250_000, margin_inr: 0 });
    expect(r.verdict).toBe("READY");
  });

  it("INR 2,50,001 fails with the Clause 2.1 citation", async () => {
    const r = await audit([SCHEME, e("edge_income_one_over.pdf"), MARKSHEET, DOMICILE]);
    const f = finding(r, "INCOME_EXCEEDS_LIMIT")!;
    expect(f.params).toMatchObject({ income_inr: 250_001, margin_inr: -1 });
    expect(f.rule_citation).toMatchObject({ clause_id: "2.1", page_number: 1 });
  });
});

describe("edge case: concurrent task IDs", () => {
  it("runs 8 mixed audits at once with unique IDs and no cross-talk", async () => {
    const bundles: [string[], AuditReport["verdict"]][] = [
      [DEMO_FILES, "REJECTION_RISK"],
      [[SCHEME, e("edge_income_exact_limit.pdf"), MARKSHEET, DOMICILE], "READY"],
      [[SCHEME, e("edge_income_malformed_date.pdf"), MARKSHEET, DOMICILE], "NEEDS_REVIEW"],
      [[SCHEME, e("edge_income_one_over.pdf"), MARKSHEET, DOMICILE], "REJECTION_RISK"],
    ];
    const runs = [...bundles, ...bundles];
    const submitted = runs.map(([files]) => tasks.submit(files));
    expect(new Set(submitted.map((t) => t.task_id)).size).toBe(8);
    const done = await Promise.all(submitted.map((t) => tasks.wait(t.task_id)));
    done.forEach((t, i) => {
      expect(t?.state).toBe("completed");
      expect(t?.report?.verdict).toBe(runs[i][1]);
      expect(t?.files).toEqual(runs[i][0]);
    });
  }, 60_000);

  it("parallel MCP submit_audit_bundle calls get distinct tasks", async () => {
    const mgr = new AuditTaskManager((p) => runPythonParser(p, { python: PYTHON }));
    const { server } = await createServer({ tasks: mgr });
    const client = new Client({ name: "edge", version: "1" });
    const [a, b] = InMemoryTransport.createLinkedPair();
    await Promise.all([server.connect(a), client.connect(b)]);
    const call = (args: Record<string, unknown>) =>
      client.callTool({ name: "submit_audit_bundle", arguments: args }).then((r) => JSON.parse(((r as CallToolResult).content[0] as { text: string }).text));
    const [x, y, z] = await Promise.all([
      call({ use_demo_bundle: true }),
      call({ file_paths: [SCHEME, e("edge_income_exact_limit.pdf"), MARKSHEET, DOMICILE] }),
      call({ use_demo_bundle: true }),
    ]);
    expect(new Set([x.task_id, y.task_id, z.task_id]).size).toBe(3);
    const [rx, ry] = await Promise.all([mgr.wait(x.task_id), mgr.wait(y.task_id), mgr.wait(z.task_id)]);
    expect(rx?.report?.verdict).toBe("REJECTION_RISK");
    expect(ry?.report?.verdict).toBe("READY");
  }, 60_000);
});
