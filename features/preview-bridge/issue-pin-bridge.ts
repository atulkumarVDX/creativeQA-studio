/**
 * Preview-side half of the Main Unit review panel. It runs inside the preview
 * document (see preview-document.ts) and only reads the rendered DOM: layers
 * are found by the data-structure-layer-id the renderer already writes, so the
 * renderer itself is unchanged.
 *
 * Host → preview: tqa:set-pins, tqa:show-state, tqa:request-view-state.
 * Preview → host: tqa:view-state, tqa:pin-visibility, tqa:pin-select,
 * tqa:inspect-layer, tqa:review-key.
 */
export function buildIssuePinBridgeSource(): string {
  return String.raw`
  const PIN_STYLE = "#tqaPinLayer{position:fixed;inset:0;pointer-events:none;z-index:2147483000}" +
    ".tqa-pin{position:absolute;transform:translate(-50%,-50%);min-width:20px;height:20px;padding:0 5px;box-sizing:border-box;border-radius:10px;border:2px solid #fff;" +
    "font:600 11px/1 system-ui,-apple-system,'Segoe UI',sans-serif;display:flex;align-items:center;justify-content:center;white-space:nowrap;pointer-events:auto;cursor:pointer;" +
    "box-shadow:0 1px 4px rgba(0,0,0,.45);color:#fff;background:#d92d3a}" +
    ".tqa-pin.warning{background:#f5b524;color:#3a2600}.tqa-pin.reviewed{background:#7b8790;color:#fff}.tqa-pin.dim{opacity:.4}" +
    ".tqa-pin.selected{outline:2px solid #2f8cff;outline-offset:2px;opacity:1;z-index:2}.tqa-pin:focus-visible{outline:2px solid #2f8cff;outline-offset:2px}" +
    ".tqa-pin-target{position:absolute;box-sizing:border-box;border:2px solid #2f8cff;border-radius:2px;box-shadow:0 0 0 1px #fff,inset 0 0 0 1px #fff;pointer-events:none}" +
    ".tqa-inspect-box{position:absolute;box-sizing:border-box;border:2px dashed #2f8cff;box-shadow:0 0 0 1px #fff;pointer-events:none}" +
    ".tqa-inspect-box.chosen{border-style:solid;box-shadow:0 0 0 1px #fff,inset 0 0 0 1px #fff}" +
    "html.tqa-inspecting #stageWrap,html.tqa-inspecting #stageWrap *{cursor:crosshair!important}";
  const pinState = { pins: [], visible: true, selectedKeys: [], inspect: false, inspectedLayerId: null };
  const pinNodes = new Map();
  let pinLayer = null;
  let pinFrame = 0;
  let hoverElement = null;
  let revealUntil = 0;
  let lastViewState = "";
  let lastVisibleKeys = "";
  const postToHost = (type, payload) => window.parent.postMessage(Object.assign({ type, token: "__TQA_BRIDGE_TOKEN__" }, payload), "*");
  const textOf = node => String(node && node.textContent || "").trim().toLowerCase();
  const stageWrapEl = () => document.getElementById("stageWrap");

  function ensurePinLayer() {
    if (pinLayer && pinLayer.isConnected) return pinLayer;
    if (!document.querySelector("style[data-tqa-pins]")) {
      const style = document.createElement("style");
      style.dataset.tqaPins = "true";
      style.textContent = PIN_STYLE;
      document.head.appendChild(style);
    }
    pinLayer = document.createElement("div");
    pinLayer.id = "tqaPinLayer";
    pinLayer.setAttribute("role", "group");
    pinLayer.setAttribute("aria-label", "Issue markers");
    document.body.appendChild(pinLayer);
    pinNodes.clear();
    return pinLayer;
  }

  function readViewState() {
    const single = Boolean(document.getElementById("previewModeBtn")?.classList.contains("active"));
    const sizes = Array.from(document.querySelectorAll("#sizePicker .chip"))
      .filter(node => node.querySelector("input")?.checked)
      .map(textOf);
    const slideRow = document.getElementById("slideControlRow");
    const slide = slideRow && !slideRow.classList.contains("hidden") ? textOf(document.querySelector("#slideButtons .active")) : "";
    return { mode: single ? "single" : "compare", sizes, tab: textOf(document.querySelector("#tabButtons .active")), slide };
  }

  function syncViewState() {
    const state = readViewState();
    const serialized = JSON.stringify(state);
    if (serialized === lastViewState) return;
    lastViewState = serialized;
    postToHost("tqa:view-state", { view: state });
  }

  const clipBox = (box, clip) => {
    const next = { left: Math.max(box.left, clip.left), top: Math.max(box.top, clip.top), right: Math.min(box.right, clip.right), bottom: Math.min(box.bottom, clip.bottom) };
    return next.right - next.left < 1 || next.bottom - next.top < 1 ? null : next;
  };

  // A layer is rendered when it is painted inside its own stage in the current
  // tab and slide, wherever the page is scrolled.
  function renderedBox(element) {
    const rect = element.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return null;
    if (typeof element.checkVisibility === "function" && !element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return null;
        const stage = element.closest(".cp-stage");
    let box = clipBox(rect, rect);
    // Ancestors that clip their content (the mobile tab stack, scroll boxes)
    // hide the parts outside them, so no marker or outline is drawn there.
    for (let node = element.parentElement; box && node && node !== stage; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.overflowX !== "visible" || style.overflowY !== "visible") box = clipBox(box, node.getBoundingClientRect());
    }
    return box && stage ? clipBox(box, stage.getBoundingClientRect()) : box;
  }

  // The part of a rendered layer inside the viewport and not covered by
  // preview chrome such as the sticky toolbar or a popover.
  function visibleBox(box, stageWrap) {
    const inView = box && clipBox(box, { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight });
    if (!inView) return null;
    const probe = document.elementFromPoint(Math.max(inView.left, inView.right - 3), Math.min(inView.bottom, inView.top + 3));
    return probe && stageWrap.contains(probe) ? inView : null;
  }

  function findLayer(layerId, stageWrap) {
    for (const element of stageWrap.querySelectorAll('[data-structure-layer-id="' + Number(layerId) + '"]')) {
      const rendered = renderedBox(element);
      if (rendered) return { element, box: visibleBox(rendered, stageWrap) };
    }
    return null;
  }

  function placeBox(layer, className, box) {
    const node = document.createElement("div");
    node.className = className;
    Object.assign(node.style, { left: box.left + "px", top: box.top + "px", width: (box.right - box.left) + "px", height: (box.bottom - box.top) + "px" });
    layer.appendChild(node);
  }

  function pinNode(pin) {
    let node = pinNodes.get(pin.key);
    if (!node) {
      node = document.createElement("button");
      node.type = "button";
      node.addEventListener("click", event => {
        event.preventDefault();
        event.stopPropagation();
        postToHost("tqa:pin-select", { key: node.dataset.key });
      });
      pinNodes.set(pin.key, node);
    }
    node.dataset.key = pin.key;
    node.textContent = pin.label;
    node.title = pin.title;
    node.setAttribute("aria-label", pin.title);
    return node;
  }

  function drawPins() {
    pinFrame = 0;
    const layer = ensurePinLayer();
    const stageWrap = stageWrapEl();
    layer.style.display = "none";
    const selected = new Set(pinState.selectedKeys);
    const placed = [];
    const targets = [];
    const visibleKeys = [];
    if (stageWrap && !stageWrap.classList.contains("hidden")) {
      for (const pin of pinState.pins) {
        const found = findLayer(pin.layerId, stageWrap);
        if (!found) continue;
        visibleKeys.push(pin.key);
        if (selected.has(pin.key)) targets.push(found);
        if (!found.box) continue;
        // Keep the whole marker inside the frame when the element runs past it.
        let x = Math.min(found.box.right, window.innerWidth - 14);
        const y = Math.max(found.box.top, 12);
        while (placed.some(point => Math.abs(point.x - x) < 20 && Math.abs(point.y - y) < 18)) x -= 22;
        placed.push({ pin, x, y });
      }
    }
    for (const child of Array.from(layer.children)) if (!child.classList.contains("tqa-pin")) child.remove();
    const shown = new Set();
    if (pinState.visible) {
      for (const { pin, x, y } of placed) {
        const node = pinNode(pin);
        node.className = "tqa-pin " + (pin.severity === "error" ? "error" : "warning")
          + (pin.reviewed ? " reviewed" : "")
          + (selected.has(pin.key) ? " selected" : selected.size ? " dim" : "");
        node.style.left = x + "px";
        node.style.top = y + "px";
        if (node.parentNode !== layer) layer.appendChild(node);
        shown.add(node);
      }
    }
    for (const node of pinNodes.values()) if (!shown.has(node)) node.remove();
    if (pinState.visible) targets.forEach(target => target.box && placeBox(layer, "tqa-pin-target", target.box));
    if (stageWrap && pinState.inspect && hoverElement && stageWrap.contains(hoverElement)) {
      const box = visibleBox(renderedBox(hoverElement), stageWrap);
      if (box) placeBox(layer, "tqa-inspect-box", box);
    }
    if (stageWrap && pinState.inspectedLayerId != null) {
      const found = findLayer(pinState.inspectedLayerId, stageWrap);
      if (found && found.box) placeBox(layer, "tqa-inspect-box chosen", found.box);
    }
    layer.style.display = "";
    // After a new selection or state switch, bring the first target into view.
    if (targets.length && Date.now() < revealUntil) {
      revealUntil = 0;
      if (!targets[0].box) targets[0].element.scrollIntoView({ block: "center", inline: "nearest" });
    }
    const serializedKeys = visibleKeys.join(",");
    if (serializedKeys !== lastVisibleKeys) {
      lastVisibleKeys = serializedKeys;
      postToHost("tqa:pin-visibility", { keys: visibleKeys });
    }
  }

  function schedulePins() {
    if (!pinFrame) pinFrame = requestAnimationFrame(drawPins);
  }

  function clickControl(selector, name) {
    if (!name) return;
    const button = Array.from(document.querySelectorAll(selector)).find(node => textOf(node) === String(name).toLowerCase());
    if (button && !button.classList.contains("active")) button.click();
  }

  function inspectTarget(target) {
    const stageWrap = stageWrapEl();
    const element = target instanceof Element ? target.closest("[data-structure-layer-id]") : null;
    return element && stageWrap && stageWrap.contains(element) ? element : null;
  }

  function handleIssuePinMessage(data) {
    if (data.type === "tqa:set-pins") {
      const previousSelection = pinState.selectedKeys.join(",");
      pinState.pins = Array.isArray(data.pins) ? data.pins : [];
      pinState.visible = data.visible !== false;
      pinState.selectedKeys = Array.isArray(data.selectedKeys) ? data.selectedKeys : [];
      pinState.inspect = Boolean(data.inspect);
      pinState.inspectedLayerId = Number.isFinite(data.inspectedLayerId) ? data.inspectedLayerId : null;
      if (!pinState.inspect) hoverElement = null;
      if (pinState.selectedKeys.join(",") !== previousSelection && pinState.selectedKeys.length) revealUntil = Date.now() + 2500;
      document.documentElement.classList.toggle("tqa-inspecting", pinState.inspect);
      schedulePins();
      return true;
    }
    if (data.type === "tqa:show-state") {
      const compare = document.getElementById("compareToggle");
      if (data.mode === "compare" && compare && !compare.classList.contains("active")) compare.click();
      clickControl("#tabButtons .seg-btn", data.tab);
      clickControl("#slideButtons .seg-btn", data.slide);
      revealUntil = Date.now() + 2500;
      schedulePins();
      return true;
    }
    if (data.type === "tqa:request-view-state") {
      lastViewState = "";
      lastVisibleKeys = "";
      syncViewState();
      schedulePins();
      return true;
    }
    return false;
  }

  function startIssuePins() {
    const controls = document.getElementById("controlPanel");
    const stageWrap = stageWrapEl();
    if (typeof MutationObserver !== "undefined") {
      if (controls) new MutationObserver(() => { syncViewState(); schedulePins(); })
        .observe(controls, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["class", "aria-pressed"] });
      if (stageWrap) new MutationObserver(schedulePins)
        .observe(stageWrap, { subtree: true, childList: true, attributes: true, attributeFilter: ["class", "style", "hidden"] });
    }
    document.addEventListener("scroll", schedulePins, true);
    window.addEventListener("resize", schedulePins);
    document.addEventListener("pointermove", event => {
      if (!pinState.inspect) return;
      const element = inspectTarget(event.target);
      if (element !== hoverElement) { hoverElement = element; schedulePins(); }
    }, true);
    // In inspect mode a click selects the element instead of operating the ad.
    ["pointerdown", "mousedown", "pointerup", "mouseup", "click"].forEach(type => window.addEventListener(type, event => {
      if (!pinState.inspect) return;
      const element = inspectTarget(event.target);
      if (!element) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (type === "click") postToHost("tqa:inspect-layer", { layerId: Number(element.dataset.structureLayerId) });
    }, true));
    document.addEventListener("keydown", event => {
      if (!pinState.pins.length && !pinState.inspect) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.target instanceof Element && event.target.closest("input, select, textarea, [contenteditable='true']")) return;
      const key = event.key.toLowerCase();
      if (["j", "k", "i", "d", "escape"].includes(key)) postToHost("tqa:review-key", { key });
    });
    // The first view state is sent when the host asks (tqa:request-view-state).
  }
  startIssuePins();
`;
}
