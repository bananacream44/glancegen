import { SignJWT, jwtVerify } from 'jose';

const SECRET_KEY = new TextEncoder().encode(
  process.env.PROXY_JWT_SECRET || 'proxy-dev-secret-change-in-production-2024'
);

const COOKIE_NAME = 'proxy_session';
const TOKEN_EXPIRY_SECONDS = 7 * 24 * 60 * 60; // 7 days

export interface ProxySessionPayload {
  userId: string;
  email: string;
  fullName: string;
  role: 'shareholder' | 'firm';
}

export async function signProxyJwt(payload: ProxySessionPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${TOKEN_EXPIRY_SECONDS}s`)
    .sign(SECRET_KEY);
}

export async function verifyProxyJwt(token: string): Promise<ProxySessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, SECRET_KEY);
    return {
      userId: payload.userId as string,
      email: payload.email as string,
      fullName: payload.fullName as string,
      role: (payload.role as string || 'shareholder') as 'shareholder' | 'firm',
    };
  } catch {
    return null;
  }
}

export function getProxyCookieOptions() {
  return {
    name: COOKIE_NAME,
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    maxAge: TOKEN_EXPIRY_SECONDS,
    path: '/',
  };
}

export { COOKIE_NAME as PROXY_COOKIE_NAME };
