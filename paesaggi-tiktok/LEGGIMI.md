# Paesaggi animati per TikTok

Video verticali 1080×1920, 30 fps, senza audio: aggiungi la musica in TikTok o CapCut.
Ogni video è un **loop perfetto da 12 secondi**: l'ultimo fotogramma si ricollega al primo,
quindi puoi ripeterlo quante volte vuoi senza che si veda lo stacco.

| File | Scena | Cosa si muove |
|---|---|---|
| `01_tramonto_sul_mare.mp4` | Tramonto sul mare | onde, riflesso scintillante del sole, gabbiani, nuvole |
| `02_aurora_boreale.mp4` | Aurora su montagne e lago | aurora ondeggiante, stelle che brillano, stella cadente, riflesso nel lago |
| `03_bosco_innevato.mp4` | Bosco innevato con baita | neve che cade, finestre che tremolano come un camino acceso |
| `04_lucciole_sul_lago.mp4` | Sera d'estate sul lago | lucciole, canne mosse dal vento, increspature dell'acqua |

- I `.png` con lo stesso nome sono il primo fotogramma, utili come copertina.
- In `versioni_36s/` ci sono gli stessi video ripetuti 3 volte (36 s).

## Rigenerare o creare varianti

Servono Python 3 con `numpy` e `Pillow`, e `ffmpeg`.

```
python3 genera.py                       # tutte le scene
python3 genera.py 03_bosco_innevato     # una sola
```

Durata del loop (`DUR`), colori e numero di fiocchi/lucciole/stelle si cambiano in `genera.py`.
