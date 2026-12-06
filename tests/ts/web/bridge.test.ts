import type { AddressInfo } from "node:net";
import type { Server } from "node:http";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { ParseBundle } from "../../../mcp-server/src/auditor.js";
import { AuditTaskManager, runPythonParser } from "../../../mcp-server/src/tasks.js";
import { createBridgeApp } from "../../../web-app/server/bridge.js";
import { cleanBundle, demoBundle } from "../fixtures.js";

const PYTHON = process.env.PRAMAAN_PYTHON ?? "python";

async function serve(parse: (p: string[]) => Promise<ParseBundle>) {
  const tasks = new AuditTaskManager(parse);
  const { app } = createBridgeApp({ tasks });
  const server: Server = await new Promise((r) => {
    const s = app.listen(0, "127.0.0.1", () => r(s));
  });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const api = async (path: string, body?: unknown) => {
    const res = await fetch(base + path, body === undefined ? {} : {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return { status: res.status, body: (await res.json()) as Record<string, any> };
  };
  return { server, tasks, api };
}

describe("web bridge (Express over the MCP engine)", () => {
  let ctx: Awaited<ReturnType<typeof serve>>;
  beforeAll(async () => {
    ctx = await serve(async () => demoBundle());
  });
  afterAll(() => ctx.server.close());

  const audit = async () => {
    const start = await ctx.api("/api/audits", { demo: true });
    expect(start.status).toBe(202);
    await ctx.tasks.wait(start.body.task_id);
    return start.body.task_id as string;
  };

  it("starts a demo audit and returns the cited report", async () => {
    const id = await audit();
    const { status, body } = await ctx.api(`/api/audits/${id}`);
    expect(status).toBe(200);
    expect(body.state).toBe("completed");
    expect(body.report.verdict).toBe("REJECTION_RISK");
  });

  it("rejects a request with no files", async () => {
    expect((await ctx.api("/api/audits", {})).status).toBe(400);
  });

  it("refuses to draft without an explicit human decision", async () => {
    const id = await audit();
    const r = await ctx.api(`/api/audits/${id}/confirmation`, { confirmed_legal_name: "Aarav Sharma" });
    expect(r.status).toBe(400);
    expect(r.body.error).toBe("CONFIRMATION_REQUIRED");
  });

  it("drafts after acceptance and keeps the renewal choice", async () => {
    const id = await audit();
    const r = await ctx.api(`/api/audits/${id}/confirmation`, {
      decision: "accept",
      confirmed_legal_name: "Aarav Sharma",
      include_renewal_checklist: false,
    });
    expect(r.status).toBe(200);
    expect(r.body.status).toBe("DRAFTED");
    expect(r.body.pack.renewal_checklist).toEqual([]);
    expect(r.body.markdown).toContain("Affidavit");
  });

  it("returns DECLINED and drafts nothing when the human declines", async () => {
    const id = await audit();
    const r = await ctx.api(`/api/audits/${id}/confirmation`, { decision: "decline" });
    expect(r.body).toMatchObject({ status: "DECLINED" });
    expect(r.body.pack).toBeUndefined();
  });

  it("rejects a name that is not in the evidence with 422", async () => {
    const id = await audit();
    const r = await ctx.api(`/api/audits/${id}/confirmation`, {
      decision: "accept",
      confirmed_legal_name: "Somebody Else",
      include_renewal_checklist: true,
    });
    expect(r.status).toBe(422);
    expect(r.body.error).toBe("NAME_NOT_IN_EVIDENCE");
  });

  it("404s unknown tasks and unknown demo files (no path traversal)", async () => {
    expect((await ctx.api("/api/audits/nope")).status).toBe(404);
    expect((await ctx.api("/api/demo-files/..%2F..%2Fpackage.json")).status).toBe(404);
  });
});

describe("web bridge with the real parser", () => {
  it("serves the demo PDF and audits uploads end to end", async () => {
    const ctx = await serve((p) => runPythonParser(p, { python: PYTHON }));
    try {
      const base = `http://127.0.0.1:${(ctx.server.address() as AddressInfo).port}`;
      const pdf = await fetch(`${base}/api/demo-files/02_income_certificate.pdf`);
      expect(pdf.headers.get("content-type")).toContain("application/pdf");
      const bytes = Buffer.from(await pdf.arrayBuffer());
      const start = await ctx.api("/api/audits", { files: [{ filename: "my income cert.pdf", content_base64: bytes.toString("base64") }] });
      const done = await ctx.tasks.wait(start.body.task_id);
      expect(done?.state).toBe("completed");
      expect(done?.report?.documents[0].doc_type).toBe("income_certificate");
      // Without the scheme PDF every rule citation must be UNVERIFIED.
      expect(done?.report?.findings.every((f) => f.rule_citation === "UNVERIFIED")).toBe(true);
    } finally {
      ctx.server.close();
    }
  }, 30_000);

  it("keeps a clean bundle free of elicitation", async () => {
    const ctx = await serve(async () => cleanBundle());
    try {
      const start = await ctx.api("/api/audits", { demo: true });
      await ctx.tasks.wait(start.body.task_id);
      const r = await ctx.api(`/api/audits/${start.body.task_id}/confirmation`, {
        decision: "accept",
        confirmed_legal_name: "Aarav Sharma",
        include_renewal_checklist: true,
      });
      expect(r.body.status).toBe("NO_CONFLICT");
    } finally {
      ctx.server.close();
    }
  });
});
