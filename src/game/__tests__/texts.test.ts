/// <reference types="node" />
import { readdirSync, readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { plFromEn } from '../pl';

const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap(f => f.isDirectory() ? (f.name === '__tests__' ? [] : files(`${dir}/${f.name}`)) : f.name.endsWith('.tsx') ? [`${dir}/${f.name}`] : []);
const LIT = "('(?:[^'\\\\]|\\\\.)*'|\"(?:[^\"\\\\]|\\\\.)*\")";

describe('testi', () => {
  it('ogni testo dell\'interfaccia ha la versione polacca', () => {
    const missing: string[] = [], same = new Set(['Boss Rush', 'MAX', 'Pilot']);
    for (const f of files('src')) for (const m of readFileSync(f, 'utf8').matchAll(new RegExp(`\\bL\\([\\w.]+,\\s*${LIT},\\s*${LIT}`, 'g'))) {
      const en = m[2].slice(1, -1).replace(/\\(['"])/g, '$1'); if (plFromEn(en) === en && !same.has(en) && /[a-z]{3}/i.test(en)) missing.push(en);
    }
    expect(missing).toEqual([]);
  });
});
