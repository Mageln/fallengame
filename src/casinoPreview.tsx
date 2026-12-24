import { createRoot } from 'react-dom/client';
import { GameContext } from './game/GameContext';
import { createInitialState } from './game/initialState';
import { CasinoModal } from './panels/Casino';

const state = createInitialState();
state.casino = { chips: 42, points: 23, lastSafeDate: null, owned: ['radio'], equipped: 'radio', result: '', reels: ['📻', '🔫', '🧟'], plays: 3 };

createRoot(document.getElementById('root')!).render(
  <GameContext.Provider value={{ state, dispatch: () => {}, derived: {} as never, vkUser: null, isLoading: false, staffRole: 'player', serverMode: false }}>
    <CasinoModal onClose={() => {}} />
  </GameContext.Provider>
);
