# Yeni oyun ekleme

Site düz HTML: derleme yok. Her oyunun 4 sayfası var. Örnek olarak `peek-and-paint` kopyalanır.

| Sayfa | EN | TR |
|---|---|---|
| Gizlilik | `/<oyun>/privacy/` | `/tr/<oyun>/gizlilik/` |
| Destek | `/<oyun>/support/` | `/tr/<oyun>/destek/` |

## 1. Klasörleri kopyala

- `peek-and-paint/` → `<oyun>/` (içinde `privacy/` ve `support/`)
- `tr/peek-and-paint/` → `tr/<oyun>/` (içinde `gizlilik/` ve `destek/`)

`<oyun>` küçük harf olmalı, boşluk ve Türkçe harf içermemeli (ör. `tuglo`). Bu ad adrese girer; mağazaya verildikten sonra değiştirme.

## 2. Kopyalanan 4 `index.html` dosyasında 5 alanı değiştir

1. **Oyun adı:** `Peek & Paint` → yeni ad (HTML metninde `Peek &amp; Paint`, JSON-LD içinde `Peek & Paint` yazılı). Dosyanın her yerinde değişir: title, H1, metin, kırıntı, JSON-LD.
2. **Klasör adı:** `peek-and-paint` → `<oyun>`. canonical, hreflang, JSON-LD ve bağlantılarda geçer.
3. **Tür:** EN `hidden-object game`, TR `gizli nesne oyunu`. Gizlilik sayfasında description'da ve ilk paragrafta, destek sayfasında description'da geçer. TR'de ek uyumuna bak: "bir … oyunudur".
4. **Yürürlük tarihi:** gizlilik sayfalarında `12 December 2026` / `12 Aralık 2026`.
5. **Oyuna özel SSS cevapları:** destek sayfalarında "How do hints work?" ve "How do I turn the sound off?" (TR: ipuçları, ses). Yalnız oyunda gerçekten olanı yaz: düğmenin oyundaki adını koddan oku.

1. ve 2. alan için tek komut yeter. Dosyalar LF satır sonlu, o yüzden Git Bash `sed -i` güvenli:

```sh
sed -i 's/Peek &amp; Paint/Yeniad/g; s/Peek & Paint/Yeniad/g; s/peek-and-paint/yeniad/g' yeniad/*/index.html tr/yeniad/*/index.html
```

> **Dikkat:** gizlilik metni şunu söyler: veri toplanmaz; hesap, reklam ve uygulama içi satın alma yok; ilerleme yalnız cihazda. Yeni oyunda reklam, analiz aracı, satın alma, hesap ya da sunucu varsa metni kopyalamakla yetinme, yeniden yaz. Mağaza veri beyanları da buna göre doldurulur.

## 3. Ana sayfaya ve listelere ekle

- `index.html` ve `tr/index.html`: `<ul class="oyunlar">` içine bir `<li class="oyun">` bloğu ekle (ad + tek cümle + iki bağlantı). Meta description oyun adlarını sayıyor; ekle ve 160 karakteri geçme.
- `sitemap.xml`: 4 yeni `<url>` bloğu (her biri en/tr/x-default bağlarıyla; var olanları örnek al).
- `llms.txt`: oyun için bir bölüm.

## 4. Denetle ve kaydet

```sh
node denetim.mjs
```

Sonuç `GEÇTİ` olmalı. Denetim sitemap.xml'i diskteki sayfalarla karşılaştırır, o yüzden sitemap'e eklemeyi unutursan hata verir. Sonra commit.

## Alan adı

Bütün mutlak adresler `https://games.galzura.com`. Site başka bir alan adına bağlanırsa bu metni `*.html`, `sitemap.xml`, `robots.txt`, `llms.txt` ve `denetim.mjs` (SITE) dosyalarında değiştir, sonra denetimi yeniden çalıştır.
