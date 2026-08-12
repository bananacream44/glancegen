import nodemailer from 'nodemailer';

function getTransporter() {
  const host = process.env.SMTP_HOST;
  if (!host) return null;

  return nodemailer.createTransport({
    host,
    port: parseInt(process.env.SMTP_PORT || '587'),
    secure: process.env.SMTP_SECURE === 'true',
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
}

const FROM = process.env.SMTP_FROM || 'noreply@proxy.endurance-group.com';
const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

export async function sendEmailVerification(email: string, fullName: string, token: string) {
  const link = `${APP_URL}/proxy/verify-email?token=${token}`;
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto">
      <h2 style="color:#417AC4">Xác Nhận Email / Email Verification</h2>
      <p>Kính gửi ${fullName},</p>
      <p>Vui lòng nhấp vào liên kết bên dưới để xác nhận địa chỉ email của bạn:</p>
      <p><a href="${link}" style="background:#417AC4;color:#fff;padding:12px 24px;text-decoration:none;border-radius:6px;display:inline-block">Xác nhận email</a></p>
      <p>Liên kết có hiệu lực trong 24 giờ.</p>
      <hr/>
      <p style="font-size:12px;color:#666">
        Dear ${fullName}, please click the link above to verify your email address.
        This link expires in 24 hours.<br/>
        Nếu bạn không đăng ký tài khoản này, vui lòng bỏ qua email này.
      </p>
    </div>
  `;

  const transporter = getTransporter();
  if (!transporter) {
    console.log(`[DEV] Email verification link for ${email}: ${link}`);
    return;
  }
  await transporter.sendMail({ from: FROM, to: email, subject: 'Xác nhận email - Ủy Quyền Cổ Đông', html });
}

export async function sendSignatureOtp(email: string, fullName: string, otp: string, delegationId: string) {
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto">
      <h2 style="color:#417AC4">Mã Xác Thực Chữ Ký Điện Tử</h2>
      <p>Kính gửi ${fullName},</p>
      <p>Mã OTP của bạn để ký Giấy Ủy Quyền (Mã tham chiếu: <strong>${delegationId.slice(0,8).toUpperCase()}</strong>):</p>
      <div style="background:#f5f5f5;padding:24px;text-align:center;border-radius:8px;margin:16px 0">
        <span style="font-size:36px;font-weight:bold;letter-spacing:8px;color:#417AC4">${otp}</span>
      </div>
      <p><strong>Mã có hiệu lực trong 10 phút.</strong></p>
      <p style="color:#D03232">Không chia sẻ mã này với bất kỳ ai. Mã này xác nhận chữ ký điện tử của bạn
      theo Luật Giao dịch điện tử 2023 (Luật 20/2023/QH15).</p>
      <hr/>
      <p style="font-size:12px;color:#666">
        Your OTP for signing Proxy Authorization (Ref: ${delegationId.slice(0,8).toUpperCase()}).
        Valid for 10 minutes. Do not share this code.
        This constitutes an electronic signature per Vietnam Law on Electronic Transactions 2023.
      </p>
    </div>
  `;

  const transporter = getTransporter();
  if (!transporter) {
    console.log(`[DEV] Signature OTP for ${email} (delegation ${delegationId}): ${otp}`);
    return;
  }
  await transporter.sendMail({ from: FROM, to: email, subject: 'Mã OTP ký ủy quyền cổ đông', html });
}

export async function sendPasswordReset(email: string, fullName: string, token: string) {
  const link = `${APP_URL}/proxy/reset-password?token=${token}`;
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto">
      <h2 style="color:#417AC4">Đặt lại mật khẩu / Password Reset</h2>
      <p>Kính gửi ${fullName},</p>
      <p>Nhấp vào liên kết bên dưới để đặt lại mật khẩu của bạn:</p>
      <p><a href="${link}" style="background:#417AC4;color:#fff;padding:12px 24px;text-decoration:none;border-radius:6px;display:inline-block">Đặt lại mật khẩu</a></p>
      <p>Liên kết có hiệu lực trong 1 giờ. Nếu bạn không yêu cầu đặt lại mật khẩu, hãy bỏ qua email này.</p>
      <hr/>
      <p style="font-size:12px;color:#666">
        Dear ${fullName}, click the link above to reset your password.
        This link expires in 1 hour. If you did not request a password reset, please ignore this email.
      </p>
    </div>
  `;

  const transporter = getTransporter();
  if (!transporter) {
    console.log(`[DEV] Password reset link for ${email}: ${link}`);
    return;
  }
  await transporter.sendMail({ from: FROM, to: email, subject: 'Đặt lại mật khẩu - Ủy Quyền Cổ Đông', html });
}

export async function sendDelegationConfirmation(
  email: string, fullName: string, companyName: string,
  delegationId: string, meetingDate: string
) {
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto">
      <h2 style="color:#359244">✓ Giấy Ủy Quyền Đã Được Ký Thành Công</h2>
      <p>Kính gửi ${fullName},</p>
      <p>Giấy Ủy Quyền tham dự ĐHĐCĐ của bạn đã được ký thành công.</p>
      <table style="width:100%;border-collapse:collapse">
        <tr><td style="padding:8px;color:#666">Công ty:</td><td style="padding:8px"><strong>${companyName}</strong></td></tr>
        <tr><td style="padding:8px;color:#666">Mã tham chiếu:</td><td style="padding:8px"><strong>${delegationId.slice(0,8).toUpperCase()}</strong></td></tr>
        <tr><td style="padding:8px;color:#666">Ngày họp:</td><td style="padding:8px"><strong>${meetingDate}</strong></td></tr>
      </table>
      <p>Bạn có thể tải Giấy Ủy Quyền tại: <a href="${APP_URL}/proxy/delegations/${delegationId}">đây</a></p>
      <hr/>
      <p style="font-size:12px;color:#666">
        Your proxy delegation for ${companyName} (Meeting: ${meetingDate}) has been successfully signed.
        Reference: ${delegationId.slice(0,8).toUpperCase()}
      </p>
    </div>
  `;

  const transporter = getTransporter();
  if (!transporter) {
    console.log(`[DEV] Delegation confirmation sent to ${email} for ${companyName}`);
    return;
  }
  await transporter.sendMail({ from: FROM, to: email, subject: `Xác nhận Giấy Ủy Quyền - ${companyName}`, html });
}
