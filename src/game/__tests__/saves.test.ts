import { describe, expect, it, vi } from 'vitest';
let saved: string | null = null;
vi.mock('../storage', () => ({ storageGetItem: () => saved, storageSetItem: () => {} }));
import { addHighScore, loadStore } from '../store';
import { SHIPS } from '../../ui/catalog';

const load = (data: unknown) => { saved = JSON.stringify(data); return loadStore(); };
describe('salvataggi vecchi o incompleti', () => {
  it('un profilo senza la lista dei punteggi non blocca la fine della partita', () => {
    const s = load({ coins: 10, userProfile: { id: 'a', name: 'Prova' } });
    const after = addHighScore(s, 500, 20, 90, 4);
    expect(after.userProfile!.highScores).toHaveLength(1); expect(after.userProfile!.name).toBe('Prova');
  });
  it('monete, diamanti e livelli mancanti o rovinati tornano a valori validi', () => {
    const s = load({ coins: null, diamonds: 'x', points: null, abilityAttackLevels: null, currentShip: 'nave_che_non_esiste', userProfile: null });
    expect([s.coins, s.diamonds, s.points]).toEqual([0, 0, 0]); expect(s.abilityAttackLevels).toEqual({}); expect(s.currentShip).toBe('starter'); expect(s.userProfile).toBeNull();
  });
  it('ogni nave del gioco resta equipaggiata dopo il caricamento', () => { for (const { type } of SHIPS) expect(load({ coins: 1, currentShip: type }).currentShip).toBe(type); });
  it('un salvataggio buono resta com\'e\'', () => {
    const s = load({ coins: 1234.5, diamonds: 7, points: 3, currentShip: 'void_ship', ships: { void_ship: true }, abilityAttackLevels: { meteor: 4 }, userProfile: { id: 'a', name: 'P', highScores: [{ score: 9, kills: 1, time: 1, level: 1, date: 1 }] } });
    expect([s.coins, s.diamonds, s.points, s.currentShip, s.abilityAttackLevels.meteor, s.userProfile!.highScores.length]).toEqual([1234.5, 7, 3, 'void_ship', 4, 1]);
  });
});
