'use client';

import Link from 'next/link';
import { useLang } from '@/components/proxy/LangContext';
import { translations } from '@/lib/proxy-i18n';
import LangToggle from '@/components/proxy/LangToggle';

export default function ProxyLanding() {
  const { lang } = useLang();
  const T = translations[lang].landing;

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-6 text-center relative"
      style={{ background: '#1a3a6b' }}>

      <div className="absolute top-4 right-4">
        <LangToggle />
      </div>

      <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-8"
        style={{ background: '#417AC4' }}>
        <svg className="w-8 h-8 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
        </svg>
      </div>

      <h1 className="text-3xl font-bold text-white mb-3 leading-tight whitespace-pre-line">
        {T.title}
      </h1>
      <p className="text-base mb-12 whitespace-pre-line" style={{ color: '#9ec5e8' }}>
        {T.subtitle}
      </p>

      <div className="flex flex-col gap-3 w-full max-w-xs">
        <Link href="/proxy/register"
          className="w-full py-3.5 rounded-xl text-white font-semibold text-center"
          style={{ background: '#417AC4' }}>
          {T.createAccount}
        </Link>
        <Link href="/proxy/login"
          className="w-full py-3.5 rounded-xl text-white font-semibold text-center border border-white/30">
          {T.signIn}
        </Link>
      </div>
    </div>
  );
}
