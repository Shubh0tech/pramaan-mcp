import { readFileSync } from "node:fs";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { type CallToolResult, ElicitRequestSchema, type ElicitResult } from "@modelcontextprotocol/sdk/types.js";
import { describe, expect, it } from "vitest";

import type { ParseBundle } from "../../mcp-server/src/auditor.js";
import { createServer, safeUploadName } from "../../mcp-server/src/index.js";
import { AuditTaskManager, DEMO_FILES } from "../../mcp-server/src/tasks.js";
import { cleanBundle, demoBundle } from "./fixtures.js";

type Elicit = (msg: string, schema: unknown) => ElicitResult;

async function connect(opts: { parse?: (p: string[]) => Promise<ParseBundle>; elicit?: Elicit } = {}) {
  const tasks = new AuditTaskManager(opts.parse ?? (async () => demoBundle()));
  const { server } = await createServer({ tasks });
  const client = new Client(
    { name: "pramaan-test-client", version: "1.0.0" },
    { capabilities: opts.elicit ? { elicitation: { form: {} } } : {} },
  );
  const prompts: string[] = [];
  if (opts.elicit) {
    const elicit = opts.elicit;
    client.setRequestHandler(ElicitRequestSchema, async (req) => {
      const p = req.params as { message: string; requestedSchema?: unknown };
      prompts.push(p.message);
      return elicit(p.message, p.requestedSchema);
    });
  }
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  return { client, tasks, prompts };
}

const text = (r: unknown) => (r as CallToolResult).content.map((c) => (c.type === "text" ? c.text : "")).join("\n");
const body = (r: unknown) => JSON.parse((r as CallToolResult).content[0].type === "text" ? ((r as CallToolResult).content[0] as { text: string }).text : "{}");

async function auditDone(client: Client, tasks: AuditTaskManager, args: Record<string, unknown> = { use_demo_bundle: true }) {
  const sub = body(await client.callTool({ name: "submit_audit_bundle", arguments: args }));
  await tasks.wait(sub.task_id);
  return sub.task_id as string;
}

const accept = (name: string, renew = true): Elicit => () => ({
  action: "accept",
  content: { confirmed_legal_name: name, include_renewal_checklist: renew },
});

describe("Pramaan MCP server", () => {
  it("exposes the three tools and the three skills", async () => {
    const { client } = await connect();
    const tools = (await client.listTools()).tools.map((t) => t.name).sort();
    expect(tools).toEqual(["draft_correction_pack", "get_audit_status", "submit_audit_bundle"]);
    const skills = (await client.listResources()).resources.map((r) => r.uri).sort();
    expect(skills).toEqual([
      "skill://pramaan/cross-doc-check/SKILL.md",
      "skill://pramaan/multilingual-explainer/SKILL.md",
      "skill://pramaan/scholarship-audit/SKILL.md",
    ]);
    const skill = await client.readResource({ uri: "skill://pramaan/multilingual-explainer/SKILL.md" });
    expect((skill.contents[0] as { text: string }).text).toContain("name: multilingual-explainer");
  });

  it("runs submit -> status -> report as a background task", async () => {
    const { client, tasks } = await connect();
    const id = await auditDone(client, tasks);
    const status = body(await client.callTool({ name: "get_audit_status", arguments: { task_id: id } }));
    expect(status).toMatchObject({ state: "completed", progress: 100 });
    expect(status.report.verdict).toBe("REJECTION_RISK");
    expect(status.summary.join("\n")).toContain("01_scheme_rules_nsp.pdf, Page 2, Clause 3.2");
    expect(status.summary.join("\n")).toContain("01_scheme_rules_nsp.pdf, Page 3, Clause 4.1");
  });

  it("pauses for elicitation and drafts only after the human accepts", async () => {
    const { client, tasks, prompts } = await connect({ elicit: accept("Aarav Sharma") });
    const id = await auditDone(client, tasks);
    const res = await client.callTool({ name: "draft_correction_pack", arguments: { task_id: id } });
    expect(prompts).toHaveLength(1);
    expect(prompts[0]).toContain("Clause 3.2");
    expect(prompts[0]).toContain('"Aarav S."');
    expect(text(res)).toContain("DRAFT — Affidavit for Name Correction");
    expect(text(res)).toContain("कार्य योजना");
    expect(text(res)).toContain('"status": "DRAFTED"');
  });

  it.each(["decline", "cancel"] as const)("drafts nothing when the human chooses %s", async (action) => {
    const { client, tasks } = await connect({ elicit: () => ({ action }) });
    const id = await auditDone(client, tasks);
    const res = await client.callTool({ name: "draft_correction_pack", arguments: { task_id: id } });
    expect(body(res).status).toBe(action === "decline" ? "DECLINED" : "CANCELLED");
    expect(text(res)).not.toContain("Affidavit");
  });

  it("refuses to draft when the client cannot elicit", async () => {
    const { client, tasks } = await connect();
    const id = await auditDone(client, tasks);
    const res = await client.callTool({ name: "draft_correction_pack", arguments: { task_id: id } });
    expect((res as CallToolResult).isError).toBe(true);
    expect(body(res).error).toBe("ELICITATION_REQUIRED");
    expect(text(res)).not.toContain("DRAFT —");
  });

  it("rejects a confirmed name that is not in any document", async () => {
    const { client, tasks } = await connect({ elicit: accept("Rahul Gupta") });
    const id = await auditDone(client, tasks);
    const res = await client.callTool({ name: "draft_correction_pack", arguments: { task_id: id } });
    expect(body(res).error).toBe("NAME_NOT_IN_EVIDENCE");
  });

  it("skips the gate entirely when there is no conflict", async () => {
    let asked = false;
    const { client, tasks } = await connect({
      parse: async () => cleanBundle(),
      elicit: () => {
        asked = true;
        return { action: "cancel" };
      },
    });
    const id = await auditDone(client, tasks);
    const res = await client.callTool({ name: "draft_correction_pack", arguments: { task_id: id } });
    expect(body(res).status).toBe("NO_CONFLICT");
    expect(asked).toBe(false);
  });

  it("refuses to draft before the audit finishes, and for unknown tasks", async () => {
    let release!: (b: ParseBundle) => void;
    const pending = new Promise<ParseBundle>((r) => (release = r));
    const { client, tasks } = await connect({ parse: () => pending, elicit: accept("Aarav Sharma") });
    const sub = body(await client.callTool({ name: "submit_audit_bundle", arguments: { use_demo_bundle: true } }));
    const early = await client.callTool({ name: "draft_correction_pack", arguments: { task_id: sub.task_id } });
    expect(body(early).error).toBe("AUDIT_NOT_COMPLETE");
    release(demoBundle());
    await tasks.wait(sub.task_id);
    const unknown = await client.callTool({ name: "get_audit_status", arguments: { task_id: "missing" } });
    expect(body(unknown).error).toBe("TASK_NOT_FOUND");
  });

  it("requires at least one file", async () => {
    const { client } = await connect();
    const res = await client.callTool({ name: "submit_audit_bundle", arguments: {} });
    expect(body(res).error).toBe("NO_FILES");
  });

  it("accepts uploaded files as base64 and stores them under safe names", async () => {
    const seen: string[][] = [];
    const { client, tasks } = await connect({
      parse: async (p) => {
        seen.push(p);
        return demoBundle();
      },
    });
    const content_base64 = readFileSync(DEMO_FILES[1]).toString("base64");
    await auditDone(client, tasks, { files: [{ filename: "../../evil/income cert.pdf", content_base64 }] });
    expect(seen[0]).toHaveLength(1);
    expect(seen[0][0]).toMatch(/pramaan-uploads[\\/].+[\\/]01_income_cert\.pdf$/);
    expect(readFileSync(seen[0][0]).equals(readFileSync(DEMO_FILES[1]))).toBe(true);
    expect(safeUploadName("C:\\x\\..\\.hidden")).toBe("hidden.pdf");
  });
});
