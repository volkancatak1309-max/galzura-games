// Galzura Games site denetimi — yalnız Node yerleşikleri (Node 22+, global fetch + WebSocket).
// Kullanım:  node denetim.mjs                 (bütün denetimler)
//            node denetim.mjs --ekran <klasör> (ayrıca ana sayfa + Peek & Paint ve Tuglo gizlilik, 390 ve 1440 görüntüsü)
// Chrome yolu farklıysa: CHROME="C:/.../chrome.exe" node denetim.mjs
import http from 'node:http';
import { readFileSync, existsSync, statSync, readdirSync, mkdirSync, writeFileSync, mkdtempSync } from 'node:fs';
import { join, extname, resolve, normalize } from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';

const KOK = resolve(import.meta.dirname);
const SITE = 'https://games.galzura.com';
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const ekranAt = process.argv.indexOf('--ekran');
const EKRAN = ekranAt > 0 ? resolve(process.argv[ekranAt + 1]) : null;
const BOTLAR = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'PerplexityBot', 'Google-Extended', 'Applebot-Extended', 'Bingbot'];

const hatalar = [];
const hata = (s) => { hatalar.push(s); console.log('  HATA', s); };
const tamam = (s) => console.log('  ok  ', s);

// ---------- Yerel sunucu: Vercel'deki gibi (dizin/index.html, 404.html, vercel.json başlıkları) ----------
const vercel = JSON.parse(readFileSync(join(KOK, 'vercel.json'), 'utf8'));
const basliklar = Object.fromEntries(vercel.headers.filter((h) => !h.source.startsWith('/play/')).flatMap((h) => h.headers.map((x) => [x.key, x.value])));
const TUR = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8' };
const dosyaMi = (p) => existsSync(p) && statSync(p).isFile();

const sunucu = http.createServer((istek, cevap) => {
  const yol = decodeURIComponent(new URL(istek.url, 'http://x').pathname);
  const tam = normalize(join(KOK, yol));
  let dosya = null;
  if (tam.startsWith(KOK) && !yol.includes('/.')) {
    if (yol.endsWith('/') && dosyaMi(join(tam, 'index.html'))) dosya = join(tam, 'index.html');
    else if (!yol.endsWith('/') && extname(yol) && dosyaMi(tam)) dosya = tam;
    else if (!extname(yol) && dosyaMi(join(tam, 'index.html'))) {
      cevap.writeHead(308, { ...basliklar, Location: yol + '/' }); return cevap.end();
    }
  }
  const durum = dosya ? 200 : 404;
  dosya ??= join(KOK, '404.html');
  cevap.writeHead(durum, { ...basliklar, 'Content-Type': TUR[extname(dosya)] || 'application/octet-stream' });
  cevap.end(readFileSync(dosya));
});
await new Promise((r) => sunucu.listen(0, '127.0.0.1', r));
const YEREL = `http://127.0.0.1:${sunucu.address().port}`;
const al = async (yol) => { const c = await fetch(YEREL + yol, { redirect: 'manual' }); return { durum: c.status, metin: await c.text() }; };

// ---------- Yardımcılar ----------
const coz = (s) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n));
const nitelik = (etiket, ad) => (etiket.match(new RegExp(`\\s${ad}="([^"]*)"`)) || [])[1];
const etiketler = (html, ad) => html.match(new RegExp(`<${ad}\\b[^>]*>`, 'g')) || [];
const yerelYol = (href) => href.startsWith(SITE) ? href.slice(SITE.length) || '/' : href;

function sayfalariBul(dizin, onek = '/') {
  const sonuc = [];
  for (const g of readdirSync(dizin, { withFileTypes: true })) {
    if (g.name.startsWith('.') || g.name === 'node_modules' || (onek === '/' && g.name === 'play')) continue; // /play/ = dizine kapalı oyun denemesi (0179), site sayfası değil
    if (g.isDirectory()) sonuc.push(...sayfalariBul(join(dizin, g.name), `${onek}${g.name}/`));
    else if (g.name === 'index.html') sonuc.push(onek);
  }
  return sonuc;
}

// ---------- 1. Statik denetim ----------
console.log('1) Sayfalar ve baş etiketleri');
const sayfalar = sayfalariBul(KOK).sort();
const sitemapMetin = readFileSync(join(KOK, 'sitemap.xml'), 'utf8');
const sitemapYollar = [...sitemapMetin.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => yerelYol(m[1])).sort();
if (JSON.stringify(sayfalar) === JSON.stringify(sitemapYollar)) tamam(`sitemap.xml = diskteki ${sayfalar.length} sayfa`);
else hata(`sitemap.xml ile diskteki sayfalar farklı: disk ${sayfalar.join(' ')} | sitemap ${sitemapYollar.join(' ')}`);

const bilgi = {};
const baglantilar = new Set(['/favicon.svg', '/robots.txt', '/sitemap.xml', '/llms.txt', '/assets/fonts/OFL.txt']);
for (const yol of sayfalar) {
  const { durum, metin } = await al(yol);
  const sorunlar = [];
  if (durum !== 200) sorunlar.push(`durum ${durum}`);
  const h1 = (metin.match(/<h1[\s>]/g) || []).length;
  if (h1 !== 1) sorunlar.push(`H1 sayısı ${h1}`);
  const title = coz((metin.match(/<title>([^<]*)<\/title>/) || [])[1] || '');
  if (!title || title.length > 60) sorunlar.push(`title ${title.length} karakter`);
  const meta = etiketler(metin, 'meta').find((e) => nitelik(e, 'name') === 'description');
  const desc = coz(meta ? nitelik(meta, 'content') : '');
  if (!desc || desc.length > 160) sorunlar.push(`description ${desc.length} karakter`);
  const linkler = etiketler(metin, 'link');
  const canonical = linkler.find((e) => nitelik(e, 'rel') === 'canonical');
  if (!canonical || nitelik(canonical, 'href') !== SITE + yol) sorunlar.push(`canonical ${canonical && nitelik(canonical, 'href')}`);
  const alt = Object.fromEntries(linkler.filter((e) => nitelik(e, 'rel') === 'alternate').map((e) => [nitelik(e, 'hreflang'), nitelik(e, 'href')]));
  const lang = nitelik(etiketler(metin, 'html')[0] || '', 'lang');
  if (!alt.en || !alt.tr || alt['x-default'] !== alt.en) sorunlar.push(`hreflang eksik: ${JSON.stringify(alt)}`);
  if (alt[lang] !== SITE + yol) sorunlar.push(`hreflang ${lang} kendini göstermiyor`);
  const ld = [...metin.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
  const ldTur = ld.map((x) => x['@type']);
  const anaMi = yol === '/' || yol === '/tr/';
  if (anaMi ? !ldTur.includes('Organization') : !ldTur.includes('BreadcrumbList')) sorunlar.push(`JSON-LD türü ${ldTur.join(',') || 'yok'}`);
  for (const x of ld) for (const o of x.itemListElement || []) baglantilar.add(yerelYol(o.item));
  for (const e of [...etiketler(metin, 'a'), ...linkler, ...etiketler(metin, 'script'), ...etiketler(metin, 'img')]) {
    const h = nitelik(e, 'href') ?? nitelik(e, 'src');
    if (!h || h.startsWith('mailto:')) continue;
    if (h.startsWith('#')) { if (!metin.includes(`id="${h.slice(1)}"`)) sorunlar.push(`çapa yok ${h}`); continue; }
    if (/^https?:/.test(h) && !h.startsWith(SITE)) { sorunlar.push(`dış bağlantı ${h}`); continue; }
    baglantilar.add(yerelYol(h).split('#')[0]);
  }
  bilgi[yol] = { alt, lang };
  if (sorunlar.length) hata(`${yol}: ${sorunlar.join('; ')}`);
  else tamam(`${yol} 200 · H1 1 · title ${title.length} · description ${desc.length} · canonical · hreflang · JSON-LD ${ldTur.join(',')}`);
}

console.log('2) hreflang karşılıklılığı');
let karsilikli = 0;
for (const [yol, { alt }] of Object.entries(bilgi)) {
  for (const href of [alt.en, alt.tr]) {
    const karsi = bilgi[yerelYol(href)];
    if (!karsi) hata(`${yol}: hreflang hedefi sayfa değil ${href}`);
    else if (JSON.stringify(karsi.alt) !== JSON.stringify(alt)) hata(`${yol} ↔ ${yerelYol(href)} hreflang karşılıklı değil`);
    else karsilikli++;
  }
}
if (karsilikli === sayfalar.length * 2) tamam(`${karsilikli}/${sayfalar.length * 2} hreflang bağı karşılıklı`);

console.log('3) Bağlantılar ve dosyalar');
for (const m of readFileSync(join(KOK, 'llms.txt'), 'utf8').matchAll(/\]\((https?:[^)]+)\)/g)) baglantilar.add(yerelYol(m[1]));
for (const m of readFileSync(join(KOK, 'assets/site.css'), 'utf8').matchAll(/url\(([^)]+)\)/g)) baglantilar.add(m[1].replace(/["']/g, ''));
const kirik = [];
for (const b of baglantilar) { if (/^https?:/.test(b)) { kirik.push(`dış: ${b}`); continue; } const { durum } = await al(b); if (durum !== 200) kirik.push(`${b} → ${durum}`); }
if (kirik.length) hata(`kırık ya da dış bağlantı: ${kirik.join(', ')}`); else tamam(`${baglantilar.size} iç bağlantı/dosya 200 (sayfalar, CSS, yazı tipi, favicon, robots, sitemap, llms)`);
const yok = await al('/boyle-bir-sayfa-yok/');
if (yok.durum === 404 && (yok.metin.match(/<h1[\s>]/g) || []).length === 1 && yok.metin.includes('noindex')) tamam('olmayan adres → 404 sayfası (tek H1, noindex)');
else hata(`404 sayfası: durum ${yok.durum}`);
const robots = readFileSync(join(KOK, 'robots.txt'), 'utf8').replace(/\r\n/g, '\n');
const eksikBot = BOTLAR.filter((b) => !robots.includes(`User-agent: ${b}\nAllow: /`));
if (!eksikBot.length && robots.includes(`Sitemap: ${SITE}/sitemap.xml`) && !/Disallow:\s*\/(?!play\/)/.test(robots) && robots.split('User-agent:').slice(1).every((g) => g.includes('Disallow: /play/'))) tamam(`robots.txt herkese açık, ${BOTLAR.length} bot adıyla, Sitemap satırı var`);
else hata(`robots.txt: eksik bot ${eksikBot.join(',')}`);

console.log('4) Kontrast (site.css :root renkleri)');
const css = readFileSync(join(KOK, 'assets/site.css'), 'utf8');
const renk = (ad) => css.match(new RegExp(`--${ad}:\\s*(#[0-9a-fA-F]{6})`))[1];
const isik = (h) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const oran = (a, b) => { const [x, y] = [isik(a), isik(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
console.assert(Math.abs(oran('#000000', '#ffffff') - 21) < 0.01, 'kontrast formülü bozuk');
for (const [on, arka] of [['yazi', 'zemin'], ['soluk', 'zemin'], ['vurgu', 'zemin'], ['zemin', 'vurgu']]) {
  const o = oran(renk(on), renk(arka));
  if (o < 4.5) hata(`kontrast ${on}/${arka} ${o.toFixed(2)}:1 < 4,5`); else tamam(`kontrast ${on} üstünde ${arka}: ${o.toFixed(2)}:1`);
}

// ---------- 5. Tarayıcı: 390 px taşma, konsol, yazı tipi, klavye odağı (+ görüntü) ----------
console.log('5) Başsız Chrome');
const profil = mkdtempSync(join(tmpdir(), 'galzura-games-denetim-'));
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profil}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
let ws;
try {
  const portDosya = join(profil, 'DevToolsActivePort');
  for (let i = 0; i < 150 && !existsSync(portDosya); i++) await new Promise((r) => setTimeout(r, 100));
  const [port, wsYol] = readFileSync(portDosya, 'utf8').trim().split('\n');
  ws = new WebSocket(`ws://127.0.0.1:${port}${wsYol}`);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let no = 0; const bekleyen = new Map(); const olaylar = [];
  ws.onmessage = (m) => {
    const v = JSON.parse(m.data);
    if (v.id && bekleyen.has(v.id)) { const { r, j } = bekleyen.get(v.id); bekleyen.delete(v.id); v.error ? j(new Error(v.error.message)) : r(v.result); }
    else olaylar.forEach((f) => f(v));
  };
  const gonder = (method, params = {}, sessionId) => new Promise((r, j) => { const id = ++no; bekleyen.set(id, { r, j }); ws.send(JSON.stringify({ id, method, params, sessionId })); });
  const { targetId } = await gonder('Target.createTarget', { url: 'about:blank' });
  const { sessionId: sid } = await gonder('Target.attachToTarget', { targetId, flatten: true });
  const g = (m, p) => gonder(m, p, sid);
  let konsol = [];
  let yuklendi = null;
  olaylar.push((v) => {
    if (v.sessionId !== sid) return;
    if (v.method === 'Runtime.consoleAPICalled' && ['error', 'warning', 'assert'].includes(v.params.type)) konsol.push(`${v.params.type}: ${v.params.args.map((a) => a.value ?? a.description).join(' ')}`);
    if (v.method === 'Runtime.exceptionThrown') konsol.push(`istisna: ${v.params.exceptionDetails.exception?.description || v.params.exceptionDetails.text}`);
    if (v.method === 'Log.entryAdded' && ['error', 'warning'].includes(v.params.entry.level)) konsol.push(`${v.params.entry.level}: ${v.params.entry.text} ${v.params.entry.url || ''}`);
    if (v.method === 'Page.loadEventFired' && yuklendi) yuklendi();
  });
  await Promise.all([g('Page.enable'), g('Runtime.enable'), g('Log.enable')]);
  const degerle = async (ifade) => (await g('Runtime.evaluate', { expression: ifade, awaitPromise: true, returnByValue: true })).result.value;
  const ac = async (yol, en, boy, dsf) => {
    await g('Emulation.setDeviceMetricsOverride', { width: en, height: boy, deviceScaleFactor: dsf, mobile: en < 600 });
    konsol = [];
    const bitti = new Promise((r) => { yuklendi = r; });
    await g('Page.navigate', { url: YEREL + yol });
    await bitti;
    return degerle(`document.fonts.ready.then(() => ({
      sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth,
      font: [...document.fonts].some((f) => f.family.replace(/"/g, '') === 'Anybody' && f.status === 'loaded')
    }))`);
  };
  const tab = async () => {
    for (const type of ['keyDown', 'keyUp']) await g('Input.dispatchKeyEvent', { type, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
    return degerle(`(() => { const e = document.activeElement, s = getComputedStyle(e); return { ad: e.className || e.tagName, cizgi: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2, gorunur: e.getBoundingClientRect().left >= 0 }; })()`);
  };
  for (const yol of [...sayfalar, '/boyle-bir-sayfa-yok/']) {
    const s = await ac(yol, 390, 844, 1);
    const sorunlar = [];
    if (s.sw > s.cw) sorunlar.push(`390 px'te yatay taşma ${s.sw}>${s.cw}`);
    if (!s.font) sorunlar.push('Anybody yüklenmedi');
    const odak1 = await tab();
    const odak2 = await tab();
    if (!odak1.cizgi || !odak1.gorunur || !odak2.cizgi) sorunlar.push(`klavye odağı görünmüyor ${JSON.stringify([odak1, odak2])}`);
    // 404 sayfasının kendi isteği 404 döner; tarayıcı bunu konsola yazar, beklenen tek satır budur
    const k = yol.startsWith('/boyle') ? konsol.filter((x) => !/status of 404/.test(x)) : konsol;
    if (k.length) sorunlar.push(`konsol: ${k.join(' | ')}`);
    const d = await ac(yol, 1440, 900, 1);
    if (d.sw > d.cw) sorunlar.push(`1440 px'te yatay taşma`);
    if (konsol.filter((x) => !/status of 404/.test(x) || !yol.startsWith('/boyle')).length) sorunlar.push(`1440 konsol: ${konsol.join(' | ')}`);
    if (sorunlar.length) hata(`${yol}: ${sorunlar.join('; ')}`);
    else tamam(`${yol} 390: taşma yok (${s.sw}px) · konsol 0 · Anybody yüklü · Tab odağı görünür (${odak1.ad} → ${odak2.ad}) · 1440 temiz`);
  }
  if (EKRAN) {
    mkdirSync(EKRAN, { recursive: true });
    for (const [yol, ad] of [['/', 'ana'], ['/peek-and-paint/privacy/', 'peek-and-paint-gizlilik'], ['/tuglo/privacy/', 'tuglo-gizlilik']]) {
      for (const [en, boy, dsf] of [[390, 844, 2], [1440, 900, 1]]) {
        await ac(yol, en, boy, dsf);
        const { data } = await g('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
        writeFileSync(join(EKRAN, `${ad}-${en}.png`), Buffer.from(data, 'base64'));
      }
    }
    tamam(`görüntüler: ${EKRAN}`);
  }
  await gonder('Browser.close').catch(() => {});
} catch (e) {
  hata(`tarayıcı denetimi: ${e.message}`);
} finally {
  ws?.close();
  sunucu.close();
  // Yalnız bu betiğin başlattığı Chrome süreç ağacı, kimlik numarasıyla
  await new Promise((r) => setTimeout(r, 500));
  if (chrome.exitCode === null) try { execFileSync('taskkill', ['/PID', String(chrome.pid), '/T', '/F'], { stdio: 'ignore' }); } catch {}
}

console.log(hatalar.length ? `\nSONUÇ: ${hatalar.length} HATA` : `\nSONUÇ: GEÇTİ (${sayfalar.length} sayfa + 404)`);
process.exit(hatalar.length ? 1 : 0);
