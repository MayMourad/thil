import { useLang } from '../i18n';

/** Language switch: English ⇄ Arabic. App sets <html lang dir> from the stored choice. */
export default function LangToggle({ className = '' }: { className?: string }) {
  const lang = useLang((s) => s.lang);
  const setLang = useLang((s) => s.setLang);
  const next = lang === 'ar' ? 'en' : 'ar';
  return (
    <button className={`btn sm ghost langbtn ${className}`} onClick={() => setLang(next)} lang={next} aria-label={next === 'ar' ? 'Switch to Arabic' : 'التبديل إلى الإنجليزية'} data-testid="lang-toggle">
      <span className="lang-long">{next === 'ar' ? 'العربية' : 'English'}</span>
      <span className="lang-short" aria-hidden="true">{next === 'ar' ? 'ع' : 'EN'}</span>
    </button>
  );
}
