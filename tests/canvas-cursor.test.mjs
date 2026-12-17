import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false } });
after(() => vite.close());
const { canvasButtonAtPoint } = await vite.ssrLoadModule('/src/components/FallenCanvas/canvasCursor.ts');

test('canvas cursor hit testing only returns buttons under the pointer', () => {
  const buttons = [
    { id: 'profile', x: 10, y: 20, width: 30, height: 40 },
    { id: 'battle', x: 60, y: 20, width: 30, height: 40 },
  ];

  assert.equal(canvasButtonAtPoint(buttons, 20, 30), buttons[0]);
  assert.equal(canvasButtonAtPoint(buttons, 75, 35), buttons[1]);
  assert.equal(canvasButtonAtPoint(buttons, 45, 35), undefined);
  assert.equal(canvasButtonAtPoint(buttons, 10, 20), undefined, 'button edges are not clickable');
});

test('canvas uses the normal cursor by default and switches only over canvas buttons', async () => {
  const styles = await readFile('src/style/PrisonCanvas/PrisonCanvas.module.scss', 'utf8');
  const source = await readFile('src/components/FallenCanvas/useCanvas.ts', 'utf8');
  const canvasRule = styles.match(/\.canvas\s*\{([^}]+)\}/)?.[1] ?? '';

  assert.match(canvasRule, /cursor:\s*default;/);
  assert.doesNotMatch(canvasRule, /cursor:\s*pointer;/);
  assert.match(source, /canvasButtonAtPoint\(buttons, hoveredRef\.current\.x, hoveredRef\.current\.y\)/);
  assert.match(source, /canvasButtonAtPoint\(buttonPositionsRef\.current, newX, newY\)/);
  assert.match(source, /canvas\.style\.cursor = cursor/);
  assert.match(source, /canvasRef\.current\.style\.cursor = 'default'/);
});
