import { tutorialCarouselOffset } from './tutorialTargets';
import type { TutorialCanvas } from './tutorialTargets';
import { canvasButtonAtPoint } from './canvasCursor';
import { useRef, useEffect, useCallback } from 'react';
import type { BattleState } from '../../game/types';
import { GameIcons, Task } from './types';
import { drawBackground } from './drawBackground';
import { drawCharacter, getCharacterPosition, getCharacterVisibleBounds, getHeldWeaponPosition } from './drawCharacter';
import type { PartImage } from './drawCharacter';
import { getFightPlayerPose } from './fightPlayerPose';
import { fightAnim } from './fightAnimation';
import { updateParticles, drawParticles } from './particles';
import { drawUI, ButtonPosition, ProfileData, UIFlags, BossData, MapRaid, RIGHT_PANEL_MAX_OFFSET, HoverAnim, BOSS_VISIBLE } from './drawUI';

export const useCanvas = (
  backgroundImage: HTMLImageElement | null,
  characterImage: HTMLImageElement | null,
  icons: GameIcons,
  energy: number,
  maxEnergy: number,
  authority: number,
  spicki: number,
  bullets: number,
  gold: number = 0,
  zhetons: number = 0,
  tasks: Task[] = [],
  appearanceColor = '#d4a574',
  currentLocation: string = 'location1',
  carLevel: number = 1,
  level: number = 1,
  districtName: string = '',
  playerName: string = 'Игрок',
  avatarImage: HTMLImageElement | null = null,
  // Callbacks
  onProfileClick?: () => void,
  onBattleClick?: () => void,
  onBossModalClose?: () => void,
  onCloseMap?: () => void,
  onOpenBossModal?: () => void,
  onCloseProfile?: () => void,
  onBackToMain?: () => void,
  onGoDistrict?: () => void,
  // Колбэки кнопок "+" у ресурсов
  onRestoreEnergy?: () => void,
  onRestoreSpicki?: () => void,
  onRestoreBullets?: () => void,
  onRestoreGold?: () => void,
  onRestoreZhetons?: () => void,
  // Клик по рейду на карте (id рейда передаётся аргументом)
  onMapRaidClick?: (raidId: string) => void,
  // Атака босса из окна боссов (id босса)
  onBossAttack?: (bossId: string) => void,
  // Кнопки окна боя с боссом
  onFightAttack?: () => void,
  onFightLeave?: () => void,
  onFightTechnique?: () => void,
  onFightPower?: () => void,
  onFightCombo?: () => void,
  onFightBlock?: () => void,
  onFightEvade?: () => void,
  onFightHeal?: () => void,
  onFightGrenade?: () => void,
  // Нижняя панель (клан, инвентарь, квесты, крафт)
  onClanClick?: () => void,
  onInventoryClick?: () => void,
  onQuestsClick?: () => void,
  onCraftingClick?: () => void,
  onGoClan?: () => void,
  onGoInventory?: () => void,
  onGoQuests?: () => void,
  onGoCrafting?: () => void,
  onFriendsClick?: () => void,
  onRoomsClick?: () => void,
  // State
  showProfile: boolean = false,
  showBossModal: boolean = false,
  showMap: boolean = false,
  profileData: ProfileData | null = null,
  bosses: BossData[] = [],
  battle: BattleState | null = null,
  medkits: number = 0,
  grenades: number = 0,
  mapRaids: MapRaid[] = [],
  mapImage: HTMLImageElement | null = null,
  topBarImage: HTMLImageElement | null = null,
  bossImage: HTMLImageElement | null = null,
  mapMessage: string = '',
  unreadNotifications: number = 0,
  onNotificationsClick?: () => void,
  showRoomModal: boolean = false,
  unlockedRooms: string[] = [],
  onOpenRoomModal?: () => void,
  onSelectRoom?: (roomId: string) => void,
  lockedRoomsRemain: boolean = false,
  premiumGold: number = 0,
  onDonationClick?: () => void,
  onGoCloth?: () => void,
  onGoKazino?: () => void,
  bodyParts: PartImage[] = []
) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const characterLayersRef = useRef<HTMLDivElement>(null);
  const characterFrameRef = useRef<HTMLDivElement>(null);
  const characterArtworkRef = useRef<HTMLDivElement>(null);
  const hoveredRef = useRef({ x: 0, y: 0 });
  const buttonPositionsRef = useRef<ButtonPosition[]>([]);
  const needsRenderRef = useRef(true);
  const carouselOffsetRef = useRef(0);
  const bossScrollRef = useRef(0);
  const renderRef = useRef<() => void>(() => {});

  // Анимация наведения на иконки: плавное увеличение + тряска при удержании курсора
  const hoverAnimRef = useRef<HoverAnim>({ id: null, scale: 1, shakeX: 0, shakeY: 0, rot: 0 });
  const hoverTargetRef = useRef<string | null>(null);
  const stillSinceRef = useRef(0);
  const shakeLevelRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  // Кроссфейд фона: предыдущее/текущее изображение и момент начала перехода.
  const bgRef = useRef<{ current: HTMLImageElement | null; prev: HTMLImageElement | null; start: number }>({
    current: backgroundImage,
    prev: null,
    start: 0,
  });

  // Refs для callback'ов чтобы не менять зависимости
  const callbacksRef = useRef<Record<string, ((...args: any[]) => any) | undefined>>({
    onProfileClick,
    onBattleClick,
    onBossModalClose,
    onCloseMap,
    onOpenBossModal,
    onCloseProfile,
    onBackToMain,
    onGoDistrict,
    onRestoreEnergy,
    onRestoreSpicki,
    onRestoreBullets,
    onRestoreGold,
    onRestoreZhetons,
    onMapRaidClick,
    onBossAttack,
    onFightAttack,
    onFightLeave,
    onFightTechnique,
    onFightPower,
    onFightCombo,
    onFightBlock,
    onFightEvade,
    onFightHeal,
    onFightGrenade,
    onOpenRoomModal,
    onSelectRoom,
    onClanClick,
    onInventoryClick,
    onQuestsClick,
    onCraftingClick,
    onGoClan,
    onGoInventory,
    onGoQuests,
    onGoCrafting,
    onFriendsClick,
    onRoomsClick,
    onNotificationsClick,
    onDonationClick,
    onGoCloth,
    onGoKazino,
  });

  // Обновляем ref callback'ов при каждом изменении
  useEffect(() => {
    callbacksRef.current = {
      onProfileClick,
      onBattleClick,
      onBossModalClose,
      onCloseMap,
      onOpenBossModal,
      onCloseProfile,
      onBackToMain,
      onGoDistrict,
      onRestoreEnergy,
      onRestoreSpicki,
      onRestoreBullets,
      onRestoreGold,
      onRestoreZhetons,
        onMapRaidClick,
      onBossAttack,
      onFightAttack,
      onFightLeave,
      onFightTechnique,
      onFightPower,
      onFightCombo,
      onFightBlock,
      onFightEvade,
      onFightHeal,
      onFightGrenade,
      onOpenRoomModal,
      onSelectRoom,
      onClanClick,
      onInventoryClick,
      onQuestsClick,
      onCraftingClick,
      onGoClan,
      onGoInventory,
      onGoQuests,
      onGoCrafting,
      onFriendsClick,
      onRoomsClick,
      onNotificationsClick,
      onDonationClick,
      onGoCloth,
      onGoKazino,
    };
  }, [
    onProfileClick, onBattleClick, onBossModalClose, onCloseMap,
    onOpenBossModal, onCloseProfile, onBackToMain, onGoDistrict,
    onRestoreEnergy, onRestoreSpicki, onRestoreBullets, onRestoreGold, onRestoreZhetons,
    onMapRaidClick, onBossAttack, onFightAttack, onFightLeave,
    onFightTechnique, onFightPower, onFightCombo, onFightBlock, onFightEvade,
    onFightHeal, onFightGrenade, onOpenRoomModal, onSelectRoom,
    onClanClick, onInventoryClick, onQuestsClick, onCraftingClick,
    onGoClan, onGoInventory, onGoQuests, onGoCrafting, onFriendsClick, onRoomsClick,
    onNotificationsClick, onDonationClick, onGoCloth, onGoKazino
  ]);

  const render = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    
    const dpr = window.devicePixelRatio || 1;
    const displayWidth = canvas.clientWidth;
    const displayHeight = canvas.clientHeight;
    
    const pixelWidth = Math.round(displayWidth * dpr);
    const pixelHeight = Math.round(displayHeight * dpr);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const w = displayWidth;
    const h = displayHeight;

    ctx.clearRect(0, 0, w, h);

    const bgState = bgRef.current;
    const bgTransition = bgState.start > 0 ? Math.min(1, (performance.now() - bgState.start) / 400) : 1;
    drawBackground(ctx, w, h, backgroundImage, bgState.prev, bgTransition);
    const imageReady = Boolean(characterImage && characterImage.complete && characterImage.naturalWidth > 0 && characterImage.naturalHeight > 0);
    const bounds = imageReady ? getCharacterVisibleBounds(characterImage) : null;
    const characterBounds = getCharacterVisibleBounds(characterImage);
    const characterPosition = getCharacterPosition(w, h, bounds ? bounds.w / bounds.h : undefined);
    // На главном экране персонаж дышит: плавно поднимается и опускается torso целиком.
    const homeVisible = !battle && !showMap && !showProfile && !showBossModal && !showRoomModal;
    const reducedMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const breath = homeVisible && !reducedMotion ? Math.sin(performance.now() / 620) : 0;
    // Canvas отвечает только за базовое тело; одежда, кепка, оружие и манжета — синхронные DOM-слои.
    drawCharacter(ctx, characterPosition, characterImage, appearanceColor, bodyParts, breath);

    updateParticles();
    drawParticles(ctx);

    const flags: UIFlags = {
      showProfile, showBossModal, showMap, showRoomModal, currentLocation, unlockedRooms,
      battle, battleResources: { medkits, grenades },
      domTopBar: true,
      domHomeControls: true,
    };

    const buttons = drawUI(
      ctx, w, h,
      { energy, maxEnergy, spicki, bullets, gold, premiumGold, zhetons, level, carLevel, districtName, authority, playerName, avatarImage, unreadNotifications },
      profileData,
      flags,
      {
        energy: icons.energy || null,
        premium: icons.premium || null,
        personaz: icons.personaz || null,
        boss: icons.boss || null,
        clans: icons.clans || null,
        arena: icons.arena || null,
        spicki: icons.spicki || null,
        bullets: icons.bullets || null,
        gold: icons.gold || null,
        zhetons: icons.zhetons || null,
        plus: icons.plus || null,
        cloth: icons.cloth || null,
        komnata: icons.komnata || null,
        kazino: icons.kazino || null,
        raion: icons.raion || null,
        friends: icons.friends || null,
        quest: icons.quest || null,
        clan: icons.clan || null,
        fonIconBoss: icons.fonIconBoss || null,
        fonLoot: icons.fonLoot || null,
        fonWinnera: icons.fonWinnera || null,
      },
      carouselOffsetRef.current,
      hoveredRef.current.x,
      hoveredRef.current.y,
      bosses,
      characterImage,
      appearanceColor,
      flags.showMap ? mapRaids : [],
      mapImage,
      topBarImage,
      hoverAnimRef.current,
      bossScrollRef.current,
      bossImage,
      mapMessage,
      lockedRoomsRemain,
      { characterImage, bodyParts, appearanceColor }
    );

    // Обновляем компактную рамку и полноразмерный DOM-арт после drawUI:
    // fightAnim уже синхронизирован тем же рендером, поэтому слои повторяют
    // выпад и реакцию тела на попадание, а overflow арта не раздувает рамку.
    const layerRoot = characterLayersRef.current;
    const layerFrame = characterFrameRef.current;
    const layerArtwork = characterArtworkRef.current;
    if (layerRoot && layerFrame && layerArtwork) {
      const layersVisible = Boolean(battle) || !(showMap || showProfile || showBossModal || showRoomModal);
      layerRoot.style.display = layersVisible ? 'block' : 'none';
      if (layersVisible) {
        const pose = battle
          ? getFightPlayerPose(w, h, characterImage, performance.now(), fightAnim.playerAttackAt, fightAnim.playerHitAt)
          : null;
        const overlayPosition = pose?.position ?? characterPosition;
        const frame = getHeldWeaponPosition(overlayPosition, characterBounds, 402, 600);
        const originX = pose?.originX ?? characterPosition.x + characterPosition.width / 2;
        const originY = pose?.originY ?? characterPosition.y + characterPosition.height;
        // The outer frame follows the visible body bounds; its artwork child
        // extends to the full 402×600 coordinates needed by transparent layers.
        layerFrame.style.left = `${overlayPosition.x}px`;
        layerFrame.style.top = `${overlayPosition.y}px`;
        layerFrame.style.width = `${overlayPosition.width}px`;
        layerFrame.style.height = `${overlayPosition.height}px`;
        layerArtwork.style.left = `${frame.x}px`;
        layerArtwork.style.top = `${frame.y}px`;
        layerArtwork.style.width = `${frame.width}px`;
        layerArtwork.style.height = `${frame.height}px`;
        const layerTransform = pose
          ? `rotate(${pose.rotation}rad)`
          : breath
            ? `scale(${1 + breath * 0.004}, ${1 + breath * 0.009})`
            : 'none';
        const layerFilter = pose?.hurtActive ? 'brightness(1.35) saturate(1.6)' : 'none';
        layerFrame.style.transformOrigin = `${originX - overlayPosition.x}px ${originY - overlayPosition.y}px`;
        layerFrame.style.transform = layerTransform;
        layerFrame.style.filter = layerFilter;
        // Artwork is a sibling so the selected frame stays body-sized even though
        // transparent sprite margins and held weapons overflow the body's bounds.
        layerArtwork.style.transformOrigin = `${originX - frame.x}px ${originY - frame.y}px`;
        layerArtwork.style.transform = layerTransform;
        layerArtwork.style.filter = layerFilter;
      }
    }

    buttonPositionsRef.current = buttons;
    const canvasCursor = canvasButtonAtPoint(buttons, hoveredRef.current.x, hoveredRef.current.y) ? 'pointer' : 'default';
    if (canvas.style.cursor !== canvasCursor) canvas.style.cursor = canvasCursor;
    const guideCanvas = canvas as TutorialCanvas;
    guideCanvas.tutorialButtons = buttons;
    guideCanvas.revealTutorialButton = (id) => {
      const offset = tutorialCarouselOffset(id);
      if (offset !== undefined && carouselOffsetRef.current !== offset) {
        carouselOffsetRef.current = offset;
        renderRef.current();
      }
    };
    needsRenderRef.current = false;
  }, [backgroundImage, characterImage, bodyParts, icons, energy, maxEnergy, authority, spicki, bullets, gold, premiumGold, zhetons, tasks, appearanceColor, currentLocation, carLevel, level, districtName, playerName, avatarImage, showProfile, showBossModal, showMap, showRoomModal, unlockedRooms, battle, profileData, bosses, medkits, grenades, mapRaids, mapImage, topBarImage, bossImage, mapMessage, unreadNotifications, lockedRoomsRemain]);

  // Всегда актуальная версия render для обработчика кликов
  renderRef.current = render;

  // Кроссфейд фона при смене комнаты/скина (0.4 с).
  useEffect(() => {
    const bg = bgRef.current;
    if (bg.current === backgroundImage) return;
    bg.prev = bg.current;
    bg.current = backgroundImage;
    bg.start = performance.now();

    let raf = 0;
    const tick = () => {
      renderRef.current();
      if (performance.now() - bg.start < 400) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [backgroundImage]);

  // === Цикл анимации наведения (плавное увеличение + тряска при удержании) ===
  const HOVER_SCALE = 1.14;
  const HOLD_BEFORE_SHAKE_MS = 260;
  const SHAKE_FREQ = 42;
  const SHAKE_AMP = 2.6;

  const stopAnimLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const startAnimLoop = useCallback(() => {
    if (rafRef.current !== null) return;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(50, now - last);
      last = now;

      const anim = hoverAnimRef.current;
      const target = hoverTargetRef.current;
      const hovering = target !== null;

      // Прогресс появления/исчезновения эффекта (0..1)
      const speed = hovering ? dt / 130 : dt / 160;
      const prev = anim.scale;
      const goal = hovering ? HOVER_SCALE : 1;
      const step = (HOVER_SCALE - 1) * speed;
      let next = prev;
      if (prev < goal) next = Math.min(goal, prev + step);
      else if (prev > goal) next = Math.max(goal, prev - step);
      anim.scale = next;

      // Тряска включается, если курсор перестал двигаться поверх иконки
      const heldLong = hovering && now - stillSinceRef.current > HOLD_BEFORE_SHAKE_MS;
      const shakeGoal = heldLong ? 1 : 0;
      const shakeStep = dt / (heldLong ? 160 : 90);
      shakeLevelRef.current = shakeGoal > shakeLevelRef.current
        ? Math.min(shakeGoal, shakeLevelRef.current + shakeStep)
        : Math.max(shakeGoal, shakeLevelRef.current - shakeStep);
      const shake = shakeLevelRef.current;

      const t = now / 1000;
      const norm = (anim.scale - 1) / (HOVER_SCALE - 1);
      // Держим последнюю наведённую иконку, пока она не "сдуется" обратно
      if (target) anim.id = target;
      if (shake > 0.001) {
        const amp = SHAKE_AMP * shake * (0.5 + norm * 0.5);
        anim.shakeX = Math.sin(t * SHAKE_FREQ) * amp;
        anim.shakeY = Math.cos(t * SHAKE_FREQ * 1.37) * amp * 0.7;
        anim.rot = Math.sin(t * SHAKE_FREQ * 0.9) * 0.05 * shake;
      } else {
        anim.shakeX = 0;
        anim.shakeY = 0;
        anim.rot = 0;
      }

      renderRef.current();

      const animating = anim.scale !== 1 || shake > 0.001;
      if (animating) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        anim.id = null;
        rafRef.current = null;
        renderRef.current();
      }
    };

    rafRef.current = requestAnimationFrame(tick);
  }, []);

  useEffect(() => stopAnimLoop, [stopAnimLoop]);

  // Дыхание персонажа на главном экране: канвас в покое статичен, поэтому
  // перерисовываем его циклично, пока открыт главный экран (в скрытой вкладке — пауза).
  useEffect(() => {
    if (battle || showMap || showProfile || showBossModal || showRoomModal || !characterImage) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    let frame = 0;
    let previous = 0;
    const tick = (now: number) => {
      if (!document.hidden && now - previous >= 33) { previous = now; renderRef.current(); }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [battle, showMap, showProfile, showBossModal, showRoomModal, characterImage]);

  // Любое изменение боссов (например, обновилось HP) требует нового кадра
  useEffect(() => {
    needsRenderRef.current = true;
  }, [bosses]);

  // Окно боя анимируется по времени (покачивание, вспышки) — рисуем кадры постоянно.
  // В скрытой вкладке не рисуем: экономим батарею, кадр подхватится при возврате.
  useEffect(() => {
    if (!battle) return;
    let raf = 0;
    const tick = () => {
      if (!document.hidden) renderRef.current();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [battle]);

  // Карта районов: пока есть идущие рейды, обновляем кадры — на маркерах идёт обратный отсчёт.
  // Обратный отсчёт обновляется раз в секунду, 60 fps не нужен — троттлим до ~30 fps.
  useEffect(() => {
    if (!showMap) return;
    if (!mapRaids.some((raid) => raid.isRunning)) return;
    let raf = 0;
    let last = 0;
    const tick = (now: number) => {
      if (!document.hidden && now - last >= 33) { last = now; renderRef.current(); }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [showMap, mapRaids]);

  // Base-body changes redraw the canvas; equipment-only changes stay in DOM.
  useEffect(() => { needsRenderRef.current = true; }, [bodyParts]);

  // Рендер когда нужно
  useEffect(() => {
    render();
  }, [render]);

  // Ресайз
  useEffect(() => {
    const handleResize = () => {
      needsRenderRef.current = true;
      renderRef.current();
    };
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleResize) : null;
    if (canvasRef.current) observer?.observe(canvasRef.current);
    window.addEventListener('resize', handleResize);
    return () => { observer?.disconnect(); window.removeEventListener('resize', handleResize); };
  }, []);

  const handleCanvasClick = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const buttons = buttonPositionsRef.current;
    const cb = callbacksRef.current;

    for (const btn of buttons) {
      if (x > btn.x && x < btn.x + btn.width && y > btn.y && y < btn.y + btn.height) {
        // Все кнопки "Назад" / "Закрыть" возвращают на главную страницу
        if (btn.id === 'close_profile') { cb.onBackToMain?.(); return; }
        if (btn.id === 'close_boss_modal') { cb.onBackToMain?.(); return; }
        if (btn.id === 'back_to_main') {
          cb.onBackToMain?.();
          return;
        }
        if (btn.id === 'go_battle') { cb.onBattleClick?.(); return; }
        if (btn.id === 'go_boss') { cb.onOpenBossModal?.(); return; }
        // Окно боя с боссом: действия из сетки кнопок (3-й этап)
        if (btn.id === 'fight_attack') { cb.onFightAttack?.(); return; }
        if (btn.id === 'fight_technique') { cb.onFightTechnique?.(); return; }
        if (btn.id === 'fight_power') { cb.onFightPower?.(); return; }
        if (btn.id === 'fight_combo') { cb.onFightCombo?.(); return; }
        if (btn.id === 'fight_block') { cb.onFightBlock?.(); return; }
        if (btn.id === 'fight_evade') { cb.onFightEvade?.(); return; }
        if (btn.id === 'fight_heal') { cb.onFightHeal?.(); return; }
        if (btn.id === 'fight_grenade') { cb.onFightGrenade?.(); return; }
        if (btn.id === 'fight_leave') { cb.onFightLeave?.(); return; }
        // Атака по конкретному боссу в окне боссов: уменьшаем его HP
        if (btn.id.startsWith('attack_boss_')) {
          cb.onBossAttack?.(btn.id.slice('attack_boss_'.length));
          return;
        }
        if (btn.id.startsWith('boss_fight_')) {
          cb.onBossAttack?.(btn.id.slice('boss_fight_'.length));
          return;
        }
        if (btn.id.startsWith('solo_boss_')) {
          cb.onBossAttack?.(btn.id.slice('solo_boss_'.length));
          return;
        }
        if (btn.id === 'go_profile') { cb.onProfileClick?.(); return; }
        if (btn.id === 'restore_spicki') { cb.onRestoreSpicki?.(); return; }
        if (btn.id === 'restore_bullets') { cb.onRestoreBullets?.(); return; }
        if (btn.id === 'restore_gold') { cb.onRestoreGold?.(); return; }
        if (btn.id === 'restore_zhetons') { cb.onRestoreZhetons?.(); return; }
        if (btn.id === 'restore_energy') { cb.onRestoreEnergy?.(); return; }
        if (btn.id === 'notifications') { cb.onNotificationsClick?.(); return; }
        if (btn.id === 'open_donation_shop') { cb.onDonationClick?.(); return; }
        if (btn.id === 'carousel_up' || btn.id === 'carousel_down') {
          carouselOffsetRef.current = btn.id === 'carousel_up'
            ? Math.max(0, carouselOffsetRef.current - 1)
            : Math.min(RIGHT_PANEL_MAX_OFFSET, carouselOffsetRef.current + 1);
          needsRenderRef.current = true;
          renderRef.current();
          return;
        }
        if (btn.id === 'go_workshop') { cb.onWorkshopClick?.(); return; }
        if (btn.id === 'go_raid') { cb.onRaidClick?.(); return; }
        // Клик по рейду на карте районов
        if (btn.id.startsWith('raid_')) { cb.onMapRaidClick?.(btn.id.slice('raid_'.length)); return; }
        if (btn.id === 'go_clan') { (cb.onClanClick ?? cb.onGoClan)?.(); return; }
        if (btn.id === 'go_inventory') { (cb.onInventoryClick ?? cb.onGoInventory)?.(); return; }
        if (btn.id === 'go_quests') { (cb.onQuestsClick ?? cb.onGoQuests)?.(); return; }
        if (btn.id === 'go_crafting') { (cb.onCraftingClick ?? cb.onGoCrafting)?.(); return; }
        if (btn.id === 'friends') { cb.onFriendsClick?.(); return; }
        if (btn.id === 'rooms') { cb.onRoomsClick?.(); return; }
        if (btn.id === 'go_district') { cb.onGoDistrict?.(); return; }
        if (btn.id === 'go_cloth') { cb.onGoCloth?.(); return; }
        if (btn.id === 'go_komnata') { cb.onOpenRoomModal?.(); return; }
        // Экран убежища: все действия маршрутизируем в один обработчик.
        if (
          btn.id.startsWith('shelter_') ||
          btn.id.startsWith('room_select_') ||
          btn.id.startsWith('room_locked_') ||
          btn.id.startsWith('shop_buy_') ||
          btn.id.startsWith('skins_') ||
          btn.id.startsWith('hint_') ||
          btn.id.startsWith('topup_') ||
          btn.id.startsWith('confirm_')
        ) {
          cb.onShelterAction?.(btn.id);
          return;
        }
        if (btn.id === 'go_kazino') { cb.onGoKazino?.(); return; }
        if (btn.id === 'lottery') { cb.onLotteryClick?.(); return; }
        if (btn.id === 'claim_daily') { cb.onDailyGoldClick?.(); return; }
        return;
      }
    }
  }, []);

  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const newX = e.clientX - rect.left;
    const newY = e.clientY - rect.top;

    const prev = hoveredRef.current;
    if (prev.x !== newX || prev.y !== newY) {
      hoveredRef.current = { x: newX, y: newY };

      // Курсор двигается — сбрасываем таймер "удержания" для тряски
      stillSinceRef.current = performance.now();

      // Курсор становится указателем только над реальной кнопкой Canvas.
      const hit = canvasButtonAtPoint(buttonPositionsRef.current, newX, newY);
      const cursor = hit ? 'pointer' : 'default';
      if (canvas.style.cursor !== cursor) canvas.style.cursor = cursor;
      const id = hit ? hit.id : null;
      if (id !== hoverTargetRef.current) {
        hoverTargetRef.current = id;
        // Запускаем цикл и при уходе курсора — нужен кадр на "сдувание"
        startAnimLoop();
      }

      if (!needsRenderRef.current) {
        needsRenderRef.current = true;
        render();
      }
    }
  }, [render, startAnimLoop]);

  const handleMouseLeave = useCallback(() => {
    hoveredRef.current = { x: 0, y: 0 };
    hoverTargetRef.current = null;
    if (canvasRef.current) canvasRef.current.style.cursor = 'default';
    startAnimLoop();
  }, [startAnimLoop]);

  // Прокрутка списка боссов колесом мыши (по BOSS_VISIBLE за шаг)
  const handleWheel = useCallback((e: React.WheelEvent<HTMLCanvasElement>) => {
    if (!showBossModal) return;
    const maxOffset = Math.max(0, bosses.length - BOSS_VISIBLE);
    if (maxOffset <= 0) return;

    const next = Math.min(maxOffset, Math.max(0, bossScrollRef.current + (e.deltaY > 0 ? BOSS_VISIBLE : -BOSS_VISIBLE)));
    if (next !== bossScrollRef.current) {
      bossScrollRef.current = next;
      renderRef.current();
    }
  }, [showBossModal, bosses.length]);

  // При закрытии модалки сбрасываем прокрутку
  useEffect(() => {
    if (!showBossModal) bossScrollRef.current = 0;
  }, [showBossModal]);

  return {
    canvasRef,
    characterLayersRef,
    characterFrameRef,
    characterArtworkRef,
    handleCanvasClick,
    handleMouseMove,
    handleMouseLeave,
    handleWheel,
  };
};
