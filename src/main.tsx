// Il gioco vero e proprio: caricato da boot.ts solo quando il Bridge di Playgama e' pronto.
import ReactDOM from "react-dom/client";
import "./index.css";
import App from "./App.tsx";
import { loadStore } from "./game/store";
import { assetName } from "./game/assetNames";

const asset = (path: string) => new URL(`${import.meta.env.BASE_URL}assets/${path}`, document.baseURI).href;

// Sfondo delle schermate: URL assoluto, funziona anche se il gioco e' in una sottocartella
document.documentElement.style.setProperty("--bg-image", `url("${asset("bg_nebula.webp")}")`);

/** Scarica cio' che si vede subito nella home (sfondo, nave scelta, caratteri). Un file mancante non blocca l'avvio. */
export async function loadFirstScene(progress: (fraction: number) => void): Promise<void> {
  const image = (src: string) => new Promise<void>((resolve) => { const i = new Image(); i.onload = i.onerror = () => resolve(); i.src = src; });
  const jobs: Promise<unknown>[] = [
    image(asset("bg_nebula.webp")),
    image(asset(`ships/${assetName(loadStore().currentShip)}.webp`)),
    ...(document.fonts ? ['800 16px "Orbitron"', '400 16px "Exo 2"'].map((f) => document.fonts.load(f).catch(() => {})) : []),
  ];
  let done = 0;
  await Promise.all(jobs.map((j) => j.then(() => progress(++done / jobs.length))));
}

export function renderGame(): void {
  ReactDOM.createRoot(document.getElementById("root")!).render(<App />);
}
