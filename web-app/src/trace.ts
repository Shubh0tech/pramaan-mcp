/**
 * View model for the "MCP Trace & Active Skills" strip and the localised task stage.
 * Pure: everything is derived from the task the bridge returned (its real per-task MCP trace).
 */

import type { SkillInfo, TaskStatus, TraceEvent, TraceStep } from "./api";
import { fill, type Lang, LANGS, STRINGS } from "./i18n";

export type StepState = "done" | "active" | "pending" | "skipped";

export interface TraceStepView {
  step: TraceStep;
  /** Tool names stay as code identifiers; the elicitation pause gets a localised label. */
  label: string;
  state: StepState;
  time: string | null;
  note: string | null;
}

export interface TraceView {
  steps: TraceStepView[];
  doneCount: number;
  skills: { name: string; active: boolean }[];
}

const ORDER: TraceStep[] = ["submit_audit_bundle", "get_audit_status", "elicitation", "draft_correction_pack"];

/** The skill names shipped with the server, used before /api/skills has answered. */
export const DEFAULT_SKILLS = ["scholarship-audit", "cross-doc-check", "multilingual-explainer"];

/** Localised task stage, derived from state + progress (never the engine's English string). */
export function stageLabel(task: Pick<TaskStatus, "state" | "progress" | "files">, lang: Lang): string {
  const t = STRINGS[lang];
  if (task.state === "queued") return t.stage_queued;
  if (task.state === "failed") return t.stage_failed;
  if (task.state === "completed") return t.stage_complete;
  return task.progress >= 70 ? t.stage_checks : fill(t.stage_extract, { n: task.files.length });
}

/** "14:03:07.215" in the UI language, with Latin digits. */
export function formatTime(iso: string, lang: Lang): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const locale = LANGS.find((l) => l.id === lang)?.locale ?? "en-IN";
  return new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    fractionalSecondDigits: 3,
    hour12: false,
    numberingSystem: "latn",
  }).format(d);
}

function last(trace: TraceEvent[], step: TraceStep): TraceEvent | undefined {
  for (let i = trace.length - 1; i >= 0; i--) if (trace[i].step === step) return trace[i];
  return undefined;
}

export function traceView(task: TaskStatus, lang: Lang, skills: SkillInfo[] = []): TraceView {
  const t = STRINGS[lang];
  const trace = task.trace ?? [];
  const settled = task.state === "completed" || task.state === "failed";
  const report = task.report;
  const noGate = settled && (!report || !report.requires_elicitation);

  const steps = ORDER.map((step): TraceStepView => {
    const ev = last(trace, step);
    const label = step === "elicitation" ? t.traceElicit : step;
    const time = ev ? formatTime(step === "get_audit_status" ? ev.last_at : ev.started_at, lang) : null;
    switch (step) {
      case "submit_audit_bundle":
        return { step, label, state: ev ? "done" : "active", time, note: null };
      case "get_audit_status":
        if (!ev) return { step, label, state: settled ? "done" : "pending", time, note: settled ? null : t.tracePending };
        return { step, label, state: settled ? "done" : "active", time, note: fill(t.tracePolls, { n: ev.count }) };
      case "elicitation":
        if (noGate && !ev) return { step, label, state: "skipped", time: null, note: t.traceNotNeeded };
        if (!ev) return { step, label, state: "pending", time: null, note: t.tracePending };
        if (ev.status === "paused") return { step, label, state: "active", time, note: t.gatePaused };
        return { step, label, state: "done", time, note: ev.status === "accept" ? t.traceAccepted : t.traceDeclined };
      case "draft_correction_pack":
        if (noGate && (!ev || ev.status === "NO_CONFLICT")) return { step, label, state: "skipped", time, note: t.traceNotNeeded };
        if (!ev) return { step, label, state: "pending", time: null, note: t.tracePending };
        return {
          step,
          label,
          state: "done",
          time,
          note: ev.status === "DRAFTED" ? t.traceDrafted : ev.status === "DECLINED" || ev.status === "CANCELLED" ? t.declinedTitle : t.errorTitle,
        };
    }
  });

  // Which shipped Skills this audit has used so far: the audit playbook from the first call,
  // the cross-document check and the explainer once there is a report to compare and explain.
  const names = skills.length ? skills.map((s) => s.name) : DEFAULT_SKILLS;
  const activeWhen: Record<string, boolean> = {
    "scholarship-audit": true,
    "cross-doc-check": Boolean(report),
    "multilingual-explainer": Boolean(report),
  };

  return {
    steps,
    doneCount: steps.filter((s) => s.state === "done" || s.state === "skipped").length,
    skills: names.map((name) => ({ name, active: activeWhen[name] ?? false })),
  };
}
