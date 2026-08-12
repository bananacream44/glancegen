import type { ExtractedVerificationData } from '@/types/proxy';

// Extract text from a PDF buffer using pdf-parse v2
export async function extractPdfText(buffer: Buffer): Promise<string> {
  try {
    const { PDFParse } = await import('pdf-parse');
    const parser = new (PDFParse as unknown as new (opts: { data: Buffer }) => {
      load(): Promise<void>;
      getText(): Promise<{ text: string }>;
    })({ data: buffer });
    await parser.load();
    const result = await parser.getText();
    return result.text || '';
  } catch {
    return '';
  }
}

// Route to the correct parser based on exchange
export function parseOwnershipStatement(
  text: string,
  expectedTicker: string,
  exchange: string,
): ExtractedVerificationData {
  if (exchange === 'SGX') return parseCdpStatement(text, expectedTicker);
  if (exchange === 'SET' || exchange === 'mai') return parseTsdStatement(text, expectedTicker);
  return parseVsdStatement(text, expectedTicker);
}

// ── Singapore CDP statement ────────────────────────────────────────────────
// Covers: DBS Vickers, OCBC Securities, UOB Kay Hian, Maybank Securities,
//         Phillip Securities, Tiger Brokers, moomoo, Interactive Brokers
export function parseCdpStatement(text: string, expectedTicker: string): ExtractedVerificationData {
  const result: ExtractedVerificationData = {};
  const normalized = text.replace(/\r\n/g, '\n').replace(/[ \t]+/g, ' ');

  // Account holder name
  const namePatterns = [
    /(?:name of account holder|account holder name|account holder)[:\s]+([A-Z][^\n\d]{3,60}?)(?:\n|$)/i,
    /(?:name)[:\s]+([A-Z][A-Z\s]{3,50})(?:\n|NRIC|$)/i,
  ];
  for (const p of namePatterns) {
    const m = normalized.match(p);
    if (m) { result.accountHolderName = m[1].trim(); break; }
  }

  // Singapore NRIC/FIN: S/T/F/G + 7 digits + letter (e.g. S1234567A)
  const nricMatch = normalized.match(/\b([STFG]\d{7}[A-Z])\b/);
  if (nricMatch) result.cccdNumber = nricMatch[1];

  // CDP account number — typically 6-12 digits, or explicitly labelled
  const cdpAccPatterns = [
    /(?:cdp\s*account(?:\s*(?:no|number))?|securities\s*account(?:\s*(?:no|number))?)[:\s]+(\d[\d\s-]{5,15}\d)/i,
    /(?:account\s*(?:no|number))[:\s]+(\d{6,12})/i,
  ];
  for (const p of cdpAccPatterns) {
    const m = normalized.match(p);
    if (m) { result.securitiesAccount = m[1].replace(/[\s-]/g, ''); break; }
  }

  // SGX ticker — alphanumeric, typically 1-6 chars (e.g. D05, C6L, U11)
  const tickerUpper = expectedTicker.toUpperCase();
  if (new RegExp(`\\b${tickerUpper}\\b`).test(normalized)) {
    result.ticker = tickerUpper;
  }

  // Share balance — look near ticker for a number in the balance/quantity column
  const sharesPatterns = [
    new RegExp(`\\b${tickerUpper}\\b[^\\n]{0,120}?\\b([\\d,]+)\\b`, 'i'),
    /(?:balance|available\s*balance|quantity|no\.\s*of\s*shares)[:\s]+([0-9,]+)/i,
  ];
  for (const p of sharesPatterns) {
    const m = normalized.match(p);
    if (m) {
      const n = parseInt(m[1].replace(/,/g, ''), 10);
      if (!isNaN(n) && n > 0 && n < 1_000_000_000) { result.sharesOwned = n; break; }
    }
  }

  // Statement date
  const dateMatch = normalized.match(/(?:as\s*(?:at|of)|statement\s*date|date)[:\s]+(\d{1,2}[\s\/\-]\w{3,9}[\s\/\-]\d{4}|\d{1,2}[\/\-]\d{1,2}[\/\-]\d{4})/i);
  if (dateMatch) result.statementDate = dateMatch[1];

  // Broker name from known SGX brokers
  const brokerMap: Record<string, string> = {
    'dbs vickers': 'DBS Vickers',
    'ocbc securities': 'OCBC Securities',
    'uob kay hian': 'UOB Kay Hian',
    'maybank securities': 'Maybank Securities',
    'phillip securities': 'Phillip Securities',
    'tiger brokers': 'Tiger Brokers',
    'moomoo': 'moomoo',
    'interactive brokers': 'Interactive Brokers',
    'central depository': 'CDP (SGX)',
  };
  for (const [key, name] of Object.entries(brokerMap)) {
    if (normalized.toLowerCase().includes(key)) { result.brokerName = name; break; }
  }

  let score = 0;
  if (result.accountHolderName) score++;
  if (result.cccdNumber) score++;
  if (result.securitiesAccount) score++;
  if (result.ticker) score++;
  if (result.sharesOwned) score++;
  result.confidence = score >= 4 ? 'high' : score >= 2 ? 'medium' : 'low';

  return result;
}

// ── Thailand TSD statement ─────────────────────────────────────────────────
// Covers: Kasikorn Securities, SCB Securities, Bualuang Securities,
//         Krungthai Zmico, TISCO, Phillip Capital Thailand, KGI, Yuanta
export function parseTsdStatement(text: string, expectedTicker: string): ExtractedVerificationData {
  const result: ExtractedVerificationData = {};
  const normalized = text.replace(/\r\n/g, '\n').replace(/[ \t]+/g, ' ');

  // Account holder name — Thai/English bilingual statements
  const namePatterns = [
    /(?:ชื่อ\s*(?:ผู้ถือ|เจ้าของ\s*บัญชี)|account\s*holder\s*name|name)[:\s]+([^\n\d]{3,60})(?:\n|$)/i,
    /(?:ชื่อ-สกุล|ชื่อ)[:\s]+([^\n\d]{3,60})(?:\n|$)/i,
  ];
  for (const p of namePatterns) {
    const m = normalized.match(p);
    if (m) { result.accountHolderName = m[1].trim(); break; }
  }

  // Thai national ID — 13 digits (may appear with hyphens: X-XXXX-XXXXX-XX-X)
  const thaiIdPatterns = [
    /(?:เลขบัตรประชาชน|เลขประจำตัว|national\s*id|id\s*(?:no|number))[:\s]+([\d\-]{13,17})/i,
    /\b(\d{1}-\d{4}-\d{5}-\d{2}-\d{1})\b/,
    /\b(\d{13})\b(?=.*(?:ประชาชน|national|identity))/i,
  ];
  for (const p of thaiIdPatterns) {
    const m = normalized.match(p);
    if (m) { result.cccdNumber = m[1].replace(/-/g, ''); break; }
  }
  // Fallback: first 13-digit number
  if (!result.cccdNumber) {
    const m = normalized.match(/\b(\d{13})\b/);
    if (m) result.cccdNumber = m[1];
  }

  // TSD / securities account number
  const accPatterns = [
    /(?:เลขที่บัญชี|หมายเลขบัญชี|tsd\s*account|securities\s*account|account\s*(?:no|number))[:\s]+([A-Z0-9\-]{4,16})/i,
    /(?:บัญชีหลักทรัพย์)[:\s]+([A-Z0-9\-]{4,16})/i,
  ];
  for (const p of accPatterns) {
    const m = normalized.match(p);
    if (m) { result.securitiesAccount = m[1].replace(/-/g, '').toUpperCase(); break; }
  }

  // Thai exchange ticker
  const tickerUpper = expectedTicker.toUpperCase();
  if (new RegExp(`\\b${tickerUpper}\\b`).test(normalized)) {
    result.ticker = tickerUpper;
  }

  // Share balance
  const sharesPatterns = [
    new RegExp(`\\b${tickerUpper}\\b[^\\n]{0,120}?\\b([\\d,]+)\\b`, 'i'),
    /(?:จำนวน(?:หุ้น)?|ยอดคงเหลือ|balance|quantity)[:\s]+([0-9,]+)/i,
  ];
  for (const p of sharesPatterns) {
    const m = normalized.match(p);
    if (m) {
      const n = parseInt(m[1].replace(/,/g, ''), 10);
      if (!isNaN(n) && n > 0 && n < 1_000_000_000) { result.sharesOwned = n; break; }
    }
  }

  // Statement date
  const dateMatch = normalized.match(/(?:วันที่|date|as\s*of)[:\s]+(\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{4}|\d{4}-\d{2}-\d{2})/i);
  if (dateMatch) result.statementDate = dateMatch[1];

  // Broker from known Thai brokers
  const brokerMap: Record<string, string> = {
    'kasikorn': 'Kasikorn Securities (KS)',
    'kbank': 'Kasikorn Securities (KS)',
    'scb securities': 'SCB Securities',
    'bualuang': 'Bualuang Securities',
    'krungthai': 'Krungthai Zmico',
    'zmico': 'Krungthai Zmico',
    'tisco': 'TISCO Securities',
    'phillip': 'Phillip Capital Thailand',
    'kgi': 'KGI Securities',
    'yuanta': 'Yuanta Securities',
    'asia plus': 'Asia Plus Securities',
    'thailand securities depository': 'TSD',
    'tsd': 'TSD',
  };
  for (const [key, name] of Object.entries(brokerMap)) {
    if (normalized.toLowerCase().includes(key)) { result.brokerName = name; break; }
  }

  let score = 0;
  if (result.accountHolderName) score++;
  if (result.cccdNumber) score++;
  if (result.securitiesAccount) score++;
  if (result.ticker) score++;
  if (result.sharesOwned) score++;
  result.confidence = score >= 4 ? 'high' : score >= 2 ? 'medium' : 'low';

  return result;
}

// ── Vietnam VSD statement ─────────────────────────────────────────────────
// Parse Vietnamese VSD / brokerage account statement text
// Supports common formats from SSI, VPS, VCSC, MBS, HSC, BSC, TCBS, etc.
export function parseVsdStatement(text: string, expectedTicker: string): ExtractedVerificationData {
  const result: ExtractedVerificationData = {};

  // Normalize whitespace
  const normalized = text.replace(/\r\n/g, '\n').replace(/[ \t]+/g, ' ');
  const lines = normalized.split('\n').map(l => l.trim()).filter(Boolean);

  // Account holder name
  // Handle "Ho va ten / Full Name: Value" and similar bilingual formats
  const namePatterns = [
    /(?:ho\s*va\s*ten|họ\s*(?:và\s*)?tên)[^:\n]*:\s*([^\n]+)/i,
    /(?:full\s*name|account\s*holder)[:\s]+([^\n\d]+?)(?:\n|$)/i,
    /(?:tên\s*chủ\s*tài\s*khoản|chủ\s*tài\s*khoản)[:\s]+([^\n\d]+?)(?:\n|$)/i,
  ];
  for (const p of namePatterns) {
    const m = normalized.match(p);
    if (m) { result.accountHolderName = m[1].trim(); break; }
  }

  // CCCD / CMND number (9 or 12 digits)
  const cccdPatterns = [
    /(?:số\s*(?:cccd|cmnd|căn\s*cước|chứng\s*minh|định\s*danh))[:\s]+(\d{9,12})/i,
    /(?:id\s*(?:number|no)|cccd|cmnd)[:\s]+(\d{9,12})/i,
    /\b(\d{12})\b(?=.*(?:cccd|căn\s*cước))/i,
    /\b(\d{9})\b(?=.*(?:cmnd|chứng\s*minh))/i,
  ];
  for (const p of cccdPatterns) {
    const m = normalized.match(p);
    if (m) { result.cccdNumber = m[1]; break; }
  }
  // Fallback: first 12-digit number found
  if (!result.cccdNumber) {
    const m = normalized.match(/\b(\d{12})\b/);
    if (m) result.cccdNumber = m[1];
  }

  // Securities account number (format: XYZNNNNNN or similar)
  const accountPatterns = [
    /(?:số\s*tài\s*khoản\s*lưu\s*ký|so\s*tai\s*khoan\s*luu\s*ky|tk\s*lưu\s*ký|tài\s*khoản\s*ck)[:\s]+([A-Z0-9]{4,16})/i,
    /(?:securities\s*account|account\s*(?:no|number))[:\s]+([A-Z0-9]{6,16})/i,
    /(?:stk|số\s*tk)[:\s]+([A-Z0-9]{6,16})/i,
  ];
  for (const p of accountPatterns) {
    const m = normalized.match(p);
    if (m) { result.securitiesAccount = m[1].toUpperCase(); break; }
  }

  // Stock ticker — look for the expected ticker first
  const tickerUpper = expectedTicker.toUpperCase();
  const tickerPatterns = [
    new RegExp(`\\b${tickerUpper}\\b`),
    /(?:mã\s*(?:chứng\s*khoán|ck)|ticker)[:\s]+([A-Z]{2,6})/i,
    /(?:stock\s*(?:code|symbol))[:\s]+([A-Z]{2,6})/i,
  ];
  if (tickerPatterns[0].test(normalized)) {
    result.ticker = tickerUpper;
  } else {
    for (const p of tickerPatterns.slice(1)) {
      const m = normalized.match(p);
      if (m) { result.ticker = m[1].toUpperCase(); break; }
    }
  }

  // Shares owned — look near the expected ticker
  const sharesPatterns = [
    // Explicit statement: "So co phan FPT so huu: 10,000"
    new RegExp(`(?:so co phan|số cổ phần)\\s+${tickerUpper}[^:\\n]*:\\s*([\\d,.]+)`, 'i'),
    // Table row: "FPT  FPT Corporation  10,000  HOSE" — grab number after ticker
    new RegExp(`^\\s*${tickerUpper}\\s+[^\\n]{2,40}?\\s+([\\d,]+)\\s+(?:HOSE|HNX|UPCOM)`, 'im'),
    // Explicit with units
    new RegExp(`${tickerUpper}[^\\n]{0,80}?([\\d,]+)\\s*(?:cp|cổ phần|cổ phiếu|shares?)`, 'i'),
    /(?:số\s*(?:lượng|dư|cp)|balance|quantity)[:\s]+([0-9,\.]+)/i,
    /(?:số\s*cổ\s*phần\s*(?:ủy\s*quyền|nắm\s*giữ))[:\s]+([0-9,\.]+)/i,
  ];
  for (const p of sharesPatterns) {
    const m = normalized.match(p);
    if (m) {
      const cleaned = m[1].replace(/[,.]/g, '').trim();
      const n = parseInt(cleaned, 10);
      if (!isNaN(n) && n > 0 && n < 1_000_000_000) { result.sharesOwned = n; break; }
    }
  }

  // Statement date
  const datePatterns = [
    /(?:ngày\s*(?:báo\s*cáo|sao\s*kê|lập\s*báo\s*cáo))[:\s]+(\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{4})/i,
    /(?:date|ngày)[:\s]+(\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{4})/i,
    /(\d{1,2}\/\d{1,2}\/\d{4})/,
    /(\d{4}-\d{2}-\d{2})/,
  ];
  for (const p of datePatterns) {
    const m = normalized.match(p);
    if (m) { result.statementDate = m[1]; break; }
  }

  // Broker / securities company name
  const brokerPatterns = [
    /(?:công\s*ty\s*(?:chứng\s*khoán|ck)|securities\s*company)[:\s]+([^\n]+)/i,
    /(?:đơn\s*vị\s*lưu\s*ký)[:\s]+([^\n]+)/i,
  ];
  for (const p of brokerPatterns) {
    const m = normalized.match(p);
    if (m) { result.brokerName = m[1].trim().slice(0, 80); break; }
  }

  // Determine confidence
  let score = 0;
  if (result.accountHolderName) score++;
  if (result.cccdNumber) score++;
  if (result.securitiesAccount) score++;
  if (result.ticker) score++;
  if (result.sharesOwned) score++;
  result.confidence = score >= 4 ? 'high' : score >= 2 ? 'medium' : 'low';

  return result;
}
