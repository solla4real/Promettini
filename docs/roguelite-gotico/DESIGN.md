# Alba Cremisi — Documento di design (roguelite gotico-vittoriano)

> **Per l'agente che leggerà questo file.** È la sintesi di un'intervista con l'autore del gioco (il proprietario di questo repository). Le sezioni **Deciso** sono scelte dell'autore: non cambiarle senza chiedere. Le sezioni **Proposta** sono suggerimenti ragionati che puoi affinare. Le **Domande aperte** vanno chieste all'autore prima di implementarle. Lavora a piccoli passi giocabili e fai provare ogni passo all'autore.

Riferimento visivo (mockup animato delle tre visuali, è stata scelta la **B**): https://claude.ai/artifact/8zXJsRfM9mav3fP6e4hobi

---

## 1. Visione in una frase

Un roguelite d'azione in tempo reale, ispirato allo **spirito** della prima parte di *JoJo* (Inghilterra vittoriana, vampiri, un'arte marziale basata sul respiro e sulla luce del sole, stile teatrale ed esagerato). Un eroe attraversa zone sempre più ostili, muore, ricomincia **più forte**, e prima o poi sconfigge il Signore dei Vampiri.

### 1.1 Struttura a capitoli — DECISO

Il gioco è organizzato in **capitoli**, ognuno ispirato all'atmosfera di una parte diversa di *JoJo*, con epoca, ambientazione, nemici e poteri propri. Si parte **solo dal Capitolo 1** (atmosfera della prima parte: vittoriano-gotico, vampiri, respiro solare). Gli altri capitoli arriveranno uno alla volta, come espansioni.

Ogni capitolo ha personaggi, nomi e trama **originali** (vedi §2). Prende da *JoJo* solo l'atmosfera dell'epoca e il tipo di sfida. Il codice va strutturato in modo che aggiungere un capitolo voglia dire aggiungere dati e asset (zone, nemici, boss, mosse), senza riscrivere il motore.

## 2. Regola sulla proprietà intellettuale — DECISO, NON NEGOZIABILE

Il gioco è **originale**. Si ispira a temi, atmosfere e generi, **non** a personaggi o materiale protetto.

**Vietato** nel codice, nei testi, nei nomi dei file e negli asset:
- nomi o personaggi di *JoJo's Bizarre Adventure* (Jonathan, Joseph, Dio, Zeppeli, Speedwagon, Bruford, Tarkus ecc.), anche ritoccati per restare "riconoscibili";
- nomi o termini propri dell'opera (Hamon, Stand, Maschera di Pietra come oggetto specifico, frasi iconiche come "ZA WARUDO", "MUDA MUDA", "ORA ORA");
- riproduzioni dello stile di disegno di Araki o di pose e scene specifiche;
- asset, musiche o immagini di *Vampire Survivors* o di altri giochi (da quel gioco prendiamo **solo la meccanica** dello shop).

**Consentito** (idee e generi, non proprietà di nessuno):
- ambientazione vittoriana gotica, vampiri, zombie, cavalieri non-morti, maschere antiche maledette;
- un'arte marziale basata sul respiro che incanala l'energia del sole (nome **originale** da inventare);
- l'archetipo del maestro eccentrico, dell'alleato ex teppista, del fratello adottivo diventato vampiro;
- onomatopee giapponesi generiche a schermo (es. ドドド), pose drammatiche, raffiche di pugni, effetti tipo "tempo fermo".

### 2.1 Nomi — DECISO (prima bozza, si possono cambiare in corso d'opera)

| Cosa | Nome |
|---|---|
| Gioco | **Alba Cremisi** |
| Arte marziale del respiro solare | **Respiro dell'Aurora** |
| Eroe | **Edmund Ashford** |
| Signore dei Vampiri (fratello adottivo) | **Lucien Vane** |
| I due Cavalieri Non-morti | **Sir Aldric il Bianco** e **Sir Morcant il Nero** |
| Mossa speciale 1 | **Onda del Sole** (tecnica del Respiro dell'Aurora) |

Nel codice i nomi stanno in un unico file di dati, così cambiarli è facile.

## 3. Pilastri (cosa deve far provare il gioco)

1. **"Ancora una partita"**: ogni sconfitta lascia qualcosa (monete e sblocchi), così morire è un progresso.
2. **Il personaggio si vede ed è espressivo**: pose, sciarpa al vento, raffiche di pugni, onde dorate. Per l'autore questo è importante quanto la meccanica.
3. **Stile teatrale ed esagerato**: colpi che "si sentono" (hit-stop, scossa dello schermo, scritte giganti).
4. **Piccolo ma completo**: meglio 4 zone rifinite che 10 abbozzate. Il contenuto si aggiunge col tempo.

## 4. Visuale e direzione artistica

**Deciso**
- Visuale **dall'alto obliqua (3/4)**, come *Vampire Survivors*: il terreno si vede dall'alto, i personaggi sono in piedi, visti di fronte o di lato.
- I personaggi guardano **a destra o a sinistra** (lo sprite si specchia). Non servono 4 o 8 direzioni.
- La telecamera **segue l'eroe**.
- **Futuro, da valutare**: possibile passaggio alla visuale **isometrica**. Per questo regole e grafica vanno tenute separate (vedi §11).

**Proposta**
- Notte gotica: base viola scurissimo, nebbia lilla, luce dorata dei lampioni, rosso sangue per i vampiri.
- Eroe: cappotto blu, sciarpa bianca, cintura dorata, capelli scuri. I vampiri hanno pelle pallida, mantello nero foderato di rosso e occhi rossi.
- Partire con **grafica disegnata dal codice** (canvas: forme semplici ma curate, come nel mockup), così si gioca subito. Pixel art o sprite veri arriveranno in un secondo momento.
- Animazioni minime per l'eroe: fermo, camminata, attacco base, mossa speciale, colpito, morte.
- Effetti "JoJo-style": raffica di pugni con scie, onda dorata del respiro, onomatopee a schermo sui colpi forti, breve hit-stop e scossa dello schermo, flash bianco sui nemici colpiti.

## 5. Ciclo di gioco

```
Inizio partita → esplora la zona → sconfiggi vampiri → guadagni ESPERIENZA e MONETE
   → sali di livello: potenzi le statistiche per questa partita
   → boss della zona → zona successiva … → Signore dei Vampiri
Morte (o vittoria) → SHOP: spendi le monete in potenziamenti PERMANENTI → nuova partita
```

## 6. Combattimento e controlli

**Deciso**
- Azione in **tempo reale**.
- L'eroe ha un **attacco base** e **1–2 mosse speciali**, potenziabili.

**Proposta**
- Tastiera: WASD o frecce per muoversi, J o clic per l'attacco base, K e L per le mosse speciali, Spazio per lo scatto/schivata.
- Touch (il gioco deve funzionare anche da telefono): joystick virtuale a sinistra, pulsanti a destra.
- Attacco base: raffica di pugni a corto raggio nella direzione in cui si guarda.
- Mossa speciale 1, *"Onda del Sole"*: onda dorata ad area attorno all'eroe, con ricarica. Fa danni extra ai vampiri.
- Mossa speciale 2: si sblocca con una sfida (vedi §8).

## 7. Progressione

### 7.1 Durante la partita — esperienza
**Deciso**: l'esperienza si guadagna sconfiggendo i vampiri sparsi per la mappa e serve a potenziare **salute, attacco base, velocità d'attacco** e le mosse.

**Proposta**: a ogni livello compaiono 3 potenziamenti casuali e se ne sceglie uno (salute massima, danno, velocità d'attacco, velocità di movimento, raggio dell'Onda del Sole, ricarica delle mosse…). Questi potenziamenti valgono **solo per la partita in corso**.

**Deciso**: le statistiche ottenute con l'esperienza **si azzerano a ogni partita**. L'unico progresso permanente è lo shop (§7.2) più gli sblocchi delle imprese (§8).

### 7.2 Tra una partita e l'altra — shop con monete
**Deciso**: alla morte si va in uno **shop**, alla *Vampire Survivors*, dove con le monete raccolte si comprano potenziamenti **permanenti** di base: salute, attacco base, velocità d'attacco "e altre cose".

L'autore ha **approvato** anche la proposta che segue.

**Deciso**: ogni voce ha più livelli a prezzo crescente. Si aggiungono velocità di movimento, monete raccolte (+%), esperienza (+%) e una "rinascita" (1 vita extra a partita). C'è un pulsante per rimborsare tutto. I progressi si salvano in `localStorage`.

## 8. Sblocchi tramite imprese

**Deciso**: certe imprese compiute durante la partita sbloccano **in modo permanente** nuove mosse. Esempio dell'autore: *sconfiggere i due Cavalieri senza perdere vita → si sblocca una nuova mossa*.

L'autore vuole anche, più avanti, **sbloccare nuovi personaggi giocabili** in base alle imprese e all'andamento delle partite.

**Deciso (prima bozza)**: si parte da questa tabella e la si rifinisce dopo aver giocato il prototipo.
| Impresa | Sblocco |
|---|---|
| Battere i due Cavalieri Non-morti senza subire danni | Mossa speciale 2 |
| Battere il boss della zona 1 | Nuovo inizio partita con 1 potenziamento gratis |
| Arrivare al Signore dei Vampiri | Nuovo personaggio giocabile (archetipo: il maestro eccentrico) |
| Battere il Signore dei Vampiri | Personaggio giocabile (archetipo: l'alleato ex teppista) + modalità più difficile |

Serve una schermata "Imprese" che mostri quelle sbloccate e quelle ancora bloccate (con un indizio).

## 9. Mondo, zone e nemici — Capitolo 1

**Deciso**
- Zone **in fila**, ognuna chiusa da un **boss**. Il Capitolo 1 ha **4 zone** più una **stanza bonus** dopo il boss finale.
- Prima del boss finale: alcuni **vampiri** e i **due Cavalieri Non-morti**, Sir Aldric il Bianco e Sir Morcant il Nero (boss in coppia).
- Boss finale: **Lucien Vane, il Signore dei Vampiri**. Archetipo: fratello adottivo corrotto dall'ambizione.
- Ogni zona è fatta di **aree generate in modo casuale** a ogni partita, come nei roguelite.

**Deciso — le zone del Capitolo 1**
1. **Borgo di campagna vittoriano con rovine medievali**: paese ottocentesco con cottage, stradine, lampioni a gas, campi e staccionate, attraversato da resti più antichi (un'abbazia diroccata, tratti di mura in pietra) che anticipano i Cavalieri e il Castello.
2. **La Magione**: interni di una grande villa nobiliare (saloni, corridoi, biblioteca, scalinate), dove "succedono cose". Combattimenti al chiuso, tra stanze collegate.
3. **Cimitero e cripte**: un grande cimitero all'aperto tra lapidi, mausolei e nebbia, con discese in cripte sotterranee. Stacca dagli interni della Magione ed è il regno degli zombie.
4. **Il Castello oscuro**: la dimora del Signore dei Vampiri, cupa e gotica. Ospita il finale del capitolo (i due Cavalieri Non-morti e il Signore dei Vampiri).

**Deciso — stanza bonus post boss (da fare più avanti)**: dopo aver battuto il Signore dei Vampiri si accede a una stanza bonus, uno **scontro finale su una nave in fiamme che sta per esplodere**. I dettagli li decide l'autore più avanti. Per ora non va implementata, ma il codice deve prevedere la possibilità di una zona "dopo il boss".

**Proposta — nemici base**: zombie (lento, tanti), vampiro (veloce, inseguitore), pipistrello (fragile, a sciami), vampiro élite (più forte, attacco a distanza). In stile survivor le ondate crescono col tempo.

## 10. Interfaccia

Barra della salute, barra dell'esperienza con il livello, monete, timer della partita, icone delle mosse con la ricarica, nome della zona. Schermate: titolo, scelta del personaggio (quando ce ne saranno altri), scelta del potenziamento al level up, pausa, morte/vittoria con riepilogo (monete, nemici, imprese), shop, imprese. Interfaccia in **italiano**.

## 11. Indicazioni tecniche (proposta)

- **Gioco web**: HTML5 Canvas e JavaScript senza fase di build, come gli altri giochi del repository (`index.html`, `flappy-bar.html`). Deve funzionare aprendo il file e su GitHub Pages, da computer e da telefono.
- Cartella del progetto: `roguelite-gotico/` (con `index.html` e i moduli JS). Se servono più file, preferire ES modules a un unico file gigante.
- **Separare la logica dalla grafica**: la simulazione (posizioni nel mondo, collisioni, danni, progressione) non deve sapere come viene disegnata. Un modulo `renderer` traduce le coordinate del mondo in coordinate dello schermo. Così si può passare all'isometrica sostituendo solo il renderer e gli sprite.
- Ciclo con passo fisso (es. 60 aggiornamenti al secondo) e disegno su `requestAnimationFrame`. Deve restare fluido con 150 o più nemici a schermo.
- I dati di gioco (statistiche, nemici, prezzi dello shop, imprese, zone) vanno in oggetti o file di configurazione, così sono facili da bilanciare.
- Salvataggi in `localStorage`, con gestione degli errori.
- Audio facoltativo e generato in modo semplice (Web Audio), con un pulsante per disattivarlo.

## 12. Piano di lavoro (proposta)

1. **Prototipo giocabile**: una zona, eroe che si muove e attacca, un tipo di vampiro che insegue, salute, morte e ripartenza.
2. **Progressione nella partita**: esperienza, level up con scelta tra 3 potenziamenti, ondate crescenti, monete.
3. **Shop permanente** e salvataggio.
4. **Boss** della zona 1 e passaggio alla zona 2.
5. **Mosse speciali** ed effetti "JoJo-style" (raffiche, onda dorata, onomatopee, hit-stop).
6. **Zone 2–4** (Magione, Cimitero e cripte, Castello oscuro), i due Cavalieri e il Signore dei Vampiri.
7. **Imprese** e sblocchi (mosse, poi personaggi).
8. Rifinitura: menu, audio, bilanciamento, controlli touch.

Dopo ogni passo l'autore prova il gioco e dà un parere prima di andare avanti.

## 13. Fuori dallo scopo (per ora)

- Visuale isometrica (forse in futuro).
- Capitoli successivi al primo (arriveranno uno alla volta, vedi §1.1).
- La stanza bonus della nave (più avanti, vedi §9).
- Multigiocatore, online, classifiche.
- Storia con dialoghi lunghi o cutscene.
- Qualunque elemento protetto da diritti (vedi §2).

## 14. Domande aperte

Le cinque domande iniziali hanno una risposta (prima bozza, 2026-12-08):
1. Zona 1 vittoriana con rovine medievali; zona 3 cimitero e cripte (§9).
2. Nomi: vedi §2.1.
3. Le statistiche dell'esperienza si azzerano a ogni partita (§7.1).
4. Imprese: si parte dalla tabella del §8.
5. Durata di una partita completa: **20–30 minuti**, circa 5–7 minuti per zona.

Restano da decidere più avanti: i boss delle zone 1–3 e i dettagli della stanza bonus della nave.
