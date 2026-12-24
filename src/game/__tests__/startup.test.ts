import { readFileSync } from 'fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startUp, type StartupSteps } from '../startup';

function fake(o: Partial<StartupSteps> = {}) {
  const log: string[] = [], percents: number[] = [];
  const step = (n: string) => vi.fn(async () => { log.push(n); });
  const steps: StartupSteps = {
    initBridge: step('bridge'), showSplash: () => { log.push('schermata'); }, loadSaves: step('salvataggi'),
    loadGame: vi.fn(async () => { log.push('codice'); return { loadAssets: async (p: (k: number) => void) => { p(0.5); p(1); log.push('immagini'); }, render: () => { log.push('disegno'); } }; }),
    firstFrame: step('fotogramma'), progress: p => { percents.push(p); }, ready: () => { log.push('pronto'); }, failed: () => { log.push('errore'); }, ...o,
  };
  return { steps, log, percents };
}
const never = () => new Promise<never>(() => {});

describe('avvio', () => {
  beforeEach(() => { vi.useFakeTimers(); }); afterEach(() => { vi.useRealTimers(); });
  const go = async (s: StartupSteps) => { const p = startUp(s); await vi.advanceTimersByTimeAsync(60_000); await p; };

  it('segue l\'ordine richiesto: prima il Bridge, poi il gioco, per ultimo il segnale di pronto', async () => {
    const f = fake(); await go(f.steps);
    expect(f.log).toEqual(['bridge', 'schermata', 'salvataggi', 'codice', 'immagini', 'disegno', 'fotogramma', 'pronto']);
  });
  it('finche\' il Bridge non ha finito non si carica e non si mostra niente', async () => {
    let done = () => {}; const f = fake({ initBridge: () => new Promise<void>(r => { done = r; }) }); const p = startUp(f.steps);
    await vi.advanceTimersByTimeAsync(5000); expect(f.log).toEqual([]); expect(f.percents).toEqual([]);
    done(); await vi.advanceTimersByTimeAsync(1000); await p; expect(f.log[0]).toBe('schermata'); expect(f.log.at(-1)).toBe('pronto');
  });
  it('l\'avanzamento sale sempre e arriva a 100 solo a gioco visibile', async () => {
    const f = fake(); const at100: string[] = []; const orig = f.steps.progress; f.steps.progress = p => { orig(p); if (p === 100) at100.push(...f.log); }; await go(f.steps);
    for (let i = 1; i < f.percents.length; i++) expect(f.percents[i]).toBeGreaterThanOrEqual(f.percents[i - 1]);
    expect(f.percents.filter(p => p === 100).length).toBe(1); expect(at100).toContain('fotogramma'); expect(at100).not.toContain('pronto');
  });
  it('se la piattaforma, i salvataggi o le immagini non rispondono il gioco parte lo stesso', async () => {
    for (const k of ['initBridge', 'loadSaves', 'firstFrame'] as const) { const f = fake({ [k]: never }); await go(f.steps); expect(f.log, k).toContain('disegno'); expect(f.log.at(-1), k).toBe('pronto'); expect(f.percents.at(-1), k).toBe(100); }
    const f = fake({ loadGame: async () => ({ loadAssets: never, render: () => { f.log.push('disegno'); } }) }); await go(f.steps); expect(f.log.at(-1)).toBe('pronto');
    const e = fake({ initBridge: async () => { throw new Error('x'); }, loadSaves: async () => { throw new Error('y'); } }); await go(e.steps); expect(e.log.at(-1)).toBe('pronto');
  });
  it('se il codice del gioco non si scarica riprova, poi mostra il pulsante e libera la schermata della piattaforma', async () => {
    const load = vi.fn(async () => { throw new Error('rete'); }); const f = fake({ loadGame: load }); await go(f.steps);
    expect(load).toHaveBeenCalledTimes(2); expect(f.log).toContain('errore'); expect(f.log).not.toContain('pronto'); expect(f.percents.at(-1)).toBe(100);
  });
});

describe('pagina', () => {
  const html = readFileSync('index.html', 'utf8');
  it('lo script di Playgama e\' il primo, non e\' asincrono e non e\' aggiunto dal codice', () => {
    const first = html.match(/<script[^>]*>/)![0]; expect(first).toContain('https://bridge.playgama.com/v2/stable/playgama-bridge.js'); expect(first).not.toMatch(/async|defer|type="module"/);
    expect(html.indexOf(first)).toBeLessThan(html.indexOf('</head>')); expect(html).not.toContain('createElement(');
  });
  it('prima del Bridge non si carica e non si vede niente del gioco', () => {
    expect(html).not.toMatch(/rel="(preload|modulepreload|prefetch)"/); expect(html).toMatch(/id="vs-splash"[^>]* hidden/);
    expect([...html.matchAll(/<script[^>]*src="([^"]+)"/g)].map(m => m[1])).toEqual(['https://bridge.playgama.com/v2/stable/playgama-bridge.js', '/src/boot.ts']);
    const boot = readFileSync('src/boot.ts', 'utf8'); expect([...boot.matchAll(/^import .*from ['"](.+)['"]/gm)].map(m => m[1]).sort()).toEqual(['./game/playgame', './game/startup', './game/storage']);
  });
});
