import { describe, expect, it, vi } from 'vitest';
import { createInitialState } from '../engine';
import { creditRun, recordRun, recoverRun } from '../openRun';
import { DEFAULT_STORE, type GameStore } from '../store';
import type { GameState } from '../types';

vi.useFakeTimers({ now: new Date('2026-12-25T10:00:00') });

const store = (over: Partial<GameStore> = {}): GameStore => ({ ...structuredClone(DEFAULT_STORE), coins: 100, diamonds: 5, ...over });
function played(mode: 'normal' | 'sectors' | 'boss_rush' | 'christmas' = 'normal', sector = 0): GameState {
  const s = createInitialState('starter', mode, sector);
  Object.assign(s, { time: 400, wave: 14, kills: 900, score: 12000, coinsEarned: 5000, diamondsEarned: 6, bossesDefeated: 2, chestsOpened: 3 });
  s.player.level = 22; s.abilityDamageStats = { homing_laser: 7000 } as never;
  return s;
}
/** Come succede davvero: salvataggio, chiusura della pagina, riapertura. */
const reopen = (s: GameStore): GameStore => JSON.parse(JSON.stringify(s));

describe('partita interrotta (pagina chiusa o ricaricata)', () => {
  it('alla riapertura accredita quanto una partita finita normalmente', () => {
    const run = played();
    const finished = creditRun(store(), recordRun(run, 'a'));
    const { store: recovered } = recoverRun(reopen({ ...store(), openRun: recordRun(run, 'a') }))!;
    expect(recovered.coins).toBe(5100);
    expect(recovered.diamonds).toBe(11);
    expect(recovered.userProfile).toMatchObject({ maxWave: 14, totalKills: 900, totalBossesDefeated: 2, totalGamesPlayed: 1 });
    expect({ ...recovered, userProfile: { ...recovered.userProfile, id: '' } }).toMatchObject({ coins: finished.coins, points: finished.points });
  });

  it('accredita una volta sola', () => {
    const { store: once } = recoverRun(reopen({ ...store(), openRun: recordRun(played(), 'a') }))!;
    expect(recoverRun(reopen(once))).toBeNull();
  });

  it('non accredita la partita che si sta giocando adesso', () => {
    expect(recoverRun({ ...store(), openRun: recordRun(played(), 'in-corso') }, 'in-corso')).toBeNull();
  });

  it('chi chiude subito dopo aver vinto un settore sblocca il successivo', () => {
    const run = played('sectors', 0); run.victory = true;
    expect(recoverRun(reopen({ ...store(), openRun: recordRun(run, 'a') }))!.store.sectorsCleared).toBe(1);
  });

  it('un settore non finito non sblocca niente', () => {
    expect(recoverRun(reopen({ ...store(), openRun: recordRun(played('sectors', 0), 'a') }))!.store.sectorsCleared || 0).toBe(0);
  });

  it('la Boss Rush non conta per gli obiettivi ma dà le monete', () => {
    const { store: s } = recoverRun(reopen({ ...store(), openRun: recordRun(played('boss_rush'), 'a') }))!;
    expect(s.coins).toBe(5100);
    expect(s.userProfile?.totalKills || 0).toBe(0);
  });

  it('un salvataggio rovinato non blocca il gioco e non regala monete', () => {
    for (const openRun of [{}, { id: 'a' }, { id: 'a', coins: 'x', time: 50 }, { ...recordRun(played(), 'a'), coins: -900 }]) {
      const r = recoverRun({ ...store(), openRun: openRun as never });
      expect(r === null || r.store.coins >= 100).toBe(true);
      expect(Number.isFinite(r ? r.store.coins : 0)).toBe(true);
    }
  });
});
