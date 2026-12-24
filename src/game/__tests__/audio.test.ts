import { beforeEach, describe, expect, it, vi } from 'vitest';

class FakeAudio { static last: FakeAudio; volume = 1; loop = false; preload = ''; currentTime = 0; paused = true; constructor(public src: string) { FakeAudio.last = this; } addEventListener() {} async play() { this.paused = false; } pause() { this.paused = true; } }

describe('pulsante audio', () => {
  beforeEach(() => { vi.resetModules(); (globalThis as any).Audio = FakeAudio; });
  it('spegne e riaccende la musica senza perdere il volume scelto', async () => {
    const a = await import('../audio'); a.setMusicVolume(0.5); a.startBackgroundMusic(); const full = FakeAudio.last.volume; expect(full).toBeGreaterThan(0);
    a.setUserMuted(true); expect(FakeAudio.last.volume).toBe(0); a.setMusicVolume(0.8); expect(FakeAudio.last.volume).toBe(0);
    a.setUserMuted(false); expect(FakeAudio.last.volume).toBeGreaterThan(full);
  });
  it('la piattaforma e il giocatore non si annullano a vicenda', async () => {
    const a = await import('../audio'); a.setMusicVolume(0.5); a.startBackgroundMusic();
    a.setUserMuted(true); a.setPlatformMuted(true); a.setPlatformMuted(false); expect(FakeAudio.last.volume).toBe(0);
    a.setPlatformMuted(true); a.setUserMuted(false); expect(FakeAudio.last.volume).toBe(0); a.setPlatformMuted(false); expect(FakeAudio.last.volume).toBeGreaterThan(0);
  });
});
