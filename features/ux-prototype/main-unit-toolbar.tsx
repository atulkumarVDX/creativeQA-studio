import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { fitChips, useElementWidth } from "@/features/ux-prototype/fit-chips";
import type { PreviewCommand, PreviewControls } from "@/features/ux-prototype/use-preview-controls";

type MainUnitToolbarProps = {
  controls: PreviewControls | null;
  send: (command: PreviewCommand) => void;
};

function stateLabel(controls: PreviewControls) {
  const parts = [];
  if (controls.mode === "single") parts.push(controls.sizes.find(size => size.checked)?.name);
  if (controls.tab) parts.push(`Showing ${controls.tab}`);
  if (controls.slides.length > 1) parts.push(`slide ${Math.max(1, controls.slides.indexOf(controls.slide) + 1)} of ${controls.slides.length}`);
  return parts.filter(Boolean).join(" · ");
}

/**
 * View and size controls. Single view picks one size (radio); Compare picks
 * several (checkbox). Tabs and slides are operated in the ad itself; a picker
 * that appears on keyboard focus keeps every state reachable without a mouse.
 */
export function MainUnitToolbar({ controls, send }: MainUnitToolbarProps) {
  const [moreOpen, setMoreOpen] = useState(false);
  const [chipsRef, chipsWidth] = useElementWidth<HTMLDivElement>();
  if (!controls) return <div className="p-toolbar"><span className="p-muted">Loading the preview…</span></div>;
  const single = controls.mode === "single";
  const { inline, overflow } = fitChips(controls.sizes, chipsWidth, size => single && size.checked, single ? 0 : 70);
  const hiddenOn = overflow.filter(size => size.checked).length;
  const allOn = controls.sizes.length > 0 && controls.sizes.every(size => size.checked);
  const pick = (name: string) => send({ action: single ? "select-size" : "toggle-size", size: name });

  const chip = (size: PreviewControls["sizes"][number]) => <label key={size.name} className={`p-chip${size.checked ? " on" : ""}`}>
    <input type={single ? "radio" : "checkbox"} name="p-size" checked={size.checked} onChange={() => pick(size.name)} />{size.name}
  </label>;

  return <div className="p-toolbar" role="toolbar" aria-label="Main Unit view">
    <div className="p-seg" role="group" aria-label="View">
      <button type="button" aria-pressed={!single} onClick={() => send({ action: "set-mode", mode: "compare" })}>Compare</button>
      <button type="button" aria-pressed={single} onClick={() => send({ action: "set-mode", mode: "single" })}>Single view</button>
    </div>
    <span className="p-divider" />
    <div ref={chipsRef} className="p-chips" role={single ? "radiogroup" : "group"} aria-label="Sizes">
      {!single && <label className={`p-chip${allOn ? " on" : ""}`}><input type="checkbox" checked={allOn} onChange={() => send({ action: "all-sizes" })} />All</label>}
      {inline.map(chip)}
      {overflow.length > 0 && <div className="p-more">
        <button type="button" className="p-chip" aria-expanded={moreOpen} onClick={() => setMoreOpen(value => !value)}>+{overflow.length} more{hiddenOn > 0 && ` (${hiddenOn} on)`} <ChevronDown size={14} /></button>
        {moreOpen && <div className="p-card p-more-menu" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setMoreOpen(false); }}>
          {overflow.map(chip)}
        </div>}
      </div>}
    </div>
    {/* The visible state sits next to the ad's size label inside the preview; this announces it. */}
    <span className="sr-only" aria-live="polite">{stateLabel(controls)}</span>
    {(controls.tabs.length > 1 || controls.slides.length > 1) && <div className="p-state-picker">
      {controls.tabs.length > 1 && <label>Tab <select value={controls.tabs.indexOf(controls.tab)} onChange={event => send({ action: "select-tab", index: Number(event.target.value) })}>
        {controls.tabs.map((tab, index) => <option key={`${tab}-${index}`} value={index}>{tab}</option>)}
      </select></label>}
      {controls.slides.length > 1 && <label>Slide <select value={controls.slides.indexOf(controls.slide)} onChange={event => send({ action: "select-slide", index: Number(event.target.value) })}>
        {controls.slides.map((slide, index) => <option key={`${slide}-${index}`} value={index}>{slide}</option>)}
      </select></label>}
    </div>}
  </div>;
}
