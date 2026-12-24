// Fine partita: quanto mancava al prossimo traguardo e quale potenziamento conviene comprare subito.
import type { EnemyType, GameState } from './types';
import { bulkPrice, statLevel, type GameStore, type UpgradeStat } from './store';

export type NextGoal = { kind: 'boss'; boss: EnemyType; left: number } | { kind: 'time'; seconds: number };

/** Boss ancora vivo: percentuale di vita rimasta. Altrimenti secondi al prossimo boss. null = niente da dire. */
export function nextGoal(state: GameState): NextGoal | null {
  if (state.victory) return null;
  const boss = state.enemies.find(e => e.isBoss && e.hp > 0);
  if (boss) return { kind: 'boss', boss: boss.type, left: Math.max(1, Math.min(100, Math.round(boss.hp / boss.maxHp * 100))) };
  const mission = state.gameMode === 'sectors' || state.gameMode === 'christmas';
  if (state.gameMode === 'boss_rush' || (mission && (state.bossSpawnCount || 0) >= 3)) return null;
  const seconds = Math.ceil(((state.nextBossWave ?? 5) - 1) * 30 - state.waveTimer);
  return seconds > 0 ? { kind: 'time', seconds } : null;
}

/** `missing`: monete che mancano ancora per comprarlo (assente = si puo' comprare subito). */
export interface UpgradeAdvice { stat: UpgradeStat; levels: number; cost: number; missing?: number; }
/** Blocco minimo che si sente davvero in partita: "+0.1% critico" non invoglia nessuno a riprovare. */
const WORTH: [UpgradeStat, number][] = [['maxHp', 1], ['critChance', 10], ['critDamage', 5], ['shipSpeed', 5], ['regeneration', 10], ['defense', 2]];

/** Il potenziamento a monete rimasto piu' indietro tra quelli alla portata, 10 livelli alla volta se si puo'. */
export function suggestUpgrade(store: GameStore): UpgradeAdvice | null {
  const open = WORTH.map(([stat, n]) => ({ stat, n, level: statLevel(store, stat), min: bulkPrice(store, stat, n) })).filter(x => x.min.levels > 0);
  const near = open.filter(x => x.min.cost <= store.coins).sort((a, b) => a.level - b.level)[0];
  if (near) {
    for (const n of [10, 5, near.n]) { const p = bulkPrice(store, near.stat, n); if (n >= near.n && p.levels > 0 && p.cost <= store.coins) return { stat: near.stat, levels: p.levels, cost: p.cost }; }
  }
  const first = open.sort((a, b) => a.min.cost - b.min.cost)[0];
  return first ? { stat: first.stat, levels: first.min.levels, cost: first.min.cost, missing: first.min.cost - store.coins } : null;
}
