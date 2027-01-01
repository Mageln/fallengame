import { TASKS, labels } from './tasks.ts';

export const MAX_ENERGY = 100;
export const TICK_MS = 5000;
export const level = (authority: number) => Math.floor(authority / 250);
export const initial = (now: number) => ({
  energy: 42, authority: 1250, spicki: 47, bullets: 32, gold: 0, zhetons: 0,
  completed: [] as number[], updated: now,
});
export type Player = ReturnType<typeof initial>;

export function restore(raw: string | null, now: number): Player {
  try {
    const data = JSON.parse(raw || 'null');
    const player = initial(now);
    for (const key of Object.keys(player) as (keyof Player)[]) {
      if (key !== 'completed') {
        if (!Number.isSafeInteger(data[key]) || data[key] < 0) return initial(now);
        player[key] = data[key];
      }
    }
    player.completed = TASKS.filter(t => Array.isArray(data.completed) && data.completed.includes(t.id)).map(t => t.id);
    return recover(player, now);
  } catch {
    return initial(now);
  }
}

export function recover(player: Player, now: number): Player {
  const ticks = Math.floor((now - player.updated) / TICK_MS);
  if (ticks === 0 && player.energy <= MAX_ENERGY) return player;
  const energy = Math.min(MAX_ENERGY, player.energy + Math.max(0, ticks));
  return { ...player, energy, updated: ticks < 0 || energy === MAX_ENERGY ? now : player.updated + ticks * TICK_MS };
}

export const trades = {
  energy: { pay: 'spicki', cost: 10, amount: 20 },
  spicki: { pay: 'gold', cost: 1, amount: 20 },
  bullets: { pay: 'gold', cost: 1, amount: 10 },
  gold: { pay: 'zhetons', cost: 1, amount: 3 },
  zhetons: { pay: 'bullets', cost: 20, amount: 1 },
} as const;
export type Trade = keyof typeof trades;

export function exchange(player: Player, key: Trade) {
  const { pay, cost, amount } = trades[key];
  if (player[pay] < cost) return { player, message: 'Не хватает ресурса «' + labels[pay] + '»' };
  const gain = key === 'energy' ? Math.min(MAX_ENERGY - player.energy, amount) : amount;
  if (gain <= 0) return { player, message: 'Энергия полная' };
  return {
    player: { ...player, [pay]: player[pay] - cost, [key]: player[key] + gain },
    message: labels[key] + ' +' + gain + ' · ' + labels[pay] + ' −' + cost,
  };
}

export function perform(player: Player, id: number, now: number) {
  const task = TASKS.find(t => t.id === id);
  if (!task || player.energy < task.cost) return { player, message: 'Не хватает энергии' };
  const next = {
    ...player,
    updated: player.energy === MAX_ENERGY ? now : player.updated,
    energy: player.energy - task.cost,
    [task.reward]: player[task.reward] + task.amount,
    completed: [...new Set([...player.completed, id])],
  };
  let message = task.name + ' · ' + labels[task.reward] + ' +' + task.amount;
  if (next.completed.length === TASKS.length) {
    next.completed = [];
    next.gold++;
    message += ' · Круг завершён! +1 золото';
  }
  if (level(next.authority) > level(player.authority)) {
    next.zhetons++;
    message += ' · Новый уровень! +1 жетон';
  }
  return { player: next, message };
}
