/**
 * Konfigurasi Frontend SIPAB Desa (Cloudflare Pages / GitHub Pages / Hosting)
 * ============================================================================
 * Tempelkan URL Web App Google Apps Script (berakhiran /exec) pada GAS_API_URL.
 *
 * Langkah Deploy Backend GAS:
 * 1. Buka editor Google Apps Script yang berisi Code.gs
 * 2. Klik "Deploy" -> "New deployment" (atau "Manage deployments" -> Edit -> New version)
 * 3. Pilih jenis: "Web app"
 * 4. Execute as (Jalankan sebagai): Me (Saya)
 * 5. Who has access (Yang memiliki akses): Anyone (Siapa saja)
 * 6. Salin Web app URL (https://script.google.com/macros/s/.../exec) dan tempel di bawah ini.
 */
window.SIPAB_CONFIG = {
  GAS_API_URL: 'https://script.google.com/macros/s/AKfycbyH7jf34jLbqgIcjTWCajVM-6fuRiVwe4MdQKN3hJd3y38Dt3-fINCXBZB_jkPRFVTqew/exec',

  // Jika true: saat GAS_API_URL masih kosong, aplikasi berjalan di Mode Demo (data lokal sementara).
  // Jika false: aplikasi mewajibkan GAS_API_URL terisi sebelum dapat login.
  ENABLE_SANDBOX_FALLBACK: true
};
