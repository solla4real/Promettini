# Fotogrammi del boss dal foglio di andrea

Script Python (numpy + Pillow) che trasformano il foglio bozza in PNG di gioco.
Lavorano in `/tmp/boss2/`: mettere il foglio in `/tmp/boss2/sheet.jpg`, poi in ordine:

1. `mask.py`: toglie lo sfondo blu notte con la griglia.
2. `seg.py`: trova le parti staccate (personaggio, effetti, frecce, scritte).
3. `crop.py`: ritaglia le 6 righe da 8 fotogrammi (righe e colonne sono fisse per questo foglio).
4. `paint.py /tmp/boss2/paint`: ridipinge (cappotto cremisi, pantaloni e stivali neri, rifiniture d'argento,
   pelle pallida, occhi rossi, capelli biondi, colpi rosso sangue) e ingrandisce 2x con EPX.
5. `assemble.py <cartella assets/sprites/baron>`: tele 288x208 con i piedi a (144,196) e nomi `<mossa>_<n>.png`.

Con un foglio nuovo vanno ritoccate le righe/colonne in `crop.py` e, se cambia l'ordine delle mosse, `PLAN` in `assemble.py`.
