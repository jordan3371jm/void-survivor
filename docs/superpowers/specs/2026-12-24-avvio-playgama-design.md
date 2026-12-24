# Avvio secondo le regole Playgama

## Perché
Le regole attuali (SDK «Required steps», punti 2 e 6) vogliono: script del Bridge per primo nell'`<head>` e non asincrono,
inizializzazione finita prima di caricare o mostrare qualsiasi cosa del gioco, avanzamento comunicato con
`setGameLoadingProgress`, `game_ready` a gioco visibile. Oggi lo script è asincrono, la schermata di caricamento e i file
del gioco partono subito e l'avanzamento non viene comunicato (il Bridge toglie la sua schermata dopo 0,7 s comunque).

## Come
1. `index.html`: script del Bridge per primo, normale. Schermata di caricamento presente ma nascosta. Niente preload.
2. `src/boot.ts` è l'unico file caricato subito (solo Bridge e salvataggi, niente React né motore).
3. `src/game/startup.ts` contiene l'ordine: Bridge → schermata → salvataggi → codice del gioco → immagini e caratteri della
   home → disegno → primo fotogramma → 100% → `game_ready`.
4. Ogni attesa ha un tetto: una piattaforma lenta o un'immagine mancante non bloccano mai il gioco, e il segnale parte sempre.
   Se il codice del gioco non si scarica compare un pulsante per ricaricare.
5. Le versioni itch.io e Android si compilano senza lo script (`VITE_TARGET=itch` / `app`).

## Approcci scartati
- Lasciare lo script asincrono e aggiungere solo l'avanzamento: la regola 2 lo vieta in modo esplicito.
- Pacchetto npm del Bridge dentro il gioco: Playgama consiglia la versione dal loro sito, sempre aggiornata.

## Non cambia
Pubblicità, acquisti, salvataggi (stesse chiavi, stessa protezione dagli arrivi in ritardo), aspetto del gioco.
