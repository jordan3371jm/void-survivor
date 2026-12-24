// Playgama Bridge SDK v2 Integration
// Documentazione: https://wiki.playgama.com/playgama/bridge-sdk

import { Capacitor } from '@capacitor/core';
import { isItch } from './target';
import { GAME_VERSION, trackPurchase } from './telemetry';
import { authorizePlatformPlayer, getPlatformPlayer } from './bridge';

/** Pausa minima tra la fine di una pubblicita' con premio e il prossimo interstitial (come il limite tra due interstitial). */
export const REWARDED_INTERSTITIAL_GAP_MS = 60000;

/** true quando il gioco gira come app Android/iOS (Capacitor), false sul web */
export const isNativeApp = (): boolean => { try { return Capacitor.isNativePlatform(); } catch { return false; } };

class PlaygamaSDK {
  private initialized = false;
  private bridge: any = null;

  private initPromise: Promise<void> | null = null;

  // Una sola inizializzazione, anche se viene chiamata piu' volte (avvio + App)
  initialize(): Promise<void> {
    if (!this.initPromise) this.initPromise = this.doInitialize();
    return this.initPromise;
  }

  private async doInitialize(): Promise<void> {
    if (this.initialized) return;
    if (isItch) return; // itch.io: nessuna piattaforma, nessuna pubblicita'
    // Nell'app non c'e' Playgama: le pubblicita' passano da AdMob
    if (!isItch && isNativeApp()) { import('./nativeAds').then(m => m.initNativeAds()).catch(e => console.warn('[AdMob]', e)); return; }

    let attempts = 0;
    const maxAttempts = 100; // 5 secondi al massimo

    // si ferma subito se lo script del Bridge non si e' potuto scaricare (es. sito fuori da Playgama offline / bloccato)
    while (!(window as any).bridge && !(window as any).__bridgeFailed && attempts < maxAttempts) {
      await new Promise(resolve => setTimeout(resolve, 50));
      attempts++;
    }

    this.bridge = (window as any).bridge;

    if (!this.bridge) {
      console.warn('[Playgama] Bridge non trovato');
      return;
    }

    // prima dell'avvio: gli errori raccolti da Playgama portano cosi' la versione del gioco
    try { this.bridge.gameVersion = GAME_VERSION; } catch { /* proprieta' non disponibile */ }

    try {
      await this.bridge.initialize();
      this.initialized = true;
      this.subscribePlatformEvents();
    } catch (error) {
      console.error('[Playgama] Errore inizializzazione:', error);
    }
  }

  // Eventi della piattaforma: pausa (tab in background, pubblicita', ecc.) e audio on/off.
  // Playgama richiede che il gioco si fermi e silenzi l'audio quando glielo chiede.
  private pauseListeners: Array<(paused: boolean) => void> = [];
  private audioListeners: Array<(enabled: boolean) => void> = [];

  onPauseChanged(cb: (paused: boolean) => void): void { this.pauseListeners.push(cb); }
  onAudioChanged(cb: (enabled: boolean) => void): void {
    this.audioListeners.push(cb);
    // stato iniziale (proprieta' in Bridge v2)
    try {
      const a = this.bridge?.platform?.isAudioEnabled;
      const enabled = typeof a === 'function' ? !!a.call(this.bridge.platform) : a !== false;
      if (!enabled) cb(false);
    } catch { /* ignora */ }
  }

  private subscribePlatformEvents(): void {
    try {
      const names = this.bridge.EVENT_NAME || {};
      const pauseEvt = names.PAUSE_STATE_CHANGED || 'pause_state_changed';
      const audioEvt = names.AUDIO_STATE_CHANGED || 'audio_state_changed';
      if (typeof this.bridge.platform?.on !== 'function') return;
      this.bridge.platform.on(pauseEvt, (paused: boolean) => this.pauseListeners.forEach(cb => cb(!!paused)));
      this.bridge.platform.on(audioEvt, (enabled: boolean) => this.audioListeners.forEach(cb => cb(!!enabled)));
    } catch (error) {
      console.warn('[Playgama] Eventi pausa/audio non disponibili:', error);
    }
  }

  isInitialized(): boolean {
    return this.initialized && !!this.bridge;
  }

  /** Lingua del giocatore indicata dalla piattaforma (es. 'it', 'en'), se disponibile. */
  getLanguage(): string | null {
    try {
      const l = this.bridge?.platform?.language;
      return typeof l === 'string' && l ? l.slice(0, 2).toLowerCase() : null;
    } catch { return null; }
  }

  /** Avanzamento del caricamento, 0-100: finche' non arriva a 100 il Bridge tiene la sua schermata sopra il gioco. */
  setLoadingProgress(percent: number): void {
    if (!this.isInitialized()) return;
    try { this.bridge.setGameLoadingProgress?.(percent); } catch { /* non deve mai bloccare l'avvio */ }
  }

  sendGameReady(): void {
    if (!this.isInitialized()) return;
    try {
      this.bridge.platform.sendMessage('game_ready');
    } catch (error) {
      console.error('[Playgama] Errore invio game_ready:', error);
    }
  }

  // Dopo una pubblicita' con premio non parte subito un interstitial: due pubblicita' di fila
  // (ad esempio revive chiuso prima della fine e poi il game over) sono fastidiose per il giocatore.
  private rewardedOpen = false;
  private lastRewardedAt = Number.NEGATIVE_INFINITY;
  /** true mentre e' aperta una pubblicita' con premio o se ne e' chiusa una da meno di un minuto. */
  rewardedRecently(): boolean {
    return this.rewardedOpen || Date.now() - this.lastRewardedAt < REWARDED_INTERSTITIAL_GAP_MS;
  }

  async showInterstitial(placement: string = 'game_over'): Promise<void> {
    if (this.rewardedRecently()) return;
    if (!isItch && isNativeApp()) { const m = await import('./nativeAds'); return m.showNativeInterstitial(); }
    if (!this.isInitialized() || !this.bridge.advertisement) return;

    try {
      if (!this.bridge.advertisement.isInterstitialSupported) return;
      this.bridge.advertisement.showInterstitial(placement);
    } catch (error) {
      console.error('[Playgama] Errore showInterstitial:', error);
    }
  }

  /**
   * Interstitial che si puo' aspettare: risolve quando la pubblicita' e' chiusa, fallita o non mostrata
   * (ad esempio perche' ne e' passata un'altra da meno di un minuto). Usato nelle pause naturali della partita.
   */
  showInterstitialAndWait(placement: string): Promise<void> {
    if (this.rewardedRecently()) return Promise.resolve();
    if (!isItch && isNativeApp()) return import('./nativeAds').then(m => m.showNativeInterstitial()).catch(() => {});
    const ad = this.isInitialized() ? this.bridge?.advertisement : null;
    if (!ad || !ad.isInterstitialSupported) return Promise.resolve();
    return new Promise<void>((resolve) => {
      let done = false; let opened = false;
      const evt = this.bridge.EVENT_NAME?.INTERSTITIAL_STATE_CHANGED || 'interstitial_state_changed';
      const finish = () => { if (done) return; done = true; try { ad.off?.(evt, onState); } catch { /* ignora */ } resolve(); };
      const onState = (st: string) => { if (st === 'opened' || st === 'loading') opened = true; if (st === 'closed' || st === 'failed') finish(); };
      try { ad.on?.(evt, onState); } catch { /* ignora */ }
      try { ad.showInterstitial(placement); } catch { finish(); return; }
      // se entro 2 s non parte nessuna pubblicita' (limite di frequenza, nessun annuncio) si prosegue; tetto di 60 s
      setTimeout(() => { if (!opened) finish(); }, 2000);
      setTimeout(finish, 60000);
    });
  }

  async showRewarded(placement: string = 'extra_life'): Promise<boolean> {
    if (!isItch && isNativeApp()) {
      const m = await import('./nativeAds');
      try { return await m.showNativeRewarded(); } finally { this.lastRewardedAt = Date.now(); }
    }
    if (!this.isInitialized() || !this.bridge.advertisement) return false;

    return new Promise((resolve) => {
      let rewarded = false;
      let resolved = false;

      const safeResolve = (value: boolean) => {
        if (this.rewardedOpen) this.lastRewardedAt = Date.now();
        this.rewardedOpen = false;
        if (!resolved) {
          resolved = true;
          resolve(value);
        }
      };

      try {
        if (!this.bridge.advertisement.isRewardedSupported) {
          safeResolve(false);
          return;
        }

        const handler = (state: string) => {
          if (state === 'opened') {
            this.rewardedOpen = true;
            this.lastRewardedAt = Date.now();
          } else if (state === 'rewarded') {
            rewarded = true;
          } else if (state === 'closed' || state === 'failed') {
            if (this.bridge.EVENT_NAME?.REWARDED_STATE_CHANGED) {
              this.bridge.advertisement.off(this.bridge.EVENT_NAME.REWARDED_STATE_CHANGED, handler);
            }
            safeResolve(rewarded);
          }
        };

        if (this.bridge.EVENT_NAME?.REWARDED_STATE_CHANGED) {
          this.bridge.advertisement.on(this.bridge.EVENT_NAME.REWARDED_STATE_CHANGED, handler);
        } else {
          safeResolve(false);
          return;
        }

        setTimeout(() => {
          if (!resolved) {
            if (this.bridge.EVENT_NAME?.REWARDED_STATE_CHANGED) {
              this.bridge.advertisement.off(this.bridge.EVENT_NAME.REWARDED_STATE_CHANGED, handler);
            }
            safeResolve(false);
          }
        }, 120000);

        this.bridge.advertisement.showRewarded(placement);
      } catch (error) {
        console.error('[Playgama] Errore showRewarded:', error);
        safeResolve(false);
      }
    });
  }

  isInterstitialSupported(): boolean {
    if (!isItch && isNativeApp()) return true;
    return this.isInitialized() && !!this.bridge.advertisement?.isInterstitialSupported;
  }

  isRewardedSupported(): boolean {
    if (!isItch && isNativeApp()) return true;
    return this.isInitialized() && !!this.bridge.advertisement?.isRewardedSupported;
  }

  // Acquisti con soldi veri (Bridge payments): solo dove la piattaforma li supporta
  paymentsSupported(): boolean {
    return this.isInitialized() && !!this.bridge?.payments?.isSupported;
  }
  async getCatalog(): Promise<Record<string, string>> {
    if (!this.paymentsSupported()) return {};
    try {
      const items: any[] = await this.bridge.payments.getCatalog();
      const out: Record<string, string> = {};
      for (const it of items || []) if (it?.id) out[it.id] = String(it.price ?? (it.priceValue != null ? `${it.priceValue} ${it.priceCurrencyCode || ''}` : ''));
      return out;
    } catch (e) { console.warn('[Playgama] catalogo', e); return {}; }
  }
  async getPurchases(): Promise<string[]> {
    if (!this.paymentsSupported()) return [];
    try { const list: any[] = await this.bridge.payments.getPurchases(); return (list || []).map(p => p?.id || p?.productId).filter(Boolean); }
    catch (e) { console.warn('[Playgama] acquisti', e); return []; }
  }
  /** Segna come usato un acquisto consumabile (monete, diamanti) dopo averlo consegnato. */
  async consumePurchase(id: string): Promise<void> {
    if (!this.paymentsSupported()) return;
    try { await this.bridge.payments.consumePurchase(id); } catch (e) { console.warn('[Playgama] consumo', e); }
  }
  /** Avvia l'acquisto: true solo se il pagamento e' andato a buon fine. */
  async purchase(id: string): Promise<boolean> {
    if (!this.paymentsSupported()) return false;
    // Playgama vende solo ai giocatori registrati: l'accesso si chiede prima, non dopo un pagamento rifiutato
    if (this.needsLogin() && this.bridge.platform?.id === 'playgama') {
      const r = await this.loginForPurchase(id); if (r !== 'pay') return r === 'owned';
    }
    try { return await this.pay(id); }
    catch (e) {
      // altre piattaforme: l'accesso si chiede solo se il pagamento lo pretende
      if (this.needsLogin() && /regist|authori|log ?in|sign ?in/i.test(String((e as any)?.message ?? e))) {
        const r = await this.loginForPurchase(id); if (r !== 'pay') return r === 'owned';
        try { return await this.pay(id); } catch (e2) { e = e2; }
      }
      console.warn('[Playgama] acquisto annullato', e); trackPurchase(id, false, e); return false;
    }
  }
  private async pay(id: string): Promise<boolean> {
    const r = await this.bridge.payments.purchase(id); trackPurchase(id, !!r, r ? undefined : null); return !!r;
  }
  private needsLogin(): boolean { const p = getPlatformPlayer(); return p.supported && !p.authorized; }
  /** 'pay' = si puo' pagare; 'owned' = l'account l'aveva gia' comprato (si consegna senza pagare); 'stop' = accesso rifiutato. */
  private async loginForPurchase(id: string): Promise<'pay' | 'owned' | 'stop'> {
    if (!(await authorizePlatformPlayer())) { trackPurchase(id, false, 'login_declined'); return 'stop'; }
    return (await this.getPurchases()).includes(id) ? 'owned' : 'pay';
  }

  // Banner (Advanced Banners), visibili su ogni dispositivo senza coprire niente:
  // un solo banner su ogni dispositivo: una striscia in basso (computer, telefoni, tablet),
  //   e il gioco si restringe sopra (variabile CSS --ad-bottom), cosi' nessun pulsante finisce sotto.
  // Le soglie qui devono restare uguali alle chiavi di public/playgama-bridge-config.json.
  private bannerWanted: 'menu' | 'gameplay' | 'pages' | null = null;
  private bannerShown: string | null = null;
  private bannerReserve = '';
  private bannerResizeHooked = false;
  setSideBanners(placement: 'menu' | 'gameplay' | 'pages' | null): void {
    this.bannerWanted = placement;
    if (!this.bannerResizeHooked && typeof window !== 'undefined') {
      this.bannerResizeHooked = true;
      let tm: any = null;
      window.addEventListener('resize', () => { clearTimeout(tm); tm = setTimeout(() => this.applySideBanners(), 300); });
    }
    if (this.isInitialized()) this.applySideBanners();
    else this.initialize().then(() => this.applySideBanners()).catch(() => {});
  }
  private applySideBanners(): void {
    const ad = this.isInitialized() ? this.bridge?.advertisement : null;
    if (!ad || !ad.isAdvancedBannersSupported) return;
    const w = window.innerWidth, h = window.innerHeight;
    const device: string = this.bridge.device?.type || 'desktop';
    const landscape = w > h;
    const target = this.bannerWanted;
    // spazio riservato ai banner (% della finestra): il gioco sta in mezzo e nessun banner copre niente
    let top = 0, bottom = 0, side = 0;
    if (target) {
      if (device === 'desktop') bottom = 7; // computer: un solo banner, in basso
      else bottom = device === 'mobile' ? (landscape ? 14 : 8) : device === 'tablet' ? (landscape ? 8 : 6) : 8;
    }
    const pxH = (v: number) => v ? Math.round(h * v / 100) + 'px' : '0px';
    const pxW = (v: number) => v ? Math.round(w * v / 100) + 'px' : '0px';
    const key = [pxH(top), pxH(bottom), pxW(side)].join('|');
    if (target === this.bannerShown && key === this.bannerReserve) return;
    try {
      if (target) ad.showAdvancedBanners(target); else ad.hideAdvancedBanners();
      this.bannerShown = target;
    } catch (e) { console.warn('[Playgama] banner', e); top = 0; bottom = 0; side = 0; }
    const finalKey = [pxH(top), pxH(bottom), pxW(side)].join('|');
    if (finalKey !== this.bannerReserve) {
      this.bannerReserve = finalKey;
      const st = document.documentElement.style;
      st.setProperty('--ad-top', pxH(top)); st.setProperty('--ad-bottom', pxH(bottom));
      st.setProperty('--ad-left', pxW(side)); st.setProperty('--ad-right', pxW(side));
      window.dispatchEvent(new Event('resize')); // il canvas ricalcola la sua dimensione
    }
  }


}

export const playgama = new PlaygamaSDK();
