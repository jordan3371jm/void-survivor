// Quali nemici compaiono, in base al tempo e all'ondata (modalita' normale ed endless).
import type { EnemyType } from './types';

const EARLY: { until: number; types: EnemyType[] }[] = [
  { until: 30, types: ['asteroid_small', 'swarm', 'drone_sentinel', 'cosmic_leech', 'star_beetle'] },
  { until: 60, types: ['asteroid_small', 'asteroid_medium', 'drone_sentinel', 'star_raider', 'void_crawler', 'star_fish'] },
  { until: 120, types: ['asteroid_medium', 'asteroid_large', 'star_raider', 'nebula_wraith', 'star_jelly', 'star_scorpion', 'cosmic_crab'] },
  { until: 180, types: ['asteroid_large', 'nebula_wraith', 'void_worm', 'cosmic_squid', 'void_spider', 'cosmic_moth', 'void_stinger'] },
];

/**
 * Dal minuto 3 (ondata 7) i gruppi si alternano ogni 2 ondate; prima il gruppo misto restava lo stesso
 * fino alla fine della partita. Vita ed esperienza medie sono simili per tutti (vedi enemies.test.ts).
 */
const LATE: EnemyType[][] = [
  // misto
  ['asteroid_large', 'void_worm', 'cosmic_squid', 'void_spider', 'star_destroyer', 'imperial_probe', 'kamikaze', 'guardian', 'parasite'],
  // flotta: navi, droni e tiratori
  ['star_destroyer', 'imperial_probe', 'star_raider', 'star_raider', 'drone_sentinel', 'kamikaze', 'guardian', 'asteroid_large'],
  // alveare: creature che balzano, si spostano di lato e parano
  ['void_spider', 'star_scorpion', 'void_stinger', 'cosmic_crab', 'star_beetle', 'void_crawler', 'void_worm', 'parasite', 'guardian'],
  // abisso: creature che nuotano a scatti e svaniscono
  ['cosmic_squid', 'star_jelly', 'nebula_wraith', 'cosmic_moth', 'star_fish', 'cosmic_crab', 'void_worm', 'imperial_probe', 'guardian'],
];
const LATE_FROM = 7;
const BASE_LATE = new Set(LATE[0]);

export function enemyPool(time: number, wave: number): EnemyType[] {
  for (const e of EARLY) if (time < e.until) return e.types;
  return LATE[Math.floor(Math.max(0, wave - LATE_FROM) / 2) % LATE.length];
}

/** I nemici dei primi minuti, quando tornano nelle ondate avanzate, sono piu' resistenti e danno piu' esperienza. */
export const VETERAN_HP = 1.35;
export const VETERAN_EXP = 1.6;
export function isVeteran(type: EnemyType, time: number): boolean {
  return time >= EARLY[EARLY.length - 1].until && !BASE_LATE.has(type) && type !== 'swarm' && LATE.some(g => g.includes(type));
}

/**
 * Apertura della partita: cosa succede nei primi due minuti, oltre ai nemici casuali.
 * Prima il campo restava vuoto per una decina di secondi (i nemici nascono fuori schermo e sono lenti) e il primo
 * mini boss arrivava dopo un minuto: molti giocatori chiudevano il gioco prima di vedere un boss.
 * Quasi tutti i nemici in piu' sono piccoli e danno poca esperienza, cosi' i level up non accelerano.
 */
export type OpeningStep = { at: number; kind: 'near' | 'stream' | 'mini' | 'swarm'; n: number };
export const OPENING: OpeningStep[] = [
  { at: 0.3, kind: 'near', n: 9 },
  { at: 7, kind: 'stream', n: 12 },
  { at: 15, kind: 'stream', n: 14 },
  { at: 24, kind: 'stream', n: 16 },
  { at: 35, kind: 'mini', n: 1 },
  { at: 46, kind: 'stream', n: 16 },
  { at: 62, kind: 'swarm', n: 24 },
  { at: 80, kind: 'stream', n: 18 },
];
/** Vita del primo mini boss: poco piu' di meta' di quella normale, si abbatte in una decina di secondi. */
export const FIRST_MINI_HP = 95;
