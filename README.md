# Neural Agorà — Carosello + Reel Instagram giornaliero

Servizio che genera, da un'unica GitHub Action innescata da Make, gli asset social
giornalieri di Neural Agorà a partire dai dati dell'ultimo articolo di ciascun sito
(neuralagora.com e blog.neuralagora.com):

- le 4 immagini del carosello (copertina, articolo Ghost, articolo Blogger, CTA finale);
- `cover.mp4`, breve video di reveal della sola copertina (usato nel carosello);
- `reel.mp4`, **reel verticale 1080×1920 completo** (~27,9s) con tipografia cinetica
  (titoli che entrano parola per parola) ed effetto Ken Burns sulle foto dei due articoli —
  copertina → slide Ghost → slide Blogger → CTA, stesso stile vino/oro e crema del resto
  del brand. Nessuna voce narrante: solo testo animato (pensato per essere guardato anche
  muto, come la maggior parte dei reel). Colonna sonora fissa: "Classical - Classical Song"
  di The_Mountain (Pixabay Music, royalty-free), scaricata ad ogni run e mixata con ffmpeg
  al 50% di volume (di sottofondo) con fade-in/fade-out — vedi `REEL_AUDIO_URL` in
  `render-daily.js`.

Nessun costo ricorrente: il rendering gira su GitHub Actions (Playwright + ffmpeg), gli
asset finiti vengono pubblicati gratis su GitHub Pages.

## Recap settimanale

Stesso motore, payload diverso: con `"mode": "weekly"` (invece dei campi `ghost_*`/
`blogger_*` fissi) `render-daily.js` genera una copertina + una slide per ogni articolo
pubblicato quella settimana (max 8, limite del carosello Instagram) + CTA + reel, salvati
in `docs/img/weekly/` (cartella separata, non tocca mai gli asset giornalieri). Alla fine
scrive anche `docs/img/weekly/manifest.json` con gli URL pronti nel formato esatto
richiesto dai moduli Instagram/Facebook di Make (`ig_files`, `fb_photos`, `reel_url`),
così lo scenario Make non deve ricostruire i nomi file da un conteggio variabile di
articoli: gli basta una `GET` sul manifest dopo il render.

Lo scenario Make **"Recap settimanale - Neural Agorà"** (programmato sabato 13:00):
Ghost (`ghost:universal`, post dell'ultima settimana) + RSS Blogger grezzo → Gemini
estrae e unisce i due elenchi, genera `week_label`/`hook_headline`/didascalie IG e FB →
dispatch a questo repo → attesa 5 minuti → legge `manifest.json` → pubblica il carosello
su **Instagram Neural Agorà + Instagram Fabio Ratini** (stesso file, 2 account) e su
**Facebook Neural Agorà + Facebook "Fabio Ratini"** (pagina, non il profilo personale —
Facebook non permette la pubblicazione automatica sui profili). Ogni destinazione ha un
suo `onerror` che manda un'email di alert e lascia proseguire le altre.

## TG Agorà — telegiornale IA (pilota, costo zero)

Cartella `tg/`, workflow `.github/workflows/tg.yml` (evento `repository_dispatch`
di tipo `tg`, oppure "Run workflow" a mano). Genera `docs/tg/tg.mp4` (verticale
1080×1920, ~2 minuti), `docs/tg/cover.jpg` e `docs/tg/manifest.json` (URL + didascalia
pronta per Instagram/Facebook/YouTube).

- **Conduttrice**: "Aurora Neri", personaggio inventato generato una volta con
  Cloudinary (FLUX) → `tg/assets/presenter.jpg`. Per ora immagine animata
  (zoom lento + respiro), senza labiale.
- **Voce**: Gemini TTS con la voce **Sulafat**, la stessa degli audio degli
  articoli del blog (serve il secret `GEMINI_API_KEY` nel repo: Settings →
  Secrets and variables → Actions). Una chiamata per blocco; i tempi delle frasi
  per sottotitoli e grafica sono stimati in proporzione al testo. Se il secret
  manca o Gemini fallisce, ripiego automatico su Piper (open source, offline,
  voce "Paola", sincronizzazione esatta frase per frase).
- **Grafica**: HTML/CSS fotografato fotogramma per fotogramma con Playwright
  (`tg/templates-tg.js`), montaggio e mix audio con ffmpeg; stessa musica del reel.
- **Struttura**: sigla → conduttrice con i titoli → servizi (foto Ken Burns +
  sottotitoli) → l'approfondimento (3 punti chiave) → saluti → cartello finale.
  Ticker "IN BREVE" e marchio "Realizzato con IA" sempre a schermo.
- **Copione**: lo scrive Gemini in Make con il prompt `tg/PROMPT-GEMINI.md`;
  formato di esempio in `tg/sample-payload.json`. Accetta anche il payload del
  carosello giornaliero (`ghost_*`/`blogger_*`) e costruisce un copione semplice.

Prova in locale: `pip install piper-tts==1.9.2`, scarica la voce in `tg/voices/`
(vedi il workflow), poi `node tg/render-tg.js tg/sample-payload.json`.

## Come funziona

1. Make (lo scenario giornaliero) prende l'ultimo post da Ghost e da Blogger.
2. Invia un `repository_dispatch` (evento `render`) a questo repo con i dati dei due
   articoli (stesso payload di prima, vedi sotto).
3. La GitHub Action (`.github/workflows/render.yml`) esegue `render-daily.js`: disegna le
   slide e il reel via HTML/CSS (Playwright headless) e li fotografa/registra, poi
   converte i video con ffmpeg; pubblica tutto in `docs/img/` (GitHub Pages).
4. Make recupera gli URL pubblici fissi (`.../img/cover.jpg`, `.../img/reel.mp4`, ecc.) e
   li passa ai moduli Instagram/Facebook — `reel.mp4` va al modulo "Create a Reel Post".

## Prossimi passi (non ancora fatto)

- **Scenario Make**: serve uno scenario (nuovo o il "Carosello giornaliero" riattivato)
  che faccia il dispatch e poi pubblichi `reel.mp4` come Reel su Instagram/Facebook —
  finora questo repo veniva chiamato solo dal vecchio scenario del carosello, disattivato
  il 30/08/2026.

## Deploy su Railway

1. Crea un repository GitHub (anche privato) e carica questi file.
2. Su Railway: New Project → Deploy from GitHub repo → seleziona il repository.
   Railway userà automaticamente il `Dockerfile` incluso (contiene già Chromium via
   l'immagine ufficiale Playwright, non serve altro).
3. Imposta le variabili d'ambiente del servizio:
   - `RENDER_API_KEY`: una password a piacere (es. generata con `openssl rand -hex 20`).
     Va passata da Make in ogni chiamata come header `x-api-key`, altrimenti chiunque
     trovi l'URL potrebbe generare immagini a tuo nome.
   - `PUBLIC_BASE_URL`: dopo il primo deploy, genera un dominio pubblico da Railway
     (Settings → Networking → Generate Domain) e incolla qui l'URL completo
     (es. `https://neural-agora-carousel-production.up.railway.app`).
4. Ridistribuisci il servizio dopo aver impostato le variabili.

## Contratto dell'endpoint

`POST /render` — header `x-api-key: <RENDER_API_KEY>`, body JSON:

```json
{
  "date": "27 agosto 2026",
  "hook_headline": "I due articoli di oggi",
  "ghost": {
    "title": "Titolo dell'articolo su neuralagora.com",
    "excerpt": "Estratto breve dell'articolo (1-2 frasi).",
    "image_url": "https://neuralagora.com/content/images/.../cover.jpg",
    "category": "AI"
  },
  "blogger": {
    "title": "Titolo dell'articolo del blog",
    "excerpt": "Estratto breve dell'articolo.",
    "image_url": "https://blogger.googleusercontent.com/.../cover.jpg"
  }
}
```

Risposta:

```json
{ "ok": true, "batchId": "a1b2c3d4e5f6", "images": [
  "https://.../img/a1b2c3d4e5f6-1-cover.jpg",
  "https://.../img/a1b2c3d4e5f6-2-ghost.jpg",
  "https://.../img/a1b2c3d4e5f6-3-blogger.jpg",
  "https://.../img/a1b2c3d4e5f6-4-cta.jpg"
] }
```

Le immagini restano pubbliche sul dominio Railway per 48 ore (poi vengono ripulite
automaticamente), tempo più che sufficiente perché Instagram le scarichi al momento
della pubblicazione del carosello.

## File

- `templates.js` — markup e stile delle 4 slide (qui si personalizzano colori, font, layout).
- `server.js` — server Express + rendering Playwright.
- `test-render.js` — script per generare le 4 slide in locale con dati di prova
  (`node test-render.js`, richiede Playwright con Chromium installato).
- `Dockerfile` — immagine usata da Railway per il deploy.
