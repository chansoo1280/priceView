import type { ReactNode } from "react";
import { RootLayout, rootMetadata, rootViewport } from "@/app";
import "../globals.css";

export const metadata = rootMetadata("ja");
export const viewport = rootViewport;

/** Root layout for the Japanese pages under /ja (docs/specs/008-japanese-support). */
export default function Layout({ children }: { children: ReactNode }) {
  return <RootLayout lang="ja">{children}</RootLayout>;
}
