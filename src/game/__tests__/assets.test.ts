/// <reference types="node" />
import { createHash } from 'crypto';
import { existsSync, readdirSync, readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { SHIPS } from '../../ui/catalog';
import { assetName } from '../assetNames';
import { INTRO_BOSSES } from '../bossIntro';

const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap(f => f.isDirectory() ? files(`${dir}/${f.name}`) : [`${dir}/${f.name}`]);
const sha = (f: string): string => createHash('sha256').update(readFileSync(f)).digest('hex').slice(0, 12);

describe('immagini', () => {
  it('ogni nave e ogni boss ha la sua immagine', () => {
    for (const s of SHIPS) expect(existsSync(`public/assets/ships/${assetName(s.type)}.webp`), s.type).toBe(true);
    for (const b of INTRO_BOSSES) for (const d of ['bosses', 'icons']) expect(existsSync(`public/assets/${d}/${assetName(b)}.webp`), `${d} ${b}`).toBe(true);
  });
  // i nomi dei file si leggono dal browser: anche li' niente film (Playgama 4.2.3)
  it('nessun file ha il nome di un film o di una serie', () => {
    expect(files('public/assets').filter(f => /death.?star|tie_|federation|borg|xeno|star_destroyer|imperial|falcon|enterprise/i.test(f))).toEqual([]);
  });
  // boss, navi e nemici troppo simili a mezzi di film noti, sostituiti nella 1.21.0: non devono tornare
  it('le cinque immagini sostituite non ci sono piu\'', () => {
    const removed = ['dbe6abb4270a', 'cab77c92a85f', '406e51bcab74', '2e9c44565025', 'f9fcd884bbe1', 'cea902725790']; const now = new Set(files('public/assets').map(sha));
    expect(removed.filter(h => now.has(h))).toEqual([]);
  });
});
