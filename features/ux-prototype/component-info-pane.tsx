import { useMemo, useRef, useState } from "react";
import { Boxes } from "lucide-react";
import { componentsInView, describeComponent, type ComponentDescription } from "@/features/component-inspector/describe-component";
import type { LayerIndex } from "@/features/component-inspector/describe-layer";
import { IssueRow } from "@/features/findings/issue-row";
import type { ReviewPanelState } from "@/features/review-panel/use-review-panel";
import type { PreviewCommand, PreviewControls } from "@/features/ux-prototype/use-preview-controls";

type ComponentInfoPaneProps = {
  state: ReviewPanelState;
  layerIndex: LayerIndex;
  controls: PreviewControls | null;
  send: (command: PreviewCommand) => void;
};

const SOURCE_TEXT: Record<string, string> = {
  dotter: "This component is filled from a Dotter data token when the ad runs. Upload one to preview real products and retailers.",
  map: "This map is filled with store locations when the ad runs.",
  copy: "This copy is filled from data when the ad runs.",
};

function DynamicData({ component, controls, send }: { component: ComponentDescription; controls: PreviewControls | null; send: ComponentInfoPaneProps["send"] }) {
  const inputRef = useRef<HTMLInputElement>(null);
  // The preview replaces Dotter feeds only; map and copy data are not previewable yet.
  const uploadable = component.dataSource === "dotter" && Boolean(controls?.dotter.available);
  const upload = async (file: File | undefined) => {
    if (!file) return;
    send({ action: "dotter-upload", name: file.name, buffer: await file.arrayBuffer() });
    if (inputRef.current) inputRef.current.value = "";
  };
  return <section className="p-data-box" aria-labelledby="p-dyn-data">
    <h3 id="p-dyn-data">Dynamic data</h3>
    <p>{SOURCE_TEXT[component.dataSource ?? "copy"]}</p>
    {uploadable ? <>
      <p className="p-muted">Now showing: {controls?.dotter.custom ? controls.dotter.status || "your uploaded data" : "package sample data"}</p>
      <input ref={inputRef} className="sr-only" type="file" accept=".json,application/json" onChange={event => void upload(event.target.files?.[0])} />
      <div className="p-scope-row">
        <button type="button" className="p-btn small" onClick={() => inputRef.current?.click()}>Upload data token (JSON)</button>
        {controls?.dotter.custom && <button type="button" className="p-btn text small" onClick={() => send({ action: "dotter-reset" })}>Back to package data</button>}
      </div>
      <p className="p-muted">Applies to this component on every size. Stays in your browser.</p>
    </> : <p className="p-muted">Uploading data for this component is not available in the preview yet.</p>}
  </section>;
}

/**
 * The Turbo component in view: the one picked on the ad, or else the one on
 * the current size and tab (dynamic ones first), with its data and issues.
 */
export function ComponentInfoPane({ state, layerIndex, controls, send }: ComponentInfoPaneProps) {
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
      {component.dynamic && <DynamicData component={component} controls={controls} send={send} />}
      <section aria-label="Issues in this component">
        <h3 className="p-eyebrow">Issues in this component</h3>
        {related.length ? related.map(issue => <IssueRow key={issue.id} issue={issue} number={issue.number} mark={state.marks[issue.id]} onSelect={() => state.openIssue(issue.id)} />)
          : <p className="p-muted">None found.</p>}
      </section>
    </>}
  </div>;
}
