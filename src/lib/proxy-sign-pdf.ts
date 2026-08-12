/**
 * Applies a self-signed PKCS#7 cryptographic digital signature to a proxy PDF.
 *
 * The resulting PDF has an embedded digital signature in the /ByteRange format
 * defined by the PDF specification. Any PDF reader (Adobe Acrobat, etc.) will:
 *   - Show the document as "Signed"
 *   - Display the signer's name, email, signing time, and reason
 *   - Show a tamper-evident indicator — if even one byte is changed after
 *     signing the signature will show as INVALID
 *
 * This is a self-signed certificate (not CA-backed like SingPass/DocuSign),
 * so readers will show "unknown certificate authority" but the cryptographic
 * integrity guarantee is identical.
 */

import { PDFDocument } from 'pdf-lib';
import { pdflibAddPlaceholder } from '@signpdf/placeholder-pdf-lib';
import { SignPdf, Signer } from '@signpdf/signpdf';
import * as forge from 'node-forge';

// Placeholder size in bytes. Must be larger than the actual PKCS#7 output.
// 2048-bit RSA key + one cert ≈ 3-4 KB. 8192 gives comfortable headroom.
const SIGNATURE_LENGTH = 8192;

/**
 * Custom Signer that builds a PKCS#7 detached signature using node-forge.
 */
class ForgeSigner extends Signer {
  private cert: forge.pki.Certificate;
  private privateKey: forge.pki.rsa.PrivateKey;

  constructor(cert: forge.pki.Certificate, privateKey: forge.pki.rsa.PrivateKey) {
    super();
    this.cert = cert;
    this.privateKey = privateKey;
  }

  /**
   * pdfBuffer here is the two PDF byte-ranges concatenated (i.e. the content
   * that needs to be covered by the signature, with the placeholder excluded).
   * We create a detached PKCS#7 SignedData over it.
   */
  async sign(pdfBuffer: Buffer, signingTime?: Date): Promise<Buffer> {
    const p7 = forge.pkcs7.createSignedData();

    // Content is set so the digest can be computed, but won't be included in
    // the DER output because we call sign({ detached: true }).
    p7.content = forge.util.createBuffer(pdfBuffer.toString('binary'));

    p7.addCertificate(this.cert);

    p7.addSigner({
      key: this.privateKey as unknown as string,
      certificate: this.cert,
      digestAlgorithm: forge.pki.oids.sha256,
      authenticatedAttributes: [
        {
          type: forge.pki.oids.contentType,
          value: forge.pki.oids.data,
        },
        {
          // messageDigest is computed automatically by forge
          type: forge.pki.oids.messageDigest,
        },
        {
          type: forge.pki.oids.signingTime,
          value: (signingTime ?? new Date()) as unknown as string,
        },
      ],
    });

    p7.sign({ detached: true });

    const der = forge.asn1.toDer(p7.toAsn1()).getBytes();
    return Buffer.from(der, 'binary');
  }
}

/**
 * Generates a self-signed X.509 certificate tied to the given signer identity.
 * Valid for 2 years from the signing moment.
 */
function generateSignerCertificate(
  signerName: string,
  signerEmail: string,
  signingTime: Date,
): { cert: forge.pki.Certificate; privateKey: forge.pki.rsa.PrivateKey } {
  // 2048-bit RSA — takes ~200-600ms server-side, acceptable for a sign operation
  const keys = forge.pki.rsa.generateKeyPair(2048);

  const cert = forge.pki.createCertificate();
  cert.publicKey = keys.publicKey;
  // Serial: ms timestamp in hex, unique per signing event
  cert.serialNumber = signingTime.getTime().toString(16).toUpperCase();

  cert.validity.notBefore = new Date(signingTime.getTime() - 60_000); // 1 min grace
  cert.validity.notAfter = new Date(signingTime.getTime() + 2 * 365 * 24 * 60 * 60 * 1000);

  const attrs: forge.pki.CertificateField[] = [
    { name: 'commonName',       value: signerName },
    { name: 'emailAddress',     value: signerEmail },
    { name: 'organizationName', value: 'Endurance Capital Proxy System' },
    { name: 'countryName',      value: 'VN' },
  ];
  cert.setSubject(attrs);
  cert.setIssuer(attrs); // self-signed: issuer == subject

  cert.setExtensions([
    { name: 'basicConstraints', cA: false },
    {
      name: 'keyUsage',
      digitalSignature: true,
      nonRepudiation: true,
      keyEncipherment: false,
      dataEncipherment: false,
    },
    { name: 'extKeyUsage', emailProtection: true },
    {
      name: 'subjectAltName',
      altNames: [{ type: 1, value: signerEmail }], // type 1 = rfc822Name (email)
    },
  ]);

  cert.sign(keys.privateKey, forge.md.sha256.create());

  return { cert, privateKey: keys.privateKey };
}

/**
 * Takes a completed proxy PDF buffer, embeds a cryptographic digital signature,
 * and returns the signed PDF buffer.
 *
 * @param pdfBuffer    - Output of generateProxyDocument()
 * @param signerName   - Full name shown in the signature panel
 * @param signerEmail  - Email shown in the signature panel
 * @param reason       - Reason string embedded in the signature (shown in Acrobat)
 * @param signingTime  - The exact moment of signing (should match OTP verification time)
 */
export async function applyDigitalSignature(
  pdfBuffer: Buffer,
  signerName: string,
  signerEmail: string,
  reason: string = 'Proxy Authorization — OTP Electronic Signature',
  signingTime: Date = new Date(),
): Promise<Buffer> {
  // 1. Generate a per-signing-event self-signed certificate
  const { cert, privateKey } = generateSignerCertificate(signerName, signerEmail, signingTime);

  // 2. Load the PDF with pdf-lib and inject the /ByteRange signature placeholder
  const pdfDoc = await PDFDocument.load(pdfBuffer);

  pdflibAddPlaceholder({
    pdfDoc,
    reason,
    contactInfo: signerEmail,
    name: signerName,
    location: 'Electronic — Endurance Capital Proxy System',
    signingTime,
    signatureLength: SIGNATURE_LENGTH,
  });

  // Must save without object streams so signpdf can locate the ByteRange
  const pdfWithPlaceholder = Buffer.from(await pdfDoc.save({ useObjectStreams: false }));

  // 3. Sign the PDF bytes covering the ByteRange (all bytes except the placeholder)
  const signer = new ForgeSigner(cert, privateKey);
  const signpdfInstance = new SignPdf();
  const signedPdf = await signpdfInstance.sign(pdfWithPlaceholder, signer, signingTime);

  return signedPdf;
}
