/// <reference types="node" />
import { readdirSync, readFileSync } from 'fs';
import ts from 'typescript';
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

  it('anche i testi con un numero dentro: il polacco va scritto accanto, perche\' la tabella non li trova', () => {
    const missing: string[] = [];
    for (const f of files('src')) { const src = readFileSync(f, 'utf8'); for (const m of src.matchAll(/\bL\([\w.]+,\s*`/g)) if (!/lang === 'pl'[\s\S]{0,120}$/.test(src.slice(0, m.index))) missing.push(src.slice(m.index!, m.index! + 70)); }
    expect(missing).toEqual([]);
  });

  // Playgama 4.2.3: nessun nome di film, serie o altri giochi. Anche i testi mai mostrati finiscono nel gioco pubblicato.
  it('nessun testo contiene nomi di film o serie', () => {
    const BAD = /photon(?:en|s)?(?: or proton)? torped|proton(?:en)? torped|siluri (?:foton|proton)|torped[a-z]* (?:de )?(?:fot|prot|protonow|fotonow)|torpilles? à p(?:h|r)oton|光子鱼雷|质子鱼雷|gargant|卡冈图雅|phoenix squadron|shadow squadron|squadrone (?:fenice|ombra)|凤凰中队|暗影中队|death star|morte nera|estrella de la muerte|étoile de la mort|死星|tie fighter|钛战机|\bborg\b|xenomor|xénomor|异形|ksenomorf|star ?wars|star ?trek|enterprise|jedi|sith\b|mandalor|millennium|federation|federazione|federación|fédération|联邦|federacj/i;
    const code = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap(f => f.isDirectory() ? (f.name === '__tests__' ? [] : code(`${dir}/${f.name}`)) : /\.tsx?$/.test(f.name) ? [`${dir}/${f.name}`] : []);
    const found: string[] = [];
    for (const f of code('src')) {
      const visit = (n: ts.Node): void => {
        const text = ts.isStringLiteralLike(n) || ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n) || ts.isJsxText(n) ? n.text : '';
        if (BAD.test(text) && !/^[a-z0-9_]+$/.test(text)) found.push(`${f}: ${text.slice(0, 60)}`);
        ts.forEachChild(n, visit);
      };
      visit(ts.createSourceFile(f, readFileSync(f, 'utf8'), ts.ScriptTarget.Latest, false, f.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS));
    }
    expect(found).toEqual([]);
  });
});
