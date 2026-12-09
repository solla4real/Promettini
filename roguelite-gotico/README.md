# Alba Cremisi — prototipo (passi 1–4, con audio)

Apri `index.html` nel browser (anche direttamente dal disco) o da GitHub Pages.

- **Computer**: WASD o frecce per muoversi, J, Z o clic tenuto per la raffica di pugni, Spazio, K, X, Maiusc o tasto destro per la difesa (scatto o parata), Invio per iniziare e ricominciare.
- **Telefono**: pollice sinistro per muoversi (joystick che compare dove tocchi), tieni premuto a destra per i pugni, tasto azzurro (sopra quello dei pugni) per la difesa.
- **Level up**: 1, 2, 3 oppure frecce e Invio oppure clic; da telefono tocca una carta.

## Passo 2: progressione nella partita

- I nemici sconfitti lasciano **gemme d'esperienza** (azzurre, dorate e rosse in base al valore) che vengono attirate quando ti avvicini. Barra dell'esperienza in alto.
- A ogni **livello** il tempo si ferma e scegli 1 potenziamento tra 3 a caso: salute, danno, velocità dei pugni, portata, velocità di movimento, raggio di raccolta, rigenerazione, riduzione dei danni. Ognuno ha un livello massimo; se sono tutti al massimo esce una cura. Valgono solo per la partita in corso. Alla ripresa un'onda dorata respinge i nemici vicini.
- **Ondate**: una nuova ogni 30 secondi, con più nemici, spawn più fitti e nemici più resistenti. Dall'ondata 2 arrivano i **pipistrelli** (fragili e veloci, anche a sciami), dalla 3 gli **zombie** (lenti e resistenti), dalla 5 gli accerchiamenti di zombie. Tetto di 220 nemici vivi.
- Tutti i numeri (curva dell'esperienza, potenziamenti, ondate, nemici) sono in `js/config.js`.

## Passo 3: monete e bottega

- I nemici possono lasciare **monete** (vampiri 35% da 1, zombie 50% da 2, pipistrelli 15% da 1), attirate come le gemme. Contatore in alto a destra.
- Alla morte le monete vanno in banca e si torna al **menu principale** (lì in futuro si sceglierà il personaggio). Dal menu si apre la **Bottega**: 8 potenziamenti **permanenti** a livelli con prezzo crescente (×1,6 a livello): Vigore, Nocche dure, Mani svelte, Gambe allenate, Occhio attento, Borsa capiente (+% monete), Mente sveglia (+% esperienza), Rinascita (una volta a partita ti rialzi con metà salute). Si sommano ai potenziamenti del level up, che invece si azzerano a ogni partita.
- **Rimborsa**: restituisce tutte le monete spese (serve un secondo tocco per confermare).
- Da tastiera: frecce per spostarsi, Invio per comprare.
- **Salvataggio** in `localStorage` (chiave `albaCremisi.salvataggio`): monete, livelli, partite giocate, record. Se la memoria non è disponibile o è piena il gioco continua e avvisa; un salvataggio danneggiato viene copiato in `albaCremisi.salvataggio.danneggiato` e si riparte da zero. Prezzi ed effetti in `js/config.js` (`shop`, `coin` di ogni nemico).

## Passo 4: il boss della zona 1 e la Magione

- A **5:00** (fine dell'ondata 10) le ondate si fermano, i nemici si dissolvono nella nebbia e arriva **Lord Silas Thorne, il Barone dell'Abbazia** (nome provvisorio). In alto compare la sua barra della salute, con una tacca a metà; una freccia ai bordi dello schermo indica dov'è quando è fuori vista.
- Attacchi, tutti annunciati prima di colpire:
  - **Scatto d'ombra**: si accovaccia e una striscia rossa a terra mostra dove passerà; poi scatta in linea retta. Se sbatte contro un muro si ferma.
  - **Fendente**: se Julius è vicino, carica il pugno e uno spicchio rosso a terra mostra dove colpirà; poi sferra un colpo a ventaglio davanti a sé (18 danni).
  - **Ventaglio di coltelli**: alza la mano, linee tratteggiate mostrano le traiettorie, poi lancia 5 coltelli.
  - **Evocazione**: apre un portale viola davanti a sé da cui escono 4 zombie (6 in seconda fase), al massimo ogni 12 s.
  - **Esplosione di sangue**: gli occhi gli si accendono di rosso e un cerchio a terra (150 px) si riempie dal centro; poi scoppia tutto intorno a lui (22 danni e una forte spinta). Si evita uscendo dal cerchio.
  - **In seconda fase**: dopo il fendente, una breve pausa (0,7 s con il suo spicchio rosso, più largo) e poi un secondo fendente più grande (raggio 165, 15 danni). L'esplosione di sangue diventa più scenica: il mondo si scurisce, il sangue viene risucchiato verso il boss, a terra girano rune e si aprono crepe; allo scoppio un lampo, tre onde, colonne di sangue e un cratere che brucia. Danni e raggio restano gli stessi.
  - **Corona di sangue** (solo seconda fase): un cerchio rosso si allarga a terra, poi un anello di 18 dardi.
- Sotto metà salute **si infuria**: urla respingendo l'eroe, scatta due volte di fila, lancia due ventagli da 7 dardi e aggiunge la corona. Durante l'entrata in scena e l'urlo è invulnerabile (i pugni fanno "—").
- Sconfitto, lascia gemme e monete, cura il 30% della salute e apre un **passaggio di luce**: entrandoci si passa alla **zona 2, La Magione**, con livelli, potenziamenti e salute che restano. Le gemme rimaste a terra vengono raccolte.
- **La Magione**: interni di una villa generati a ogni partita su una griglia di 5×5 stanze. Prima tutte le stanze vengono collegate (ognuna è raggiungibile), poi si aprono altre porte e si abbattono alcuni muri per fare saloni. Tipi di stanza: atrio (marmo e pendolo), salone (camino, divano, pianoforte), biblioteca (scaffali), sala da pranzo (tavola apparecchiata, credenza), galleria (armature e busti). Candelabri e camini sono le luci.
- Nuovi nemici: **Mastino** (velocissimo, arriva in branco al posto dello sciame di pipistrelli) e **Maggiordomo** (vampiro élite che resta a distanza e lancia coltelli: prima del lancio un lampo bianco e il braccio alzato). Nella villa l'accerchiamento lo fanno i vampiri. Entrando in una zona nuova il numero di nemici riparte dal 30% e torna pieno in 45 s.
- I nemici ora **aggirano muri e case** con un campo di percorso (una ricerca in ampiezza su celle di 40 px dall'eroe, ricalcolata 5 volte al secondo) invece di inseguire in linea retta.
- Il salvataggio ricorda anche la zona migliore raggiunta e i boss battuti (`bestZone`, `bossKills`), per le imprese future.
- **Prove rapide**: i pulsanti "Prova boss" e "Zona 2" nel menu principale (si tolgono con `testButtons: false` in `js/config.js`), oppure `index.html#boss` parte 4 secondi prima del boss con 14 livelli presi a caso; `index.html#zona2` parte direttamente nella Magione. Servono solo per i test.

### Grafica del boss

- I fotogrammi vengono dal foglio bozza di andrea (6 mosse da 8 fotogrammi), **ridipinti** per non copiare l'originale: cappotto cremisi con rifiniture d'argento, pantaloni e stivali neri, pelle pallida e occhi rossi; i capelli restano biondi (scelta di andrea, contrastano con il blu di Julius). Tutti i bagliori e i colpi sono rosso sangue.
- Ingranditi 2x con EPX (pixel art nitida, non sfocata) e disegnati a 0.66 px di mondo per pixel: più dettaglio di prima.
- Un PNG per fotogramma in `assets/sprites/baron/` (`<mossa>_<n>.png`, 288×208, piedi al pixel 144,196, guarda a destra), più `knife.png` per i coltelli. Configurazione in `js/animations.js` (voce `baron`, con la sua `scale`). Gli script per rifarli da un foglio nuovo sono in `tools/boss/`.
- Mosse collegate agli attacchi: fermo (4, guardia con respiro), camminata (8), pugno → fendente (8, impatto al 2), lancio → coltelli (8, impatto al 4), scatto (3) che finisce con montante e atterraggio, pugni carichi ed esplosione → corona di sangue (5, impatto al 2), evocazione → zombie ed entrata in scena (3), esplosione ad area (8, impatto al 5), che serve anche per l'urlo della seconda fase. Se manca un PNG il gioco usa il boss disegnato dal codice.

### Boss più facile (9 dicembre)

andrea non riusciva a batterlo, quindi è stato reso più abbordabile: salute 3600 → 2200, contatto 16 → 8, scatto 20 → 14, coltelli 10 → 7, fendente 18 → 12 (ogni 4 s invece di 2,5), esplosione 22 → 15 (raggio 140), corona 18 dardi da 10 → 14 da 7, evocazione 4/6 → 3/5 zombie. Preavvisi più lunghi (+0,15–0,25 s), più pausa tra un attacco e l'altro (1,8–2,6 s; 1,2–1,8 in seconda fase) e dopo ogni attacco resta fermo 0,85 s (1 s dopo l'esplosione, 0,9 dopo lo scatto): è il momento per colpirlo. Con un bot che schiva i preavvisi e colpisce nelle pause, il boss cade in 5 partite su 8 in circa 80–150 s. Le tabelle qui sotto hanno ancora i valori di prima.

### Numeri del boss proposti (in `js/config.js`, `bosses.baron`)

| Voce | Valore | Perché |
|---|---|---|
| Arrivo | 5:00 | ~5 minuti a zona per stare nei 20–30 minuti di partita del design |
| Salute | 3600 | con ~14 livelli Julius fa circa 85 danni/s se colpisce sempre; con metà del tempo passato a schivare lo scontro dura 80–90 s |
| Contatto / scatto | 16 / 20 | lo scatto deve far male ma è annunciato per 0,8 s (0,6 s infuriato) |
| Dardi | 10 l'uno | un ventaglio preso in pieno fa male, uno schivato a metà no |
| Ricompensa | 14 gemme da 6, 12 monete da 4, cura 30% | il boss vale circa 2 livelli e 48 monete |

### Ipotesi del passo 4 (da confermare)

- Nome, aspetto e attacchi del boss sono provvisori: lo sprite è generato dal codice, finché non arrivano i fotogrammi disegnati. Per sostituirlo basta cambiare `bossFrame` in `js/renderer.js` (pose: fermo, cammina, accovacciato, scatto, lancio, mantello aperto, in ginocchio).
- Il boss non viene spinto via dai pugni (8% della spinta) e non interrompe gli attacchi quando viene colpito.
- L'orologio delle ondate si ferma durante il boss: nella Magione si riprende dall'ondata 11.
- La Magione per ora non ha un boss (arriverà con il passo 6): le ondate continuano finché non si cade.

## Moduli (script classici, namespace globale `RG`)

| File | Contenuto |
|---|---|
| `js/config.js` | Tutti i numeri da bilanciare: eroe, vampiro, spawn, zona |
| `js/meta.js` | Progressi permanenti: monete in banca, bottega (acquisto, rimborso, prezzi), salvataggio con gestione degli errori. Non disegna nulla |
| `js/sim.js` | Regole e stato del gioco (`newGame`, `step`), generazione delle zone (borgo e Magione), boss, proiettili, campo di percorso, passaggio tra le zone, collisioni. Non disegna nulla: emette `state.events` |
| `js/input.js` | Tastiera, mouse e touch → comando `{ mx, my, attack, confirm }` |
| `js/pixelart.js` | Motore per pixel art dal codice: arti a capsula con luce e ombra, poligoni, griglie a mano, contorni |
| `js/animations.js` | Configurazione delle animazioni: fotogrammi, fps, loop, fotogramma d'impatto, blocchi, pivot |
| `js/animator.js` | Caricamento dei PNG e macchina a stati delle animazioni (idle, run, attack, hurt, defeat) con eventi di impatto e di fine |
| `assets/sprites/julius/` | Fotogrammi di Julius GoldSun: un PNG trasparente per fotogramma, `<animazione>_<n>.png`, tutti 130×126 con i piedi in (51, 114) |
| `js/sprites.js` | Carica i fotogrammi di Julius; personaggi a scheletro per vampiro, zombie, pipistrello, gemme (e un Julius di riserva disegnato dal codice) |
| `js/tiles.js` | Scenario in pixel art: terreno, strade, campi, case a graticcio, alberi, rovine, archi, recinti, lampioni; pavimenti, muri e arredi della Magione |
| `js/renderer.js` | Disegno su canvas: il mondo su un canvas piccolo ingrandito a pixel netti, poi effetti, HUD e schermate a piena risoluzione |
| `js/main.js` | Ciclo a passo fisso 60/s e `requestAnimationFrame` |

## Ipotesi del passo 1 (da confermare)

- Script classici invece di ES modules: con gli ES modules il gioco non parte aprendo il file dal disco.
- L'attacco va verso l'ultima direzione di movimento (8 direzioni), lo sprite si specchia solo a destra o a sinistra.
- I nemici inseguono in linea retta e scivolano lungo gli ostacoli, senza pathfinding.
- La separazione tra nemici usa una griglia spaziale (passo 2), così regge 200 nemici a 60 fps.

## Stile grafico

Pixel art a risoluzione doppia: 1 pixel = 0,75 pixel del mondo, circa 760 pixel di gioco sul lato corto dello schermo, la stessa densità del foglio di Julius. Julius viene dal suo foglio; nemici e scenario sono generati dal codice alla stessa risoluzione. I personaggi sono manichini a ossa: ogni fotogramma è una posa (angoli di braccia, gambe e busto), e gli arti vengono disegnati con luce dall'alto a sinistra e contorno scuro. Per aggiungere un fotogramma basta aggiungere una posa in `js/sprites.js`. Personaggi originali (nessun personaggio di opere esistenti). Testi col carattere VT323 di Google Fonts; senza rete si usa un monospaziato.

## Animazioni di Julius

- I fotogrammi stanno in `assets/sprites/julius/`, uno per file: `idle_0..5`, `run_0..7`, `attack_0..5`, `hurt_0..2`, `defeat_0..5`.
- Ogni PNG è 130×126 px, sfondo trasparente, con i piedi nel pixel (51, 114) e Julius che guarda a destra. Per sostituire un fotogramma basta sovrascrivere il file; per cambiarne il numero o la velocità si modifica `js/animations.js`.
- La macchina a stati (`js/animator.js`) non lascia che idle o run interrompano il pugno o la sconfitta. Il pugno si può ripetere (raffica); la sconfitta resta sull'ultimo fotogramma.
- Il fotogramma d'impatto dell'attacco (`impactFrame`) è anche il momento in cui la simulazione colpisce i nemici e fa la pausa d'impatto; il renderer aggiunge onda d'urto e scossa. La scritta "Sei caduto" arriva quando finisce l'animazione di sconfitta.

## Grafica e animazioni, primo pezzo: pugni più scenici e vampiro rifatto

### Attacco base di Julius
- **Combo**: ogni 3 pugni di fila parte il **colpo finale** (danno ×1,6, spinta ×2,2, portata +15%, pausa d'impatto sempre). Se smetti di colpire per quasi mezzo secondo la combo riparte. Numeri in `js/config.js` (`hero.attack.finisher`).
- Effetti di ogni pugno, tutti a pixel sulla griglia del gioco: scia dorata del braccio, taglio d'aria a mezzaluna davanti al pugno, schegge di luce, scintilla d'impatto a croce su ogni nemico colpito, spinta della telecamera nella direzione del colpo.
- Colpo finale: due sagome dorate di scia, **onda solare** (anello con otto raggi), lampo chiaro con linee di velocità (si toglie con `effects.flash: false`), numeri del danno più grandi con "!", scossa più forte.
- Contatore **COLPI** a destra dal quinto colpo a segno di fila.

### Vampiro rifatto
- Disegnato alla stessa risoluzione di Julius (prima era a metà): 32 fotogrammi in `assets/sprites/vampire/` (tela 160×144, piedi al pixel 70,134): fermo 6, passo 8, artigliata 10 (4 di preavviso, 3 di colpo con la scia degli artigli, 3 di recupero), colpito 3, morte 5.
- Ora **attacca con gli artigli** invece di far male toccandoti: si ferma, gli occhi e la mano si accendono di rosso (preavviso di 0,42 s, lampeggia appena prima), poi balza in avanti con un fendente a ventaglio (12 danni). Il colpo finale di Julius interrompe la carica. Numeri in `js/config.js` (`enemies.vampire.claw`).
- Colpito si schiaccia e trema durante la pausa d'impatto; sconfitto cade all'indietro e poi **si sbriciola** pixel per pixel in cenere e braci.
- I fotogrammi sono generati da `tools/vampiro.js` (pagina `tools/genera-vampiro.html` per vederli e scaricarli). Per sostituirli con quelli disegnati a mano basta rimpiazzare i PNG con lo stesso nome e la stessa tela.

### Tutti i nemici alla risoluzione di Julius
- Zombie, mastino, maggiordomo e pipistrello rifatti come il vampiro, con le loro mosse (PNG in `assets/sprites/<nemico>/`, configurazione in `js/animations.js`):
  - **Zombie** (38 fotogrammi): fermo 4, passo zoppo 8, afferrata 9 (alza le braccia e le cala), emersione dal terreno 8, colpito 3, morte 6. Quando compare esce dalla terra in 0,9 s. Non fa più danno a contatto: afferra (14 danni, preavviso 0,6 s).
  - **Mastino** (28): fermo 4, galoppo 8, balzo col morso 8, colpito 3, morte 5. Non fa più danno a contatto: si abbassa ringhiando (0,38 s) e salta a fauci aperte da 120 px (9 danni).
  - **Maggiordomo** (28): fermo 4, passo 8, lancio dei coltelli 8 (carica con i coltelli a ventaglio dietro la testa), colpito 3, morte 5.
  - **Pipistrello** (12): volo 6, colpito 2, morte 4. Fa ancora danno a contatto.
- Tutti: preavviso con il lampo rosso sulla testa e un velo rosso appena prima del colpo; colpiti si schiacciano e tremano; sconfitti cadono e si sbriciolano. Il colpo finale della combo interrompe le cariche (anche il lancio del maggiordomo).
- Attacchi corpo a corpo in `js/config.js` alla voce `melee` di ogni nemico (prima era `claw` per il vampiro).
- Generatori: `tools/vampiro.js` e `tools/nemici.js`; `tools/genera-nemici.html` mostra tutti i fotogrammi e li scarica.

## Casse casuali

- Ogni 50-80 secondi (la prima dopo 40 s) compare una **cassa** al bordo dello schermo, con una freccia dorata che indica dov'è quando è fuori vista. Al massimo 2 chiuse sulla mappa, mai durante il boss. Si apre **a pugni o toccandola**.
- Dentro: **monete** (6 + 1 per ondata, ±20%, che saltano fuori ad arco), **esperienza** (60% di quanto serve per il livello successivo) oppure un **potenziamento di statistica** per tutta la partita, che si somma a tutto e non ha tetto: +10% danno, +8% velocità dei pugni, +10% portata, +6% velocità, +15 salute, +25% raccolta, +0,3 salute/s -5% danni subiti (armatura totale al massimo 75%) o esperienza ×1,2. Una volta su 5 è una **Benedizione dell'alba** con valore doppio.
- Probabilità: potenziamento 15%, +8% per ogni cassa aperta di fila senza (fino al 60%); altrimenti monete 55% / esperienza 45%.
- Potenziamento: il tempo si ferma, la cassa trema e perde luce, si spalanca con una colonna di luce e raggi di sole, ne esce un sole d'oro che vola in Julius, e la statistica compare a grandi lettere. Alla ripresa un'onda respinge i nemici vicini.
- Logica e disegno della cassa in `js/chests.js`, numeri in `js/config.js` (`chests`). Prova rapida: pulsante "Prova casse" nel menu (o `index.html#casse`): una cassa ogni 6 s, a turno monete, esperienza e potenziamento.
- Nuovo potenziamento del level up **Sete di sapere** (📜): esperienza raccolta ×1,15 per livello, fino a 4 livelli (×1,6). Si somma a "Mente sveglia" della Bottega e alle casse (×1,2).

## Difesa: scatto e parata

Un solo tasto, due mosse: **in movimento** Julius scatta nella direzione in cui va, **da fermo** alza la guardia (Parata del solstizio, con un disco solare davanti ai pugni). Le due mosse condividono la ricarica: puntini dorati attorno all'ombra di Julius (e il tasto azzurro sul telefono) mostrano quando è di nuovo pronta. Il tasto premuto un attimo prima resta in memoria per 0,12 s. Difendersi annulla il pugno in corso.

- **Scatto**: ~110 px in 0,2 s, invulnerabile per 0,28 s, scia dorata. **Schivata perfetta**: se un attacco (artigliata, morso, afferrata, coltello, dardo, fendente o scatto del boss) ti avrebbe preso, o ti manca di poco (36 px), durante lo scatto, il mondo rallenta al 30% per mezzo secondo mentre Julius va a velocità piena, e la ricarica scende a 0,4 s. Il contatto dei pipistrelli non conta.
- **Parata**: la guardia dura 0,42 s e Julius resta fermo. Se il colpo arriva nei **primi 0,2 s** è una **parata perfetta**: nessun danno, pausa d'impatto, il disco esplode; chi ha attaccato resta **stordito 1,4 s** (stelline sulla testa), i nemici vicini vengono spinti via, **coltelli e dardi tornano indietro** verso chi li ha lanciati con danno doppio, il **boss barcolla 0,9 s** se paravi il fendente o lo scatto. Poi hai **1 s per il contrattacco**: il pugno successivo è un colpo finale ×2,5. Ricarica a 0,3 s, così puoi parare anche il colpo dopo. Se il colpo arriva dopo la finestra (guardia alzata troppo presto) blocchi solo metà del danno.
- Numeri in `js/config.js`, `hero.defense`. Eventi per l'audio: `dodge`, `perfectDodge`, `parryStart`, `parry`, `stun`, `bossStagger` (e `heroHurt` con `guarded`).
- Fotogrammi in `assets/sprites/julius/`: `dash_0..5` (si abbassa, parte inclinato in avanti, frena), `parry_0..5` (guardia con il disco solare), `parryHit_0..5` (il colpo si infrange, il disco esplode, grido). Sono **provvisori**, ricavati dai fotogrammi esistenti con `tools/julius-difesa.py`: si possono ridisegnare a mano tenendo tela 130×126 e piedi al pixel 51,114.

## Musica ed effetti sonori

Tutto l'audio è **generato dal gioco** con Web Audio (`js/audio.js`): niente file da scaricare, melodie scritte apposta e strumenti sintetizzati. Si accende al primo tocco o tasto (i browser non fanno partire l'audio da soli).

- **Musica**, un brano per momento, con dissolvenza quando si cambia. Lo stile predefinito è quello delle **sigle degli anime d'azione** (`audio.style: 'sigla'` in `js/config.js`): chitarre distorte, basso slap, ottoni, coro, batteria. Melodie e riff sono originali.
  - Menu, *Alba Cremisi* (la "sigla"): intro con riff di ottoni, strofa funky, ponte che sale, ritornello, stacco e ritornello finale un tono sopra. Circa 50 secondi, poi ricomincia.
  - Zona 1, *Viaggio bizzarro* (dal testo di andrea: avventura bizzarra, rock orchestrale, basso funky, ottoni jazz, synth misteriosi): parte misteriosa con synth ed eco e archi, cresce, poi esplode nel tema d'avventura (ottoni jazz e slap funky) e in un ritornello alla chitarra con gli archi. L'introduzione suona una volta sola, poi gira il tema.
  - Boss, *Scontro soprannaturale* (dal testo di andrea: rock orchestrale epico e minaccioso): introduzione oscura con archi a tremolo, timpani e ottoni gravi, un colpo secco e una pausa, poi esplode il riff con il tema ricorrente agli ottoni; stacchi improvvisi con silenzi e ritmo spezzato, mezzo tempo pesante con gli archi che corrono, e il tema alla chitarra. Quando il barone si infuria sale di mezzo tono e la cassa raddoppia.
  - Le versioni rock precedenti restano per confronto: `RG.audio.test('sigla.borgoRock')`, `RG.audio.test('sigla.bossRock')`.
  - Zona 2, *Minuetto della Magione*: minuetto in do minore al clavicembalo e carillon, con il ticchettio del pendolo.
  - Con `audio.style: 'gotico'` menu, zona 1 e boss tornano alla prima versione (organo, clavicembalo, coro). Da console: `RG.audio.test('gotico.boss')` o `RG.audio.test('sigla.boss')`.
  - Dopo la vittoria sul boss la musica tace (fanfara e passaggio di luce); alla morte parte un accordo che scende. Durante il level up la musica si fa ovattata.
  - Sui telefoni ogni nota usa meno oscillatori, così l'audio non scatta.
- **Effetti**: pugno, colpo a segno (più pesante sul boss), parata, nemico dissolto, Julius colpito, sconfitta, gemme (la nota sale se le prendi di fila), monete, level up, potenziamento, nuova ondata, nuova zona, luccichio e lancio dei coltelli del maggiordomo, coltelli che cadono, e per il boss: entrata in scena, carica, scatto, schianto, fendente, ventaglio, corona di sangue, portale, urlo, crollo, vittoria. Poi casse (comparsa, apertura con suono diverso per monete, esperienza o potenziamento), difesa di Julius (scatto, schivata perfetta col rallentatore, guardia, parata riuscita, boss che barcolla, nemico stordito), colpo finale della combo, preavviso e artigliata dei nemici, esplosione di sangue del boss. Più i suoni dei menu (sposta, conferma, compra, errore).
- **Volumi**: pulsanti "Musica" ed "Effetti" nel menu principale (ogni tocco: 0 → 25 → 50 → 75 → 100%). **M** spegne e riaccende tutto. Le impostazioni sono salvate in `localStorage` (chiave `albaCremisi.audio`).
- **Usare file tuoi**: metti il file in `assets/audio/` e scrivilo in `js/config.js`, sezione `audio.files`, per esempio `'musica.boss': 'assets/audio/boss.mp3'` o `'effetto.pugno': 'assets/audio/pugno.wav'`. Brani: `title`, `borgo`, `boss`, `magione` (ogni zona usa il brano con il suo `id`). Effetti: `pugno`, `colpo`, `parata`, `sconfitto`, `ferito`, `sconfitta`, `gemma`, `moneta`, `livello`, `potenziamento`, `ondata`, `zona`, `luccichio`, `coltello`, `coltelloGiu`, `bossArriva`, `bossCarica`, `scatto`, `schianto`, `fendente`, `ventaglio`, `corona`, `portale`, `urlo`, `crollo`, `vittoria`, `passaggio`, `onda`, `rinascita`, `sposta`, `conferma`, `compra`, `errore`, `cassaAppare`, `cassaApre`, `cassaPotere`, `schivata`, `schivataPerfetta`, `guardia`, `paratoSole`, `barcolla`, `stordito`, `pugnoFinale`, `preavviso`, `artiglio`, `esplosione`. Quelli non indicati restano generati.
- Prove dalla console del browser: `RG.audio.test('boss')` o `RG.audio.test('fendente')`.
