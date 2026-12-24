# 1.20.0: inizio partita, Settori, fluidità, fine partita, acquisti

## Perché
Dati Playgama di dicembre (86 giocatori, tolti lo strumento di prova e 4 utenti molto assidui):
- 44 hanno chiuso una partita prima del primo boss senza essere morti; di 32 non si vedono altre partite;
- negli stessi giorni arrivano a 3 minuti 5 giocatori su 16 in Normale e 28 su 38 a Natale;
- 25 vittorie su 28 sono a Natale (15 ondate), una sola in Normale (40 ondate); il Natale finisce il 10 gennaio;
- in 24 sessioni con una morte su 42 non si rigioca;
- nel 10% dei campioni recenti il gioco sta sotto i 34 fps, e la 1.19.0 disegna più lentamente della 1.17.8 online;
- 3 acquisti falliti su 9 sono di giocatori non registrati; il contatore delle partite non viene riletto all'avvio.
Sono numeri piccoli e i giocatori scelgono da soli la modalità: indicano la direzione, non una misura precisa.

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
