import type { Metadata } from "next";
import "./globals.css";
import { SessionWrapper } from "@/components/SessionWrapper";

export const metadata: Metadata = {
  title: "EC Pipeline — Endurance Capital",
  description: "Investment case pipeline tracker",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col" style={{ background: '#F7F7F7' }}>
        <SessionWrapper>{children}</SessionWrapper>
      </body>
    </html>
  );
}
