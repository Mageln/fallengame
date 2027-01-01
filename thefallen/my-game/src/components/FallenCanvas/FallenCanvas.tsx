import { useState } from 'react';
import styles from '../../style/PrisonCanvas/PrisonCanvas.module.scss';
import { useCanvas } from './useCanvas';
import { CANVAS_CONFIG } from './types';
import { TASKS, labels } from './tasks';
import { level, MAX_ENERGY, trades, type Player, type Trade } from './game';

interface Props {
  player: Player;
  message: string;
  play: (action: number | Trade) => void;
}

const resources: Trade[] = ['energy', 'spicki', 'bullets', 'gold', 'zhetons'];

export function FallenCanvas({ player, message, play }: Props) {
  const ref = useCanvas();
  const [selected, select] = useState<Trade | null>(null);
  const rank = level(player.authority);
  const trade = selected && trades[selected];
  const gain = trade && selected === 'energy' ? Math.min(MAX_ENERGY - player.energy, trade.amount) : trade?.amount;

  return (
    <main className={styles.game}>
      <header>
        <strong>Чекист · Ур. {rank}</strong>
        <span>Авторитет {player.authority} / {(rank + 1) * 250}</span>
      </header>
      <progress aria-label="До нового уровня" value={player.authority % 250} max={250} />
      <div className={styles.stock}>
        {resources.map(key => (
          <button key={key} aria-pressed={selected === key} onClick={() => select(selected === key ? null : key)}>
            <img src={import.meta.env.BASE_URL + 'icon/' + (key === 'zhetons' ? 'zheton' : key) + '.png'} alt="" />
            <small>{labels[key]}</small>
            <b>{player[key]}{key === 'energy' && '/' + MAX_ENERGY} ＋</b>
          </button>
        ))}
      </div>
      {selected && trade && (
        <div className={styles.trade}>
          <span>{gain ? trade.cost + ' (' + labels[trade.pay] + ') → +' + gain + ' (' + labels[selected] + ')' : 'Энергия полная'}</span>
          <button disabled={!gain || player[trade.pay] < trade.cost} onClick={() => { play(selected); select(null); }}>
            {player[trade.pay] < trade.cost ? 'Не хватает' : 'Обменять'}
          </button>
          <button aria-label="Закрыть" onClick={() => select(null)}>×</button>
        </div>
      )}
      <canvas ref={ref} width={CANVAS_CONFIG.WIDTH} height={CANVAS_CONFIG.HEIGHT} aria-label="Чекист в камере" />
      <section>
        <header><strong>Задания · {player.completed.length}/{TASKS.length}</strong><span>За полный круг +1 золото</span></header>
        <p role="status">{message || 'Выполни каждое задание хотя бы один раз.'}</p>
        <div className={styles.tasks}>
          {TASKS.map(task => (
            <button key={task.id} disabled={player.energy < task.cost} onClick={() => play(task.id)}>
              <span>{player.completed.includes(task.id) ? '✓ ' : ''}{task.name}</span>
              <b>⚡ −{task.cost}</b>
              <small>+{task.amount} · {labels[task.reward]}</small>
            </button>
          ))}
        </div>
        <footer>+1 энергии за 5 сек. · За уровень +1 жетон · Нажми на ресурс для обмена</footer>
      </section>
    </main>
  );
}
