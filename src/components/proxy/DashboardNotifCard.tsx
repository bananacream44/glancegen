'use client';

import { useLang } from '@/components/proxy/LangContext';
import { translations } from '@/lib/proxy-i18n';
import type { ProxyNotification } from '@/types/proxy';

/** Parse structured "type_key:TICKER" title — identical logic to notifications page */
function parseTitle(n: ProxyNotification, lang: 'en' | 'vi' | 'th'): string {
  const Tn = translations[lang].notifications;
  const colonIdx = n.title.indexOf(':');
  if (colonIdx > 0) {
    const key = n.title.slice(0, colonIdx);
    const ticker = n.title.slice(colonIdx + 1);
    if (key === 'new_proposal') return Tn.newProposalTitle(ticker);
    if (key === 'delegation_signed') return Tn.signedTitle(ticker);
    if (key === 'deadline_reminder') return Tn.deadlineTitle(ticker);
  }
  if (n.type === 'verification_result') return Tn.verificationTitle;
  return n.title;
}

export default function DashboardNotifCard({ n }: { n: ProxyNotification }) {
  const { lang } = useLang();
  const title = parseTitle(n, lang);
  const Tn = translations[lang].notifications;

  let message = n.message;
  const colonIdx = n.title.indexOf(':');
  if (colonIdx > 0) {
    const key = n.title.slice(0, colonIdx);
    if (key === 'new_proposal') message = Tn.newProposalMsg(n.message);
    if (key === 'delegation_signed') message = Tn.signedMsg(n.message);
    if (key === 'deadline_reminder') message = Tn.deadlineMsg(n.message);
  }

  return (
    <div className="bg-white rounded-2xl p-4 flex gap-3 items-start shadow-sm"
      style={{ borderLeft: '3px solid #417AC4' }}>
      <div className="w-2 h-2 rounded-full mt-1.5 flex-shrink-0" style={{ background: '#417AC4' }} />
      <div>
        <p className="text-sm font-semibold">{title}</p>
        <p className="text-xs text-gray-400 mt-0.5">{message}</p>
      </div>
    </div>
  );
}
