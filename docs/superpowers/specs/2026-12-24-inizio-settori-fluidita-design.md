# 1.20.0: inizio partita, Settori, fluidità, fine partita, acquisti

## Perché
- L'inizio della Normale è lento: per una decina di secondi il campo è quasi vuoto e il primo boss arriva dopo 2 minuti.
- Le missioni brevi (evento di Natale, 15 ondate) si portano a termine molto più spesso della Normale (40 ondate), ma
  l'evento finisce il 10 gennaio.
- Dopo una sconfitta niente dice quanto mancava o cosa migliorare.
- Sui dispositivi lenti il gioco rallenta, e la 1.19.0 disegna più lentamente della versione online.
- Playgama accetta pagamenti solo da giocatori registrati; il contatore delle partite non viene riletto all'avvio.

## Cosa cambia
1. **Inizio della Normale**: più nemici piccoli nei primi 2 minuti, primo mini boss (più debole) verso 0:35 invece che a 1:00
   con il suo scrigno entro il primo minuto, un piccolo sciame a 1:00. I level up dei minuti 1-3 restano sotto 6 al minuto.
2. **Fluidità**: il disegno con 200 nemici torna almeno ai tempi della 1.17.8. Modalità leggera a due gradini
   (prima meno risoluzione, poi meno effetti).
3. **Settori**: 8 missioni da 15 ondate (circa 8 minuti), 3 mini boss (3, 8, 13) e 3 boss (5, 10, 15); il terzo boss fa vincere.
   Ogni settore ha sfondo, nemici e boss suoi ed è un po' più difficile; vincere sblocca il successivo.
4. **Fine partita**: quanto mancava al prossimo boss (o quanta vita gli restava) e un potenziamento già alla portata,
   comprabile da lì. Dopo una vittoria in un settore: pulsante per il settore successivo.
5. **Acquisti e statistiche**: accesso chiesto prima di pagare; contatore delle partite riletto all'avvio; settore negli eventi.

## Non cambia
Prezzi, pacchetti, premi, musica, pubblicità, evento di Natale (nemici, mosse, tempi). Nessun premio extra per i settori.

## Approcci
- Settori: (a) accorciare la Normale, (b) nuova modalità accanto alle altre. Scelta (b): chi ha già record in Normale non perde niente.
  Il calendario delle ondate del Natale diventa una struttura comune, così le due modalità non si copiano a vicenda.
- Inizio: (a) più nemici normali, (b) più nemici piccoli che danno poca esperienza. Scelta (b): non riaccelera i level up
  rallentati nella 1.19.0.
- Fluidità: prima si misura cosa pesa, poi si alleggerisce quello; si tolgono effetti solo se non basta.
