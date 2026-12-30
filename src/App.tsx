import React, { useEffect, useLayoutEffect, useRef, useState, useCallback } from 'react';
import type { GameState, LevelUpChoice, AbilityType, ChestReward } from './game/types';
import { EVOLUTIONS } from './game/progression';
import { getEvolutionName } from './game/evolutions';
import { getAbilityInfo } from './game/abilityInfo';
import { resumeAudio, setSfxVolume, setMusicVolume, setPlatformMuted, setUserMuted, loadCustomMusic, hasCustomMusic, startBackgroundMusic, stopBackgroundMusic, setAudioPaused } from './game/audio';
import { t, Language, languageNames } from './game/i18n';
import { plFromEn } from './game/pl';
import { bulkBuy, bulkPrice, loadStore, saveStore, GameStore, upgradeAbilityAttack, getAbilityAttackBonus, getStatLevel, getStatMaxLevel, DiamondUpgradeType, CoinUpgradeType, createUserProfile, saveUserProfile, type UpgradeStat } from './game/store';
import { shipBonusText } from './game/ships';
import { flushStorage, STORAGE_LATE_EVENT } from './game/storage';
import { choiceKeysBlocked } from './game/keys';
import { creditRun, OPEN_RUN_EVERY_MS, recordRun, recoverRun, runScore, type RunRecord } from './game/openRun';
import { playgama } from './game/playgame';
import { trackRunStart, trackFrame, trackRunEnd, trackClosedRun, trackTutorial, trackPerfFrame } from './game/telemetry';
import { getLoginRewardsState, hasUnclaimedReward } from './game/loginRewards';
import { AbilityIcon } from './components/abilityIcon';
import { Avatar, DEFAULT_AVATAR } from './components/avatar';
import { ShipIcon } from './components/shipIcon';
import { checkAndCompleteAchievements } from './game/achievementChecker';
import { recordRunForDailyChallenges, countClaimable } from './game/dailyChallenges';
import { autopilotDir, autopilotChoice } from './game/autopilot';
import { SHIPS, PACKS, grantPack, AD_REWARDS, DIAMOND_EXCHANGE, ACTIVE_ABILITIES, PASSIVE_ABILITIES, CHRISTMAS_PACK_DIAMOND_VERSION } from './ui/catalog';
import { isChristmasEventActive, msUntilChristmasEnd, CHRISTMAS_PACK_DIAMONDS, CHRISTMAS_FIRST_WIN_REWARD, CHRISTMAS_BOSSES } from './game/christmas';
import type { Pack } from './ui/catalog';
import { L, packTitle, clean, isWeakDevice, formatTime, Currency, SoundButton, TopBar, Toggle } from './ui/common';
import { SettingsScreen } from './ui/SettingsScreen';
import { SectorPlanet, SectorScreen, sectorColor } from './ui/SectorScreen';
import { RunAdvice } from './ui/RunAdvice';
import { SECTOR_COUNT, sectorName, sectorUnlocked } from './game/sectors';
import { assetName } from './game/assetNames';
import { homeBanner, recommendedMode } from './game/homeHints';
import { nextGoal, type NextGoal } from './game/runAdvice';
import { newQuality, pixelCap, sampleFrame } from './game/quality';
import { isItch } from './game/target';
import { ArrowLeft, Ban, CalendarDays, Shuffle, SkipForward, Heart, Clapperboard, Coins, Crosshair, Gem, Gift, Home, Infinity as InfinityIcon, Joystick, Lock, Music2, Pause, Play, RotateCcw, Rocket, Settings2, Shield, Skull, Sparkles, Star, Swords, Target, Timer, Trophy, UserRound, Volume2, X, Zap, FolderOpen, Check, SunMoon, ShoppingBag, Bot } from 'lucide-react';

const ProfileModal = React.lazy(() => import('./profile').then((module) => ({ default: module.ProfileModal })));
const LeaderboardModal = React.lazy(() => import('./profile').then((module) => ({ default: module.LeaderboardModal })));
const AchievementsModal = React.lazy(() => import('./AchievementsModal').then((module) => ({ default: module.AchievementsModal })));
const DailyRewardModal = React.lazy(() => import('./DailyRewardModal').then((module) => ({ default: module.DailyRewardModal })));
const Tutorial = React.lazy(() => import('./Tutorial').then((module) => ({ default: module.Tutorial })));
const DailyEventsModal = React.lazy(() => import('./DailyEventsModal').then((module) => ({ default: module.DailyEventsModal })));

const ASSET_BASE_URL: string = import.meta.env.BASE_URL || '/';
const BOSS_ICON_LIST = ['boss_death_star', 'boss_xenomorph', 'boss_cthulhu', 'boss_borg_cube', 'boss_space_kraken', 'boss_galaxy_devourer', 'boss_void_emperor', 'boss_cosmic_horror'];

type Screen = 'home' | 'upgrades' | 'ships' | 'settings' | 'playing' | 'shop';
type GameMode = 'normal' | 'endless' | 'boss_rush' | 'christmas' | 'sectors';

interface FinalStats {
  score: number; time: number; kills: number; level: number; wave: number;
  coins: number; diamonds: number; points: number; victory: boolean;
}

// Dalla nave piu' debole alla piu' forte (in base all'arma di partenza), prezzo crescente.
// La nave Buco Nero e' stata tolta (store.ts rimborsa chi l'aveva comprata).
// iap: astronavi in vendita con soldi veri (Playgama payments). Dove i pagamenti non ci sono restano acquistabili con le monete.
export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameStateRef = useRef<GameState>(null as unknown as GameState);
  const gameEngineRef = useRef<typeof import('./game/engine') | null>(null);
  const gameEngineLoadRef = useRef<Promise<typeof import('./game/engine')> | null>(null);
  const startRunPendingRef = useRef(false);
  const animFrameRef = useRef<number>(0);
  const lastTimeRef = useRef<number>(0);
  const runningRef = useRef<boolean>(false);
  const canvasSizeRef = useRef({ w: 0, h: 0, dpr: 1 });
  // true quando i premi e le statistiche della partita corrente sono gia' stati salvati
  const runFinalizedRef = useRef(true);
  const runIdRef = useRef(''); // distingue la partita in corso da una interrotta (vedi openRun.ts)
  const openRunAtRef = useRef(0);
  const lastModeRef = useRef<GameMode>('normal');
  const lastSectorRef = useRef(0);
  const [showSectors, setShowSectors] = useState(false);
  const [runGoal, setRunGoal] = useState<NextGoal | null>(null);

  const [screen, setScreen] = useState<Screen>('home');
  // prezzi del negozio (dal catalogo della piattaforma); null = pagamenti non disponibili
  const [iapPrices, setIapPrices] = useState<Record<string, string> | null>(null);
  const [iapBusy, setIapBusy] = useState(false);
  const [gameOver, setGameOver] = useState(false);
  const [levelUpPending, setLevelUpPending] = useState(false);
  const [levelUpChoices, setLevelUpChoices] = useState<LevelUpChoice[]>([]);
  const [finalStats, setFinalStats] = useState<FinalStats>({ score: 0, time: 0, kills: 0, level: 0, wave: 0, coins: 0, diamonds: 0, points: 0, victory: false });
  const [paused, setPaused] = useState(false);
  const [upgradeTab, setUpgradeTab] = useState<'general' | 'active' | 'passive'>('general');
  const [buyCount, setBuyCount] = useState<1 | 10 | 'max'>(1);
  const [store, setStore] = useState<GameStore>(loadStore);
  // Copia sempre aggiornata dello store: il game loop altrimenti userebbe una copia vecchia
  // e a fine partita sovrascriverebbe acquisti/miglioramenti fatti nel frattempo.
  const storeRef = useRef(store);
  storeRef.current = store;
  const [customMusicLoaded, setCustomMusicLoaded] = useState(false);
  const [customMusicName, setCustomMusicName] = useState('');
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showLeaderboardModal, setShowLeaderboardModal] = useState(false);
  const [doubleCoinsClaimed, setDoubleCoinsClaimed] = useState(false);
  // evento di Natale: premio della prima vittoria contro Babbo Natale appena consegnato (mostrato nella vittoria)
  const [christmasRewardGranted, setChristmasRewardGranted] = useState(false);
  const [revivePending, setRevivePending] = useState(false);
  const [showDamageStats, setShowDamageStats] = useState(false);
  const [showSpeedModal, setShowSpeedModal] = useState(false);
  const [showAchievementsModal, setShowAchievementsModal] = useState(false);
  const [showModeSelection, setShowModeSelection] = useState(false);
  const [isStartingGame, setIsStartingGame] = useState(false);
  const [gameLoadError, setGameLoadError] = useState(false);
  const [showDailyRewardModal, setShowDailyRewardModal] = useState(false);
  const [showDailyEventsModal, setShowDailyEventsModal] = useState(false);
  const [showTutorial, setShowTutorial] = useState(false);
  const tutorialOpenRef = useRef(false);
  const [adNotice, setAdNotice] = useState('');
  const [chestRewards, setChestRewards] = useState<ChestReward[] | null>(null);
  const [rerollsLeft, setRerollsLeft] = useState(0);
  const [banishesLeft, setBanishesLeft] = useState(0);

  const pausedRef = useRef(false);
  const levelUpShownRef = useRef(false);
  const levelUpAtRef = useRef(0); // quando e' comparso il level up: i tasti premuti subito dopo non contano
  const gameOverShownRef = useRef(false);
  const reviveShownRef = useRef(false);
  const chestShownRef = useRef(false);
  const platformPausedRef = useRef(false); // pausa richiesta da Playgama
  // Dopo la pubblicita' per rinascere: conto alla rovescia di 3 s, poi il gioco riparte da solo
  const [reviveCountdown, setReviveCountdown] = useState(0);
  const countdownRef = useRef(0);
  const adGuardUntilRef = useRef(0); // ignora la pausa automatica causata dalla finestra della pubblicita'
  const joystickRef = useRef<{ active: boolean; id: number | null; startX: number; startY: number; currentX: number; currentY: number }>({
    active: false, id: null, startX: 0, startY: 0, currentX: 0, currentY: 0
  });

  const lang = store.settings.language;
  // solo in sviluppo: accesso allo stato della partita per i test automatici
  if (import.meta.env.DEV) (window as any).__vsGame = gameStateRef;

  const recoverOpenRunRef = useRef<() => void>(() => {});
  // Salvataggi arrivati dopo l'avvio (piattaforma lenta): si ricaricano i progressi veri al posto di quelli di default
  useEffect(() => {
    const onLate = () => { const s = loadStore(); storeRef.current = s; setStore(s); recoverOpenRunRef.current(); };
    window.addEventListener(STORAGE_LATE_EVENT, onLate);
    return () => window.removeEventListener(STORAGE_LATE_EVENT, onLate);
  }, []);

  // Pulsante audio: vale subito, anche per i suoni gia' partiti
  const muted = !!store.settings.muted;
  useEffect(() => { setUserMuted(muted); }, [muted]);
  const toggleSound = useCallback(() => { const c = storeRef.current; commitStore({ ...c, settings: { ...c.settings, muted: !c.settings.muted } }); }, []);

  // Tema chiaro/scuro: attributo su <html> (il CSS fa il resto; "auto" segue il dispositivo)
  const theme = store.settings.theme || 'dark';
  useLayoutEffect(() => {
    document.documentElement.classList.toggle('vs-playing', screen === 'playing');
  }, [screen]);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  // Lingua della pagina su <html>: era sempre "it", cosi' i lettori di schermo leggevano ogni lingua con la voce
  // italiana e il browser non sapeva come andare a capo nelle parole lunghe (vedi "hyphens" nel CSS)
  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : lang;
  }, [lang]);

  // Banner su tutte le schermate (ai lati su computer larghi, striscia in basso altrove: vedi playgame.ts)
  useEffect(() => {
    playgama.setSideBanners(screen === 'home' ? 'menu' : screen === 'playing' ? 'gameplay' : 'pages');
  }, [screen]);

  useEffect(() => {
    setSfxVolume(store.settings.sfxVolume);
    setMusicVolume(store.settings.musicVolume);
    setCustomMusicLoaded(hasCustomMusic());

    playgama.initialize().then(() => {
      if (playgama.isInitialized()) {
        // Pausa e audio richiesti dalla piattaforma (obbligatorio per la moderazione Playgama)
        playgama.onPauseChanged((isPaused) => { platformPausedRef.current = isPaused; setAudioPaused(isPaused || pausedRef.current || document.hidden); });
        // audio tolto dalla piattaforma: si zittisce tutto subito (anche i suoni gia' partiti), i volumi del giocatore restano
        playgama.onAudioChanged((enabled) => { setPlatformMuted(!enabled); });
        // Checklist Playgama: la lingua si sceglie da sola da quella della piattaforma (finche' il giocatore non la cambia)
        const pl = playgama.getLanguage();
        const cur = storeRef.current;
        if (pl && !cur.settings.languageChosen && (Object.keys(languageNames) as string[]).includes(pl) && cur.settings.language !== pl) {
          commitStore({ ...cur, settings: { ...cur.settings, language: pl as Language } });
        }
        // Negozio: prezzi dal catalogo e ripristino delle astronavi gia' comprate (checklist 2.4.5 / 2.4.6)
        if (playgama.paymentsSupported()) {
          playgama.getCatalog().then(c => setIapPrices(c)).catch(() => setIapPrices({}));
          playgama.getPurchases().then(ids => {
            const owned = SHIPS.filter(sh => sh.iap && ids.includes(sh.iap));
            let cur = storeRef.current;
            const missing = owned.filter(sh => !(cur.ships as any)[sh.type]);
            if (missing.length) cur = { ...cur, ships: { ...cur.ships, ...Object.fromEntries(missing.map(sh => [sh.type, true])) } };
            // pacchetti: permanenti ripristinati, consumabili pagati ma non consegnati (gioco chiuso durante l'acquisto) consegnati e consumati
            const packs = PACKS.filter(pk => ids.includes(pk.id));
            for (const pk of packs) cur = grantPack(cur, pk);
            if (missing.length || packs.length) commitStore(cur);
            for (const pk of packs) if (pk.consumable) void playgama.consumePurchase(pk.id);
          }).catch(() => {});
        }
      }
    }).catch((error: any) => {
      console.error('[App] Playgama SDK non disponibile:', error);
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    let unsubscribe = () => {};
    let timeoutId: number | undefined;
    let idleId: number | undefined;
    const idleWindow = window as Window & {
      requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
      cancelIdleCallback?: (handle: number) => void;
    };

    const connectAuth = async () => {
      try {
        const auth = await import('./game/auth');
        if (cancelled) return;
        unsubscribe = auth.observeAuth(async (user: any) => {
          if (user) {
            const currentStore = loadStore();
            const userId = user.uid || user.id;
            const userEmail = user.email || '';
            const userName = user.displayName || user.user_metadata?.username || user.user_metadata?.full_name || 'Player';
            const userAvatar = user.photoURL || user.user_metadata?.avatar_url || DEFAULT_AVATAR;
            const userData = await auth.loadUserData(userId);

            if (userData) {
              const mergedStore = {
                ...currentStore,
                coins: userData.coins ?? currentStore.coins,
                diamonds: userData.diamonds ?? currentStore.diamonds,
                points: userData.points ?? currentStore.points,
                stats: { ...currentStore.stats, ...(userData.stats || {}) },
                upgrades: { ...currentStore.upgrades, ...(userData.upgrades || {}) },
                abilityAttackLevels: { ...currentStore.abilityAttackLevels, ...(userData.abilityAttackLevels || {}) },
                ships: { ...currentStore.ships, ...(userData.ships || {}) },
                currentShip: userData.currentShip || currentStore.currentShip,
                settings: { ...currentStore.settings, ...(userData.settings || {}) }
              };
              // Mantiene il profilo locale (nome scelto, avatar, statistiche, obiettivi): prima veniva ricreato da zero
              const base = currentStore.userProfile || createUserProfile(userEmail, userName, userAvatar);
              const profile = { ...base, id: userId, highScores: (base.highScores && base.highScores.length ? base.highScores : userData.highScores) || [] };
              const newStore = saveUserProfile(mergedStore, profile);
              setStore(newStore);
            } else if (!currentStore.userProfile || currentStore.userProfile.id !== userId) {
              const profile = { ...(currentStore.userProfile || createUserProfile(userEmail, userName, userAvatar)), id: userId };
              const newStore = saveUserProfile(currentStore, profile);
              setStore(newStore);
              await auth.saveUserData(userId, newStore);
            }
          }
          // Nessun utente collegato: il profilo locale resta com'e' (prima veniva cancellato a ogni avvio,
          // per questo il nome scelto nel profilo non restava salvato)
        });
      } catch (error) {
        console.error('[App] Authentication could not be initialized:', error);
      }
    };

    if (idleWindow.requestIdleCallback) {
      idleId = idleWindow.requestIdleCallback(() => void connectAuth(), { timeout: 2500 });
    } else {
      timeoutId = window.setTimeout(() => void connectAuth(), 900);
    }

    return () => {
      cancelled = true;
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
      if (idleId !== undefined) idleWindow.cancelIdleCallback?.(idleId);
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    const saveDataOnline = async () => {
      if (store.userProfile && store.userProfile.id) {
        try {
          const { saveUserData } = await import('./game/auth');
          await saveUserData(store.userProfile.id, store);
        } catch (error: any) {
          console.error('Errore salvataggio dati online:', error);
        }
      }
    };

    const timeoutId = setTimeout(saveDataOnline, 1000);
    return () => clearTimeout(timeoutId);
  }, [store.coins, store.diamonds, store.points, store.stats, store.upgrades, store.abilityAttackLevels, store.ships, store.currentShip, store.userProfile?.highScores]);

  useEffect(() => {
    if (!gameOver) return undefined;
    const timer = setTimeout(() => {
      try { playgama.showInterstitial('game_over'); } catch { /* l'interstitial non e' critico */ }
    }, 2000);
    return () => clearTimeout(timer);
  }, [gameOver]);

  // Timer del boost x2: scorre in tempo reale (non influenzato dal moltiplicatore di velocita')
  useEffect(() => {
    if (store.settings.speedBoostTimer <= 0 || store.settings.speedBoostPaused) return undefined;
    const interval = setInterval(() => {
      const current = storeRef.current;
      const newTimer = Math.max(0, current.settings.speedBoostTimer - 1);
      let newStore: GameStore = newTimer <= 0
        ? { ...current, settings: { ...current.settings, speedMultiplier: current.speedX2Owned ? 2.0 : 1.0, speedBoostTimer: 0, speedBoostPaused: false } }
        : { ...current, settings: { ...current.settings, speedBoostTimer: newTimer } };
      // Controlla gli obiettivi ogni 10 secondi
      if (newTimer % 10 === 0 && newStore.userProfile) {
        newStore = { ...newStore, userProfile: checkAndCompleteAchievements(newStore.userProfile as any, newTimer) as any };
      }
      saveStore(newStore);
      storeRef.current = newStore;
      setStore(newStore);
    }, 1000);
    return () => clearInterval(interval);
  }, [store.settings.speedBoostTimer > 0, store.settings.speedBoostPaused]);

  const commitStore = useCallback((ns: GameStore) => {
    saveStore(ns);
    storeRef.current = ns;
    setStore(ns);
  }, []);

  const handleMusicFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]; if (!file) return;
    try { await loadCustomMusic(file); setCustomMusicLoaded(true); setCustomMusicName(file.name); }
    catch (error: any) { console.error(error); }
  };

  const updateSetting = <K extends keyof GameStore['settings']>(key: K, value: GameStore['settings'][K]) => {
    const current = storeRef.current;
    commitStore({ ...current, settings: { ...current.settings, [key]: value } });
  };

  const showAdNotice = useCallback(() => {
    setAdNotice(L(storeRef.current.settings.language, 'Pubblicità non disponibile in questo momento', 'Ads are not available right now', 'Anuncios no disponibles ahora', 'Publicités indisponibles pour le moment', '广告暂时不可用'));
    window.setTimeout(() => setAdNotice(''), 2500);
  }, []);

  const ensureGameEngine = useCallback(async () => {
    if (gameEngineRef.current) return gameEngineRef.current;
    if (gameEngineLoadRef.current) return gameEngineLoadRef.current;
    setIsStartingGame(true);
    setGameLoadError(false);
    const engineLoad = import('./game/engine');
    gameEngineLoadRef.current = engineLoad;
    try {
      const engine = await engineLoad;
      gameEngineRef.current = engine;
      return engine;
    } catch (error) {
      setGameLoadError(true);
      console.error('[App] Unable to load the game engine:', error);
      throw error;
    } finally {
      gameEngineLoadRef.current = null;
      setIsStartingGame(false);
    }
  }, []);

  // Precarica il motore di gioco quando il browser e' libero: "Inizia" parte subito.
  useEffect(() => {
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
    // un lavoro alla volta nei momenti liberi: i contorni dei nemici sono pronti prima che compaiano
    const idle = () => new Promise<void>((done) => { if (w.requestIdleCallback) w.requestIdleCallback(() => done(), { timeout: 4000 }); else window.setTimeout(done, 150); });
    const load = () => { void import('./game/engine').then((engine) => { gameEngineRef.current = engine; return engine.warmSprites(idle); }).catch(() => {}); };
    if (w.requestIdleCallback) w.requestIdleCallback(load, { timeout: 3000 });
    else window.setTimeout(load, 1500);
  }, []);

  // Su telefono il browser puo' svuotare i canvas (poca memoria, app in secondo piano): si rifanno le
  // copie in cache di sfondo, nave e icone, altrimenti restano vuote (nave sparita, icone vuote, scie).
  // contextlost/contextrestored non risalgono il DOM: si ascoltano in fase di cattura.
  useEffect(() => {
    const reset = () => { gameEngineRef.current?.resetRenderCaches?.(); };
    const onVisible = () => { if (document.visibilityState === 'visible') reset(); };
    window.addEventListener('contextlost', reset, true);
    window.addEventListener('contextrestored', reset, true);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('contextlost', reset, true);
      window.removeEventListener('contextrestored', reset, true);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  /** Accredita premi e statistiche della partita corrente (una sola volta per partita). */
  // Missioni e classifica mondiale: stanno fuori dal salvataggio principale (vedi openRun.ts per il resto)
  const afterCredit = (ns: GameStore, r: RunRecord): void => {
    try {
      recordRunForDailyChallenges({ kills: r.kills, time: r.time, level: r.level, wave: r.wave, bosses: r.bosses, coins: r.coins, chests: r.chests, evolutions: r.evolutions, bossRush: r.mode === 'boss_rush' });
    } catch (error) { console.warn('[App] Sfide giornaliere non aggiornate:', error); }
    const p = ns.userProfile!;
    void import('./game/auth')
      .then(({ saveGlobalScore }) => saveGlobalScore(p.id, p.name, p.avatar, runScore(r.kills, r.time), r.kills, r.time, r.level))
      .catch((err: any) => console.error('[App] Errore salvataggio punteggio globale:', err));
  };

  const finalizeRun = useCallback(() => {
    const state = gameStateRef.current;
    if (runFinalizedRef.current || !state) return;
    runFinalizedRef.current = true;
    trackRunEnd(state, state.victory ? 'victory' : state.gameOver ? 'death' : 'quit');
    const record = recordRun(state, runIdRef.current), before = storeRef.current;
    const ns = creditRun(before, record);
    if (ns.christmasWinRewarded && !before.christmasWinRewarded) setChristmasRewardGranted(true);
    commitStore(ns);
    afterCredit(ns, record);
  }, [commitStore]);

  // Mentre si gioca il riassunto della partita resta nel salvataggio: chi chiude la pagina non perde quello che ha guadagnato
  const saveOpenRun = useCallback(() => {
    const state = gameStateRef.current;
    if (runFinalizedRef.current || !state || state.time < 1) return;
    openRunAtRef.current = performance.now();
    const last = storeRef.current.openRun;
    if (last?.id === runIdRef.current && last.time === state.time && last.coins === state.coinsEarned) return; // partita ferma: gia' salvata
    storeRef.current = { ...storeRef.current, openRun: recordRun(state, runIdRef.current) };
    saveStore(storeRef.current); // niente setStore: non cambia niente di quello che si vede
  }, []);

  useEffect(() => {
    const save = () => { saveOpenRun(); flushStorage(); };
    const onHide = () => { if (document.hidden) save(); };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', save);
    window.addEventListener('beforeunload', save);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', save);
      window.removeEventListener('beforeunload', save);
    };
  }, [saveOpenRun]);

  // Alla riapertura: la partita interrotta viene accreditata una volta sola
  recoverOpenRunRef.current = () => {
    const found = recoverRun(storeRef.current, runFinalizedRef.current ? undefined : runIdRef.current);
    if (!found) return;
    commitStore(found.store);
    afterCredit(found.store, found.run);
    trackClosedRun(found.run);
    const { coins, diamonds } = found.run, l = found.store.settings.language;
    if (coins + diamonds <= 0) return;
    const parts = [coins > 0 && `+${coins.toLocaleString()} ${L(l, 'monete', 'coins', 'monedas', 'pièces', '金币')}`, diamonds > 0 && `+${diamonds.toLocaleString()} ${L(l, 'diamanti', 'diamonds', 'diamantes', 'diamants', '钻石')}`].filter(Boolean);
    setAdNotice(`${L(l, 'Partita interrotta, guadagni salvati', 'Interrupted run, earnings saved', 'Partida interrumpida, ganancias guardadas', 'Partie interrompue, gains sauvegardés', '对局中断，收益已保存')}: ${parts.join(' · ')}`);
    window.setTimeout(() => setAdNotice(''), 7000);
  };
  useEffect(() => { recoverOpenRunRef.current(); }, []);

  // Qualita' automatica (vedi quality.ts): se la partita rallenta prima cala la risoluzione, poi arriva la modalita' leggera.
  // Sui telefoni poco potenti (pochi core o poca memoria) la modalita' leggera parte gia' attiva.
  const qualityRef = useRef(newQuality(isWeakDevice()));

  // Nitido sugli schermi ad alta densita', ma con un tetto di pixel per non rallentare i telefoni
  const pixelRatio = (w: number, h: number) => Math.max(1, Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(pixelCap(qualityRef.current.level) / Math.max(1, w * h))));
  const resizeCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const w = canvas.clientWidth || window.innerWidth || 800;
    const h = canvas.clientHeight || window.innerHeight || 600;
    const dpr = pixelRatio(w, h);
    const bw = Math.round(w * dpr), bh = Math.round(h * dpr);
    if (canvas.width !== bw) canvas.width = bw;
    if (canvas.height !== bh) canvas.height = bh;
    canvasSizeRef.current = { w, h, dpr };
  }, []);

  // La partita avanza? Con il pilota automatico la pausa chiesta dalla piattaforma non ferma il gioco solo
  // quando la scheda e' davvero nascosta (il pilota continua a giocare mentre si guarda altro). Se la pagina e'
  // visibile (pubblicita', finestre della piattaforma, segnale di pausa) il gioco si ferma sempre, come chiede Playgama.
  const isGameActive = (state: any): boolean => {
    const auto = !!storeRef.current.settings.autoPlay;
    const hidden = typeof document !== 'undefined' && document.hidden;
    const platformStop = platformPausedRef.current && (!auto || !hidden || performance.now() <= adGuardUntilRef.current);
    return !pausedRef.current && !tutorialOpenRef.current && countdownRef.current <= 0 && !platformStop && !state.gameOver && !state.levelUpPending && !state.revivePending && !state.chestPending;
  };

  // Finestre di gioco (scrigno, level up, rinascita, fine partita): usato sia dal ciclo con il disegno
  // sia dall'aggiornamento di riserva a scheda nascosta.
  const syncGameUi = (state: any): void => {
    if (state.chestPending && !chestShownRef.current) {
      chestShownRef.current = true;
      // Boss sconfitto: pausa naturale della partita (il gioco e' gia' fermo sullo scrigno).
      // Prima la pubblicita' a schermo intero, poi lo scrigno: cosi' la partita non riparte mai sotto la pubblicita'.
      adGuardUntilRef.current = Number.POSITIVE_INFINITY;
      void playgama.showInterstitialAndWait('boss_defeated').finally(() => {
        adGuardUntilRef.current = performance.now() + 1500;
        const pending = gameStateRef.current?.chestPending;
        if (pending) setChestRewards([...pending]);
      });
    }

    if (state.levelUpPending && !levelUpShownRef.current) {
      levelUpShownRef.current = true;
      levelUpAtRef.current = performance.now();
      setLevelUpChoices([...state.levelUpChoices]);
      setRerollsLeft(state.rerolls || 0); setBanishesLeft(state.banishes ?? 2);
      setLevelUpPending(true);
    }
    if (state.revivePending && !reviveShownRef.current) {
      reviveShownRef.current = true;
      if (playgama.isRewardedSupported()) setRevivePending(true);
      else { state.revivePending = false; state.gameOver = true; } // niente pubblicita': la partita finisce
    }
    if (state.gameOver && !gameOverShownRef.current) {
      gameOverShownRef.current = true;
      setRevivePending(false);
      setFinalStats({
        score: state.kills * 10 + Math.floor(state.time) * 5, time: state.time, kills: state.kills,
        level: state.player.level, wave: state.wave, coins: state.coinsEarned, diamonds: state.diamondsEarned,
        points: state.player.points, victory: !!state.victory,
      });
      setRunGoal(nextGoal(state));
      finalizeRun();
      setGameOver(true);
    }
  };

  const lastRafAtRef = useRef(0);
  const gameLoop = useCallback((timestamp: number) => {
    if (!runningRef.current) return;
    lastRafAtRef.current = performance.now();
    try {
      const engine = gameEngineRef.current;
      const state = gameStateRef.current;
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (engine && state && canvas && ctx) {
        if (canvasSizeRef.current.w === 0) resizeCanvas();
        const { w, h, dpr } = canvasSizeRef.current;
        const settings = storeRef.current.settings;
        const rawMs = timestamp - lastTimeRef.current;
        const dt = Math.min(Math.max(0, rawMs / 1000), 0.05);
        lastTimeRef.current = timestamp;

        state.speedMultiplier = settings.speedMultiplier || 1;
        const active = isGameActive(state);
        // Pilota automatico: guida lui finche' il giocatore non tocca i comandi
        if (active && settings.autoPlay && !joystickRef.current.active) state.touchDir = state.keys.size ? null : autopilotDir(state, dt);
        if (active) { engine.updateGame(state, dt); trackFrame(state); }
        if (timestamp - openRunAtRef.current > OPEN_RUN_EVERY_MS) saveOpenRun();
        if (active && sampleFrame(qualityRef.current, rawMs, canvas.width * canvas.height)) resizeCanvas();
        state.lowFx = qualityRef.current.level === 2;
        trackPerfFrame(rawMs, active);

        syncGameUi(state);

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        engine.renderGame(ctx, state, w, h, settings.language, settings.showDamageNumbers);

        if (settings.useJoystick) {
          const joy = joystickRef.current;
          const baseR = 56, knobR = 26;
          const jx = joy.active ? joy.startX : 84;
          const jy = joy.active ? joy.startY : h - (w < 768 ? 190 : 120);
          let kx = jx, ky = jy;
          if (joy.active) {
            const dx = joy.currentX - joy.startX, dy = joy.currentY - joy.startY;
            const d = Math.hypot(dx, dy);
            const k = d > baseR ? baseR / d : 1;
            kx = jx + dx * k; ky = jy + dy * k;
          }
          ctx.save();
          ctx.globalAlpha = joy.active ? 1 : 0.55;
          ctx.beginPath(); ctx.arc(jx, jy, baseR, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(8, 10, 26, 0.45)'; ctx.fill();
          ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(98, 245, 207, 0.55)'; ctx.stroke();
          const g = ctx.createRadialGradient(kx - 8, ky - 8, 4, kx, ky, knobR);
          g.addColorStop(0, '#9ffbe6'); g.addColorStop(1, '#22d3ee');
          ctx.beginPath(); ctx.arc(kx, ky, knobR, 0, Math.PI * 2);
          ctx.fillStyle = g; ctx.globalAlpha *= 0.85; ctx.fill();
          ctx.restore();
        }
      }
    } catch (error: any) { console.error('Game loop error:', error); }
    animFrameRef.current = requestAnimationFrame(gameLoop);
  }, [finalizeRun, resizeCanvas]);

  // Pilota automatico a scheda nascosta: il browser ferma requestAnimationFrame, quindi senza questo la
  // partita si bloccherebbe. Qui il gioco avanza senza disegnare, recuperando il tempo trascorso a passi
  // di 1/60 s (i browser rallentano i timer delle schede nascoste fino a uno al secondo).
  useEffect(() => {
    const id = window.setInterval(() => {
      // solo se il ciclo normale e' davvero fermo (nessun frame disegnato nell'ultimo mezzo secondo)
      if (!document.hidden || !runningRef.current || performance.now() - lastRafAtRef.current < 500) return;
      const engine = gameEngineRef.current, state = gameStateRef.current;
      if (!engine || !state) return;
      const now = performance.now();
      const settings = storeRef.current.settings;
      if (!settings.autoPlay) { lastTimeRef.current = now; return; }
      let pending = Math.min(10, Math.max(0, (now - lastTimeRef.current) / 1000)); // al massimo 10 s per volta
      lastTimeRef.current = now;
      state.speedMultiplier = settings.speedMultiplier || 1;
      const STEP = 1 / 60;
      while (pending > 0 && isGameActive(state)) {
        const dt = Math.min(STEP, pending); pending -= dt;
        state.touchDir = autopilotDir(state, dt);
        engine.updateGame(state, dt);
      }
      if (now - openRunAtRef.current > OPEN_RUN_EVERY_MS) saveOpenRun();
      syncGameUi(state);
    }, 250);
    return () => window.clearInterval(id);
  }, [finalizeRun]);

  const stopGameLoop = useCallback(() => {
    runningRef.current = false;
    if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
  }, []);

  const startRun = useCallback(async (mode: GameMode, sector = 0) => {
    if (startRunPendingRef.current) return;
    startRunPendingRef.current = true;
    resumeAudio();
    try {
      const engine = await ensureGameEngine();
      finalizeRun(); // sicurezza: la partita precedente viene sempre accreditata una sola volta
      const s = storeRef.current;
      if (mode === 'christmas' && !isChristmasEventActive()) mode = 'normal'; // evento finito
      if (mode === 'sectors' && !sectorUnlocked(s.sectorsCleared || 0, sector)) sector = Math.min(s.sectorsCleared || 0, SECTOR_COUNT - 1);
      setChristmasRewardGranted(false);
      const newState = engine.createInitialState(s.currentShip as any, mode, sector);
      // Potenziamenti del negozio: non valgono nella Boss Rush (senza nemici normali la renderebbero troppo facile)
      if (mode !== 'boss_rush') {
        engine.applyShopStats(newState, s.stats);
        newState.player.abilityAttackBonuses = { ...s.abilityAttackLevels };
      } else {
        // Boss Rush: niente potenziamenti, ma si parte con 300 di vita
        newState.player.maxHp = 300;
        newState.player.hp = 300;
      }
      engine.applyShipBonus(newState); // dopo negozio e 300 di vita: vale in tutte le modalita'
      newState.speedMultiplier = s.settings.speedMultiplier || 1;
      newState.metFoes = [...(s.seenFoes || [])] as typeof newState.metFoes;

      // sfondo e primo fotogramma si preparano mentre si vede ancora il menu: la partita si apre gia' disegnata
      const w = window.innerWidth || 800, h = window.innerHeight || 600;
      const slow = window.setTimeout(() => setIsStartingGame(true), 200); // rete lenta: si vede che la partita sta arrivando
      await engine.prepareRun(newState, w, h, pixelRatio(w, h), s.settings.language).catch(() => {});
      window.clearTimeout(slow); setIsStartingGame(false);

      lastModeRef.current = mode; lastSectorRef.current = sector;
      runIdRef.current = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      openRunAtRef.current = performance.now();
      gameStateRef.current = newState;
      runFinalizedRef.current = false;
      pausedRef.current = false;
      gameOverShownRef.current = false;
      levelUpShownRef.current = false;
      reviveShownRef.current = false;
      chestShownRef.current = false;
      setChestRewards(null);
      joystickRef.current = { active: false, id: null, startX: 0, startY: 0, currentX: 0, currentY: 0 };
      setShowModeSelection(false); setShowSectors(false);
      setGameOver(false);
      setLevelUpPending(false);
      setLevelUpChoices([]);
      setPaused(false);
      setDoubleCoinsClaimed(false);
      setRevivePending(false);
      setShowDamageStats(false);
      setScreen('playing');
      setAudioPaused(false);
      startBackgroundMusic();
      trackRunStart(mode, mode === 'sectors' ? sector + 1 : undefined);
      if (!s.settings.tutorialDone) { tutorialOpenRef.current = true; setShowTutorial(true); }
    } catch (error) {
      setGameLoadError(true);
      setShowModeSelection(true);
      setScreen('home');
      console.error('[App] Unable to start a run:', error);
    } finally {
      startRunPendingRef.current = false;
    }
  }, [ensureGameEngine, finalizeRun]);

  const retryRun = useCallback(() => startRun(lastModeRef.current, lastSectorRef.current), [startRun]);
  const nextSector = useCallback(() => startRun('sectors', lastSectorRef.current + 1), [startRun]);

  const endRun = useCallback(() => {
    finalizeRun();
    stopGameLoop();
    pausedRef.current = false;
    setPaused(false);
    setGameOver(false);
    setLevelUpPending(false);
    setRevivePending(false);
    setShowDamageStats(false);
    stopBackgroundMusic(); // la musica della partita si ferma quando si torna alla home
    setAudioPaused(false);
    setScreen('home');
  }, [finalizeRun, stopGameLoop]);

  const handleLevelUpChoice = useCallback((choice: LevelUpChoice) => {
    const state = gameStateRef.current;
    if (!state || !state.levelUpPending) return;
    gameEngineRef.current?.applyLevelUpChoice(state, choice);
    levelUpShownRef.current = false; setLevelUpPending(false); setLevelUpChoices([]);
  }, []);

  const handleReroll = useCallback(() => {
    const state = gameStateRef.current;
    if (state && gameEngineRef.current?.rerollLevelUp(state)) {
      setLevelUpChoices([...state.levelUpChoices]);
      setRerollsLeft(state.rerolls || 0); setBanishesLeft(state.banishes ?? 2);
    }
  }, []);

  const handleSkipLevelUp = useCallback(() => {
    const state = gameStateRef.current;
    if (!state || !state.levelUpPending) return;
    gameEngineRef.current?.skipLevelUp(state);
    levelUpShownRef.current = false; setLevelUpPending(false); setLevelUpChoices([]);
  }, []);

  const handleBanish = useCallback((i: number) => {
    const state = gameStateRef.current;
    if (state && gameEngineRef.current?.banishLevelUpChoice(state, i)) {
      setLevelUpChoices([...state.levelUpChoices]);
      setBanishesLeft(state.banishes ?? 0);
    }
  }, []);

  const closeChest = useCallback(() => {
    const state = gameStateRef.current;
    if (state) state.chestPending = null;
    chestShownRef.current = false;
    setChestRewards(null);
    setChestDoubled(false);
  }, []);

  // Bottino doppio: pubblicita' con premio facoltativa sullo scrigno, il premio arriva solo se vista fino in fondo
  const [chestDoubled, setChestDoubled] = useState(false);
  const [chestAdBusy, setChestAdBusy] = useState(false);
  const doubleChest = useCallback(async () => {
    const state = gameStateRef.current;
    const engine = gameEngineRef.current;
    if (!state || !engine || chestAdBusy) return;
    setChestAdBusy(true);
    adGuardUntilRef.current = Number.POSITIVE_INFINITY;
    try {
      const ok = await playgama.showRewarded('double_chest');
      if (ok && state.chestPending) {
        const extra = engine.grantDoubleChest(state);
        state.chestPending = [...state.chestPending, ...extra];
        setChestRewards([...state.chestPending]);
        setChestDoubled(true);
      }
    } catch (error) {
      console.warn('[Scrigno] pubblicita\' con premio non riuscita:', error);
    } finally {
      adGuardUntilRef.current = performance.now() + 1500;
      setChestAdBusy(false);
    }
  }, [chestAdBusy]);

  // Pilota automatico: sceglie da solo il potenziamento e chiude lo scrigno (dopo una breve pausa per vederli)
  const autoPlay = !!store.settings.autoPlay;
  useEffect(() => {
    if (!autoPlay || screen !== 'playing' || paused || showTutorial) return undefined;
    if (levelUpPending && levelUpChoices.length > 0) {
      const id = window.setTimeout(() => {
        const st = gameStateRef.current;
        if (!st || !st.levelUpPending) return;
        const pick = autopilotChoice(st, st.levelUpChoices);
        if (pick) handleLevelUpChoice(pick);
      }, 900);
      return () => window.clearTimeout(id);
    }
    if (chestRewards && !chestAdBusy) { // mai mentre e' aperta la pubblicita' del bottino doppio
      const id = window.setTimeout(closeChest, 2200);
      return () => window.clearTimeout(id);
    }
    return undefined;
  }, [autoPlay, screen, paused, showTutorial, levelUpPending, levelUpChoices, chestRewards, chestAdBusy, handleLevelUpChoice, closeChest]);

  const toggleAutoPlay = useCallback(() => {
    const c = storeRef.current;
    const on = !c.settings.autoPlay;
    commitStore({ ...c, settings: { ...c.settings, autoPlay: on } });
    const st = gameStateRef.current;
    if (st && !on) st.touchDir = null;
    try { canvasRef.current?.focus({ preventScroll: true }); } catch { /* ignora */ }
  }, [commitStore]);

  // Dopo una pubblicita' la pagina di Playgama si tiene il "focus": i tasti non arrivavano piu' al gioco
  // finche' non si cliccava. Lo riportiamo noi sul gioco.
  const focusGame = useCallback(() => {
    try { window.focus(); } catch { /* ignora */ }
    try { canvasRef.current?.focus({ preventScroll: true }); } catch { /* ignora */ }
    const st = gameStateRef.current; if (st) { st.keys.clear(); st.touchDir = null; }
  }, []);

  const handleRevive = useCallback(async () => {
    const state = gameStateRef.current;
    try {
      adGuardUntilRef.current = Number.POSITIVE_INFINITY;
      const rewarded = await playgama.showRewarded('revive');
      adGuardUntilRef.current = performance.now() + 1500;
      if (rewarded) {
        gameEngineRef.current?.revivePlayer(state);
        reviveShownRef.current = false;
        setRevivePending(false);
        // la pubblicita' puo' aver messo in pausa il gioco: si riparte da soli dopo 3, 2, 1
        pausedRef.current = false;
        setPaused(false);
        platformPausedRef.current = false;
        resumeAudio();
        setAudioPaused(false);
        state.keys?.clear?.(); state.touchDir = null;
        countdownRef.current = 3;
        setReviveCountdown(3);
        const tick = () => {
          countdownRef.current -= 1;
          setReviveCountdown(countdownRef.current);
          if (countdownRef.current > 0) window.setTimeout(tick, 1000);
          else { pausedRef.current = false; setPaused(false); platformPausedRef.current = false; focusGame(); }
        };
        window.setTimeout(tick, 1000);
        focusGame();
        return;
      }
    } catch (error: any) {
      console.error('Errore revive ad:', error);
    }
    adGuardUntilRef.current = performance.now() + 1500;
    state.revivePending = false;
    state.gameOver = true;
    setRevivePending(false);
  }, []);

  const handleReviveDecline = useCallback(() => {
    const state = gameStateRef.current;
    state.revivePending = false;
    state.gameOver = true;
    setRevivePending(false);
  }, []);

  const setPausedState = useCallback((value: boolean) => {
    pausedRef.current = value;
    setPaused(value);
    setAudioPaused(value || platformPausedRef.current);
  }, []);

  const togglePause = useCallback(() => {
    const state = gameStateRef.current;
    if (tutorialOpenRef.current || countdownRef.current > 0 || !state || state.gameOver || state.levelUpPending || state.revivePending) return;
    setPausedState(!pausedRef.current);
  }, [setPausedState]);

  const closeTutorial = useCallback((completed: boolean = true, step: number = 0) => {
    trackTutorial(completed, step);
    tutorialOpenRef.current = false;
    setShowTutorial(false);
    const current = storeRef.current;
    if (!current.settings.tutorialDone) commitStore({ ...current, settings: { ...current.settings, tutorialDone: true } });
  }, [commitStore]);

  const claimDoubleCoins = useCallback(async () => {
    if (!playgama.isRewardedSupported()) { showAdNotice(); return; }
    try {
      const rewarded = await playgama.showRewarded('double_coins');
      if (rewarded) {
        const current = storeRef.current;
        commitStore({ ...current, coins: current.coins + finalStats.coins });
        setDoubleCoinsClaimed(true);
      }
    } catch (error: any) {
      console.error('[Double Coins] Errore rewarded ad:', error);
    }
  }, [commitStore, finalStats.coins, showAdNotice]);

  const watchSpeedAd = useCallback(async () => {
    if (!playgama.isRewardedSupported()) { showAdNotice(); return; }
    try {
      const rewarded = await playgama.showRewarded('speed_boost');
      if (!rewarded) return;
      const current = storeRef.current;
      const watched = current.settings.adsWatchedForSpeed + 1;
      // basta una pubblicita' per il x2 (prima ne servivano 5)
      if (watched >= 1) {
        const newTimer = Math.min((current.settings.speedBoostTimer || 0) + 600, 86400); // +10 minuti, max 24 ore
        commitStore({ ...current, settings: { ...current.settings, speedMultiplier: 2.0, speedBoostTimer: newTimer, speedBoostPaused: false, adsWatchedForSpeed: 0 } });
      } else {
        commitStore({ ...current, settings: { ...current.settings, adsWatchedForSpeed: watched } });
      }
    } catch (error) {
      console.error('[Speed Boost] Errore durante la pubblicità:', error);
    }
  }, [commitStore, showAdNotice]);

  // Game loop: parte quando si entra nella schermata di gioco e si ferma quando si esce (un solo ciclo attivo)
  useEffect(() => {
    if (screen !== 'playing') return undefined;
    resizeCanvas();
    const onResize = () => resizeCanvas();
    window.addEventListener('resize', onResize);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null;
    if (ro && canvasRef.current) ro.observe(canvasRef.current);
    runningRef.current = true;
    lastTimeRef.current = performance.now();
    cancelAnimationFrame(animFrameRef.current);
    animFrameRef.current = requestAnimationFrame(gameLoop);
    return () => {
      runningRef.current = false;
      cancelAnimationFrame(animFrameRef.current);
      window.removeEventListener('resize', onResize);
      ro?.disconnect();
    };
  }, [screen, gameLoop, resizeCanvas]);

  // Tastiera, touch e pausa automatica
  useEffect(() => {
    if (screen !== 'playing') return undefined;
    const canvas = canvasRef.current;
    const MOVE_KEYS = new Set(['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ']);

    const handleKeyDown = (e: KeyboardEvent) => {
      const state = gameStateRef.current;
      if (!state) return;
      const key = e.key.toLowerCase();
      if (MOVE_KEYS.has(key)) e.preventDefault();
      if (!e.repeat && key === 'p') { togglePause(); return; }
      if (!e.repeat && key === 'o') { toggleAutoPlay(); return; }
      if (state.chestPending && !e.repeat && (key === 'enter' || key === ' ')) { closeChest(); return; }
      if (choiceKeysBlocked(state, key, performance.now() - levelUpAtRef.current)) return; // level up appena comparso o coperto dallo scrigno
      if (state.levelUpPending && !e.repeat && key === 'r') { handleReroll(); return; }
      if (state.levelUpPending && !e.repeat && key === 's') { handleSkipLevelUp(); return; }
      if (state.levelUpPending && !e.repeat && ['1', '2', '3'].includes(key)) {
        const choice = state.levelUpChoices[Number(key) - 1];
        if (choice) handleLevelUpChoice(choice);
        return;
      }
      state.keys.add(key);
    };
    const handleKeyUp = (e: KeyboardEvent) => { gameStateRef.current?.keys.delete(e.key.toLowerCase()); };
    const clearInput = () => {
      const state = gameStateRef.current;
      if (state) { state.keys.clear(); state.touchDir = null; }
      joystickRef.current = { ...joystickRef.current, active: false, id: null };
    };
    const handleVisibility = () => {
      // l'audio si ferma sempre quando la pagina e' nascosta (anche se il pilota automatico continua a giocare)
      setAudioPaused(document.hidden || pausedRef.current || platformPausedRef.current);
      if (document.hidden) {
        clearInput();
        const state = gameStateRef.current;
        // con il pilota automatico la partita continua anche mentre si guarda altro
        if (state && !storeRef.current.settings.autoPlay && !state.gameOver && !state.levelUpPending && !state.revivePending && !pausedRef.current && countdownRef.current <= 0 && performance.now() > adGuardUntilRef.current) setPausedState(true);
      }
    };

    // Touch: trascina il dito in qualsiasi punto per muovere la nave (controllo analogico)
    const MAX_DRAG = 56;
    const updateTouchDir = () => {
      const joy = joystickRef.current;
      const state = gameStateRef.current;
      if (!state) return;
      const dx = joy.currentX - joy.startX, dy = joy.currentY - joy.startY;
      const d = Math.hypot(dx, dy);
      if (d < 8) { state.touchDir = null; return; }
      const k = Math.min(1, d / MAX_DRAG) / d;
      state.touchDir = { x: dx * k, y: dy * k };
    };
    const onTouchStart = (e: TouchEvent) => {
      e.preventDefault();
      if (joystickRef.current.id !== null) return;
      const touch = e.changedTouches[0];
      joystickRef.current = { active: true, id: touch.identifier, startX: touch.clientX, startY: touch.clientY, currentX: touch.clientX, currentY: touch.clientY };
      resumeAudio();
    };
    const onTouchMove = (e: TouchEvent) => {
      e.preventDefault();
      const joy = joystickRef.current;
      for (let i = 0; i < e.changedTouches.length; i++) {
        const touch = e.changedTouches[i];
        if (touch.identifier !== joy.id) continue;
        joy.currentX = touch.clientX; joy.currentY = touch.clientY;
        // il centro segue il dito se si trascina oltre il bordo: cambiare direzione e' immediato
        const dx = joy.currentX - joy.startX, dy = joy.currentY - joy.startY;
        const d = Math.hypot(dx, dy);
        if (d > MAX_DRAG * 1.6) { const k = (d - MAX_DRAG * 1.6) / d; joy.startX += dx * k; joy.startY += dy * k; }
        updateTouchDir();
      }
    };
    const onTouchEnd = (e: TouchEvent) => {
      const joy = joystickRef.current;
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === joy.id) { clearInput(); break; }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', clearInput);
    document.addEventListener('visibilitychange', handleVisibility);
    canvas?.addEventListener('touchstart', onTouchStart, { passive: false });
    canvas?.addEventListener('touchmove', onTouchMove, { passive: false });
    canvas?.addEventListener('touchend', onTouchEnd);
    canvas?.addEventListener('touchcancel', onTouchEnd);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', clearInput);
      document.removeEventListener('visibilitychange', handleVisibility);
      canvas?.removeEventListener('touchstart', onTouchStart);
      canvas?.removeEventListener('touchmove', onTouchMove);
      canvas?.removeEventListener('touchend', onTouchEnd);
      canvas?.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [screen, togglePause, handleLevelUpChoice, setPausedState, closeChest, handleReroll, handleSkipLevelUp, toggleAutoPlay]);

  // Se compare un pannello (level up, pausa, ecc.) il dito sollevato sopra di esso non arriva al canvas
  useEffect(() => {
    if (levelUpPending || paused || gameOver || revivePending || chestRewards) {
      const state = gameStateRef.current;
      if (state) { state.keys.clear(); state.touchDir = null; }
      joystickRef.current = { ...joystickRef.current, active: false, id: null };
    }
  }, [levelUpPending, paused, gameOver, revivePending, chestRewards]);

  useEffect(() => () => { stopGameLoop(); }, [stopGameLoop]);

  useEffect(() => {
    document.getElementById('root')?.scrollTo?.(0, 0);
    // Controlla gli obiettivi quando il giocatore torna alla home (completamento retroattivo)
    const current = storeRef.current;
    if (screen === 'home' && current.userProfile) {
      const profile = { ...current.userProfile };
      const updatedProfile = checkAndCompleteAchievements(profile as any, current.settings.speedBoostTimer) as any;
      if (JSON.stringify(profile) !== JSON.stringify(updatedProfile)) commitStore({ ...current, userProfile: updatedProfile });
    }
  }, [screen, commitStore]);

  /** settore appena vinto, con un altro ancora da giocare dopo */
  const wonSector = finalStats.victory && lastModeRef.current === 'sectors' && lastSectorRef.current + 1 < SECTOR_COUNT;
  const goTo = (next: Screen) => { setShowModeSelection(false); setShowSectors(false); setScreen(next); };

  // ---------------------------------------------------------------------------
  // SELEZIONE MODALITA'
  // ---------------------------------------------------------------------------
  if (showModeSelection && showSectors && screen === 'home') {
    return (
      <SectorScreen lang={lang} cleared={store.sectorsCleared || 0} busy={isStartingGame} onBack={() => setShowSectors(false)} right={<Currency store={store} compact />} onPlay={(i) => { void startRun('sectors', i); }}>
        {isStartingGame && (
          <div className="vs-status" role="status" aria-live="polite"><span className="vs-spinner" aria-hidden="true" />{L(lang, 'Preparazione partita…', 'Preparing your run…', 'Preparando partida…', 'Préparation de la partie…', '正在准备游戏…')}</div>
        )}
      </SectorScreen>
    );
  }
  if (showModeSelection && screen === 'home') {
    const sectorsCleared = store.sectorsCleared || 0, sectorNow = Math.min(sectorsCleared, SECTOR_COUNT - 1);
    const maxWaveReached = store.userProfile?.maxWave || 0;
    const recommended = recommendedMode(sectorsCleared);
    const xmasDays = Math.ceil(msUntilChristmasEnd() / 86400000);
    const modes: { id: GameMode; unlocked: boolean; need: number; accent: string; title: string; desc: string; art: React.ReactNode; badge: string }[] = [
      ...(isChristmasEventActive() ? [{
        id: 'christmas' as const, unlocked: true, need: 0, accent: 'xmas',
        title: L(lang, 'Evento di Natale', 'Christmas Event', 'Evento de Navidad', 'Événement de Noël', '圣诞活动'),
        desc: L(lang, '15 ondate di nemici natalizi, 3 mini boss e 3 boss. Il boss finale è Babbo Natale!', '15 waves of festive foes, 3 mini bosses and 3 bosses. The final boss is Santa!', '15 oleadas de enemigos navideños, 3 mini jefes y 3 jefes. ¡El jefe final es Papá Noel!', '15 vagues d’ennemis festifs, 3 mini boss et 3 boss. Le boss final est le Père Noël !', '15波圣诞敌人、3个小头目和3个头目。最终头目是圣诞老人！'),
        art: (
          <div className="vs-mode-bosses vs-mode-bosses--xmas">
            {CHRISTMAS_BOSSES.map((b) => (
              <img key={b} src={`${ASSET_BASE_URL}assets/icons/${assetName(b)}.webp`} alt="" width={40} height={40} loading="lazy" decoding="async" draggable={false} />
            ))}
          </div>
        ),
        badge: lang === 'pl' ? `Do 10 stycznia · zostało ${xmasDays} d` : L(lang, `Fino al 10 gennaio · ancora ${xmasDays} g`, `Until January 10 · ${xmasDays}d left`, `Hasta el 10 de enero · quedan ${xmasDays} d`, `Jusqu’au 10 janvier · encore ${xmasDays} j`, `截至1月10日 · 剩余${xmasDays}天`),
      }] : []),
      {
        id: 'sectors' as const, unlocked: true, need: 0, accent: 'cyan',
        title: L(lang, 'Settori', 'Sectors', 'Sectores', 'Secteurs', '星区'),
        desc: L(lang, 'Missioni brevi, ognuna col suo pianeta, i suoi nemici e i suoi boss. Vincine una per sbloccare la successiva.', 'Short missions, each with its own planet, enemies and bosses. Win one to unlock the next.', 'Misiones cortas, cada una con su planeta, sus enemigos y sus jefes. Gana una para desbloquear la siguiente.', 'Des missions courtes, chacune avec sa planète, ses ennemis et ses boss. Gagnes-en une pour débloquer la suivante.', '短任务，每个都有自己的行星、敌人和Boss。获胜后解锁下一个。'),
        art: <SectorPlanet index={sectorNow} size={118} className="vs-mode-planet" />,
        badge: sectorsCleared >= SECTOR_COUNT ? L(lang, 'Tutti i settori completati', 'All sectors completed', 'Todos los sectores completados', 'Tous les secteurs terminés', '所有星区已完成') : `${sectorNow + 1}/${SECTOR_COUNT} · ${sectorName(sectorNow, lang)}`,
      },
      {
        id: 'normal' as const, unlocked: true, need: 0, accent: 'teal',
        title: t(lang, 'normal_mode'), desc: t(lang, 'normal_mode_desc'),
        art: <ShipIcon shipType={store.currentShip} color="#62f5cf" size={96} className="vs-mode-ship" eager />,
        badge: maxWaveReached > 0 ? `${t(lang, 'best_wave')}: ${maxWaveReached}` : clean(t(lang, 'mode_unlocked')),
      },
      {
        id: 'boss_rush' as const, unlocked: maxWaveReached >= 5, need: 5, accent: 'red',
        title: t(lang, 'boss_rush'), desc: `${t(lang, 'boss_rush_desc')} ${L(lang, 'Potenziamenti del negozio disattivati.', 'Shop upgrades disabled.', 'Mejoras de la tienda desactivadas.', 'Améliorations de la boutique désactivées.', '商店升级不生效。')}`,
        art: (
          <div className="vs-mode-bosses">
            {BOSS_ICON_LIST.map((b) => (
              <img key={b} src={`${ASSET_BASE_URL}assets/icons/${assetName(b)}.webp`} alt="" width={40} height={40} loading="lazy" decoding="async" draggable={false} />
            ))}
          </div>
        ),
        badge: clean(t(lang, 'mode_unlocked')),
      },
      {
        id: 'endless' as const, unlocked: maxWaveReached >= 40, need: 40, accent: 'violet',
        title: t(lang, 'endless_mode'), desc: t(lang, 'endless_mode_desc'),
        art: <div className="vs-mode-glyph"><InfinityIcon size={64} strokeWidth={1.6} /></div>,
        badge: clean(t(lang, 'mode_unlocked')),
      },
    ];

    return (
      <div className="vs-screen vs-screen--mode">
        <TopBar title={t(lang, 'select_mode')} onBack={() => setShowModeSelection(false)} lang={lang} right={<Currency store={store} compact />} />
        <main className="vs-content vs-content--center">
          <p className="vs-eyebrow">{L(lang, 'SCEGLI LA TUA MISSIONE', 'SELECT YOUR MISSION', 'ELIGE TU MISIÓN', 'CHOISIS TA MISSION', '选择你的任务')}</p>
          <div className={`vs-mode-grid${modes.length > 3 ? ' vs-mode-grid--4' : ''}${modes.length > 4 ? ' vs-mode-grid--5' : ''}`}>
            {modes.map((m) => (
              <button
                key={m.id}
                type="button"
                className={`vs-mode-card vs-accent-${m.accent}${m.unlocked ? '' : ' is-locked'}`}
                disabled={!m.unlocked || isStartingGame}
                onClick={() => { if (!m.unlocked) return; if (m.id === 'sectors') setShowSectors(true); else void startRun(m.id); }}
              >
                {m.id === recommended && <span className="vs-mode-tip">{L(lang, 'Consigliato', 'Recommended', 'Recomendado', 'Conseillé', '推荐')}</span>}
                <div className="vs-mode-art">{m.art}{!m.unlocked && <span className="vs-mode-lock"><Lock size={26} /></span>}</div>
                <h2 className="vs-mode-title">{m.title}</h2>
                <p className="vs-mode-desc">{m.desc}</p>
                {m.unlocked ? (
                  <span className="vs-mode-badge"><Check size={14} />{m.badge}</span>
                ) : (
                  <span className="vs-mode-progress">
                    <span className="vs-mode-progress-label">
                      {lang === 'pl' ? `Odblokuj na fali ${m.need}` : L(lang, `Sblocca all'ondata ${m.need}`, `Unlock at wave ${m.need}`, `Desbloquear en la oleada ${m.need}`, `Débloquer à la vague ${m.need}`, `第${m.need}波解锁`)}
                      <b>{Math.min(maxWaveReached, m.need)}/{m.need}</b>
                    </span>
                    <span className="vs-progress"><span style={{ width: `${Math.min(100, (maxWaveReached / m.need) * 100)}%` }} /></span>
                  </span>
                )}
                {m.unlocked && <span className="vs-mode-cta"><Play size={16} fill="currentColor" />{L(lang, 'GIOCA', 'PLAY', 'JUGAR', 'JOUER', '开始')}</span>}
              </button>
            ))}
          </div>
          {isStartingGame && (
            <div className="vs-status" role="status" aria-live="polite">
              <span className="vs-spinner" aria-hidden="true" />
              {L(lang, 'Preparazione partita…', 'Preparing your run…', 'Preparando partida…', 'Préparation de la partie…', '正在准备游戏…')}
            </div>
          )}
          {gameLoadError && !isStartingGame && (
            <p className="vs-error" role="alert">
              {L(lang, 'Impossibile caricare la partita. Controlla la connessione e riprova.', 'Could not load the game. Check your connection and try again.', 'No se pudo cargar la partida. Comprueba la conexión e inténtalo de nuevo.', 'Impossible de charger la partie. Vérifiez votre connexion et réessayez.', '无法加载游戏。请检查网络连接后重试。')}
            </p>
          )}
        </main>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // HOME
  // ---------------------------------------------------------------------------
  if (screen === 'home') {
    const missionsClaimable = countClaimable();
    // pallino sul regalo finche' la ricompensa di oggi non e' stata presa
    let dailyReady = false; try { dailyReady = hasUnclaimedReward(getLoginRewardsState()); } catch { /* ignora */ }
    const unclaimedAchievements = store.userProfile?.completedAchievements?.filter(c => !c.claimed).length || 0;
    const currentShipInfo = SHIPS.find(s => s.type === store.currentShip) || SHIPS[0];
    const boostActive = store.settings.speedMultiplier === 2 && store.settings.speedBoostTimer > 0 && !store.settings.speedBoostPaused;
    const boostPaused = store.settings.speedBoostPaused && store.settings.speedBoostTimer > 0;
    // Nella barra le etichette sono brevi (le celle sono strette sui telefoni); il nome completo resta nel titolo
    // del pulsante e nella finestra che si apre. Prima "Ricompensa Giornaliera" diventava "Ricom…".
    const dock = [
      { key: 'shop', label: clean(t(lang, 'shop')), title: clean(t(lang, 'shop')), icon: <ShoppingBag size={20} />, onClick: () => goTo('shop'), tone: 'violet' },
      { key: 'daily', label: L(lang, 'Premio', 'Daily', 'Regalo', 'Cadeau', '每日'), title: clean(t(lang, 'daily_reward')), icon: <Gift size={20} />, onClick: () => setShowDailyRewardModal(true), tone: 'gold', badge: dailyReady ? 1 : 0 },
      { key: 'events', label: L(lang, 'Missioni', 'Missions', 'Misiones', 'Missions', '任务'), title: clean(t(lang, 'daily_events')), icon: <CalendarDays size={20} />, onClick: () => setShowDailyEventsModal(true), tone: 'green', badge: missionsClaimable },
      { key: 'achievements', label: L(lang, 'Obiettivi', 'Awards', 'Logros', 'Succès', '成就'), title: clean(t(lang, 'achievements')), icon: <Target size={20} />, onClick: () => setShowAchievementsModal(true), tone: 'orange', badge: unclaimedAchievements },
      { key: 'speed', label: L(lang, 'Velocità', 'Speed', 'Velocidad', 'Vitesse', '速度'), title: clean(t(lang, 'speed_select')), icon: <Zap size={20} />, onClick: () => setShowSpeedModal(true), tone: 'cyan' },
      { key: 'leaderboard', label: L(lang, 'Record', 'Ranks', 'Ranking', 'Top', '排行'), title: clean(t(lang, 'leaderboard')), icon: <Trophy size={20} />, onClick: () => setShowLeaderboardModal(true), tone: 'gold' },
      { key: 'profile', label: clean(t(lang, 'profile')), title: clean(t(lang, 'profile')), icon: <UserRound size={20} />, onClick: () => setShowProfileModal(true), tone: 'violet' },
    ];

    const banner = homeBanner(store.sectorsCleared || 0, isChristmasEventActive());
    return (
      <div className="vs-screen vs-screen--home">
        <header className="vs-home-top">
          <button type="button" className="vs-profile-pill" onClick={() => setShowProfileModal(true)}>
            <Avatar value={store.userProfile?.avatar} size={28} className="vs-profile-avatar" />
            <span className="vs-profile-name">{store.userProfile?.name && store.userProfile.name !== 'Giocatore Locale' ? store.userProfile.name : L(lang, 'Pilota', 'Pilot', 'Piloto', 'Pilote', '飞行员')}</span>
          </button>
          <div className="vs-home-top-right">
            {(boostActive || boostPaused) && (
              <button
                type="button"
                className={`vs-chip vs-chip--boost${boostPaused ? ' is-paused' : ''}`}
                title={clean(t(lang, 'speed_boost_active'))}
                onClick={() => {
                  const current = storeRef.current;
                  commitStore({ ...current, settings: { ...current.settings, speedMultiplier: boostPaused ? 2.0 : 1.0, speedBoostPaused: !boostPaused } });
                }}
              >
                {boostPaused ? <Play size={14} /> : <Zap size={14} />}x2 · {formatTime(store.settings.speedBoostTimer)}
              </button>
            )}
            <Currency store={store} />
            <SoundButton muted={muted} onToggle={toggleSound} lang={lang} />
          </div>
        </header>

        <main className="vs-home-main">
          <section className="vs-hero">
            <div className="vs-hero-ship" style={{ ['--ship-glow' as any]: currentShipInfo.color }}>
              <span className="vs-hero-ring" aria-hidden="true" />
              <ShipIcon shipType={store.currentShip} color={currentShipInfo.color} size={220} className="vs-hero-img" eager />
            </div>
            <h1 className="vs-logo">
              <span className="vs-logo-top">VOID</span>
              <span className="vs-logo-bottom">SURVIVORS</span>
            </h1>
          </section>

          <nav className="vs-menu" aria-label="Menu">
            <button type="button" className="vs-btn vs-btn--primary vs-btn--xl vs-start" onClick={() => { resumeAudio(); setShowModeSelection(true); }}>
              <Rocket size={22} aria-hidden="true" />{clean(t(lang, 'startRun'))}
            </button>
            {banner?.kind === 'christmas' && (
              <button type="button" className="vs-xmas-banner" onClick={() => { resumeAudio(); setShowModeSelection(true); }}>
                <img src={`${ASSET_BASE_URL}assets/icons/boss_santa.webp`} alt="" width={44} height={44} draggable={false} />
                <span className="vs-xmas-banner-text">
                  <b>{L(lang, 'Evento di Natale', 'Christmas Event', 'Evento de Navidad', 'Événement de Noël', '圣诞活动')}</b>
                  <small>{L(lang, 'Sconfiggi Babbo Natale · fino al 10 gennaio', 'Defeat Santa · until January 10', 'Derrota a Papá Noel · hasta el 10 de enero', 'Bats le Père Noël · jusqu’au 10 janvier', '击败圣诞老人 · 截至1月10日')}</small>
                </span>
                <Gift size={22} aria-hidden="true" />
              </button>
            )}
            {banner?.kind === 'sector' && (
              <button type="button" className="vs-xmas-banner vs-sector-banner" style={{ ['--accent' as any]: sectorColor(banner.sector) }} onClick={() => { resumeAudio(); setShowModeSelection(true); setShowSectors(true); }}>
                <SectorPlanet index={banner.sector} size={44} />
                <span className="vs-xmas-banner-text">
                  <b>{L(lang, 'Settore', 'Sector', 'Sector', 'Secteur', '星区')} {banner.sector + 1}</b>
                  <small>{sectorName(banner.sector, lang)} · {L(lang, '3 boss in 8 minuti', '3 bosses in 8 minutes', '3 jefes en 8 minutos', '3 boss en 8 minutes', '8分钟3个Boss')}</small>
                </span>
                <Play size={20} fill="currentColor" aria-hidden="true" />
              </button>
            )}
            <div className="vs-menu-grid">
              <button type="button" className="vs-menu-btn" onClick={() => goTo('upgrades')}>
                <span className="vs-menu-icon vs-tone-orange"><Zap size={20} /></span>{t(lang, 'upgrades')}
              </button>
              <button type="button" className="vs-menu-btn" onClick={() => goTo('ships')}>
                <span className="vs-menu-icon vs-tone-violet"><Rocket size={20} /></span>{t(lang, 'astronavi')}
              </button>
              <button type="button" className="vs-menu-btn" onClick={() => goTo('settings')}>
                <span className="vs-menu-icon vs-tone-cyan"><Settings2 size={20} /></span>{t(lang, 'settings')}
              </button>
            </div>
          </nav>
        </main>

        <footer className="vs-dock" aria-label="Extra">
          {dock.map((d) => (
            <button key={d.key} type="button" className={`vs-dock-btn vs-tone-${d.tone}`} onClick={d.onClick} title={d.title} aria-label={d.title}>
              <span className="vs-dock-icon">{d.icon}{d.badge ? <span className="vs-badge">{d.badge > 99 ? '99+' : d.badge}</span> : null}</span>
              <span className="vs-dock-label">{d.label}</span>
            </button>
          ))}
        </footer>

        <React.Suspense fallback={null}>
          {showProfileModal && <ProfileModal store={store} setStore={commitStore} lang={lang} onClose={() => setShowProfileModal(false)} />}
          {showLeaderboardModal && <LeaderboardModal store={store} lang={lang} onClose={() => setShowLeaderboardModal(false)} />}
          {showAchievementsModal && <AchievementsModal store={store} setStore={commitStore} lang={lang} onClose={() => setShowAchievementsModal(false)} />}
          {showDailyRewardModal && <DailyRewardModal store={store} setStore={commitStore} lang={lang} onClose={() => setShowDailyRewardModal(false)} />}
          {showDailyEventsModal && <DailyEventsModal store={store} setStore={commitStore} lang={lang} onClose={() => setShowDailyEventsModal(false)} />}
        </React.Suspense>

        {showSpeedModal && (() => {
          const bosses = store.userProfile?.totalBossesDefeated || 0;
          // senza pubblicita' con premio ne' acquisti sulla piattaforma, x2 si sblocca come su itch.io (8 boss)
          const adsOk = playgama.isRewardedSupported();
          const payOk = !!iapPrices;
          const speedOptions = [
            { value: 1, label: clean(t(lang, 'speed_normal')), unlocked: true, note: '' },
            // x1.5: sconfiggendo il 4o boss. x2: con una pubblicita' (10 minuti) o comprato per sempre nel negozio
            { value: 1.5, label: clean(t(lang, 'speed_fast')), unlocked: bosses >= 4, note: L(lang, 'Sconfiggi il quarto boss per sbloccare x1.5', 'Defeat the fourth boss to unlock x1.5', 'Derrota al cuarto jefe para desbloquear x1.5', 'Bats le quatrième boss pour débloquer x1.5', '击败第四个Boss解锁x1.5') },
            // itch.io: niente pubblicita' ne' acquisti, quindi x2 si sblocca sconfiggendo tutti gli 8 boss
            isItch
              ? { value: 2, label: clean(t(lang, 'speed_ultra')), unlocked: bosses >= 8, note: L(lang, 'Sconfiggi tutti gli 8 boss per sbloccare x2', 'Defeat all 8 bosses to unlock x2', 'Derrota a los 8 jefes para desbloquear x2', 'Bats les 8 boss pour débloquer x2', '击败全部8个头目解锁x2') }
              : { value: 2, label: clean(t(lang, 'speed_ultra')), unlocked: !!store.speedX2Owned || store.settings.speedBoostTimer > 0 || (!adsOk && !payOk && bosses >= 8),
                  note: adsOk ? t(lang, 'speed_requirement_ads') : payOk ? L(lang, 'x2 per sempre nel negozio', 'x2 forever in the shop', 'x2 para siempre en la tienda', 'x2 pour toujours dans la boutique', '商店永久x2') : L(lang, 'Sconfiggi tutti gli 8 boss per sbloccare x2', 'Defeat all 8 bosses to unlock x2', 'Derrota a los 8 jefes para desbloquear x2', 'Bats les 8 boss pour débloquer x2', '击败全部8个头目解锁x2') },
          ];
          return (
            <div className="vs-modal-backdrop" onClick={() => setShowSpeedModal(false)}>
              <div className="vs-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
                <div className="vs-modal-head">
                  <h2><Zap size={20} />{clean(t(lang, 'speed_select'))}</h2>
                  <button type="button" className="vs-icon-btn" onClick={() => setShowSpeedModal(false)} aria-label="Close"><X size={20} /></button>
                </div>
                <div className="vs-panel vs-panel--inset vs-center">
                  <span className="vs-muted">{t(lang, 'speed_current')}</span>
                  <strong className="vs-big">x{store.settings.speedMultiplier}</strong>
                  {store.settings.speedMultiplier > 1 && store.settings.speedBoostTimer > 0 && (
                    <span className="vs-muted"><Timer size={14} /> {formatTime(store.settings.speedBoostTimer)}</span>
                  )}
                </div>
                <div className="vs-stack">
                  {speedOptions.map((o) => (
                    <button
                      key={o.value}
                      type="button"
                      disabled={!o.unlocked}
                      className={`vs-option${store.settings.speedMultiplier === o.value ? ' is-active' : ''}`}
                      onClick={() => {
                        const current = storeRef.current;
                        if (o.value === 2) {
                          commitStore({ ...current, settings: { ...current.settings, speedMultiplier: 2.0, speedBoostPaused: false } });
                        } else {
                          commitStore({ ...current, settings: { ...current.settings, speedMultiplier: o.value, speedBoostTimer: 0, speedBoostPaused: false } });
                        }
                      }}
                    >
                      <span className="vs-option-main">{o.unlocked ? (store.settings.speedMultiplier === o.value ? <Check size={18} /> : <Zap size={18} />) : <Lock size={18} />}{o.label}</span>
                      {!o.unlocked && <span className="vs-option-note">{o.note}</span>}
                      {o.unlocked && o.value === 2 && !isItch && <span className="vs-option-note">{store.speedX2Owned ? clean(t(lang, 'speed_permanent_unlock')) : formatTime(store.settings.speedBoostTimer)}</span>}
                    </button>
                  ))}
                </div>
                {!store.speedX2Owned && !isItch && (adsOk || payOk) && (
                  <div className="vs-panel vs-panel--inset vs-center">
                    {adsOk && (<>
                      <span>{t(lang, 'speed_requirement_ads')}</span>
                      <button type="button" className="vs-btn vs-btn--gold" onClick={watchSpeedAd}>
                        <Clapperboard size={18} />{clean(t(lang, 'speed_activate_ads'))}
                      </button>
                    </>)}
                    {payOk && (
                      <button type="button" className="vs-btn vs-btn--primary" onClick={() => { setShowSpeedModal(false); goTo('shop'); }}>
                        <ShoppingBag size={18} />{L(lang, 'x2 per sempre nel negozio', 'x2 forever in the shop', 'x2 para siempre en la tienda', 'x2 pour toujours dans la boutique', '商店永久x2')}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })()}
        {adNotice && <div className={`vs-toast${screen === 'home' ? ' vs-toast--top' : ''}`} role="status">{adNotice}</div>}
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // POTENZIAMENTI
  // ---------------------------------------------------------------------------
  if (screen === 'upgrades') {
    const coinUpgrades = [
      { type: 'maxHp' as const, nameKey: 'hp', icon: 'passive_neutronium_heart', color: '#ff738d', unit: ' HP', format: (v: number) => (v || 100).toFixed(0), increment: '+5' },
      { type: 'shipSpeed' as const, nameKey: 'stat_speed', icon: 'passive_ionic_thrusters', color: '#55e8e1', unit: '', format: (v: number) => (v || 200).toFixed(0), increment: '+1' },
      { type: 'defense' as const, nameKey: 'stat_defense', icon: 'passive_plating', color: '#79baff', unit: '', format: (v: number) => (v || 0).toFixed(1), increment: '+0.1' },
      { type: 'critChance' as const, nameKey: 'stat_crit_chance', icon: 'passive_stellar_fortune', color: '#f4c879', unit: '%', format: (v: number) => (v || 0).toFixed(1), increment: '+0.1%' },
      { type: 'critDamage' as const, nameKey: 'stat_crit_damage', icon: 'passive_fusion_core', color: '#ff8f6b', unit: '%', format: (v: number) => (v || 150).toFixed(0), increment: '+1%' },
      { type: 'regeneration' as const, nameKey: 'stat_regeneration', icon: 'passive_regen_core', color: '#74e0b3', unit: '/s', format: (v: number) => (v || 0).toFixed(2), increment: '+0.01' },
    ];
    const diamondUpgrades = [
      { type: 'luck' as DiamondUpgradeType, nameKey: 'stat_luck', icon: 'passive_stellar_fortune', color: '#91d690', unit: '%', format: (v: number) => (v || 0).toFixed(0), increment: '+1%' },
      { type: 'expBonus' as DiamondUpgradeType, nameKey: 'stat_exp', icon: 'passive_galactic_crown', color: '#d8a2ff', unit: '%', format: (v: number) => (v || 0).toFixed(0), increment: '+1%' },
    ];

    const renderStatCard = (u: { type: UpgradeStat; nameKey: string; icon: string; color: string; unit: string; format: (v: number) => string; increment: string }, value: number, level: number, maxLevel: number, currency: 'coin' | 'gem') => {
      const isMaxed = level >= maxLevel;
      const { levels, cost } = bulkPrice(store, u.type, buyCount);
      const onBuy = () => { const r = bulkBuy(storeRef.current, u.type, buyCount); if (r) commitStore(r.store); };
      const canAfford = (currency === 'coin' ? store.coins : store.diamonds) >= cost;
      return (
        <div className="vs-card vs-stat-card" style={{ ['--accent' as any]: u.color }}>
          <div className="vs-stat-head">
            <AbilityIcon type={u.icon} color={u.color} size={42} />
            <div>
              <h3 className="vs-card-title">{t(lang, u.nameKey).replace(/^[A-Z ]+ \/ /, '')}</h3>
              <p className="vs-stat-value">{u.format(value)}{u.unit}</p>
            </div>
          </div>
          <div className="vs-stat-meta">
            <span>{t(lang, 'level')} {level}/{maxLevel}</span>
            <span className="vs-plus">{u.increment}</span>
          </div>
          <span className="vs-progress"><span style={{ width: `${Math.min(100, (level / Math.max(1, maxLevel)) * 100)}%` }} /></span>
          <button type="button" className={`vs-btn vs-btn--sm vs-btn--block ${isMaxed ? 'vs-btn--done' : canAfford ? 'vs-btn--accent' : 'vs-btn--muted'}`} disabled={isMaxed || !canAfford} onClick={onBuy}>
            {isMaxed ? t(lang, 'maxLevel') : <>{buyCount !== 1 && <b className="vs-buy-n">+{levels}</b>}{currency === 'coin' ? <Coins size={15} /> : <Gem size={15} />}{cost.toLocaleString()}</>}
          </button>
        </div>
      );
    };

    return (
      <div className="vs-screen">
        <TopBar title={t(lang, 'upgrades')} icon={<Zap size={22} />} onBack={() => goTo('home')} lang={lang} right={<Currency store={store} compact />} />
        <main className="vs-content">
          <div className="vs-tabs" role="tablist">
            {(['general', 'active', 'passive'] as const).map(tab => (
              <button key={tab} type="button" role="tab" aria-selected={upgradeTab === tab} className={`vs-tab${upgradeTab === tab ? ' is-active' : ''}`} onClick={() => setUpgradeTab(tab)}>
                {tab === 'general' ? <Settings2 size={16} /> : tab === 'active' ? <Swords size={16} /> : <Shield size={16} />}
                {tab === 'general' ? t(lang, 'upgrades') : tab === 'active' ? t(lang, 'abilities') : t(lang, 'passive')}
              </button>
            ))}
          </div>

          {upgradeTab === 'general' && (
            <>
              {/* quanti livelli comprare a ogni tocco: alcune statistiche ne hanno 1000 */}
              <div className="vs-buy-count" role="group" aria-label={L(lang, 'Livelli per acquisto', 'Levels per purchase', 'Niveles por compra', 'Niveaux par achat', '每次购买等级数')}>
                <span className="vs-muted">{L(lang, 'Compra', 'Buy', 'Comprar', 'Acheter', '购买')}</span>
                {([1, 10, 'max'] as const).map(n => (
                  <button key={n} type="button" className={`vs-tab${buyCount === n ? ' is-active' : ''}`} aria-pressed={buyCount === n} onClick={() => setBuyCount(n)}>{n === 'max' ? 'MAX' : `×${n}`}</button>
                ))}
              </div>
              <h2 className="vs-section-title vs-text-gold"><Coins size={18} />{clean(t(lang, 'coin_upgrades'))}</h2>
              <div className="vs-grid vs-grid--stats">
                {coinUpgrades.map(u => {
                  const value = u.type === 'maxHp' ? (store.stats.maxHp || 100) : (store.stats[u.type] || 0);
                  const level = u.type === 'maxHp' ? (store.upgrades.maxHp?.level || 0) : getStatLevel(u.type as CoinUpgradeType, value);
                  const maxLevel = u.type === 'maxHp' ? (store.upgrades.maxHp?.maxLevel || 500) : getStatMaxLevel(u.type as CoinUpgradeType);
                  return <React.Fragment key={u.type}>{renderStatCard(u, value, level, maxLevel, 'coin')}</React.Fragment>;
                })}
              </div>
              <h2 className="vs-section-title vs-text-cyan"><Gem size={18} />{clean(t(lang, 'diamond_upgrades'))}</h2>
              <div className="vs-grid vs-grid--stats">
                {diamondUpgrades.map(u => {
                  const value = store.stats[u.type] || 0;
                  const level = getStatLevel(u.type, value);
                  return <React.Fragment key={u.type}>{renderStatCard(u, value, level, getStatMaxLevel(u.type), 'gem')}</React.Fragment>;
                })}
              </div>
            </>
          )}

          {upgradeTab === 'active' && (
            <>
            {/* Elenco delle armi del gioco (prima c'era un "COMING SOON" che faceva sembrare la schermata incompiuta) */}
            <div className="vs-panel vs-panel--soon">
              <span className="vs-muted">{L(lang, 'Le armi che puoi trovare nei level up. Al livello massimo, uno scrigno le fa evolvere.', 'Weapons you can find when you level up. At max level, a chest evolves them.', 'Armas que puedes encontrar al subir de nivel. Al nivel máximo, un cofre las hace evolucionar.', 'Armes que tu peux trouver en montant de niveau. Au niveau max, un coffre les fait évoluer.', '升级时可获得的武器。满级后，宝箱会让它们进化。')}</span>
            </div>
            <div className="vs-grid vs-grid--abilities">
              {ACTIVE_ABILITIES.map(type => {
                const info = getAbilityInfo(type);
                return (
                  <div key={type} className="vs-card vs-ability-card is-info" style={{ ['--accent' as any]: info.color }}>
                    <AbilityIcon type={type} color={info.color} size={56} />
                    <h3 className="vs-card-title">{t(lang, info.name)}</h3>
                    {EVOLUTIONS[type] && (
                      <span className="vs-evo-recipe" title={L(lang, 'Livello massimo + scrigno di un boss o mini boss', 'Max level + a chest from a boss or mini boss', 'Nivel máximo + cofre de jefe o minijefe', 'Niveau max + coffre de boss ou mini-boss', '满级+Boss或小Boss宝箱')}>
                        <Sparkles size={13} />{L(lang, 'Livello max', 'Max level', 'Nivel máx.', 'Niveau max', '满级')} → <b>{getEvolutionName(type, lang)}</b>
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
            </>
          )}

          {upgradeTab === 'passive' && (
            <>
              <div className="vs-panel vs-panel--soon">
                <span className="vs-muted">{L(lang, 'I potenziamenti passivi che puoi trovare nei level up.', 'Passive upgrades you can find when you level up.', 'Mejoras pasivas que puedes encontrar al subir de nivel.', 'Améliorations passives que tu peux trouver en montant de niveau.', '升级时可获得的被动强化。')}</span>
              </div>
              <div className="vs-grid vs-grid--abilities">
                {PASSIVE_ABILITIES.map(type => {
                  const info = getAbilityInfo(type);
                  return (
                    <div key={type} className="vs-card vs-ability-card is-info" style={{ ['--accent' as any]: info.color }}>
                      <AbilityIcon type={type} color={info.color} size={48} />
                      <h3 className="vs-card-title">{t(lang, info.name)}</h3>
                      <p className="vs-card-desc">{t(lang, info.description)}</p>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </main>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // ASTRONAVI
  // ---------------------------------------------------------------------------
  // Scheda di un'astronave (usata dall'hangar e dal negozio)
  const renderShipCard = (ship: typeof SHIPS[number]) => {
    const owned = !!store.ships[ship.type as keyof typeof store.ships];
    const selected = store.currentShip === ship.type;
    const abilityInfo = getAbilityInfo(ship.ability as AbilityType);
    const canAfford = store.coins >= ship.price;
    return (
      <article key={ship.type} className={`vs-card vs-ship-card${selected ? ' is-selected' : ''}${owned ? '' : ' is-locked'}`} style={{ ['--accent' as any]: ship.color }}>
        {selected && <span className="vs-ship-flag"><Check size={13} />{clean(t(lang, 'selected'))}</span>}
        <div className="vs-ship-art">
          <ShipIcon shipType={ship.type} color={ship.color} size={160} className="vs-ship-img" />
        </div>
        <h3 className="vs-ship-name">{t(lang, ship.nameKey)}</h3>
        <div className="vs-ship-ability" style={{ ['--accent' as any]: abilityInfo.color }}>
          <AbilityIcon type={ship.ability} color={abilityInfo.color} size={22} />
          <span>{t(lang, abilityInfo.name)}</span>
        </div>
        {ship.extra && (() => { const extraInfo = getAbilityInfo(ship.extra as AbilityType); return (
          <div className="vs-ship-ability" style={{ ['--accent' as any]: extraInfo.color }}>
            <AbilityIcon type={ship.extra} color={extraInfo.color} size={22} />
            <span>{t(lang, extraInfo.name)}</span>
          </div>
        ); })()}
        {shipBonusText(ship.type, lang).length > 0 && <p className="vs-ship-bonus">{shipBonusText(ship.type, lang).map(line => <span key={line}>{line}</span>)}</p>}
        {!owned && ship.event ? (
          <button type="button" className="vs-btn vs-btn--sm vs-btn--block vs-btn--primary" onClick={() => goTo('shop')}>
            <Gift size={15} />{packTitle(lang, 'christmas_pack')}
          </button>
        ) : !owned && ship.iap && iapPrices ? (
          <button
            type="button"
            className="vs-btn vs-btn--sm vs-btn--block vs-btn--primary"
            disabled={iapBusy}
            onClick={async () => {
              setIapBusy(true);
              const ok = await playgama.purchase(ship.iap!);
              setIapBusy(false);
              // l'astronave si sblocca solo a pagamento riuscito (checklist 2.4.3)
              if (ok) { const current = storeRef.current; commitStore({ ...current, ships: { ...current.ships, [ship.type]: true } }); }
            }}
          >
            <ShoppingBag size={15} />{iapPrices[ship.iap] || '…'} · {clean(t(lang, 'buy_ship'))}
          </button>
        ) : !owned ? (
          <button
            type="button"
            className={`vs-btn vs-btn--sm vs-btn--block ${canAfford ? 'vs-btn--gold' : 'vs-btn--muted'}`}
            disabled={!canAfford}
            onClick={() => {
              const current = storeRef.current;
              if (current.coins < ship.price) return;
              commitStore({ ...current, coins: current.coins - ship.price, ships: { ...current.ships, [ship.type]: true } });
            }}
          >
            <Coins size={15} />{ship.price.toLocaleString()} · {clean(t(lang, 'buy_ship'))}
          </button>
        ) : (
          <button
            type="button"
            className={`vs-btn vs-btn--sm vs-btn--block ${selected ? 'vs-btn--done' : 'vs-btn--accent'}`}
            disabled={selected}
            onClick={() => { const current = storeRef.current; commitStore({ ...current, currentShip: ship.type as any }); }}
          >
            {selected ? <><Check size={15} />{clean(t(lang, 'selected'))}</> : clean(t(lang, 'select'))}
          </button>
        )}
      </article>
    );
  };

  if (screen === 'shop') {
    return (
      <div className="vs-screen">
        <TopBar title={clean(t(lang, 'shop'))} icon={<ShoppingBag size={22} />} onBack={() => goTo('home')} lang={lang} right={<Currency store={store} compact />} />
        <main className="vs-content vs-content--wide">
          {isChristmasEventActive() && (() => {
            const owned = !!store.ships.sleigh_ship;
            const realMoney = !!(iapPrices && iapPrices['christmas_pack']);
            const pk = realMoney ? PACKS.find(p => p.id === 'christmas_pack')! : CHRISTMAS_PACK_DIAMOND_VERSION;
            const canAfford = realMoney || store.diamonds >= CHRISTMAS_PACK_DIAMONDS;
            return (<>
              <h2 className="vs-section-title vs-text-xmas"><Gift size={18} />{L(lang, 'Speciale di Natale', 'Christmas special', 'Especial de Navidad', 'Spécial Noël', '圣诞特惠')}</h2>
              <article className="vs-card vs-xmas-pack">
                <div className="vs-xmas-pack-art"><ShipIcon shipType="sleigh_ship" color="#ff4d5e" size={170} className="vs-ship-img" /></div>
                <div className="vs-xmas-pack-body">
                  <span className="vs-pack-title">{packTitle(lang, 'christmas_pack')}</span>
                  <span className="vs-xmas-pack-until"><Timer size={14} />{L(lang, 'Disponibile fino al 10 gennaio 2027', 'Available until January 10, 2027', 'Disponible hasta el 10 de enero de 2027', 'Disponible jusqu’au 10 janvier 2027', '供应至2027年1月10日')}</span>
                  <span className="vs-pack-items">
                    <span><Rocket size={18} />{t(lang, 'ship_sleigh')}</span>
                    {pk.coins > 0 && <span className="vs-text-gold"><Coins size={18} />{pk.coins.toLocaleString()}</span>}
                    {pk.diamonds > 0 && <span className="vs-text-cyan"><Gem size={18} />{pk.diamonds.toLocaleString()}</span>}
                  </span>
                  <p className="vs-shop-note">{L(lang, 'La slitta di Babbo Natale trasformata in astronave: parte con due armi, Zero Assoluto e Bomba di Antimateria. Resta tua per sempre.', "Santa's sleigh turned into a starship: it starts with two weapons, Absolute Zero and Antimatter Bomb. Yours to keep forever.", 'El trineo de Papá Noel convertido en nave: empieza con dos armas, Cero Absoluto y Bomba de Antimateria. Tuya para siempre.', 'Le traîneau du Père Noël devenu vaisseau : il démarre avec deux armes, Zéro Absolu et Bombe d’Antimatière. À toi pour toujours.', '圣诞老人的雪橇化身飞船：开局拥有两件武器——绝对零度和反物质炸弹。永久拥有。')}</p>
                  {owned ? (
                    <span className="vs-claimed"><Check size={18} />{clean(t(lang, 'owned'))}</span>
                  ) : (
                    <button type="button" className={`vs-btn vs-btn--block ${canAfford ? 'vs-btn--primary' : 'vs-btn--muted'}`} disabled={iapBusy || !canAfford}
                      onClick={async () => {
                        if (realMoney) {
                          setIapBusy(true);
                          const ok = await playgama.purchase('christmas_pack');
                          if (ok) commitStore(grantPack(storeRef.current, pk));
                          setIapBusy(false);
                        } else {
                          const c = storeRef.current;
                          if (c.diamonds < CHRISTMAS_PACK_DIAMONDS || c.ships.sleigh_ship) return;
                          commitStore(grantPack({ ...c, diamonds: c.diamonds - CHRISTMAS_PACK_DIAMONDS }, pk));
                        }
                      }}>
                      {realMoney ? <><ShoppingBag size={16} />{iapPrices!['christmas_pack']}</> : <><Gem size={16} />{CHRISTMAS_PACK_DIAMONDS}</>}
                    </button>
                  )}
                </div>
              </article>
            </>);
          })()}
          {playgama.isRewardedSupported() && (<>
            <h2 className="vs-section-title vs-text-gold"><Clapperboard size={18} />{L(lang, 'Gratis con una pubblicità', 'Free with an ad', 'Gratis con un anuncio', 'Gratuit avec une pub', '看广告免费领取')}</h2>
            <div className="vs-grid vs-grid--exchange">
              {AD_REWARDS.map(r => (
                <article key={r.id} className="vs-card vs-exchange-card">
                  <span className="vs-exchange-coins">{r.coins ? <><Coins size={22} />{r.coins.toLocaleString()}</> : <><Gem size={22} />{r.diamonds}</>}</span>
                  <button type="button" className="vs-btn vs-btn--sm vs-btn--block vs-btn--gold" disabled={iapBusy}
                    onClick={async () => {
                      setIapBusy(true);
                      const ok = await playgama.showRewarded(r.id).catch(() => false);
                      setIapBusy(false);
                      // premio solo se la pubblicita' e' stata vista fino in fondo (checklist 2.2.5)
                      if (ok) { const c = storeRef.current; commitStore({ ...c, coins: c.coins + (r.coins || 0), diamonds: c.diamonds + (r.diamonds || 0) }); }
                    }}>
                    <Clapperboard size={15} />{L(lang, 'Guarda', 'Watch ad', 'Ver', 'Voir', '观看')}
                  </button>
                </article>
              ))}
            </div>
          </>)}
          {iapPrices && (<>
            <h2 className="vs-section-title vs-text-violet"><ShoppingBag size={18} />{L(lang, 'Pacchetti', 'Packs', 'Paquetes', 'Packs', '礼包')}</h2>
            <div className="vs-grid vs-grid--packs">
              {PACKS.filter(pk => pk.id !== 'christmas_pack' && !(pk.id === 'starter_pack' && (store.iapGranted || []).includes('starter_pack')) && !(pk.speed && store.speedX2Owned)).map(pk => (
                <article key={pk.id} className={`vs-card vs-pack-card${pk.id === 'starter_pack' || pk.id === 'mega_pack' ? ' is-special' : ''}`}>
                  <span className="vs-pack-title">{packTitle(lang, pk.id)}</span>
                  <span className="vs-pack-items">
                    {pk.coins > 0 && <span className="vs-text-gold"><Coins size={18} />{pk.coins.toLocaleString()}</span>}
                    {pk.diamonds > 0 && <span className="vs-text-cyan"><Gem size={18} />{pk.diamonds.toLocaleString()}</span>}
                    {pk.ship && <span><Rocket size={18} />{t(lang, SHIPS.find(sh => sh.type === pk.ship)!.nameKey)}</span>}
                    {pk.speed && <span><Zap size={18} />x2 {L(lang, 'per sempre', 'forever', 'para siempre', 'pour toujours', '永久')}</span>}
                  </span>
                  <button type="button" className="vs-btn vs-btn--sm vs-btn--block vs-btn--primary" disabled={iapBusy}
                    onClick={async () => {
                      setIapBusy(true);
                      const ok = await playgama.purchase(pk.id);
                      // consegna solo a pagamento riuscito (2.4.3), poi i consumabili vanno consumati subito (2.4.4)
                      if (ok) { commitStore(grantPack(storeRef.current, pk)); if (pk.consumable) await playgama.consumePurchase(pk.id); }
                      setIapBusy(false);
                    }}>
                    <ShoppingBag size={15} />{iapPrices[pk.id] || '…'}
                  </button>
                </article>
              ))}
            </div>
          </>)}
          <h2 className="vs-section-title vs-text-cyan"><Gem size={18} />{L(lang, 'Cambia diamanti in monete', 'Exchange diamonds for coins', 'Cambia diamantes por monedas', 'Échange tes diamants contre des pièces', '钻石兑换金币')}</h2>
          <div className="vs-grid vs-grid--exchange">
            {DIAMOND_EXCHANGE.map(ex => {
              const can = store.diamonds >= ex.diamonds;
              return (
                <article key={ex.diamonds} className="vs-card vs-exchange-card">
                  <span className="vs-exchange-coins"><Coins size={22} />{ex.coins.toLocaleString()}</span>
                  <button type="button" className={`vs-btn vs-btn--sm vs-btn--block ${can ? 'vs-btn--accent' : 'vs-btn--muted'}`} disabled={!can}
                    onClick={() => { const c = storeRef.current; if (c.diamonds < ex.diamonds) return; commitStore({ ...c, diamonds: c.diamonds - ex.diamonds, coins: c.coins + ex.coins }); }}>
                    <Gem size={15} />{ex.diamonds}
                  </button>
                </article>
              );
            })}
          </div>
          {iapPrices && (<>
            <h2 className="vs-section-title vs-text-gold"><Rocket size={18} />{t(lang, 'astronavi')}</h2>
            <p className="vs-shop-note">{L(lang, 'Astronavi speciali con le armi più forti. Restano tue per sempre.', 'Special ships with the strongest weapons. Yours to keep forever.', 'Naves especiales con las armas más fuertes. Son tuyas para siempre.', 'Vaisseaux spéciaux avec les armes les plus puissantes. À toi pour toujours.', '拥有最强武器的特殊飞船，永久拥有。')}</p>
            <div className="vs-grid vs-grid--ships">
              {SHIPS.filter(sh => sh.iap).map(renderShipCard)}
            </div>
          </>)}
        </main>
      </div>
    );
  }

  if (screen === 'ships') {
    return (
      <div className="vs-screen">
        <TopBar title={t(lang, 'astronavi')} icon={<Rocket size={22} />} onBack={() => goTo('home')} lang={lang} right={<Currency store={store} compact />} />
        <main className="vs-content vs-content--wide">
          <div className="vs-grid vs-grid--ships">
            {SHIPS.filter(sh => !sh.event || store.ships[sh.type as keyof typeof store.ships] || isChristmasEventActive()).map(renderShipCard)}
          </div>
        </main>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // IMPOSTAZIONI
  // ---------------------------------------------------------------------------
  if (screen === 'settings') {
    return (
      <SettingsScreen
        store={store} lang={lang} autoPlay={autoPlay}
        customMusicLoaded={customMusicLoaded} customMusicName={customMusicName}
        onBack={() => goTo('home')}
        onLanguage={(l) => { const c = storeRef.current; commitStore({ ...c, settings: { ...c.settings, language: l, languageChosen: true } }); }}
        onTheme={(th) => { const c = storeRef.current; commitStore({ ...c, settings: { ...c.settings, theme: th } }); }}
        updateSetting={updateSetting}
        onMusicFile={handleMusicFileUpload}
        onToggleAutoPlay={toggleAutoPlay}
      />
    );
  }

  // ---------------------------------------------------------------------------
  // PARTITA
  // ---------------------------------------------------------------------------
  if (screen === 'playing') {
    const player = gameStateRef.current?.player;
    const ownedLevel = (type?: AbilityType) => (type && player ? player.abilities.find(a => a.type === type) : undefined);
    const damageEntries = Object.entries(gameStateRef.current?.abilityDamageStats || {}).sort((a, b) => b[1] - a[1]);
    const maxDamage = damageEntries.length ? damageEntries[0][1] : 1;

    return (
      <div className="vs-game">
        <canvas ref={canvasRef} className="vs-game-canvas" tabIndex={-1} />

        {!gameOver && !levelUpPending && !revivePending && !chestRewards && (
          <button type="button" className="vs-pause-btn" aria-label={t(lang, 'pause')} title={`${t(lang, 'pause')} (P)`} onClick={togglePause}>
            {paused ? <Play size={20} /> : <Pause size={20} />}
          </button>
        )}
        {!gameOver && !revivePending && (
          <button type="button" className={`vs-auto-btn${autoPlay ? ' is-on' : ''}`} aria-pressed={autoPlay} aria-label={L(lang, 'Gioco automatico', 'Auto play', 'Juego automático', 'Jeu automatique', '自动游戏')} title={`${L(lang, 'Gioco automatico', 'Auto play', 'Juego automático', 'Jeu automatique', '自动游戏')} (O)`} onClick={toggleAutoPlay}>
            <Bot size={18} /><span>AUTO</span>
          </button>
        )}

        <div className="vs-controls-hint" aria-hidden="true">
          {L(lang, 'WASD / Frecce: muovi · P: pausa · O: auto', 'WASD / Arrows: move · P: pause · O: auto', 'WASD / Flechas: mover · P: pausa · O: auto', 'WASD / Flèches : bouger · P : pause · O : auto', 'WASD / 方向键：移动 · P：暂停 · O：自动')}
        </div>

        {levelUpPending && levelUpChoices.length > 0 && (
          <div className="vs-overlay vs-overlay--levelup">
            <div className="vs-levelup">
              <div className="vs-levelup-head">
                <span className="vs-levelup-burst" aria-hidden="true"><Star size={26} fill="currentColor" /></span>
                <h2 className="vs-levelup-title">{clean(t(lang, 'level_up'))}</h2>
                <p className="vs-muted">{t(lang, 'choose_upgrade')} · {t(lang, 'level')} {player?.level ?? ''}</p>
              </div>
              <div className="vs-levelup-choices">
                {levelUpChoices.slice(0, 3).map((choice, i) => {
                  const owned = ownedLevel(choice.abilityType);
                  const isGold = choice.type === 'stat';
                  const curLvl = owned ? owned.level : 0;
                  const maxLvl = owned ? owned.maxLevel : 0;
                  return (
                    <div key={`${i}-${choice.abilityType || choice.name}`} className="vs-choice-wrap">
                    <button type="button" className="vs-choice" style={{ ['--accent' as any]: choice.color, animationDelay: `${i * 70}ms` }} onClick={() => handleLevelUpChoice(choice)}>
                      <span className="vs-choice-key" aria-hidden="true">{i + 1}</span>
                      <span className={`vs-choice-tag${choice.type === 'ability' ? ' is-new' : isGold ? ' is-gold' : ''}`}>
                        {choice.type === 'ability' ? clean(t(lang, 'new_ability')) : choice.type === 'upgrade' ? clean(t(lang, 'upgrade_ability')) : clean(t(lang, 'gold_reward'))}
                      </span>
                      <span className="vs-choice-icon">
                        {choice.abilityType ? <AbilityIcon type={choice.abilityType} color={choice.color} size={64} /> : <Coins size={40} />}
                      </span>
                      <span className="vs-choice-body">
                        <span className="vs-choice-name">{clean(t(lang, choice.name))}</span>
                        {choice.type === 'upgrade' && owned && (
                          <span className="vs-choice-level">
                            {/* testo e numero nello stesso elemento: nella colonna il "2" finiva da solo su una riga */}
                            <span>{t(lang, 'level')} {curLvl} → <b>{curLvl + 1}</b></span>
                            <span className="vs-pips">{Array.from({ length: Math.min(maxLvl, 10) }, (_, k) => <i key={k} className={k < curLvl ? 'on' : k === curLvl ? 'next' : ''} />)}</span>
                          </span>
                        )}
                        <span className="vs-choice-desc">{isGold ? '+100 ' + t(lang, 'coins') : t(lang, choice.description)}</span>
                        {choice.abilityType && EVOLUTIONS[choice.abilityType] && (choice.type === 'ability' || (owned && curLvl + 1 >= maxLvl)) && (
                          <span className="vs-choice-evo">
                            <Sparkles size={14} />
                            {L(lang, 'Al livello massimo si evolve in', 'At max level it evolves into', 'Al nivel máximo evoluciona en', 'Au niveau max, évolue en', '满级后进化为')} {getEvolutionName(choice.abilityType, lang)}
                          </span>
                        )}
                      </span>
                    </button>
                    {banishesLeft > 0 && choice.abilityType && (
                      <button type="button" className="vs-choice-banish" onClick={() => handleBanish(i)}
                        title={L(lang, 'Escludi: non comparira\' piu\' in questa partita', 'Banish: it will not appear again this run', 'Excluir: no volverá a salir en esta partida', 'Bannir : ne reviendra plus dans cette partie', '放逐：本局不再出现')}
                        aria-label={L(lang, 'Escludi', 'Banish', 'Excluir', 'Bannir', '放逐')}>
                        <Ban size={15} />
                      </button>
                    )}
                    </div>
                  );
                })}
              </div>
              <div className="vs-levelup-actions">
                {rerollsLeft > 0 && (
                  <button type="button" className="vs-btn vs-btn--ghost vs-reroll" onClick={handleReroll} title="R">
                    <Shuffle size={18} />{L(lang, 'Rigenera', 'Reroll', 'Cambiar', 'Relancer', '刷新')} ({rerollsLeft})
                  </button>
                )}
                <button type="button" className="vs-btn vs-btn--ghost vs-reroll" onClick={handleSkipLevelUp} title="S">
                  <SkipForward size={18} />{L(lang, 'Salta', 'Skip', 'Saltar', 'Passer', '跳过')} · +{15 + (gameStateRef.current?.wave || 1) * 3}<Coins size={14} />
                </button>
              </div>
              {banishesLeft > 0 && (
                <p className="vs-muted vs-small vs-levelup-hint"><Ban size={13} /> {lang === 'pl' ? `Odrzuć moc, której nie chcesz (zostało ${banishesLeft})` : L(lang, `Escludi un potere che non vuoi (${banishesLeft} rimasti)`, `Banish a power you don't want (${banishesLeft} left)`, `Excluye un poder que no quieras (quedan ${banishesLeft})`, `Bannis un pouvoir que tu ne veux pas (${banishesLeft} restants)`, `放逐不想要的能力（剩余${banishesLeft}次）`)}</p>
              )}
            </div>
          </div>
        )}

        {chestRewards && (
          <div className="vs-overlay vs-overlay--levelup">
            <div className="vs-chest">
              <div className="vs-chest-rays" aria-hidden="true" />
              <div className="vs-chest-coins" aria-hidden="true">
                {Array.from({ length: 14 }, (_, k) => <i key={k} style={{ ['--x' as any]: `${(k * 37) % 100}%`, ['--d' as any]: `${(k % 7) * 0.18}s`, ['--s' as any]: `${0.7 + (k % 4) * 0.15}` }} />)}
              </div>
              <div className="vs-chest-burst" aria-hidden="true"><Gift size={46} /></div>
              <h2 className="vs-levelup-title">{L(lang, 'TESORO!', 'TREASURE!', '¡TESORO!', 'TRÉSOR !', '宝藏！')}</h2>
              <div className="vs-chest-rewards">
                {chestRewards.map((r, i) => {
                  const info = r.abilityType ? getAbilityInfo(r.abilityType) : null;
                  return (
                    <div key={i} className={`vs-chest-item${r.kind === 'evolve' ? ' is-evo' : ''}`} style={{ ['--accent' as any]: info?.color || '#fbbf24', animationDelay: `${0.25 + i * 0.22}s` }}>
                      <span className="vs-chest-icon">
                        {r.abilityType ? <AbilityIcon type={r.abilityType} color={info!.color} size={48} /> : r.kind === 'coins' ? <Coins size={30} /> : <Heart size={30} />}
                      </span>
                      <span className="vs-chest-text">
                        <b>{r.abilityType ? (r.kind === 'evolve' ? getEvolutionName(r.abilityType, lang) || clean(t(lang, info!.name)) : clean(t(lang, info!.name))) : r.kind === 'coins' ? `+${r.amount} ${t(lang, 'coins')}` : `+${r.amount} HP`}</b>
                        <small>
                          {r.kind === 'evolve' ? `${clean(t(lang, info!.name))} → ` + L(lang, 'EVOLUTA! Danno x1.5', 'EVOLVED! Damage x1.5', '¡EVOLUCIONADA! Daño x1.5', 'ÉVOLUÉE ! Dégâts x1.5', '进化！伤害x1.5')
                            : r.kind === 'upgrade' ? `${t(lang, 'level')} ${r.level}`
                            : r.kind === 'coins' ? L(lang, 'Bottino del boss', 'Boss loot', 'Botín del jefe', 'Butin du boss', 'Boss战利品')
                            : L(lang, 'Riparazioni', 'Repairs', 'Reparaciones', 'Réparations', '修复')}
                        </small>
                      </span>
                    </div>
                  );
                })}
              </div>
              <div className="vs-chest-actions">
              {!chestDoubled && playgama.isRewardedSupported() && (
                <button type="button" className="vs-btn vs-btn--gold vs-btn--lg" disabled={chestAdBusy} onClick={doubleChest}>
                  <Clapperboard size={18} />{L(lang, 'Guarda una pubblicità: bottino doppio', 'Watch an ad: double loot', 'Ver un anuncio: botín doble', 'Regarder une pub : butin doublé', '观看广告：双倍战利品')}
                </button>
              )}
              <button type="button" className="vs-btn vs-btn--primary vs-btn--lg" onClick={closeChest}><Play size={18} />{L(lang, 'Continua', 'Continue', 'Continuar', 'Continuer', '继续')}</button>
              </div>
            </div>
          </div>
        )}

        {reviveCountdown > 0 && !gameOver && (
          <div className="vs-countdown" aria-live="assertive">
            <span className="vs-countdown-label">{L(lang, 'PREPARATI!', 'GET READY!', '¡PREPÁRATE!', 'PRÉPARE-TOI !', '准备！')}</span>
            <span key={reviveCountdown} className="vs-countdown-num">{reviveCountdown}</span>
          </div>
        )}
        {revivePending && !gameOver && !levelUpPending && (
          <div className="vs-overlay">
            <div className="vs-modal vs-modal--game vs-tone-danger">
              <span className="vs-modal-emblem vs-emblem-danger"><Skull size={40} /></span>
              <h2 className="vs-modal-title vs-text-danger">{clean(t(lang, 'defeated'))}</h2>
              <p className="vs-muted">{t(lang, 'continue_playing')}</p>
              <div className="vs-panel vs-panel--inset vs-center">
                <strong className="vs-ok">{clean(t(lang, 'revive_title'))}</strong>
                <span>{t(lang, 'revive_description')}</span>
                <span className="vs-muted vs-small">{clean(t(lang, 'revive_warning'))}</span>
              </div>
              <div className="vs-stack">
                <button type="button" className="vs-btn vs-btn--success vs-btn--block vs-btn--lg" onClick={handleRevive}><Clapperboard size={20} />{clean(t(lang, 'watch_ad_continue'))}</button>
                <button type="button" className="vs-btn vs-btn--ghost vs-btn--block" onClick={handleReviveDecline}><X size={18} />{clean(t(lang, 'dont_continue'))}</button>
              </div>
            </div>
          </div>
        )}

        {showTutorial && (
          <React.Suspense fallback={null}>
            <Tutorial lang={lang} touch={typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches} onClose={closeTutorial} />
          </React.Suspense>
        )}
        {paused && !gameOver && !levelUpPending && (
          <div className="vs-overlay">
            <div className="vs-modal vs-modal--game">
              <SoundButton muted={muted} onToggle={toggleSound} lang={lang} className="vs-sound--corner" />
              <span className="vs-modal-emblem"><Pause size={34} /></span>
              <h2 className="vs-modal-title vs-gradient-text">{t(lang, 'pause')}</h2>
              <p className="vs-muted vs-keys-hint">{t(lang, 'pauseInfo')}</p>
              <div className="vs-stats">
                <div><span>{t(lang, 'time')}</span><b className="vs-text-cyan">{formatTime(gameStateRef.current?.time || 0)}</b></div>
                <div><span>{t(lang, 'level')}</span><b className="vs-text-violet">{player?.level ?? 1}</b></div>
                <div><span>{t(lang, 'wave')}</span><b className="vs-text-violet">{gameStateRef.current?.wave ?? 1}</b></div>
                <div><span>{t(lang, 'kills')}</span><b className="vs-text-danger">{gameStateRef.current?.kills ?? 0}</b></div>
              </div>
              <div className="vs-stack">
                <button type="button" className="vs-btn vs-btn--primary vs-btn--block vs-btn--lg" onClick={togglePause}><Play size={20} />{t(lang, 'resume')}</button>
                <button type="button" className="vs-btn vs-btn--ghost vs-btn--block" onClick={endRun}><Home size={18} />{t(lang, 'home')}</button>
              </div>
            </div>
          </div>
        )}

        {gameOver && !showDamageStats && (
          <div className="vs-overlay">
            <div className={`vs-modal vs-modal--game ${finalStats.victory ? 'vs-tone-victory' : 'vs-tone-danger'}`}>
              <span className={`vs-modal-emblem ${finalStats.victory ? 'vs-emblem-victory' : 'vs-emblem-danger'}`}>{finalStats.victory ? <Trophy size={40} /> : <Skull size={40} />}</span>
              <h2 className={`vs-modal-title ${finalStats.victory ? 'vs-text-gold' : 'vs-text-danger'}`}>
                {finalStats.victory ? (lastModeRef.current === 'sectors' ? L(lang, 'SETTORE COMPLETATO!', 'SECTOR COMPLETE!', '¡SECTOR COMPLETADO!', 'SECTEUR TERMINÉ !', '星区完成！') : L(lang, 'VITTORIA!', 'VICTORY!', '¡VICTORIA!', 'VICTOIRE !', '胜利！')) : clean(t(lang, 'gameOver'))}
              </h2>
              <div className="vs-stats">
                <div><span>{t(lang, 'time')}</span><b>{formatTime(finalStats.time)}</b></div>
                <div><span>{t(lang, 'level')}</span><b className="vs-text-cyan">{finalStats.level}</b></div>
                <div><span>{t(lang, 'kills')}</span><b className="vs-text-danger">{finalStats.kills}</b></div>
                <div><span>{t(lang, 'score')}</span><b className="vs-text-gold">{Math.round(finalStats.score)}</b></div>
              </div>
              {damageEntries.length > 0 && (
                <div className="vs-damage-top" aria-label={clean(t(lang, 'total_damage'))}>
                  {damageEntries.slice(0, 3).map(([abilityType, damage], k) => {
                    const info = getAbilityInfo(abilityType as any);
                    return (
                      <div key={abilityType} className="vs-damage-mini" style={{ ['--accent' as any]: info.color, animationDelay: `${0.15 + k * 0.12}s` }}>
                        <AbilityIcon type={abilityType} color={info.color} size={26} />
                        <span className="vs-progress"><span style={{ width: `${(damage / maxDamage) * 100}%` }} /></span>
                        <b>{damage >= 1e6 ? `${(damage / 1e6).toFixed(1)}M` : damage >= 1e4 ? `${Math.round(damage / 1e3)}K` : Math.round(damage)}</b>
                      </div>
                    );
                  })}
                </div>
              )}
              <div className="vs-rewards">
                <span className="vs-chip vs-chip--coin"><Coins size={16} />+{finalStats.coins}</span>
                <span className="vs-chip vs-chip--gem"><Gem size={16} />+{finalStats.diamonds}</span>
                {finalStats.points > 0 && <span className="vs-chip vs-chip--star"><Star size={16} />+{finalStats.points}</span>}
              </div>
              {christmasRewardGranted && (
                <div className="vs-xmas-reward">
                  <Gift size={18} />{L(lang, 'Premio dell’evento di Natale', 'Christmas event reward', 'Premio del evento de Navidad', 'Récompense de l’événement de Noël', '圣诞活动奖励')}
                  <span className="vs-chip vs-chip--coin"><Coins size={16} />+{CHRISTMAS_FIRST_WIN_REWARD.coins.toLocaleString()}</span>
                  <span className="vs-chip vs-chip--gem"><Gem size={16} />+{CHRISTMAS_FIRST_WIN_REWARD.diamonds}</span>
                </div>
              )}
              {finalStats.coins > 0 && playgama.isRewardedSupported() && (doubleCoinsClaimed ? (
                <div className="vs-claimed"><Check size={18} />{clean(t(lang, 'reward_already_claimed'))}</div>
              ) : (
                <button type="button" className="vs-btn vs-btn--gold vs-btn--block" onClick={claimDoubleCoins}>
                  <Clapperboard size={18} />{clean(t(lang, 'watch_ad_double_coins'))} (+{finalStats.coins})
                </button>
              ))}
              {wonSector && (
                <div className="vs-sector-unlocked" style={{ ['--accent' as any]: sectorColor(lastSectorRef.current + 1) }}>
                  <SectorPlanet index={lastSectorRef.current + 1} size={48} />
                  <span><small>{L(lang, 'Sbloccato', 'Unlocked', 'Desbloqueado', 'Débloqué', '已解锁')}</small><b>{sectorName(lastSectorRef.current + 1, lang)}</b></span>
                </div>
              )}
              <RunAdvice lang={lang} store={store} goal={runGoal} showUpgrade={!finalStats.victory && lastModeRef.current !== 'boss_rush'} onBuy={(stat, levels) => { const r = bulkBuy(storeRef.current, stat, levels); if (r) commitStore(r.store); }} />
              <div className="vs-btn-row">
                {wonSector
                  ? <button type="button" className="vs-btn vs-btn--primary vs-btn--lg" onClick={nextSector}><Play size={19} fill="currentColor" />{L(lang, 'Prossimo', 'Next', 'Siguiente', 'Suivant', '下一个')}</button>
                  : <button type="button" className="vs-btn vs-btn--primary vs-btn--lg" onClick={retryRun}><RotateCcw size={19} />{t(lang, 'retry')}</button>}
                <button type="button" className="vs-btn vs-btn--ghost vs-btn--lg" onClick={endRun}><Home size={19} />{t(lang, 'home')}</button>
              </div>
              <button type="button" className="vs-link" onClick={() => setShowDamageStats(true)}><Swords size={16} />{clean(t(lang, 'total_damage'))}</button>
            </div>
          </div>
        )}

        {showDamageStats && (
          <div className="vs-overlay">
            <div className="vs-modal vs-modal--game vs-modal--wide">
              <div className="vs-modal-head">
                <h2><Swords size={20} />{clean(t(lang, 'total_damage_per_ability'))}</h2>
                <button type="button" className="vs-icon-btn" onClick={() => setShowDamageStats(false)} aria-label="Close"><X size={20} /></button>
              </div>
              <div className="vs-damage-list">
                {damageEntries.length === 0 ? (
                  <p className="vs-muted vs-center">{t(lang, 'no_damage_dealt')}</p>
                ) : damageEntries.map(([abilityType, damage]) => {
                  const info = getAbilityInfo(abilityType as any);
                  return (
                    <div key={abilityType} className="vs-damage-row" style={{ ['--accent' as any]: info.color }}>
                      <AbilityIcon type={abilityType} color={info.color} size={34} />
                      <div className="vs-damage-info">
                        <div className="vs-row"><b>{gameStateRef.current?.player.abilities.find(a => a.type === abilityType)?.evolved ? getEvolutionName(abilityType as any, lang) : t(lang, info.name)}</b><span>{Math.round(damage)}</span></div>
                        <span className="vs-progress"><span style={{ width: `${(damage / maxDamage) * 100}%` }} /></span>
                      </div>
                    </div>
                  );
                })}
              </div>
              <button type="button" className="vs-btn vs-btn--ghost vs-btn--block" onClick={() => setShowDamageStats(false)}><ArrowLeft size={18} />{t(lang, 'back')}</button>
            </div>
          </div>
        )}
        {adNotice && <div className="vs-toast" role="status">{adNotice}</div>}
      </div>
    );
  }

  return null;
}
