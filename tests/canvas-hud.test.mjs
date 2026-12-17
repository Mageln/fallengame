import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { createServer } from 'vite';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
after(() => vite.close());
const { CanvasHud } = await vite.ssrLoadModule('/src/components/FallenCanvas/CanvasHud.tsx');
const noop = () => {};
const props = {
  energy: 42, maxEnergy: 100, matches: 7, bullets: 15, supplies: 1200,
  premiumGold: 3, tokens: 8, level: 5, playerName: 'Выживший', avatarUrl: undefined,
  unreadNotifications: 2, icons: {}, lockedRoomsRemain: true,
  isBattleOpen: false, showHomeNavigation: true,
  onOpenProfile: noop, onTopUpEnergy: noop, onTopUpPremium: noop, onTopUpSupplies: noop,
  onTopUpBullets: noop, onTopUpMatches: noop, onTopUpTokens: noop,
  onOpenNotifications: noop, onOpenArena: noop, onOpenDistricts: noop, onOpenBosses: noop,
  onOpenCasino: noop, onOpenStore: noop, onOpenRoom: noop, onOpenClan: noop,
  onOpenFriends: noop, onOpenQuests: noop,
};

test('React HUD exposes accessible top-bar and navigation controls for tutorial targeting', () => {
  const html = renderToStaticMarkup(React.createElement(CanvasHud, props));
  for (const target of ['go_profile', 'resources', 'go_battle', 'go_district', 'go_boss', 'go_clan', 'friends', 'go_quests']) {
    assert.ok(html.includes(`data-tutorial-target="${target}"`), target);
  }
  for (const label of ['Пополнить: Энергия', 'Уведомления, непрочитанных: 2', 'Профиль игрока Выживший, уровень 5']) {
    assert.ok(html.includes(label), label);
  }
  assert.ok(html.includes('42/100'));
  assert.ok(html.includes('1\u00a0200'));
});

test('battle view suppresses home HUD while non-home overlays can keep only the top bar', () => {
  const battle = renderToStaticMarkup(React.createElement(CanvasHud, { ...props, isBattleOpen: true }));
  assert.doesNotMatch(battle, /data-tutorial-target=/);

  const overlay = renderToStaticMarkup(React.createElement(CanvasHud, { ...props, showHomeNavigation: false }));
  assert.match(overlay, /data-tutorial-target="go_profile"/);
  assert.match(overlay, /data-tutorial-target="resources"/);
  assert.doesNotMatch(overlay, /data-tutorial-target="go_battle"/);
  assert.doesNotMatch(overlay, /data-tutorial-target="go_clan"/);
});

test('side and bottom navigation buttons keep the delayed shake without a hover ring', async () => {
  const styles = await readFile(new URL('../src/style/PrisonCanvas/CanvasHud.module.scss', import.meta.url), 'utf8');
  const hoverRule = (selector) => {
    const start = styles.indexOf(selector);
    assert.notEqual(start, -1, `missing ${selector}`);
    const open = styles.indexOf('{', start);
    const close = styles.indexOf('}', open);
    return styles.slice(open + 1, close);
  };

  for (const selector of ['.actionButton:hover,', '.quickAction:hover,']) {
    const rule = hoverRule(selector);
    assert.match(rule, /animation: canvasButtonShake 150ms linear infinite 260ms/);
    assert.doesNotMatch(rule, /border-color:\s*rgba/);
  }
  assert.match(styles, /@keyframes canvasButtonShake/);
});

test('carousel controls retain the original bordered arrows and hover colors', async () => {
  const styles = await readFile(new URL('../src/style/PrisonCanvas/CanvasHud.module.scss', import.meta.url), 'utf8');
  const html = renderToStaticMarkup(React.createElement(CanvasHud, props));

  assert.match(html, /aria-label="Предыдущие разделы"/);
  assert.match(html, /aria-label="Следующие разделы"/);
  assert.match(styles, /\.carouselArrow\s*\{[^}]*border:\s*2px solid #8b6914/s);
  assert.match(styles, /\.arrowUp \.arrowIcon\s*\{[^}]*border-bottom:\s*13px solid currentColor/s);
  assert.match(styles, /\.arrowDown \.arrowIcon\s*\{[^}]*border-top:\s*13px solid currentColor/s);
  assert.match(styles, /\.carouselArrow:hover:not\(:disabled\),\s*\.carouselArrow:focus-visible:not\(:disabled\)\s*\{[^}]*border-color:\s*#ffd700/s);
});
