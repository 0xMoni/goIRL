import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { cookies } from "next/headers";
import "./globals.css";
import { SiteHeader } from "@/components/site-header";
import { PwaRegister } from "@/components/pwa-register";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "goIRL · Log off. Show up.",
  description:
    "Log off. Show up. Hackathons, meetups and workshops across India, and whether they're fine to walk into alone.",
  openGraph: {
    title: "goIRL",
    description:
      "Log off. Show up. Hackathons, meetups and workshops across India, and whether they're fine to walk into alone.",
    type: "website",
    images: [
      {
        url: "/og-image.svg",
        width: 1200,
        height: 630,
        alt: "goIRL — Tech events worth showing up to",
      },
    ],
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: "/apple-touch-icon.png",
  },
};

// Prevents flash-of-wrong-theme on initial paint when the user hasn't yet
// set an explicit preference - relies on matchMedia synchronously at head.
const NO_FLASH_SCRIPT = `(function(){try{var t=document.cookie.match(/ite_theme=(dark|light)/);if(!t&&window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches){document.documentElement.classList.add('dark');}}catch(e){}})();`;

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const jar = await cookies();
  const theme = jar.get("ite_theme")?.value;
  const htmlClass = `${geistSans.variable} ${geistMono.variable} h-full antialiased${theme === "dark" ? " dark" : ""}`;

  return (
    <html lang="en" className={htmlClass} suppressHydrationWarning>
      <head>
        <link rel="manifest" href="/manifest.json" />
        <meta name="theme-color" content="#6d28d9" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="goIRL" />
        <link rel="apple-touch-icon" href="/icons/icon.svg" />
        {!theme && (
          <script dangerouslySetInnerHTML={{ __html: NO_FLASH_SCRIPT }} />
        )}
      </head>
      <body className="min-h-full bg-[var(--background)] font-sans text-[var(--foreground)]">
        <SiteHeader />
        {children}
        <PwaRegister />
      </body>
    </html>
  );
}
