import { describe, expect, it } from 'vitest';
import { newQuality, pixelCap, sampleFrame, type Quality } from '../quality';

const play = (q: Quality, fps: number, seconds: number, pixels: number) => { for (let i = 0; i < fps * seconds; i++) sampleFrame(q, 1000 / fps, pixels); return q.level; };
describe('qualita\' automatica', () => {
  it('a 60 fps non cambia niente', () => { expect(play(newQuality(false), 60, 60, 2_400_000)).toBe(0); });
  it('sotto i 52 fps prima si abbassa solo la risoluzione', () => { const q = newQuality(false); expect(play(q, 47, 10, 2_400_000)).toBe(1); expect(pixelCap(1)).toBeLessThan(pixelCap(0)); });
  it('se lo schermo e\' gia\' piccolo quel gradino non serve', () => { expect(play(newQuality(false), 47, 30, 921_600)).toBe(0); });
  it('sotto i 42 fps arriva la modalita\' leggera, dopo aver provato la risoluzione', () => { const q = newQuality(false); expect(play(q, 30, 5, 2_400_000)).toBe(1); expect(play(q, 30, 6, 1_300_000)).toBe(2); expect(play(newQuality(false), 30, 5, 921_600)).toBe(2); });
  it('un rallentamento breve o una pausa lunga non contano', () => { const q = newQuality(false); play(q, 30, 2.1, 2_400_000); play(q, 60, 4, 2_400_000); play(q, 30, 2.1, 2_400_000); expect(q.level).toBe(0); sampleFrame(q, 4000, 2_400_000); expect(q.level).toBe(0); });
  it('i dispositivi deboli partono gia\' leggeri', () => { expect(newQuality(true).level).toBe(2); });
});
