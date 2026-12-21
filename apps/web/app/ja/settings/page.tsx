import { settingsMetadata, SettingsPage } from "@/pages/settings";

export const metadata = settingsMetadata("ja");

export default function Page() {
  return <SettingsPage lang="ja" />;
}
