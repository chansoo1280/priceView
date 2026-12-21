import { settingsMetadata, SettingsPage } from "@/pages/settings";

export const metadata = settingsMetadata("en");

export default function Page() {
  return <SettingsPage lang="en" />;
}
