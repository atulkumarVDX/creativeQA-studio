/** Turbo component groups named in the PSD export guide, with an optional numeric suffix. */
export const COMPONENT_NAME_PATTERN = /^(tabComponent|videoComponent|rmGallery|colorPickerGallery|hotSpotGallery|categoryGallery|dotterGallery|locationMap|plugShareMap|view360|comparisonSlider|productGallery|staticProductGallery|countdown|dynamicCopy|scrollPane)(?:[-_ ]?\d+)?$/i;

/** Components whose content is supplied by data when the ad runs. */
export const DYNAMIC_COMPONENTS: ReadonlySet<string> = new Set(["dotterGallery", "locationMap", "plugShareMap", "dynamicCopy"]);

export const COMPONENT_LABEL: Readonly<Record<string, string>> = {
  tabComponent: "Tabs",
  videoComponent: "Video player",
  rmGallery: "Rich media gallery",
  colorPickerGallery: "Colour picker gallery",
  hotSpotGallery: "Hotspot gallery",
  categoryGallery: "Category gallery",
  dotterGallery: "Dotter gallery",
  locationMap: "Location map",
  plugShareMap: "PlugShare map",
  view360: "360° view",
  comparisonSlider: "Comparison slider",
  productGallery: "Product gallery",
  staticProductGallery: "Static product gallery",
  countdown: "Countdown",
  dynamicCopy: "Dynamic copy",
  scrollPane: "Scroll pane",
};

/** The canonical component type of a layer name, or null when it names no component. */
export function componentTypeOf(name: string): string | null {
  const match = name.match(COMPONENT_NAME_PATTERN);
  if (!match) return null;
  const lower = match[1].toLowerCase();
  return Object.keys(COMPONENT_LABEL).find(type => type.toLowerCase() === lower) ?? match[1];
}
