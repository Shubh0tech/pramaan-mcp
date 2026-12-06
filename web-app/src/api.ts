import type { AuditReport } from "../../mcp-server/src/auditor";
import type { CorrectionPack } from "../../mcp-server/src/correction";

export type TaskState = "queued" | "running" | "completed" | "failed";

export interface TaskStatus {
  task_id: string;
  state: TaskState;
  progress: number;
  stage: string;
  error: string | null;
  files: string[];
  report: AuditReport | null;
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

export const confirm = (
  id: string,
  body: { decision: "accept"; confirmed_legal_name: string; include_renewal_checklist: boolean } | { decision: "decline" },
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

/** Markdown -> plain text for the .txt download. */
export function markdownToText(md: string): string {
  return md
    .replace(/^#+\s*/gm, "")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/^>\s?/gm, "")
    .replace(/^_(.+)_$/gm, "$1")
    .replace(/^---$/gm, "----------------------------------------");
}
