import type { Metadata } from "next";
import { BackButton } from "@/shared/ui/back-button";
import { languageAlternates, type Lang } from "@/shared/i18n";
import { Header } from "@/shared/ui/header";
import { POLICY_IDENTITY, PRIVACY_POLICY, PROVIDER_LINKS } from "../config/policy";

export function privacyMetadata(lang: Lang): Metadata {
  return {
    title: { absolute: PRIVACY_POLICY[lang].title + " · " + POLICY_IDENTITY.app },
    alternates: languageAlternates(lang, "/privacy"),
  };
}

const docStyle =
  "px-5.5 pb-12 text-15 leading-doc [overflow-wrap:anywhere] [&_h2]:mt-6 [&_h2]:mb-2 [&_h2]:text-17 [&_h2]:font-semibold [&_h2]:text-ink-strong [&_p+p]:mt-2 [&_a]:underline [&_a]:underline-offset-2 [&_a:focus-visible]:outline-2 [&_a:focus-visible]:outline-active";
const external = { target: "_blank", rel: "noopener noreferrer" } as const;

/** Same public, non-editable policy for web, installed apps and public test versions. */
export function PrivacyPage({ lang }: { lang: Lang }) {
  const p = PRIVACY_POLICY[lang];
  return (
    <>
      <Header title={p.title} left={<BackButton suffix="/settings" />} />
      <main className={docStyle} lang={lang}>
        <p className="text-14 text-muted">{p.effective}<br />{p.revised}</p>
        {"translation" in p && <p className="text-14 text-muted">{p.translation}</p>}
        <dl className="my-4 rounded-popover bg-surface px-3.5 py-3 [&_dt]:text-13 [&_dt]:text-muted [&_dd]:mb-2 [&_dd]:font-semibold [&_dd:last-child]:mb-0">
          <dt>{p.appLabel}</dt><dd>{POLICY_IDENTITY.app}{lang !== "ko" && " (" + p.localName + ")"}</dd>
          <dt>{p.packageLabel}</dt><dd>{POLICY_IDENTITY.packageName}</dd>
          <dt>{p.developerLabel}</dt><dd><a href={POLICY_IDENTITY.developerProfile} {...external}>{POLICY_IDENTITY.developer}</a></dd>
          <dt>{p.contactLabel}</dt><dd><a href={"mailto:" + POLICY_IDENTITY.contact}>{POLICY_IDENTITY.contact}</a></dd>
        </dl>
        <p>{p.intro}</p>

        {p.sections.map(section => (
          <section key={section.heading}>
            <h2>{section.heading}</h2>
            {section.paragraphs.map(paragraph => <p key={paragraph}>{paragraph}</p>)}
            {"links" in section && (
              <ul className="mt-2 list-disc pl-4.5">
                {section.links.map(link => (
                  <li key={link.provider}><a href={PROVIDER_LINKS[link.provider]} {...external}>{link.label}</a></li>
                ))}
              </ul>
            )}
          </section>
        ))}

        <section>
          <h2>{p.contactHeading}</h2>
          <p>{p.contactText}</p>
          <p><a href={"mailto:" + POLICY_IDENTITY.contact}>{POLICY_IDENTITY.contact}</a></p>
          <p><a href="https://github.com/chansoo1280" {...external}>{p.githubLabel}</a></p>
        </section>
        <section>
          <h2>{p.changesHeading}</h2>
          <p>{p.changes}</p>
        </section>
      </main>
    </>
  );
}
