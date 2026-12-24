import { useEffect, useRef, useState } from 'react';
import type { GameIcons } from '../../hooks/useIcon';
import { tutorialCarouselOffset } from './tutorialTargets';
import styles from '../../style/PrisonCanvas/CanvasHud.module.scss';

const RIGHT_PANEL_ITEMS = [
  { id: 'go_battle', label: 'Арена', icon: 'arena', fallback: '⚔️' },
  { id: 'go_district', label: 'Районы', icon: 'raion', fallback: '🗺️' },
  { id: 'go_boss', label: 'Боссы', icon: 'boss', fallback: '☠️' },
  { id: 'go_kazino', label: 'Казино', icon: 'kazino', fallback: '🎰' },
  { id: 'go_cloth', label: 'Магазин', icon: 'cloth', fallback: '🛒' },
  { id: 'go_komnata', label: 'Комната', icon: 'komnata', fallback: '🏠' },
] as const;
const RIGHT_PANEL_VISIBLE = 3;
const RIGHT_PANEL_MAX_OFFSET = RIGHT_PANEL_ITEMS.length - RIGHT_PANEL_VISIBLE;

type HudRoot = HTMLDivElement & {
  revealTutorialButton?: (id: string) => void;
};

interface CanvasHudProps {
  energy: number;
  maxEnergy: number;
  matches: number;
  bullets: number;
  supplies: number;
  premiumGold: number;
  tokens: number;
  level: number;
  playerName: string;
  avatarUrl?: string;
  unreadNotifications: number;
  icons: GameIcons;
  lockedRoomsRemain: boolean;
  isBattleOpen: boolean;
  showHomeNavigation: boolean;
  onOpenProfile: () => void;
  onTopUpEnergy: () => void;
  onTopUpPremium: () => void;
  onTopUpSupplies: () => void;
  onTopUpBullets: () => void;
  onTopUpMatches: () => void;
  onTopUpTokens: () => void;
  onOpenNotifications: () => void;
  onOpenArena: () => void;
  onOpenDistricts: () => void;
  onOpenBosses: () => void;
  onOpenCasino: () => void;
  onOpenStore: () => void;
  onOpenRoom: () => void;
  onOpenClan: () => void;
  onOpenFriends: () => void;
  onOpenQuests: () => void;
}

const iconSource = (image: HTMLImageElement | null | undefined, fallback: string) => image?.src || fallback;
const formatValue = (value: number | string) => typeof value === 'number'
  ? new Intl.NumberFormat('ru-RU').format(value)
  : value;

export const CanvasHud = ({
  energy,
  maxEnergy,
  matches,
  bullets,
  supplies,
  premiumGold,
  tokens,
  level,
  playerName,
  avatarUrl,
  unreadNotifications,
  icons,
  lockedRoomsRemain,
  isBattleOpen,
  showHomeNavigation,
  onOpenProfile,
  onTopUpEnergy,
  onTopUpPremium,
  onTopUpSupplies,
  onTopUpBullets,
  onTopUpMatches,
  onTopUpTokens,
  onOpenNotifications,
  onOpenArena,
  onOpenDistricts,
  onOpenBosses,
  onOpenCasino,
  onOpenStore,
  onOpenRoom,
  onOpenClan,
  onOpenFriends,
  onOpenQuests,
}: CanvasHudProps) => {
  const rootRef = useRef<HudRoot>(null);
  const [carouselOffset, setCarouselOffset] = useState(0);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    root.revealTutorialButton = (id) => {
      const offset = tutorialCarouselOffset(id);
      if (offset !== undefined) setCarouselOffset(offset);
    };
    return () => { delete root.revealTutorialButton; };
  }, []);

  const resourceItems = [
    { id: 'energy', label: 'Энергия', value: `${energy}/${maxEnergy}`, icon: icons.energy, fallback: '/icon/resources/energy.png', color: '#d8d0c0', onAdd: onTopUpEnergy },
    { id: 'premium', label: 'Премиум-золото', value: premiumGold, icon: icons.premium, fallback: '/icon/resources/premium.png', color: '#e5c34c', onAdd: onTopUpPremium },
    { id: 'supplies', label: 'Припасы', value: supplies, icon: icons.gold, fallback: '/icon/resources/supplies.png', color: '#c9a227', onAdd: onTopUpSupplies },
    { id: 'bullets', label: 'Патроны', value: bullets, icon: icons.bullets, fallback: '/icon/resources/bullets.png', color: '#d8d0c0', onAdd: onTopUpBullets },
    { id: 'matches', label: 'Спички', value: matches, icon: icons.spicki, fallback: '/icon/resources/matches.png', color: '#d8d0c0', onAdd: onTopUpMatches },
    { id: 'tokens', label: 'Жетоны', value: tokens, icon: icons.zhetons, fallback: '/icon/resources/tokens.png', color: '#d8d0c0', onAdd: onTopUpTokens },
  ] as const;

  const visibleActions = RIGHT_PANEL_ITEMS.slice(carouselOffset, carouselOffset + RIGHT_PANEL_VISIBLE);
  const actionHandlers: Record<(typeof RIGHT_PANEL_ITEMS)[number]['id'], () => void> = {
    go_battle: onOpenArena,
    go_district: onOpenDistricts,
    go_boss: onOpenBosses,
    go_kazino: onOpenCasino,
    go_cloth: onOpenStore,
    go_komnata: onOpenRoom,
  };

  return (
    <div ref={rootRef} className={styles.hud} data-tutorial-hud="true">
      {!isBattleOpen && (
        <header className={styles.topBar} aria-label="Панель игрока">
          <button
            type="button"
            className={styles.profileButton}
            data-tutorial-target="go_profile"
            onClick={onOpenProfile}
            aria-label={`Профиль игрока ${playerName}, уровень ${level}`}
            title="Открыть профиль"
          >
            <span className={styles.avatarFrame}>
              <img className={styles.avatar} src={avatarUrl || iconSource(icons.personaz, '/icon/personaz.jpg')} alt="" />
            </span>
            <span className={styles.profileInfo}>
              <span className={styles.playerName}>{playerName || 'Игрок'}</span>
              <span className={styles.level}>LVL {level}</span>
              <span className={styles.profileMeter} aria-hidden="true"><i /></span>
            </span>
          </button>

          <div className={styles.resourceArea}>
            <button
              type="button"
              className={styles.notificationsButton}
              onClick={onOpenNotifications}
              aria-label={unreadNotifications > 0 ? `Уведомления, непрочитанных: ${unreadNotifications}` : 'Уведомления'}
              title="Уведомления"
            >
              <span aria-hidden="true">🔔</span>
              {unreadNotifications > 0 && <span className={styles.notificationBadge}>{unreadNotifications > 9 ? '9+' : unreadNotifications}</span>}
            </button>
            <div className={styles.resourceList} data-tutorial-target="resources" aria-label="Ресурсы игрока">
              {resourceItems.map((resource) => (
                <div className={styles.resourcePill} key={resource.id} title={`${resource.label}: ${formatValue(resource.value)}`} style={{ color: resource.color }}>
                  <img src={iconSource(resource.icon, resource.fallback)} alt="" aria-hidden="true" />
                  <span>{formatValue(resource.value)}</span>
                  <button type="button" onClick={resource.onAdd} aria-label={`Пополнить: ${resource.label}`} title={`Пополнить: ${resource.label}`}>+</button>
                </div>
              ))}
            </div>
          </div>
        </header>
      )}

      {!isBattleOpen && showHomeNavigation && (
        <>
          <nav className={styles.rightPanel} aria-label="Основная навигация">
            <button
              type="button"
              className={`${styles.carouselArrow} ${styles.arrowUp}`}
              aria-label="Предыдущие разделы"
              disabled={carouselOffset === 0}
              onClick={() => setCarouselOffset((offset) => Math.max(0, offset - 1))}
            >
              <span className={styles.arrowIcon} aria-hidden="true" />
            </button>
            <div className={styles.actionSlots}>
              {visibleActions.map((action) => {
                const icon = icons[action.icon];
                return (
                  <button
                    type="button"
                    className={styles.actionButton}
                    key={action.id}
                    data-tutorial-target={action.id}
                    onClick={actionHandlers[action.id]}
                    aria-label={action.label}
                    title={action.label}
                  >
                    {icon?.src
                      ? <img src={icon.src} alt="" draggable={false} />
                      : <span aria-hidden="true">{action.fallback}</span>}
                    {action.id === 'go_komnata' && lockedRoomsRemain && <span className={styles.lockBadge} aria-hidden="true">🔒</span>}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              className={`${styles.carouselArrow} ${styles.arrowDown}`}
              aria-label="Следующие разделы"
              disabled={carouselOffset >= RIGHT_PANEL_MAX_OFFSET}
              onClick={() => setCarouselOffset((offset) => Math.min(RIGHT_PANEL_MAX_OFFSET, offset + 1))}
            >
              <span className={styles.arrowIcon} aria-hidden="true" />
            </button>
          </nav>

          <nav className={styles.quickActions} aria-label="Быстрые действия">
            <button type="button" className={styles.quickAction} data-tutorial-target="go_clan" onClick={onOpenClan} aria-label="Клан" title="Клан">
              <img src={iconSource(icons.clan, '/icon/clans.png')} alt="" draggable={false} />
            </button>
            <button type="button" className={styles.quickAction} data-tutorial-target="friends" onClick={onOpenFriends} aria-label="Друзья" title="Друзья">
              <img src={iconSource(icons.friends, '/icon/friends.png')} alt="" draggable={false} />
            </button>
            <button type="button" className={styles.quickAction} data-tutorial-target="go_quests" onClick={onOpenQuests} aria-label="Задания" title="Задания">
              <img src={iconSource(icons.quest, '/icon/quest.png')} alt="" draggable={false} />
            </button>
          </nav>
        </>
      )}
    </div>
  );
};
