import { NextAuthOptions } from "next-auth";
import GoogleProvider from "next-auth/providers/google";
import CredentialsProvider from "next-auth/providers/credentials";

const ALLOWED_DOMAIN = "endurance-group.com";

export const authOptions: NextAuthOptions = {
  providers: [
    // Google OAuth — primary login, restricted to @endurance-group.com
    ...(process.env.GOOGLE_CLIENT_ID
      ? [
          GoogleProvider({
            clientId: process.env.GOOGLE_CLIENT_ID!,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
            authorization: {
              params: {
                scope: "openid email profile https://www.googleapis.com/auth/drive",
                access_type: "offline",
                prompt: "consent",
              },
            },
          }),
        ]
      : []),
    // Dev credentials — fallback when Google OAuth is not configured
    ...(!process.env.GOOGLE_CLIENT_ID
      ? [
          CredentialsProvider({
            name: "Dev Login",
            credentials: {
              email: { label: "Email", type: "email", placeholder: "you@endurance-group.com" },
              name: { label: "Name", type: "text", placeholder: "Your Name" },
            },
            async authorize(credentials) {
              if (!credentials?.email) return null;
              // In dev mode, still enforce domain restriction
              if (!credentials.email.endsWith(`@${ALLOWED_DOMAIN}`)) return null;
              return {
                id: credentials.email,
                email: credentials.email,
                name: credentials.name || "Dev User",
              };
            },
          }),
        ]
      : []),
  ],
  callbacks: {
    async signIn({ account, profile }) {
      // For Google OAuth, restrict to @endurance-group.com
      if (account?.provider === "google") {
        const email = profile?.email || "";
        if (!email.endsWith(`@${ALLOWED_DOMAIN}`)) {
          return false; // Rejected — shows error page
        }
      }
      return true;
    },
    async jwt({ token, account }) {
      // On initial sign-in, persist Google OAuth tokens
      if (account) {
        token.accessToken = account.access_token;
        token.refreshToken = account.refresh_token;
        token.accessTokenExpires = account.expires_at
          ? account.expires_at * 1000
          : Date.now() + 3600 * 1000;
        return token;
      }

      // If token hasn't expired yet, return it as-is
      if (Date.now() < (token.accessTokenExpires as number || 0)) {
        return token;
      }

      // Token expired — refresh it using the refresh token
      if (token.refreshToken) {
        try {
          const res = await fetch("https://oauth2.googleapis.com/token", {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({
              client_id: process.env.GOOGLE_CLIENT_ID!,
              client_secret: process.env.GOOGLE_CLIENT_SECRET!,
              grant_type: "refresh_token",
              refresh_token: token.refreshToken as string,
            }),
          });
          const refreshed = await res.json();

          if (!res.ok) throw refreshed;

          token.accessToken = refreshed.access_token;
          token.accessTokenExpires = Date.now() + (refreshed.expires_in ?? 3600) * 1000;
          // Google may issue a new refresh token
          if (refreshed.refresh_token) {
            token.refreshToken = refreshed.refresh_token;
          }
        } catch (error) {
          console.error("Failed to refresh Google token:", error);
          // Mark token as errored so the UI can prompt re-login
          token.error = "RefreshAccessTokenError";
        }
      }

      return token;
    },
    async session({ session, token }) {
      // Expose access token to client-side session (used by API routes)
      (session as any).accessToken = token.accessToken;
      return session;
    },
  },
  pages: {
    signIn: "/login",
    error: "/login", // Redirect auth errors back to login
  },
  secret: process.env.NEXTAUTH_SECRET || "dev-secret-change-in-production",
};
