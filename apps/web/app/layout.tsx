import type { ReactNode } from "react";

export const metadata = {
  title: "priceView",
  description: "서울시 생필품 가격 정보",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
