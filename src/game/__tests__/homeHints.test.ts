import { describe, expect, it } from 'vitest';
import { homeBanner, recommendedMode } from '../homeHints';

describe('cosa mettere in evidenza nella home', () => {
  it('durante l\'evento di Natale: l\'evento', () => expect(homeBanner(2, true)).toEqual({ kind: 'christmas' }));
  it('senza evento: il prossimo settore da vincere', () => {
    expect(homeBanner(0, false)).toEqual({ kind: 'sector', sector: 0 });
    expect(homeBanner(5, false)).toEqual({ kind: 'sector', sector: 5 });
  });
  it('con tutti i settori vinti la fascia non serve piu\'', () => expect(homeBanner(8, false)).toBeNull());
  it('i Settori sono consigliati finche\' non se ne vince uno', () => {
    expect(recommendedMode(0)).toBe('sectors'); expect(recommendedMode(1)).toBeNull();
  });
});
