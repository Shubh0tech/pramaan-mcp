import { useCallback, useEffect, useRef, useState } from "react";

import {
  ApiError,
  confirm,
  fileToBase64,
  getAudit,
  getSkills,
  type SkillInfo,
  startDemoAudit,
  startUploadAudit,
  type TaskStatus,
} from "./api";
import { AuditPanel, type GateState } from "./components/AuditPanel";
import { EvidencePanel, type FocusRequest } from "./components/EvidencePanel";
import { TopBar } from "./components/TopBar";
import type { EvidenceTarget } from "./evidence";
import { isLang, type Lang } from "./i18n";

const POLL_MS = 250;

function initialLang(): Lang {
  const saved = typeof localStorage !== "undefined" ? localStorage.getItem("pramaan.lang") : null;
  // Anything unknown (including the retired "hinglish") falls back to English.
  return isLang(saved) ? saved : "en";
}

export default function App() {
  const [lang, setLang] = useState<Lang>(initialLang);
  const [task, setTask] = useState<TaskStatus | null>(null);
  const [pendingFiles, setPendingFiles] = useState<string[]>([]);
  const [isDemo, setIsDemo] = useState(false);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [gate, setGate] = useState<GateState>({ kind: "open" });
  const [gateError, setGateError] = useState<string | null>(null);
  const [skills, setSkills] = useState<SkillInfo[]>([]);
  const [focus, setFocus] = useState<FocusRequest | null>(null);
  const runId = useRef(0);
  const focusNonce = useRef(0);

  useEffect(() => {
    localStorage.setItem("pramaan.lang", lang);
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    getSkills().then(setSkills).catch(() => setSkills([]));
  }, []);

  const jumpTo = useCallback((target: EvidenceTarget) => {
    setFocus({ target, nonce: ++focusNonce.current });
  }, []);

  // Poll the background task until it settles.
  useEffect(() => {
    if (!task || task.state === "completed" || task.state === "failed") return;
    const myRun = runId.current;
    const timer = setTimeout(async () => {
      try {
        const next = await getAudit(task.task_id);
        if (runId.current === myRun) setTask(next);
      } catch (e) {
        if (runId.current === myRun) setTask({ ...task, state: "failed", error: (e as Error).message });
      }
    }, POLL_MS);
    return () => clearTimeout(timer);
  }, [task]);

  const begin = useCallback(async (start: () => Promise<{ task_id: string; files: string[] }>, demo: boolean) => {
    const myRun = ++runId.current;
    setStarting(true);
    setStartError(null);
    setGate({ kind: "open" });
    setGateError(null);
    setTask(null);
    setFocus(null);
    try {
      const res = await start();
      if (runId.current !== myRun) return;
      setIsDemo(demo);
      setPendingFiles(res.files.map((f) => (demo ? f : f.replace(/^\d{2}_/, ""))));
      setTask({ task_id: res.task_id, state: "queued", progress: 0, stage: "Queued", error: null, files: res.files, report: null });
    } catch (e) {
      if (runId.current === myRun) setStartError((e as Error).message);
    } finally {
      if (runId.current === myRun) setStarting(false);
    }
  }, []);

  const loadDemo = () => begin(startDemoAudit, true);
  const uploadFiles = async (files: File[]) => {
    const encoded = await Promise.all(files.map(async (f) => ({ filename: f.name, content_base64: await fileToBase64(f) })));
    await begin(() => startUploadAudit(encoded), false);
  };

  const onConfirm = async (name: string, renewal: boolean) => {
    if (!task) return;
    setGate({ kind: "submitting" });
    setGateError(null);
    try {
      const res = await confirm(task.task_id, {
        decision: "accept",
        confirmed_legal_name: name,
        include_renewal_checklist: renewal,
        lang,
      });
      if (res.status === "DRAFTED") setGate({ kind: "drafted", pack: res.pack, markdown: res.markdown });
      else setGate({ kind: "declined" });
    } catch (e) {
      setGate({ kind: "open" });
      setGateError(e instanceof ApiError ? e.message : String(e));
    }
  };

  const onDecline = async () => {
    if (!task) return;
    await confirm(task.task_id, { decision: "decline" }).catch(() => undefined);
    setGate({ kind: "declined" });
  };

  const busy = starting || task?.state === "queued" || task?.state === "running";

  return (
    <div className="flex h-full flex-col">
      <TopBar lang={lang} onLang={setLang} onLoadDemo={loadDemo} busy={busy} />
      {startError && (
        <div className="border-b border-critical/20 bg-critical-soft px-10 py-2.5 text-sm text-critical" role="alert">
          {startError}
        </div>
      )}
      <main className="mx-auto grid min-h-0 w-full max-w-[1760px] flex-1 grid-cols-1 gap-12 px-10 pt-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <EvidencePanel
          lang={lang}
          report={task?.report ?? null}
          pendingFiles={pendingFiles}
          isDemo={isDemo}
          onFiles={uploadFiles}
          busy={busy}
          focus={focus}
        />
        <AuditPanel
          lang={lang}
          task={task}
          gate={gate}
          gateError={gateError}
          skills={skills}
          onJump={jumpTo}
          onConfirm={onConfirm}
          onDecline={onDecline}
          onReopen={() => setGate({ kind: "open" })}
        />
      </main>
    </div>
  );
}
