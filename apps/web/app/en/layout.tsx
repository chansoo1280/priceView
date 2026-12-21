import type { ReactNode } from "react";
import { RootLayout, rootMetadata, rootViewport } from "@/app";
import "../globals.css";

export const metadata = rootMetadata("en");
export const viewport = rootViewport;

/** Root layout for the English pages under /en (docs/specs/007-english-support FR-01). */
export default function Layout({ children }: { children: ReactNode }) {
  return <RootLayout lang="en">{children}</RootLayout>;
}
