# Paesaggi fantasy animati per TikTok

Cinque clip verticali 1080×1920, 30 fps, **50 secondi** ciascuna, senza audio: aggiungi la musica in TikTok o CapCut.
Ogni clip è anche un loop perfetto: l'ultimo fotogramma si ricollega al primo, quindi puoi ripeterla senza stacchi.

| File | Scena | Cosa si muove |
|---|---|---|
| `01_isole_volanti.mp4` | Isole volanti sopra un mare di nuvole, pianeta con anelli | isole che fluttuano, cascate che precipitano nelle nuvole, lanterne che salgono, nuvole in parallasse |
| `02_foresta_bioluminescente.mp4` | Foresta di funghi giganti luminosi sotto un pianeta turchese | cappelli che pulsano di luce, fiume luminoso che scorre, spore colorate che salgono, nebbia |
| `03_balene_nel_cielo.mp4` | Balene celesti al tramonto sopra un oceano di nuvole, due lune | balene che nuotano attraversando il cielo con scie di luce, raggi del sole, nuvole su tre livelli |
| `04_deserto_di_cristallo.mp4` | Dune rosa, due soli, guglie di cristallo, nebulosa | raggi arcobaleno che spazzano il cielo, scintille sui cristalli, frammenti di cristallo che ruotano, sabbia al vento |
| `05_meduse_celesti.mp4` | Meduse luminose che salgono verso una galassia, arco di roccia, lago specchio | meduse che pulsano e salgono, galassia che ruota, stelle cadenti, riflessi nel lago, ninfee luminose |

I `.png` con lo stesso nome sono il primo fotogramma, da usare come copertina.

## Rigenerare

Servono Python 3 con `numpy` e `Pillow`, e `ffmpeg`. Lo script riusa alcune funzioni di `../paesaggi-tiktok/genera.py`.

```
python3 genera_fantasy.py                          # tutte le scene
python3 genera_fantasy.py 03_balene_nel_cielo      # una sola
python3 genera_fantasy.py --anteprima 03_balene_nel_cielo /tmp   # solo 2 immagini di prova
```

La durata si cambia con `DUR` in cima allo script.
