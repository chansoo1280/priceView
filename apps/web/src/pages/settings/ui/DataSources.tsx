import { getDictionary, type Lang } from "@/shared/i18n";
import { Breakable } from "./Breakable";
import { SettingsIcon } from "./SettingsIcon";

export function DataSources({ lang }: { lang: Lang }) {
  const t = getDictionary(lang).settings;
  const rows = [
    { label: t.dataSource, lines: t.dataSourceName, href: "https://data.seoul.go.kr/dataList/OA-1170/S/1/datasetView.do" },
    { label: t.cpi, lines: t.cpiSourceName, href: "https://kosis.kr/statHtml/statHtml.do?orgId=101&tblId=DT_1J22003" },
    { label: t.boundaries, lines: ["southkorea/seoul-maps", t.boundariesNote], href: "https://github.com/southkorea/seoul-maps" },
    { label: t.icons, lines: ["Microsoft Fluent Emoji", "(MIT License)"], href: "https://github.com/microsoft/fluentui-emoji" },
    { label: t.updateCycle, lines: [t.everyWednesday] },
  ];
  return (
    <section aria-labelledby="settings-data-heading" className="mx-4 mb-6">
      <h2 id="settings-data-heading" className="mb-3 flex items-center gap-2 text-17 font-bold text-ink-strong">
        <SettingsIcon name="data" small /> {t.dataInfo}
      </h2>
      <div className="overflow-hidden rounded-popover border border-line bg-surface">
        <table aria-labelledby="settings-data-heading" className="w-full table-fixed text-left text-14 text-ink">
          <tbody className="divide-y divide-line">
            {rows.map(({ label, lines, href }) => (
              <tr key={label}>
                <th scope="row" aria-label={label} className="w-[35%] border-r border-line bg-tile px-3 py-3 font-semibold [overflow-wrap:anywhere] [&:lang(ja)]:[word-break:auto-phrase] [&:lang(ko)]:break-keep"><Breakable text={label} /></th>
                <td className="px-3 py-3 [overflow-wrap:anywhere]">
                  {href ? (
                    <a href={href} target="_blank" rel="noreferrer" className="block rounded-sm underline decoration-line underline-offset-2 hover:decoration-current focus-visible:outline-2 focus-visible:outline-active">
                      {lines.map(line => <span className="block" key={line}>{line}</span>)}
                    </a>
                  ) : lines[0]}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
