/**
 * Injected controller for one location map, following the `map` class of
 * `vdx-components-turbo.js` 3.13.13-2 (doc 25, R3; D168): `_initMap`,
 * `_renderFeats`, `_addFeature`, `_showMap`, `_centerMap`, `_dropPins`,
 * `_setTipVisibility`, `openPopup`, `pause` and `resume`. Autoplay is in
 * `map-autoplay-source.ts`. Sound effects are not played (the preview has no
 * production audio files).
 */
export function buildMapControllerSource(): string {
  return String.raw`
  function tqaCreateTurboMap(win, options) {
    const L = win.L;
    const { settings, profile, stores, pin } = options;
    const doc = win.document;
    const mapEl = doc.getElementById('map');
    if (profile.noTip) mapEl.classList.add('no-tip');
    L.mapbox.accessToken = options.accessToken;
    const map = L.mapbox.map('map', null, {
      center: [stores[0].lat, stores[0].long],
      attributionControl: settings.attributionControl,
      zoomControl: settings.zoomControl,
      maxZoom: settings.maxZoom,
      minZoom: settings.minZoom,
      // Production allows drag and wheel zoom on desktop, where QA runs.
      scrollWheelZoom: true, dragging: true, tap: true,
    });
    const icon = L.icon({
      iconUrl: pin.src, iconRetinaUrl: pin.src, iconSize: pin.size,
      iconAnchor: settings.pin.anchor, popupAnchor: profile.popup.anchor,
    });
    const state = {
      map, L, win, mapEl, profile, settings, options,
      layers: [], features: [], cfgs: [], index: null, shown: false,
      interacted: false, autoplaying: false, paused: false, playIndex: null, actIndex: null,
      acts: [], timers: { autoplay: 0 }, dropTimeouts: [], destroyed: false,
    };
    const setPinState = (layer, value) => { if (layer && layer._icon) layer._icon.dataset.state = value; };
    state.setPinState = setPinState;
    state.setTipVisibility = (layer, visibility) => {
      if (state.index == null || state.layers.indexOf(layer) === state.index) {
        const tip = map._popup && map._popup._tipContainer;
        if (tip) tip.style.visibility = visibility || profile.popup.tip;
      }
    };
    state.openPopup = target => {
      let layer;
      if (target == null) { state.layers[state.index]?.closePopup(); state.index = null; }
      else if (typeof target === 'number') { layer = state.layers[target]; state.index = target; }
      else { layer = target; state.index = state.layers.indexOf(target); }
      layer?.openPopup();
      return layer;
    };
    state.latLng = latlng => new L.LatLng(latlng.lat + profile.latOffset, latlng.lng);
    state.centerMap = () => {
      if (settings.center == null) return;
      if (settings.center === false && stores.length > 1) {
        map.fitBounds(L.latLngBounds(stores.map(store => [store.lat + profile.latOffset, store.long])));
      } else {
        map.panTo([stores[0].lat + profile.latOffset, stores[0].long]);
      }
    };
    const ready = [new Promise(resolve => map.once('load', resolve))];
    map.setView([stores[0].lat, stores[0].long], settings.zoomLevel);
    const style = L.mapbox.styleLayer(options.styleUrl);
    ready.push(new Promise(resolve => style.once('load', resolve)), new Promise(resolve => style.once('ready', resolve)));
    style.on('tileerror', () => options.onTileError && options.onTileError());
    map.addLayer(style);
    stores.forEach((store, itemIndex) => ready.push(new Promise(resolve => {
      const feature = L.mapbox.featureLayer().addTo(map);
      const pinId = state.features.push(feature);
      feature.on('layeradd', event => {
        const layer = event.layer;
        const description = layer.feature.properties.description;
        state.cfgs.push(profile.popup);
        state.layers.push(layer);
        if (description) {
          const popupOptions = { closeButton: profile.popup.showCloseBtn, minWidth: profile.popup.minWidth, maxWidth: profile.popup.width, maxHeight: profile.popup.height };
          if (profile.popup.offset728x90) popupOptions.offset = L.point(profile.popup.offset728x90[0], profile.popup.offset728x90[1]);
          layer.bindPopup(description, popupOptions);
          if (settings.autoplay.pauseOnHover !== false && settings.autoplay.hover > 0) {
            layer.on('popupopen', () => {
              const wrapper = layer._popup._wrapper;
              wrapper.addEventListener('mouseenter', state.onPopupEnter);
              wrapper.addEventListener('mouseleave', state.onPopupLeave);
            });
          }
        }
        layer.setIcon(icon);
        setPinState(layer, 'hidden');
        feature.on('click', () => {
          state.index = state.layers.indexOf(layer);
          if (profile.popup.hideableTip) state.setTipVisibility(layer, 'hidden');
        });
        feature.on('mouseover', () => { if (profile.popup.hideableTip) state.setTipVisibility(layer, 'hidden'); });
        feature.on('mouseout', () => state.setTipVisibility(layer));
        resolve();
      });
      feature.setGeoJSON({ type: 'FeatureCollection', features: [{
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [store.long, store.lat] },
        properties: { description: tqaMapStorePopup(options.popupHtml, store, options.popupClickUrl, 0, itemIndex, pinId), url: store.url, mapNum: 0, pinID: pinId },
      }] });
    })));
    tqaAttachMapAutoplay(state);
    state.showMap = () => {
      if (state.shown) return;
      state.shown = true;
      state.centerMap();
      state.layers.forEach((layer, index) => {
        state.dropTimeouts[index] = win.setTimeout(() => setPinState(layer, 'drop'), 150 * index);
      });
      if (profile.openPopup && state.layers[0]) state.setTipVisibility(state.openPopup(0));
      if (state.playable && state.layers.length > 0) mapEl.addEventListener('pointerdown', state.onMapPress);
    };
    state.ready = Promise.all(ready);
    state.destroy = () => {
      state.destroyed = true;
      state.stopAutoPlay();
      state.dropTimeouts.forEach(timer => win.clearTimeout(timer));
      try { map.remove(); } catch { /* The frame may already be gone. */ }
    };
    return state;
  }
`;
}
