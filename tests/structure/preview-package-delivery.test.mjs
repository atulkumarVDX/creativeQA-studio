import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const previewToken = 'test-token';

test('parent delivers the package to every new preview document exactly once', async () => {
  const source = readFileSync(new URL('../../features/preview-bridge/preview-package-delivery.ts', import.meta.url), 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const api = {};
  new Function('exports', compiled)(api);
  const messages = [], errors = [];
  const delivery = api.createPreviewPackageDelivery({
    bridgeToken: previewToken,
    getFrame: () => ({ contentWindow: { postMessage(...args) { messages.push(args); } } }),
    onError: message => errors.push(message),
  });
  const settle = () => new Promise(resolve => setTimeout(resolve, 0));
  const file = { name: 'fixture.zip', type: 'application/zip', arrayBuffer: async () => new ArrayBuffer(8) };
  const buffer = new ArrayBuffer(4);

  // The package is ready before the preview: nothing is sent into the void.
  delivery.setPackage('pkg-1', file, buffer);
  await settle();
  assert.equal(messages.length, 0);

  // The preview's handshake delivers the already-read bytes, transferred.
  delivery.previewReady('doc-1');
  await settle();
  assert.equal(messages.length, 1);
  assert.equal(messages[0][0].type, 'tqa:load-package');
  assert.equal(messages[0][0].token, previewToken);
  assert.equal(messages[0][0].name, 'fixture.zip');
  assert.equal(messages[0][0].buffer, buffer);
  assert.equal(messages[0][2][0], buffer);

  // Repeated handshakes from the same document (ping replies) do not resend.
  delivery.previewReady('doc-1');
  await settle();
  assert.equal(messages.length, 1);

  // A reloaded preview document gets the package again from the file.
  delivery.previewReady('doc-2');
  await settle();
  assert.equal(messages.length, 2);
  assert.equal(messages[1][0].buffer.byteLength, 8);

  // While a replacement package is analysed, a reload receives nothing.
  delivery.clear();
  delivery.previewReady('doc-3');
  await settle();
  assert.equal(messages.length, 2);
  delivery.setPackage('pkg-2', { ...file, name: 'next.zip' }, null);
  await settle();
  assert.equal(messages.length, 3);
  assert.equal(messages[2][0].name, 'next.zip');
  assert.deepEqual(errors, []);
});

test('embedded preview never shows its own package upload screen', () => {
  const bridgeModule = readFileSync(new URL('../../features/preview-bridge/preview-document.ts', import.meta.url), 'utf8');
  assert.match(bridgeModule, /#dropzone\{display:none!important\}/);
  assert.match(bridgeModule, /type: "tqa:preview-ready", token: "__TQA_BRIDGE_TOKEN__", documentId/);
});
test('the session keeps one package delivery for its lifetime, so a reloaded preview gets the package again', () => {
  // useMemo may be recomputed (React Fast Refresh does on every hot update), which
  // created a delivery that had never seen the package: the next preview reload
  // then left Main Unit empty. The delivery must be session state.
  const session = readFileSync(new URL('../../features/studio-session/use-studio-session.ts', import.meta.url), 'utf8');
  assert.match(session, /const \[previewDelivery\] = useState\(\(\) => createPreviewPackageDelivery\(/);
  assert.doesNotMatch(session, /useMemo\(\(\) => createPreviewPackageDelivery/);
  assert.match(session, /onPreviewReady: previewDelivery\.previewReady/);
});
