// Cosa mettere in evidenza nella home e nella scelta della modalita'.
import { SECTOR_COUNT } from './sectors';

export type HomeBanner = { kind: 'christmas' } | { kind: 'sector'; sector: number } | null;

/** Fascia sotto «Inizia run»: l'evento di Natale finche' dura, poi il prossimo settore da vincere. */
export function homeBanner(sectorsCleared: number, christmas: boolean): HomeBanner {
  if (christmas) return { kind: 'christmas' };
  return sectorsCleared < SECTOR_COUNT ? { kind: 'sector', sector: sectorsCleared } : null;
}

/** Modalita' consigliata a chi inizia: i Settori, finche' non ne vince uno. */
export const recommendedMode = (sectorsCleared: number): 'sectors' | null => (sectorsCleared > 0 ? null : 'sectors');
