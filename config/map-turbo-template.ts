/**
 * Location-map settings the Turbo pipeline compiles into every `map`
 * component (D168). Source: the Vivarin map ad response (`j.ad`,
 * mediaDataID 14203060), fetched for 970x250, 728x90, 300x250, 300x600 and
 * 160x600 on 2026-12-08. These values were identical in every size; the
 * values that differ per size come from PSD layers and are read in
 * `lib/map-preview.ts` (popup, pin, logo, button, default and loading bounds).
 *
 * Runtime behaviour (theme overrides, centring, autoplay) follows
 * `vdx-components-turbo.js` 3.13.13-2 (doc 25, R3).
 */

export type MapAutoplayAct = { time: number; actor: "pin" | "popup"; action: "pop" | "show" | "hide" | "cut" };

export type MapTurboTemplate = {
  theme: "bubble" | "default";
  zoomLevel: number;
  minZoom: number;
  maxZoom: number;
  zoomControl: boolean;
  attributionControl: boolean;
  center: boolean;
  latOffset: number;
  openPopup: boolean;
  twoTouchScroll: boolean;
  autoplay: {
    enabled: boolean;
    start: number;
    resume: number;
    hover: number;
    pauseOnHover: boolean;
    scenario: MapAutoplayAct[];
  };
  pin: { anchor: [number, number] };
  popup: {
    showCloseBtn: boolean;
    anchor: [number, number];
    minWidth: number;
    tip: boolean;
    hideableTip: boolean;
    /** Production feature default (`Fu`) when no `popup` layer gives a size. */
    defaultWidth: number;
    defaultHeight: number;
  };
};

export const MAP_TURBO_TEMPLATE: MapTurboTemplate = {
  theme: "bubble",
  zoomLevel: 12,
  // minZoom, maxZoom and the controls are not in the ad response, so the
  // component defaults (`Uu`) apply.
  minZoom: 2,
  maxZoom: 17,
  zoomControl: false,
  attributionControl: false,
  center: true,
  latOffset: 0.0022,
  openPopup: true,
  twoTouchScroll: true,
  autoplay: {
    enabled: true,
    start: 2000,
    resume: 5000,
    hover: 4000,
    pauseOnHover: true,
    scenario: [
      { time: 0, actor: "pin", action: "pop" },
      { time: 500, actor: "popup", action: "show" },
      { time: 4000, actor: "popup", action: "hide" },
    ],
  },
  pin: { anchor: [10.5, 31] },
  popup: {
    showCloseBtn: true,
    anchor: [0, -35],
    minWidth: 100,
    tip: true,
    hideableTip: true,
    defaultWidth: 100,
    defaultHeight: 100,
  },
};

/** Map tile style every production map uses (`_renderFeats`). */
export const MAP_STYLE_URL = "mapbox://styles/mapbox/streets-v11";
