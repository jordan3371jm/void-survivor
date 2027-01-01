import { existsSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createInitialState, prepareRun, spriteJobs, warmSprites } from '../engine';

// Le immagini si preparano prima che servano: se manca qualcosa si torna allo scatto di quando compare un nemico nuovo
describe('immagini pronte in anticipo', () => {
  it('ogni immagine da preparare esiste, senza doppioni, e i boss vengono per ultimi', () => {
    const jobs = spriteJobs(), keys = jobs.map(j => j.path + (j.rim || '')); expect(jobs.length).toBeGreaterThan(40); expect(new Set(keys).size).toBe(keys.length);
    for (const j of jobs) expect(existsSync(`public/assets/${j.path}`), j.path).toBe(true);
    const firstBoss = jobs.findIndex(j => j.path.startsWith('bosses/')); expect(firstBoss).toBeGreaterThan(20); expect(jobs.slice(firstBoss).every(j => j.path.startsWith('bosses/'))).toBe(true);
    expect(jobs.filter(j => j.rim).length).toBeGreaterThan(14); // i nemici scuri hanno il contorno gia' fatto
  });
  it('senza immagini o senza schermo la partita parte lo stesso', async () => {
    await expect(prepareRun(createInitialState('starter', 'normal'), 800, 600, 1, 'it')).resolves.toBeUndefined();
    await expect(warmSprites(async () => {})).resolves.toBe(0);
  });
});

describe('misura degli scatti', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });
  it('il primo fotogramma dopo essere tornati sulla scheda non conta come scatto', async () => {
    const on: Record<string, () => void> = {}, sent: Record<string, number>[] = []; let now = 0;
    vi.stubGlobal('document', { hidden: false, addEventListener: (k: string, f: () => void) => { on[k] = f; } });
    vi.stubGlobal('performance', { now: () => now });
    vi.stubGlobal('bridge', { analytics: { send: (n: string, d: Record<string, number>) => { if (n === 'performance_sample') sent.push(d); } } }); vi.resetModules();
    const { trackPerfFrame } = await import('../telemetry');
    now = 1; trackPerfFrame(16, true); for (let i = 0; i < 100; i++) { now += 16; trackPerfFrame(16, true); }
    on.visibilitychange(); now += 3000; trackPerfFrame(3000, true); // via dalla scheda per tre secondi
    now += 400; trackPerfFrame(400, true); // questo invece e' uno scatto vero
    now += 31000; trackPerfFrame(16, true);
    expect(sent).toHaveLength(1); expect(sent[0].frames_over_1000ms).toBe(0); expect(sent[0].frames_over_250ms).toBe(1);
  });
});
