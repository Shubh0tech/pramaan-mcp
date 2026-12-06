import { type Lang, LANGS, STRINGS } from "../i18n";
import { Spinner } from "./ui";

export function TopBar({
  lang,
  onLang,
  onLoadDemo,
  busy,
}: {
  lang: Lang;
  onLang: (l: Lang) => void;
  onLoadDemo: () => void;
  busy: boolean;
}) {
  const t = STRINGS[lang];
  return (
    <header className="flex h-[76px] shrink-0 items-center justify-between gap-6 border-b border-line px-10">
      <div className="flex items-center gap-4">
        <img src="/favicon.svg" alt="" className="h-9 w-9" />
        <div className="leading-tight">
          <h1 className="font-display text-[28px] font-semibold tracking-tight text-ink">Pramaan</h1>
          <p className="text-[13px] text-ink-3">{t.tagline}</p>
        </div>
      </div>

      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={onLoadDemo}
          disabled={busy}
          className="inline-flex h-11 items-center gap-2.5 rounded-full bg-accent px-6 text-[15px] font-semibold text-white shadow-sm transition hover:bg-accent-dark focus-visible:ring-4 focus-visible:ring-accent/25 focus-visible:outline-none disabled:cursor-wait disabled:opacity-70"
        >
          {busy ? <Spinner /> : <DocIcon />}
          {t.loadDemo}
        </button>

        <div role="radiogroup" aria-label="Language" className="flex h-11 items-center rounded-full bg-wash p-1 ring-1 ring-line">
          {LANGS.map((l) => (
            <button
              key={l.id}
              type="button"
              role="radio"
              aria-checked={lang === l.id}
              onClick={() => onLang(l.id)}
              className={`h-9 rounded-full px-4 text-sm font-medium transition ${
                lang === l.id ? "bg-ink text-white shadow-sm" : "text-ink-2 hover:text-ink"
              }`}
            >
              {l.label}
            </button>
          ))}
        </div>
      </div>
    </header>
  );
}

function DocIcon() {
  return (
    <svg aria-hidden viewBox="0 0 20 20" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M5 2.5h6.5L15 6v11.5H5z" strokeLinejoin="round" />
      <path d="M11 2.5V6.5h4M7.5 10.5h5M7.5 13.5h5" strokeLinecap="round" />
    </svg>
  );
}
