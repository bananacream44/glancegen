import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import { verifyProxyJwt, PROXY_COOKIE_NAME } from "@/lib/proxy-auth";

const PROXY_PUBLIC = ["/proxy", "/proxy/login", "/proxy/register", "/proxy/verify-email"];

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // ── Proxy app authentication ──────────────────────────────────────────────
  if (pathname.startsWith("/proxy/")) {
    // Allow public proxy pages
    const isPublic = PROXY_PUBLIC.some(p => pathname === p || pathname.startsWith(p + "?"))
      || pathname.startsWith("/proxy/verify-email");
    // Allow all proxy API routes (they handle their own auth)
    const isApi = pathname.startsWith("/api/proxy/");

    if (!isPublic && !isApi) {
      const token = req.cookies.get(PROXY_COOKIE_NAME)?.value;
      const session = token ? await verifyProxyJwt(token) : null;
      if (!session) {
        return NextResponse.redirect(new URL("/proxy/login", req.url));
      }
      // Firm routes: only accessible by firm role
      if (pathname.startsWith("/proxy/firm/") && session.role !== 'firm') {
        return NextResponse.redirect(new URL("/proxy/dashboard", req.url));
      }
      // Shareholder routes: redirect firm accounts away from shareholder-only pages
      const shareholderOnly = ["/proxy/dashboard", "/proxy/watchlist", "/proxy/delegations"];
      if (shareholderOnly.some(p => pathname.startsWith(p)) && session.role === 'firm') {
        return NextResponse.redirect(new URL("/proxy/firm/dashboard", req.url));
      }
    }
  }

  // ── Internal EC pipeline authentication ──────────────────────────────────
  if (
    pathname.startsWith("/board") || pathname.startsWith("/glance") ||
    pathname.startsWith("/api/cases") || pathname.startsWith("/api/glance")
  ) {
    const token = await getToken({
      req,
      secret: process.env.NEXTAUTH_SECRET || "dev-secret-change-in-production",
    });
    if (!token) {
      if (pathname.startsWith("/api/")) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      return NextResponse.redirect(new URL("/login", req.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/board/:path*",
    "/glance/:path*",
    "/api/cases/:path*",
    "/api/glance/:path*",
    "/proxy/:path*",
    "/api/proxy/firm/:path*",
  ],
};
