import { ResourceIcon } from '../components/ResourceIcon';
import { useEffect } from 'react';
import { useGame } from '../game/GameContext';
import { LOGIN_REWARDS, loginRewardStatus } from '../game/loginRewards';
import { BulletsIcon, SuppliesIcon, MatchesIcon, MedkitIcon, PistolIcon, LockedIcon } from '../components/RewardIcons';
import styles from '../style/LoginReward.module.scss';

// Награда дня: иконка крупная и по центру, ресурсы — строкой под ней.
const DayReward = ({ reward, day }: { reward: (typeof LOGIN_REWARDS)[number]; day: number }) => (
  <>
    <span className={styles.dayIcon} aria-hidden="true">
      {day === 7 ? <PistolIcon size={54} /> : <BulletsIcon size={54} />}
    </span>
    <span className={styles.dayList}>
      <span><BulletsIcon size={18} /> {reward.bullets}</span>
      {reward.gold > 0 && <span><SuppliesIcon size={18} /> {reward.gold}</span>}
      {reward.matches > 0 && <span><MatchesIcon size={18} /> {reward.matches}</span>}
      {reward.medkits > 0 && <span><MedkitIcon size={18} /> {reward.medkits}</span>}
      {day === 7 && <span className={styles.dayBonus}>+ ржавый пистолет</span>}
    </span>
  </>
);

export const LoginReward = ({ onClose }: { onClose: () => void }) => {
  const { state, dispatch } = useGame();
  const status = loginRewardStatus(state.loginRewards);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return <div className={styles.backdrop} role="presentation" onClick={onClose}>
    <section className={styles.panel} role="dialog" aria-modal="true" aria-labelledby="login-reward-title" onClick={(event) => event.stopPropagation()}>
      <header className={styles.header}>
        <span className={styles.lamp} aria-hidden="true" />
        <div>
          <small>РАЦИЯ · ПОСЫЛКА ВЫЖИВШЕМУ</small>
          <h2 id="login-reward-title">НАГРАДА ЗА ВХОД</h2>
        </div>
        <button type="button" aria-label="Закрыть награду за вход" onClick={onClose}>✕</button>
      </header>
      <p className={styles.intro}>{status.reset ? 'С возвращением! После перерыва серия начинается с первого дня.' : 'Заходите и забирайте награду каждый день. Пропустите день — серия начнётся заново.'}</p>
      <div className={styles.days}>{LOGIN_REWARDS.map((reward, index) => {
        const day = index + 1;
        const current = day === status.day;
        const claimed = status.available ? day < status.day : day <= status.day;
        const locked = !claimed && !current;
        return <article key={day} className={`${styles.day} ${current ? styles.current : ''} ${claimed ? styles.claimed : ''} ${locked ? styles.locked : ''}`}>
          <span className={styles.dayNumber}>ДЕНЬ {day}</span>
          {claimed
            ? <span className={styles.claimedMark} aria-label="получено">✓</span>
            : locked ? <span className={styles.dayIcon} aria-hidden="true"><LockedIcon size={46} /></span> : null}
          {!locked && <DayReward reward={reward} day={day} />}
          {current && <em className={styles.dayState}>{status.available ? 'СЕГОДНЯ' : 'ПОЛУЧЕНО'}</em>}
        </article>;
      })}</div>
      <div className={styles.actions}>
        <p>{status.available ? `День ${status.day} из 7 · после седьмого дня начнётся новая серия` : 'Сегодняшняя награда получена. Следующая — завтра.'}</p>
        <button type="button" data-tutorial-target="login-claim" disabled={!status.available} onClick={() => { dispatch({ type: 'CLAIM_LOGIN_REWARD' }); onClose(); }}>{status.available ? 'ЗАБРАТЬ НАГРАДУ' : 'ПОЛУЧЕНО ✓'}</button>
      </div>
      <small className={styles.hint}>Обновление в полночь по времени устройства. <ResourceIcon name="supplies" /> — игровые припасы.</small>
    </section>
  </div>;
};
