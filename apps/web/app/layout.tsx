import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.scss";

export const metadata: Metadata = {
  title: { default: "알고싶은 물가", template: "%s · 알고싶은 물가" },
  description: "우리 동네 생필품 물가를 간단히 확인해요. 서울시 생필품 가격 정보 기준.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#ecedef",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
