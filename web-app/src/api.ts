import type { AuditReport } from "../../mcp-server/src/auditor";
import {
  buildCorrectionPack,
  ConfirmationError,
  correctionPackToMarkdown,
  PLAN_LANGS,
  type CorrectionPack,
  type PlanLang,
} from "../../mcp-server/src/correction";

export type TaskState = "queued" | "running" | "completed" | "failed";

/** Mirrors TraceEvent in mcp-server/src/tasks.ts (kept here so the browser bundle has no Node types). */
export type TraceStep = "submit_audit_bundle" | "get_audit_status" | "elicitation" | "draft_correction_pack";
export interface TraceEvent {
  step: TraceStep;
  started_at: string;
  last_at: string;
  count: number;
  status: string;
}

export interface SkillInfo {
  name: string;
  uri: string;
  description: string;
}

export interface TaskStatus {
  task_id: string;
  state: TaskState;
  progress: number;
  stage: string;
  error: string | null;
  files: string[];
  report: AuditReport | null;
  trace?: TraceEvent[];
}

export type ConfirmationResult =
  | { status: "DRAFTED"; pack: CorrectionPack; markdown: string }
  | { status: "DECLINED" | "NO_CONFLICT"; message: string };

export class ApiError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/**
 * Static demo build (GitHub Pages, VITE_STATIC=1): there is no server, so the bundled demo audit
 * (real engine output, generated at build time) is replayed and the confirmation gate runs the
 * same buildCorrectionPack code in the browser. Uploading your own PDFs needs the full app.
 */
const STATIC = import.meta.env.VITE_STATIC === "1";
const staticTrace: TraceEvent[] = [];
let staticStart = 0;

function staticRecord(step: TraceStep, status: string) {
  const at = new Date().toISOString();
  const last = staticTrace[staticTrace.length - 1];
  if (last && last.step === step) {
    last.count += 1;
    last.last_at = at;
    last.status = status;
  } else staticTrace.push({ step, started_at: at, last_at: at, count: 1, status });
}

async function staticData<T>(name: string): Promise<T> {
  const res = await fetch(`static-data/${name}`);
  if (!res.ok) throw new ApiError("STATIC_DATA_MISSING", name);
  return (await res.json()) as T;
}

async function staticCall<T>(url: string, init?: RequestInit): Promise<T> {
  const method = init?.method ?? "GET";
  const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
  if (url === "/api/skills") return staticData<{ skills: SkillInfo[] }>("skills.json") as Promise<T>;
  if (url === "/api/audits" && method === "POST") {
    if (body.demo !== true)
      throw new ApiError(
        "STATIC_DEMO",
        "This hosted demo only runs the built-in demo bundle. To audit your own PDFs, run the full app (see the GitHub README).",
      );
    const data = await staticData<{ files: string[] }>("audit.json");
    staticTrace.length = 0;
    staticStart = Date.now();
    staticRecord("submit_audit_bundle", "queued");
    return { task_id: "static-demo", files: data.files } as T;
  }
  const data = await staticData<{ files: string[]; report: AuditReport }>("audit.json");
  if (/^\/api\/audits\/[^/]+$/.test(url) && method === "GET") {
    const done = Date.now() - staticStart > 900;
    staticRecord("get_audit_status", done ? "completed" : "running");
    if (done && data.report.requires_elicitation && !staticTrace.some((e) => e.step === "elicitation")) staticRecord("elicitation", "paused");
    return {
      task_id: "static-demo",
      state: done ? "completed" : "running",
      progress: done ? 100 : 45,
      stage: "",
      error: null,
      files: data.files,
      report: done ? data.report : null,
      trace: staticTrace.map((e) => ({ ...e })),
    } as T;
  }
  if (/\/confirmation$/.test(url) && method === "POST") {
    const lang: PlanLang = PLAN_LANGS.includes(body.lang as PlanLang) ? (body.lang as PlanLang) : "hi";
    if (body.decision === "decline") {
      staticRecord("elicitation", "decline");
      staticRecord("draft_correction_pack", "DECLINED");
      return { status: "DECLINED", message: "No confirmation given, so nothing was drafted." } as T;
    }
    if (body.decision !== "accept" || typeof body.confirmed_legal_name !== "string" || typeof body.include_renewal_checklist !== "boolean")
      throw new ApiError("CONFIRMATION_REQUIRED", "Confirmation required.");
    try {
      const pack = buildCorrectionPack(data.report, {
        confirmed_legal_name: body.confirmed_legal_name,
        include_renewal_checklist: body.include_renewal_checklist,
      });
      staticRecord("elicitation", "accept");
      staticRecord("draft_correction_pack", "DRAFTED");
      return { status: "DRAFTED", pack, markdown: correctionPackToMarkdown(pack, lang) } as T;
    } catch (e) {
      if (e instanceof ConfirmationError) {
        staticRecord("draft_correction_pack", e.code);
        throw new ApiError(e.code, e.message);
      }
      throw e;
    }
  }
  throw new ApiError("NOT_FOUND", url);
}

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  if (STATIC) return staticCall<T>(url, init);
  const res = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const body = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
  if (!res.ok) throw new ApiError(body.error ?? `HTTP_${res.status}`, body.message ?? res.statusText);
  return body as T;
}

export const startDemoAudit = () =>
  call<{ task_id: string; files: string[] }>("/api/audits", { method: "POST", body: JSON.stringify({ demo: true }) });

export const startUploadAudit = (files: { filename: string; content_base64: string }[]) =>
  call<{ task_id: string; files: string[] }>("/api/audits", { method: "POST", body: JSON.stringify({ files }) });

export const getAudit = (id: string) => call<TaskStatus>(`/api/audits/${encodeURIComponent(id)}`);

export const getSkills = () => call<{ skills: SkillInfo[] }>("/api/skills").then((r) => r.skills);

export const confirm = (
  id: string,
  body:
    | { decision: "accept"; confirmed_legal_name: string; include_renewal_checklist: boolean; lang?: string }
    | { decision: "decline" },
) =>
  call<ConfirmationResult>(`/api/audits/${encodeURIComponent(id)}/confirmation`, {
    method: "POST",
    body: JSON.stringify(body),
  });

export async function fileToBase64(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary);
}

export function downloadText(filename: string, text: string, mime = "text/markdown") {
  const url = URL.createObjectURL(new Blob([text], { type: `${mime};charset=utf-8` }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Copy text to the clipboard; falls back to a hidden textarea where the async API is blocked. */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through */
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

/** Print only the affidavit (see the print-affidavit rules in index.css). */
export function printAffidavit(): void {
  const root = document.documentElement;
  const done = () => {
    root.classList.remove("print-affidavit");
    window.removeEventListener("afterprint", done);
  };
  root.classList.add("print-affidavit");
  window.addEventListener("afterprint", done);
  window.print();
  // Some browsers never fire afterprint (or print() returns at once): clean up anyway.
  setTimeout(done, 1500);
}

/** Markdown -> plain text for the .txt download. */
export function markdownToText(md: string): string {
  return md
    .replace(/^#+\s*/gm, "")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/^>\s?/gm, "")
    .replace(/^_(.+)_$/gm, "$1")
    .replace(/^---$/gm, "----------------------------------------");
}
