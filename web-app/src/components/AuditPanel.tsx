import { useEffect, useMemo, useRef, useState } from "react";

import type { AuditReport, Finding } from "../../../mcp-server/src/auditor";
import type { ActionItem, CorrectionPack } from "../../../mcp-server/src/correction";
import { copyText, downloadText, markdownToText, printAffidavit, type SkillInfo, type TaskStatus } from "../api";
import type { EvidenceTarget } from "../evidence";
import { fill, type Lang, localizeFinding, severityLabel, STRINGS, verdictLabel } from "../i18n";
import { stageLabel, traceView } from "../trace";
import { PanelHeading } from "./EvidencePanel";
import { MarkdownView } from "./MarkdownView";
import { Card, CitationChip, Dot, EvidenceChip, SectionLabel, Spinner } from "./ui";

export type GateState =
  | { kind: "open" }
  | { kind: "submitting" }
  | { kind: "declined" }
  | { kind: "drafted"; pack: CorrectionPack; markdown: string };

type Jump = (t: EvidenceTarget) => void;

export function AuditPanel({
  lang,
  task,
  gate,
  gateError,
  skills,
  onConfirm,
  onDecline,
  onReopen,
  onJump,
}: {
  lang: Lang;
  task: TaskStatus | null;
  gate: GateState;
  gateError: string | null;
  skills: SkillInfo[];
  onConfirm: (name: string, renewal: boolean) => void;
  onDecline: () => void;
  onReopen: () => void;
  onJump: Jump;
}) {
  const t = STRINGS[lang];
  const report = task?.report ?? null;
  return (
    <div className="flex min-h-0 flex-col">
      <div className="flex items-start justify-between gap-4">
        <PanelHeading title={t.auditTitle} sub={t.auditSub} />
        {report && <VerdictPill report={report} lang={lang} />}
      </div>
      <div className="scroll-quiet -mr-4 min-h-0 flex-1 space-y-5 overflow-y-auto pr-4 pb-10">
        {!task && <EmptyState lang={lang} />}
        {task && <ProgressCard task={task} lang={lang} skills={skills} />}
        {task?.state === "failed" && (
          <Card tone="wash">
            <p className="font-semibold text-critical">{t.errorTitle}</p>
            <p className="mt-1 text-sm text-ink-2" lang="en">
              {task.error}
            </p>
          </Card>
        )}
        {report && <TrapsCard report={report} lang={lang} onJump={onJump} />}
        {report && report.requires_elicitation && (gate.kind === "open" || gate.kind === "submitting") && (
          <ElicitationGate
            report={report}
            lang={lang}
            busy={gate.kind === "submitting"}
            error={gateError}
            onConfirm={onConfirm}
            onDecline={onDecline}
            onJump={onJump}
          />
        )}
        {report && report.requires_elicitation && gate.kind === "declined" && (
          <Card tone="wash">
            <p className="font-display text-lg font-semibold">{t.declinedTitle}</p>
            <p className="mt-1 text-sm text-ink-2">{t.declinedBody}</p>
            <button type="button" onClick={onReopen} className="mt-4 text-sm font-semibold text-accent hover:text-accent-dark">
              {t.reopen} →
            </button>
          </Card>
        )}
        {report && !report.requires_elicitation && report.verdict === "READY" && (
          <Card>
            <p className="font-display text-lg font-semibold text-pass">{t.noConflictTitle}</p>
            <p className="mt-1 text-sm text-ink-2">{t.noConflictBody}</p>
          </Card>
        )}
        {gate.kind === "drafted" && <Outcome pack={gate.pack} markdown={gate.markdown} lang={lang} onJump={onJump} />}
      </div>
    </div>
  );
}

function VerdictPill({ report, lang }: { report: AuditReport; lang: Lang }) {
  const tone =
    report.verdict === "REJECTION_RISK"
      ? "bg-critical text-white"
      : report.verdict === "NEEDS_REVIEW"
        ? "bg-warning text-white"
        : "bg-pass text-white";
  return (
    <span className={`rise mt-1 inline-flex shrink-0 items-center rounded-full px-4 py-1.5 text-sm font-semibold ${tone}`}>
      {verdictLabel(lang, report.verdict)}
    </span>
  );
}

function EmptyState({ lang }: { lang: Lang }) {
  const t = STRINGS[lang];
  return (
    <div className="flex flex-col items-start rounded-2xl border border-dashed border-line px-8 py-14">
      <p className="font-display text-2xl font-semibold text-ink">{t.emptyTitle}</p>
      <p className="mt-2 max-w-md text-[15px] leading-relaxed text-ink-3">{t.emptyBody}</p>
      <ol className="mt-8 grid w-full grid-cols-3 gap-3 text-sm">
        {[t.stepExtract, t.stepChecks, t.gateTitle].map((s, i) => (
          <li key={s} className="rounded-xl bg-wash px-4 py-3 text-ink-2">
            <span className="font-mono text-xs text-accent">0{i + 1}</span>
            <p className="mt-1 font-medium">{s}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}

function ProgressCard({ task, lang, skills }: { task: TaskStatus; lang: Lang; skills: SkillInfo[] }) {
  const t = STRINGS[lang];
  const live = task.state === "queued" || task.state === "running";
  const steps = [
    { label: t.stepExtract, done: task.progress >= 70 },
    { label: t.stepChecks, done: task.progress >= 100 },
    { label: t.stepReport, done: task.state === "completed" },
  ];
  return (
    <Card>
      <div className="flex items-center justify-between gap-4">
        <SectionLabel>{t.task}</SectionLabel>
        <span className="-mt-4 font-mono text-xs text-ink-3">
          {t.taskId} {task.task_id.slice(0, 8)}…
        </span>
      </div>
      <div className="flex items-baseline justify-between gap-4">
        <p className="text-[15px] font-medium text-ink" aria-live="polite">
          {stageLabel(task, lang)}
        </p>
        <p className="font-mono text-sm font-semibold text-ink">{task.progress}%</p>
      </div>
      <div
        className="mt-3 h-2.5 overflow-hidden rounded-full bg-wash ring-1 ring-line ring-inset"
        role="progressbar"
        aria-label={t.task}
        aria-valuenow={task.progress}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className={`h-full rounded-full transition-[width] duration-500 ease-out ${task.state === "failed" ? "bg-critical" : "bg-accent"} ${live ? "bar-live" : ""}`}
          style={{ width: `${Math.max(task.progress, 4)}%` }}
        />
      </div>
      <TraceStrip task={task} lang={lang} skills={skills} />
      <ol className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
        {steps.map((s) => (
          <li key={s.label} className={`flex items-center gap-2 ${s.done ? "text-ink" : "text-ink-3"}`}>
            <span className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] ${s.done ? "bg-ink text-white" : "ring-1 ring-line"}`}>
              {s.done ? "✓" : ""}
            </span>
            {s.label}
          </li>
        ))}
      </ol>
    </Card>
  );
}

/** Collapsible strip: the live MCP call sequence for this task, plus the Skills in play. */
function TraceStrip({ task, lang, skills }: { task: TaskStatus; lang: Lang; skills: SkillInfo[] }) {
  const t = STRINGS[lang];
  const [open, setOpen] = useState(true);
  const view = traceView(task, lang, skills);
  const id = `trace-${task.task_id.slice(0, 8)}`;
  return (
    <div className="mt-3 rounded-xl border border-line bg-wash/70">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2 text-left hover:bg-wash focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
      >
        <span className="flex h-5 w-5 items-center justify-center rounded-md bg-ink font-mono text-[9px] font-bold text-white" aria-hidden>
          ⌁
        </span>
        <span className="text-[13px] font-semibold text-ink">{t.traceTitle}</span>
        <span className="font-mono text-[11px] text-ink-3">{fill(t.traceSteps, { n: view.doneCount })}</span>
        <span className="ml-auto flex items-center gap-1.5 text-[12px] font-medium text-ink-3">
          {open ? t.traceHide : t.traceShow}
          <svg aria-hidden viewBox="0 0 20 20" className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2">
            <path d="m5.5 8 4.5 4.5L14.5 8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </button>
      {open && (
        <div id={id} className="border-t border-line px-3.5 pt-2.5 pb-3">
          <ol className="flex flex-wrap items-stretch gap-y-2 text-[11px]" aria-label={t.traceTitle}>
            {view.steps.map((s, i) => (
              <li key={s.step} className="flex items-center">
                {i > 0 && (
                  <span aria-hidden className={`px-1.5 text-[13px] ${s.state === "pending" ? "text-line" : "text-accent"}`}>
                    →
                  </span>
                )}
                <span
                  data-trace-step={s.step}
                  data-trace-state={s.state}
                  className={`flex flex-col rounded-lg px-2.5 py-1.5 ring-1 ring-inset ${
                    s.state === "done"
                      ? "bg-paper ring-line"
                      : s.state === "active"
                        ? "bg-accent-soft ring-accent/40"
                        : s.state === "skipped"
                          ? "bg-transparent ring-line/70"
                          : "bg-transparent opacity-70 ring-line"
                  }`}
                >
                  <span className={`flex items-center gap-1.5 font-mono font-semibold ${s.state === "pending" || s.state === "skipped" ? "text-ink-3" : "text-ink"}`}>
                    <StepDot state={s.state} />
                    {s.label}
                  </span>
                  <span className="mt-0.5 flex gap-1.5 text-ink-3">
                    {s.time && <time className="font-mono tabular-nums">{s.time}</time>}
                    {s.note && <span>{s.note}</span>}
                  </span>
                </span>
              </li>
            ))}
          </ol>
          {view.skills.length > 0 && (
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[11px] font-semibold tracking-wide text-ink-3">{t.skillsLabel}</span>
              {view.skills.map((s) => (
                <span
                  key={s.name}
                  data-skill={s.name}
                  data-active={s.active}
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[11px] ring-1 ring-inset ${
                    s.active ? "bg-ink text-white ring-ink" : "bg-paper text-ink-3 ring-line"
                  }`}
                >
                  <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${s.active ? "bg-accent" : "bg-line"}`} />
                  {s.name}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function StepDot({ state }: { state: "done" | "active" | "pending" | "skipped" }) {
  if (state === "done") return <span aria-hidden className="text-pass">✓</span>;
  if (state === "active") return <span aria-hidden className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />;
  return <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-line" />;
}

function TrapsCard({ report, lang, onJump }: { report: AuditReport; lang: Lang; onJump: Jump }) {
  const t = STRINGS[lang];
  const traps = report.findings.filter((f) => f.severity !== "PASS");
  const passed = report.findings.filter((f) => f.severity === "PASS");
  return (
    <Card>
      <SectionLabel>
        {t.trapsTitle} · {traps.length}
      </SectionLabel>
      {traps.length === 0 && <p className="text-ink-2">{t.trapsNone}</p>}
      <ul className="space-y-4">
        {traps.map((f, i) => (
          <TrapRow key={`${f.check}-${f.code}-${i}`} f={f} lang={lang} index={i} onJump={onJump} />
        ))}
      </ul>
      {passed.length > 0 && (
        <div className="mt-6 border-t border-line pt-5">
          <SectionLabel>{t.passedTitle}</SectionLabel>
          <ul className="grid grid-cols-1 gap-3 xl:grid-cols-2">
            {passed.map((f, i) => {
              const l = localizeFinding(f, lang);
              return (
                <li key={`${f.code}-${i}`} className="flex items-start gap-2.5 text-sm">
                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-pass text-[10px] text-white">✓</span>
                  <span className="min-w-0">
                    <span className="font-medium text-ink">{l.title}</span>
                    <span className="block text-[13px] text-ink-3">{l.detail}</span>
                    <span className="mt-1 block">
                      <CitationChip citation={f.rule_citation} lang={lang} onJump={onJump} />
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Card>
  );
}

function TrapRow({ f, lang, index, onJump }: { f: Finding; lang: Lang; index: number; onJump: Jump }) {
  const t = STRINGS[lang];
  const l = localizeFinding(f, lang);
  const tone = f.severity === "CRITICAL" ? "bg-critical-soft ring-critical/15" : "bg-warning-soft ring-warning/15";
  const evidence = f.evidence.filter((e) => e.flagged !== false);
  return (
    <li className={`rise rounded-xl p-4 ring-1 ring-inset ${tone}`} style={{ animationDelay: `${index * 90}ms` }}>
      <div className="flex items-center gap-2">
        <Dot severity={f.severity} />
        <span className={`text-xs font-bold tracking-wider uppercase ${f.severity === "CRITICAL" ? "text-critical" : "text-warning"}`}>
          {severityLabel(lang, f.severity)}
        </span>
        <span className="text-[15px] font-semibold text-ink">{l.title}</span>
      </div>
      <p className="mt-1.5 text-[14.5px] leading-relaxed text-ink-2">{l.detail}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <CitationChip citation={f.rule_citation} lang={lang} onJump={onJump} />
        {evidence.map((e) => (
          <EvidenceChip
            key={`${e.filename}-${e.page_number}-${e.field}`}
            target={{ filename: e.filename, kind: "field", key: e.field, page_number: e.page_number }}
            lang={lang}
            onJump={onJump}
          />
        ))}
      </div>
      {f.rule_citation !== "UNVERIFIED" && (
        <figure className="mt-2.5">
          <figcaption className="text-[10.5px] font-semibold tracking-wide text-ink-3">{t.verbatimQuote}</figcaption>
          <blockquote className="mt-0.5 border-l-2 border-ink/15 pl-3 text-[13px] text-ink-3 italic" lang="en">
            “{f.rule_citation.clause_text}”
          </blockquote>
        </figure>
      )}
    </li>
  );
}

function ElicitationGate({
  report,
  lang,
  busy,
  error,
  onConfirm,
  onDecline,
  onJump,
}: {
  report: AuditReport;
  lang: Lang;
  busy: boolean;
  error: string | null;
  onConfirm: (name: string, renewal: boolean) => void;
  onDecline: () => void;
  onJump: Jump;
}) {
  const t = STRINGS[lang];
  const options = useMemo(() => {
    const seen = new Map<string, EvidenceTarget[]>();
    for (const e of report.names_found) {
      const name = String(e.value);
      seen.set(name, [...(seen.get(name) ?? []), { filename: e.filename, kind: "field", key: e.field, page_number: e.page_number }]);
    }
    return [...seen.entries()].map(([name, sources]) => ({ name, sources }));
  }, [report]);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const id = setTimeout(() => ref.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 900);
    return () => clearTimeout(id);
  }, []);
  const [name, setName] = useState<string | null>(null);
  const [renewal, setRenewal] = useState(false);
  const hasExpiry = report.findings.some((f) => f.code === "NEAR_EXPIRY" || f.code === "EXPIRED");

  return (
    <div ref={ref}>
      <Card tone="accent">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-accent text-white">
            <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor">
              <rect x="5" y="4" width="3.2" height="12" rx="1" />
              <rect x="11.8" y="4" width="3.2" height="12" rx="1" />
            </svg>
          </span>
          <div>
            <p className="text-[11px] font-semibold tracking-[0.14em] text-accent uppercase">{t.gatePaused}</p>
            <h3 className="font-display text-xl font-semibold text-ink">{t.gateTitle}</h3>
          </div>
        </div>
        <p className="mt-3 text-[14.5px] leading-relaxed text-ink-2">{t.gateIntro}</p>

        <fieldset className="mt-5">
          <legend className="mb-2.5 text-sm font-semibold text-ink">{t.gateNameQ}</legend>
          <div className="space-y-2">
            {options.map((o) => {
              const checked = name === o.name;
              const suggested = o.name === report.canonical_name_suggestion;
              return (
                <div
                  key={o.name}
                  className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border px-4 py-3 transition ${
                    checked ? "border-accent bg-accent-soft" : "border-line hover:border-ink/25"
                  }`}
                >
                  <label className="flex cursor-pointer items-center gap-3">
                    <input
                      type="radio"
                      name="legal-name"
                      value={o.name}
                      checked={checked}
                      onChange={() => setName(o.name)}
                      className="h-4 w-4 accent-[#C85A32]"
                    />
                    <span className="text-[16px] font-semibold text-ink">{o.name}</span>
                    {suggested && (
                      <span className="rounded-full bg-ink px-2 py-0.5 text-[10px] font-semibold tracking-wide text-white uppercase">
                        {t.gateSuggested}
                      </span>
                    )}
                  </label>
                  <span className="ml-auto flex flex-wrap items-center justify-end gap-1.5">
                    <span className="text-[11px] text-ink-3">{t.gateFoundIn}:</span>
                    {o.sources.map((src) => (
                      <button
                        key={`${src.filename}-${src.page_number}`}
                        type="button"
                        title={t.showInDoc}
                        aria-label={`${t.showInDoc}: ${src.filename}, ${t.page} ${src.page_number}`}
                        onClick={() => onJump(src)}
                        className="rounded-md px-1.5 py-0.5 font-mono text-[11px] text-ink-3 ring-1 ring-line ring-inset transition hover:bg-paper hover:text-accent-dark focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
                      >
                        {src.filename} · {t.page} {src.page_number}
                      </button>
                    ))}
                  </span>
                </div>
              );
            })}
          </div>
        </fieldset>

        {hasExpiry && (
          <label className="mt-4 flex cursor-pointer items-center gap-3 rounded-xl bg-wash px-4 py-3">
            <input type="checkbox" checked={renewal} onChange={(e) => setRenewal(e.target.checked)} className="h-4 w-4 accent-[#C85A32]" />
            <span className="text-[15px] font-medium text-ink">{t.gateRenewal}</span>
          </label>
        )}

        {error && (
          <p className="mt-4 rounded-lg bg-critical-soft px-3 py-2 text-sm text-critical" lang="en">
            {error}
          </p>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-4">
          <button
            type="button"
            disabled={!name || busy}
            onClick={() => name && onConfirm(name, renewal)}
            className="inline-flex h-11 items-center gap-2 rounded-full bg-accent px-6 text-[15px] font-semibold text-white transition hover:bg-accent-dark disabled:cursor-not-allowed disabled:opacity-40"
          >
            {busy && <Spinner />}
            {t.gateConfirm}
          </button>
          <button type="button" disabled={busy} onClick={onDecline} className="text-sm font-medium text-ink-3 hover:text-ink">
            {t.gateDecline}
          </button>
        </div>
      </Card>
    </div>
  );
}

function Outcome({ pack, markdown, lang, onJump }: { pack: CorrectionPack; markdown: string; lang: Lang; onJump: Jump }) {
  const t = STRINGS[lang];
  const slug = pack.confirmed_legal_name.replace(/[^A-Za-z0-9]+/g, "_");
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);
  return (
    <div ref={ref} className="scroll-mt-2 space-y-5">
      <Card>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <SectionLabel>{t.planTitle}</SectionLabel>
          <p className="-mt-4 text-xs text-ink-3">
            {t.confirmedAs}: <strong className="text-ink">{pack.confirmed_legal_name}</strong>
          </p>
        </div>
        <Checklist items={pack.action_plan} lang={lang} onJump={onJump} />
        {pack.renewal_checklist.length > 0 && (
          <div className="mt-6 border-t border-line pt-5">
            <SectionLabel>{t.renewalTitle}</SectionLabel>
            <Checklist items={pack.renewal_checklist} lang={lang} onJump={onJump} />
          </div>
        )}
        <p className="mt-6 text-xs text-ink-3" lang={lang}>
          {pack.disclaimer[lang]}
        </p>
      </Card>

      {pack.affidavit_markdown && <AffidavitCard affidavit={pack.affidavit_markdown} markdown={markdown} slug={slug} lang={lang} />}
    </div>
  );
}

function AffidavitCard({ affidavit, markdown, slug, lang }: { affidavit: string; markdown: string; slug: string; lang: Lang }) {
  const t = STRINGS[lang];
  const [copy, setCopy] = useState<"idle" | "copied" | "failed">("idle");
  useEffect(() => {
    if (copy === "idle") return;
    const id = setTimeout(() => setCopy("idle"), 2000);
    return () => clearTimeout(id);
  }, [copy]);
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SectionLabel>{t.affidavitTitle}</SectionLabel>
        <div className="-mt-4 flex flex-wrap gap-2">
          <ActionButton
            label={copy === "copied" ? t.copied : copy === "failed" ? t.copyFailed : t.copy}
            icon={copy === "copied" ? "check" : "copy"}
            tone={copy === "copied" ? "done" : "plain"}
            onClick={async () => setCopy((await copyText(affidavit)) ? "copied" : "failed")}
            live
          />
          <ActionButton label={t.print} icon="print" onClick={printAffidavit} />
          <ActionButton label={t.downloadMd} icon="download" tone="primary" onClick={() => downloadText(`Pramaan_Affidavit_${slug}.md`, affidavit)} />
          <ActionButton
            label={t.downloadTxt}
            icon="download"
            onClick={() => downloadText(`Pramaan_Affidavit_${slug}.txt`, markdownToText(affidavit), "text/plain")}
          />
          <ActionButton label={t.downloadPlan} icon="download" onClick={() => downloadText(`Pramaan_Action_Plan_${slug}.md`, markdown)} />
        </div>
      </div>
      <div id="affidavit-print" className="scroll-quiet max-h-[420px] overflow-auto rounded-xl bg-wash p-6" lang="en">
        <MarkdownView source={affidavit} />
      </div>
    </Card>
  );
}

function Checklist({ items, lang, onJump }: { items: ActionItem[]; lang: Lang; onJump: Jump }) {
  const [done, setDone] = useState<Set<number>>(new Set());
  const t = STRINGS[lang];
  return (
    <ol className="space-y-3">
      {items.map((a, i) => {
        const checked = done.has(i);
        return (
          <li key={i} className="rise flex gap-3.5" style={{ animationDelay: `${i * 70}ms` }}>
            <input
              id={`chk-${a.citation}-${i}`}
              type="checkbox"
              checked={checked}
              onChange={() =>
                setDone((s) => {
                  const n = new Set(s);
                  if (n.has(i)) n.delete(i);
                  else n.add(i);
                  return n;
                })
              }
              className="mt-1.5 h-4 w-4 shrink-0 cursor-pointer accent-[#C85A32]"
            />
            <span className="min-w-0">
              <label
                htmlFor={`chk-${a.citation}-${i}`}
                lang={lang}
                className={`block cursor-pointer text-[15px] leading-relaxed ${checked ? "text-ink-3 line-through" : "text-ink"}`}
              >
                {a[lang]}
              </label>
              <span className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-ink-3">
                {t.source}:
                <CitationChip
                  citation={a.ref ? { ...a.ref, clause_text: "" } : "UNVERIFIED"}
                  lang={lang}
                  onJump={onJump}
                />
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

type Icon = "download" | "copy" | "check" | "print";

function ActionButton({
  label,
  icon,
  onClick,
  tone = "plain",
  live,
}: {
  label: string;
  icon: Icon;
  onClick: () => void;
  tone?: "plain" | "primary" | "done";
  live?: boolean;
}) {
  const cls =
    tone === "primary"
      ? "bg-ink text-white hover:bg-ink-2"
      : tone === "done"
        ? "bg-pass-soft text-pass ring-1 ring-pass/30"
        : "text-ink ring-1 ring-line hover:bg-wash";
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-sm font-semibold transition focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none ${cls}`}
    >
      <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
        {icon === "download" && <path d="M10 3v10m0 0-4-4m4 4 4-4M4 16h12" strokeLinecap="round" strokeLinejoin="round" />}
        {icon === "copy" && (
          <>
            <rect x="7" y="7" width="9.5" height="9.5" rx="1.8" />
            <path d="M13 7V5.3A1.8 1.8 0 0 0 11.2 3.5H5.3A1.8 1.8 0 0 0 3.5 5.3v5.9A1.8 1.8 0 0 0 5.3 13H7" />
          </>
        )}
        {icon === "check" && <path d="m4.5 10.5 3.5 3.5 7.5-8" strokeLinecap="round" strokeLinejoin="round" />}
        {icon === "print" && (
          <>
            <path d="M6 7.5V3.5h8v4M6 14H4.5A1.5 1.5 0 0 1 3 12.5v-3.5A1.5 1.5 0 0 1 4.5 7.5h11A1.5 1.5 0 0 1 17 9v3.5a1.5 1.5 0 0 1-1.5 1.5H14" strokeLinejoin="round" />
            <path d="M6 11.5h8v5H6z" strokeLinejoin="round" />
          </>
        )}
      </svg>
      <span aria-live={live ? "polite" : undefined}>{label}</span>
    </button>
  );
}
