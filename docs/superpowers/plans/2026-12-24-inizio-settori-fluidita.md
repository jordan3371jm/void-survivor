# Piano 1.20.0
Ogni punto: test che fallisce, codice, test verdi, commit.

1. **Acquisti e statistiche** (`storage.ts`, `telemetry.ts`, `playgame.ts`, `bridge.ts`, `App.tsx`)
   `vs_runs_started` in STORAGE_KEYS; `purchase` chiede l'accesso se il giocatore non è registrato e si ferma se rifiuta.
2. **Inizio della Normale** (`engine.ts`, `waves.ts`): `openingFodder(time)`, mini boss a 35 s, sciame a 1:00. Test in `opening.test.ts`.
3. **Settori** (`sectors.ts`, `engine.ts`, `scenery.ts`, `bosses.ts`, `types.ts`, `store.ts`, `App.tsx`, `index.css`, `i18n`/`pl`).
   Calendario comune con il Natale. Test in `sectors.test.ts`.
4. **Fine partita** (`runAdvice.ts`, `App.tsx`). Test in `runAdvice.test.ts`.
5. **Fluidità** (`engine.ts`, `crowd.ts`, `fx.ts`…): profilo, poi interventi; due gradini di modalità leggera in `App.tsx`.
6. **Verifica**: simulazioni, tempi contro la 1.17.8, schermate PC e telefono, partita completa, README, versione, push, PR 26.
