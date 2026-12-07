import assert from 'node:assert/strict';
import vm from 'node:vm';
import test from 'node:test';
import { currentPreviewHtml } from "../helpers/current-preview.mjs";

// D166: a gallery slide change moves only that gallery in place, the way
// production vdx-components-turbo.js does, instead of rebuilding the stage.
const html = currentPreviewHtml();
const helpers = html.slice(html.indexOf('  function gallerySlideKeys()'), html.indexOf('  function renderStage('));

class FakeElement {
  constructor(classes = [], dataset = {}) {
    this.classes = new Set(classes); this.dataset = { ...dataset }; this.style = {};
    this.children = []; this.parentElement = null; this.attributes = {}; this.animations = [];
    this.classList = { contains: name => this.classes.has(name), add: name => this.classes.add(name) };
  }
  appendChild(child) { return this.insertBefore(child, null); }
  insertBefore(child, before) {
    child.remove();
    const index = before ? this.children.indexOf(before) : -1;
    if (index < 0) this.children.push(child); else this.children.splice(index, 0, child);
    child.parentElement = this; return child;
  }
  remove() {
    if (!this.parentElement) return;
    this.parentElement.children = this.parentElement.children.filter(child => child !== this);
    this.parentElement = null;
  }
  get isConnected() { let node = this; while (node.parentElement) node = node.parentElement; return node.root === true; }
  descendants() { return this.children.flatMap(child => [child, ...child.descendants()]); }
  querySelector(selector) {
    if (selector === ':scope > .vdx-component > .vdx-collection') {
      return this.children.find(c => c.classes.has('vdx-component'))?.children.find(c => c.classes.has('vdx-collection')) || null;
    }
    const id = /data-structure-layer-id="(\d+)"/.exec(selector)?.[1];
    if (id) return this.descendants().find(node => node.dataset.structureLayerId === id) || null;
    return null;
  }
  querySelectorAll() { return []; }
  setAttribute(name, value) { this.attributes[name] = value; }
  removeAttribute(name) { delete this.attributes[name]; }
  animate(frames, options) {
    let resolve;
    const animation = {
      frames, options, state: 'idle', finished: new Promise(r => { resolve = r; }),
      pause() { this.state = 'paused'; }, play() { this.state = 'running'; resolve(); },
      cancel() { this.state = 'cancelled'; resolve(); },
    };
    this.animations.push(animation); return animation;
  }
}

function slideItem(slideId, order) {
  const item = new FakeElement(['vdx-collection-item'], { sourcePaintOrder: String(order) });
  item.appendChild(new FakeElement(['cp-structure-group'], { structureLayerId: String(slideId) }));
  return item;
}

function setup(galleryOverrides = {}) {
  const stage = new FakeElement(['cp-stage']); stage.root = true;
  const galleryEl = stage.appendChild(new FakeElement(['cp-structure-group'], { structureLayerId: '10' }));
  const collection = galleryEl.appendChild(new FakeElement(['vdx-component'])).appendChild(new FakeElement(['vdx-collection']));
  collection.appendChild(slideItem(11, 1));
  const gallery = {
    layerId: 10, componentFamily: 'rmgallery', slideOrder: ['slide1', 'slide2'],
    slides: { slide1: { layerId: 11 }, slide2: { layerId: 12 } }, ...galleryOverrides,
  };
  const entry = { model: { name: '970x250', tabs: { tab2: { gallery } } }, stageEl: stage,
    structureIndex: { sourceById: new Map(), sourceChildren: new Map() } };
  const paints = [], renders = [];
  const P = {
    sortByNumericSuffix: keys => keys.sort(), resetGalleryProgress: () => {}, pauseMediaInTree: () => {},
    slideKey: name => name, isGallery: () => true,
    paintArtboard(target, tab, slide, category, options) {
      paints.push({ tab, slide, options });
      const scope = options?.galleryScope;
      const slideId = gallery.slides[slide].layerId;
      if (scope && !scope.skipSlideLayerIds.includes(slideId)) collection.appendChild(slideItem(slideId, Number(slide.slice(-1))));
      return scope ? true : undefined;
    },
  };
  const context = vm.createContext({ P, entry, setTimeout, Promise, console, URL,
    window: { scrollX: 0, scrollY: 0, matchMedia: () => ({ matches: true }) },
    controlEntries: () => [entry], allEntries: [entry], includedNames: new Set(['970x250']),
    syncSlideButtonState: () => {}, renderStage: () => renders.push(true), refreshVisibleTextQaResults: () => {},
    layoutAuditState: { selectedElement: null, selectedFindingIds: new Set(), overlaysVisible: false },
  });
  vm.runInContext('const NO_EXPORT_PREFIX = "."; const stageWrap = { addEventListener() {}, contains() { return false; }, querySelector() { return null; } }; let activeTab = "tab2", activeSlide = "slide1", activeCategory = null, pendingGallerySlideDirection = null, compareEnabled = false;\n' + helpers, context);
  return { context, entry, stage, collection, paints, renders };
}

const settle = () => new Promise(resolve => setTimeout(resolve, 300));

test('a plain gallery slide change repaints only the gallery and moves the real slides', async () => {
  const { context, stage, collection, paints, renders } = setup();
  const outgoing = collection.children[0];
  vm.runInContext('changeGallerySlide("slide2", "next")', context);
  assert.equal(renders.length, 0, 'no full stage render');
  assert.equal(vm.runInContext('activeSlide', context), 'slide2');
  assert.equal(paints.length, 1);
  assert.equal(paints[0].options.galleryScope.galleryLayerId, 10);
  assert.deepEqual(Array.from(paints[0].options.galleryScope.keptItems), [outgoing]);
  assert.equal(stage.dataset.galleryMoving, 'true', 'the timer is held during the move');
  const incoming = collection.children.find(item => item !== outgoing);
  assert.equal(incoming.animations[0].options.duration, 1000);
  assert.equal(incoming.animations[0].options.easing, 'cubic-bezier(0.3333, 0.6667, 0.6667, 1)');
  assert.equal(incoming.animations[0].frames[0].translate, '100% 0');
  assert.equal(outgoing.animations[0].frames[1].translate, '-100% 0');
  assert.equal(outgoing.inert, true);
  await settle();
  assert.equal(stage.dataset.galleryMoving, undefined, 'the timer restarts when the move ends');
  assert.equal(outgoing.parentElement, null, 'the outgoing slide leaves the stage');
  assert.equal(outgoing.inert, false);
});

test('a slide that was shown before is reused rather than repainted', async () => {
  const { context, collection, paints } = setup();
  const first = collection.children[0];
  vm.runInContext('changeGallerySlide("slide2", "next")', context);
  await settle();
  vm.runInContext('changeGallerySlide("slide1", "previous")', context);
  assert.deepEqual(Array.from(paints[1].options.galleryScope.skipSlideLayerIds), [11]);
  assert.ok(collection.children.includes(first), 'the kept slide1 item is attached again');
  assert.equal(first.animations.at(-1).frames[0].translate, '-100% 0');
  await settle();
});

test('a new slide change finishes the move in progress first', async () => {
  const { context, stage, collection } = setup({ slideOrder: ['slide1', 'slide2', 'slide3'],
    slides: { slide1: { layerId: 11 }, slide2: { layerId: 12 }, slide3: { layerId: 13 } } });
  const first = collection.children[0];
  vm.runInContext('changeGallerySlide("slide2", "next")', context);
  vm.runInContext('changeGallerySlide("slide3", "next")', context);
  assert.equal(first.parentElement, null, 'the interrupted outgoing slide is put away');
  await settle();
  assert.equal(stage.dataset.galleryMoving, undefined);
});

test('a size without the target slide repaints only its own stage', () => {
  const { context, entry, paints, renders } = setup();
  const other = { model: { name: '300x250', tabs: { tab2: { gallery: { layerId: 20, slideOrder: ['slide1'], slides: { slide1: { layerId: 21 } } } } } },
    stageEl: Object.assign(new FakeElement(['cp-stage']), { root: true }), structureIndex: entry.structureIndex };
  context.allEntries.push(other); context.includedNames.add('300x250');
  vm.runInContext('changeGallerySlide("slide2", "next")', context);
  assert.equal(renders.length, 0, 'no full stage render');
  assert.equal(paints.length, 2);
  assert.ok(paints.some(paint => paint.options?.galleryScope), 'the size with slide2 moves in place');
  assert.ok(paints.some(paint => !paint.options), 'the other size gets a plain repaint of its stage');
});

test('category and hotspot galleries keep the full render', () => {
  for (const kind of [{ categoryMode: true }, { hotspotMode: true }]) {
    const { context, renders, paints } = setup(kind);
    vm.runInContext('changeGallerySlide("slide2", "next")', context);
    assert.equal(renders.length, 1);
    assert.equal(paints.length, 0);
    assert.equal(vm.runInContext('pendingGallerySlideDirection', context), 'next');
  }
});

test('the renderer supports a gallery-scoped repaint that keeps wrappers', () => {
  assert.match(html, /paintArtboard: function \(entry, activeTab, activeSlide, activeCategory = null, paintOptions = \{\}\)/);
  assert.match(html, /const scope = paintOptions\.galleryScope \|\| null;/);
  assert.match(html, /function createStructuralMount\(entry, options = \{\}\)/);
  assert.match(html, /const reused = reuseGroups\?\.get\(id\);/);
  assert.match(html, /isHeld: \(\) => stageEl\.dataset\.galleryMoving === "true"/);
  assert.match(html, /P\.paintArtboard = function \(entry, activeTab, activeSlide, activeCategory = null, paintOptions = \{\}\)/);
  assert.match(html, /function renderStage\(\{ scrollPosition = null \} = \{\}\) \{\n    resetGalleryItemCache\(\);/);
});
