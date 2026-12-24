import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false } });
after(() => vite.close());
const { getFightPlayerPose } = await vite.ssrLoadModule('/src/components/FallenCanvas/fightPlayerPose.ts');
const image = { complete: true, naturalWidth: 402, naturalHeight: 600 };

test('the shared fight pose keeps the held-weapon frame on the canvas body at all viewport sizes', () => {
  for (const [width, height] of [[390, 844], [768, 1024], [1280, 900]]) {
    const idle = getFightPlayerPose(width, height, image, 10_000, 0, 0);
    assert.equal(idle.lunge, 0);
    assert.equal(idle.rotation, 0);
    assert.equal(idle.position.x, idle.bounds.x);
    assert.equal(idle.position.y, idle.bounds.y);
    assert.equal(idle.originX, idle.bounds.x + idle.bounds.width / 2);
    assert.equal(idle.originY, idle.bounds.y + idle.bounds.height);

    const strike = getFightPlayerPose(width, height, image, 10_150, 10_000, 0);
    assert.notEqual(strike.lunge, 0);
    assert.notEqual(strike.rotation, 0);
    assert.notEqual(strike.position.x, strike.bounds.x, 'the weapon and clothing follow the lunge');
    assert.equal(strike.position.width, strike.bounds.width);
    assert.equal(strike.position.height, strike.bounds.height);

    const hit = getFightPlayerPose(width, height, image, 20_100, 10_000, 20_000);
    assert.equal(hit.hurtActive, true);
    assert.notEqual(hit.hurtShake, 0);
    assert.notEqual(hit.position.x, hit.bounds.x, 'the DOM layers share the canvas body hit shake');
  }
});

test('the live canvas layers use the shared fight pose and preserve breath on the home scene', async () => {
  const source = await (await import('node:fs/promises')).readFile('src/components/FallenCanvas/useCanvas.ts', 'utf8');
  const fight = await (await import('node:fs/promises')).readFile('src/components/FallenCanvas/drawBossFight.ts', 'utf8');
  assert.match(source, /getFightPlayerPose\(w, h, characterImage, performance\.now\(\), fightAnim\.playerAttackAt, fightAnim\.playerHitAt\)/);
  assert.match(source, /layerFrame\.style\.transformOrigin/);
  assert.match(source, /layerFrame\.style\.width = `\$\{overlayPosition\.width\}px`/);
  assert.match(source, /layerArtwork\.style\.left = `\$\{frame\.x\}px`/);
  assert.match(source, /layerArtwork\.style\.top = `\$\{frame\.y\}px`/);
  assert.match(source, /layerArtwork\.style\.width = `\$\{frame\.width\}px`/);
  assert.match(source, /layerArtwork\.style\.transformOrigin = `\$\{originX - frame\.x\}px \$\{originY - frame\.y\}px`/);
  assert.match(source, /layerArtwork\.style\.transform = layerTransform/);
  assert.match(source, /layerArtwork\.style\.filter = layerFilter/);
  assert.match(source, /scale\(\$\{1 \+ breath \* 0\.004\}, \$\{1 \+ breath \* 0\.009\}\)/);
  assert.match(source, /drawCharacter\(ctx, characterPosition, characterImage, appearanceColor, bodyParts, breath\)/);
  assert.match(fight, /art\?\.bodyParts \?\? \[\]/);
  assert.doesNotMatch(source, /heldWeaponImage|clothingImages|capImage|cuffImages/);
});
