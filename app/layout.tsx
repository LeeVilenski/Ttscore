import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AppShell } from "@/components/app";

export const metadata: Metadata = {
  title: "Lunchtime TT",
  description: "Lunchtime table tennis scores",
  appleWebApp: { capable: true, title: "Lunchtime TT", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0f1720",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB">
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
