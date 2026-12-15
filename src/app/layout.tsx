import type { Metadata } from "next";
import { IBM_Plex_Sans, JetBrains_Mono, Space_Grotesk } from "next/font/google";
import "./globals.css";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-display",
  display: "swap",
});

const ibmPlexSans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "RedTeam Arena — Live Adversarial Code Combat on Fireworks Nexus",
  description:
    "Four parallel red-team agents exploit your code, a blue-team architect patches it, and red-team re-attacks to verify mitigation in seconds via Fireworks Nexus.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${spaceGrotesk.variable} ${ibmPlexSans.variable} ${jetbrainsMono.variable} dark`}
    >
      <body className="bg-[#0A0B0E] text-[#F1F2F6] font-sans antialiased selection:bg-[#FF6B1A]/30 selection:text-white">
        {children}
      </body>
    </html>
  );
}
