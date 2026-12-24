import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false } });
after(() => vite.close());
const { getCharacterPosition, drawCharacter } = await vite.ssrLoadModule('/src/components/FallenCanvas/drawCharacter.ts');
const { CanvasCharacterLayers } = await vite.ssrLoadModule('/src/components/FallenCanvas/CanvasCharacterLayers.tsx');

test('character is centered and anchored above the bottom UI at different screen sizes', () => {
  for (const [width, height] of [[320, 568], [390, 844], [768, 1024], [1920, 1080], [844, 390], [150, 180]]) {
    const p = getCharacterPosition(width, height, 402 / 600);
    assert.ok(Math.abs(p.x + p.width / 2 - width / 2) < 1e-9);
    assert.ok(Math.abs(p.y + p.height - (height - Math.min(86, height * 0.2))) < 1e-9);
    assert.ok(p.y >= 0 && p.x >= 0 && p.x + p.width <= width);
    assert.ok(Math.abs(p.width / p.height - 402 / 600) < 1e-9);
  }
});

test('zero or invalid dimensions do not yield invalid positions', () => {
  for (const p of [getCharacterPosition(0, 0), getCharacterPosition(NaN, Infinity, 0)]) {
    for (const value of Object.values(p)) assert.ok(Number.isFinite(value));
  }
});

test('draws the character using the image proportions and computed destination', () => {
  let args;
  const ctx = { drawImage: (...values) => { args = values; } };
  const image = { complete: true, naturalWidth: 402, naturalHeight: 600 };
  const position = getCharacterPosition(390, 844);
  drawCharacter(ctx, position, image);
  assert.deepEqual(args, [image, 0, 0, 402, 600, position.x, position.y, position.width, position.height]);
});

test('the cap is a DOM layer while Canvas draws only the base body', () => {
  const character = { complete: true, naturalWidth: 402, naturalHeight: 600 };
  const cap = { src: '/characters/survivor-cap-v2.png', complete: true, naturalWidth: 512, naturalHeight: 253 };
  const calls = [];
  const ctx = { drawImage: (...values) => calls.push(values) };
  const position = getCharacterPosition(390, 844);
  drawCharacter(ctx, position, character, '#fff');
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], character);

  const html = renderToStaticMarkup(React.createElement(CanvasCharacterLayers, {
    layerRootRef: { current: null }, frameRef: { current: null }, artworkRef: { current: null },
    partLayers: [{ image: character, part: 'torso', kind: 'body' }],
    cuffImages: [], clothingImages: [], heldWeaponImage: null, heldWeaponHandImage: null, capImage: cap,
  }));
  const capTag = html.match(/<img[^>]*data-character-layer="cap"[^>]*>/)?.[0];
  assert.ok(capTag, 'the cap renders in the DOM overlay');
  assert.match(capTag, /left:[0-9.]+%;top:[0-9.]+%;width:[0-9.]+%;height:[0-9.]+%;z-index:1200/);
  const frameStart = html.indexOf('characterFrame');
  const frameEnd = html.indexOf('</div>', frameStart);
  const artworkStart = html.indexOf('characterArtwork', frameEnd);
  assert.ok(frameStart >= 0 && artworkStart > frameEnd, 'the full-size artwork is a sibling of the compact frame');
  assert.doesNotMatch(html.slice(frameStart, frameEnd), /data-character-layer=/, 'the frame has no overflowing artwork children');
});
