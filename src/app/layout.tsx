import type { Metadata, Viewport } from "next";
import "./globals.css";
import { FlashProvider } from "@/components/Flash";

export const metadata: Metadata = {
  title: "Shop OS",
  description: "Lean shop-floor operating system",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Shop OS", statusBarStyle: "default" },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/icon-192.png" },
};

export const viewport: Viewport = { themeColor: "#1d4ed8", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <FlashProvider>{children}</FlashProvider>
      </body>
    </html>
  );
}
