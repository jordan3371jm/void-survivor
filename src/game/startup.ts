// Ordine di avvio richiesto da Playgama (SDK, "Required steps" 2 e 6):
//   1. il Bridge si inizializza prima che il gioco carichi o mostri qualsiasi cosa;
//   2. si carica il gioco comunicando l'avanzamento;
//   3. a gioco visibile si manda "game_ready".
// Finche' riceve l'avanzamento il Bridge tiene la sua schermata sopra il gioco: 100 e "pronto" devono arrivare sempre,
// percio' ogni attesa ha un tetto. Qui c'e' solo l'ordine; cosa fa ogni passo lo decide boot.ts.

export interface GameCode { loadAssets: (progress: (fraction: number) => void) => Promise<void>; render: () => void }
export interface StartupSteps {
  initBridge: () => Promise<void>;
  showSplash: () => void;
  loadSaves: () => Promise<void>;
  loadGame: () => Promise<GameCode>;
  firstFrame: () => Promise<void>;
  /** 0-100, mai all'indietro */
  progress: (percent: number) => void;
  ready: () => void;
  /** il codice del gioco non si e' scaricato */
  failed: () => void;
}

/** Tetti di attesa in millisecondi. */
const LIMIT = { bridge: 15000, saves: 8000, assets: 8000, frame: 3000, retry: 1500 };

/** Aspetta `p`, ma non oltre `ms`; un errore vale come "vai avanti". */
function within(p: Promise<unknown>, ms: number): Promise<void> {
  return new Promise(resolve => {
    const timer = setTimeout(resolve, ms);
    p.catch(e => console.warn('[Avvio] passo non riuscito:', e)).then(() => { clearTimeout(timer); resolve(); });
  });
}

export async function startUp(s: StartupSteps): Promise<void> {
  await within(s.initBridge(), LIMIT.bridge);
  s.showSplash();
  let shown = 0; const progress = (p: number) => { if (p > shown) { shown = p; s.progress(p); } };
  progress(5);
  await within(s.loadSaves(), LIMIT.saves);
  progress(20);

  let game: GameCode;
  try {
    game = await s.loadGame().catch(async e => {
      console.warn('[Avvio] codice del gioco non scaricato, riprovo:', e);
      await new Promise(r => setTimeout(r, LIMIT.retry)); return s.loadGame();
    });
  } catch (e) {
    console.error('[Avvio] impossibile caricare il gioco:', e);
    s.failed(); progress(100); return;
  }
  progress(60);
  await within(game.loadAssets(k => progress(60 + Math.round(35 * Math.min(1, Math.max(0, k))))), LIMIT.assets);
  progress(95);
  game.render();
  await within(s.firstFrame(), LIMIT.frame);
  progress(100);
  s.ready();
}
