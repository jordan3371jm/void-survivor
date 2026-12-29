import { storageGetItem, storageSetItem } from './storage';
import type { Language } from './i18n';
import { isItch } from './target';
import type { RunRecord } from './openRun';

/** Avatar di chi non ne ha scelto uno (nave iniziale). */
export const DEFAULT_AVATAR = 'ship:starter';

export interface PlayerStats {
  maxHp: number;
  attack: number;
  baseFireRate: number;
  shipSpeed: number;
  defense: number;
  critChance: number;
  critDamage: number;
  regeneration: number;
  luck: number;
  expBonus: number;
}

export interface UpgradeLevel {
  level: number;
  maxLevel: number;
}

export interface CompletedAchievement {
  id: string;
  completedAt: number;
  claimed: boolean;
}

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  avatar: string;
  createdAt: number;
  highScores: HighScore[];
  
  // Statistiche per partita singola
  currentKills?: number;
  currentPlayTime?: number;
  currentLevel?: number;
  currentScore?: number;
  currentWave?: number;
  
  // Statistiche totali
  totalKills?: number;
  totalBossesDefeated?: number;
  totalPlayTime?: number;
  totalGamesPlayed?: number;
  maxScore?: number;
  maxLevel?: number;
  maxWave?: number;
  
  // Altri dati
  abilityDamageStats?: Record<string, number>;
  completedAchievements?: CompletedAchievement[];
}

export interface HighScore {
  score: number;
  kills: number;
  time: number;
  level: number;
  date: number;
}

export interface GlobalHighScore extends HighScore {
  id: string;
  name: string;
  avatar: string;
}

export interface GameStore {
  /** riassunto della partita in corso: se la pagina si chiude viene accreditato alla riapertura (vedi openRun.ts) */
  openRun?: RunRecord;
  /** nemici speciali gia' incontrati: la loro spiegazione non esce piu' */
  seenFoes?: string[];
  /** acquisti permanenti gia' consegnati (pacchetto iniziale, x2 permanente): non vanno ridati */
  iapGranted?: string[];
  /** velocita' x2 comprata per sempre */
  speedX2Owned?: boolean;
  coins: number;
  diamonds: number;
  points: number;
  stats: PlayerStats;
  upgrades: { maxHp: UpgradeLevel };
  abilityAttackLevels: Record<string, number>;
  settings: {
    sfxVolume: number;
    musicVolume: number;
    effectsQuality: 'low' | 'medium' | 'high';
    language: Language;
    customMusicUrl: string;
    showDamageNumbers: boolean;
    useJoystick: boolean;
    speedMultiplier: number;
    speedBoostTimer: number;
    adsWatchedForSpeed: number;
    speedBoostPaused: boolean;
    /** audio spento con il pulsante (i volumi scelti restano) */
    muted?: boolean;
    tutorialDone?: boolean;
    languageChosen?: boolean;
    theme?: 'auto' | 'light' | 'dark';
    /** pilota automatico: la nave si muove e sceglie i potenziamenti da sola */
    autoPlay?: boolean;
  };
  ships: {
    starter: boolean;
    fire_ship: boolean;
    laser_ship: boolean;
    electric_ship: boolean;
    nuclear_ship: boolean;
    shadow_ship: boolean;
    mechanical_ship: boolean;
    bio_ship: boolean;
    photon_ship: boolean;
    ion_ship: boolean;
    drone_ship: boolean;
    gravity_ship: boolean;
    void_ship: boolean;
    cryo_ship: boolean;
    shield_ship: boolean;
    asteroid_ship: boolean;
    kinetic_ship: boolean;
    meteor_ship: boolean;
    boomerang_ship: boolean;
    quantum_ship: boolean;
    blackhole_ship: boolean;
    probe_x_ship: boolean;
    probe_y_ship: boolean;
    tie_fighter_ship: boolean;
    viper_ship: boolean;
    federation_ship: boolean;
    sleigh_ship: boolean;
  };
  currentShip: 'starter' | 'fire_ship' | 'laser_ship' | 'electric_ship' | 'nuclear_ship' | 'shadow_ship' | 'mechanical_ship' | 'bio_ship' | 'photon_ship' | 'ion_ship' | 'drone_ship' | 'gravity_ship' | 'void_ship' | 'cryo_ship' | 'shield_ship' | 'asteroid_ship' | 'kinetic_ship' | 'meteor_ship' | 'boomerang_ship' | 'quantum_ship' | 'blackhole_ship' | 'probe_x_ship' | 'probe_y_ship' | 'tie_fighter_ship' | 'viper_ship' | 'federation_ship' | 'sleigh_ship';
  /** evento di Natale: premio della prima vittoria gia' consegnato */
  christmasWinRewarded?: boolean;
  /** Settori completati di fila, 0-8 (vedi sectors.ts) */
  sectorsCleared?: number;
  userProfile: UserProfile | null;
  globalLeaderboard: GlobalHighScore[];
}

export const DEFAULT_STORE: GameStore = {
  coins: 100,
  diamonds: 5,
  points: 0,
  stats: { maxHp: 100, attack: 10, baseFireRate: 1, shipSpeed: 200, defense: 0, critChance: 0, critDamage: 150, regeneration: 0, luck: 0, expBonus: 0 },
  upgrades: { maxHp: { level: 0, maxLevel: 500 } },
  abilityAttackLevels: {},
  ships: { 
    starter: true, 
    fire_ship: false, 
    laser_ship: false, 
    electric_ship: false, 
    nuclear_ship: false, 
    shadow_ship: false, 
    mechanical_ship: false, 
    bio_ship: false,
    photon_ship: false,
    ion_ship: false,
    drone_ship: false,
    gravity_ship: false,
    void_ship: false,
    cryo_ship: false,
    shield_ship: false,
    asteroid_ship: false,
    kinetic_ship: false,
    meteor_ship: false,
    boomerang_ship: false,
    quantum_ship: false,
    blackhole_ship: false,
    probe_x_ship: false,
    probe_y_ship: false,
    tie_fighter_ship: false,
    viper_ship: false,
    federation_ship: false,
    sleigh_ship: false
  },
  currentShip: 'starter',
  settings: { sfxVolume: 0.7, musicVolume: 0.5, effectsQuality: 'high', language: 'en', customMusicUrl: '', showDamageNumbers: true, useJoystick: false, speedMultiplier: 1.0, speedBoostTimer: 0, adsWatchedForSpeed: 0, speedBoostPaused: false },
  userProfile: null,
  globalLeaderboard: []
};

const STORE_KEY = 'voidSurvivorsStore';

export function loadStore(): GameStore {
  try {
    const saved = storageGetItem(STORE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      // Nave Buco Nero tolta dal gioco: chi l'aveva comprata riceve indietro le monete (una sola volta)
      if (parsed.ships?.blackhole_ship) {
        parsed.ships = { ...parsed.ships, blackhole_ship: false };
        parsed.coins = (parsed.coins || 0) + 2000;
      }
      if (parsed.currentShip === 'blackhole_ship') parsed.currentShip = 'starter';
      // il x2 permanente ora si compra: chi lo aveva sbloccato coi boss torna a x1.5 (o x1)
      if (parsed.settings?.speedMultiplier === 2 && !(parsed.settings.speedBoostTimer > 0) && !parsed.speedX2Owned && !(isItch && (parsed.userProfile?.totalBossesDefeated || 0) >= 8)) parsed.settings = { ...parsed.settings, speedMultiplier: (parsed.userProfile?.totalBossesDefeated || 0) >= 4 ? 1.5 : 1 };
      // la salute ora arriva al livello 500 (prima 200)
      if (parsed.upgrades?.maxHp && (parsed.upgrades.maxHp.maxLevel || 0) < 500) parsed.upgrades = { ...parsed.upgrades, maxHp: { ...parsed.upgrades.maxHp, maxLevel: 500 } };
      // salvataggi vecchi, incompleti o rovinati: ogni pezzo mancante torna a un valore valido (senza la lista dei punteggi la fine della partita andava in errore)
      for (const k of ['coins', 'diamonds', 'points'] as const) if (k in parsed && !Number.isFinite(parsed[k])) parsed[k] = 0;
      if (!parsed.abilityAttackLevels || typeof parsed.abilityAttackLevels !== 'object') parsed.abilityAttackLevels = {};
      if (!Array.isArray(parsed.globalLeaderboard)) parsed.globalLeaderboard = [];
      if (parsed.userProfile && !Array.isArray(parsed.userProfile.highScores)) parsed.userProfile = { ...parsed.userProfile, highScores: [] };
      if (!((parsed.currentShip ?? 'starter') in DEFAULT_STORE.ships)) parsed.currentShip = 'starter';
      return { ...DEFAULT_STORE, ...parsed, stats: { ...DEFAULT_STORE.stats, ...(parsed.stats || {}) }, settings: { ...DEFAULT_STORE.settings, ...(parsed.settings || {}) }, ships: { ...DEFAULT_STORE.ships, ...(parsed.ships || {}) }, upgrades: { ...DEFAULT_STORE.upgrades, ...(parsed.upgrades || {}) } };
    }
  } catch (e) { console.error('Failed to load store:', e); }
  return { ...DEFAULT_STORE };
}

export function saveStore(store: GameStore): void {
  try { storageSetItem(STORE_KEY, JSON.stringify(store)); }
  catch (e) { console.error('Failed to save store:', e); }
}

// Prezzi dei potenziamenti: crescita LINEARE (+15% del prezzo base a ogni livello).
// Prima crescevano del 40-50% a ogni livello e dopo pochi acquisti costavano decine di migliaia di monete.
const linearCost = (base: number, level: number) => Math.round(base * (1 + 0.15 * level));

// Salute: +50 monete per livello nei primi 100 livelli, poi +100, +200, +400... (raddoppia ogni 100 livelli)
export function getUpgradeCost(level: number): number {
  let cost = 100;
  for (let tier = 0; tier * 100 < level; tier++) cost += Math.min(100, level - tier * 100) * 50 * Math.pow(2, tier);
  return Math.round(cost);
}

export function applyUpgrade(store: GameStore, stat: 'maxHp'): GameStore | null { return buyOne(store, stat); }

export function upgradeAbilityAttack(store: GameStore, abilityType: string): GameStore | null {
  const cost = 100;
  if (store.coins < cost) return null;
  const newStore = { ...store };
  newStore.coins -= cost;
  newStore.abilityAttackLevels = { ...store.abilityAttackLevels };
  const currentLevel = newStore.abilityAttackLevels[abilityType] || 0;
  newStore.abilityAttackLevels[abilityType] = currentLevel + 1;
  saveStore(newStore);
  return newStore;
}

export function getAbilityAttackBonus(store: GameStore, abilityType: string): number {
  return store.abilityAttackLevels[abilityType] || 0;
}

export type CoinUpgradeType = 'defense' | 'critChance' | 'critDamage' | 'regeneration' | 'shipSpeed';
export type DiamondUpgradeType = 'luck' | 'expBonus';
export type UpgradeType = CoinUpgradeType | DiamondUpgradeType;

export function getCoinUpgradeCost(stat: CoinUpgradeType, currentLevel: number): number {
  // DEF ha 100 livelli, gli altri 1000: un livello di DEF costa quanto 10 livelli di probabilita' di critico,
  // cosi' completare DEF costa come completare il critico (~9,1 milioni di monete in tutto)
  if (stat === 'defense') return 2010 + 1800 * currentLevel;
  const baseCosts: Record<CoinUpgradeType, number> = { defense: 0, critChance: 120, critDamage: 120, regeneration: 180, shipSpeed: 100 };
  return linearCost(baseCosts[stat], currentLevel);
}

export function getDiamondUpgradeCost(stat: DiamondUpgradeType, currentLevel: number): number {
  // i diamanti si guadagnano lentamente (boss e mini boss): +2 diamanti a ogni livello
  const baseCosts: Record<DiamondUpgradeType, number> = { luck: 10, expBonus: 10 };
  return baseCosts[stat] + currentLevel * (stat === 'expBonus' ? 4 : 2);
}

export function getStatMaxLevel(stat: UpgradeType): number {
  const maxLevels: Record<UpgradeType, number> = { defense: 100, critChance: 1000, critDamage: 1000, regeneration: 1000, luck: 100, expBonus: 100, shipSpeed: 1000 };
  return maxLevels[stat];
}

/** Valore di partenza e aumento per livello di ogni statistica del negozio. */
const STAT_BASE: Record<UpgradeType, number> = { defense: 0, critChance: 0, critDamage: 150, regeneration: 0, luck: 0, expBonus: 0, shipSpeed: 200 };
const STAT_STEP: Record<UpgradeType, number> = { defense: 0.1, critChance: 0.1, critDamage: 1, regeneration: 0.01, luck: 1, expBonus: 1, shipSpeed: 1 };

export function getStatLevel(stat: UpgradeType, value: number): number {
  if (value === undefined || value === null || isNaN(value)) return 0;
  // tolleranza: 0.1 sommato 8 volte vale 0.7999999… e il livello risultava 7 invece di 8
  return Math.max(0, Math.floor((value - STAT_BASE[stat]) / STAT_STEP[stat] + 1e-6));
}

export type UpgradeStat = 'maxHp' | UpgradeType;
const isDiamondStat = (stat: UpgradeStat): stat is DiamondUpgradeType => stat === 'luck' || stat === 'expBonus';
export const statLevel = (store: GameStore, stat: UpgradeStat): number => stat === 'maxHp' ? store.upgrades.maxHp.level : getStatLevel(stat, store.stats[stat] ?? 0);
const maxLevelOf = (store: GameStore, stat: UpgradeStat) => stat === 'maxHp' ? store.upgrades.maxHp.maxLevel : getStatMaxLevel(stat);
const priceAt = (stat: UpgradeStat, level: number) => stat === 'maxHp' ? getUpgradeCost(level) : isDiamondStat(stat) ? getDiamondUpgradeCost(stat, level) : getCoinUpgradeCost(stat, level);

/**
 * Prezzo di piu' livelli insieme. Con 10 si fermano al livello massimo se ne mancano meno; con 'max' sono quelli che
 * ci si puo' permettere (se nessuno, il prossimo, cosi' la scheda mostra quanto manca).
 */
export function bulkPrice(store: GameStore, stat: UpgradeStat, count: number | 'max'): { levels: number; cost: number } {
  const level = statLevel(store, stat), left = Math.max(0, maxLevelOf(store, stat) - level), money = isDiamondStat(stat) ? store.diamonds : store.coins;
  let levels = 0, cost = 0;
  while (levels < (count === 'max' ? left : Math.min(count, left))) {
    const c = priceAt(stat, level + levels); if (count === 'max' && levels > 0 && cost + c > money) break;
    cost += c; levels++;
  }
  return { levels, cost };
}

/** Compra piu' livelli insieme, allo stesso prezzo di comprarli uno alla volta. null = non bastano le monete o e' gia' al massimo. */
export function bulkBuy(store: GameStore, stat: UpgradeStat, count: number | 'max'): { store: GameStore; bought: number; cost: number } | null {
  const { levels, cost } = bulkPrice(store, stat, count), gems = isDiamondStat(stat);
  if (levels === 0 || cost > (gems ? store.diamonds : store.coins)) return null;
  const ns: GameStore = { ...store, stats: { ...store.stats }, upgrades: { ...store.upgrades } };
  if (gems) ns.diamonds -= cost; else ns.coins -= cost;
  if (stat === 'maxHp') { const level = store.upgrades.maxHp.level + levels; ns.upgrades.maxHp = { ...store.upgrades.maxHp, level }; ns.stats.maxHp = 100 + level * 5; }
  else ns.stats[stat] = Math.round(((store.stats[stat] ?? 0) + STAT_STEP[stat] * levels) * 1000) / 1000;
  return { store: ns, bought: levels, cost };
}

function buyOne(store: GameStore, stat: UpgradeStat): GameStore | null {
  const r = bulkBuy(store, stat, 1); if (!r) return null;
  saveStore(r.store); return r.store;
}
export function applyCoinUpgrade(store: GameStore, stat: CoinUpgradeType): GameStore | null { return buyOne(store, stat); }
export function applyDiamondUpgrade(store: GameStore, stat: DiamondUpgradeType): GameStore | null { return buyOne(store, stat); }

export function createUserProfile(email: string, name: string, avatar: string): UserProfile {
  return { id: Date.now().toString(36) + Math.random().toString(36).substr(2), email, name, avatar, createdAt: Date.now(), highScores: [] };
}

export function saveUserProfile(store: GameStore, profile: UserProfile): GameStore {
  const newStore = { ...store, userProfile: profile };
  saveStore(newStore);
  return newStore;
}

export function addHighScore(store: GameStore, score: number, kills: number, time: number, level: number): GameStore {
  if (!store.userProfile) return store;
  const newHighScore: HighScore = { score, kills, time, level, date: Date.now() };
  const updatedProfile = { ...store.userProfile, highScores: [...store.userProfile.highScores, newHighScore].sort((a, b) => b.score - a.score).slice(0, 10) };
  const updatedLeaderboard = [...store.globalLeaderboard, { ...newHighScore, id: store.userProfile.id, name: store.userProfile.name, avatar: store.userProfile.avatar }].sort((a, b) => b.score - a.score).slice(0, 100);
  return { ...store, userProfile: updatedProfile, globalLeaderboard: updatedLeaderboard };
}

