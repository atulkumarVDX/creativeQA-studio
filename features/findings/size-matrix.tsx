import type { ConsistencyCell, ConsistencyTab, Finding } from "@/lib/qa-engine";
import { formatFindingContextLabel } from "@/features/findings/finding-view-model";

type SizeMatrixProps = {
  tabs: ConsistencyTab[];
  findings: Finding[];
  onFocusFinding: (finding: Finding) => void;
  onOpenSize: (size: string) => void;
};

const CELL_SYMBOL: Record<ConsistencyCell, string> = { match: "✓", differs: "≠", missing: "—" };
const CELL_LABEL: Record<ConsistencyCell, string> = { match: "matches", differs: "differs", missing: "missing" };

/** The finding behind one matrix cell, so a click can open that layer. */
export function findingForCell(findings: Finding[], tab: ConsistencyTab, rowId: string, ruleIds: string[], size: string) {
  const key = rowId.startsWith("copy:") ? rowId.slice(`copy:${tab.tab}:`.length) : "";
  return findings.find(finding => finding.artboard === size && (finding.tab || "") === tab.tab && ruleIds.includes(finding.ruleId)
    && (!key || finding.issueKey?.split("|")[2] === key));
}

export function SizeMatrix({ tabs, findings, onFocusFinding, onOpenSize }: SizeMatrixProps) {
  const shown = tabs.filter(tab => tab.rows.length || tab.separateDesignSizes.length);
  if (!shown.length) return <div className="empty-results"><strong>Every compared element matches across sizes</strong><span>{tabs.reduce((sum, tab) => sum + tab.matchedCount, 0)} elements were compared.</span></div>;
  return <div className="size-matrix-list">
    {shown.map(tab => <section key={tab.tab || "shared"} className="size-matrix">
      <header><strong>{tab.tab ? formatFindingContextLabel(tab.tab) : "Shared area"}</strong>
        <span>{tab.rows.length} differ · {tab.matchedCount} match on every size{tab.separateDesignSizes.length ? ` · ${tab.separateDesignSizes.join(", ")} uses its own design` : ""}</span></header>
      {tab.rows.length > 0 && <div className="size-matrix-scroll"><table>
        <thead><tr><th scope="col">Element</th>{tab.sizes.map(size => <th scope="col" key={size}>{size}</th>)}</tr></thead>
        <tbody>{tab.rows.map(row => <tr key={row.id}>
          <th scope="row" title={row.label}>{row.kind === "cta" ? "Button: " : ""}{row.label}</th>
          {tab.sizes.map(size => {
            const cell = row.cells[size] || "match";
            if (cell === "match") return <td key={size} className="match" aria-label={`${size} ${CELL_LABEL[cell]}`}>{CELL_SYMBOL[cell]}</td>;
            const target = findingForCell(findings, tab, row.id, row.ruleIds, size);
            return <td key={size} className={cell}><button type="button" aria-label={`${size} ${CELL_LABEL[cell]}: open in preview`}
              onClick={() => target?.layerId != null ? onFocusFinding(target) : onOpenSize(size)}>{CELL_SYMBOL[cell]}</button></td>;
          })}
        </tr>)}</tbody>
      </table></div>}
    </section>)}
    <p className="size-matrix-legend">✓ matches most sizes · ≠ differs · — missing · select a cell to open that size in Main Unit</p>
  </div>;
}
