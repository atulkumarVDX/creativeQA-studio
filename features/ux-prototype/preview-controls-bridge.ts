/**
 * Preview-side script for the UX prototype shell. The prototype draws its own
 * view, size and tool controls, so this hides the preview's control bars and
 * drives the preview by operating those same (hidden) controls. The renderer is
 * unchanged: everything here reads or clicks the existing DOM.
 *
 * Host → preview: tqa:proto-command { action, ... }, tqa:proto-request.
 * Preview → host: tqa:proto-controls { controls },
 *   tqa:proto-snapshot { requestId, dataUrl, size, tab } or { requestId, error }.
 */
export function buildPreviewControlsBridge(bridgeToken: string): string {
  return (String.raw`
<style id="tqa-proto-shell">html{scrollbar-color:var(--ink-faint) var(--table)}#controlPanel,#layoutAuditPrompt{display:none!important}.tqa-proto-state{margin-right:auto;white-space:pre}.cp-artboard-label{font-family:"Inter",sans-serif;font-variant-numeric:tabular-nums}.tqa-proto-hint{margin:0;align-self:center;font:12px/1.4 "Inter",sans-serif;color:#53616c}</style>
<script>
(() => {
  const TOKEN = "__TQA_BRIDGE_TOKEN__";
  const byId = id => document.getElementById(id);
  const text = node => String(node && node.textContent || "").trim();
  let last = "";
  let frame = 0;

  function readControls() {
    const chips = Array.from(document.querySelectorAll("#sizePicker .chip"));
    const dotter = byId("dotterDynamicControls");
    const audit = byId("layoutAuditBtn");
    return {
      mode: byId("previewModeBtn")?.classList.contains("active") ? "single" : "compare",
      sizes: chips.map(chip => ({ name: text(chip), checked: Boolean(chip.querySelector("input")?.checked) })),
      tab: text(document.querySelector("#tabButtons .active")),
      tabs: Array.from(document.querySelectorAll("#tabButtons button")).map(text),
      slide: byId("slideControlRow")?.classList.contains("hidden") ? "" : text(document.querySelector("#slideButtons .active")),
      slides: byId("slideControlRow")?.classList.contains("hidden") ? [] : Array.from(document.querySelectorAll("#slideButtons button")).map(text),
      dotter: {
        available: Boolean(dotter && !dotter.classList.contains("hidden")),
        status: text(byId("dotterDataStatus")),
        custom: Boolean(byId("dotterResetButton") && !byId("dotterResetButton").classList.contains("hidden")),
      },
      audit: { ready: Boolean(audit && !audit.disabled), label: text(audit) },
    };
  }

  // The state (tab, slide) is written next to each ad's size label, as in the approved layout.
  function stateText(controls) {
    const parts = [];
    if (controls.tab) parts.push(controls.tab);
    if (controls.slides.length > 1) parts.push("slide " + Math.max(1, controls.slides.indexOf(controls.slide) + 1) + " of " + controls.slides.length);
    return parts.length ? "  ·  " + parts.join("  ·  ") : "";
  }
  function labelState(controls) {
    const value = stateText(controls);
    for (const label of document.querySelectorAll(".cp-artboard-label")) {
      let span = label.querySelector(":scope > .tqa-proto-state");
      if (!value) { span?.remove(); continue; }
      if (!span) {
        span = document.createElement("span");
        span.className = "tqa-proto-state";
        label.insertBefore(span, label.firstChild?.nextSibling || null);
      }
      if (span.textContent !== value) span.textContent = value;
    }
  }

  // A one-line hint under the ad; the host sets its text.
  let hintText = "Click the tabs, arrows and dots in the creative to move between states.";
  function placeHint() {
    const stage = byId("stageWrap");
    if (!stage) return;
    let hint = stage.querySelector(":scope > .tqa-proto-hint");
    if (!hint) {
      hint = document.createElement("p");
      hint.className = "tqa-proto-hint";
    }
    if (hint.textContent !== hintText) hint.textContent = hintText;
    if (stage.lastElementChild !== hint) stage.appendChild(hint);
  }

  function report(force) {
    const controls = readControls();
    labelState(controls);
    placeHint();
    const serialized = JSON.stringify(controls);
    if (!force && serialized === last) return;
    last = serialized;
    window.parent.postMessage({ type: "tqa:proto-controls", token: TOKEN, controls }, "*");
  }
  const schedule = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; report(false); }); };

  function chipFor(name) {
    const target = String(name || "").toLowerCase();
    return Array.from(document.querySelectorAll("#sizePicker .chip")).find(chip => text(chip).toLowerCase() === target);
  }

  // A still of one size as it is on screen now, for the Overview card, at the
  // authored size and then scaled down here; nothing in the view changes.
  // Media that draws nothing on screen: a video with no frame or no box, an
  // image with no source (a Dotter product slot before data) or one that
  // failed to load. html-to-image would fail the whole still on any of them.
  function drawsNothing(node) {
    if (node instanceof HTMLVideoElement) return node.readyState < 2 || !node.clientWidth || !node.clientHeight;
    if (node instanceof HTMLImageElement) return !String(node.getAttribute("src") || "").trim() || (node.complete && !node.naturalWidth);
    return false;
  }

  async function snapshot(command) {
    const requestId = String(command.requestId || "");
    const reply = data => window.parent.postMessage({ type: "tqa:proto-snapshot", token: TOKEN, requestId, ...data }, "*");
    try {
      const target = String(command.size || "").toLowerCase();
      const cards = Array.from(document.querySelectorAll(".cp-artboard-card")).filter(card => card.querySelector(".cp-stage"));
      const sizeOf = card => text(card.querySelector(".cp-artboard-label")).split(/\s/)[0];
      const card = cards.find(item => sizeOf(item).toLowerCase() === target) || cards[0];
      const stage = card?.querySelector(".cp-stage");
      if (!stage || !window.htmlToImage) throw new Error("No size is on screen to capture.");
      // The renderer's scale is lifted on html-to-image's copy only (style
      // applies to the cloned root), so the ad on screen never moves.
      // Map iframes are drawn to images first; html-to-image skips iframes (D168).
      const restoreMaps = window.TQA_MAP_CAPTURE ? await window.TQA_MAP_CAPTURE.freeze(stage) : null;
      let source;
      try {
        source = await window.htmlToImage.toCanvas(stage, {
          style: { transform: "none" },
          pixelRatio: 1, skipAutoScale: true, width: stage.offsetWidth, height: stage.offsetHeight,
          filter: node => !drawsNothing(node),
          imagePlaceholder: "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==",
        });
      } finally {
        restoreMaps?.();
      }
      const scale = Math.min(1, 480 / source.width);
      const output = document.createElement("canvas");
      output.width = Math.round(source.width * scale);
      output.height = Math.round(source.height * scale);
      output.getContext("2d").drawImage(source, 0, 0, output.width, output.height);
      reply({ dataUrl: output.toDataURL("image/jpeg", .82), size: sizeOf(card), tab: text(document.querySelector("#tabButtons .active")) });
    } catch (error) {
      const failed = error instanceof Event ? error.target : null;
      reply({ error: failed ? "Could not load " + String(failed.currentSrc || failed.src || failed.tagName || "a resource").slice(0, 120) : error && error.message ? error.message : String(error) });
    }
  }

  function run(command) {
    const { action } = command;
    if (action === "snapshot") { void snapshot(command); return; }
    if (action === "set-mode") {
      const button = byId(command.mode === "single" ? "previewModeBtn" : "compareToggle");
      if (button && !button.classList.contains("active")) button.click();
    } else if (action === "select-size" || action === "toggle-size") {
      chipFor(command.size)?.querySelector("input")?.click();
    } else if (action === "select-tab" || action === "select-slide") {
      const buttons = document.querySelectorAll(action === "select-tab" ? "#tabButtons button" : "#slideButtons button");
      buttons[Number(command.index)]?.click();
    } else if (action === "set-hint") {
      hintText = String(command.text || "");
      placeHint();
    } else if (action === "all-sizes") {
      byId("allSizesToggle")?.click();
    } else if (action === "run-audit") {
      const audit = byId("layoutAuditBtn");
      if (audit && !audit.disabled) audit.click();
    } else if (action === "dotter-upload" && command.buffer) {
      const input = byId("dotterFeedInput");
      if (!input) return;
      const transfer = new DataTransfer();
      transfer.items.add(new File([command.buffer], command.name || "data.json", { type: "application/json" }));
      input.files = transfer.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    } else if (action === "dotter-reset") {
      byId("dotterResetButton")?.click();
    }
    schedule();
  }

  window.addEventListener("message", event => {
    if (!event.data || event.data.token !== TOKEN) return;
    if (event.data.type === "tqa:proto-request") report(true);
    else if (event.data.type === "tqa:proto-command") run(event.data);
  });
  new MutationObserver(schedule).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["class", "disabled", "aria-pressed"], characterData: true });
  report(true);
})();
</scr` + `ipt>`).replaceAll("__TQA_BRIDGE_TOKEN__", bridgeToken);
}
