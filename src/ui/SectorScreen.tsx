// Scelta del settore: 8 missioni brevi, ognuna col suo pianeta; si sblocca la successiva vincendo.
import React, { useEffect, useRef } from 'react';
import { Check, Lock, Play } from 'lucide-react';
import type { Language } from '../game/i18n';
import { SECTORS, sectorName, sectorUnlocked } from '../game/sectors';
import { SCENERIES, drawPlanetIcon } from '../game/scenery';
import { assetName } from '../game/assetNames';
import { L, TopBar } from './common';

const ASSET_BASE_URL: string = import.meta.env.BASE_URL || '/';
export const sectorColor = (i: number): string => SCENERIES[i].planet.c1;

export function SectorPlanet({ index, size, className }: { index: number; size: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current, ctx = c?.getContext('2d'); if (!c || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1); c.width = c.height = Math.round(size * dpr);
    drawPlanetIcon(ctx, index, c.width);
  }, [index, size]);
  return <canvas ref={ref} className={className} style={{ width: size, height: size }} aria-hidden="true" />;
}

export function SectorScreen({ lang, cleared, busy, onPlay, onBack, right, children }: { lang: Language; cleared: number; busy: boolean; onPlay: (sector: number) => void; onBack: () => void; right: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="vs-screen vs-screen--mode">
      <TopBar title={L(lang, 'Settori', 'Sectors', 'Sectores', 'Secteurs', '星区')} onBack={onBack} lang={lang} right={right} />
      <main className="vs-content vs-content--center">
        <p className="vs-eyebrow">{L(lang, '15 ONDATE · 3 BOSS · 8 MINUTI', '15 WAVES · 3 BOSSES · 8 MINUTES', '15 OLEADAS · 3 JEFES · 8 MINUTOS', '15 VAGUES · 3 BOSS · 8 MINUTES', '15波 · 3个Boss · 8分钟')}</p>
        <div className="vs-sector-grid">
          {SECTORS.map((s, i) => {
            const open = sectorUnlocked(cleared, i), done = i < cleared, next = open && !done;
            return (
              <button key={i} type="button" className={`vs-sector-card${open ? '' : ' is-locked'}${next ? ' is-next' : ''}`} style={{ ['--accent' as any]: sectorColor(i) }} disabled={!open || busy} onClick={() => onPlay(i)}>
                <span className="vs-sector-planet"><SectorPlanet index={i} size={92} />{!open && <span className="vs-sector-lock"><Lock size={20} /></span>}{done && <span className="vs-sector-done"><Check size={15} strokeWidth={3} /></span>}</span>
                <span className="vs-sector-info">
                  <span className="vs-sector-n">{L(lang, 'Settore', 'Sector', 'Sector', 'Secteur', '星区')} {i + 1}</span>
                  <b className="vs-sector-name">{sectorName(i, lang)}</b>
                  <span className="vs-sector-bosses">{s.bosses.map(b => <img key={b} src={`${ASSET_BASE_URL}assets/icons/${assetName(b)}.webp`} alt="" width={26} height={26} loading="lazy" decoding="async" draggable={false} />)}</span>
                </span>
                {open && <span className="vs-sector-cta"><Play size={14} fill="currentColor" />{done ? L(lang, 'Rigioca', 'Replay', 'Repetir', 'Rejouer', '重玩') : L(lang, 'GIOCA', 'PLAY', 'JUGAR', 'JOUER', '开始')}</span>}
              </button>
            );
          })}
        </div>
        {children}
      </main>
    </div>
  );
}
