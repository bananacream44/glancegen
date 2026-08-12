import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { LangProvider } from '@/components/proxy/LangContext';
import { getLangFromCookie } from '@/lib/proxy-i18n';

export const metadata: Metadata = {
  title: 'Shareholder Proxy Delegation',
  description: 'Digital proxy authorization for Vietnamese retail investors',
};

export default async function ProxyLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  const lang = getLangFromCookie(cookieStore.get('proxy_lang')?.value);
  return <LangProvider initialLang={lang}>{children}</LangProvider>;
}
