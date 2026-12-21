import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { playgama, REWARDED_INTERSTITIAL_GAP_MS } from '../playgame';

const REWARDED = 'rewarded_state_changed';
const INTERSTITIAL = 'interstitial_state_changed';

// Bridge finto: registra gli ascoltatori e lascia al test l'invio degli stati della pubblicita'
function installFakeBridge() {
  const listeners: Record<string, Array<(state: string) => void>> = {};
  const advertisement = {
    isRewardedSupported: true,
    isInterstitialSupported: true,
    on: (evt: string, cb: (state: string) => void) => { (listeners[evt] ||= []).push(cb); },
    off: (evt: string, cb: (state: string) => void) => { listeners[evt] = (listeners[evt] || []).filter(x => x !== cb); },
    showRewarded: vi.fn(),
    showInterstitial: vi.fn(),
  };
  const sdk = playgama as any;
  sdk.bridge = { EVENT_NAME: { REWARDED_STATE_CHANGED: REWARDED, INTERSTITIAL_STATE_CHANGED: INTERSTITIAL }, advertisement };
  sdk.initialized = true;
  sdk.rewardedOpen = false;
  sdk.lastRewardedAt = Number.NEGATIVE_INFINITY;
  const emit = (evt: string, state: string) => [...(listeners[evt] || [])].forEach(cb => cb(state));
  return { advertisement, emit };
}

describe('nessun interstitial subito dopo una pubblicita\' con premio', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-21T12:00:00Z')); });
  afterEach(() => { vi.useRealTimers(); });

  it('salta l\'interstitial per un minuto dopo un revive chiuso prima della fine', async () => {
    const { advertisement, emit } = installFakeBridge();
    const result = playgama.showRewarded('revive');
    emit(REWARDED, 'loading');
    emit(REWARDED, 'opened');
    emit(REWARDED, 'closed');
    expect(await result).toBe(false);

    vi.advanceTimersByTime(2000); // il game over arriva 2 s dopo
    await playgama.showInterstitial('game_over');
    expect(advertisement.showInterstitial).not.toHaveBeenCalled();

    vi.advanceTimersByTime(REWARDED_INTERSTITIAL_GAP_MS);
    await playgama.showInterstitial('game_over');
    expect(advertisement.showInterstitial).toHaveBeenCalledTimes(1);
  });

  it('non mostra un interstitial mentre la pubblicita\' con premio e\' aperta', async () => {
    const { advertisement, emit } = installFakeBridge();
    const result = playgama.showRewarded('double_coins');
    emit(REWARDED, 'opened');
    vi.advanceTimersByTime(REWARDED_INTERSTITIAL_GAP_MS + 5000); // pubblicita' lunga
    await playgama.showInterstitialAndWait('boss_defeated');
    expect(advertisement.showInterstitial).not.toHaveBeenCalled();
    emit(REWARDED, 'rewarded');
    emit(REWARDED, 'closed');
    expect(await result).toBe(true);
  });

  it('una pubblicita\' con premio che non si carica non blocca l\'interstitial', async () => {
    const { advertisement, emit } = installFakeBridge();
    const result = playgama.showRewarded('revive');
    emit(REWARDED, 'loading');
    emit(REWARDED, 'failed');
    expect(await result).toBe(false);
    await playgama.showInterstitial('game_over');
    expect(advertisement.showInterstitial).toHaveBeenCalledTimes(1);
  });
});
