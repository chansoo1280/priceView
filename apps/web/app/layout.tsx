import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { ConnectionBanner, NativeBridge, UpdateProvider } from "@/app";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "알고싶은 물가", template: "%s · 알고싶은 물가" },
  description: "우리 동네 생필품 물가를 간단히 확인해요. 서울시 생필품 가격 정보 기준.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#ecedef",
  // Edge-to-edge in the Android app: the page pads itself with the safe area (android-e2e-plan 1-3).
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // Capacitor sets --safe-area-inset-* on <html> before hydration.
    <html lang="ko" suppressHydrationWarning>
      <body>
        <UpdateProvider>{children}</UpdateProvider>
        <NativeBridge />
        <ConnectionBanner />
      </body>
    </html>
  );
}
