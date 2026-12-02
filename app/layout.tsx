import type { Metadata, Viewport } from "next";
import { Archivo, Archivo_Narrow } from "next/font/google";
import "./globals.css";
import { AppShell } from "@/components/app";

// Archivo for reading, its narrow cut for headings, tabs and the big numbers.
const body = Archivo({ subsets: ["latin"], weight: ["400", "500", "600", "700", "800"], variable: "--font-body" });
const display = Archivo_Narrow({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--font-display" });

export const metadata: Metadata = {
  title: "Lunchtime TT",
  description: "Lunchtime table tennis scores",
  appleWebApp: { capable: true, title: "Lunchtime TT", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#141414",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB" className={`${body.variable} ${display.variable}`} suppressHydrationWarning>
      <head>
        {/* Apply a saved Light/Dark choice before first paint, so there's no flash. */}
        <script dangerouslySetInnerHTML={{ __html: `try{var t=localStorage.getItem("tt-theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}` }} />
      </head>
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
