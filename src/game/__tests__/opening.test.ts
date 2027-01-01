import { describe, expect, it } from 'vitest';
import * as E from '../engine';
import { autopilotChoice, autopilotDir } from '../autopilot';
import type { GameMode, GameState } from '../types';
import { DT, withSeed } from './helpers';

/** Partita guidata dal pilota automatico, con vita infinita; registra cosa succede nei primi `seconds`. */
function play(mode: GameMode, seconds: number, seed: number) {
  return withSeed(seed, () => {
    const s: GameState = E.createInitialState('starter', mode); s.player.hp = s.player.maxHp = 1e6;
    const log = { kills: [] as number[], seen5: 0, mini: 0, chest: 0, ups13: 0, damage: 0 };
    for (let i = 0; i < seconds / DT; i++) {
      if (s.levelUpPending) { if (s.time >= 60 && s.time < 180) log.ups13++; E.applyLevelUpChoice(s, autopilotChoice(s, s.levelUpChoices) || s.levelUpChoices[0]); }
      if (s.chestPending) { log.chest ||= s.time; s.chestPending = null; }
      const m = s.enemies.find(e => e.isMini); if (m) log.mini ||= s.time;
      s.touchDir = autopilotDir(s, DT); const hp = s.player.hp; E.updateGame(s, DT); log.damage += Math.max(0, hp - s.player.hp);
      if (Math.abs(s.time - 5) < DT) log.seen5 = s.enemies.filter(e => Math.abs(e.pos.x - s.player.pos.x) < 640 && Math.abs(e.pos.y - s.player.pos.y) < 360).length + s.kills;
      if (i % 3600 === 3599) log.kills.push(s.kills);
    }
    return log;
  });
}
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

describe('primi due minuti della modalita\' normale', () => {
  const runs = [1, 2, 3, 4].map(k => play('normal', 180, k));
  it('dopo 5 secondi si e\' gia\' nel vivo: almeno 5 nemici visti o abbattuti', () => { for (const r of runs) expect(r.seen5).toBeGreaterThanOrEqual(5); });
  // 24 partite: con 4 sole il risultato ballava tra 190 e 220 a seconda delle armi uscite
  it('nel primo minuto si abbattono almeno 200 nemici (prima erano 140)', () => { expect(mean(Array.from({ length: 24 }, (_, i) => play('normal', 60, i + 1).kills[0]))).toBeGreaterThan(200); });
  it('mini boss e scrigno arrivano entro il primo minuto', () => {
    for (const r of runs) { expect(r.mini).toBeGreaterThan(30); expect(r.mini).toBeLessThan(40); }
    expect(mean(runs.map(r => r.chest))).toBeLessThan(62); expect(Math.min(...runs.map(r => r.chest))).toBeGreaterThan(0);
  });
  it('i level up dei minuti 1-3 non tornano troppo frequenti', () => { expect(mean(runs.map(r => r.ups13)) / 2).toBeLessThan(6); });
  it('un principiante che non schiva quasi mai non muore per i nemici in piu\'', () => { expect(mean(runs.map(r => r.damage))).toBeLessThan(60); });
});
