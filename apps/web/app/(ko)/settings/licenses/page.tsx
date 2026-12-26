import { licensesMetadata, LicensesPage } from "@/pages/licenses";

export const metadata = licensesMetadata("ko");

export default function Page() {
  return <LicensesPage lang="ko" />;
}
