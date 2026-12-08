# Roguelite gotico-vittoriano — Documento di design

> **Per l'agente che leggerà questo file.** È la sintesi di un'intervista con l'autore del gioco (il proprietario di questo repository). Le sezioni **Deciso** sono scelte dell'autore: non cambiarle senza chiedere. Le sezioni **Proposta** sono suggerimenti ragionati che puoi affinare. Le **Domande aperte** vanno chieste all'autore prima di implementarle. Lavora a piccoli passi giocabili e fai provare ogni passo all'autore.

Riferimento visivo (mockup animato delle tre visuali, è stata scelta la **B**): https://claude.ai/artifact/8zXJsRfM9mav3fP6e4hobi

---

## 1. Visione in una frase

Un roguelite d'azione in tempo reale, ispirato allo **spirito** della prima parte di *JoJo* (Inghilterra vittoriana, vampiri, un'arte marziale basata sul respiro e sulla luce del sole, stile teatrale ed esagerato). Un eroe attraversa zone sempre più ostili, muore, ricomincia **più forte**, e prima o poi sconfigge il Signore dei Vampiri.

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

I personaggi qui sotto hanno **nomi provvisori**. Quelli definitivi li sceglie l'autore.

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
- Mossa speciale 1, nome provvisorio *"Onda del Sole"*: onda dorata ad area attorno all'eroe, con ricarica. Fa danni extra ai vampiri.
- Mossa speciale 2: si sblocca con una sfida (vedi §8).

## 7. Progressione

### 7.1 Durante la partita — esperienza
**Deciso**: l'esperienza si guadagna sconfiggendo i vampiri sparsi per la mappa e serve a potenziare **salute, attacco base, velocità d'attacco** e le mosse.

**Proposta**: a ogni livello compaiono 3 potenziamenti casuali e se ne sceglie uno (salute massima, danno, velocità d'attacco, velocità di movimento, raggio dell'Onda del Sole, ricarica delle mosse…). Questi potenziamenti valgono **solo per la partita in corso**.

### 7.2 Tra una partita e l'altra — shop con monete
**Deciso**: alla morte si va in uno **shop**, alla *Vampire Survivors*, dove con le monete raccolte si comprano potenziamenti **permanenti** di base: salute, attacco base, velocità d'attacco "e altre cose".

**Proposta**: ogni voce ha più livelli a prezzo crescente. Si aggiungono velocità di movimento, monete raccolte (+%), esperienza (+%) e una "rinascita" (1 vita extra a partita). C'è un pulsante per rimborsare tutto. I progressi si salvano in `localStorage`.

## 8. Sblocchi tramite imprese

**Deciso**: certe imprese compiute durante la partita sbloccano **in modo permanente** nuove mosse. Esempio dell'autore: *sconfiggere i due Cavalieri senza perdere vita → si sblocca una nuova mossa*.

L'autore vuole anche, più avanti, **sbloccare nuovi personaggi giocabili** in base alle imprese e all'andamento delle partite.

**Proposta** (esempi da validare con l'autore):
| Impresa | Sblocco |
|---|---|
| Battere i due Cavalieri Non-morti senza subire danni | Mossa speciale 2 |
| Battere il boss della zona 1 | Nuovo inizio partita con 1 potenziamento gratis |
| Arrivare al Signore dei Vampiri | Nuovo personaggio giocabile (archetipo: il maestro eccentrico) |
| Battere il Signore dei Vampiri | Personaggio giocabile (archetipo: l'alleato ex teppista) + modalità più difficile |

Serve una schermata "Imprese" che mostri quelle sbloccate e quelle ancora bloccate (con un indizio).

## 9. Mondo, zone e nemici

**Deciso**
- Zone **in fila**, ognuna chiusa da un **boss**. Per partire **4 zone**, altre si aggiungeranno nel tempo.
- Prima del boss finale: alcuni **vampiri** e i **due Cavalieri Non-morti** (boss in coppia).
- Boss finale: il **Signore dei Vampiri** (nome provvisorio). Archetipo: fratello adottivo corrotto dall'ambizione.
- Ogni zona è fatta di **aree generate in modo casuale** a ogni partita, come nei roguelite.

**Domanda aperta — quali sono le 4 zone?** L'autore aveva indicato *Pianura → Foresta → Deserto → Deserto* (probabilmente un refuso) e come tappa finale le *montagne infernali*. Poi ha scelto l'ambientazione vittoriana-gotica. Proposta da sottoporre all'autore, che tiene il suo percorso adattandolo al tema:
1. **Campagna inglese al tramonto** (pianura rurale): zombie lenti, primi vampiri. Boss: un vampiro nobile.
2. **Foresta nebbiosa**: lupi e vampiri veloci. Boss: da definire.
3. **Terre aride / rovine** (il "deserto" dell'autore): non-morti corazzati. Boss: i **due Cavalieri Non-morti**.
4. **Castello sulle montagne infernali**: lava, fiamme, élite vampiriche. Boss finale: il **Signore dei Vampiri**.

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
6. **Zone 2–4**, i due Cavalieri e il Signore dei Vampiri.
7. **Imprese** e sblocchi (mosse, poi personaggi).
8. Rifinitura: menu, audio, bilanciamento, controlli touch.

Dopo ogni passo l'autore prova il gioco e dà un parere prima di andare avanti.

## 13. Fuori dallo scopo (per ora)

- Visuale isometrica (forse in futuro).
- Più di 4 zone.
- Multigiocatore, online, classifiche.
- Storia con dialoghi lunghi o cutscene.
- Qualunque elemento protetto da diritti (vedi §2).

## 14. Domande aperte da chiedere all'autore

1. Le 4 zone definitive (vedi §9).
2. Nomi definitivi dell'eroe, dell'arte marziale del respiro, dei boss e del gioco.
3. Le statistiche ottenute con l'esperienza si azzerano a ogni partita? Dallo shop alla *Vampire Survivors* si deduce di sì, ma l'autore non l'ha confermato esplicitamente.
4. Quali imprese e quali sblocchi esattamente (la tabella al §8 è solo una proposta).
5. Quanto deve durare una partita completa (proposta: 20–30 minuti per arrivare al boss finale).
