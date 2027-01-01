# Panduan Deploy Terpisah: Frontend (Cloudflare / GitHub / Hosting) + Backend GAS (Spreadsheet)

Aplikasi **SIPAB Desa** kini mendukung arsitektur **decoupled (terpisah)**:
- **Backend**: Tetap di **Google Apps Script (`Code.gs`)** dengan database **Google Spreadsheet** dan penyimpanan dokumen **Google Drive / Docs**.
- **Frontend**: File statis **`index.html`** + **`config.js`** yang bisa di-upload langsung ke **Cloudflare Pages**, **GitHub Pages**, **Vercel/Netlify**, atau **Shared Hosting (cPanel)**.

---

## Langkah 1 — Deploy Backend di Google Apps Script (GAS)

1. Buka proyek Google Apps Script Anda dan perbarui isi **`Code.gs`** (serta **`appsscript.json`** bila menggunakan clasp/manifest) dengan file terbaru dari folder ini.
2. Di editor Google Apps Script, klik **Deploy** → **New deployment** *(atau **Manage deployments** → ikon pensil → **New version**)*.
3. Pilih tipe: **Web app**.
4. Atur konfigurasi berikut (WAJIB):
   - **Execute as (Jalankan sebagai)**: `Me` *(Saya)*
   - **Who has access (Yang memiliki akses)**: `Anyone` *(Siapa saja)*
   > **Penting:** Jika memilih *Anyone with a Google account*, browser akan diblokir CORS saat melakukan `fetch()` dari domain Cloudflare/GitHub. Pastikan memilih **Anyone (Siapa saja)**.
5. Klik **Deploy**, berikan izin akses Google Spreadsheet & Drive jika diminta, lalu **salin Web App URL** yang berakhiran `/exec`, contoh:
   ```
   https://script.google.com/macros/s/AKfycbxxxxxxxxxxxxxxxxxxxx/exec
   ```
6. *(Opsional)* Uji cepat dengan membuka URL tersebut di browser dengan tambahan `?action=ping`:
   ```
   https://script.google.com/macros/s/AKfycbxxxxxxxxxxxxxxxxxxxx/exec?action=ping
   ```
   Jika muncul JSON `{"ok":true,"status":"SIPAB Desa GAS Backend API Online",...}`, berarti backend sudah siap!

---

## Langkah 2 — Hubungkan Frontend ke Backend GAS

Buka file **`config.js`** dan tempelkan URL Web App `/exec` Anda ke `GAS_API_URL`:

```js
window.SIPAB_CONFIG = {
  GAS_API_URL: 'https://script.google.com/macros/s/AKfycbxxxxxxxxxxxxxxxxxxxx/exec',
  ENABLE_SANDBOX_FALLBACK: false
};
```

> **Tips:** Saat di-hosting di luar GAS, layar Login juga menampilkan tombol **"Atur API GAS"** yang bisa digunakan untuk mengganti atau menguji koneksi URL backend langsung dari browser (tersimpan di `localStorage`). Namun untuk produksi agar semua pengguna otomatis terhubung, selalu isi `GAS_API_URL` di `config.js`.

---

## Langkah 3 — Upload Frontend (Struktur Modular)

Anda **tidak perlu** meng-upload `Code.gs`, `appsscript.json`, atau folder `Template/`. Upload seluruh file & folder frontend berikut (pertahankan struktur foldernya):
- `index.html`
- `config.js`
- `css/` (`style.css`)
- `tabs/` (`tab-dashboard.html`, `tab-rekap.html`, `tab-master.html`, `tab-lelang.html`, `tab-spj-barang.html`, `tab-spj-pekerja.html`, `tab-bast.html`, `modals-core.html`, `modals-transaksi.html`)
- `js/` (`api-bridge.js`, `auth-rbac.js`, `core-ui.js`, `dashboard.js`, `master.js`, `lelang.js`, `spj-barang.js`, `spj-pekerja.js`, `bast.js`, `rekap-fisik.js`, `impor-kegiatan.js`, `app-bootstrap.js`)

### Opsi A: Cloudflare Pages (Rekomendasi — Gratis, Cepat, HTTPS Otomatis)
1. Masuk ke [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers & Pages** → **Create** → **Pages**.
2. Pilih **Upload assets** (Direct Upload) atau hubungkan ke repositori GitHub.
3. Upload folder yang berisi `index.html`, `config.js`, `css/`, `tabs/`, dan `js/`.
4. Klik **Deploy site** → aplikasi langsung aktif di `https://nama-proyek.pages.dev` (atau domain kustom Anda).

### Opsi B: GitHub Pages
1. Buat repositori baru di GitHub (misal `sipab-desa`).
2. Upload `index.html`, `config.js`, serta folder `css/`, `tabs/`, dan `js/` ke branch `main` (root).
3. Buka **Settings** → **Pages** → Source: **Deploy from a branch** → pilih `main` / `/ (root)` → **Save**.
4. Akses aplikasi di `https://username.github.io/sipab-desa/`.

### Opsi C: Shared Hosting / cPanel
1. Login ke cPanel → **File Manager** → buka folder `public_html` (atau subdomain).
2. Upload `index.html`, `config.js`, serta folder `css/`, `tabs/`, dan `js/`.
3. Akses langsung melalui domain Anda (disarankan menggunakan HTTPS).

---

## Catatan Teknis Keamanan & CORS
- Semua permintaan dari frontend dikirim ke GAS via `POST` dengan `Content-Type: text/plain;charset=utf-8` (CORS *simple request* tanpa preflight `OPTIONS`) dan `redirect: 'follow'`, sehingga bekerja mulus di seluruh browser modern.
- `Code.gs` hanya mengizinkan pemanggilan fungsi backend yang terdaftar di *whitelist* (`allowedHandlers`) dan tetap mempertahankan autentikasi Login + 2FA Google Authenticator serta kontrol peran (RBAC).
- Jika suatu saat Anda masih membuka URL Web App GAS secara langsung (selama `index.html` masih ada di proyek GAS), aplikasi tetap berfungsi normal seperti biasa.
