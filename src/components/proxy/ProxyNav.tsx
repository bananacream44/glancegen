'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useLang } from './LangContext';
import { translations, type Lang } from '@/lib/proxy-i18n';

export default function ProxyNav({
  fullName,
  role: roleProp,
}: {
  fullName: string;
  role?: 'shareholder' | 'firm';
}) {
  const { lang, setLang } = useLang();
  const T = translations[lang];
  const pathname = usePathname();
  const router = useRouter();
  const [unread, setUnread] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const [role, setRole] = useState<'shareholder' | 'firm' | null>(roleProp ?? null);

  useEffect(() => {
    if (!roleProp) {
      fetch('/api/proxy/auth/session')
        .then(r => r.json())
        .then(d => setRole(d.user?.role ?? null))
        .catch(() => {});
    }
    fetch('/api/proxy/notifications?count=1')
      .then(r => r.json())
      .then(d => setUnread(d.count || 0))
      .catch(() => {});
  }, [pathname, roleProp]);

  async function logout() {
    await fetch('/api/proxy/auth/logout', { method: 'POST' });
    router.push('/proxy/login');
  }

  const tabs = [
    {
      href: '/proxy/dashboard',
      label: T.nav.home,
      icon: (active: boolean) => (
        <svg className="w-6 h-6" fill={active ? 'currentColor' : 'none'} viewBox="0 0 24 24" stroke="currentColor" strokeWidth={active ? 0 : 2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
        </svg>
      ),
    },
    {
      href: '/proxy/watchlist',
      label: T.nav.watchlist,
      icon: (active: boolean) => (
        <svg className="w-6 h-6" fill={active ? 'currentColor' : 'none'} viewBox="0 0 24 24" stroke="currentColor" strokeWidth={active ? 0 : 2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
        </svg>
      ),
    },
    {
      href: '/proxy/proposals',
      label: T.nav.proposals,
      icon: (active: boolean) => (
        <svg className="w-6 h-6" fill={active ? 'currentColor' : 'none'} viewBox="0 0 24 24" stroke="currentColor" strokeWidth={active ? 0 : 2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        </svg>
      ),
    },
    {
      href: '/proxy/delegations',
      label: T.nav.proxies,
      icon: (active: boolean) => (
        <svg className="w-6 h-6" fill={active ? 'currentColor' : 'none'} viewBox="0 0 24 24" stroke="currentColor" strokeWidth={active ? 0 : 2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
        </svg>
      ),
    },
  ];

  return (
    <>
      {/* Top header */}
      <header className="fixed top-0 left-0 right-0 z-40 h-14 flex items-center justify-between px-4"
        style={{ background: '#1a3a6b', borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
        <div className="flex items-center gap-2">
          <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
          </svg>
          <span className="text-white font-bold text-sm tracking-wide">PROXY</span>
        </div>

        <div className="flex items-center gap-2">
          {/* Language toggle */}
          <div className="relative">
            <button
              onClick={() => { setLangOpen(o => !o); setMenuOpen(false); }}
              className="flex items-center gap-1 text-white hover:text-white px-2.5 py-1.5 rounded-lg text-xs font-bold tracking-wider transition-all"
              style={{ background: 'rgba(255,255,255,0.18)', border: '1px solid rgba(255,255,255,0.25)' }}>
              <svg className="w-3.5 h-3.5 opacity-80" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 5h12M9 3v2m1.048 9.5A18.022 18.022 0 016.412 9m6.088 9h7M11 21l5-10 5 10M12.751 5C11.783 10.77 8.07 15.61 3 18.129" />
              </svg>
              {lang.toUpperCase()}
            </button>
            {langOpen && (
              <div className="absolute top-full right-0 mt-1 bg-white rounded-xl shadow-lg border border-gray-100 py-1 z-50 min-w-[90px]"
                onClick={() => setLangOpen(false)}>
                {(['en', 'vi', 'th'] as Lang[]).map(l => (
                  <button key={l} onClick={() => setLang(l)}
                    className="w-full flex items-center gap-2 px-3 py-2 text-sm hover:bg-gray-50"
                    style={{ color: lang === l ? '#417AC4' : '#374151', fontWeight: lang === l ? 700 : 400 }}>
                    {l === 'en' ? '🇬🇧 EN' : l === 'vi' ? '🇻🇳 VI' : '🇹🇭 TH'}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Notification bell */}
          <Link href="/proxy/notifications" className="relative text-white/80 p-1">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
            </svg>
            {unread > 0 && (
              <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full text-white flex items-center justify-center font-bold"
                style={{ background: '#D03232', fontSize: '9px' }}>
                {unread > 9 ? '9+' : unread}
              </span>
            )}
          </Link>

          {/* Avatar + menu */}
          <button onClick={() => { setMenuOpen(o => !o); setLangOpen(false); }} className="flex items-center gap-1.5">
            <div className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold text-white"
              style={{ background: '#417AC4' }}>
              {fullName.charAt(0).toUpperCase() || '?'}
            </div>
          </button>
        </div>

        {/* Dropdown */}
        {menuOpen && (
          <div className="absolute top-full right-4 mt-1 w-48 bg-white rounded-xl shadow-lg border border-gray-100 py-1 z-50"
            onClick={() => setMenuOpen(false)}>
            <div className="px-4 py-2.5 border-b border-gray-100">
              <p className="text-xs font-semibold text-gray-800 truncate">{fullName}</p>
            </div>
            <Link href="/proxy/profile"
              className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 border-b border-gray-100">
              <svg className="w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
              Profile & Settings
            </Link>
            <button onClick={logout}
              className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-red-600 hover:bg-red-50">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
              </svg>
              {T.nav.signOut}
            </button>
          </div>
        )}
      </header>

      {/* Bottom tab bar */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 h-16 flex items-stretch border-t border-gray-200 bg-white">
        {role === 'firm' ? (
          // Firm bottom tabs
          [
            { href: '/proxy/firm/dashboard', label: 'Dashboard', icon: (active: boolean) => (
              <svg className="w-6 h-6" fill={active ? 'currentColor' : 'none'} viewBox="0 0 24 24" stroke="currentColor" strokeWidth={active ? 0 : 2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
              </svg>
            )},
            { href: '/proxy/proposals', label: 'Proposals', icon: (active: boolean) => (
              <svg className="w-6 h-6" fill={active ? 'currentColor' : 'none'} viewBox="0 0 24 24" stroke="currentColor" strokeWidth={active ? 0 : 2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
            )},
            { href: '/proxy/notifications', label: 'Alerts', icon: (active: boolean) => (
              <svg className="w-6 h-6" fill={active ? 'currentColor' : 'none'} viewBox="0 0 24 24" stroke="currentColor" strokeWidth={active ? 0 : 2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
              </svg>
            )},
            { href: '/proxy/profile', label: 'Profile', icon: (active: boolean) => (
              <svg className="w-6 h-6" fill={active ? 'currentColor' : 'none'} viewBox="0 0 24 24" stroke="currentColor" strokeWidth={active ? 0 : 2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
            )},
          ].map(tab => {
            const active = pathname.startsWith(tab.href);
            return (
              <Link key={tab.href} href={tab.href}
                className="flex-1 flex flex-col items-center justify-center gap-0.5 transition-colors"
                style={{ color: active ? '#417AC4' : '#9ca3af' }}>
                {tab.icon(active)}
                <span className="text-xs font-medium">{tab.label}</span>
              </Link>
            );
          })
        ) : (
          // Shareholder bottom tabs
          tabs.map(tab => {
            const active = pathname.startsWith(tab.href);
            return (
              <Link key={tab.href} href={tab.href}
                className="flex-1 flex flex-col items-center justify-center gap-0.5 transition-colors"
                style={{ color: active ? '#417AC4' : '#9ca3af' }}>
                {tab.icon(active)}
                <span className="text-xs font-medium">{tab.label}</span>
              </Link>
            );
          })
        )}
      </nav>
    </>
  );
}
