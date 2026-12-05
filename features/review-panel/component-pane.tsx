import { Crosshair, MousePointerClick } from "lucide-react";
import { describeLayer, type LayerDescription, type LayerIndex } from "@/features/component-inspector/describe-layer";
import { IssueRow } from "@/features/findings/issue-row";
import type { ReviewPanelState } from "@/features/review-panel/use-review-panel";

type ComponentPaneProps = { state: ReviewPanelState; layerIndex: LayerIndex };

function properties(layer: LayerDescription): [string, string][] {
  const rows: [string, string | null | false][] = [
    ["Type", layer.role ? `${layer.kind} · ${layer.role}` : layer.kind],
    ["Size", layer.box && `${Math.round(layer.box.width)} × ${Math.round(layer.box.height)} px`],
    ["Position", layer.box && `x ${Math.round(layer.box.x)}, y ${Math.round(layer.box.y)}`],
    ["Visible in PSD", layer.visible ? "Yes" : "No"],
    ["Opacity", layer.opacityPercent < 100 && `${layer.opacityPercent}%`],
    ["Font", layer.text?.font || false],
    ["Font size", layer.text?.sizePx != null && `${layer.text.sizePx} px`],
    ["Colour", layer.text?.color || false],
    ["Capitals", layer.text?.caps || false],
    ["Source", layer.source],
  ];
  return rows.filter((row): row is [string, string] => Boolean(row[1]));
}

/** Read-only settings of the element picked on the ad. */
export function ComponentPane({ state, layerIndex }: ComponentPaneProps) {
  const layer = state.inspectedLayerId != null ? describeLayer(layerIndex, state.inspectedLayerId) : null;
  const related = layer ? state.numbered.filter(issue => issue.findings.some(finding => finding.layerId === layer.layerId)) : [];
  return <>
    <div className="review-scope">
      <div><span>Element settings</span><strong>Read-only</strong></div>
      <button type="button" className={`review-pick${state.inspecting ? " active" : ""}`} aria-pressed={state.inspecting} onClick={() => state.setInspecting(!state.inspecting)}>
        <Crosshair aria-hidden="true" />{state.inspecting ? "Picking…" : "Select element"}
      </button>
    </div>
    {!layer ? <div className="review-empty"><MousePointerClick aria-hidden="true" /><strong>Select an element on the ad</strong><span>Turn on Select element, then click any element. While it is on, clicks pick elements instead of operating the ad.</span></div>
      : <div className="review-component">
        <h3>{layer.name}</h3>
        <p className="review-path" title={layer.path.join(" › ")}>{layer.path.join(" › ")}</p>
        <dl>{properties(layer).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{label === "Colour" && <span className="review-swatch" style={{ background: value }} aria-hidden="true" />}{value}</dd></div>)}</dl>
        {layer.text?.copy && <p className="review-copy">{layer.text.copy}</p>}
        {related.length > 0 && <section aria-label="Issues on this element"><h3 className="review-group">Issues on this element</h3>
          {related.map(issue => <IssueRow key={issue.id} issue={issue} number={issue.number} mark={state.marks[issue.id]} onSelect={() => state.openIssue(issue.id)} />)}
        </section>}
      </div>}
  </>;
}
