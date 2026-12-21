import type { ReactNode } from "react";
import { RootLayout, rootMetadata, rootViewport } from "@/app";
import "../globals.css";

export const metadata = rootMetadata("ko");
export const viewport = rootViewport;

/** Root layout for the Korean pages (today's URLs) (docs/specs/007-english-support FR-01). */
export default function Layout({ children }: { children: ReactNode }) {
  return <RootLayout lang="ko">{children}</RootLayout>;
}
