// Embedded verbatim (without export) in the standalone current preview.
export function createPreviewMediaLifecycle(doc) {
  const records = new Set();
  const byVideo = new WeakMap();
  let workspaceActive = doc.documentElement.dataset.tqaWorkspaceActive !== "false";
  let browserFocused = doc.documentElement.dataset.tqaBrowserFocused !== "false";
  let audioSelection = null;
  let compareMuted = false;
  let comparePlayback = false;
  let comparePlaybackGroup = null;
  const allowed = () => workspaceActive && browserFocused && !doc.hidden;
  const presented = record => record.presented && record.video.isConnected;
  const audioAllowed = record => {
    if (audioSelection === false) return false;
    if (typeof audioSelection === "string") return record.audioGroup === audioSelection;
    return !compareMuted;
  };

  function removePrompt(record) {
    record.prompt?.remove();
    record.prompt = null;
  }
  function suspend(record) {
    record.suspended = true;
    record.video.pause();
  }
  function showPrompt(record) {
    if (record.prompt || !audioAllowed(record) || !presented(record) || !allowed()) return;
    const video = record.video;
    const button = doc.createElement("button");
    button.type = "button";
    button.className = "cp-video-play-prompt";
    button.textContent = "Play with sound";
    Object.assign(button.style, {
      position: "absolute", left: video.style.left, top: video.style.top,
      width: video.style.width, height: video.style.height,
      zIndex: String(Number(video.style.zIndex || 0) + 1), pointerEvents: "auto",
      display: "grid", placeItems: "center", color: "white",
      background: "rgba(0,0,0,.25)", border: "0", cursor: "pointer",
      font: "600 16px Arial,sans-serif",
    });
    button.addEventListener("click", () => {
      record.intent = true;
      audioSelection = record.audioGroup;
      applyAudioToAll();
      play(record);
    });
    video.parentElement?.appendChild(button);
    record.prompt = button;
  }
  function play(record) {
    if (!allowed() || !presented(record) || !record.intent || record.restoring ||
        (comparePlayback && record.comparePlaybackControlled && record.audioGroup !== comparePlaybackGroup)) return;
    const video = record.video;
    record.suspended = false;
    if (!video.paused) return;
    const attempt = video.play();
    attempt?.then(() => {
      if (record.video === video) removePrompt(record);
    }).catch(error => {
      if (record.video !== video || !allowed() || !presented(record)) return;
      if (error.name === "NotAllowedError") showPrompt(record);
    });
  }
  function bind(record, video) {
    byVideo.set(video, record);
    video.addEventListener("play", () => {
      if (record.video !== video) return;
      if (!allowed() || !presented(record) ||
          (comparePlayback && record.comparePlaybackControlled && record.audioGroup !== comparePlaybackGroup)) suspend(record);
      else { record.intent = true; removePrompt(record); }
      record.update?.(record.video);
    });
    video.addEventListener("pause", () => {
      if (record.video === video && video.paused && !video.ended && !record.suspended && allowed() && presented(record)) {
        record.intent = false;
      }
      if (record.video === video) record.update?.(video);
    });
    video.addEventListener("volumechange", () => {
      if (record.video === video) record.update?.(video);
    });
  }
  function applyAudio(record) {
    const enabled = audioAllowed(record);
    for (const video of [record.video, record.pending].filter(Boolean)) {
      video.muted = !enabled; video.defaultMuted = !enabled;
      video.volume = enabled ? 1 : 0;
    }
    record.update?.(record.video);
  }
  function applyAudioToAll() {
    for (const record of records) applyAudio(record);
  }
  function setAudioEnabled(enabled) {
    // Host-level control keeps global semantics; per-video controls select an ad-size group.
    audioSelection = enabled ? null : false;
    applyAudioToAll();
    if (enabled) for (const record of records) if (audioAllowed(record)) play(record);
  }
  function setCompareMuted(muted) {
    compareMuted = !!muted;
    applyAudioToAll();
  }
  function setComparePlayback(enabled) {
    enabled = !!enabled;
    if (comparePlayback === enabled) return;
    comparePlayback = enabled;
    comparePlaybackGroup = null;
    for (const record of records) {
      if (enabled && record.comparePlaybackControlled) {
        record.compareIntent = record.intent;
        suspend(record);
      } else if (record.compareIntent !== undefined) {
        record.intent = record.compareIntent;
        delete record.compareIntent;
      }
    }
  }
  function selectComparePlaybackGroup(group) {
    if (!comparePlayback) return;
    comparePlaybackGroup = String(group);
    for (const record of records) {
      if (record.audioGroup === comparePlaybackGroup) {
        if (record.comparePlaybackControlled) {
          record.intent = true;
          play(record);
        }
      } else if (record.comparePlaybackControlled) {
        record.intent = false;
        suspend(record);
      }
    }
  }
  function setComparePlaybackControlled(video) {
    const record = byVideo.get(video);
    if (!record) return;
    record.comparePlaybackControlled = true;
    if (comparePlayback && record.compareIntent === undefined) {
      record.compareIntent = record.intent;
      if (record.audioGroup !== comparePlaybackGroup) suspend(record);
    }
  }
  // Some browser video surfaces stop painting after a tab/window switch even
  // while the decoder/audio clock keeps running. Recreate that native surface
  // from the same source and seek before resuming; never rebuild the artboard.
  function restoreSurface(record) {
    if (record.restoring || !presented(record)) return;
    const oldVideo = record.video;
    const time = oldVideo.currentTime;
    const next = oldVideo.cloneNode(false);
    next.autoplay = false;
    next.muted = oldVideo.muted;
    next.defaultMuted = oldVideo.defaultMuted;
    next.volume = oldVideo.volume;
    next.playbackRate = oldVideo.playbackRate;
    next.onerror = oldVideo.onerror;
    record.restoring = true;
    record.pending = next;
    suspend(record);
    const finish = () => {
      if (record.pending !== next) return;
      record.pending = null;
      record.restoring = false;
      if (!oldVideo.isConnected || record.video !== oldVideo) {
        next.pause();
        next.removeAttribute("src");
        return;
      }
      removePrompt(record);
      oldVideo.replaceWith(next);
      record.video = next;
      bind(record, next);
      record.onReplace?.(next);
      record.update?.(next);
      record.refreshSurface = false;
      if (allowed()) play(record);
    };
    next.addEventListener("loadedmetadata", () => {
      if (record.pending !== next) return;
      const target = Number.isFinite(next.duration) ? Math.min(time, Math.max(0, next.duration - .001)) : time;
      if (target > 0) {
        next.addEventListener("seeked", finish, { once: true });
        next.currentTime = target;
      } else if (next.readyState >= 2) finish();
      else next.addEventListener("loadeddata", finish, { once: true });
    }, { once: true });
    next.addEventListener("error", () => {
      if (record.pending !== next) return;
      record.pending = null;
      record.restoring = false;
      record.refreshSurface = false;
      play(record);
    }, { once: true });
    next.preload = "auto";
    next.load();
  }
  function sync() {
    for (const record of records) {
      if (!allowed() || !presented(record)) suspend(record);
      else if (record.refreshSurface) restoreSurface(record);
      else play(record);
    }
  }
  function browserActivity(active) {
    const wasActive = browserFocused;
    browserFocused = active;
    if (wasActive && !active) {
      for (const record of records) record.refreshSurface = true;
    }
    sync();
  }
  const view = doc.defaultView;
  view.addEventListener("pagehide", () => browserActivity(false));
  return {
    getState() {
      return { workspaceActive, browserFocused, hidden: doc.hidden, media: [...records].map(record => ({
        presented: presented(record), intent: record.intent, suspended: record.suspended,
        restoring: record.restoring, paused: record.video.paused,
      })) };
    },
    activate(video, onReplace, audioGroup = null) {
      let record = byVideo.get(video);
      if (!record) {
        record = { video, audioGroup: String(audioGroup ?? ""), presented: true, intent: true, suspended: false, refreshSurface: false, restoring: false, pending: null, prompt: null, onReplace, comparePlaybackControlled: false };
        records.add(record);
        bind(record, video);
      }
      if (audioGroup !== null) record.audioGroup = String(audioGroup);
      if (audioSelection !== null || compareMuted) applyAudio(record);
      record.presented = true;
      record.onReplace = onReplace;
      // Artboard cards are painted into a detached layout row, then mounted.
      // Start only after that synchronous render finishes attaching the tree.
      if (!video.isConnected) { Promise.resolve().then(sync); return; }
      if (!allowed() ||
          (comparePlayback && record.comparePlaybackControlled && record.audioGroup !== comparePlaybackGroup)) suspend(record);
      else if (record.refreshSurface) restoreSurface(record);
      else play(record);
    },
    deactivateTree(root) {
      root.querySelectorAll("video, audio").forEach(video => {
        const record = byVideo.get(video);
        if (record) {
          record.presented = false;
          removePrompt(record);
          suspend(record);
        } else video.pause();
      });
    },
    setWorkspaceActive(active) { workspaceActive = active; sync(); },
    setBrowserActive: browserActivity,
    sync,
    playbackAllowed: allowed,
    currentVideo: video => byVideo.get(video)?.video || video,
    bindControls(video, update) {
      const record = byVideo.get(video);
      if (record) { record.update = update; update(record.video); }
    },
    togglePlayback(video) {
      const record = byVideo.get(video);
      if (!record || !presented(record) || !allowed() ||
          (comparePlayback && record.comparePlaybackControlled && record.audioGroup !== comparePlaybackGroup)) return;
      record.intent = record.video.paused;
      if (record.intent) play(record);
      else { record.suspended = false; record.video.pause(); }
      record.update?.(record.video);
    },
    toggleAudio(video) {
      const record = byVideo.get(video);
      if (record) {
        audioSelection = audioAllowed(record) ? false : record.audioGroup;
        applyAudioToAll();
        if (audioAllowed(record)) play(record);
      }
    },
    setAudioEnabled,
    setCompareMuted,
    setComparePlayback,
    selectComparePlaybackGroup,
    setComparePlaybackControlled,
    reset() {
      for (const record of records) {
        suspend(record);
        removePrompt(record);
        if (record.pending) { record.pending.pause(); record.pending.removeAttribute("src"); }
        record.pending = null;
      }
      records.clear();
      audioSelection = null;
      comparePlayback = false;
      comparePlaybackGroup = null;
    },
  };
}
