import { describe, expect, it } from 'vitest';
import { bossSubtitle, drawBossIntro, fitName, INTRO_BOSSES } from '../bossIntro';
import { createInitialState, renderGame } from '../engine';
import type { EnemyType } from '../types';
import { fakeCtx } from './helpers';

const LANGS = ['it', 'en', 'es', 'fr', 'zh', 'pl'] as const;
/** Misura simile al carattere del gioco: largo circa 0,86 volte l'altezza per lettera. */
const measure = (text: string, size: number): number => text.length * size * 0.86;
const LONGEST = ['DESTRUCTEUR DE PLANÈTES', 'DISTRUTTORE DI PIANETI', 'DIVORATORE DI GALASSIE', 'SZEŚCIAN ASYMILATORA', 'KRAKEN SPAZIALE', 'BOSS'];

describe('titoli dei boss', () => {
  it('ogni boss ha un sottotitolo tradotto in tutte le lingue', () => {
    expect(INTRO_BOSSES.length).toBe(8);
    for (const type of INTRO_BOSSES) {
      const en = bossSubtitle(type, 'en'); expect(en.length).toBeGreaterThan(4);
      for (const l of LANGS) if (l !== 'en') { expect(bossSubtitle(type, l), `${type} ${l}`).not.toBe(en); expect(bossSubtitle(type, l).length).toBeGreaterThan(2); }
    }
    expect(new Set(INTRO_BOSSES.map(t => bossSubtitle(t, 'it'))).size).toBe(8);
  });

  it('il nome sta sempre nello spazio tra le due immagini, al massimo su due righe', () => {
    for (const name of LONGEST) for (const max of [300, 460, 800]) {
      const { lines, size } = fitName(name, max, measure);
      expect(lines.length).toBeLessThanOrEqual(2); expect(lines.join(' ')).toBe(name);
      for (const l of lines) expect(measure(l, size), `${name} in ${max}`).toBeLessThanOrEqual(max);
    }
  });

  it('un nome lungo su schermo stretto va su due righe invece di diventare minuscolo', () => {
    expect(fitName('DESTRUCTEUR DE PLANÈTES', 460, measure).lines).toEqual(['DESTRUCTEUR', 'DE PLANÈTES']);
    expect(fitName('BOSS', 460, measure)).toEqual({ lines: ['BOSS'], size: 44 });
  });

  it('usa solo i caratteri del gioco', () => {
    for (const type of INTRO_BOSSES) {
      const log: string[] = [];
      drawBossIntro(fakeCtx(log), { type, name: 'NOME DEL BOSS', subtitle: 'sottotitolo', alpha: 1, time: 3, x: 0, y: 0, w: 900, h: 140, iconSize: 104, scale: 1 });
      const fonts = log.filter(l => l.startsWith('font=')); expect(fonts.length).toBeGreaterThan(1);
      for (const f of fonts) expect(f).toMatch(/Orbitron|Exo 2/);
      expect(log.some(l => l.includes('sottotitolo'))).toBe(true);
    }
  });

  it('nella partita italiana non compare nessun sottotitolo inglese', () => {
    for (const type of INTRO_BOSSES) {
      const s = createInitialState('starter', 'normal'); s.currentBossType = type as EnemyType; s.bossNameTimer = 2;
      const log: string[] = []; renderGame(fakeCtx(log), s, 1280, 720, 'it', true);
      expect(log.join('\n')).toContain(bossSubtitle(type, 'it'));
      expect(log.join('\n')).not.toMatch(/IRON TYRANNY|ALL WILL BE ONE|RULER OF THE VOID/);
    }
  });
});
