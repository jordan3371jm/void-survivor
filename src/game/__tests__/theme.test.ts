/// <reference types="node" />
import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync('src/index.css', 'utf8');
const block = (selector: string): Record<string, string> => {
  const i = css.indexOf(selector); const body = css.slice(css.indexOf('{', i) + 1, css.indexOf('}', i));
  return Object.fromEntries([...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(m => [m[1], m[2].trim()]));
};
const light = block(':root[data-theme="light"]'), auto = block(':root[data-theme="auto"]');
const lum = (hex: string): number => {
  const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const contrast = (a: string, b: string): number => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

describe('tema chiaro', () => {
  it('«Chiaro» e «Automatico» usano gli stessi colori', () => expect(auto).toEqual(light));
  it('i colori usati per i testi si leggono sulle schede e sullo sfondo', () => {
    for (const k of ['--text', '--muted', '--teal', '--cyan', '--violet', '--magenta', '--gold', '--danger', '--success', '--coin', '--gem', '--star', '--xmas', '--evo']) {
      expect(light[k], k).toMatch(/^#[0-9a-f]{6}$/i);
      expect(contrast(light[k], '#ffffff'), `${k} sulle schede`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(light[k], light['--bg']), `${k} sullo sfondo`).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('passaggi tra le schermate, fotogramma per fotogramma', () => {
  const rule = (selector: string) => { const i = css.indexOf(`\n${selector} {`); return i < 0 ? '' : css.slice(css.indexOf('{', i), css.indexOf('}', i)); };
  it('sfuma solo il contenuto: lo sfondo della schermata non sparisce mai', () => {
    expect(rule('.vs-screen')).not.toContain('animation'); expect(rule('.vs-screen > *')).toContain('vs-fade-in');
  });
  it('in partita la pagina dietro al gioco e\' scura anche col tema chiaro: nessun lampo bianco', () => {
    expect(rule('html.vs-playing, html.vs-playing body')).toMatch(/background:\s*#05060f/);
    const app = readFileSync('src/App.tsx', 'utf8'); expect(app).toMatch(/useLayoutEffect\(\(\) => \{\s*document\.documentElement\.classList\.toggle\('vs-playing', screen === 'playing'\)/);
  });
});
