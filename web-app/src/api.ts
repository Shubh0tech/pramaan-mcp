import type { AuditReport } from "../../mcp-server/src/auditor";
import type { CorrectionPack } from "../../mcp-server/src/correction";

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

async function call<T>(url: string, init?: RequestInit): Promise<T> {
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
