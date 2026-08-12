import { PDFDocument, StandardFonts, rgb, PDFPage } from 'pdf-lib';
import * as fontkit from '@pdf-lib/fontkit';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { ProxyDelegation, ProxyProposal, ProxyUser, ProxyVerification } from '@/types/proxy';

// Vietnamese chars use Latin Extended. pdf-lib's Helvetica doesn't cover all diacritics,
// so we normalize critical field values to ASCII-safe form where needed, while keeping
// the bilingual headings readable. The audit hash is what makes this legally binding.
function asciiFallback(s: string): string {
  return s
    .replace(/[àáâãäåāă]/gi, 'a').replace(/[èéêëēĕ]/gi, 'e')
    .replace(/[ìíîïīĭ]/gi, 'i').replace(/[òóôõöōŏ]/gi, 'o')
    .replace(/[ùúûüūŭ]/gi, 'u').replace(/[ýÿ]/gi, 'y')
    .replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .replace(/[ơ]/g, 'o').replace(/[Ơ]/g, 'O')
    .replace(/[ư]/g, 'u').replace(/[Ư]/g, 'U')
    // tones
    .replace(/[ắặằẳẵ]/g, 'a').replace(/[ấầẩẫậ]/g, 'a')
    .replace(/[ếềểễệ]/g, 'e').replace(/[ốồổỗộ]/g, 'o')
    .replace(/[ớờởỡợ]/g, 'o').replace(/[ứừửữự]/g, 'u')
    .replace(/[ắặằẳẵ]/g, 'a').replace(/[ứừửữự]/g, 'u')
    .replace(/[ắặằẳẵ]/g, 'a').replace(/[ứừửữự]/g, 'u')
    .replace(/̀|́|̂|̃|̈|̉|̛|̣/g, '')
    // Strip any remaining non-Latin1 characters (catches symbols like ✓, ✅, emojis)
    .replace(/[^\x00-\xFF]/g, '');
}

// Alias for clarity — always sanitize before passing to pdf-lib drawText
const safe = asciiFallback;

function drawCenteredText(page: PDFPage, text: string, y: number, font: ReturnType<typeof Object.create>, size: number, color = rgb(0,0,0)) {
  const { width } = page.getSize();
  const w = font.widthOfTextAtSize(text, size);
  page.drawText(text, { x: (width - w) / 2, y, font, size, color });
}

function drawLine(page: PDFPage, y: number, margin = 50) {
  const { width } = page.getSize();
  page.drawLine({ start: { x: margin, y }, end: { x: width - margin, y }, thickness: 0.5, color: rgb(0.7,0.7,0.7) });
}

function wrapText(text: string, font: ReturnType<typeof Object.create>, size: number, maxWidth: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    const test = current ? `${current} ${w}` : w;
    if (font.widthOfTextAtSize(test, size) > maxWidth && current) {
      lines.push(current);
      current = w;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export async function generateProxyDocument(
  delegation: ProxyDelegation,
  proposal: ProxyProposal,
  user: ProxyUser,
  verification: ProxyVerification,
): Promise<Buffer> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.registerFontkit(fontkit);

  const helveticaBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const courier = await pdfDoc.embedFont(StandardFonts.Courier);

  // Embed Dancing Script for the visual signature rendering
  const scriptFontPath = path.join(process.cwd(), 'src', 'lib', 'fonts', 'DancingScript.ttf');
  const scriptFontBytes = fs.readFileSync(scriptFontPath);
  const scriptFont = await pdfDoc.embedFont(scriptFontBytes);

  const page = pdfDoc.addPage([595, 842]); // A4
  const { height } = page.getSize();
  const margin = 50;
  const contentW = 595 - margin * 2;
  let y = height - margin;

  const blue = rgb(0.255, 0.478, 0.769);
  const darkBlue = rgb(0.1, 0.3, 0.6);
  const gray = rgb(0.4, 0.4, 0.4);
  const red = rgb(0.8, 0.2, 0.2);
  const green = rgb(0.2, 0.57, 0.27);

  // Header
  page.drawRectangle({ x: 0, y: height - 80, width: 595, height: 80, color: darkBlue });
  y = height - 30;
  drawCenteredText(page, 'CONG HOA XA HOI CHU NGHIA VIET NAM', y, helveticaBold, 9, rgb(1,1,1));
  y -= 14;
  drawCenteredText(page, 'Doc lap - Tu do - Hanh phuc', y, helvetica, 8, rgb(0.9,0.9,0.9));
  y -= 14;
  drawCenteredText(page, '---o0o---', y, helvetica, 8, rgb(0.8,0.8,0.8));

  y = height - 110;
  drawCenteredText(page, 'GIAY UY QUYEN', y, helveticaBold, 16, blue);
  y -= 18;
  drawCenteredText(page, 'THAM DU VA BIEU QUYET TAI DAI HOI DONG CO DONG', y, helveticaBold, 10, blue);
  y -= 10;
  drawCenteredText(page, '(Proxy Authorization for Shareholder Meeting Attendance and Voting)', y, helvetica, 8, gray);

  // Reference info box
  y -= 20;
  page.drawRectangle({ x: margin, y: y - 40, width: contentW, height: 50, color: rgb(0.95, 0.97, 1) });
  const refId = delegation.id.slice(0, 8).toUpperCase();
  const signedAt = delegation.signatureData?.signedAt
    ? new Date(delegation.signatureData.signedAt).toLocaleString('vi-VN')
    : new Date().toLocaleString('vi-VN');
  page.drawText(safe(`So / Ref No: ${refId}`), { x: margin + 8, y: y - 12, font: helveticaBold, size: 9, color: darkBlue });
  page.drawText(safe(`Ngay ky / Signed: ${signedAt}`), { x: margin + 8, y: y - 28, font: helvetica, size: 8, color: gray });

  y -= 62;
  drawLine(page, y);

  // Section I - Authorizing party
  y -= 18;
  page.drawText('I. THONG TIN BEN UY QUYEN (CO DONG) / AUTHORIZING PARTY (SHAREHOLDER)', {
    x: margin, y, font: helveticaBold, size: 9, color: darkBlue,
  });

  const fields1: [string, string][] = [
    ['Ho va ten / Full Name', asciiFallback(user.fullName)],
    ['So CCCD/CMND / National ID', user.cccdNumber || '(Chua cap nhat / Not provided)'],
    ['Dia chi / Address', asciiFallback(user.address || '(Chua cap nhat)')],
    ['Email', user.email],
    ['So TK luu ky / Securities Acct', verification.securitiesAccount || '(Xem tai lieu kem theo)'],
    ['So co phan uy quyen / Shares', `${verification.sharesOwned.toLocaleString()} co phan (shares) ${proposal.company?.ticker || ''}`],
  ];

  for (const [label, value] of fields1) {
    y -= 16;
    page.drawText(asciiFallback(`${label}:`), { x: margin + 8, y, font: helveticaBold, size: 8, color: gray });
    const lines = wrapText(asciiFallback(value), helvetica, 8, contentW - 140);
    page.drawText(lines[0] || '', { x: margin + 155, y, font: helvetica, size: 8, color: rgb(0,0,0) });
    for (let i = 1; i < lines.length; i++) {
      y -= 12;
      page.drawText(lines[i], { x: margin + 155, y, font: helvetica, size: 8, color: rgb(0,0,0) });
    }
  }

  y -= 10;
  drawLine(page, y);

  // Section II - Authorized party
  y -= 16;
  page.drawText('II. THONG TIN BEN DUOC UY QUYEN / AUTHORIZED PARTY (PROXY)', {
    x: margin, y, font: helveticaBold, size: 9, color: darkBlue,
  });

  const fields2: [string, string][] = [
    ['Ho va ten / Full Name', asciiFallback(delegation.delegateName)],
    ['So CCCD/CMND / National ID', delegation.delegateCccd || '(Xem ho so to chuc)'],
    ['Loai uy quyen / Proxy Type', delegation.delegateType === 'firm' ? 'To chuc (Firm/Organization)' : 'Ca nhan (Individual)'],
  ];

  for (const [label, value] of fields2) {
    y -= 16;
    page.drawText(safe(`${label}:`), { x: margin + 8, y, font: helveticaBold, size: 8, color: gray });
    page.drawText(safe(value), { x: margin + 155, y, font: helvetica, size: 8, color: rgb(0,0,0) });
  }

  y -= 10;
  drawLine(page, y);

  // Section III - Meeting details
  y -= 16;
  page.drawText('III. NOI DUNG UY QUYEN / SCOPE OF AUTHORIZATION', {
    x: margin, y, font: helveticaBold, size: 9, color: darkBlue,
  });

  const meetingFields: [string, string][] = [
    ['Cong ty / Company', safe(`${proposal.company?.companyName || ''} (${proposal.company?.ticker || ''})`)],
    ['Loai cuoc hop / Meeting Type', proposal.proposalType === 'AGM' ? 'DHDCD Thuong nien (AGM)' : 'DHDCD Bat thuong (EGM)'],
    ['Ngay hop / Meeting Date', new Date(proposal.meetingDate).toLocaleDateString('en-GB')],
    ['Ngay chot DS / Record Date', new Date(proposal.recordDate).toLocaleDateString('en-GB')],
    ['Han nop / Submission Deadline', new Date(proposal.submissionDeadline).toLocaleDateString('en-GB')],
  ];

  for (const [label, value] of meetingFields) {
    y -= 16;
    page.drawText(safe(`${label}:`), { x: margin + 8, y, font: helveticaBold, size: 8, color: gray });
    page.drawText(safe(value), { x: margin + 155, y, font: helvetica, size: 8, color: rgb(0,0,0) });
  }

  // Voting instructions
  y -= 16;
  page.drawText('Huong dan bieu quyet / Voting Instructions:', { x: margin + 8, y, font: helveticaBold, size: 8, color: gray });

  const voteColors = { approve: green, reject: red, abstain: gray };
  const voteLabels = { approve: 'CHAP THUAN (Approve)', reject: 'TU CHOI (Reject)', abstain: 'KHONG BIEU QUYET (Abstain)' };

  for (const vi of delegation.votingInstructions) {
    const res = proposal.resolutions.find(r => r.id === vi.resolutionId);
    if (!res) continue;
    y -= 14;
    const resTitle = asciiFallback(res.title).slice(0, 60);
    const voteText = voteLabels[vi.vote] || vi.vote;
    const color = voteColors[vi.vote] || gray;
    page.drawText(`  To trinh ${res.number}: ${resTitle}`, { x: margin + 8, y, font: helvetica, size: 7.5, color: rgb(0,0,0) });
    page.drawText(`=> ${voteText}`, { x: margin + 380, y, font: helveticaBold, size: 7.5, color });
  }

  y -= 10;
  drawLine(page, y);

  // Section IV - Return address (mail-in / scan only)
  const isUnsigned = delegation.signatureData?.signatureMethod?.includes('UNSIGNED') ||
    delegation.signatureData?.signatureMethod?.includes('Mail-in') ||
    delegation.signatureData?.signatureMethod?.includes('mail');
  const returnAddress = proposal.submissionAddress;

  if (isUnsigned && returnAddress) {
    y -= 16;
    page.drawText('IV. NOI NON GUI / RETURN ADDRESS', {
      x: margin, y, font: helveticaBold, size: 9, color: darkBlue,
    });
    y -= 6;
    // Yellow-tinted box
    const addrLines = returnAddress.split('\n').filter(Boolean);
    const boxH = 16 + addrLines.length * 13 + 10;
    page.drawRectangle({ x: margin, y: y - boxH, width: contentW, height: boxH,
      color: rgb(1, 0.98, 0.93), borderColor: rgb(0.85, 0.72, 0.3), borderWidth: 1 });
    y -= 14;
    page.drawText('Please sign and post this completed form to:', {
      x: margin + 8, y, font: helvetica, size: 8, color: rgb(0.5, 0.4, 0.1),
    });
    for (const line of addrLines) {
      y -= 13;
      page.drawText(safe(line), { x: margin + 8, y, font: helveticaBold, size: 8.5, color: rgb(0.2, 0.15, 0) });
    }
    y -= 10;
    drawLine(page, y);
  }

  // Section V - Visual signature + audit record (or IV if no return address shown)
  const sigSectionNum = (isUnsigned && returnAddress) ? 'V' : 'IV';
  y -= 16;
  page.drawText(`${sigSectionNum}. CHU KY / SIGNATURE`, {
    x: margin, y, font: helveticaBold, size: 9, color: darkBlue,
  });

  // ── Visual signature box ──────────────────────────────────────────────────
  const sigBoxH = 72;
  const sigBoxY = y - sigBoxH - 8;
  const sigBoxW = contentW;

  // Outer box
  page.drawRectangle({ x: margin, y: sigBoxY, width: sigBoxW, height: sigBoxH,
    borderColor: rgb(0.7, 0.78, 0.9), borderWidth: 1, color: rgb(0.97, 0.98, 1) });

  // "Signed by" label top-left
  page.drawText('Signed by / Ky boi:', {
    x: margin + 8, y: sigBoxY + sigBoxH - 14, font: helvetica, size: 7, color: gray,
  });

  // Signature rendered in Dancing Script — the signer's name in large script
  const sigName = safe(user.fullName);
  const scriptSize = 28;
  const sigNameW = scriptFont.widthOfTextAtSize(sigName, scriptSize);
  const sigNameX = margin + (sigBoxW - sigNameW) / 2;
  const sigNameY = sigBoxY + sigBoxH - 44;
  page.drawText(sigName, { x: sigNameX, y: sigNameY, font: scriptFont, size: scriptSize, color: rgb(0.05, 0.15, 0.45) });

  // Signature underline
  page.drawLine({
    start: { x: margin + 20, y: sigNameY - 4 },
    end:   { x: margin + sigBoxW - 20, y: sigNameY - 4 },
    thickness: 0.75, color: rgb(0.6, 0.65, 0.75),
  });

  // Date bottom-right
  const sigData = delegation.signatureData;
  const sigDateStr = sigData.signedAt
    ? new Date(sigData.signedAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
    : new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  const dateLabel = `Date: ${sigDateStr}`;
  const dateLabelW = helvetica.widthOfTextAtSize(dateLabel, 7.5);
  page.drawText(dateLabel, {
    x: margin + sigBoxW - dateLabelW - 8, y: sigBoxY + 8,
    font: helvetica, size: 7.5, color: gray,
  });

  // Method bottom-left
  page.drawText('Electronic signature via OTP', {
    x: margin + 8, y: sigBoxY + 8, font: helvetica, size: 7.5, color: gray,
  });

  y = sigBoxY - 10;

  // ── Audit metadata strip ──────────────────────────────────────────────────
  const auditFields: [string, string][] = [
    ['Sig ID', sigData.signatureId || refId],
    ['Doc hash', (sigData.documentHash || '').slice(0, 40) + '...'],
    ['Signed at', sigData.signedAt ? new Date(sigData.signedAt).toISOString() : ''],
    ['Signer IP', sigData.signerIp || ''],
    ['Email', sigData.signerEmail || user.email],
  ];

  page.drawRectangle({ x: margin, y: y - (auditFields.length * 12) - 6, width: contentW,
    height: auditFields.length * 12 + 10, color: rgb(0.97, 0.97, 0.97) });

  for (const [label, value] of auditFields) {
    if (!value) continue;
    y -= 12;
    page.drawText(`${label}:`, { x: margin + 6, y, font: helveticaBold, size: 6.5, color: gray });
    page.drawText(asciiFallback(value), { x: margin + 55, y, font: courier, size: 6.5, color: rgb(0.2, 0.2, 0.2) });
  }

  y -= 14;
  drawLine(page, y);

  // Footer
  y -= 14;
  const footerText = 'Tai lieu nay duoc tao boi He thong Uy Quyen Dien Tu | Bao quan theo Luat Luu tru 2011';
  drawCenteredText(page, footerText, y, helvetica, 7, gray);
  y -= 11;
  drawCenteredText(page, `Hash: ${crypto.createHash('sha256').update(delegation.id + user.id + proposal.id).digest('hex').slice(0,40)}`, y, courier, 6.5, gray);

  // Add second page for legal notice
  const page2 = pdfDoc.addPage([595, 842]);
  let y2 = 842 - margin;
  page2.drawText('LEGAL NOTICE', { x: margin, y: y2, font: helveticaBold, size: 12, color: darkBlue });
  y2 -= 8;
  page2.drawLine({ start: { x: margin, y: y2 }, end: { x: 595 - margin, y: y2 }, thickness: 1, color: blue });

  const isSGX = proposal.company?.exchange === 'SGX';
  const isThai = proposal.company?.exchange === 'SET' || proposal.company?.exchange === 'mai';
  const isThaiEsign = isThai && (delegation.signatureData?.signatureMethod?.includes('ETDA') ?? false);

  const legalText = isSGX ? [
    '',
    '1. LEGAL BASIS:',
    '   - Electronic Transactions Act (Cap. 88), Singapore',
    '   - Companies Act (Cap. 50), Singapore — proxy voting provisions',
    '   - Securities and Futures Act (Cap. 289), Singapore',
    '   - SGX Listing Rules — proxy submission requirements',
    '',
    '2. SIGNATURE TYPE:',
    '   Electronic signature authenticated via One-Time Password (OTP) per Section 8 of the',
    '   Electronic Transactions Act (Cap. 88). Authentication factors: (1) verified account',
    '   identity; (2) OTP delivered to registered email; (3) document hash; (4) audit trail.',
    '   This electronic signature has the same legal effect as a handwritten signature per',
    '   Section 8(1) ETA. Its validity cannot be denied solely on the basis that it is in',
    '   electronic form (Section 4 ETA).',
    '',
    '3. LEGAL VALIDITY:',
    '   This proxy form has the same legal force as a paper proxy document. It has been',
    '   authenticated via a secure OTP process and is tamper-evident through cryptographic',
    '   hashing. The document satisfies the requirements of the Companies Act (Cap. 50)',
    '   for proxy appointment at general meetings.',
    '',
    '4. DATA PROTECTION:',
    '   Personal data is processed in accordance with the Personal Data Protection Act 2012',
    '   (PDPA). You have rights to access and correct your personal data.',
    '',
    '5. VERIFICATION:',
    '   This document can be verified via the system using the reference number above.',
  ] : isThaiEsign ? [
    '',
    '1. LEGAL BASIS:',
    '   - Electronic Transactions Development Agency Act B.E. 2562 (ETDA), Section 26',
    '   - Civil and Commercial Code of Thailand (Section 798-844) — agency and proxy',
    '   - Public Limited Companies Act B.E. 2535 — shareholder proxy provisions',
    '   - Securities and Exchange Act B.E. 2535 — securities regulations',
    '   - SET/mai Listing Rules — shareholder meeting requirements',
    '',
    '2. SIGNATURE TYPE:',
    '   Electronic signature authenticated via One-Time Password (OTP) per ETDA Act B.E. 2562.',
    '   Authentication factors: (1) verified account identity; (2) OTP to registered email;',
    '   (3) document hash; (4) tamper-evident audit trail.',
    '   This electronic signature has the same legal effect as a handwritten signature',
    '   per Section 26 of the ETDA Act B.E. 2562.',
    '',
    '3. LEGAL VALIDITY:',
    '   This proxy document constitutes a valid appointment of proxy under the Public',
    '   Limited Companies Act B.E. 2535, authenticated electronically per ETDA B.E. 2562.',
    '',
    '4. DATA PROTECTION:',
    '   Personal data is processed in accordance with the Personal Data Protection Act',
    '   B.E. 2562 (PDPA Thailand). You have rights to access and correct your personal data.',
    '',
    '5. VERIFICATION:',
    '   This document can be verified via the system using the reference number above.',
  ] : isThai ? [
    '',
    '1. LEGAL BASIS:',
    '   - Civil and Commercial Code of Thailand (Section 798-844) — agency and proxy',
    '   - Public Limited Companies Act B.E. 2535 — shareholder proxy provisions',
    '   - Securities and Exchange Act B.E. 2535 — securities regulations',
    '   - SET/mai Listing Rules — shareholder meeting requirements',
    '',
    '2. SIGNATURE TYPE:',
    '   Wet-ink (handwritten) signature on printed proxy form, submitted by scan upload.',
    '   The original signed document is the legal instrument. The scanned copy is retained',
    '   for record-keeping and verification purposes.',
    '',
    '3. LEGAL VALIDITY:',
    '   This proxy document constitutes a valid appointment of proxy under the Public',
    '   Limited Companies Act B.E. 2535. The shareholder must retain the original signed',
    '   form as this may be requested for verification.',
    '',
    '4. DATA PROTECTION:',
    '   Personal data is processed in accordance with the Personal Data Protection Act',
    '   B.E. 2562 (PDPA Thailand). You have rights to access and correct your personal data.',
    '',
    '5. VERIFICATION:',
    '   This document can be verified via the system using the reference number above.',
  ] : [
    '',
    '1. CO SO PHAP LY / LEGAL BASIS:',
    '   - Luat Giao dich dien tu 2023 (Luat so 20/2023/QH15) - Hieu luc 01/07/2024',
    '     Law on Electronic Transactions 2023 (Law No. 20/2023/QH15) - Effective 01/07/2024',
    '   - Luat Doanh nghiep 2020 (Luat so 59/2020/QH14) - Dieu 144, 148',
    '     Law on Enterprises 2020 (Law No. 59/2020/QH14) - Articles 144, 148',
    '   - Luat Chung khoan 2019 (Luat so 54/2019/QH14)',
    '     Law on Securities 2019 (Law No. 54/2019/QH14)',
    '   - Nghi dinh 13/2023/ND-CP ve Bao ve du lieu ca nhan',
    '     Decree 13/2023/ND-CP on Personal Data Protection',
    '',
    '2. LOAI CHU KY / SIGNATURE TYPE:',
    '   Chu ky tay (wet-ink) tren mau giay uy quyen da in, nop qua buu dien.',
    '   Handwritten (wet-ink) signature on printed proxy form, submitted by post.',
    '',
    '3. HIEU LUC PHAP LY / LEGAL VALIDITY:',
    '   Giay Uy Quyen nay co gia tri phap ly theo Luat Doanh nghiep 2020, Dieu 144, 148.',
    '   This proxy has legal force per Law on Enterprises 2020, Articles 144, 148.',
    '',
    '4. BAO MAT DU LIEU / DATA SECURITY:',
    '   Du lieu ca nhan duoc xu ly theo Nghi dinh 13/2023/ND-CP.',
    '   Personal data processed per Decree 13/2023/ND-CP.',
    '',
    '5. KIEM TRA TINH XAC THUC / VERIFICATION:',
    '   Tai lieu nay co the duoc kiem tra tinh xac thuc tai he thong qua ma tham chieu.',
    '   This document can be verified via the system using the reference number above.',
  ];

  for (const line of legalText) {
    y2 -= 13;
    if (y2 < margin) break;
    if (line.startsWith('   ')) {
      page2.drawText(line, { x: margin, y: y2, font: helvetica, size: 7.5, color: rgb(0,0,0) });
    } else if (line.match(/^\d\./)) {
      page2.drawText(line, { x: margin, y: y2, font: helveticaBold, size: 8, color: darkBlue });
    } else {
      page2.drawText(line, { x: margin, y: y2, font: helvetica, size: 7.5, color: gray });
    }
  }

  const pdfBytes = await pdfDoc.save();
  return Buffer.from(pdfBytes);
}

export function computeDocumentHash(content: string): string {
  return crypto.createHash('sha256').update(content).digest('hex');
}
