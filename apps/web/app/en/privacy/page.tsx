import { privacyMetadata, PrivacyPage } from "@/pages/privacy";

export const metadata = privacyMetadata("en");

export default function Page() {
  return <PrivacyPage lang="en" />;
}
