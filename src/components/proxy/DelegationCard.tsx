'use client';

import { useRouter } from 'next/navigation';

const statusColor: Record<string, string> = { draft: '#C9A84C', signed: '#359244', submitted: '#417AC4' };
const statusLabel: Record<string, string> = { draft: 'Draft', signed: 'Signed', submitted: 'Submitted' };

interface DelegationCardProps {
  id: string;
  status: string;
  delegateName: string;
  createdAt: string;
  proxyDocumentUrl?: string | null;
  signatureId?: string | null;
  ticker?: string;
}

export default function DelegationCard({
  id, status, delegateName, createdAt, proxyDocumentUrl, signatureId, ticker,
}: DelegationCardProps) {
  const router = useRouter();

  return (
    <div
      className="relative bg-white rounded-2xl p-4 shadow-sm cursor-pointer"
      onClick={() => router.push(`/proxy/delegations/${id}`)}
    >
      <div className="flex items-center gap-3">
        <div className="w-11 h-11 rounded-xl flex items-center justify-center text-xs font-bold text-white flex-shrink-0"
          style={{ background: '#417AC4' }}>
          {ticker?.slice(0, 3) || '?'}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-0.5 flex-wrap">
            <span className="font-bold text-sm">{ticker}</span>
            <span className="text-xs px-2 py-0.5 rounded-full font-medium"
              style={{
                background: `${statusColor[status] || '#aaa'}15`,
                color: statusColor[status] || '#666',
              }}>
              {statusLabel[status] || status}
            </span>
          </div>
          <p className="text-xs text-gray-500 truncate">To: {delegateName}</p>
          <p className="text-xs text-gray-300 mt-0.5">
            {new Date(createdAt).toLocaleDateString()}
            {signatureId && ` · Ref: ${signatureId}`}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          {status === 'signed' && proxyDocumentUrl && (
            <a
              href={`/api/proxy/delegate/${id}/document`}
              onClick={e => e.stopPropagation()}
              className="p-2 rounded-xl"
              style={{ background: '#f0fff4' }}
              download
            >
              <svg className="w-4 h-4" style={{ color: '#359244' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
              </svg>
            </a>
          )}
          <svg className="w-4 h-4 text-gray-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
          </svg>
        </div>
      </div>
    </div>
  );
}
