import type { GameState } from './types';

/** Tasti che scelgono una carta del level up (1, 2, 3), le rigenerano (R) o le saltano (S). */
const CHOICE_KEYS = new Set(['1', '2', '3', 'r', 's']);
/** Appena compare il level up i tasti non scelgono nulla: S serve anche per muoversi (WASD). */
const FRESH_MS = 450;

/**
 * Il tasto va ignorato? Succede quando il level up e' appena comparso, o quando davanti alle carte c'e' ancora lo
 * scrigno (capita se arrivano insieme): prima si sceglieva una carta senza vederla.
 */
export function choiceKeysBlocked(state: GameState, key: string, sinceMs: number): boolean {
  return state.levelUpPending && CHOICE_KEYS.has(key) && (!!state.chestPending || sinceMs < FRESH_MS);
}
