import { useEffect, useState } from 'react';
import { Panel } from '@vkontakte/vkui';
import { FallenCanvas } from '../components/FallenCanvas/FallenCanvas';
import { exchange, initial, perform, recover, restore, type Trade } from '../components/FallenCanvas/game';

export interface HomeProps { id: string }

const user = new URLSearchParams(location.search).get('vk_user_id') || 'guest';
const key = 'fallen:v1:' + user;

function load() {
  const now = Date.now();
  try {
    return restore(localStorage.getItem(key), now);
  } catch {
    return initial(now);
  }
}

export const Home = ({ id }: HomeProps) => {
  const [state, setState] = useState(() => ({ player: load(), message: '' }));
  const [saved, setSaved] = useState(true);

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(state.player));
      setSaved(true);
    } catch {
      setSaved(false);
    }
  }, [state.player]);

  useEffect(() => {
    const refresh = () => {
      const now = Date.now();
      setState(prev => {
        const player = recover(prev.player, now);
        return player === prev.player ? prev : { ...prev, player };
      });
    };
    const timer = window.setInterval(refresh, 1000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  function play(action: number | Trade) {
    const now = Date.now();
    setState(prev => {
      const player = recover(prev.player, now);
      return typeof action === 'number' ? perform(player, action, now) : exchange(player, action);
    });
  }

  return (
    <Panel id={id}>
      <FallenCanvas {...state} play={play} />
      {!saved && <p role="alert">Браузер не сохраняет прогресс.</p>}
    </Panel>
  );
};
