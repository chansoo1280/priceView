import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { UpdateProvider } from "@/features/app-update";
import { getDictionary, LangProvider, type Lang } from "@/shared/i18n";
import { ConnectionBanner, NativeBridge } from "../native/NativeBridge";
import { LangRedirect } from "./LangRedirect";
import { LANG_REDIRECT_SCRIPT } from "./langRedirectScript";

const SITE_URL = "https://price-view.vercel.app";

/** Title template and description in the page language (docs/specs/007-english-support FR-04). */
export function rootMetadata(lang: Lang): Metadata {
  const t = getDictionary(lang).meta;
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: t.appName, template: `%s · ${t.appName}` },
    description: t.description,
  };
}

export const rootViewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#ecedef",
  // Edge-to-edge in the Android app: the page pads itself with the safe area (android-e2e-plan 1-3).
  viewportFit: "cover",
};

/**
 * `<html>` for one language. Each language is its own root layout (app/(ko), app/en), so
 * `lang` is right in the static HTML and switching language is a full page load.
 */
export function RootLayout({ lang, children }: { lang: Lang; children: ReactNode }) {
  return (
    // Capacitor sets --safe-area-inset-* on <html> before hydration.
    <html lang={lang} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: LANG_REDIRECT_SCRIPT }} />
      </head>
      <body>
        <LangProvider lang={lang}>
          <UpdateProvider>{children}</UpdateProvider>
          <NativeBridge />
          <ConnectionBanner />
          <LangRedirect />
        </LangProvider>
      </body>
    </html>
  );
}
