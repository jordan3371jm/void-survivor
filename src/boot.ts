// Primo e unico file caricato dalla pagina. Finche' il Bridge di Playgama non e' pronto non si scarica e non si mostra
// niente del gioco: qui ci sono solo Bridge e salvataggi, il resto arriva dopo con import('./main').
import { playgama } from './game/playgame';
import { startUp } from './game/startup';
import { isStorageReady, markGameStarted, preloadStorage } from './game/storage';

const splash = document.getElementById('vs-splash');
const bar = splash?.querySelector<HTMLElement>('.b i');

/** Il gioco e' disegnato e il browser l'ha mostrato. A scheda nascosta i fotogrammi non arrivano: startup.ts ha un tetto. */
const painted = () => new Promise<void>(resolve => {
  const look = () => { if (document.querySelector('#root .vs-screen')) requestAnimationFrame(() => requestAnimationFrame(() => resolve())); else requestAnimationFrame(look); };
  look();
});

void startUp({
  initBridge: () => playgama.initialize(),
  showSplash: () => { splash?.removeAttribute('hidden'); },
  // anche se il Bridge risponde tardi i salvataggi si leggono dopo di lui (storage.ts li applica senza sovrascriverli)
  loadSaves: () => playgama.initialize().then(preloadStorage),
  loadGame: async () => {
    const game = await import('./main');
    return { loadAssets: game.loadFirstScene, render: () => { markGameStarted(); game.renderGame(); } };
  },
  firstFrame: painted,
  progress: percent => { if (bar) bar.style.width = `${percent}%`; playgama.setLoadingProgress(percent); },
  ready: () => { void playgama.initialize().then(() => playgama.sendGameReady()); },
  failed: () => {
    const b = document.createElement('button'); b.className = 'r'; b.textContent = '↻'; b.setAttribute('aria-label', 'Reload');
    b.onclick = () => window.location.reload(); splash?.querySelector('.b')?.replaceWith(b);
  },
});

// se la piattaforma non ha mai risposto, i salvataggi si leggono comunque (altrimenti non si salverebbe piu' nulla)
setTimeout(() => { if (!isStorageReady()) void preloadStorage(); }, 35000);
