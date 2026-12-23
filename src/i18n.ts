import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { AR } from './content/ar';

export type Lang = 'en' | 'ar';
type Vars = Record<string, string | number>;

interface LangState { lang: Lang; setLang: (l: Lang) => void }

const fromUrl = (): Lang | null => {
  if (typeof window === 'undefined') return null;
  const q = new URLSearchParams(window.location.search).get('lang');
  return q === 'ar' || q === 'en' ? q : null;
};

export const useLang = create<LangState>()(
  persist((set) => ({ lang: fromUrl() ?? 'en', setLang: (lang) => set({ lang }) }), {
    name: 'thil-lang',
    merge: (persisted, current) => ({ ...current, ...(persisted as Partial<LangState>), ...(fromUrl() ? { lang: fromUrl()! } : {}) }),
  }),
);
// a ?lang=ar or ?lang=en link also remembers the choice for later visits
{
  const u = fromUrl();
  if (u) useLang.getState().setLang(u);
}

const missing = new Set<string>();
const LRI = '\u2066', PDI = '\u2069';
/** In Arabic, numbers, dates and times inserted into a sentence are isolated left-to-right so they keep their order. */
const fill = (s: string, vars?: Vars, rtl = false) => {
  if (!vars) return s;
  let out = s;
  for (const [k, v] of Object.entries(vars)) {
    const val = String(v);
    const iso = rtl && /\d/.test(val);
    if (iso) out = out.split(`{${k}}%`).join(`${LRI}${val}%${PDI}`);
    out = out.split(`{${k}}`).join(iso ? `${LRI}${val}${PDI}` : val);
  }
  return out;
};

/** Translate an English UI string. Keys are the English text; `{name}` placeholders are filled from vars. */
export function tr(lang: Lang, s: string, vars?: Vars): string {
  if (lang === 'ar') {
    const a = AR[s];
    if (a !== undefined) return fill(a, vars, true);
    if (import.meta.env.DEV && s.trim() && !missing.has(s)) {
      missing.add(s);
      (window as unknown as { __thilMissing?: string[] }).__thilMissing = [...missing];
    }
  }
  return fill(s, vars);
}

const TYPE_AR: Record<string, string> = { canopy: 'مظلة', pergola: 'عريشة', screen: 'ساتر' };
const ADJ_AR: Record<string, string> = { Recommended: 'موصى بها', Proposed: 'مقترحة', Candidate: 'مرشّحة' };

/** Translate data labels that the engine and store generate (structure, scenario and zone names). */
export function trLabel(lang: Lang, s: string): string {
  if (lang !== 'ar' || !s) return s;
  if (AR[s] !== undefined) return AR[s];
  let m = s.match(/^(Recommended|Proposed|Candidate) (canopy|pergola|screen)(?: (\d+))?$/);
  if (m) return `${TYPE_AR[m[2]]} ${ADJ_AR[m[1]]}${m[3] ? ` ${m[3]}` : ''}`;
  m = s.match(/^(Canopy|Pergola|Screen) (\d+)$/i);
  if (m) return `${TYPE_AR[m[1].toLowerCase()]} ${m[2]}`;
  m = s.match(/^(.*) copy$/);
  if (m) return `${trLabel(lang, m[1])} (نسخة)`;
  m = s.match(/^Proposal (\d+)$/);
  if (m) return `المقترح ${m[1]}`;
  return tr(lang, s);
}

/** Hook: t() for UI strings and tl() for data labels, re-rendering when the language changes. */
export function useT() {
  const lang = useLang((s) => s.lang);
  const t = (s: string, vars?: Vars) => tr(lang, s, vars);
  t.l = (s: string) => trLabel(lang, s);
  t.lang = lang;
  return t;
}

/** For non-React code. */
export const t0 = (s: string, vars?: Vars) => tr(useLang.getState().lang, s, vars);
