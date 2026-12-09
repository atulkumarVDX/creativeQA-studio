/**
 * Injected helpers that turn a map's package config into what production's
 * map component computes before it draws (D168). Each function names the
 * `vdx-components-turbo.js` 3.13.13-2 code it follows (doc 25, R3). They are
 * plain functions so tests can run them in a VM.
 */
export function buildMapProfileSource(): string {
  return String.raw`
  // Xu: collapse the template's line breaks and indentation into spaces.
  function tqaMapCollapse(html) {
    return html ? html.replace(/[\n\r]*^\s+/g, ' ').replace(/\s*[\n\r]+\s*/g, ' ') : html;
  }
  // The popup HTML the Turbo pipeline compiles from the PSD's logo and button
  // layers (Vivarin ad response, every size). Production's template leaves the
  // CTA <img> unclosed; it is kept that way so the browser parses it the same.
  function tqaMapPopupTemplate(logo, button) {
    const logoTag = logo && logo.src
      ? '<img style="margin-top:5px;" src="' + logo.src + '" width="' + logo.width + '" height="' + logo.height + '"><br/>'
      : '';
    const ctaTag = button && button.src
      ? '<img id="popup-cta" style="margin-top:5px" src="{{popupCtaImageUrl}}" width="' + button.width + '" height="' + button.height + '" </div>'
      : '</div>';
    return '<div id="map-popup" style=""> ' + logoTag + '{{label}}<br/> {{address}}, {{city}},<br/>{{state}} {{zip}}<br/>{{phone}}<br/> ' + ctaTag;
  }
  // _renderMap: one flex rule per popup, keyed by the popup's own div id.
  function tqaMapPopupCss(html, themedScroll) {
    const match = /div[\w\s\-"=:]+id=[\s"']([\w-]+)/.exec(tqaMapCollapse(html) || '');
    const id = match ? match[1] : null;
    const rules = ['', '#' + id + ' {flex: 1 1 auto; width:100%; text-align:center; overflow-y:auto}'];
    if (themedScroll) {
      rules.push('#' + id + ' {scrollbar-width:thin; scrollbar-color:#c1c1c1 #f1f1f1}',
        '#' + id + '::-webkit-scrollbar {width:5px}',
        '#' + id + '::-webkit-scrollbar-track {background:#f1f1f1}',
        '#' + id + '::-webkit-scrollbar-thumb {background-color:#c1c1c1; border-radius:2px; border:1px solid #f1f1f1}');
    }
    return rules;
  }
  // _cookFeatureCfg "popupHtml": wrap the CTA image, add alt="" to the first
  // image and put the CTA artwork in place.
  function tqaMapCookPopupHtml(html, ctaImageUrl) {
    let cooked = tqaMapCollapse(html);
    if (!cooked) return cooked;
    if (!cooked.includes('popup-cta-container')) {
      cooked = cooked.replace(/(.*)(<img[\s\w.":=_-]+id="[\w-]*cta[\w-]*".*?>)(.*)/i, '$1$3<div class="popup-cta-container">$2</div>');
    }
    cooked = cooked.replace(/<img/, '$& alt=""');
    if (ctaImageUrl) cooked = cooked.replace(/\{\{popupCtaImageUrl\}\}/, ctaImageUrl);
    return cooked;
  }
  // Yu + Cl + the onclick added in _addFeature: one store's popup.
  function tqaMapStorePopup(popupHtml, store, popupClickUrl, featureIndex, itemIndex, pinId) {
    let html = popupHtml.replace(/<slot\b/gi, '<div role="slot"').replace(/<\/slot\b/gi, '</div')
      .replace(/{{(.*?)}}+/gi, (_, key) => (store && store[key]) || '')
      .replace(/,[\s,]+/g, ', ')
      .replace(/(<br\/*>)\s*<br\/*>/g, '$1')
      .trim();
    if (!(store && store.cta) && !popupClickUrl) html = html.replace(RegExp('<div class="popup-cta-container".+?</div>'), '');
    return html.replace(/popup-cta['"]/, '$& onclick="$cta(' + featureIndex + ', ' + itemIndex + ', ' + pinId + ')"');
  }
  // _makeConfig, _isInframe728x90 / _isInframe160x600 and _getLatOffset.
  // A desktop size is named WIDTHxHEIGHT; mobile and CTV sizes have other names
  // or widths, so they never match these two inframe widths.
  function tqaMapProfile(settings, component, artboardName, pinSize) {
    const size = /^(\d+)x(\d+)$/i.exec(String(artboardName || ''));
    const width = size ? Number(size[1]) : 0;
    const inframe728x90 = width === 728;
    const inframe160x600 = width === 160;
    let theme = settings.theme;
    if (theme === 'bubble' && (inframe160x600 || inframe728x90)) theme = 'default';
    const autoplay = settings.autoplay || {};
    const popupShowTime = (autoplay.scenario || []).find(act => act.actor === 'popup' && act.action === 'show')?.time;
    const popupWidth = component.popupWidth ?? settings.popup.defaultWidth;
    const popupHeight = component.popupHeight ?? settings.popup.defaultHeight;
    const popup = {
      width: popupWidth,
      height: popupHeight,
      minWidth: settings.popup.minWidth,
      anchor: settings.popup.anchor.slice(),
      showCloseBtn: settings.popup.showCloseBtn,
      tip: settings.popup.tip ? 'visible' : 'hidden',
      hideableTip: Boolean(settings.popup.tip && settings.popup.hideableTip),
      offset728x90: null,
    };
    if (theme === 'bubble') {
      popup.minWidth = popup.width;
      popup.anchor[0] += popup.width / 2 + 9;
    }
    if (inframe728x90) popup.offset728x90 = [-popup.width / 2 - pinSize[0] / 1.5, popup.height];
    return {
      theme,
      noTip: inframe728x90,
      openPopup: autoplay.start > 0 && popupShowTime ? false : settings.openPopup,
      latOffset: inframe728x90 ? -settings.latOffset : settings.latOffset,
      popupShowTime,
      popup,
    };
  }
`;
}
