// TG Agorà — telegiornale verticale (1080x1920) generato a costo zero.
//
// Ingresso: process.env.PAYLOAD (JSON) oppure il file passato come primo
// argomento. Formato completo (scritto da Gemini nello scenario Make):
// {
//   "date": "17 dicembre 2026",
//   "anchor": { "name": "Aurora Neri", "role": "Conduce il TG Agorà" },
//   "intro": ["Buonasera e benvenuti...", "Ecco i titoli di oggi."],
//   "stories": [{ "title", "category", "image", "source", "headline", "lines": [...] }],
//   "deep_dive": { "title", "image", "source", "lines": [...], "points": [{ "text", "at_line" }] },
//   "closing": ["Per oggi e' tutto...", "A domani."]
// }
// In alternativa accetta lo stesso payload del carosello giornaliero
// (ghost_title, ghost_excerpt, ... blogger_*) e costruisce da solo un copione
// semplice.
//
// Pipeline: copione -> voce Piper (tts.py, una clip per frase) -> timeline
// con tempi esatti -> grafica HTML fotografata fotogramma per fotogramma con
// Playwright -> ffmpeg (video H264 + voce + musica di sottofondo).
// Uscita: docs/tg/tg.mp4, docs/tg/cover.jpg, docs/tg/manifest.json.

const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync, spawn } = require("child_process");
const { chromium } = require("playwright");
const { tgPage, W, H } = require("./templates-tg");

const ROOT = path.join(__dirname, "..");
const OUT_DIR = path.join(ROOT, "docs", "tg");
const PUBLIC_BASE = "https://fabiortn65.github.io/neural-agora-carousel/tg";
const ANCHOR_IMG = path.join(__dirname, "assets", "presenter.jpg");
const VOICE_MODEL = process.env.TG_VOICE_MODEL || path.join(__dirname, "voices", "it_IT-paola-medium.onnx");
// Stessa traccia royalty-free del reel (Pixabay); se il download fallisce il
// TG esce comunque, solo con la voce.
const MUSIC_URL = process.env.TG_MUSIC_URL || "https://cdn.pixabay.com/audio/2026/06/09/audio_bc5cc02744.mp3";
const FPS = 25;

const SIGLA = 4.6;      // durata sigla
const LINE_GAP = 0.32;  // pausa tra una frase e l'altra
const END_CARD = 4.0;   // cartello finale

function readPayload() {
  const file = process.argv[2];
  const raw = file ? fs.readFileSync(file, "utf8") : process.env.PAYLOAD;
  if (!raw || raw.trim() === "" || raw === "null") throw new Error("PAYLOAD mancante: passa un file JSON o la variabile PAYLOAD.");
  return JSON.parse(raw);
}

// Se arriva il payload "vecchio" del carosello, costruiamo un copione minimo.
function normalizeScript(p) {
  if (Array.isArray(p.stories) && p.stories.length) return p;
  const stories = [];
  if (p.ghost_title) stories.push({
    title: p.ghost_title, category: p.ghost_category || "AI", image: p.ghost_image,
    source: "neuralagora.com", headline: p.ghost_title, lines: [p.ghost_excerpt].filter(Boolean),
  });
  if (p.blogger_title) stories.push({
    title: p.blogger_title, category: "Blog", image: p.blogger_image,
    source: "blog.neuralagora.com", headline: p.blogger_title, lines: [p.blogger_excerpt].filter(Boolean),
  });
  return {
    date: p.date,
    intro: ["Buonasera e benvenuti al TG Agorà, le notizie di Neural Agorà.", "Ecco i titoli di oggi."],
    stories,
    closing: ["Per oggi è tutto. Trovate tutti gli articoli su neuralagora punto com.", "Grazie per averci seguito, e a domani."],
  };
}

// --- Voce ------------------------------------------------------------------
// 1) Gemini TTS, voce "Sulafat": la stessa degli audio degli articoli del blog
//    (scenario Make "Audio articoli blog"). Serve il secret GEMINI_API_KEY.
//    Una chiamata per blocco (saluto+titoli, ogni servizio, approfondimento,
//    saluti); i tempi delle singole frasi sono stimati in proporzione al testo.
// 2) Ripiego gratuito e offline: Piper (voce "Paola"), una clip per frase.
const GEMINI_KEY = process.env.GEMINI_API_KEY || "";
const TTS_MODEL = process.env.TG_TTS_MODEL || "gemini-3.8-flash-tts";
const TTS_VOICE = process.env.TG_TTS_VOICE || "Sulafat";
const TTS_NOTES = `# AUDIO PROFILE: ${TTS_VOICE}, conduttrice del telegiornale serale italiano
## THE SCENE: lo studio del TG Agorà; legge le notizie del giorno guardando in camera
### DIRECTOR'S NOTES
Stile: voce calda, sicura e autorevole da conduttrice TV, sorridente nei saluti, enfasi sulle parole chiave.
Ritmo: scandito e professionale, brevi pause tra una frase e l'altra, mai frettoloso.
Leggi ad alta voce SOLO il testo che segue l'intestazione TRANSCRIPT, parola per parola, senza leggere queste note.
#### TRANSCRIPT
`;

function piperVoice(segments, dir) {
  const items = segments.flatMap((sg) => sg.lines.map((ln) => ({ id: ln.id, text: ln.text })));
  const out = execFileSync("python3", [path.join(__dirname, "tts.py"), VOICE_MODEL, dir], {
    input: JSON.stringify(items), maxBuffer: 10 * 1024 * 1024,
  });
  const durs = JSON.parse(out.toString());
  const voice = { name: "piper", gap: LINE_GAP, lineDur: {}, files: {} };
  items.forEach((it) => { voice.lineDur[it.id] = durs[it.id]; voice.files[it.id] = path.join(dir, `${it.id}.wav`); });
  return voice;
}

async function geminiSegment(text, outWav) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${TTS_MODEL}:generateContent`;
  const body = {
    contents: [{ parts: [{ text: TTS_NOTES + text }] }],
    generationConfig: {
      responseModalities: ["AUDIO"],
      speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: TTS_VOICE } } },
    },
  };
  for (let attempt = 1; attempt <= 5; attempt++) {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": GEMINI_KEY },
      body: JSON.stringify(body),
    });
    if (res.ok) {
      const json = await res.json();
      const part = json.candidates?.[0]?.content?.parts?.find((p) => p.inlineData);
      if (!part) throw new Error("Gemini TTS: risposta senza audio");
      const rate = /rate=(\d+)/.exec(part.inlineData.mimeType || "")?.[1] || "24000";
      const pcm = outWav.replace(/\.wav$/, ".pcm");
      fs.writeFileSync(pcm, Buffer.from(part.inlineData.data, "base64"));
      execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "s16le", "-ar", rate, "-ac", "1", "-i", pcm, outWav]);
      return parseFloat(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", outWav]).toString());
    }
    const msg = await res.text();
    if (res.status !== 429 && res.status < 500) throw new Error(`Gemini TTS ${res.status}: ${msg.slice(0, 300)}`);
    const wait = 20 * attempt;
    console.warn(`Gemini TTS ${res.status}, nuovo tentativo tra ${wait}s...`);
    await new Promise((r) => setTimeout(r, wait * 1000));
  }
  throw new Error("Gemini TTS: troppi tentativi falliti");
}

async function geminiVoice(segments, dir) {
  fs.mkdirSync(dir, { recursive: true });
  const voice = { name: "gemini", gap: 0, lineDur: {}, files: {} };
  for (const sg of segments) {
    const file = path.join(dir, `${sg.key}.wav`);
    const total = await geminiSegment(sg.lines.map((l) => l.text).join("\n\n"), file);
    // Tempi delle frasi in proporzione alla lunghezza (piu' una piccola quota
    // fissa per la pausa che la voce fa tra una frase e l'altra).
    const weights = sg.lines.map((l) => l.text.length + 18);
    const sum = weights.reduce((a, b) => a + b, 0);
    sg.lines.forEach((l, i) => { voice.lineDur[l.id] = (weights[i] / sum) * total; });
    voice.files[sg.lines[0].id] = file;
  }
  return voice;
}

async function synthesize(segments, dir) {
  if (GEMINI_KEY) {
    try {
      const v = await geminiVoice(segments, dir);
      console.log(`Voce: Gemini TTS (${TTS_VOICE})`);
      return v;
    } catch (e) {
      console.warn("Gemini TTS non disponibile, uso Piper:", e.message);
    }
  }
  console.log("Voce: Piper (offline)");
  return piperVoice(segments, dir);
}

// Spezza una frase lunga in sottotitoli da ~2 righe, con tempi
// proporzionali al numero di caratteri.
function captionChunks(text, start, dur, maxLen = 78) {
  // Prima si spezza sulla punteggiatura (frasi e incisi), poi si
  // riuniscono i pezzi corti; solo un inciso troppo lungo va diviso a parole.
  const clauses = [];
  for (const cl of text.split(/(?<=[,.;:!?])\s+/).filter(Boolean)) {
    if (cl.length <= maxLen) { clauses.push(cl); continue; }
    let cur = "";
    const words = cl.split(/\s+/);
    const target = Math.ceil(cl.length / Math.ceil(cl.length / maxLen));
    for (const w of words) {
      if ((cur + " " + w).trim().length > target && cur) { clauses.push(cur); cur = w; } else cur = (cur + " " + w).trim();
    }
    if (cur) clauses.push(cur);
  }
  const chunks = [];
  let cur = "";
  for (const cl of clauses) {
    if (cur && (cur + " " + cl).length > maxLen) { chunks.push(cur); cur = cl; } else cur = (cur + " " + cl).trim();
  }
  if (cur) chunks.push(cur);
  const total = chunks.reduce((a, c) => a + c.length, 0);
  let t = start;
  return chunks.map((c) => {
    const d = (c.length / total) * dur;
    const res = { start: +t.toFixed(3), end: +(t + d).toFixed(3), text: c };
    t += d;
    return res;
  });
}

function buildTimeline(script, voice) {
  const scenes = [];
  const captions = [];
  const audio = []; // { id, start }
  let t = 0;

  scenes.push({ type: "sigla", start: 0, end: SIGLA });
  t = SIGLA;

  // Speaks the given lines from time `from`; returns { starts, end }.
  const speak = (lines, from, opts = {}) => {
    let cur = from;
    const starts = [];
    lines.forEach((ln) => {
      const d = voice.lineDur[ln.id];
      if (voice.files[ln.id]) audio.push({ file: voice.files[ln.id], start: cur });
      starts.push(cur);
      if (!ln.nocaption) captions.push(...captionChunks(ln.text, cur, d));
      cur += d + voice.gap;
    });
    return { starts, end: cur - voice.gap };
  };

  // 1. Conduttrice: saluto + titoli
  const intro = { type: "anchor", start: t };
  const introLines = script.intro.map((text, i) => ({ id: `intro-${i}`, text }));
  const headLines = script.stories.map((s, i) => ({ id: `head-${i}`, text: s.headline || s.title, nocaption: true }));
  const r1 = speak([...introLines, ...headLines], t + 0.6);
  const firstHead = r1.starts[introLines.length];
  intro.lower = { at: t + 0.4, until: firstHead - 0.3, name: script.anchor?.name || "Aurora Neri", role: script.anchor?.role || "Conduce il TG Agorà" };
  intro.titles = script.stories.map((s, i) => ({ at: r1.starts[introLines.length + i], text: s.title }));
  intro.end = r1.end + 0.7;
  scenes.push(intro);
  t = intro.end;

  // 2. Servizi
  script.stories.forEach((s, i) => {
    const lines = s.lines.map((text, j) => ({ id: `story-${i}-${j}`, text }));
    const r = speak(lines, t + 0.6);
    scenes.push({ type: "story", start: t, end: r.end + 0.7, story: s, index: i, count: script.stories.length });
    t = r.end + 0.7;
  });

  // 3. Approfondimento
  if (script.deep_dive && script.deep_dive.lines?.length) {
    const d = script.deep_dive;
    const lines = d.lines.map((text, j) => ({ id: `deep-${j}`, text }));
    const r = speak(lines, t + 0.7);
    const points = (d.points || []).map((pt, k) => ({
      text: pt.text,
      at: r.starts[Math.min(pt.at_line ?? k + 1, r.starts.length - 1)],
    }));
    scenes.push({ type: "deep", start: t, end: r.end + 0.8, deep: d, points });
    t = r.end + 0.8;
  }

  // 4. Saluti della conduttrice
  const closeLines = script.closing.map((text, i) => ({ id: `close-${i}`, text }));
  const rc = speak(closeLines, t + 0.5);
  scenes.push({
    type: "anchor", start: t, end: rc.end + 1.0,
    lower: { at: t + 0.3, name: script.anchor?.name || "Aurora Neri", role: "neuralagora.com" },
  });
  t = rc.end + 1.0;

  const overlayUntil = t - 0.2;
  scenes.push({ type: "end", start: t, end: t + END_CARD });
  t += END_CARD;

  return { scenes, captions, audio, total: +t.toFixed(3), overlayFrom: SIGLA - 0.1, overlayUntil };
}

function buildAudio(tl, outPath, workDir) {
  // Voce: ogni frase posizionata al suo istante esatto con adelay.
  const args = ["-y"];
  tl.audio.forEach((a) => args.push("-i", a.file));
  const filters = tl.audio.map((a, i) => {
    const ms = Math.round(a.start * 1000);
    return `[${i}:a]aresample=44100,adelay=${ms}|${ms}[v${i}]`;
  });
  const voicePath = path.join(workDir, "voice.wav");
  execFileSync("ffmpeg", [...args, "-filter_complex",
    `${filters.join(";")};${tl.audio.map((_, i) => `[v${i}]`).join("")}amix=inputs=${tl.audio.length}:normalize=0,apad,atrim=0:${tl.total}[out]`,
    "-map", "[out]", "-ac", "1", voicePath], { stdio: "inherit" });

  // Musica: piena durante la sigla, poi bassa sotto la voce, risale sul cartello finale.
  const musicPath = path.join(workDir, "music.mp3");
  let hasMusic = false;
  try {
    execFileSync("curl", ["-sS", "-L", "--fail", "-o", musicPath, MUSIC_URL], { stdio: "inherit" });
    hasMusic = true;
  } catch (e) {
    console.warn("Musica non disponibile, TG solo voce:", e.message);
  }
  if (!hasMusic) {
    execFileSync("ffmpeg", ["-y", "-i", voicePath, "-c:a", "aac", "-b:a", "160k", outPath], { stdio: "inherit" });
    return;
  }
  const endStart = tl.total - END_CARD;
  const vol = `if(lt(t,${SIGLA - 0.6}),0.55,if(lt(t,${SIGLA + 0.4}),0.55-(t-${SIGLA - 0.6})*0.43,if(lt(t,${endStart}),0.12,0.12+min(1,(t-${endStart})/0.8)*0.4)))`;
  execFileSync("ffmpeg", ["-y", "-i", voicePath, "-stream_loop", "-1", "-i", musicPath, "-filter_complex",
    `[1:a]aresample=44100,atrim=0:${tl.total},volume='${vol}':eval=frame,afade=t=in:st=0:d=0.8,afade=t=out:st=${(tl.total - 2.2).toFixed(2)}:d=2.2[m];` +
    `[0:a]aresample=44100,volume=1.6[v];[v][m]amix=inputs=2:normalize=0,alimiter=limit=0.95[out]`,
    "-map", "[out]", "-t", String(tl.total), "-c:a", "aac", "-b:a", "160k", outPath], { stdio: "inherit" });
}

async function renderFrames(html, tl, videoPath, coverPath) {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  await page.setContent(html, { waitUntil: "networkidle", timeout: 60000 });
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(Array.from(document.images).map((img) => img.complete ? null : new Promise((r) => { img.onload = img.onerror = r; })));
  });

  const ff = spawn("ffmpeg", ["-y", "-f", "image2pipe", "-framerate", String(FPS), "-i", "-",
    "-c:v", "libx264", "-preset", "medium", "-crf", "23", "-pix_fmt", "yuv420p", "-r", String(FPS), videoPath],
  { stdio: ["pipe", "inherit", "inherit"] });
  const done = new Promise((res, rej) => ff.on("close", (c) => (c === 0 ? res() : rej(new Error(`ffmpeg exit ${c}`)))));

  const frames = Math.ceil(tl.total * FPS);
  const coverAt = Math.round((tl.scenes[1].start + 2.0) * FPS);
  for (let f = 0; f < frames; f++) {
    await page.evaluate((t) => window.setT(t), f / FPS);
    const buf = await page.screenshot({ type: "jpeg", quality: 92 });
    if (f === coverAt) fs.writeFileSync(coverPath, buf);
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once("drain", r));
    if (f % (FPS * 10) === 0) console.log(`fotogramma ${f}/${frames}`);
  }
  ff.stdin.end();
  await done;
  await browser.close();
}

async function main() {
  const payload = readPayload();
  const script = normalizeScript(payload);
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "tg-"));
  const wavDir = path.join(work, "wav");

  // Il copione diviso in blocchi di voce (gli stessi id usati dalla timeline).
  const segments = [
    { key: "intro", lines: [...script.intro.map((text, i) => ({ id: `intro-${i}`, text })),
      ...script.stories.map((s, i) => ({ id: `head-${i}`, text: s.headline || s.title }))] },
    ...script.stories.map((s, i) => ({ key: `story-${i}`, lines: s.lines.map((text, j) => ({ id: `story-${i}-${j}`, text })) })),
    ...(script.deep_dive?.lines?.length ? [{ key: "deep", lines: script.deep_dive.lines.map((text, j) => ({ id: `deep-${j}`, text })) }] : []),
    { key: "close", lines: script.closing.map((text, i) => ({ id: `close-${i}`, text })) },
  ];
  const voice = await synthesize(segments, wavDir);

  const tl = buildTimeline(script, voice);
  console.log(`Durata TG: ${tl.total.toFixed(1)}s`);

  const anchorSrc = `data:image/jpeg;base64,${fs.readFileSync(ANCHOR_IMG).toString("base64")}`;
  const tickerItems = [...script.stories.map((s) => s.title), ...(script.deep_dive ? [script.deep_dive.title] : []), "Tutte le notizie su neuralagora.com"];
  const html = tgPage(tl, { date: script.date || payload.date || "", anchorSrc, tickerItems });

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const videoOnly = path.join(work, "video.mp4");
  const audioPath = path.join(work, "audio.m4a");
  buildAudio(tl, audioPath, work);
  await renderFrames(html, tl, videoOnly, path.join(OUT_DIR, "cover.jpg"));

  const finalPath = path.join(OUT_DIR, "tg.mp4");
  execFileSync("ffmpeg", ["-y", "-i", videoOnly, "-i", audioPath, "-map", "0:v", "-map", "1:a",
    "-c:v", "copy", "-c:a", "copy", "-shortest", "-movflags", "+faststart", finalPath], { stdio: "inherit" });

  fs.writeFileSync(path.join(OUT_DIR, "manifest.json"), JSON.stringify({
    date: script.date || payload.date,
    duration: tl.total,
    video_url: `${PUBLIC_BASE}/tg.mp4`,
    cover_url: `${PUBLIC_BASE}/cover.jpg`,
    caption: [
      `🎙️ TG Agorà — ${script.date || ""}`,
      ...script.stories.map((s) => `▪️ ${s.title}`),
      script.deep_dive ? `🔎 L'approfondimento: ${script.deep_dive.title}` : null,
      "",
      "Tutti gli articoli su neuralagora.com",
      "Contenuto realizzato con l'intelligenza artificiale (conduttrice e voce sintetiche).",
    ].filter((x) => x !== null).join("\n"),
  }, null, 2));
  fs.rmSync(work, { recursive: true, force: true });
  console.log(`Fatto: ${finalPath}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
