import type { AddressInfo } from "node:net";
import type { Server } from "node:http";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { AuditTaskManager } from "../../../mcp-server/src/tasks.js";
import type { TaskStatus } from "../../../web-app/src/api.js";
import { resolveTarget, snippetId, buildDocumentCards } from "../../../web-app/src/evidence.js";
import { LANGS } from "../../../web-app/src/i18n.js";
import { stageLabel, traceView } from "../../../web-app/src/trace.js";
import { createBridgeApp } from "../../../web-app/server/bridge.js";
import { buildAuditReport } from "../../../mcp-server/src/auditor.js";
import { demoBundle } from "../fixtures.js";

describe("MCP trace (engine)", () => {
  it("records submit, coalesces repeated status polls, then the gate and draft", async () => {
    const m = new AuditTaskManager(async () => demoBundle());
    const t = m.submit(["a.pdf"]);
    await m.wait(t.task_id);
    m.record(t.task_id, "get_audit_status", "completed");
    m.record(t.task_id, "get_audit_status", "completed");
    m.record(t.task_id, "elicitation", "paused");
    m.record(t.task_id, "elicitation", "accept");
    m.record(t.task_id, "draft_correction_pack", "DRAFTED");
    const trace = m.get(t.task_id)!.trace;
    expect(trace.map((e) => e.step)).toEqual(["submit_audit_bundle", "get_audit_status", "elicitation", "draft_correction_pack"]);
    expect(trace[1].count).toBe(2);
    expect(trace[2]).toMatchObject({ count: 2, status: "accept" });
    expect(m.record("missing", "elicitation", "x")).toBe(false);
  });

  it("keeps traces separate between concurrent tasks", async () => {
    const m = new AuditTaskManager(async () => demoBundle());
    const a = m.submit(["a.pdf"]);
    const b = m.submit(["b.pdf"]);
    m.record(a.task_id, "get_audit_status", "running");
    expect(m.get(b.task_id)!.trace.map((e) => e.step)).toEqual(["submit_audit_bundle"]);
    await Promise.all([m.wait(a.task_id), m.wait(b.task_id)]);
  });
});

describe("MCP trace (bridge) and skills endpoint", () => {
  let server: Server;
  let base: string;
  let tasks: AuditTaskManager;
  beforeAll(async () => {
    tasks = new AuditTaskManager(async () => demoBundle());
    const { app } = createBridgeApp({ tasks });
    server = await new Promise((r) => {
      const s = app.listen(0, "127.0.0.1", () => r(s));
    });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => server.close());

  const post = (p: string, body: unknown) =>
    fetch(base + p, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json());

  it("shows the four MCP steps in order as the browser walks through the gate", async () => {
    const { task_id } = (await post("/api/audits", { demo: true })) as { task_id: string };
    await tasks.wait(task_id);
    const polled = (await (await fetch(`${base}/api/audits/${task_id}`)).json()) as TaskStatus;
    expect(polled.trace!.map((e) => e.step)).toEqual(["submit_audit_bundle", "get_audit_status", "elicitation"]);
    expect(polled.trace![2].status).toBe("paused");
    await post(`/api/audits/${task_id}/confirmation`, { decision: "accept", confirmed_legal_name: "Aarav Sharma", include_renewal_checklist: true });
    const after = (await (await fetch(`${base}/api/audits/${task_id}`)).json()) as TaskStatus;
    // The follow-up poll above is itself a get_audit_status call, so it lands last.
    expect(after.trace!.map((e) => e.step)).toEqual([
      "submit_audit_bundle",
      "get_audit_status",
      "elicitation",
      "draft_correction_pack",
      "get_audit_status",
    ]);
    expect(after.trace!.find((e) => e.step === "elicitation")).toMatchObject({ status: "accept", count: 2 });
    expect(after.trace!.find((e) => e.step === "draft_correction_pack")).toMatchObject({ status: "DRAFTED" });
    const view = traceView(after, "en");
    expect(view.steps.find((s) => s.step === "elicitation")).toMatchObject({ state: "done", note: "confirmed" });
    expect(view.skills.map((s) => s.name)).toEqual(["scholarship-audit", "cross-doc-check", "multilingual-explainer"]);
  });

  it("serves the three skills", async () => {
    const body = (await (await fetch(`${base}/api/skills`)).json()) as { skills: { name: string; uri: string }[] };
    expect(body.skills.map((s) => s.name)).toEqual(["cross-doc-check", "multilingual-explainer", "scholarship-audit"]);
    expect(body.skills[1].uri).toBe("skill://pramaan/multilingual-explainer/SKILL.md");
  });

  it("accepts any of the six languages for the plan export and ignores unknown ones", async () => {
    const { task_id } = (await post("/api/audits", { demo: true })) as { task_id: string };
    await tasks.wait(task_id);
    const ok = { decision: "accept", confirmed_legal_name: "Aarav Sharma", include_renewal_checklist: false };
    const ta = (await post(`/api/audits/${task_id}/confirmation`, { ...ok, lang: "ta" })) as { markdown: string };
    expect(ta.markdown).toContain("செயல் திட்டம்");
    const bad = (await post(`/api/audits/${task_id}/confirmation`, { ...ok, lang: "hinglish" })) as { markdown: string };
    expect(bad.markdown).toContain("कार्य योजना"); // falls back to Hindi
  });
});

describe("task stage and citation targets", () => {
  it("never shows the engine's English stage text in other languages", () => {
    const task = { state: "running" as const, progress: 10, files: ["a", "b", "c", "d"] };
    const bare = (x: string) => x.replace(/PDF/g, "");
    for (const l of LANGS.filter((x) => x.id !== "en")) {
      expect(bare(stageLabel(task, l.id))).not.toMatch(/[A-Za-z]/);
      expect(bare(stageLabel({ ...task, state: "completed" as const, progress: 100 }, l.id))).not.toMatch(/[A-Za-z]/);
    }
    expect(stageLabel(task, "en")).toBe("Extracting text from 4 PDF(s)");
  });

  it("resolves a citation to the exact snippet, or to its document card", () => {
    const cards = buildDocumentCards(buildAuditReport(demoBundle()));
    const exact = { filename: "01_scheme_rules_nsp.pdf", kind: "clause", key: "4.1", page_number: 3 } as const;
    expect(resolveTarget(cards, exact)).toEqual({ id: snippetId(exact), exact: true });
    expect(resolveTarget(cards, { ...exact, key: "9.9" })).toEqual({ id: "doc|01_scheme_rules_nsp.pdf", exact: false });
    expect(resolveTarget(cards, { ...exact, filename: "nope.pdf" })).toBeNull();
  });
});
