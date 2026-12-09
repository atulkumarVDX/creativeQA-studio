import { useRef } from "react";
import type { ComponentDescription } from "@/features/component-inspector/describe-component";
import type { DynamicDataUploads } from "@/features/dynamic-data/use-dynamic-data";
import type { PreviewCommand, PreviewControls } from "@/features/ux-prototype/use-preview-controls";

type DynamicDataSectionProps = {
  component: ComponentDescription;
  controls: PreviewControls | null;
  send: (command: PreviewCommand) => void;
  dynamicData: DynamicDataUploads;
};

const SOURCE_TEXT: Record<string, string> = {
  dotter: "This component is filled from a Dotter data token when the ad runs. Upload one to preview real products and retailers.",
  map: "This map is filled with store locations when the ad runs. Upload a data token to preview other stores.",
  copy: "This copy is filled from data when the ad runs. Upload a data token to check it.",
};

type View = { showing: string; custom: boolean; error: string; busy: boolean; note: string };

/** Dotter is fed by the preview's own feed input; every other type by the host. */
function viewOf(component: ComponentDescription, controls: PreviewControls | null, dynamicData: DynamicDataUploads): View {
  if (component.dataSource === "dotter") {
    const status = controls?.dotter.status ?? "";
    const failed = status.startsWith("Upload failed");
    const custom = Boolean(controls?.dotter.custom);
    // After a failed upload the preview keeps the feed it had; its status line then holds the error.
    const kept = custom ? "your earlier upload" : "package data";
    return { showing: failed ? kept : status || "package data", custom, error: failed ? status : "", busy: false, note: "" };
  }
  const state = dynamicData.status(component);
  return {
    showing: state.upload ? `Your upload (${state.upload.fileName}) · ${state.upload.detail}` : state.packageData,
    custom: Boolean(state.upload), error: state.error, busy: state.busy,
    note: state.upload && !state.upload.rendered ? "Your file was read, but the ad on screen is unchanged." : "",
  };
}

/** Dynamic data for one component: what the preview shows, upload a data token, and back to package data. */
export function DynamicDataSection({ component, controls, send, dynamicData }: DynamicDataSectionProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const dotter = component.dataSource === "dotter";
  // The preview offers Dotter data only where it found a Dotter target.
  const uploadable = !dotter || Boolean(controls?.dotter.available);
  const view = viewOf(component, controls, dynamicData);
  const upload = async (file: File | undefined) => {
    if (!file) return;
    if (dotter) send({ action: "dotter-upload", name: file.name, buffer: await file.arrayBuffer() });
    else await dynamicData.upload(component, file);
    if (inputRef.current) inputRef.current.value = "";
  };
  const reset = () => dotter ? send({ action: "dotter-reset" }) : dynamicData.reset(component);
  return <section className="p-data-box" aria-labelledby="p-dyn-data">
    <h3 id="p-dyn-data">Dynamic data</h3>
    <p>{SOURCE_TEXT[component.dataSource ?? "copy"]}</p>
    {uploadable ? <>
      <p className="p-muted" aria-live="polite">Now showing: {view.showing}</p>
      {view.note && <p className="p-muted">{view.note}</p>}
      {view.error && <p className="p-data-error" role="alert">{view.error}</p>}
      <input ref={inputRef} className="sr-only" type="file" accept=".json,application/json" aria-label="Data token file" onChange={event => void upload(event.target.files?.[0])} />
      <div className="p-scope-row">
        <button type="button" className="p-btn small" disabled={view.busy} onClick={() => inputRef.current?.click()}>{view.busy ? "Reading…" : "Upload data token (JSON)"}</button>
        {view.custom && <button type="button" className="p-btn text small" onClick={reset}>Back to package data</button>}
      </div>
      <p className="p-muted">Applies to this component on every size. Stays in your browser.</p>
    </> : <p className="p-muted">The preview found no Dotter template in this gallery to fill, so there is nothing to upload data into.</p>}
  </section>;
}
