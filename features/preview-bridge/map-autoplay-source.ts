/**
 * Injected map autoplay, following `vdx-components-turbo.js` 3.13.13-2
 * (doc 25, R3; D168): `playable`, `_startAutoPlay`, `_stopAutoPlay`,
 * `_cleanScenario`, `_playScenario`, `_getActSetup`, `_playAct`, `pause`,
 * `resume`, `_onMapPress`, `_onMapRelease`, `_onPopupEnter`, `_onPopupLeave`.
 * Timers run in the map's own frame window, as in production.
 */
export function buildMapAutoplaySource(): string {
  return String.raw`
  function tqaAttachMapAutoplay(state) {
    const { win, settings } = state;
    const autoplay = settings.autoplay;
    state.playable = Boolean(autoplay.enabled && autoplay.start > 0);
    // Production checks that its element is laid out (xa). The map frame is
    // cross-origin to the preview, so it checks its own viewport instead: a
    // frame under display:none has none.
    const visible = () => {
      const frame = win.frameElement;
      if (frame) return Boolean(frame.offsetWidth || frame.offsetHeight || frame.getClientRects().length);
      return Boolean(win.innerWidth || win.innerHeight);
    };
    const clearTimers = () => { win.clearTimeout(state.timers.autoplay); state.timers.autoplay = 0; };
    state.cleanScenario = keepPosition => {
      state.acts.forEach(act => {
        win.clearTimeout(act.int);
        if (!keepPosition && act.started && act.cancel) act.cancel();
      });
      if (!keepPosition) state.actIndex = null;
      state.acts.length = 0;
    };
    state.stopAutoPlay = (keepScenario, keepPosition) => {
      if (!keepScenario && state.autoplaying) {
        state.autoplaying = false;
        state.paused = false;
        state.cleanScenario(keepPosition);
      }
      clearTimers();
    };
    const actSetup = (act, index) => {
      const setup = { index, actor: act.actor, action: act.action, time: act.time, started: false };
      const layer = state.layers[index];
      if (act.action === 'cut') {
        setup.execute = () => { state.setPinState(layer, 'shown'); state.playScenario(index + 1); };
      } else if (layer && act.actor === 'pin' && act.action === 'pop') {
        setup.execute = () => { state.map.panTo(state.latLng(layer._latlng)); state.setPinState(layer, 'pop'); };
        setup.cancel = () => state.setPinState(layer, 'shown');
      } else if (layer && act.actor === 'popup' && act.action === 'show') {
        setup.execute = () => state.openPopup(index);
      } else if (layer && act.actor === 'popup' && act.action === 'hide') {
        setup.execute = () => state.openPopup(null);
      }
      return setup;
    };
    const playAct = act => {
      state.actIndex++;
      if (act.execute) { act.started = true; act.execute(); }
    };
    state.playScenario = (playIndex, actIndex) => {
      if (state.destroyed || !visible()) return;
      playIndex %= state.layers.length;
      const scenario = autoplay.scenario;
      if (scenario) {
        state.cleanScenario();
        let hasCut = false;
        let lastTime = 0;
        scenario.forEach(act => {
          hasCut = hasCut || act.action === 'cut';
          lastTime = Math.max(act.time, lastTime);
          state.acts.push(actSetup(act, playIndex));
        });
        if (!hasCut) state.acts.push(actSetup({ time: lastTime + 50, action: 'cut' }, playIndex));
        actIndex = Math.min(state.acts.length - 1, actIndex || 0);
        const startTime = state.acts[actIndex].time;
        state.acts.forEach((act, index) => {
          if (index >= actIndex) act.int = win.setTimeout(playAct, act.time - startTime, act);
        });
      }
      state.playIndex = playIndex;
      state.actIndex = actIndex;
    };
    state.startAutoPlay = (delay, resuming) => {
      state.stopAutoPlay(true);
      const wait = state.playable ? (delay ?? (state.interacted ? autoplay.resume : autoplay.start)) : null;
      if (wait == null) return;
      if (!resuming) { state.playIndex = 0; state.actIndex = 0; }
      if (state.features.length > 1) {
        state.autoplaying = true;
        state.timers.autoplay = win.setTimeout(() => state.playScenario(state.playIndex, state.actIndex, resuming), wait);
      } else if (state.features.length) {
        const showTime = state.profile.popupShowTime || 500;
        state.timers.autoplay = win.setTimeout(() => state.setPinState(state.openPopup(0), 'shown'), (delay || 0) + showTime);
      }
    };
    state.pause = () => { state.stopAutoPlay(false, true); state.paused = true; };
    state.resume = fromHover => {
      const wait = (fromHover && autoplay.hover) || autoplay.resume;
      if (!wait || (fromHover && !state.paused)) return;
      clearTimers();
      state.timers.autoplay = win.setTimeout(() => state.startAutoPlay(50, true), wait);
    };
    state.onPopupLeave = () => {
      win.removeEventListener('mouseleave', state.onPopupLeave);
      state.resume(true);
    };
    state.onPopupEnter = () => {
      state.pause();
      win.addEventListener('mouseleave', state.onPopupLeave);
    };
    state.onMapRelease = () => {
      state.mapEl.removeEventListener('pointerup', state.onMapRelease);
      state.mapEl.removeEventListener('pointercancel', state.onMapRelease);
      state.resume();
    };
    state.onMapPress = () => {
      state.interacted = true;
      state.stopAutoPlay(false, true);
      if (autoplay.resume) {
        state.mapEl.addEventListener('pointerup', state.onMapRelease);
        state.mapEl.addEventListener('pointercancel', state.onMapRelease);
      } else {
        state.mapEl.removeEventListener('pointerdown', state.onMapPress);
      }
    };
  }
`;
}
