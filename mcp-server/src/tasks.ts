/**
 * Async background audit tasks + the bridge to the Python parser.
 *
 * submit() returns a task_id at once; the parse + audit runs in the background and callers
 * poll get(). Each task is independent, so concurrent submissions never share state.
 */

import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { type AuditReport, buildAuditReport, type ParseBundle } from "./auditor.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
/** Works from both src/ (tsx, vitest) and dist/ (compiled). */
export const PACKAGE_ROOT = path.resolve(HERE, "..");
export const REPO_ROOT = path.resolve(PACKAGE_ROOT, "..");
export const PARSER_PATH = path.join(PACKAGE_ROOT, "src", "parser.py");
export const SKILLS_DIR = path.join(PACKAGE_ROOT, "skills");
export const DEMO_PACK_DIR = path.join(REPO_ROOT, "demo-pack");
export const DEMO_FILES = [
  "01_scheme_rules_nsp.pdf",
  "02_income_certificate.pdf",
  "03_marksheet_iitm.pdf",
  "04_domicile_cert.pdf",
].map((f) => path.join(DEMO_PACK_DIR, f));

export type ParseFn = (paths: string[]) => Promise<ParseBundle>;

/** Run parser.py with execFile (no shell, so file names cannot inject commands). */
export function runPythonParser(
  paths: string[],
  opts: { python?: string; timeoutMs?: number } = {},
): Promise<ParseBundle> {
  const python = opts.python ?? process.env.PRAMAAN_PYTHON ?? "python";
  return new Promise((resolve, reject) => {
    execFile(
      python,
      [PARSER_PATH, ...paths],
      { timeout: opts.timeoutMs ?? 60_000, maxBuffer: 64 * 1024 * 1024, encoding: "utf8", windowsHide: true },
      (err, stdout, stderr) => {
        if (err) {
          reject(new Error(`Parser failed: ${err.message}${stderr ? `\n${stderr}` : ""}`));
          return;
        }
        try {
          const out = JSON.parse(stdout) as ParseBundle;
          if (!Array.isArray(out.documents) || !Array.isArray(out.errors)) throw new Error("bad shape");
          resolve(out);
        } catch (e) {
          reject(new Error(`Parser returned invalid JSON: ${(e as Error).message}`));
        }
      },
    );
  });
}

export type TaskState = "queued" | "running" | "completed" | "failed";

export interface AuditTask {
  task_id: string;
  state: TaskState;
  progress: number;
  stage: string;
  files: string[];
  created_at: string;
  updated_at: string;
  report: AuditReport | null;
  error: string | null;
}

export class AuditTaskManager {
  private tasks = new Map<string, AuditTask>();
  private running = new Map<string, Promise<void>>();

  constructor(
    private readonly parse: ParseFn = (p) => runPythonParser(p),
    private readonly now: () => Date = () => new Date(),
  ) {}

  submit(files: string[]): AuditTask {
    if (files.length === 0) throw new Error("submit() needs at least one file");
    const ts = this.now().toISOString();
    const task: AuditTask = {
      task_id: randomUUID(),
      state: "queued",
      progress: 0,
      stage: "Queued",
      files: [...files],
      created_at: ts,
      updated_at: ts,
      report: null,
      error: null,
    };
    this.tasks.set(task.task_id, task);
    // Defer so submit() returns the task_id before any work starts.
    const run = new Promise<void>((resolve) => setImmediate(resolve)).then(() => this.execute(task));
    this.running.set(task.task_id, run);
    return { ...task };
  }

  private update(task: AuditTask, patch: Partial<AuditTask>): void {
    Object.assign(task, patch, { updated_at: this.now().toISOString() });
  }

  private async execute(task: AuditTask): Promise<void> {
    try {
      this.update(task, { state: "running", progress: 10, stage: `Extracting text from ${task.files.length} PDF(s)` });
      const bundle = await this.parse(task.files);
      this.update(task, { progress: 70, stage: "Running deterministic checks (income, validity, name, merit)" });
      const report = buildAuditReport(bundle);
      this.update(task, { state: "completed", progress: 100, stage: "Audit complete", report });
    } catch (e) {
      this.update(task, { state: "failed", stage: "Audit failed", error: (e as Error).message });
    } finally {
      this.running.delete(task.task_id);
    }
  }

  get(taskId: string): AuditTask | undefined {
    const t = this.tasks.get(taskId);
    return t ? { ...t } : undefined;
  }

  /** Resolves once the task leaves queued/running. For tests and the web bridge. */
  async wait(taskId: string): Promise<AuditTask | undefined> {
    await this.running.get(taskId);
    return this.get(taskId);
  }

  list(): AuditTask[] {
    return [...this.tasks.values()].map((t) => ({ ...t }));
  }
}
