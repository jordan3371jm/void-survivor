// ---------------------------------------------------------------------------
// Accredito di una partita: monete, diamanti, record e obiettivi.
// La stessa funzione serve alla fine della partita e alla riapertura del gioco dopo una partita interrotta (pagina chiusa
// o ricaricata). Mentre si gioca il riassunto resta nel salvataggio (`openRun`), nella stessa chiave delle monete:
// accredito e cancellazione avvengono in una sola scrittura, quindi non si puo' accreditare due volte.
// ---------------------------------------------------------------------------
import { checkAndCompleteAchievements } from './achievementChecker';
import { CHRISTMAS_FIRST_WIN_REWARD } from './christmas';
import { winSector } from './sectors';
import { addHighScore, createUserProfile, DEFAULT_AVATAR, type GameStore } from './store';
import type { EnemyType, GameState } from './types';

/** Ogni quanto si aggiorna il riassunto mentre si gioca (oltre a quando la pagina si nasconde o si chiude). */
export const OPEN_RUN_EVERY_MS = 15000;

export interface RunRecord {
  id: string; mode: string; sector: number; victory: boolean;
  time: number; wave: number; level: number; kills: number; score: number;
  coins: number; diamonds: number; points: number;
  bosses: number; chests: number; evolutions: number;
  damage: Record<string, number>;
  /** nemici speciali gia' incontrati (assente nei riassunti salvati prima della 1.22) */
  foes?: EnemyType[];
}

/** Punteggio della classifica (diverso da quello mostrato in partita). */
export const runScore = (kills: number, time: number): number => kills * 10 + Math.floor(time) * 5;

export function recordRun(state: GameState, id: string): RunRecord {
  return {
    id, mode: state.gameMode, sector: state.sector || 0, victory: !!state.victory,
    time: state.time, wave: state.wave, level: state.player.level, kills: state.kills, score: state.score,
    coins: state.coinsEarned, diamonds: state.diamondsEarned, points: state.player.points,
    bosses: state.bossesDefeated || 0, chests: state.chestsOpened || 0, evolutions: state.evolutionsDone || 0,
    damage: { ...(state.abilityDamageStats || {}) } as Record<string, number>, foes: [...(state.metFoes || [])],
  };
}

/** Aggiunge al salvataggio tutto quello che la partita ha fruttato e toglie il riassunto. */
export function creditRun(store: GameStore, r: RunRecord): GameStore {
  let ns: GameStore = { ...store, openRun: undefined, coins: store.coins + r.coins, diamonds: store.diamonds + r.diamonds, points: store.points + r.points };
  if (Array.isArray(r.foes) && r.foes.length) ns = { ...ns, seenFoes: [...new Set([...(ns.seenFoes || []), ...r.foes])] };
  // Evento di Natale: la prima vittoria contro Babbo Natale vale un premio extra (una volta sola)
  if (r.mode === 'christmas' && r.victory && !ns.christmasWinRewarded) {
    ns = { ...ns, coins: ns.coins + CHRISTMAS_FIRST_WIN_REWARD.coins, diamonds: ns.diamonds + CHRISTMAS_FIRST_WIN_REWARD.diamonds, christmasWinRewarded: true };
  }
  // Settori: la vittoria sblocca il successivo
  if (r.mode === 'sectors' && r.victory) ns = { ...ns, sectorsCleared: winSector(ns.sectorsCleared || 0, r.sector) };
  if (!ns.userProfile) ns = { ...ns, userProfile: createUserProfile('local@player.com', 'Giocatore Locale', DEFAULT_AVATAR) };
  ns = addHighScore(ns, runScore(r.kills, r.time), r.kills, r.time, r.level);

  const p = ns.userProfile!;
  const old = (p.abilityDamageStats || {}) as Record<string, number>;
  const abilityDamageStats = { ...old, ...Object.fromEntries(Object.entries(r.damage).map(([k, v]) => [k, (old[k] || 0) + v])) };
  // Boss Rush: non conta per gli obiettivi (ne' per i contatori su cui si basano); restano solo i danni per arma
  if (r.mode === 'boss_rush') return { ...ns, userProfile: { ...p, abilityDamageStats } as GameStore['userProfile'] };
  const profile = {
    ...p, abilityDamageStats,
    totalKills: (p.totalKills || 0) + r.kills,
    totalBossesDefeated: (p.totalBossesDefeated || 0) + r.bosses,
    currentKills: r.kills, currentPlayTime: r.time, currentLevel: r.level, currentScore: r.score, currentWave: r.wave,
    totalPlayTime: (p.totalPlayTime || 0) + r.time,
    totalGamesPlayed: (p.totalGamesPlayed || 0) + 1,
    maxLevel: Math.max(p.maxLevel || 0, r.level),
    maxScore: Math.max(p.maxScore || 0, r.score),
    maxWave: Math.max(p.maxWave || 0, r.wave),
  };
  return { ...ns, userProfile: checkAndCompleteAchievements(profile as never, ns.settings.speedBoostTimer) as GameStore['userProfile'] };
}

const NUMBERS = ['sector', 'time', 'wave', 'level', 'kills', 'score', 'coins', 'diamonds', 'points', 'bosses', 'chests', 'evolutions'] as const;
function isValid(r: RunRecord | undefined): r is RunRecord {
  return !!r && typeof r.id === 'string' && typeof r.mode === 'string' && !!r.damage && typeof r.damage === 'object'
    && NUMBERS.every(k => Number.isFinite(r[k]) && r[k] >= 0);
}

/**
 * All'avvio (o quando arrivano i salvataggi della piattaforma): se c'e' una partita interrotta la accredita.
 * `current`: partita che si sta giocando adesso, da non accreditare.
 */
export function recoverRun(store: GameStore, current?: string): { store: GameStore; run: RunRecord } | null {
  const r = store.openRun;
  if (!isValid(r) || r.id === current) return null;
  return { store: creditRun(store, r), run: r };
}
