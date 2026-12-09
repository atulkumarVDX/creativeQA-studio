import { useMemo, useState } from "react";
import { Boxes } from "lucide-react";
import { componentsInView, describeComponent } from "@/features/component-inspector/describe-component";
import type { LayerIndex } from "@/features/component-inspector/describe-layer";
import { IssueRow } from "@/features/findings/issue-row";
import type { DynamicDataUploads } from "@/features/dynamic-data/use-dynamic-data";
import type { ReviewPanelState } from "@/features/review-panel/use-review-panel";
import { DynamicDataSection } from "@/features/ux-prototype/dynamic-data-section";
import type { PreviewCommand, PreviewControls } from "@/features/ux-prototype/use-preview-controls";

type ComponentInfoPaneProps = {
  state: ReviewPanelState;
  layerIndex: LayerIndex;
  controls: PreviewControls | null;
  send: (command: PreviewCommand) => void;
  dynamicData: DynamicDataUploads;
};

/**
 * The Turbo component in view: the one picked on the ad, or else the one on
 * the current size and tab (dynamic ones first), with its data and issues.
 */
export function ComponentInfoPane({ state, layerIndex, controls, send, dynamicData }: ComponentInfoPaneProps) {
  const size = state.view?.sizes[0] ?? "";
  const tab = (controls?.tab || state.view?.tab || "").toLowerCase();
  const onTab = useMemo(() => size ? componentsInView(layerIndex, size, tab) : [], [layerIndex, size, tab]);
  const [chosen, setChosen] = useState<{ layerId: number; key: string } | null>(null);
  const viewKey = `${size}|${tab}|${state.inspectedLayerId ?? ""}`;
  const picked = state.inspectedLayerId != null ? describeComponent(layerIndex, state.inspectedLayerId) : null;
  // A choice from the list lasts until the view changes or something is picked.
  const choice = chosen?.key === viewKey ? chosen.layerId : null;
  const layerId = choice ?? picked?.layerId ?? onTab[0]?.layerId ?? null;
  const component = layerId != null ? describeComponent(layerIndex, layerId) : null;
  const source = choice != null || !picked ? "On this tab" : "Picked on the ad";
  const related = component ? state.numbered.filter(issue => issue.findings.some(finding => finding.layerId != null && component.layerIds.includes(finding.layerId))) : [];

  return <div className="p-section">
    <div className="p-scope-row">
      <span className="p-muted">{component ? source : "Nothing selected"}</span>
      <span className="p-spacer" />
      <button type="button" className={`p-btn small${state.inspecting ? " on" : ""}`} aria-pressed={state.inspecting} onClick={() => state.setInspecting(!state.inspecting)}>
        Select element: {state.inspecting ? "On" : "Off"}
      </button>
    </div>
    {onTab.length > 1 && <label className="p-field">Components on this tab
      <select value={component?.layerId ?? ""} onChange={event => setChosen({ layerId: Number(event.target.value), key: viewKey })}>
        {onTab.map(item => <option key={item.layerId} value={item.layerId}>{item.name} · {item.label}</option>)}
      </select>
    </label>}
    {!component ? <div className="p-empty"><Boxes aria-hidden="true" /><strong>No component on this tab</strong>
      <span>Turbo components on the current tab, such as galleries and maps, show here automatically. Turn on Select element to inspect another part of the ad.</span></div> : <>
      <div>
        <h2 className="p-title">{component.name}</h2>
        <p className="p-muted">{component.path.join(" › ")}</p>
        {component.dynamic && <span className="p-pill fyi p-gap">Dynamic component</span>}
      </div>
      <dl className="p-dl">
        <dt>Type</dt><dd>{component.label}</dd>
        {component.box && <><dt>Size</dt><dd>{component.box.width} × {component.box.height} px</dd></>}
        <dt>Used on</dt><dd>{component.sizes.length} size{component.sizes.length === 1 ? "" : "s"}{component.tab ? ` · ${component.tab}` : " · every tab"}</dd>
        {component.stateCount > 0 && <><dt>States</dt><dd>{component.stateCount}</dd></>}
        {component.controls.length > 0 && <><dt>Controls</dt><dd>{component.controls.join(", ")}</dd></>}
      </dl>
      {component.dynamic && <DynamicDataSection component={component} controls={controls} send={send} dynamicData={dynamicData} />}
      <section aria-label="Issues in this component">
        <h3 className="p-eyebrow">Issues in this component</h3>
        {related.length ? related.map(issue => <IssueRow key={issue.id} issue={issue} number={issue.number} mark={state.marks[issue.id]} onSelect={() => state.openIssue(issue.id)} />)
          : <p className="p-muted">None found.</p>}
      </section>
    </>}
  </div>;
}
