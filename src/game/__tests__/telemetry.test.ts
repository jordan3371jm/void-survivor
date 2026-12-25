import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createInitialState } from '../engine';
import { recordRun } from '../openRun';
import { GAME_VERSION, trackClosedRun } from '../telemetry';

const sent: [string, Record<string, unknown>][] = [];
beforeEach(() => { sent.length = 0; (globalThis as any).bridge = { analytics: { send: (n: string, d: Record<string, unknown>) => sent.push([n, d]) } }; });
afterEach(() => { delete (globalThis as any).bridge; });

describe('statistiche di una partita interrotta', () => {
  const closed = (mode: 'normal' | 'sectors', victory = false) => {
    const s = createInitialState('starter', mode, 2); Object.assign(s, { time: 301.6, wave: 11, bossesDefeated: 2, victory }); s.player.level = 25;
    trackClosedRun(recordRun(s, 'a')); return sent[0];
  };
  it('conta come partita finita per chiusura della pagina, con tempo, ondata e livello', () => {
    expect(closed('normal')).toEqual(['progression_failed', { game_version: GAME_VERSION, step_id: 'run', mode: 'normal', reason: 'closed', seconds: 302, wave: 11, level: 25, bosses: 2 }]);
  });
  it('nei Settori dice quale settore (da 1 a 8)', () => expect(closed('sectors')[1]).toMatchObject({ mode: 'sectors', sector: 3 }));
  it('se la partita era gia\' vinta resta una vittoria', () => expect(closed('sectors', true)).toMatchObject(['progression_completed', { reason: 'victory' }]));
});
