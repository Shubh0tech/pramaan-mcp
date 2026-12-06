/** Saving uploaded PDFs (base64) to a private temp folder. Shared by the MCP server and the web bridge. */

import { mkdir, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

export interface UploadedFile {
  filename: string;
  content_base64: string;
}

/** Keep only a safe base name: no directories, no odd characters. */
export function safeUploadName(name: string): string {
  const base = path.basename(name.replaceAll("\\", "/")).replace(/[^A-Za-z0-9._-]/g, "_");
  const trimmed = base.replace(/^\.+/, "").slice(0, 120) || "upload";
  return trimmed.toLowerCase().endsWith(".pdf") ? trimmed : `${trimmed}.pdf`;
}

export async function saveUploads(files: UploadedFile[]): Promise<string[]> {
  const dir = path.join(os.tmpdir(), "pramaan-uploads", `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  await mkdir(dir, { recursive: true });
  const out: string[] = [];
  for (const [i, f] of files.entries()) {
    const buf = Buffer.from(f.content_base64, "base64");
    if (buf.length > MAX_UPLOAD_BYTES) throw new Error(`${f.filename} is larger than 15 MB`);
    const p = path.join(dir, `${String(i + 1).padStart(2, "0")}_${safeUploadName(f.filename)}`);
    await writeFile(p, buf);
    out.push(p);
  }
  return out;
}
