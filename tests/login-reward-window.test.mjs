import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { readFile } from 'node:fs/promises';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
after(() => vite.close());
const { GameContext } = await vite.ssrLoadModule('/src/game/GameContext.tsx');
const { LoginReward } = await vite.ssrLoadModule('/src/panels/LoginReward.tsx');
const { createInitialState } = await vite.ssrLoadModule('/src/game/initialState.ts');
const { hydrateState } = await vite.ssrLoadModule('/src/game/reducer.ts');
const { LOGIN_REWARDS } = await vite.ssrLoadModule('/src/game/loginRewards.ts');
const { BulletsIcon, SuppliesIcon, MatchesIcon, MedkitIcon, PistolIcon, LockedIcon } = await vite.ssrLoadModule('/src/components/RewardIcons.tsx');

// Вчерашняя дата: серия продолжается, если заходили вчера (иначе награда начинается с первого дня).
const yesterday = () => {
  const day = new Date();
  day.setDate(day.getDate() - 1);
  const pad = (value) => String(value).padStart(2, '0');
  return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
};

const render = (streak) => {
  const loginRewards = streak === 1 ? { lastClaimDate: null, streak: 0 } : { lastClaimDate: yesterday(), streak };
  const state = hydrateState({ ...createInitialState(), loginRewards });
  const value = { state, dispatch: () => {}, derived: {}, vkUser: null, isLoading: false, staffRole: 'player', serverMode: false };
  return renderToStaticMarkup(
    React.createElement(GameContext.Provider, { value }, React.createElement(LoginReward, { onClose: () => {} }))
  );
};

test('reward icons are vector svg with fixed viewBox, not emoji', async () => {
  for (const Icon of [BulletsIcon, SuppliesIcon, MatchesIcon, MedkitIcon, PistolIcon, LockedIcon]) {
    const html = renderToStaticMarkup(React.createElement(Icon, { size: 54 }));
    assert.match(html, /^<svg/);
    assert.match(html, /viewBox="0 0 48 48"/);
    assert.match(html, /aria-hidden="true"/);
    assert.match(html, /width="54" height="54"/);
  }
  assert.doesNotMatch(render(1), /📦|🎁/);
});

test('window is a centered modal dialog with a backdrop and one card per day', async () => {
  const html = render(3);
  assert.match(html, /role="dialog"/);
  assert.match(html, /aria-modal="true"/);
  assert.equal((html.match(/ДЕНЬ \d/g) ?? []).length, LOGIN_REWARDS.length);
  assert.match(html, /СЕГОДНЯ/);
  assert.match(html, /ЗАБРАТЬ НАГРАДУ/);

  const css = await readFile('src/style/LoginReward.module.scss', 'utf8');
  assert.match(css, /\.backdrop \{[^}]*place-items:\s*center/);
  assert.match(css, /\.panel \{[^}]*width:\s*min\(880px/);
  assert.match(css, /\.days \{[^}]*repeat\(7/);
  // Крупные иконки: карточка дня резервирует место под 54px иконку и не сжимается.
  assert.match(css, /\.day \{[^}]*min-height:\s*176px/);
  assert.match(css, /@media \(max-width: 430px\) \{\s*\.days \{ grid-template-columns: repeat\(2/);
});

test('future days stay locked, current day is highlighted, past days are marked claimed', async () => {
  const html = render(3);
  const cards = html.split('<article').slice(1);
  assert.equal(cards.length, LOGIN_REWARDS.length);
  const classes = cards.map((card) => card.match(/class="([^"]*)"/)?.[1] ?? '');
  // Первые два дня уже забраны, третий — сегодняшний, остальные закрыты.
  assert.ok(classes[0].includes('claimed') && !classes[0].includes('current'));
  assert.ok(classes[3].includes('current'));
  for (const lockedCard of cards.slice(4)) assert.ok(lockedCard.includes('locked'));
  assert.ok(html.includes('СЕГОДНЯ'));

  // Шесть дней подряд → открыт седьмой, остальные отмечены как полученные.
  const seventh = render(6);
  assert.equal((seventh.match(/aria-label="получено"/g) ?? []).length, 6);
  assert.match(seventh, /СЕГОДНЯ/);
});
