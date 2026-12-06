import { useEffect, useMemo, useRef, useState } from "react";

import type { AuditReport, Finding } from "../../../mcp-server/src/auditor";
import type { ActionItem, CorrectionPack } from "../../../mcp-server/src/correction";
import { downloadText, markdownToText, type TaskStatus } from "../api";
import { type Lang, localizeFinding, severityLabel, STRINGS, verdictLabel } from "../i18n";
import { PanelHeading } from "./EvidencePanel";
import { MarkdownView } from "./MarkdownView";
import { Card, CitationChip, Dot, SectionLabel, Spinner } from "./ui";

export type GateState =
  | { kind: "open" }
  | { kind: "submitting" }
  | { kind: "declined" }
  | { kind: "drafted"; pack: CorrectionPack; markdown: string };

export function AuditPanel({
  lang,
  task,
  gate,
  gateError,
  onConfirm,
  onDecline,
  onReopen,
}: {
  lang: Lang;
  task: TaskStatus | null;
  gate: GateState;
  gateError: string | null;
  onConfirm: (name: string, renewal: boolean) => void;
  onDecline: () => void;
  onReopen: () => void;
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
        {task && <ProgressCard task={task} lang={lang} />}
        {task?.state === "failed" && (
          <Card tone="wash">
            <p className="font-semibold text-critical">{t.errorTitle}</p>
            <p className="mt-1 text-sm text-ink-2">{task.error}</p>
          </Card>
        )}
        {report && <TrapsCard report={report} lang={lang} />}
        {report && report.requires_elicitation && (gate.kind === "open" || gate.kind === "submitting") && (
          <ElicitationGate report={report} lang={lang} busy={gate.kind === "submitting"} error={gateError} onConfirm={onConfirm} onDecline={onDecline} />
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
        {gate.kind === "drafted" && <Outcome pack={gate.pack} markdown={gate.markdown} lang={lang} />}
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

function ProgressCard({ task, lang }: { task: TaskStatus; lang: Lang }) {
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
        <span className="-mt-4 font-mono text-xs text-ink-3">task_id {task.task_id.slice(0, 8)}…</span>
      </div>
      <div className="flex items-baseline justify-between gap-4">
        <p className="text-[15px] font-medium text-ink">{task.stage}</p>
        <p className="font-mono text-sm font-semibold text-ink">{task.progress}%</p>
      </div>
      <div
        className="mt-3 h-2.5 overflow-hidden rounded-full bg-wash ring-1 ring-line ring-inset"
        role="progressbar"
        aria-valuenow={task.progress}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className={`h-full rounded-full transition-[width] duration-500 ease-out ${task.state === "failed" ? "bg-critical" : "bg-accent"} ${live ? "bar-live" : ""}`}
          style={{ width: `${Math.max(task.progress, 4)}%` }}
        />
      </div>
      <ol className="mt-4 flex gap-6 text-sm">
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

function TrapsCard({ report, lang }: { report: AuditReport; lang: Lang }) {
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
          <TrapRow key={`${f.check}-${f.code}-${i}`} f={f} lang={lang} index={i} />
        ))}
      </ul>
      {passed.length > 0 && (
        <div className="mt-6 border-t border-line pt-5">
          <SectionLabel>{t.passedTitle}</SectionLabel>
          <ul className="grid grid-cols-1 gap-2 xl:grid-cols-2">
            {passed.map((f, i) => {
              const l = localizeFinding(f, lang);
              return (
                <li key={`${f.code}-${i}`} className="flex items-start gap-2.5 text-sm">
                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-pass text-[10px] text-white">✓</span>
                  <span>
                    <span className="font-medium text-ink">{l.title}</span>
                    <span className="block text-[13px] text-ink-3">{l.detail}</span>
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

function TrapRow({ f, lang, index }: { f: Finding; lang: Lang; index: number }) {
  const l = localizeFinding(f, lang);
  const tone = f.severity === "CRITICAL" ? "bg-critical-soft ring-critical/15" : "bg-warning-soft ring-warning/15";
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
      <div className="mt-3">
        <CitationChip citation={f.rule_citation} lang={lang} />
      </div>
      {f.rule_citation !== "UNVERIFIED" && (
        <blockquote className="mt-2 border-l-2 border-ink/15 pl-3 text-[13px] text-ink-3 italic" lang="en">
          “{f.rule_citation.clause_text}”
        </blockquote>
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
}: {
  report: AuditReport;
  lang: Lang;
  busy: boolean;
  error: string | null;
  onConfirm: (name: string, renewal: boolean) => void;
  onDecline: () => void;
}) {
  const t = STRINGS[lang];
  const options = useMemo(() => {
    const seen = new Map<string, string[]>();
    for (const e of report.names_found) {
      const name = String(e.value);
      seen.set(name, [...(seen.get(name) ?? []), `${e.filename} · p${e.page_number}`]);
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
              <label
                key={o.name}
                className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 transition ${
                  checked ? "border-accent bg-accent-soft" : "border-line hover:border-ink/25"
                }`}
              >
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
                <span className="ml-auto truncate font-mono text-[11px] text-ink-3">
                  {t.gateFoundIn}: {o.sources.join(", ")}
                </span>
              </label>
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

      {error && <p className="mt-4 rounded-lg bg-critical-soft px-3 py-2 text-sm text-critical">{error}</p>}

      <div className="mt-6 flex items-center gap-4">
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

function Outcome({ pack, markdown, lang }: { pack: CorrectionPack; markdown: string; lang: Lang }) {
  const t = STRINGS[lang];
  const slug = pack.confirmed_legal_name.replace(/[^A-Za-z0-9]+/g, "_");
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);
  return (
    <div ref={ref} className="scroll-mt-2 space-y-5">
      <Card>
        <div className="flex items-baseline justify-between gap-4">
          <SectionLabel>{t.planTitle}</SectionLabel>
          <p className="-mt-4 text-xs text-ink-3">
            {t.confirmedAs}: <strong className="text-ink">{pack.confirmed_legal_name}</strong>
          </p>
        </div>
        <Checklist items={pack.action_plan} lang={lang} />
        {pack.renewal_checklist.length > 0 && (
          <div className="mt-6 border-t border-line pt-5">
            <SectionLabel>{t.renewalTitle}</SectionLabel>
            <Checklist items={pack.renewal_checklist} lang={lang} />
          </div>
        )}
        <p className="mt-6 text-xs text-ink-3" lang={lang === "hi" ? "hi" : "en"}>
          {pack.disclaimer[lang]}
        </p>
      </Card>

      {pack.affidavit_markdown && (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <SectionLabel>{t.affidavitTitle}</SectionLabel>
            <div className="-mt-4 flex flex-wrap gap-2">
              <DownloadButton label={t.downloadMd} onClick={() => downloadText(`Pramaan_Affidavit_${slug}.md`, pack.affidavit_markdown!)} primary />
              <DownloadButton
                label={t.downloadTxt}
                onClick={() => downloadText(`Pramaan_Affidavit_${slug}.txt`, markdownToText(pack.affidavit_markdown!), "text/plain")}
              />
              <DownloadButton label={t.downloadPlan} onClick={() => downloadText(`Pramaan_Action_Plan_${slug}.md`, markdown)} />
            </div>
          </div>
          <div className="scroll-quiet max-h-[420px] overflow-auto rounded-xl bg-wash p-6" lang="en">
            <MarkdownView source={pack.affidavit_markdown} />
          </div>
        </Card>
      )}
    </div>
  );
}

function Checklist({ items, lang }: { items: ActionItem[]; lang: Lang }) {
  const [done, setDone] = useState<Set<number>>(new Set());
  const t = STRINGS[lang];
  return (
    <ol className="space-y-3">
      {items.map((a, i) => {
        const checked = done.has(i);
        return (
          <li key={i} className="rise" style={{ animationDelay: `${i * 70}ms` }}>
            <label className="flex cursor-pointer gap-3.5">
              <input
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
                className="mt-1 h-4 w-4 shrink-0 accent-[#C85A32]"
              />
              <span className="min-w-0">
                <span
                  lang={lang === "hi" ? "hi" : "en"}
                  className={`block text-[15px] leading-relaxed ${checked ? "text-ink-3 line-through" : "text-ink"}`}
                >
                  {a[lang]}
                </span>
                <span className="mt-1 block font-mono text-[11px] text-ink-3">
                  {t.source}: {a.citation}
                </span>
              </span>
            </label>
          </li>
        );
      })}
    </ol>
  );
}

function DownloadButton({ label, onClick, primary }: { label: string; onClick: () => void; primary?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-sm font-semibold transition ${
        primary ? "bg-ink text-white hover:bg-ink-2" : "text-ink ring-1 ring-line hover:bg-wash"
      }`}
    >
      <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d="M10 3v10m0 0-4-4m4 4 4-4M4 16h12" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {label}
    </button>
  );
}
