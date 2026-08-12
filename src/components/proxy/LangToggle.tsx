'use client';

import { useLang } from './LangContext';
import type { Lang } from '@/lib/proxy-i18n';

const langs: { code: Lang; label: string }[] = [
  { code: 'en', label: 'EN' },
  { code: 'vi', label: 'VI' },
  { code: 'th', label: 'TH' },
];

export default function LangToggle({ compact = false }: { compact?: boolean }) {
  const { lang, setLang } = useLang();

  return (
    <div className="flex items-center rounded-lg overflow-hidden border"
      style={{ borderColor: compact ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.3)' }}>
      {langs.map((l, i) => (
        <div key={l.code} className="flex items-center">
          {i > 0 && <div style={{ width: '1px', background: 'rgba(255,255,255,0.2)', alignSelf: 'stretch' }} />}
          <button
            onClick={() => setLang(l.code)}
            className="px-2.5 py-1 text-xs font-semibold transition-colors"
            style={{
              background: lang === l.code ? 'rgba(255,255,255,0.25)' : 'transparent',
              color: lang === l.code ? 'white' : 'rgba(255,255,255,0.55)',
            }}>
            {l.label}
          </button>
        </div>
      ))}
    </div>
  );
}
