import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Fake = { player: any; payments: any; platform: any; storage: any; analytics: any };
function install(o: { platform?: string; authorized?: boolean; accept?: boolean; owned?: string[]; guestError?: string; saved?: Record<string, string> } = {}): Fake {
  const player: any = { isAuthorizationSupported: true, isAuthorized: !!o.authorized };
  player.authorize = vi.fn(async () => { if (o.accept === false) throw new Error('no'); player.isAuthorized = true; });
  const payments = {
    isSupported: true, getPurchases: vi.fn(async () => (o.owned || []).map(id => ({ id }))),
    purchase: vi.fn(async (id: string) => { if (!player.isAuthorized && o.guestError) throw new Error(o.guestError); return { id }; }),
  };
  const storage = { get: vi.fn(async (keys: string[]) => keys.map(k => o.saved?.[k] ?? null)), set: vi.fn(async () => {}) };
  const b: Fake = { player, payments, storage, platform: { id: o.platform || 'playgama' }, analytics: { send: vi.fn() } };
  (window as any).bridge = b; return b;
}
async function sdk(b: Fake) { const { playgama } = await import('../playgame'); (playgama as any).bridge = b; (playgama as any).initialized = true; return playgama; }

describe('acquisti', () => {
  beforeEach(() => { vi.resetModules(); });

  it('su Playgama chi non e\' registrato accede prima di pagare', async () => {
    const b = install(), p = await sdk(b);
    expect(await p.purchase('coins_small')).toBe(true);
    expect(b.player.authorize).toHaveBeenCalledTimes(1); expect(b.payments.purchase).toHaveBeenCalledTimes(1);
    expect(b.player.authorize.mock.invocationCallOrder[0]).toBeLessThan(b.payments.purchase.mock.invocationCallOrder[0]);
  });
  it('se rifiuta l\'accesso il pagamento non parte', async () => {
    const b = install({ accept: false }), p = await sdk(b);
    expect(await p.purchase('coins_small')).toBe(false); expect(b.payments.purchase).not.toHaveBeenCalled();
    expect(b.analytics.send).toHaveBeenCalledWith('purchase_failed', expect.objectContaining({ product_id: 'coins_small', reason: 'login_declined' }));
  });
  it('chi e\' gia\' registrato non vede nessuna richiesta', async () => {
    const b = install({ authorized: true }), p = await sdk(b);
    expect(await p.purchase('coins_small')).toBe(true); expect(b.player.authorize).not.toHaveBeenCalled();
  });
  it('se dopo l\'accesso il prodotto risulta gia\' comprato non si paga due volte', async () => {
    const b = install({ owned: ['ship_void'] }), p = await sdk(b);
    expect(await p.purchase('ship_void')).toBe(true); expect(b.payments.purchase).not.toHaveBeenCalled();
  });
  it('sulle altre piattaforme l\'accesso si chiede solo se il pagamento lo pretende', async () => {
    const free = install({ platform: 'yandex' }); let p = await sdk(free);
    expect(await p.purchase('coins_small')).toBe(true); expect(free.player.authorize).not.toHaveBeenCalled();
    vi.resetModules(); const strict = install({ platform: 'crazy_games', guestError: 'Purchases are only for registered users' }); p = await sdk(strict);
    expect(await p.purchase('coins_small')).toBe(true); expect(strict.player.authorize).toHaveBeenCalledTimes(1); expect(strict.payments.purchase).toHaveBeenCalledTimes(2);
  });
});

describe('statistiche', () => {
  beforeEach(() => { vi.resetModules(); vi.stubGlobal('document', { hidden: false, addEventListener: () => {} }); if (!window.addEventListener) (window as any).addEventListener = () => {}; });
  afterEach(() => { vi.unstubAllGlobals(); });
  it('la versione del gioco si dichiara prima di avviare il Bridge, cosi\' gli errori si possono attribuire', async () => {
    let seen: unknown = null; (window as any).bridge = { initialize: vi.fn(async () => { seen = (window as any).bridge.gameVersion; }), platform: { on: () => {} } };
    const { playgama } = await import('../playgame'); const { GAME_VERSION } = await import('../telemetry');
    await playgama.initialize(); expect(seen).toBe(GAME_VERSION);
  });
  it('chi torna a giocare non risulta di nuovo alla prima partita', async () => {
    const b = install({ saved: { vs_runs_started: '4' } });
    const { preloadStorage } = await import('../storage'); const { trackRunStart } = await import('../telemetry');
    await preloadStorage(); trackRunStart('sectors', 3);
    expect(b.analytics.send).toHaveBeenCalledWith('progression_started', expect.objectContaining({ first_run: false, run_index: 5, mode: 'sectors', sector: 3 }));
  });
});
