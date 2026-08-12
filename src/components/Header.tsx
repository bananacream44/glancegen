"use client";

import { useSession, signOut } from "next-auth/react";
import Image from "next/image";

export default function Header({ onAddCase }: { onAddCase: () => void }) {
  const { data: session } = useSession();

  return (
    <header className="bg-white border-b border-gray-200 px-6 py-3 flex items-center justify-between shrink-0">
      <div className="flex items-center gap-3">
        <Image src="/e-mark.svg" alt="Endurance Capital" width={32} height={32} />
        <div>
          <h1 className="text-lg tracking-tight" style={{ fontFamily: "'Georgia', 'Times New Roman', serif", fontWeight: 400, color: '#000' }}>
            Endurance Capital – investment pipeline
          </h1>
        </div>
      </div>
      <div className="flex items-center gap-3">
        <a
          href="/glance"
          className="text-sm px-4 py-2 rounded-lg hover:opacity-90 transition font-medium border"
          style={{ color: '#417AC4', borderColor: '#417AC4' }}
        >
          Quick Glance
        </a>
        <button
          onClick={onAddCase}
          className="text-white text-sm px-4 py-2 rounded-lg hover:opacity-90 transition font-medium"
          style={{ background: '#359244' }}
        >
          + New Case
        </button>
        {session?.user && (
          <div className="flex items-center gap-2">
            <span className="text-sm" style={{ color: '#434444' }}>{session.user.name || session.user.email}</span>
            <button
              onClick={() => signOut({ callbackUrl: "/login" })}
              className="text-sm hover:opacity-70 transition"
              style={{ color: '#8D73BD' }}
            >
              Sign out
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
