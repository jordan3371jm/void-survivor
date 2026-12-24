// Qualita' automatica: se il gioco rallenta si toglie prima cio' che si nota meno.
//   0 = piena   1 = meno risoluzione (solo sugli schermi grandi o molto densi)   2 = modalita' leggera (anche meno effetti)
// Non si torna indietro durante la sessione: rimbalzare tra due livelli darebbe piu' fastidio del rallentamento.
export interface Quality { level: 0 | 1 | 2; acc: number; n: number; soft: number; slow: number }
export const newQuality = (weakDevice: boolean): Quality => ({ level: weakDevice ? 2 : 0, acc: 0, n: 0, soft: 0, slow: 0 });

const CAPS = [2_400_000, 1_300_000, 1_000_000];
/** Pixel massimi del canvas a un certo livello. */
export const pixelCap = (level: number): number => CAPS[level];

const WINDOW_MS = 2000;
/** Da chiamare a ogni fotogramma di gioco attivo. true = il livello e' cambiato (ridimensionare il canvas). */
export function sampleFrame(q: Quality, ms: number, pixels: number): boolean {
  if (q.level === 2 || !(ms > 0) || ms >= 250) return false;
  q.acc += ms; q.n++;
  if (q.acc < WINDOW_MS) return false;
  const fps = q.n * 1000 / q.acc; q.acc = 0; q.n = 0;
  q.soft = fps < 52 ? q.soft + 1 : 0; q.slow = fps < 42 ? q.slow + 1 : 0;
  const canShrink = q.level === 0 && pixels > CAPS[1] * 1.1;
  if (canShrink ? q.soft >= 2 : q.slow >= 2) { q.level = canShrink ? 1 : 2; q.soft = q.slow = 0; return true; }
  return false;
}
