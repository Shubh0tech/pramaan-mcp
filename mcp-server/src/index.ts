#!/usr/bin/env node
/**
 * Pramaan MCP server.
 *
 * Tools
 *   submit_audit_bundle    file paths and/or uploaded files (base64) -> starts a background
 *                          audit task, returns task_id immediately
 *   get_audit_status       task_id -> progress + structured AuditReport
 *   draft_correction_pack  task_id -> MCP Elicitation gate (confirmed_legal_name,
 *                          include_renewal_checklist) -> multilingual plan + affidavit draft
 * Resources
 *   skill://pramaan/<skill>/SKILL.md   the three domain Skills, served over MCP
 */

import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";

import { formatCitation, UNVERIFIED } from "./auditor.js";
import {
  buildCorrectionPack,
  ConfirmationError,
  correctionPackToMarkdown,
  type HumanConfirmation,
} from "./correction.js";
import { listSkills } from "./skills.js";
import { AuditTaskManager, DEMO_FILES } from "./tasks.js";
import { saveUploads } from "./uploads.js";

export { listSkills } from "./skills.js";
export { safeUploadName } from "./uploads.js";

export const SERVER_NAME = "pramaan";
export const SERVER_VERSION = "0.1.0";

function json(data: unknown, isError = false): CallToolResult {
  return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }], isError };
}

export interface CreateServerOptions {
  tasks?: AuditTaskManager;
}

export async function createServer(opts: CreateServerOptions = {}) {
  const tasks = opts.tasks ?? new AuditTaskManager();
  const server = new McpServer(
    { name: SERVER_NAME, version: SERVER_VERSION },
    {
      instructions:
        "Pramaan audits Indian scholarship documents against scheme rules. Call submit_audit_bundle, " +
        "poll get_audit_status until completed, explain findings using ONLY their citations, and call " +
        "draft_correction_pack (which asks the user to confirm their legal name) before writing any " +
        "affidavit or appeal. Never invent a clause, page or value: say UNVERIFIED instead.",
    },
  );

  // ---------------------------------------------------------- skills over MCP
  for (const skill of await listSkills()) {
    server.registerResource(
      `skill-${skill.name}`,
      `skill://pramaan/${skill.name}/SKILL.md`,
      { title: `Skill: ${skill.name}`, description: skill.description, mimeType: "text/markdown" },
      async (uri) => ({
        contents: [{ uri: uri.href, mimeType: "text/markdown", text: await readFile(skill.file, "utf8") }],
      }),
    );
  }

  // ---------------------------------------------------------- submit_audit_bundle
  server.registerTool(
    "submit_audit_bundle",
    {
      title: "Submit audit bundle",
      description:
        "Start a background audit of scholarship PDFs (scheme rules + income certificate + marksheet + " +
        "domicile certificate). Accepts local file paths, uploaded files as base64, or the built-in " +
        "synthetic demo bundle. Returns a task_id immediately; poll get_audit_status.",
      inputSchema: {
        file_paths: z.array(z.string()).optional().describe("Absolute paths to PDF files on this machine"),
        files: z
          .array(z.object({ filename: z.string(), content_base64: z.string() }))
          .optional()
          .describe("Uploaded PDF files, base64-encoded"),
        use_demo_bundle: z.boolean().optional().describe("Audit the 4 synthetic demo PDFs"),
      },
    },
    async ({ file_paths, files, use_demo_bundle }) => {
      try {
        const paths = [
          ...(use_demo_bundle ? DEMO_FILES : []),
          ...(file_paths ?? []),
          ...(files?.length ? await saveUploads(files) : []),
        ];
        if (paths.length === 0) {
          return json({ error: "NO_FILES", message: "Give file_paths, files, or use_demo_bundle: true." }, true);
        }
        const task = tasks.submit(paths);
        return json({
          task_id: task.task_id,
          state: task.state,
          files: task.files.map((f) => path.basename(f)),
          next: "Call get_audit_status with this task_id until state is completed.",
        });
      } catch (e) {
        return json({ error: "SUBMIT_FAILED", message: (e as Error).message }, true);
      }
    },
  );

  // ---------------------------------------------------------- get_audit_status
  server.registerTool(
    "get_audit_status",
    {
      title: "Get audit status",
      description: "Progress of an audit task and, once completed, its structured AuditReport.",
      inputSchema: { task_id: z.string() },
    },
    async ({ task_id }) => {
      const task = tasks.get(task_id);
      if (!task) return json({ error: "TASK_NOT_FOUND", task_id }, true);
      tasks.record(task_id, "get_audit_status", task.state);
      const summary = task.report
        ? task.report.findings
            .filter((f) => f.severity !== "PASS")
            .map((f) => `[${f.severity}] ${f.message} (${formatCitation(f.rule_citation)})`)
        : [];
      return json({
        task_id: task.task_id,
        state: task.state,
        progress: task.progress,
        stage: task.stage,
        error: task.error,
        summary,
        report: task.report,
        trace: tasks.get(task_id)?.trace ?? [],
      });
    },
  );

  // ---------------------------------------------------------- draft_correction_pack
  server.registerTool(
    "draft_correction_pack",
    {
      title: "Draft correction pack (requires human confirmation)",
      description:
        "After a completed audit, ask the user (MCP Elicitation) to confirm their legal name and whether " +
        "to include income-certificate renewal steps, then return an action plan (English, Hindi, Tamil, " +
        "Telugu, Bengali, Marathi) and a " +
        "correction affidavit DRAFT. Produces nothing without that confirmation.",
      inputSchema: { task_id: z.string() },
    },
    async ({ task_id }) => {
      const task = tasks.get(task_id);
      if (!task) return json({ error: "TASK_NOT_FOUND", task_id }, true);
      if (task.state !== "completed" || !task.report) {
        return json({ error: "AUDIT_NOT_COMPLETE", state: task.state, progress: task.progress }, true);
      }
      const report = task.report;
      if (!report.requires_elicitation) {
        tasks.record(task_id, "draft_correction_pack", "NO_CONFLICT");
        return json({
          status: "NO_CONFLICT",
          message: "No name or date conflict was found, so no correction affidavit is needed.",
          verdict: report.verdict,
        });
      }

      if (!server.server.getClientCapabilities()?.elicitation) {
        tasks.record(task_id, "draft_correction_pack", "ELICITATION_REQUIRED");
        return json(
          {
            error: "ELICITATION_REQUIRED",
            message:
              "This client does not support MCP Elicitation. Pramaan will not draft an affidavit without " +
              "the user's confirmation of their legal name. Use a client with elicitation support.",
          },
          true,
        );
      }

      const conflicts = report.findings
        .filter((f) => f.requires_elicitation)
        .map((f) => `• ${f.message} [${f.rule_citation === UNVERIFIED ? UNVERIFIED : formatCitation(f.rule_citation)}]`);
      const nameChoices = [...new Set(report.names_found.map((e) => String(e.value)))];
      tasks.record(task_id, "elicitation", "paused");
      const result = await server.server.elicitInput({
        mode: "form",
        message:
          "Pramaan found conflicts that need your confirmation before any affidavit is drafted:\n" +
          conflicts.join("\n") +
          `\n\nNames found in your documents: ${nameChoices.map((n) => `"${n}"`).join(", ")}.`,
        requestedSchema: {
          type: "object",
          properties: {
            confirmed_legal_name: {
              type: "string",
              title: "Your legal name",
              description: `Exactly as it should appear on every document. One of: ${nameChoices.join(" / ")}`,
              ...(report.canonical_name_suggestion ? { default: report.canonical_name_suggestion } : {}),
            },
            include_renewal_checklist: {
              type: "boolean",
              title: "Include income certificate renewal steps",
              default: true,
            },
          },
          required: ["confirmed_legal_name", "include_renewal_checklist"],
        },
      });

      tasks.record(task_id, "elicitation", result.action);
      if (result.action !== "accept" || !result.content) {
        const status = result.action === "decline" ? "DECLINED" : "CANCELLED";
        tasks.record(task_id, "draft_correction_pack", status);
        return json({
          status,
          message: "No confirmation given, so no affidavit or action plan was drafted.",
        });
      }
      const confirmation: HumanConfirmation = {
        confirmed_legal_name: String(result.content.confirmed_legal_name ?? ""),
        include_renewal_checklist: result.content.include_renewal_checklist === true,
      };
      try {
        const pack = buildCorrectionPack(report, confirmation);
        tasks.record(task_id, "draft_correction_pack", "DRAFTED");
        return {
          content: [
            { type: "text", text: correctionPackToMarkdown(pack) },
            { type: "text", text: JSON.stringify({ status: "DRAFTED", pack }, null, 2) },
          ],
        };
      } catch (e) {
        if (e instanceof ConfirmationError) {
          tasks.record(task_id, "draft_correction_pack", e.code);
          return json({ error: e.code, message: e.message }, true);
        }
        throw e;
      }
    },
  );

  return { server, tasks };
}

async function main() {
  const { server } = await createServer();
  await server.connect(new StdioServerTransport());
  console.error(`${SERVER_NAME} MCP server ${SERVER_VERSION} running on stdio`);
}

const invokedDirectly =
  process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
