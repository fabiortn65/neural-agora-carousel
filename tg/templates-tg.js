// Grafica del TG Agorà (verticale 1080x1920), stessa palette del brand:
// vino scuro #2A121D, oro #D4A64A, crema #E6DCC6.
// La pagina non usa animazioni CSS a tempo: espone window.setT(t) che
// posiziona ogni elemento all'istante t (secondi). render-tg.js chiama
// setT fotogramma per fotogramma e fa uno screenshot: il video e' quindi
// deterministico e sincronizzato al fotogramma con la voce.

const W = 1080;
const H = 1920;

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

const STYLE = `
* { margin: 0; padding: 0; box-sizing: border-box; }
html, body { width: ${W}px; height: ${H}px; overflow: hidden; background: #2A121D; }
body { font-family: 'Inter', sans-serif; color: #f5f0e6; }
.serif { font-family: 'Playfair Display', serif; }
.scene { position: absolute; inset: 0; overflow: hidden; display: none; }
.abs { position: absolute; }
[data-at] { opacity: 0; }

/* --- Sigla --- */
.sigla { background: radial-gradient(circle at 50% 45%, #4a1f30 0%, #2A121D 55%, #170a10 100%); }
.ring { position: absolute; left: 50%; top: 45%; border: 2px solid #D4A64A; border-radius: 50%; transform: translate(-50%, -50%); }
.sweep { position: absolute; top: 0; bottom: 0; width: 260px; background: linear-gradient(90deg, transparent, rgba(212,166,74,.22), transparent); }
.sigla-logo { position: absolute; left: 0; right: 0; top: 700px; text-align: center; }
.sigla-tg { font-size: 210px; font-weight: 700; color: #D4A64A; letter-spacing: .04em; line-height: 1; }
.sigla-agora { font-size: 92px; letter-spacing: .32em; color: #e8c8a5; margin-top: 10px; padding-left: .32em; }
.sigla-rule { height: 3px; background: #D4A64A; margin: 40px auto 0; }
.sigla-sub { margin-top: 34px; font-size: 32px; color: #e8c8a5; letter-spacing: .12em; text-transform: uppercase; }
.sigla-date { margin-top: 14px; font-size: 28px; color: #b28e5f; }

/* --- Conduttrice --- */
.anchor-img { position: absolute; inset: -40px; width: ${W + 80}px; height: ${H + 80}px; object-fit: cover; object-position: 50% 30%; }
.anchor-shade { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(23,10,16,.55) 0%, rgba(23,10,16,0) 18%, rgba(23,10,16,0) 48%, rgba(23,10,16,.75) 78%, rgba(23,10,16,.92) 100%); }
.lower { position: absolute; left: 60px; top: 1170px; display: flex; }
.lower-bar { width: 10px; background: #D4A64A; }
.lower-box { background: rgba(42,18,29,.93); padding: 20px 34px 22px 28px; }
.lower-name { font-size: 50px; font-weight: 700; color: #D4A64A; letter-spacing: .06em; text-transform: uppercase; }
.lower-role { font-size: 28px; color: #e8c8a5; margin-top: 4px; }
.titles { position: absolute; left: 50px; right: 50px; top: 1000px; }
.titles-head { font-size: 30px; letter-spacing: .3em; color: #D4A64A; font-weight: 600; margin-bottom: 16px; padding-left: 6px; }
.tcard { display: flex; align-items: center; background: rgba(42,18,29,.94); border-left: 8px solid #D4A64A; margin-bottom: 16px; padding: 18px 26px; min-height: 112px; }
.tnum { font-size: 64px; color: #D4A64A; font-weight: 700; width: 70px; flex: none; }
.ttext { font-size: 33px; line-height: 1.25; font-weight: 600; color: #f5f0e6; }

/* --- Servizio --- */
.story-bg { position: absolute; inset: -60px; width: ${W + 120}px; height: ${H + 120}px; object-fit: cover; filter: blur(34px) brightness(.38) saturate(1.2); }
.story-frame { position: absolute; left: 0; top: 270px; width: ${W}px; height: 640px; overflow: hidden; border-top: 4px solid #D4A64A; border-bottom: 4px solid #D4A64A; }
.story-img { width: 100%; height: 100%; object-fit: cover; transform-origin: 50% 50%; }
.story-tag { position: absolute; left: 60px; top: 950px; background: #D4A64A; color: #2A121D; font-size: 26px; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; padding: 10px 24px; }
.story-num { position: absolute; right: 60px; top: 956px; font-size: 26px; color: #e8c8a5; letter-spacing: .1em; }
.story-title { position: absolute; left: 60px; right: 60px; top: 1020px; font-size: 56px; line-height: 1.14; font-weight: 700; color: #f5e3c0; }
.story-src { position: absolute; left: 60px; top: 1300px; font-size: 26px; color: #D4A64A; letter-spacing: .05em; }

/* --- Approfondimento --- */
.deep { background: linear-gradient(170deg, #3a1827 0%, #2A121D 45%, #1c0c13 100%); }
.deep-kicker { position: absolute; left: 60px; top: 250px; font-size: 34px; letter-spacing: .3em; color: #D4A64A; font-weight: 700; }
.deep-line { position: absolute; left: 60px; top: 305px; height: 3px; background: #D4A64A; }
.deep-title { position: absolute; left: 60px; right: 60px; top: 340px; font-size: 54px; line-height: 1.15; font-weight: 700; color: #f5e3c0; }
.deep-frame { position: absolute; left: 60px; right: 60px; top: 640px; height: 360px; overflow: hidden; border-radius: 6px; border: 2px solid rgba(212,166,74,.6); }
.deep-img { width: 100%; height: 100%; object-fit: cover; }
.deep-points { position: absolute; left: 60px; right: 60px; top: 1035px; }
.point { display: flex; align-items: flex-start; margin-bottom: 20px; }
.point-dot { flex: none; width: 46px; height: 46px; border-radius: 50%; background: #D4A64A; color: #2A121D; font-weight: 700; font-size: 26px; display: flex; align-items: center; justify-content: center; margin-right: 22px; margin-top: 2px; }
.point-text { font-size: 33px; line-height: 1.3; color: #f5f0e6; }
.deep-src { position: absolute; left: 60px; top: 1330px; font-size: 26px; color: #D4A64A; letter-spacing: .05em; }

/* --- Elementi fissi --- */
.bug { position: absolute; left: 50px; top: 130px; display: flex; align-items: stretch; z-index: 50; }
.bug-tg { background: #D4A64A; color: #2A121D; font-size: 38px; font-weight: 700; padding: 8px 18px; }
.bug-agora { background: rgba(42,18,29,.92); color: #D4A64A; font-size: 38px; letter-spacing: .16em; padding: 8px 20px; }
.topright { position: absolute; right: 50px; top: 130px; text-align: right; z-index: 50; }
.date { font-size: 26px; color: #f5f0e6; background: rgba(42,18,29,.85); padding: 8px 16px; display: inline-block; }
.aichip { margin-top: 10px; font-size: 21px; color: #2A121D; background: #e8c8a5; padding: 6px 14px; display: inline-block; letter-spacing: .04em; font-weight: 600; }
.caption { position: absolute; left: 60px; right: 60px; top: 1385px; height: 160px; display: flex; align-items: center; justify-content: center; z-index: 55; }
.caption span { background: rgba(23,10,16,.82); color: #fff; font-size: 37px; line-height: 1.32; font-weight: 600; padding: 10px 20px; text-align: center; -webkit-box-decoration-break: clone; box-decoration-break: clone; }
.ticker { position: absolute; left: 0; right: 0; top: 1570px; height: 72px; display: flex; z-index: 50; }
.ticker-label { flex: none; background: #D4A64A; color: #2A121D; font-weight: 700; font-size: 28px; letter-spacing: .1em; display: flex; align-items: center; padding: 0 24px; z-index: 2; }
.ticker-track { flex: 1; background: rgba(42,18,29,.95); overflow: hidden; position: relative; border-top: 2px solid #D4A64A; border-bottom: 2px solid #D4A64A; }
.ticker-run { position: absolute; top: 0; bottom: 0; display: flex; align-items: center; white-space: nowrap; font-size: 30px; color: #f5f0e6; }
.ticker-run b { color: #D4A64A; margin: 0 26px; }

/* --- Chiusura --- */
.endcard { background: radial-gradient(circle at 50% 45%, #4a1f30 0%, #2A121D 60%, #170a10 100%); }
.end-cta { position: absolute; left: 0; right: 0; top: 1130px; text-align: center; font-size: 44px; color: #e8c8a5; font-style: italic; }
.end-site { position: absolute; left: 0; right: 0; top: 1210px; text-align: center; font-size: 40px; color: #D4A64A; letter-spacing: .06em; }
.end-ai { position: absolute; left: 0; right: 0; top: 1330px; text-align: center; font-size: 24px; color: #b28e5f; }
`;

// Motore del tempo, eseguito nella pagina.
const ENGINE = `
const XF = 0.45; // durata dissolvenza incrociata tra scene
const clamp = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => 1 - Math.pow(1 - clamp(x), 3);
let tickerW = 0;
window.setT = function (t) {
  const TL = window.TL;
  document.querySelectorAll('.scene').forEach((el) => {
    const s = +el.dataset.start, e = +el.dataset.end;
    const fadeOut = el.dataset.last ? 0 : XF;
    if (t < s || t > e + fadeOut) { el.style.display = 'none'; return; }
    el.style.display = 'block';
    el.style.opacity = s === 0 ? 1 : ease((t - s) / XF);
    const p = (t - s) / Math.max(0.1, e - s);
    el.querySelectorAll('[data-kb]').forEach((k) => {
      const [z0, z1, dx, dy] = k.dataset.kb.split(',').map(Number);
      const z = z0 + (z1 - z0) * p;
      k.style.transform = 'scale(' + z + ') translate(' + (dx * p) + 'px,' + (dy * p) + 'px)';
    });
    el.querySelectorAll('[data-breath]').forEach((k) => {
      const z = 1.0 + 0.045 * p;
      k.style.transform = 'scale(' + z + ') translateY(' + (Math.sin(t * 1.25) * 5) + 'px)';
    });
  });
  document.querySelectorAll('[data-at]').forEach((el) => {
    const at = +el.dataset.at, until = el.dataset.until ? +el.dataset.until : Infinity;
    const pin = ease((t - at) / 0.5);
    const pout = until === Infinity ? 0 : ease((t - until) / 0.35);
    el.style.opacity = pin * (1 - pout);
    const mode = el.dataset.anim || 'up';
    if (mode === 'up') el.style.transform = 'translateY(' + ((1 - pin) * 36) + 'px)';
    if (mode === 'left') el.style.transform = 'translateX(' + ((1 - pin) * -60) + 'px)';
    if (mode === 'zoom') el.style.transform = 'scale(' + (0.86 + 0.14 * pin) + ')';
  });
  document.querySelectorAll('[data-grow]').forEach((el) => {
    const [at, w] = el.dataset.grow.split(',').map(Number);
    el.style.width = (w * ease((t - at) / 0.8)) + 'px';
  });
  document.querySelectorAll('.ring').forEach((el, i) => {
    const q = ((t * 0.35 + i / 4) % 1);
    const size = 200 + q * 1300;
    el.style.width = size + 'px'; el.style.height = size + 'px';
    el.style.opacity = (1 - q) * 0.5;
  });
  document.querySelectorAll('.sweep').forEach((el) => {
    el.style.left = (-300 + ((t * 700) % 1700)) + 'px';
  });
  const cap = document.getElementById('caption');
  const c = TL.captions.find((x) => t >= x.start && t < x.end);
  if (c) {
    if (cap.dataset.cur !== c.text) { cap.innerHTML = '<span>' + c.html + '</span>'; cap.dataset.cur = c.text; }
    cap.style.opacity = ease((t - c.start) / 0.15);
  } else { cap.style.opacity = 0; }
  const run = document.getElementById('ticker-run');
  if (!tickerW) tickerW = run.scrollWidth / 2;
  run.style.transform = 'translateX(' + (-((t * 115) % tickerW)) + 'px)';
};
`;

function anchorScene(sc, anchorSrc) {
  const lower = sc.lower
    ? `<div class="lower" data-at="${sc.lower.at}" data-until="${sc.lower.until ?? ""}" data-anim="left">
         <div class="lower-bar"></div>
         <div class="lower-box"><div class="lower-name serif">${esc(sc.lower.name)}</div><div class="lower-role">${esc(sc.lower.role)}</div></div>
       </div>`
    : "";
  const titles = sc.titles && sc.titles.length
    ? `<div class="titles">
         <div class="titles-head" data-at="${sc.titles[0].at - 0.2}">I TITOLI</div>
         ${sc.titles.map((ti, i) => `<div class="tcard" data-at="${ti.at}" data-anim="left"><div class="tnum serif">${i + 1}</div><div class="ttext">${esc(ti.text)}</div></div>`).join("")}
       </div>`
    : "";
  return `<div class="scene" data-start="${sc.start}" data-end="${sc.end}">
    <img class="anchor-img" src="${anchorSrc}" data-breath>
    <div class="anchor-shade"></div>
    ${lower}${titles}
  </div>`;
}

function storyScene(sc) {
  const st = sc.story;
  return `<div class="scene" data-start="${sc.start}" data-end="${sc.end}">
    <img class="story-bg" src="${esc(st.image)}">
    <div class="story-frame"><img class="story-img" src="${esc(st.image)}" data-kb="1.02,1.14,${sc.index % 2 ? -18 : 18},-8"></div>
    <div class="story-tag" data-at="${sc.start + 0.3}" data-anim="left">${esc(st.category || "Notizie")}</div>
    <div class="story-num" data-at="${sc.start + 0.3}">${sc.index + 1} / ${sc.count}</div>
    <div class="story-title serif" data-at="${sc.start + 0.45}">${esc(st.title)}</div>
    <div class="story-src" data-at="${sc.start + 0.8}">Fonte: ${esc(st.source || "neuralagora.com")}</div>
  </div>`;
}

function deepScene(sc) {
  const d = sc.deep;
  return `<div class="scene deep" data-start="${sc.start}" data-end="${sc.end}">
    <div class="deep-kicker" data-at="${sc.start + 0.25}" data-anim="left">L'APPROFONDIMENTO</div>
    <div class="deep-line" data-grow="${sc.start + 0.4},420"></div>
    <div class="deep-title serif" data-at="${sc.start + 0.5}">${esc(d.title)}</div>
    ${d.image ? `<div class="deep-frame" data-at="${sc.start + 0.7}" data-anim="zoom"><img class="deep-img" src="${esc(d.image)}" data-kb="1.03,1.12,0,-6"></div>` : ""}
    <div class="deep-points">
      ${sc.points.map((pt, i) => `<div class="point" data-at="${pt.at}" data-anim="left"><div class="point-dot">${i + 1}</div><div class="point-text">${esc(pt.text)}</div></div>`).join("")}
    </div>
    <div class="deep-src" data-at="${sc.start + 0.9}">Fonte: ${esc(d.source || "neuralagora.com")}</div>
  </div>`;
}

function siglaScene(sc, date) {
  return `<div class="scene sigla" data-start="${sc.start}" data-end="${sc.end}">
    <div class="ring"></div><div class="ring"></div><div class="ring"></div><div class="ring"></div>
    <div class="sweep"></div>
    <div class="sigla-logo">
      <div class="sigla-tg serif" data-at="0.3" data-anim="zoom">TG</div>
      <div class="sigla-agora serif" data-at="0.7">AGORÀ</div>
      <div class="sigla-rule" data-grow="1.1,520"></div>
      <div class="sigla-sub" data-at="1.5">Le notizie di Neural Agorà</div>
      <div class="sigla-date" data-at="1.8">${esc(date)}</div>
    </div>
  </div>`;
}

function endScene(sc) {
  return `<div class="scene endcard" data-start="${sc.start}" data-end="${sc.end}" data-last="1">
    <div class="ring"></div><div class="ring"></div><div class="ring"></div><div class="ring"></div>
    <div class="sigla-logo" style="top:640px">
      <div class="sigla-tg serif">TG</div>
      <div class="sigla-agora serif">AGORÀ</div>
    </div>
    <div class="end-cta" data-at="${sc.start + 0.4}">Tutti gli articoli su</div>
    <div class="end-site serif" data-at="${sc.start + 0.6}">neuralagora.com</div>
    <div class="end-ai" data-at="${sc.start + 0.9}">Telegiornale realizzato con l'intelligenza artificiale · voce e conduttrice sintetiche</div>
  </div>`;
}

function tgPage(tl, { date, anchorSrc, tickerItems }) {
  const scenes = tl.scenes.map((sc) => {
    if (sc.type === "sigla") return siglaScene(sc, date);
    if (sc.type === "anchor") return anchorScene(sc, anchorSrc);
    if (sc.type === "story") return storyScene(sc);
    if (sc.type === "deep") return deepScene(sc);
    if (sc.type === "end") return endScene(sc);
    return "";
  }).join("\n");
  const tickerHtml = tickerItems.map((x) => `<b>●</b>${esc(x)}`).join("");
  const captions = tl.captions.map((c) => ({ ...c, html: esc(c.text) }));
  return `<!DOCTYPE html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,500;0,700;1,500&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>${STYLE}</style></head><body>
${scenes}
<div class="bug" data-at="${tl.overlayFrom}" data-until="${tl.overlayUntil}" data-anim="left"><div class="bug-tg serif">TG</div><div class="bug-agora serif">AGORÀ</div></div>
<div class="topright" data-at="${tl.overlayFrom + 0.2}" data-until="${tl.overlayUntil}"><div class="date">${esc(date)}</div><br><div class="aichip">REALIZZATO CON IA</div></div>
<div class="caption" id="caption"></div>
<div class="ticker" data-at="${tl.overlayFrom + 0.3}" data-until="${tl.overlayUntil}" data-anim="none">
  <div class="ticker-label">IN BREVE</div>
  <div class="ticker-track"><div class="ticker-run" id="ticker-run">${tickerHtml}${tickerHtml}</div></div>
</div>
<script>window.TL = ${JSON.stringify({ captions })};${ENGINE}</script>
</body></html>`;
}

module.exports = { tgPage, W, H };
