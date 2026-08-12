import { getDb } from './db';
import type {
  ProxyUser, ProxyCompany, ProxyProposal, ProxyVerification,
  ProxyDelegation, ProxyNotification, Resolution, VotingInstruction,
  SignatureData, ExtractedVerificationData,
} from '@/types/proxy';

export async function initProxyDb() {
  const db = getDb();
  await db.executeMultiple(`
    CREATE TABLE IF NOT EXISTS proxy_users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      phone TEXT DEFAULT '',
      full_name TEXT NOT NULL,
      cccd_number TEXT DEFAULT '',
      date_of_birth TEXT DEFAULT '',
      address TEXT DEFAULT '',
      password_hash TEXT NOT NULL,
      email_verified INTEGER DEFAULT 0,
      role TEXT NOT NULL DEFAULT 'shareholder',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS proxy_companies (
      id TEXT PRIMARY KEY,
      ticker TEXT UNIQUE NOT NULL,
      company_name TEXT NOT NULL,
      company_name_vn TEXT DEFAULT '',
      exchange TEXT NOT NULL DEFAULT 'HOSE',
      sector TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS proxy_watchlist (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      company_id TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES proxy_users(id) ON DELETE CASCADE,
      FOREIGN KEY (company_id) REFERENCES proxy_companies(id) ON DELETE CASCADE,
      UNIQUE (user_id, company_id)
    );

    CREATE TABLE IF NOT EXISTS proxy_proposals (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT DEFAULT '',
      proposal_type TEXT NOT NULL DEFAULT 'AGM',
      meeting_date TEXT NOT NULL,
      record_date TEXT NOT NULL,
      submission_deadline TEXT NOT NULL,
      document_url TEXT DEFAULT '',
      resolutions TEXT DEFAULT '[]',
      uploaded_by TEXT NOT NULL,
      uploaded_by_name TEXT DEFAULT '',
      status TEXT DEFAULT 'active',
      is_published INTEGER DEFAULT 0,
      accepts_wet_ink_scan INTEGER DEFAULT 1,
      accepts_esign INTEGER DEFAULT 0,
      submission_address TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES proxy_companies(id)
    );

    CREATE TABLE IF NOT EXISTS proxy_verifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      proposal_id TEXT NOT NULL,
      document_url TEXT NOT NULL,
      document_type TEXT DEFAULT 'vsd_statement',
      ocr_raw_text TEXT DEFAULT '',
      extracted_data TEXT DEFAULT '{}',
      verification_status TEXT DEFAULT 'pending',
      shares_owned INTEGER DEFAULT 0,
      securities_account TEXT DEFAULT '',
      verified_at TEXT,
      rejection_reason TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES proxy_users(id),
      FOREIGN KEY (proposal_id) REFERENCES proxy_proposals(id)
    );

    CREATE TABLE IF NOT EXISTS proxy_delegations (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      proposal_id TEXT NOT NULL,
      verification_id TEXT NOT NULL,
      delegate_name TEXT NOT NULL,
      delegate_cccd TEXT DEFAULT '',
      delegate_type TEXT DEFAULT 'firm',
      voting_instructions TEXT DEFAULT '[]',
      proxy_document_url TEXT DEFAULT '',
      signature_type TEXT DEFAULT 'otp',
      signature_data TEXT DEFAULT '{}',
      otp_verified INTEGER DEFAULT 0,
      legal_accepted INTEGER DEFAULT 0,
      status TEXT DEFAULT 'draft',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES proxy_users(id),
      FOREIGN KEY (proposal_id) REFERENCES proxy_proposals(id),
      FOREIGN KEY (verification_id) REFERENCES proxy_verifications(id)
    );

    CREATE TABLE IF NOT EXISTS proxy_otps (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      purpose TEXT NOT NULL,
      reference_id TEXT DEFAULT '',
      otp_hash TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used INTEGER DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES proxy_users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS proxy_email_tokens (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      token_hash TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used INTEGER DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES proxy_users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS proxy_notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      proposal_id TEXT DEFAULT '',
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT DEFAULT '',
      read_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES proxy_users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_proxy_watchlist_user ON proxy_watchlist(user_id);
    CREATE INDEX IF NOT EXISTS idx_proxy_proposals_company ON proxy_proposals(company_id);
    CREATE INDEX IF NOT EXISTS idx_proxy_notifications_user ON proxy_notifications(user_id);
    CREATE INDEX IF NOT EXISTS idx_proxy_delegations_user ON proxy_delegations(user_id);
  `);

  // Migrations — add columns to existing tables safely
  await db.execute(`ALTER TABLE proxy_proposals ADD COLUMN accepts_esign INTEGER DEFAULT 0`).catch(() => {});
  await db.execute(`ALTER TABLE proxy_proposals ADD COLUMN submission_address TEXT DEFAULT ''`).catch(() => {});

  await seedProxyCompanies();
}

async function seedProxyCompanies() {
  const db = getDb();
  const result = await db.execute('SELECT COUNT(*) as c FROM proxy_companies');
  if ((result.rows[0].c as number) > 0) return;

  const companies = [
    // HOSE
    ['VIC','Vingroup Joint Stock Company','Tập đoàn Vingroup','HOSE','Real Estate'],
    ['VHM','Vinhomes Joint Stock Company','Vinhomes','HOSE','Real Estate'],
    ['VNM','Vietnam Dairy Products JSC','Vinamilk','HOSE','Consumer Staples'],
    ['HPG','Hoa Phat Group JSC','Tập đoàn Hòa Phát','HOSE','Materials'],
    ['MBB','Military Commercial Bank','Ngân hàng Quân đội','HOSE','Financials'],
    ['FPT','FPT Corporation','Tập đoàn FPT','HOSE','Technology'],
    ['VCB','Vietcombank','Ngân hàng Ngoại thương VN','HOSE','Financials'],
    ['CTG','Vietinbank','Ngân hàng Công thương VN','HOSE','Financials'],
    ['BID','BIDV','Ngân hàng Đầu tư & Phát triển VN','HOSE','Financials'],
    ['TCB','Techcombank','Ngân hàng Kỹ thương VN','HOSE','Financials'],
    ['ACB','Asia Commercial Bank','Ngân hàng Á Châu','HOSE','Financials'],
    ['VPB','VPBank','Ngân hàng Việt Nam Thịnh Vượng','HOSE','Financials'],
    ['STB','Sacombank','Ngân hàng Sài Gòn Thương Tín','HOSE','Financials'],
    ['SSI','SSI Securities','Chứng khoán SSI','HOSE','Financials'],
    ['HDB','HDBank','Ngân hàng Phát triển TP.HCM','HOSE','Financials'],
    ['MWG','Mobile World Group','Thế Giới Di Động','HOSE','Consumer Discretionary'],
    ['MSN','Masan Group','Tập đoàn Masan','HOSE','Consumer Staples'],
    ['GAS','PetroVietnam Gas','PV Gas','HOSE','Energy'],
    ['VRE','Vincom Retail','Vincom Retail','HOSE','Real Estate'],
    ['NVL','Novaland','Novaland','HOSE','Real Estate'],
    ['KDC','Kido Group','Tập đoàn KIDO','HOSE','Consumer Staples'],
    ['DXG','Dat Xanh Group','Tập đoàn Đất Xanh','HOSE','Real Estate'],
    ['DXS','Dat Xanh Services','Dịch vụ Đất Xanh','HOSE','Real Estate'],
    ['PDR','Phat Dat Real Estate','Phát Đạt','HOSE','Real Estate'],
    ['BCM','Becamex IDC','Becamex IDC','HOSE','Real Estate'],
    ['VJC','VietJet Air','VietJet Air','HOSE','Industrials'],
    ['PNJ','Phu Nhuan Jewelry','Vàng bạc đá quý Phú Nhuận','HOSE','Consumer Discretionary'],
    ['REE','Refrigeration Electrical Eng Corp','Cơ điện lạnh REE','HOSE','Industrials'],
    ['GMD','Gemadept','Gemadept','HOSE','Industrials'],
    ['VHC','Vinh Hoan Corp','Vĩnh Hoàn','HOSE','Consumer Staples'],
    ['SAB','Sabeco','Bia Sài Gòn','HOSE','Consumer Staples'],
    ['HSG','Hoa Sen Group','Tập đoàn Hoa Sen','HOSE','Materials'],
    ['BCG','Bamboo Capital Group','Bamboo Capital','HOSE','Industrials'],
    ['VNZ','VNG Corporation','VNG Corporation','HOSE','Technology'],
    ['EVF','EVNFinance','EVNFinance','HOSE','Financials'],
    // HNX
    ['SHB','Saigon-Hanoi Bank','Ngân hàng SHB','HNX','Financials'],
    ['NVB','National Citizen Bank','Ngân hàng Quốc dân','HNX','Financials'],
    ['VCS','VICOSTONE','VICOSTONE','HNX','Materials'],
    ['DBC','Dabaco Group','Dabaco','HNX','Consumer Staples'],
    ['HUT','Tasco JSC','Tasco','HNX','Industrials'],
    // UPCOM
    ['QNS','Quang Ngai Sugar','Đường Quảng Ngãi','UPCOM','Consumer Staples'],
    ['ANV','Nam Viet Corp','Nam Việt','UPCOM','Consumer Staples'],
    ['DPM','Petrovietnam Fertilizer','PV Phân bón','UPCOM','Materials'],
    ['PHR','Phuoc Hoa Rubber','Cao su Phước Hòa','UPCOM','Materials'],
    ['NLG','Nam Long Group','Nam Long','UPCOM','Real Estate'],
  ];

  const { v4: uuidv4 } = await import('uuid');
  for (const [ticker, name, nameVn, exchange, sector] of companies) {
    await db.execute({
      sql: `INSERT OR IGNORE INTO proxy_companies (id,ticker,company_name,company_name_vn,exchange,sector)
            VALUES (?,?,?,?,?,?)`,
      args: [uuidv4(), ticker, name, nameVn, exchange, sector],
    });
  }
}

// ── User helpers ──────────────────────────────────────────────────────────

function rowToUser(row: Record<string, unknown>): ProxyUser {
  return {
    id: row.id as string,
    email: row.email as string,
    phone: row.phone as string,
    fullName: row.full_name as string,
    cccdNumber: row.cccd_number as string,
    dateOfBirth: row.date_of_birth as string,
    address: row.address as string,
    emailVerified: (row.email_verified as number) === 1,
    role: (row.role as string || 'shareholder') as 'shareholder' | 'firm',
    createdAt: row.created_at as string,
  };
}

export async function createProxyUser(data: {
  id: string; email: string; phone: string; fullName: string;
  cccdNumber: string; dateOfBirth: string; address: string; passwordHash: string;
  role?: 'shareholder' | 'firm';
}) {
  const db = getDb();
  await db.execute({
    sql: `INSERT INTO proxy_users (id,email,phone,full_name,cccd_number,date_of_birth,address,password_hash,role)
          VALUES (?,?,?,?,?,?,?,?,?)`,
    args: [data.id, data.email, data.phone, data.fullName, data.cccdNumber,
           data.dateOfBirth, data.address, data.passwordHash, data.role || 'shareholder'],
  });
}

export async function getProxyUserByEmail(email: string): Promise<(ProxyUser & { passwordHash: string }) | null> {
  const db = getDb();
  const r = await db.execute({ sql: 'SELECT * FROM proxy_users WHERE email=?', args: [email] });
  if (!r.rows[0]) return null;
  const row = r.rows[0] as Record<string, unknown>;
  return { ...rowToUser(row), passwordHash: row.password_hash as string };
}

export async function getProxyUserById(id: string): Promise<ProxyUser | null> {
  const db = getDb();
  const r = await db.execute({ sql: 'SELECT * FROM proxy_users WHERE id=?', args: [id] });
  if (!r.rows[0]) return null;
  return rowToUser(r.rows[0] as Record<string, unknown>);
}

export async function verifyProxyUserEmail(userId: string) {
  const db = getDb();
  await db.execute({
    sql: "UPDATE proxy_users SET email_verified=1, updated_at=datetime('now') WHERE id=?",
    args: [userId],
  });
}

export async function updateProxyUser(
  userId: string,
  fields: { fullName?: string; phone?: string; cccdNumber?: string; address?: string },
) {
  const db = getDb();
  const sets: string[] = [];
  const args: import('@libsql/client').InValue[] = [];
  if (fields.fullName !== undefined) { sets.push('full_name=?'); args.push(fields.fullName); }
  if (fields.phone !== undefined) { sets.push('phone=?'); args.push(fields.phone); }
  if (fields.cccdNumber !== undefined) { sets.push('cccd_number=?'); args.push(fields.cccdNumber); }
  if (fields.address !== undefined) { sets.push('address=?'); args.push(fields.address); }
  if (sets.length === 0) return;
  sets.push("updated_at=datetime('now')");
  args.push(userId);
  await db.execute({ sql: `UPDATE proxy_users SET ${sets.join(',')} WHERE id=?`, args });
}

export async function updateProxyUserPassword(userId: string, newPasswordHash: string) {
  const db = getDb();
  await db.execute({
    sql: "UPDATE proxy_users SET password_hash=?, updated_at=datetime('now') WHERE id=?",
    args: [newPasswordHash, userId],
  });
}

export async function getProxyUserByIdWithPassword(id: string) {
  const db = getDb();
  const r = await db.execute({ sql: 'SELECT * FROM proxy_users WHERE id=?', args: [id] });
  if (!r.rows[0]) return null;
  const row = r.rows[0] as Record<string, unknown>;
  return { user: rowToUser(row), passwordHash: row.password_hash as string };
}

// ── Company helpers ───────────────────────────────────────────────────────

function rowToCompany(row: Record<string, unknown>): ProxyCompany {
  return {
    id: row.id as string,
    ticker: row.ticker as string,
    companyName: row.company_name as string,
    companyNameVn: row.company_name_vn as string,
    exchange: row.exchange as ProxyCompany['exchange'],
    sector: row.sector as string,
  };
}

export async function searchProxyCompanies(query: string): Promise<ProxyCompany[]> {
  const db = getDb();
  const q = `%${query.toUpperCase()}%`;
  const r = await db.execute({
    sql: `SELECT * FROM proxy_companies
          WHERE UPPER(ticker) LIKE ? OR UPPER(company_name) LIKE ? OR UPPER(company_name_vn) LIKE ?
          ORDER BY exchange, ticker LIMIT 20`,
    args: [q, q, q],
  });
  return r.rows.map(row => rowToCompany(row as Record<string, unknown>));
}

export async function getProxyCompanyById(id: string): Promise<ProxyCompany | null> {
  const db = getDb();
  const r = await db.execute({ sql: 'SELECT * FROM proxy_companies WHERE id=?', args: [id] });
  if (!r.rows[0]) return null;
  return rowToCompany(r.rows[0] as Record<string, unknown>);
}

// ── Watchlist helpers ─────────────────────────────────────────────────────

export async function getUserWatchlist(userId: string): Promise<(ProxyCompany & { watchlistId: string })[]> {
  const db = getDb();
  const r = await db.execute({
    sql: `SELECT w.id as watchlist_id, c.* FROM proxy_watchlist w
          JOIN proxy_companies c ON c.id=w.company_id
          WHERE w.user_id=? ORDER BY w.created_at DESC`,
    args: [userId],
  });
  return r.rows.map(row => {
    const r2 = row as Record<string, unknown>;
    return { ...rowToCompany(r2), watchlistId: r2.watchlist_id as string };
  });
}

export async function addToWatchlist(id: string, userId: string, companyId: string) {
  const db = getDb();
  await db.execute({
    sql: 'INSERT OR IGNORE INTO proxy_watchlist (id,user_id,company_id) VALUES (?,?,?)',
    args: [id, userId, companyId],
  });
}

export async function removeFromWatchlist(userId: string, companyId: string) {
  const db = getDb();
  await db.execute({
    sql: 'DELETE FROM proxy_watchlist WHERE user_id=? AND company_id=?',
    args: [userId, companyId],
  });
}

// ── Proposal helpers ──────────────────────────────────────────────────────

function rowToProposal(row: Record<string, unknown>, company?: ProxyCompany): ProxyProposal {
  return {
    id: row.id as string,
    companyId: row.company_id as string,
    company,
    title: row.title as string,
    description: row.description as string,
    proposalType: row.proposal_type as ProxyProposal['proposalType'],
    meetingDate: row.meeting_date as string,
    recordDate: row.record_date as string,
    submissionDeadline: row.submission_deadline as string,
    documentUrl: row.document_url as string,
    resolutions: JSON.parse((row.resolutions as string) || '[]') as Resolution[],
    uploadedBy: row.uploaded_by as string,
    uploadedByName: row.uploaded_by_name as string,
    status: row.status as ProxyProposal['status'],
    isPublished: (row.is_published as number) === 1,
    acceptsWetInkScan: (row.accepts_wet_ink_scan as number) !== 0,
    acceptsEsign: (row.accepts_esign as number) === 1,
    submissionAddress: (row.submission_address as string) || '',
    createdAt: row.created_at as string,
  };
}

export async function createProposal(data: {
  id: string; companyId: string; title: string; description: string;
  proposalType: string; meetingDate: string; recordDate: string;
  submissionDeadline: string; documentUrl: string; resolutions: Resolution[];
  uploadedBy: string; uploadedByName: string; acceptsWetInkScan?: boolean; acceptsEsign?: boolean;
  submissionAddress?: string;
}) {
  const db = getDb();
  await db.execute({
    sql: `INSERT INTO proxy_proposals
          (id,company_id,title,description,proposal_type,meeting_date,record_date,
           submission_deadline,document_url,resolutions,uploaded_by,uploaded_by_name,
           accepts_wet_ink_scan,accepts_esign,submission_address)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    args: [data.id, data.companyId, data.title, data.description, data.proposalType,
           data.meetingDate, data.recordDate, data.submissionDeadline, data.documentUrl,
           JSON.stringify(data.resolutions), data.uploadedBy, data.uploadedByName,
           data.acceptsWetInkScan !== false ? 1 : 0,
           data.acceptsEsign ? 1 : 0,
           data.submissionAddress || ''],
  });
}

export async function getProposalById(id: string): Promise<ProxyProposal | null> {
  const db = getDb();
  const r = await db.execute({
    sql: `SELECT p.*, c.ticker, c.company_name, c.company_name_vn, c.exchange, c.sector
          FROM proxy_proposals p JOIN proxy_companies c ON c.id=p.company_id WHERE p.id=?`,
    args: [id],
  });
  if (!r.rows[0]) return null;
  const row = r.rows[0] as Record<string, unknown>;
  const company: ProxyCompany = {
    id: row.company_id as string,
    ticker: row.ticker as string,
    companyName: row.company_name as string,
    companyNameVn: row.company_name_vn as string,
    exchange: row.exchange as ProxyCompany['exchange'],
    sector: row.sector as string,
  };
  return rowToProposal(row, company);
}

export async function getProposalsForWatchlist(userId: string): Promise<ProxyProposal[]> {
  const db = getDb();
  const r = await db.execute({
    sql: `SELECT p.*, c.ticker, c.company_name, c.company_name_vn, c.exchange, c.sector
          FROM proxy_proposals p
          JOIN proxy_companies c ON c.id=p.company_id
          JOIN proxy_watchlist w ON w.company_id=p.company_id AND w.user_id=?
          WHERE p.status='active' AND p.is_published=1
          ORDER BY p.created_at DESC`,
    args: [userId],
  });
  return r.rows.map(row => {
    const r2 = row as Record<string, unknown>;
    const company: ProxyCompany = {
      id: r2.company_id as string,
      ticker: r2.ticker as string,
      companyName: r2.company_name as string,
      companyNameVn: r2.company_name_vn as string,
      exchange: r2.exchange as ProxyCompany['exchange'],
      sector: r2.sector as string,
    };
    return rowToProposal(r2, company);
  });
}

export async function getAllActiveProposals(): Promise<ProxyProposal[]> {
  const db = getDb();
  const r = await db.execute({
    sql: `SELECT p.*, c.ticker, c.company_name, c.company_name_vn, c.exchange, c.sector
          FROM proxy_proposals p JOIN proxy_companies c ON c.id=p.company_id
          WHERE p.status='active' AND p.is_published=1 ORDER BY p.meeting_date ASC`,
    args: [],
  });
  return r.rows.map(row => {
    const r2 = row as Record<string, unknown>;
    const company: ProxyCompany = {
      id: r2.company_id as string,
      ticker: r2.ticker as string,
      companyName: r2.company_name as string,
      companyNameVn: r2.company_name_vn as string,
      exchange: r2.exchange as ProxyCompany['exchange'],
      sector: r2.sector as string,
    };
    return rowToProposal(r2, company);
  });
}

// ── Verification helpers ──────────────────────────────────────────────────

function rowToVerification(row: Record<string, unknown>): ProxyVerification {
  return {
    id: row.id as string,
    userId: row.user_id as string,
    proposalId: row.proposal_id as string,
    documentUrl: row.document_url as string,
    documentType: row.document_type as string,
    ocrRawText: row.ocr_raw_text as string,
    extractedData: JSON.parse((row.extracted_data as string) || '{}') as ExtractedVerificationData,
    verificationStatus: row.verification_status as ProxyVerification['verificationStatus'],
    sharesOwned: row.shares_owned as number,
    securitiesAccount: row.securities_account as string,
    verifiedAt: row.verified_at as string | undefined,
    rejectionReason: row.rejection_reason as string | undefined,
    createdAt: row.created_at as string,
  };
}

export async function createVerification(data: {
  id: string; userId: string; proposalId: string; documentUrl: string;
  documentType: string; ocrRawText: string; extractedData: ExtractedVerificationData;
}): Promise<void> {
  const db = getDb();
  await db.execute({
    sql: `INSERT INTO proxy_verifications
          (id,user_id,proposal_id,document_url,document_type,ocr_raw_text,extracted_data)
          VALUES (?,?,?,?,?,?,?)`,
    args: [data.id, data.userId, data.proposalId, data.documentUrl, data.documentType,
           data.ocrRawText, JSON.stringify(data.extractedData)],
  });
}

export async function updateVerification(id: string, data: {
  sharesOwned: number; securitiesAccount: string;
  extractedData: ExtractedVerificationData; verificationStatus: string;
  rejectionReason?: string;
}) {
  const db = getDb();
  const now = new Date().toISOString();
  await db.execute({
    sql: `UPDATE proxy_verifications SET
          shares_owned=?, securities_account=?, extracted_data=?,
          verification_status=?, rejection_reason=?,
          verified_at=?
          WHERE id=?`,
    args: [data.sharesOwned, data.securitiesAccount,
           JSON.stringify(data.extractedData), data.verificationStatus,
           data.rejectionReason || '', now, id],
  });
}

export async function getVerificationById(id: string): Promise<ProxyVerification | null> {
  const db = getDb();
  const r = await db.execute({ sql: 'SELECT * FROM proxy_verifications WHERE id=?', args: [id] });
  if (!r.rows[0]) return null;
  return rowToVerification(r.rows[0] as Record<string, unknown>);
}

export async function getVerificationForProposal(userId: string, proposalId: string): Promise<ProxyVerification | null> {
  const db = getDb();
  const r = await db.execute({
    sql: `SELECT * FROM proxy_verifications WHERE user_id=? AND proposal_id=?
          ORDER BY created_at DESC LIMIT 1`,
    args: [userId, proposalId],
  });
  if (!r.rows[0]) return null;
  return rowToVerification(r.rows[0] as Record<string, unknown>);
}

// ── Delegation helpers ────────────────────────────────────────────────────

function rowToDelegation(row: Record<string, unknown>): ProxyDelegation {
  return {
    id: row.id as string,
    userId: row.user_id as string,
    proposalId: row.proposal_id as string,
    verificationId: row.verification_id as string,
    delegateName: row.delegate_name as string,
    delegateCccd: row.delegate_cccd as string,
    delegateType: row.delegate_type as ProxyDelegation['delegateType'],
    votingInstructions: JSON.parse((row.voting_instructions as string) || '[]') as VotingInstruction[],
    proxyDocumentUrl: row.proxy_document_url as string,
    signatureType: row.signature_type as ProxyDelegation['signatureType'],
    signatureData: JSON.parse((row.signature_data as string) || '{}') as SignatureData,
    otpVerified: (row.otp_verified as number) === 1,
    legalAccepted: (row.legal_accepted as number) === 1,
    status: row.status as ProxyDelegation['status'],
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

export async function createDelegation(data: {
  id: string; userId: string; proposalId: string; verificationId: string;
  delegateName: string; delegateCccd: string; delegateType: string;
  votingInstructions: VotingInstruction[]; signatureType: string; legalAccepted: boolean;
}): Promise<void> {
  const db = getDb();
  await db.execute({
    sql: `INSERT INTO proxy_delegations
          (id,user_id,proposal_id,verification_id,delegate_name,delegate_cccd,
           delegate_type,voting_instructions,signature_type,legal_accepted)
          VALUES (?,?,?,?,?,?,?,?,?,?)`,
    args: [data.id, data.userId, data.proposalId, data.verificationId,
           data.delegateName, data.delegateCccd, data.delegateType,
           JSON.stringify(data.votingInstructions), data.signatureType,
           data.legalAccepted ? 1 : 0],
  });
}

export async function getDelegationById(id: string): Promise<ProxyDelegation | null> {
  const db = getDb();
  const r = await db.execute({ sql: 'SELECT * FROM proxy_delegations WHERE id=?', args: [id] });
  if (!r.rows[0]) return null;
  return rowToDelegation(r.rows[0] as Record<string, unknown>);
}

export async function getExistingDelegation(userId: string, proposalId: string): Promise<ProxyDelegation | null> {
  const db = getDb();
  const r = await db.execute({
    sql: `SELECT * FROM proxy_delegations WHERE user_id=? AND proposal_id=?
          ORDER BY CASE status WHEN 'signed' THEN 0 WHEN 'draft' THEN 1 ELSE 2 END, created_at DESC LIMIT 1`,
    args: [userId, proposalId],
  });
  if (!r.rows[0]) return null;
  return rowToDelegation(r.rows[0] as Record<string, unknown>);
}

export async function getUserDelegations(userId: string): Promise<ProxyDelegation[]> {
  const db = getDb();
  const r = await db.execute({
    sql: 'SELECT * FROM proxy_delegations WHERE user_id=? ORDER BY created_at DESC',
    args: [userId],
  });
  return r.rows.map(row => rowToDelegation(row as Record<string, unknown>));
}

export async function signDelegation(id: string, data: {
  signatureData: SignatureData; proxyDocumentUrl: string;
}) {
  const db = getDb();
  await db.execute({
    sql: `UPDATE proxy_delegations SET
          signature_data=?, proxy_document_url=?, otp_verified=1, status='signed',
          updated_at=datetime('now')
          WHERE id=?`,
    args: [JSON.stringify(data.signatureData), data.proxyDocumentUrl, id],
  });
}

// ── OTP helpers ───────────────────────────────────────────────────────────

export async function createOtp(data: {
  id: string; userId: string; purpose: string; referenceId: string; otpHash: string; expiresAt: string;
}) {
  const db = getDb();
  await db.execute({
    sql: `INSERT INTO proxy_otps (id,user_id,purpose,reference_id,otp_hash,expires_at)
          VALUES (?,?,?,?,?,?)`,
    args: [data.id, data.userId, data.purpose, data.referenceId, data.otpHash, data.expiresAt],
  });
}

export async function getValidOtp(userId: string, purpose: string, referenceId: string) {
  const db = getDb();
  const now = new Date().toISOString();
  const r = await db.execute({
    sql: `SELECT * FROM proxy_otps
          WHERE user_id=? AND purpose=? AND reference_id=? AND used=0 AND expires_at>?
          ORDER BY created_at DESC LIMIT 1`,
    args: [userId, purpose, referenceId, now],
  });
  return r.rows[0] as Record<string, unknown> | undefined;
}

export async function markOtpUsed(id: string) {
  const db = getDb();
  await db.execute({ sql: 'UPDATE proxy_otps SET used=1 WHERE id=?', args: [id] });
}

// ── Email token helpers ───────────────────────────────────────────────────

export async function createEmailToken(data: {
  id: string; userId: string; tokenHash: string; expiresAt: string;
}) {
  const db = getDb();
  await db.execute({
    sql: 'INSERT INTO proxy_email_tokens (id,user_id,token_hash,expires_at) VALUES (?,?,?,?)',
    args: [data.id, data.userId, data.tokenHash, data.expiresAt],
  });
}

export async function getValidEmailToken(tokenHash: string) {
  const db = getDb();
  const now = new Date().toISOString();
  const r = await db.execute({
    sql: 'SELECT * FROM proxy_email_tokens WHERE token_hash=? AND used=0 AND expires_at>?',
    args: [tokenHash, now],
  });
  return r.rows[0] as Record<string, unknown> | undefined;
}

export async function markEmailTokenUsed(id: string) {
  const db = getDb();
  await db.execute({ sql: 'UPDATE proxy_email_tokens SET used=1 WHERE id=?', args: [id] });
}

// ── Notification helpers ──────────────────────────────────────────────────

export async function createNotification(data: {
  id: string; userId: string; proposalId: string;
  type: string; title: string; message: string;
}) {
  const db = getDb();
  await db.execute({
    sql: `INSERT INTO proxy_notifications (id,user_id,proposal_id,type,title,message)
          VALUES (?,?,?,?,?,?)`,
    args: [data.id, data.userId, data.proposalId, data.type, data.title, data.message],
  });
}

export async function getUserNotifications(userId: string): Promise<ProxyNotification[]> {
  const db = getDb();
  const r = await db.execute({
    sql: 'SELECT * FROM proxy_notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 50',
    args: [userId],
  });
  return r.rows.map(row => {
    const r2 = row as Record<string, unknown>;
    return {
      id: r2.id as string,
      userId: r2.user_id as string,
      proposalId: r2.proposal_id as string,
      type: r2.type as ProxyNotification['type'],
      title: r2.title as string,
      message: r2.message as string,
      readAt: r2.read_at as string | undefined,
      createdAt: r2.created_at as string,
    };
  });
}

export async function markNotificationsRead(userId: string) {
  const db = getDb();
  const now = new Date().toISOString();
  await db.execute({
    sql: 'UPDATE proxy_notifications SET read_at=? WHERE user_id=? AND read_at IS NULL',
    args: [now, userId],
  });
}

export async function getUnreadNotificationCount(userId: string): Promise<number> {
  const db = getDb();
  const r = await db.execute({
    sql: 'SELECT COUNT(*) as c FROM proxy_notifications WHERE user_id=? AND read_at IS NULL',
    args: [userId],
  });
  return (r.rows[0] as Record<string, unknown>).c as number;
}

export async function notifyWatchlistUsersOfProposal(
  companyId: string, proposalId: string, proposalTitle: string, companyTicker: string
) {
  const db = getDb();
  const { v4: uuidv4 } = await import('uuid');
  const r = await db.execute({
    sql: 'SELECT user_id FROM proxy_watchlist WHERE company_id=?',
    args: [companyId],
  });
  for (const row of r.rows) {
    const userId = (row as Record<string, unknown>).user_id as string;
    await createNotification({
      id: uuidv4(),
      userId,
      proposalId,
      type: 'new_proposal',
      title: `new_proposal:${companyTicker}`,
      message: proposalTitle,
    });
  }
}

// ── Firm helpers ──────────────────────────────────────────────────────────────

export async function getFirmProposals(uploadedBy: string): Promise<ProxyProposal[]> {
  const db = getDb();
  const r = await db.execute({
    sql: `SELECT p.*, c.ticker, c.company_name, c.company_name_vn, c.exchange, c.sector
          FROM proxy_proposals p JOIN proxy_companies c ON c.id=p.company_id
          WHERE p.uploaded_by=? ORDER BY p.created_at DESC`,
    args: [uploadedBy],
  });
  return r.rows.map(row => {
    const r2 = row as Record<string, unknown>;
    const company: ProxyCompany = {
      id: r2.company_id as string,
      ticker: r2.ticker as string,
      companyName: r2.company_name as string,
      companyNameVn: r2.company_name_vn as string,
      exchange: r2.exchange as ProxyCompany['exchange'],
      sector: r2.sector as string,
    };
    return rowToProposal(r2, company);
  });
}

export async function publishProposal(id: string, published: boolean) {
  const db = getDb();
  await db.execute({
    sql: `UPDATE proxy_proposals SET is_published=? WHERE id=?`,
    args: [published ? 1 : 0, id],
  });
}

export interface ProposalStats {
  proposalId: string;
  totalDelegations: number;
  voteCounts: Record<string, Record<string, number>>; // resolutionId → {approve, reject, abstain}
}

export async function getProposalStats(proposalId: string): Promise<ProposalStats> {
  const db = getDb();
  const r = await db.execute({
    sql: `SELECT voting_instructions FROM proxy_delegations WHERE proposal_id=? AND status='signed'`,
    args: [proposalId],
  });

  const totals = r.rows.length;
  const voteCounts: Record<string, Record<string, number>> = {};

  for (const row of r.rows) {
    const instructions = JSON.parse((row as Record<string, unknown>).voting_instructions as string || '[]') as { resolutionId: string; vote: string }[];
    for (const vi of instructions) {
      if (!voteCounts[vi.resolutionId]) voteCounts[vi.resolutionId] = { approve: 0, reject: 0, abstain: 0 };
      voteCounts[vi.resolutionId][vi.vote] = (voteCounts[vi.resolutionId][vi.vote] || 0) + 1;
    }
  }

  return { proposalId, totalDelegations: totals, voteCounts };
}
