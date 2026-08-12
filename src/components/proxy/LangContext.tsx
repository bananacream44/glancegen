'use client';

import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import type { Lang } from '@/lib/proxy-i18n';
import { getLangFromBrowser } from '@/lib/proxy-i18n';

interface LangContextType {
  lang: Lang;
  setLang: (l: Lang) => void;
}

const LangContext = createContext<LangContextType>({ lang: 'en', setLang: () => {} });

export function LangProvider({ initialLang, children }: { initialLang: Lang; children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang);

  useEffect(() => {
    const cookieMatch = document.cookie.match(/(?:^|; )proxy_lang=([^;]*)/);
    if (cookieMatch) {
      const v = cookieMatch[1];
      setLangState(v === 'vi' ? 'vi' : v === 'th' ? 'th' : 'en');
    } else {
      // No cookie yet — infer from browser locale
      const detected = getLangFromBrowser(navigator.language || '');
      setLangState(detected);
      document.cookie = `proxy_lang=${detected};path=/;max-age=${60 * 60 * 24 * 365}`;
    }
  }, []);

  function setLang(l: Lang) {
    setLangState(l);
    document.cookie = `proxy_lang=${l};path=/;max-age=${60 * 60 * 24 * 365}`;
  }

  return <LangContext.Provider value={{ lang, setLang }}>{children}</LangContext.Provider>;
}

export function useLang() {
  return useContext(LangContext);
}
