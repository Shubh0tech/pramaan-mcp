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
      <div className="flex min-w-0 items-center gap-4">
        <img src="/favicon.svg" alt="" className="h-9 w-9" />
        <div className="min-w-0 leading-tight">
          <h1 className="font-display text-[28px] font-semibold tracking-tight text-ink">Pramaan</h1>
          <p className="truncate text-[13px] text-ink-3">{t.tagline}</p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-3">
        <button
          type="button"
          onClick={onLoadDemo}
          disabled={busy}
          className="inline-flex h-11 items-center gap-2.5 rounded-full bg-accent px-6 text-[15px] font-semibold text-white shadow-sm transition hover:bg-accent-dark focus-visible:ring-4 focus-visible:ring-accent/25 focus-visible:outline-none disabled:cursor-wait disabled:opacity-70"
        >
          {busy ? <Spinner /> : <DocIcon />}
          {t.loadDemo}
        </button>
        <LanguageSelect lang={lang} onLang={onLang} label={t.langLabel} />
      </div>
    </header>
  );
}

/**
 * A native <select> (keyboard, screen-reader and mobile friendly) dressed with a globe icon.
 * Each option is labelled in its own script.
 */
function LanguageSelect({ lang, onLang, label }: { lang: Lang; onLang: (l: Lang) => void; label: string }) {
  return (
    <label className="relative inline-flex h-11 items-center rounded-full bg-wash ring-1 ring-line transition focus-within:ring-2 focus-within:ring-accent hover:ring-ink/25">
      <span className="sr-only">{label}</span>
      <GlobeIcon />
      <select
        value={lang}
        onChange={(e) => onLang(e.target.value as Lang)}
        aria-label={label}
        className="h-full cursor-pointer appearance-none rounded-full bg-transparent pr-9 pl-10 text-[15px] font-medium text-ink focus:outline-none"
      >
        {LANGS.map((l) => (
          <option key={l.id} value={l.id} lang={l.id}>
            {l.label}
          </option>
        ))}
      </select>
      <svg aria-hidden viewBox="0 0 20 20" className="pointer-events-none absolute right-3.5 h-4 w-4 text-ink-3" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d="m5.5 8 4.5 4.5L14.5 8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </label>
  );
}

function GlobeIcon() {
  return (
    <svg aria-hidden viewBox="0 0 20 20" className="pointer-events-none absolute left-3.5 h-[18px] w-[18px] text-accent" fill="none" stroke="currentColor" strokeWidth="1.6">
      <circle cx="10" cy="10" r="7.5" />
      <path d="M2.5 10h15M10 2.5c2.1 2.2 3.2 4.7 3.2 7.5s-1.1 5.3-3.2 7.5M10 2.5C7.9 4.7 6.8 7.2 6.8 10s1.1 5.3 3.2 7.5" />
    </svg>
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
