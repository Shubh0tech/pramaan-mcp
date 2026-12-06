/**
 * Pramaan web bridge: a thin Express layer over the SAME engine the MCP server uses
 * (AuditTaskManager -> parser.py -> auditor.ts -> correction.ts). No audit logic lives here.
 *
 * The browser's Human-in-the-Loop gate plays the role of MCP Elicitation: the correction pack
 * is only built from an explicit { decision: "accept", confirmed_legal_name,
 * include_renewal_checklist } that the user submitted.
 *
 * Every browser step is also written to the task's MCP trace with the MCP step it stands for
 * (GET -> get_audit_status, the gate -> elicitation, the confirmation -> draft_correction_pack),
 * so the viewer can show the same sequence an MCP client goes through.
 */

import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import express, { type NextFunction, type Request, type Response } from "express";

import {
  buildCorrectionPack,
  ConfirmationError,
  correctionPackToMarkdown,
  PLAN_LANGS,
  type PlanLang,
} from "../../mcp-server/src/correction.js";
import { listSkills } from "../../mcp-server/src/skills.js";
import { AuditTaskManager, DEMO_FILES } from "../../mcp-server/src/tasks.js";
import { saveUploads, type UploadedFile } from "../../mcp-server/src/uploads.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(HERE, "..", "dist");
const MAX_FILES = 10;

export interface BridgeOptions {
  tasks?: AuditTaskManager;
  /** Serve the built React app from web-app/dist (production). */
  serveStatic?: boolean;
}

function isUploadList(v: unknown): v is UploadedFile[] {
  return (
    Array.isArray(v) &&
    v.every(
      (f) =>
        f &&
        typeof f === "object" &&
        typeof (f as UploadedFile).filename === "string" &&
        typeof (f as UploadedFile).content_base64 === "string",
    )
  );
}

export function createBridgeApp(opts: BridgeOptions = {}) {
  const tasks = opts.tasks ?? new AuditTaskManager();
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: process.env.PRAMAAN_MAX_BODY ?? "80mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, engine: "pramaan-mcp-server" });
  });

  // The Skills the MCP server serves as skill:// resources.
  app.get("/api/skills", async (_req, res, next) => {
    try {
      const skills = await listSkills();
      res.json({ skills: skills.map((s) => ({ name: s.name, uri: `skill://pramaan/${s.name}/SKILL.md`, description: s.description })) });
    } catch (e) {
      next(e);
    }
  });

  // Start a background audit task.
  app.post("/api/audits", async (req, res, next) => {
    try {
      const { demo, files } = (req.body ?? {}) as { demo?: unknown; files?: unknown };
      let paths: string[] = [];
      if (demo === true) {
        paths = DEMO_FILES;
      } else if (isUploadList(files) && files.length > 0) {
        if (files.length > MAX_FILES) {
          res.status(400).json({ error: "TOO_MANY_FILES", message: `Upload at most ${MAX_FILES} PDFs.` });
          return;
        }
        paths = await saveUploads(files);
      } else {
        res.status(400).json({ error: "NO_FILES", message: 'Send { "demo": true } or { "files": [{ filename, content_base64 }] }.' });
        return;
      }
      const task = tasks.submit(paths);
      res.status(202).json({ task_id: task.task_id, state: task.state, files: paths.map((p) => path.basename(p)) });
    } catch (e) {
      next(e);
    }
  });

  // Poll a task.
  app.get("/api/audits/:id", (req, res) => {
    const id = req.params.id;
    const seen = tasks.get(id);
    if (!seen) {
      res.status(404).json({ error: "TASK_NOT_FOUND" });
      return;
    }
    tasks.record(id, "get_audit_status", seen.state);
    // A finished audit with a conflict pauses at the gate, as draft_correction_pack would.
    if (seen.state === "completed" && seen.report?.requires_elicitation && !seen.trace.some((e) => e.step === "elicitation")) {
      tasks.record(id, "elicitation", "paused");
    }
    const task = tasks.get(id)!;
    res.json({
      task_id: task.task_id,
      state: task.state,
      progress: task.progress,
      stage: task.stage,
      error: task.error,
      files: task.files.map((f) => path.basename(f)),
      report: task.report,
      trace: task.trace,
    });
  });

  // The Human-in-the-Loop gate.
  app.post("/api/audits/:id/confirmation", (req, res) => {
    const task = tasks.get(req.params.id);
    if (!task) {
      res.status(404).json({ error: "TASK_NOT_FOUND" });
      return;
    }
    if (task.state !== "completed" || !task.report) {
      res.status(409).json({ error: "AUDIT_NOT_COMPLETE", state: task.state });
      return;
    }
    const body = (req.body ?? {}) as {
      decision?: unknown;
      confirmed_legal_name?: unknown;
      include_renewal_checklist?: unknown;
      lang?: unknown;
    };
    const lang: PlanLang = PLAN_LANGS.includes(body.lang as PlanLang) ? (body.lang as PlanLang) : "hi";
    if (body.decision === "decline") {
      tasks.record(task.task_id, "elicitation", "decline");
      tasks.record(task.task_id, "draft_correction_pack", "DECLINED");
      res.json({ status: "DECLINED", message: "No confirmation given, so nothing was drafted." });
      return;
    }
    if (body.decision !== "accept" || typeof body.confirmed_legal_name !== "string" || typeof body.include_renewal_checklist !== "boolean") {
      res.status(400).json({
        error: "CONFIRMATION_REQUIRED",
        message: 'Send { decision: "accept", confirmed_legal_name: string, include_renewal_checklist: boolean }.',
      });
      return;
    }
    if (!task.report.requires_elicitation) {
      tasks.record(task.task_id, "draft_correction_pack", "NO_CONFLICT");
      res.json({ status: "NO_CONFLICT", message: "No name or date conflict was found, so no affidavit is needed." });
      return;
    }
    try {
      const pack = buildCorrectionPack(task.report, {
        confirmed_legal_name: body.confirmed_legal_name,
        include_renewal_checklist: body.include_renewal_checklist,
      });
      tasks.record(task.task_id, "elicitation", "accept");
      tasks.record(task.task_id, "draft_correction_pack", "DRAFTED");
      res.json({ status: "DRAFTED", pack, markdown: correctionPackToMarkdown(pack, lang) });
    } catch (e) {
      if (e instanceof ConfirmationError) {
        tasks.record(task.task_id, "draft_correction_pack", e.code);
        res.status(422).json({ error: e.code, message: e.message });
        return;
      }
      throw e;
    }
  });

  // Read-only access to the 4 synthetic demo PDFs, by exact name only.
  app.get("/api/demo-files/:name", (req, res) => {
    const file = DEMO_FILES.find((f) => path.basename(f) === req.params.name);
    if (!file || !existsSync(file)) {
      res.status(404).json({ error: "NOT_FOUND" });
      return;
    }
    res.type("application/pdf").sendFile(file);
  });

  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "NOT_FOUND" });
  });

  if (opts.serveStatic && existsSync(DIST_DIR)) {
    app.use(express.static(DIST_DIR));
    app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(path.join(DIST_DIR, "index.html")));
  }

  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    const status = (err as { status?: number }).status ?? 500;
    res.status(status).json({ error: status === 413 ? "PAYLOAD_TOO_LARGE" : "INTERNAL_ERROR", message: err.message });
  });

  return { app, tasks };
}

const invokedDirectly =
  process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  // Local default is loopback only. Hosting (Docker, Render, Codespaces) sets PORT / PRAMAAN_BRIDGE_HOST.
  const port = Number(process.env.PRAMAAN_BRIDGE_PORT ?? process.env.PORT ?? 8787);
  const host = process.env.PRAMAAN_BRIDGE_HOST ?? "127.0.0.1";
  const { app } = createBridgeApp({ serveStatic: process.env.NODE_ENV === "production" });
  app.listen(port, host, () => {
    console.log(`Pramaan bridge listening on http://${host}:${port}`);
  });
}
