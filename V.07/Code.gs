/**
 * SIPAB Desa v3.2 - Google Apps Script Cloud Engine
 * Database: Google Spreadsheet
 * PDF & Dokumen Generator: Google Docs Templates to Google Drive Folder
 */

const SPREADSHEET_ID = '1yXt1HcEiGLTSFhRRTpyABJgny9TSAL2iyeXaqdItIoQ';
const EXTERNAL_KEGIATAN_SPREADSHEET_ID = '1lQtwes4ScNIZWlX8E2Z4YDogfauo6twWzXulJfx8YAU';
const FOLDER_PDF_ID = '1ieAzn3-xEaVGB84_1TlEqNZmLoZ7r0xF';
const FOLDER_KOP_ID = '1i42pUL0q4GIby6IKKiUreiv5_8PEnQOK';

const TEMPLATE_IDS = {
  lelang: '1fpqlzP5w8kyS3lEdvUKad1DDpDlLXGuZOEEGoOGnOk4',
  spj_barang: '1Ouxc0KW5w-fEaxnipQacFdjmMcBa0UbesEDP4rjQgxk',
  spj_pekerja: '1Pb9iAn9rXJ-ijT01yrm-QP5CyZHkuqd-0tVLYBSmhb8',
  bast_barang: '1Y20zfaN68DCz5VOHkXvLOT2Kok0xyQEfl44ebqPyE00',
  bast_pekerja: '14uzxlLDsX_as5RPlGF_nvwHmXQ_6RcO5v9A7O6KllSc',
  bast_gabungan: '1qh_Wrzpu4NEzAGM5Y82YXh84I_rUfmOxCK_bE6fmBgI',
  bast: '1qh_Wrzpu4NEzAGM5Y82YXh84I_rUfmOxCK_bE6fmBgI'
};

function createJsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  // Endpoint health-check untuk uji koneksi dari frontend eksternal (Cloudflare/GitHub/Hosting)
  if (e && e.parameter && e.parameter.action === 'ping') {
    return createJsonResponse({
      ok: true,
      status: 'SIPAB Desa GAS Backend API Online',
      version: '3.2',
      timestamp: new Date().toISOString()
    });
  }

  // Backward-compatible: jika file index.html masih ada di proyek GAS, tetap bisa diakses langsung
  try {
    return HtmlService.createTemplateFromFile('index')
        .evaluate()
        .setTitle('SIPAB Desa - Cloud Portal SPJ & Pengadaan')
        .addMetaTag('viewport', 'width=device-width, initial-scale=1')
        .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  } catch (err) {
    return createJsonResponse({
      ok: true,
      status: 'SIPAB Desa GAS Backend API Online (Headless Mode)',
      message: 'Backend API siap menerima permintaan POST JSON dari frontend eksternal.',
      version: '3.2'
    });
  }
}

/**
 * REST JSON-RPC Gateway untuk Frontend Eksternal (Cloudflare Pages / GitHub Pages / Hosting)
 * Frontend mengirim POST dengan Content-Type: text/plain;charset=utf-8 (CORS simple request)
 * Body JSON: { "action": "<namaFungsi>", "args": [ ... ] }
 */
function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return createJsonResponse({ ok: false, error: 'Payload kosong. Kirim JSON { action, args }.' });
    }

    const body = JSON.parse(e.postData.contents);
    const action = body && body.action ? String(body.action).trim() : '';
    const args = Array.isArray(body && body.args) ? body.args : [];

    const allowedHandlers = {
      ping: function () {
        return { status: 'SIPAB Desa GAS Backend API Online', version: '3.2', timestamp: new Date().toISOString() };
      },
      getAvailableYears: getAvailableYears,
      setActiveYear: setActiveYear,
      loginUser: loginUser,
      verifyLoginTOTP: verifyLoginTOTP,
      getAllData: getAllData,
      uploadKopSurat: uploadKopSurat,
      saveItem: saveItem,
      resetUser2FA: resetUser2FA,
      deleteItem: deleteItem,
      generatePDF: generatePDF,
      generateExcelRekap: generateExcelRekap,
      fetchExternalKegiatanSheet: fetchExternalKegiatanSheet,
      importExternalKegiatanBatch: importExternalKegiatanBatch,
      rapikanDanBersihkanDrivePdf: rapikanDanBersihkanDrivePdf,
      getPdfSalinanBase64: getPdfSalinanBase64
    };

    const handler = allowedHandlers[action];
    if (typeof handler !== 'function') {
      return createJsonResponse({ ok: false, error: 'Action API tidak dikenali atau tidak diizinkan: ' + action });
    }

    const result = handler.apply(null, args);
    return createJsonResponse({ ok: true, data: result });
  } catch (err) {
    return createJsonResponse({
      ok: false,
      error: (err && err.message) ? err.message : String(err)
    });
  }
}

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

function getDatabase() {
  try {
    return SpreadsheetApp.openById(SPREADSHEET_ID);
  } catch(e) {
    try {
      return SpreadsheetApp.getActiveSpreadsheet();
    } catch(err) {
      throw new Error("Gagal membuka Spreadsheet. Pastikan ID Spreadsheet benar.");
    }
  }
}

/**
 * Helper Kehadiran Pekerja: mendukung hadir penuh (1 / true), setengah hari (0.5), dan absen (0 / false)
 */
function getAttendanceValue(v) {
  if (v === true) return 1;
  if (v === false || v === null || v === undefined || v === '') return 0;
  const n = Number(v);
  if (isNaN(n) || n <= 0) return 0;
  return Math.round(n * 100) / 100;
}

function sumWorkerAttendance(kehadiranArr, fallbackHadir) {
  if (Array.isArray(kehadiranArr)) {
    const total = kehadiranArr.reduce((acc, v) => acc + getAttendanceValue(v), 0);
    return Math.round(total * 100) / 100;
  }
  const fb = Number(fallbackHadir);
  return isNaN(fb) ? 0 : Math.round(fb * 100) / 100;
}

function formatHokDisplay(val) {
  const num = Math.round((Number(val) || 0) * 100) / 100;
  return String(num).replace('.', ',');
}

function classifyWorkerRole(roleStr) {
  const r = String(roleStr || '').trim().toLowerCase();
  if (!r || r.includes('pekerja') || r.includes('laden') || r.includes('pembantu') || r.includes('kuli')) {
    return 'pekerja';
  }
  return 'tukang';
}

/**
 * Membaca daftar sheet, header, dan baris data dari Spreadsheet eksternal (Siskeudes)
 * untuk fitur Impor Master Data Kegiatan dengan dukungan penuh Multi-Tahun Anggaran.
 */
function fetchExternalKegiatanSheet(spreadsheetId, sheetName, requestedYear) {
  try {
    const targetId = (spreadsheetId && String(spreadsheetId).trim()) || EXTERNAL_KEGIATAN_SPREADSHEET_ID;
    const extSs = SpreadsheetApp.openById(targetId);
    const allSheets = extSs.getSheets();
    if (!allSheets || allSheets.length === 0) {
      return { success: false, message: 'Spreadsheet sumber tidak memiliki sheet.' };
    }

    const sheetNames = allSheets.map(s => s.getName());
    const findSheetCI = (name) => {
      const target = String(name || '').trim().toLowerCase();
      return allSheets.find(s => s.getName().trim().toLowerCase() === target) || null;
    };

    // 1. Deteksi Tahun Aktif & Daftar Tahun dari Siskeudes (prioritas: daftar_tahun aktif -> profil_desa -> tab kegiatan_YYYY)
    let siskeudesActiveYear = '';
    const yearsMap = {};

    const daftarTahunSheet = findSheetCI('daftar_tahun');
    if (daftarTahunSheet && daftarTahunSheet.getLastRow() > 1) {
      const dtCols = Math.min(daftarTahunSheet.getLastColumn(), 5);
      const dtVals = daftarTahunSheet.getRange(1, 1, Math.min(daftarTahunSheet.getLastRow(), 100), dtCols).getValues();
      for (let i = 1; i < dtVals.length; i++) {
        const tMatch = String(dtVals[i][0] || '').trim().match(/^(\d{4})/);
        if (!tMatch) continue;
        const yr = tMatch[1];
        const st = String(dtVals[i][1] || 'arsip').trim().toLowerCase();
        if (st === 'aktif' && !siskeudesActiveYear) siskeudesActiveYear = yr;
        yearsMap[yr] = {
          tahun: yr,
          status: st === 'aktif' ? 'aktif' : 'arsip',
          sheetName: ''
        };
      }
    }

    if (!siskeudesActiveYear) {
      const profilSheet = findSheetCI('profil_desa');
      if (profilSheet && profilSheet.getLastRow() > 1 && profilSheet.getLastColumn() >= 2) {
        const pVals = profilSheet.getRange(1, 1, Math.min(profilSheet.getLastRow(), 100), 2).getValues();
        for (let i = 1; i < pVals.length; i++) {
          if (String(pVals[i][0] || '').trim().toLowerCase() === 'tahun_anggaran') {
            const m = String(pVals[i][1] || '').trim().match(/^(\d{4})/);
            if (m) {
              siskeudesActiveYear = m[1];
              break;
            }
          }
        }
      }
    }

    const exactKegiatanSheet = findSheetCI('kegiatan');
    if (siskeudesActiveYear && !yearsMap[siskeudesActiveYear]) {
      yearsMap[siskeudesActiveYear] = {
        tahun: siskeudesActiveYear,
        status: 'aktif',
        sheetName: ''
      };
    }

    // Deteksi juga tab arsip kegiatan_YYYY secara otomatis
    allSheets.forEach(s => {
      const m = s.getName().trim().match(/^kegiatan_(\d{4})$/i);
      if (m) {
        const yr = m[1];
        if (!yearsMap[yr]) {
          yearsMap[yr] = {
            tahun: yr,
            status: yr === siskeudesActiveYear ? 'aktif' : 'arsip',
            sheetName: s.getName()
          };
        }
      }
    });

    // Deteksi apakah sheet 'kegiatan' utama sudah memakai pola baru 1 kolom 'tahun'
    let kegiatanHasTahunCol = false;
    if (exactKegiatanSheet && exactKegiatanSheet.getLastRow() >= 1 && exactKegiatanSheet.getLastColumn() >= 1) {
      const kHdrs = exactKegiatanSheet.getRange(1, 1, 1, exactKegiatanSheet.getLastColumn()).getValues()[0]
        .map(h => String(h || '').trim().toLowerCase());
      const kThnIdx = kHdrs.indexOf('tahun');
      if (kThnIdx !== -1) {
        kegiatanHasTahunCol = true;
        if (exactKegiatanSheet.getLastRow() > 1) {
          const kThnVals = exactKegiatanSheet.getRange(2, kThnIdx + 1, Math.min(exactKegiatanSheet.getLastRow() - 1, 2000), 1).getValues();
          kThnVals.forEach(r => {
            const yr = String(r[0] || '').trim();
            if (/^\d{4}$/.test(yr) && !yearsMap[yr]) {
              yearsMap[yr] = {
                tahun: yr,
                status: yr === siskeudesActiveYear ? 'aktif' : 'arsip',
                sheetName: exactKegiatanSheet.getName()
              };
            }
          });
        }
      }
    }

    // Petakan nama sheet sumber untuk masing-masing tahun (mendukung 1 kolom 'tahun' & fallback legacy kegiatan_YYYY)
    const availableYears = Object.keys(yearsMap)
      .sort((a, b) => Number(b) - Number(a))
      .map(yr => {
        const isAct = siskeudesActiveYear ? (yr === siskeudesActiveYear) : (yearsMap[yr].status === 'aktif');
        const archSheet = findSheetCI('kegiatan_' + yr);
        const resolvedSheet = kegiatanHasTahunCol && exactKegiatanSheet
          ? exactKegiatanSheet.getName()
          : (isAct
            ? (exactKegiatanSheet ? exactKegiatanSheet.getName() : (archSheet ? archSheet.getName() : ''))
            : (archSheet ? archSheet.getName() : ''));
        return {
          tahun: yr,
          status: isAct ? 'aktif' : 'arsip',
          sheetName: resolvedSheet
        };
      })
      .filter(item => item.sheetName !== '');

    // 2. Tentukan sheet target berdasarkan sheetName eksplisit atau requestedYear
    const cleanReqYear = (requestedYear !== undefined && requestedYear !== null)
      ? String(requestedYear).trim()
      : '';
    let targetSheet = null;
    let selectedYear = siskeudesActiveYear || '';
    let requestedYearNotFound = false;

    if (sheetName && sheetNames.indexOf(sheetName) !== -1) {
      targetSheet = extSs.getSheetByName(sheetName);
      const archMatch = sheetName.trim().match(/^kegiatan_(\d{4})$/i);
      if (archMatch) {
        selectedYear = archMatch[1];
      } else if (sheetName.trim().toLowerCase() === 'kegiatan') {
        selectedYear = /^\d{4}$/.test(cleanReqYear) ? cleanReqYear : (siskeudesActiveYear || selectedYear);
      }
    } else if (/^\d{4}$/.test(cleanReqYear)) {
      if (kegiatanHasTahunCol && exactKegiatanSheet) {
        targetSheet = exactKegiatanSheet;
        selectedYear = cleanReqYear;
        if (!yearsMap[cleanReqYear]) requestedYearNotFound = true;
      } else if (siskeudesActiveYear && cleanReqYear === siskeudesActiveYear && exactKegiatanSheet) {
        targetSheet = exactKegiatanSheet;
        selectedYear = cleanReqYear;
      } else {
        const archForReq = findSheetCI('kegiatan_' + cleanReqYear);
        if (archForReq) {
          targetSheet = archForReq;
          selectedYear = cleanReqYear;
        } else if (!siskeudesActiveYear && exactKegiatanSheet) {
          targetSheet = exactKegiatanSheet;
          selectedYear = cleanReqYear;
        } else {
          // Tahun yang diminta belum ada di Siskeudes -> fallback ke tab aktif Siskeudes & beri tanda
          requestedYearNotFound = true;
          targetSheet = exactKegiatanSheet ||
            allSheets.find(s => /^kegiatan/i.test(s.getName())) ||
            allSheets.find(s => /kegiatan|apbdes|rab|proyek/i.test(s.getName())) ||
            allSheets[0];
          selectedYear = siskeudesActiveYear || '';
        }
      }
    } else {
      // Default: selalu prioritaskan tab utama 'kegiatan' (exact match), hindari 'anggaran_masuk'
      targetSheet = exactKegiatanSheet ||
        allSheets.find(s => /^kegiatan/i.test(s.getName())) ||
        allSheets.find(s => /kegiatan|apbdes|rab|proyek/i.test(s.getName())) ||
        allSheets[0];
      selectedYear = siskeudesActiveYear || '';
    }

    const lastRow = targetSheet.getLastRow();
    const lastCol = targetSheet.getLastColumn();
    if (lastRow < 1 || lastCol < 1) {
      return {
        success: true,
        spreadsheetTitle: extSs.getName(),
        spreadsheetId: targetId,
        sheets: sheetNames,
        activeSheet: targetSheet.getName(),
        siskeudesActiveYear: siskeudesActiveYear,
        selectedYear: selectedYear,
        availableYears: availableYears,
        requestedYearNotFound: requestedYearNotFound,
        headerRowIndex: 1,
        headers: [],
        rows: []
      };
    }

    const maxRows = Math.min(lastRow, 2000);
    const rawValues = targetSheet.getRange(1, 1, maxRows, lastCol).getValues();

    // Deteksi baris header secara otomatis pada 15 baris pertama
    const headerKeywords = /nama|kegiatan|uraian|pekerjaan|program|pagu|anggaran|jumlah|nilai|biaya|total|sumber|dana|pelaksana|pka|tahun|kode|bidang|rekening/i;
    let bestHeaderIdx = 0;
    let bestScore = -1;
    const scanLimit = Math.min(rawValues.length, 15);
    for (let r = 0; r < scanLimit; r++) {
      let score = 0;
      let nonEmptyText = 0;
      for (let c = 0; c < rawValues[r].length; c++) {
        const cell = rawValues[r][c];
        if (cell !== '' && cell !== null && cell !== undefined) {
          const str = String(cell).trim();
          if (str.length > 0 && isNaN(Number(str))) nonEmptyText++;
          if (headerKeywords.test(str)) score += 3;
        }
      }
      if (nonEmptyText >= 2 && score > bestScore) {
        bestScore = score;
        bestHeaderIdx = r;
      }
    }

    // Jika tidak ada keyword yang cocok, pilih baris pertama yang memiliki minimal 2 teks
    if (bestScore <= 0) {
      for (let r = 0; r < scanLimit; r++) {
        let nonEmpty = 0;
        for (let c = 0; c < rawValues[r].length; c++) {
          if (String(rawValues[r][c] || '').trim() !== '') nonEmpty++;
        }
        if (nonEmpty >= 2) {
          bestHeaderIdx = r;
          break;
        }
      }
    }

    const colLetter = (idx) => {
      let s = '';
      let n = idx + 1;
      while (n > 0) {
        let rem = (n - 1) % 26;
        s = String.fromCharCode(65 + rem) + s;
        n = Math.floor((n - 1) / 26);
      }
      return s;
    };

    const rawHeaders = rawValues[bestHeaderIdx] || [];
    const headers = rawHeaders.map((h, idx) => {
      const txt = String(h || '').trim();
      return txt !== '' ? txt : ('Kolom ' + colLetter(idx));
    });

    // Filter baris berdasarkan kolom 'tahun' bila sheet memakai pola 1 sheet multi-tahun
    const tahunColIdx = headers.findIndex(h => String(h || '').trim().toLowerCase() === 'tahun');
    const shouldFilterByYear = tahunColIdx !== -1 && /^\d{4}$/.test(selectedYear) && !requestedYearNotFound;

    const dataRows = [];
    for (let r = bestHeaderIdx + 1; r < rawValues.length; r++) {
      const row = rawValues[r];
      if (shouldFilterByYear) {
        const rowYr = String(row[tahunColIdx] || siskeudesActiveYear || '').trim();
        if (rowYr && rowYr !== selectedYear) continue;
      }
      let hasValue = false;
      const cleanRow = row.map(cell => {
        if (cell instanceof Date) {
          hasValue = true;
          const y = cell.getFullYear();
          const m = String(cell.getMonth() + 1).padStart(2, '0');
          const d = String(cell.getDate()).padStart(2, '0');
          return y + '-' + m + '-' + d;
        }
        if (cell !== '' && cell !== null && cell !== undefined) {
          if (String(cell).trim() !== '') hasValue = true;
          return cell;
        }
        return '';
      });
      if (hasValue) dataRows.push(cleanRow);
    }

    // Baca juga peta Nama PKA / Pelaksana dari sheet PKA/Pelaksana di Spreadsheet sumber (jika ada)
    const pkaMap = {};
    try {
      const pkaSheets = allSheets.filter(s => /pka|pelaksana|perangkat|kasi|kaur/i.test(s.getName()));
      pkaSheets.forEach(ps => {
        const pRows = ps.getLastRow();
        const pCols = ps.getLastColumn();
        if (pRows < 2 || pCols < 2) return;
        const pVals = ps.getRange(1, 1, Math.min(pRows, 500), pCols).getValues();
        let hIdx = 0;
        let idCol = -1;
        let kodeCol = -1;
        let namaCol = -1;
        let jabCol = -1;

        for (let r = 0; r < Math.min(pVals.length, 10); r++) {
          const rowLower = pVals[r].map(c => String(c || '').trim().toLowerCase());
          const foundNama = rowLower.findIndex(h => /nama/.test(h) && !/kode|id/.test(h));
          const foundId = rowLower.findIndex(h => /^id$|id_pka|id_pelaksana|pka_id/.test(h));
          const foundKode = rowLower.findIndex(h => /kode|kd/.test(h));
          const foundJab = rowLower.findIndex(h => /jabatan|bidang|posisi/.test(h));
          if (foundNama !== -1 && (foundId !== -1 || foundKode !== -1)) {
            hIdx = r;
            namaCol = foundNama;
            idCol = foundId;
            kodeCol = foundKode;
            jabCol = foundJab;
            break;
          }
        }

        // Fallback jika header tidak standar: kolom 0 = id/kode, kolom 1 = nama
        if (namaCol === -1) {
          idCol = 0;
          namaCol = 1;
          jabCol = pCols > 2 ? 2 : -1;
        }

        const normKey = (s) => String(s || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '').replace(/([a-z]+)0+(\d+)/g, '$1$2');
        for (let r = hIdx + 1; r < pVals.length; r++) {
          const row = pVals[r];
          const nama = namaCol >= 0 ? String(row[namaCol] || '').trim() : '';
          if (!nama) continue;
          const idVal = idCol >= 0 ? String(row[idCol] || '').trim() : '';
          const kodeVal = kodeCol >= 0 ? String(row[kodeCol] || '').trim() : '';
          const jabVal = jabCol >= 0 ? String(row[jabCol] || '').trim() : '';
          const info = { id: idVal || kodeVal, kode: kodeVal || idVal, nama: nama, jabatan: jabVal };
          [idVal, kodeVal].forEach(k => {
            if (!k) return;
            pkaMap[k.toLowerCase()] = info;
            const nk = normKey(k);
            if (nk) pkaMap[nk] = info;
          });
        }
      });
    } catch (pkaErr) {
      // Abaikan jika tidak ada sheet PKA terpisah
    }

    return {
      success: true,
      spreadsheetTitle: extSs.getName(),
      spreadsheetId: targetId,
      sheets: sheetNames,
      activeSheet: targetSheet.getName(),
      siskeudesActiveYear: siskeudesActiveYear,
      selectedYear: selectedYear,
      availableYears: availableYears,
      requestedYearNotFound: requestedYearNotFound,
      headerRowIndex: bestHeaderIdx + 1,
      headers: headers,
      rows: dataRows,
      pkaMap: pkaMap
    };
  } catch (err) {
    return {
      success: false,
      message: 'Gagal membaca Spreadsheet eksternal: ' + ((err && err.message) ? err.message : String(err)) + '. Pastikan akun Google pemilik GAS memiliki akses baca ke Spreadsheet tersebut.'
    };
  }
}

/**
 * Menyimpan banyak Data Kegiatan hasil impor Spreadsheet sekaligus ke sheet 'kegiatan'.
 */
function importExternalKegiatanBatch(items, userRole) {
  try {
    if (userRole) {
      const r = userRole.toString().toLowerCase();
      if (r.includes('kepala') || r.includes('kades')) {
        return { success: false, message: 'Akses ditolak: Kepala Desa hanya memiliki hak akses melihat data (read-only).' };
      }
    }
    if (!Array.isArray(items) || items.length === 0) {
      return { success: false, message: 'Tidak ada data kegiatan yang dipilih untuk ditambahkan.' };
    }

    const ss = getDatabase();
    const headers = ['id', 'kode', 'nama', 'pagu', 'sumber', 'pelaksanaId', 'tahun', 'isFisik', 'lokasi', 'paguMaterial', 'paguHok', 'rencanaP', 'rencanaL', 'rencanaT', 'rencanaUnit', 'realisasiP', 'realisasiL', 'realisasiT', 'realisasiUnit', 'statusPelaksanaan'];
    const sheet = getOrCreateSheet(ss, 'kegiatan', headers);
    const existingList = getSheetDataAsJson('kegiatan', headers);

    // Cari nomor urut KEG-XX tertinggi
    let maxSeq = 0;
    const existingKeys = new Set();
    existingList.forEach(k => {
      const nm = String(k.nama || '').trim().toLowerCase();
      const th = String(k.tahun || '').trim();
      if (nm) existingKeys.add(nm + '||' + th);
      const m = String(k.kode || '').match(/KEG-(\d+)/i);
      if (m) {
        const num = parseInt(m[1], 10);
        if (!isNaN(num) && num > maxSeq) maxSeq = num;
      }
    });

    const lastCol = sheet.getLastColumn();
    const sheetHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
    const rowsToAppend = [];
    let skipped = 0;
    const nowTs = Date.now();

    for (let i = 0; i < items.length; i++) {
      const it = items[i] || {};
      const nama = String(it.nama || '').trim();
      const pagu = Number(it.pagu) || 0;
      const sumber = String(it.sumber || 'DDS (Dana Desa)').trim();
      const pelaksanaId = String(it.pelaksanaId || '').trim();
      const tahun = Number(it.tahun) || new Date().getFullYear();

      if (!nama) {
        skipped++;
        continue;
      }

      if (isYearLocked(ss, tahun)) {
        return { success: false, message: 'Tahun Anggaran ' + tahun + ' berstatus TERKUNCI sehingga tidak dapat menambahkan kegiatan.' };
      }

      const dupKey = nama.toLowerCase() + '||' + String(tahun);
      if (existingKeys.has(dupKey)) {
        skipped++;
        continue;
      }
      existingKeys.add(dupKey);

      const rawKode = String(it.kode || '').trim();
      let kode = rawKode;
      if (!kode || kode === '-') {
        maxSeq++;
        kode = 'KEG-' + String(maxSeq).padStart(2, '0');
      }
      const newObj = {
        id: 'keg-' + nowTs + '-' + i,
        kode: kode,
        nama: nama,
        pagu: pagu,
        sumber: sumber,
        pelaksanaId: pelaksanaId,
        tahun: tahun,
        statusPelaksanaan: 'Aktif'
      };

      const rowArr = sheetHeaders.map(h => (newObj[h] !== undefined && newObj[h] !== null ? newObj[h] : ''));
      rowsToAppend.push(rowArr);
    }

    if (rowsToAppend.length > 0) {
      const startRow = sheet.getLastRow() + 1;
      // Paksa kolom 'kode' menjadi Plain Text ('@') sebelum setValues agar kode seperti 02.03.10 tidak otomatis diubah jadi tanggal (2010-03-02) oleh Google Sheets
      const kodeColIdx = sheetHeaders.indexOf('kode');
      if (kodeColIdx !== -1) {
        sheet.getRange(startRow, kodeColIdx + 1, rowsToAppend.length, 1).setNumberFormat('@');
      }
      sheet.getRange(startRow, 1, rowsToAppend.length, sheetHeaders.length).setValues(rowsToAppend);
    }

    return {
      success: true,
      added: rowsToAppend.length,
      skipped: skipped
    };
  } catch (err) {
    return {
      success: false,
      message: 'Gagal mengimpor data kegiatan: ' + ((err && err.message) ? err.message : String(err))
    };
  }
}

function getOrCreateSheet(ss, name, headers) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length)
         .setFontWeight('bold')
         .setBackground('#17a2b8')
         .setFontColor('#ffffff');
  } else {
    const lastCol = sheet.getLastColumn();
    if (lastCol > 0) {
      const existingHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
      headers.forEach(h => {
        if (existingHeaders.indexOf(h) === -1) {
          const nextCol = sheet.getLastColumn() + 1;
          sheet.getRange(1, nextCol)
               .setValue(h)
               .setFontWeight('bold')
               .setBackground('#17a2b8')
               .setFontColor('#ffffff');
        }
      });
    }
  }
  return sheet;
}

function getSheetDataAsJson(sheetName, headers) {
  const ss = getDatabase();
  const sheet = getOrCreateSheet(ss, sheetName, headers);
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];

  const lastCol = sheet.getLastColumn();
  if (lastCol <= 0) return [];
  const sheetHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  const values = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();

  return values.map(row => {
    let obj = {};
    sheetHeaders.forEach((h, i) => {
      if (!h || h === '') return; // skip empty headers
      let val = row[i];
      
      if (val instanceof Date) {
        try {
          if (val.getFullYear() === 1899 || val.getFullYear() === 1900) {
            let hours = String(val.getHours()).padStart(2, '0');
            let minutes = String(val.getMinutes()).padStart(2, '0');
            val = `${hours}:${minutes}`;
          } else {
            let year = val.getFullYear();
            let month = String(val.getMonth() + 1).padStart(2, '0');
            let date = String(val.getDate()).padStart(2, '0');
            val = `${year}-${month}-${date}`;
          }
        } catch(err) {
          val = val.toString();
        }
      }
      
      if (typeof val === 'string' && (val.startsWith('[') || val.startsWith('{'))) {
        try {
          val = JSON.parse(val);
        } catch(e) {}
      }
      obj[h] = val;
    });

    // Normalisasi data workers lama agar terbaca di skema baru
    if (sheetName === 'workers') {
      if (!obj.proyek && obj.kegiatan) obj.proyek = obj.kegiatan;
      if (!obj.details && obj.pekerjaList) obj.details = obj.pekerjaList;
      if (!obj.siklus && obj.cycles) obj.siklus = obj.cycles;
      if (!obj.net && obj.totalUpah) obj.net = obj.totalUpah;
      if (!obj.kotor && obj.totalUpah) obj.kotor = obj.totalUpah;
    }

    return obj;
  });
}

function getAllData(selectedYear) {
  const ss = getDatabase();
  initUsersSheet(ss);
  initTahunAnggaranSheet(ss);

  const schemas = {
    pejabat: ['id', 'kode', 'nama', 'jabatan'],
    pelaksana: ['id', 'kode', 'nama', 'jabatan', 'noSk', 'tglSk'],
    tpk: ['id', 'kode', 'nama', 'ketua', 'sekretaris', 'anggota', 'noSk', 'tglSk'],
    kegiatan: ['id', 'kode', 'nama', 'pagu', 'sumber', 'pelaksanaId', 'tahun', 'isFisik', 'lokasi', 'paguMaterial', 'paguHok', 'rencanaP', 'rencanaL', 'rencanaT', 'rencanaUnit', 'realisasiP', 'realisasiL', 'realisasiT', 'realisasiUnit', 'statusPelaksanaan'],
    supplier: ['id', 'kode', 'nama', 'pemilik', 'alamatLengkap', 'alamatSingkat', 'hp', 'bank', 'namaRek', 'noRek', 'kopSurat'],
    barang: ['id', 'kode', 'supplierId', 'nama', 'satuan', 'harga'],
    auctions: ['id', 'no', 'noBa', 'tanggal', 'tglDeadline', 'tglSah', 'nama', 'tpk', 'infoPagu', 'items', 'suppliers', 'pemenang', 'kontrak', 'pengirimanPemenang', 'pdfUrl'],
    procurements: ['id', 'no', 'kegiatanId', 'kegiatan', 'penyediaId', 'penyedia', 'items', 'total', 'tglPesan', 'tglBAPeriksa', 'jamPeriksa', 'tglBATerima', 'tglMohon', 'tglLaporan', 'tglCair', 'tanggal', 'pdfUrl'],
    workers: ['id', 'no', 'proyek', 'nama', 'qty', 'tarif', 'hari', 'kotor', 'pajakPersen', 'pajakNilai', 'net', 'pdfUrl', 'tglMulai', 'tglBayar', 'siklus', 'details'],
    basts: ['id', 'no', 'tanggal', 'pihak1', 'jabatan1', 'pihak2', 'jabatan2', 'uraian', 'pdfUrl', 'kegiatanId', 'kegiatan', 'jenis'],
    users: ['id', 'username', 'password', 'nama', 'role', 'status', 'totpSecret', 'totpEnabled'],
    tahun_anggaran: ['id', 'tahun', 'keterangan', 'status']
  };

  let data = {};
  for (let key in schemas) {
    try {
      data[key] = getSheetDataAsJson(key, schemas[key]);
    } catch (e) {
      data[key] = [];
    }
  }

  // Jangan kirim totpSecret ke browser; kirim status aktif/tidaknya saja
  if (data.users && Array.isArray(data.users)) {
    data.users = data.users.map(u => {
      const hasSecret = !!(u.totpSecret && u.totpSecret.toString().trim() !== '');
      const isEnabled = (u.totpEnabled === true || String(u.totpEnabled).toLowerCase() === 'true' || String(u.totpEnabled).toLowerCase() === 'aktif');
      return {
        id: u.id,
        username: u.username,
        password: u.password,
        nama: u.nama,
        role: u.role,
        status: u.status,
        totpEnabled: hasSecret && isEnabled
      };
    });
  }

  // Hitung jumlah kegiatan per tahun sebelum difilter
  const kegiatanCountByYear = {};
  (data.kegiatan || []).forEach(k => {
    const ky = Number(k.tahun);
    if (ky >= 2000 && ky <= 2100) {
      kegiatanCountByYear[ky] = (kegiatanCountByYear[ky] || 0) + 1;
    }
  });
  data.kegiatanCountByYear = kegiatanCountByYear;

  // Himpun daftar tahun anggaran secara dinamis dari Master Tahun Anggaran & data kegiatan
  data.availableYears = collectAvailableYears(data.tahun_anggaran, data.kegiatan);
  data.lockedYears = (data.tahun_anggaran || [])
    .filter(t => String(t.status || '').toLowerCase() === 'terkunci')
    .map(t => Number(t.tahun))
    .filter(y => !isNaN(y));

  // Urutkan daftar Master Tahun Anggaran
  data.tahun_anggaran = (data.tahun_anggaran || []).sort((a, b) => Number(a.tahun) - Number(b.tahun));

  // Jika parameter selectedYear diberikan (dan bukan 'all'), filter seluruh data terkait
  if (selectedYear && selectedYear !== 'all') {
    const yr = Number(selectedYear);
    data.activeYear = yr;

    const targetKegiatanNames = new Set();
    const targetKegiatanIds = new Set();

    data.kegiatan = (data.kegiatan || []).filter(k => {
      const match = Number(k.tahun) === yr;
      if (match) {
        if (k.nama) targetKegiatanNames.add(k.nama.trim().toLowerCase());
        if (k.id) targetKegiatanIds.add(k.id.toString());
      }
      return match;
    });

    data.auctions = (data.auctions || []).filter(a => {
      if (a.nama && targetKegiatanNames.has(a.nama.trim().toLowerCase())) return true;
      if (a.infoPagu && a.infoPagu.startsWith(String(yr))) return true;
      let d = a.tanggal || a.tglSah;
      if (d) {
        let py = new Date(d).getFullYear();
        if (py === yr) return true;
      }
      return false;
    });

    data.procurements = (data.procurements || []).filter(p => {
      if (p.kegiatanId && targetKegiatanIds.has(p.kegiatanId.toString())) return true;
      if (p.kegiatan && targetKegiatanNames.has(p.kegiatan.trim().toLowerCase())) return true;
      let d = p.tglCair || p.tglPesan || p.tanggal;
      if (d) {
        let py = new Date(d).getFullYear();
        if (py === yr) return true;
      }
      return false;
    });

    data.workers = (data.workers || []).filter(w => {
      if (w.proyek && targetKegiatanNames.has(w.proyek.trim().toLowerCase())) return true;
      let d = w.tglBayar || w.tglMulai;
      if (d) {
        let py = new Date(d).getFullYear();
        if (py === yr) return true;
      }
      return false;
    });

    data.basts = (data.basts || []).filter(b => {
      if (b.kegiatanId && targetKegiatanIds.has(b.kegiatanId.toString())) return true;
      if (b.kegiatan && targetKegiatanNames.has(b.kegiatan.trim().toLowerCase())) return true;
      let d = b.tanggal;
      if (d) {
        let py = new Date(d).getFullYear();
        if (py === yr) return true;
      }
      return false;
    });
  }

  return data;
}

function saveItem(sheetName, headers, item, userRole) {
  if (userRole) {
    const r = userRole.toString().toLowerCase();
    if (r.includes('kepala') || r.includes('kades')) {
      return { success: false, message: 'Akses ditolak: Kepala Desa hanya memiliki hak akses melihat data (read-only).' };
    }
  }
  if (!item || item.id === undefined || item.id === null || item.id === '') {
    return { success: false, message: 'Data tidak valid: ID objek wajib diisi.' };
  }
  const ss = getDatabase();

  // Validasi khusus Master Tahun Anggaran (Khusus Admin & Cegah Duplikat)
  if (sheetName === 'tahun_anggaran') {
    const r = (userRole || '').toString().toLowerCase();
    const isAdmin = r.includes('admin') || r.includes('kaur keuangan');
    if (userRole && !isAdmin) {
      return { success: false, message: 'Akses ditolak: Hanya Admin / Kaur Keuangan yang dapat mengelola Master Tahun Anggaran.' };
    }
    const yrNum = Number(item.tahun);
    if (!yrNum || yrNum < 2000 || yrNum > 2100) {
      return { success: false, message: 'Tahun anggaran tidak valid. Masukkan 4 digit tahun (contoh: 2027).' };
    }
    item.tahun = yrNum;
    const existingYears = getSheetDataAsJson('tahun_anggaran', ['id', 'tahun', 'keterangan', 'status']);
    const duplicate = existingYears.find(x => Number(x.tahun) === yrNum && String(x.id) !== String(item.id));
    if (duplicate) {
      return { success: false, message: 'Tahun Anggaran ' + yrNum + ' sudah terdaftar!' };
    }
  }

  // Proteksi Kunci Tahun (Arsip/Tutup Buku) untuk data transaksi & kegiatan
  const yearBoundSheets = ['kegiatan', 'auctions', 'procurements', 'workers', 'basts'];
  if (yearBoundSheets.indexOf(sheetName) !== -1) {
    const itemYr = extractYearFromItem(sheetName, item);
    if (itemYr && isYearLocked(ss, itemYr)) {
      return { success: false, message: 'Tahun Anggaran ' + itemYr + ' sedang DIKUNCI (Arsip/Tutup Buku). Buka kunci terlebih dahulu di Master Tahun Anggaran.' };
    }
  }

  const sheet = getOrCreateSheet(ss, sheetName, headers);
  const lastCol = sheet.getLastColumn();
  const sheetHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  const lastRow = sheet.getLastRow();
  
  let matchRowIndex = -1;
  if (lastRow > 1) {
    const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues().map(r => r[0].toString());
    const matchIndex = ids.indexOf(item.id.toString());
    if (matchIndex !== -1) {
      matchRowIndex = matchIndex + 2;
    }
  }

  // Jika item dikirim dari klien menggunakan skema baru, 
  // pastikan jika sheet bertipe 'workers' dan masih menggunakan kolom lama, kita isi juga properti kolom lama
  if (sheetName === 'workers') {
    if (item.kegiatan === undefined) item.kegiatan = item.proyek;
    if (item.pekerjaList === undefined) item.pekerjaList = item.details;
    if (item.cycles === undefined) item.cycles = item.siklus;
    if (item.totalUpah === undefined) item.totalUpah = item.net;
  }

  // Jika menyimpan data pengguna, pastikan password dienkripsi SHA-256
  if (sheetName === 'users' && item.password) {
    const passStr = item.password.toString().trim();
    if (!/^[a-f0-9]{64}$/i.test(passStr)) {
      item.password = hashPassword(passStr);
    }
  }

  // Bentuk array data berdasarkan urutan header aktual di sheet
  let rowData = sheetHeaders.map(h => {
    let val = item[h];
    if (typeof val === 'object' && val !== null) {
      return JSON.stringify(val);
    }
    return val === undefined ? '' : val;
  });

  const kodeColIdx = sheetHeaders.indexOf('kode');

  if (matchRowIndex !== -1) {
    const existingRange = sheet.getRange(matchRowIndex, 1, 1, lastCol);
    const existingValues = existingRange.getValues()[0];
    
    let updatedRowData = rowData.map((val, i) => {
      if ((val === undefined || val === '') && existingValues[i] !== '') {
        return existingValues[i];
      }
      return val;
    });
    
    if (kodeColIdx !== -1) {
      sheet.getRange(matchRowIndex, kodeColIdx + 1).setNumberFormat('@');
    }
    existingRange.setValues([updatedRowData]);
    return { success: true, action: 'update' };
  } else {
    const newRowIdx = sheet.getLastRow() + 1;
    if (kodeColIdx !== -1) {
      sheet.getRange(newRowIdx, kodeColIdx + 1).setNumberFormat('@');
    }
    sheet.getRange(newRowIdx, 1, 1, lastCol).setValues([rowData]);
    return { success: true, action: 'create' };
  }
}

function deleteItem(sheetName, id, userRole) {
  if (!id) return { success: false, message: 'ID data tidak valid atau kosong.' };
  if (userRole) {
    const r = userRole.toString().toLowerCase();
    const isAdmin = r.includes('admin') || r.includes('kaur keuangan');
    if (!isAdmin) {
      return { success: false, message: 'Akses ditolak: Hanya Admin / Kaur Keuangan yang memiliki wewenang menghapus data.' };
    }
  }

  const ss = getDatabase();
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet) return { success: false, message: 'Sheet tidak ditemukan.' };

  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return { success: false, message: 'Data kosong.' };

  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  const idColIndex = headers.indexOf('id');
  const pdfColIndex = headers.indexOf('pdfUrl');

  if (idColIndex === -1) return { success: false, message: 'Kolom ID tidak ditemukan.' };

  const ids = sheet.getRange(2, idColIndex + 1, lastRow - 1, 1).getValues().map(r => r[0].toString());
  const matchIndex = ids.indexOf(id.toString());
  
  if (matchIndex !== -1) {
    // Proteksi Kunci Tahun: cegah penghapusan data pada tahun yang dikunci
    const yearBoundSheets = ['kegiatan', 'auctions', 'procurements', 'workers', 'basts'];
    if (yearBoundSheets.indexOf(sheetName) !== -1) {
      const rowValues = sheet.getRange(matchIndex + 2, 1, 1, headers.length).getValues()[0];
      const rowObj = {};
      headers.forEach((h, i) => { if (h) rowObj[h] = rowValues[i]; });
      const itemYr = extractYearFromItem(sheetName, rowObj);
      if (itemYr && isYearLocked(ss, itemYr)) {
        return { success: false, message: 'Akses ditolak: Tahun Anggaran ' + itemYr + ' sedang DIKUNCI (Arsip/Tutup Buku). Data tidak dapat dihapus.' };
      }
    }

    if (pdfColIndex !== -1) {
      try {
        const pdfUrl = sheet.getRange(matchIndex + 2, pdfColIndex + 1).getValue();
        if (pdfUrl) {
          const fileId = getFileIdFromUrl(pdfUrl);
          if (fileId) {
            DriveApp.getFileById(fileId).setTrashed(true);
          }
        }
      } catch(err) {
        Logger.log('Gagal membersihkan PDF di Google Drive: ' + err.toString());
      }
    }
    sheet.deleteRow(matchIndex + 2);
    return { success: true };
  }
  return { success: false, message: 'ID tidak ditemukan.' };
}

function hashPassword(str) {
  if (!str) return '';
  const rawHash = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, str, Utilities.Charset.UTF_8);
  let txtHash = '';
  for (let i = 0; i < rawHash.length; i++) {
    let hashVal = rawHash[i];
    if (hashVal < 0) hashVal += 256;
    let byteStr = hashVal.toString(16);
    if (byteStr.length === 1) byteStr = '0' + byteStr;
    txtHash += byteStr;
  }
  return txtHash;
}

function initUsersSheet(ss) {
  const headers = ['id', 'username', 'password', 'nama', 'role', 'status', 'totpSecret', 'totpEnabled'];
  const sheet = getOrCreateSheet(ss, 'users', headers);
  if (sheet.getLastRow() <= 1) {
    const defaultUser = [
      'usr-1',
      'admin',
      hashPassword('admin123'),
      'Administrator SIPAB',
      'Admin / Kaur Keuangan',
      'aktif',
      '',
      'false'
    ];
    sheet.appendRow(defaultUser);
  }
  return sheet;
}

// ==================== GOOGLE AUTHENTICATOR (TOTP RFC 6238) ====================
function generateBase32Secret(byteLength) {
  const len = byteLength || 10; // 10 bytes = 80 bit = 16 karakter Base32
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const seed = Utilities.getUuid() + '|' + Date.now() + '|' + Math.random().toString();
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, seed, Utilities.Charset.UTF_8);
  const bytes = [];
  for (let i = 0; i < len; i++) {
    bytes.push(digest[i] & 0xff);
  }
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < bytes.length; i++) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      output += alphabet[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += alphabet[(value << (5 - bits)) & 31];
  }
  return output;
}

function base32ToSignedBytes(base32Str) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const clean = (base32Str || '').toString().toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out = [];
  for (let i = 0; i < clean.length; i++) {
    const idx = alphabet.indexOf(clean.charAt(i));
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      const byteVal = (value >>> (bits - 8)) & 0xff;
      out.push(byteVal > 127 ? byteVal - 256 : byteVal);
      bits -= 8;
    }
  }
  return out;
}

function generateTOTPAtStep(secretBase32, timeStep) {
  const keyBytes = base32ToSignedBytes(secretBase32);
  const counterBytes = [0, 0, 0, 0, 0, 0, 0, 0];
  let n = timeStep;
  for (let i = 7; i >= 0; i--) {
    const b = n & 0xff;
    counterBytes[i] = b > 127 ? b - 256 : b;
    n = Math.floor(n / 256);
  }
  const hmac = Utilities.computeHmacSignature(Utilities.MacAlgorithm.HMAC_SHA_1, counterBytes, keyBytes);
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  const otp = (binary % 1000000).toString();
  return ('000000' + otp).slice(-6);
}

function verifyTOTPCode(secretBase32, otpCode, windowSteps) {
  const cleanCode = (otpCode || '').toString().replace(/\s+/g, '');
  if (!/^\d{6}$/.test(cleanCode) || !secretBase32) return false;
  const win = windowSteps !== undefined ? windowSteps : 1;
  const currentStep = Math.floor(Date.now() / 1000 / 30);
  for (let w = -win; w <= win; w++) {
    if (generateTOTPAtStep(secretBase32, currentStep + w) === cleanCode) {
      return true;
    }
  }
  return false;
}

function loginUser(username, password, tahun) {
  try {
    if (!username || !password) {
      return { success: false, message: 'Username dan kata sandi wajib diisi!' };
    }
    const ss = getDatabase();
    initUsersSheet(ss);
    const userHeaders = ['id', 'username', 'password', 'nama', 'role', 'status', 'totpSecret', 'totpEnabled'];
    const users = getSheetDataAsJson('users', userHeaders);

    const cleanUser = username.toString().trim().toLowerCase();
    const cleanPass = password.toString().trim();
    const hashedInput = hashPassword(cleanPass);

    const userIndex = users.findIndex(u => {
      const uName = (u.username || '').toString().trim().toLowerCase();
      return uName === cleanUser;
    });

    if (userIndex === -1) {
      return { success: false, message: 'Username tidak terdaftar!' };
    }
    const user = users[userIndex];

    if (user.status && user.status.toString().toLowerCase() !== 'aktif') {
      return { success: false, message: 'Akun Anda sedang dinonaktifkan. Hubungi administrator!' };
    }

    const storedPass = (user.password || '').toString().trim();
    const isPlainMatch = (storedPass === cleanPass);
    const isHashMatch = (storedPass === hashedInput);

    if (!isPlainMatch && !isHashMatch) {
      return { success: false, message: 'Kata sandi tidak sesuai!' };
    }

    // Auto-migrasi ke SHA-256 hash di spreadsheet jika password saat ini masih plaintext
    if (isPlainMatch && storedPass !== hashedInput) {
      try {
        const uSheet = ss.getSheetByName('users');
        if (uSheet) {
          const headers = uSheet.getRange(1, 1, 1, uSheet.getLastColumn()).getValues()[0];
          const passColIdx = headers.indexOf('password');
          if (passColIdx !== -1) {
            uSheet.getRange(userIndex + 2, passColIdx + 1).setValue(hashedInput);
          }
        }
      } catch(migErr) {
        Logger.log('Auto-migrasi hash password: ' + migErr.toString());
      }
    }

    const activeYear = tahun ? Number(tahun) : new Date().getFullYear();

    // Wajib 2FA Google Authenticator untuk semua user
    const existingSecret = (user.totpSecret || '').toString().trim();
    const isTotpEnabled = existingSecret !== '' && (
      user.totpEnabled === true ||
      String(user.totpEnabled).toLowerCase() === 'true' ||
      String(user.totpEnabled).toLowerCase() === 'aktif'
    );

    const secretToUse = isTotpEnabled ? existingSecret : generateBase32Secret(10);
    const pendingToken = Utilities.getUuid();
    const cachePayload = {
      userId: user.id,
      username: user.username,
      activeYear: activeYear,
      isSetup: !isTotpEnabled,
      tempSecret: secretToUse
    };
    CacheService.getScriptCache().put('2fa_' + pendingToken, JSON.stringify(cachePayload), 300);

    if (isTotpEnabled) {
      return {
        success: true,
        require2FA: true,
        needSetup2FA: false,
        pendingToken: pendingToken,
        username: user.username,
        nama: user.nama || 'Pengguna SIPAB'
      };
    } else {
      const issuer = 'SIPAB Desa';
      const label = issuer + ':' + user.username;
      const otpauthUrl = 'otpauth://totp/' + encodeURIComponent(label) +
        '?secret=' + secretToUse +
        '&issuer=' + encodeURIComponent(issuer) +
        '&algorithm=SHA1&digits=6&period=30';
      return {
        success: true,
        require2FA: true,
        needSetup2FA: true,
        pendingToken: pendingToken,
        otpauthUrl: otpauthUrl,
        secretKey: secretToUse,
        username: user.username,
        nama: user.nama || 'Pengguna SIPAB'
      };
    }
  } catch(e) {
    return { success: false, message: 'Gagal memproses autentikasi: ' + e.toString() };
  }
}

function verifyLoginTOTP(pendingToken, otpCode) {
  try {
    if (!pendingToken) {
      return { success: false, expired: true, message: 'Sesi verifikasi tidak ditemukan. Silakan login ulang.' };
    }
    const cleanCode = (otpCode || '').toString().replace(/\s+/g, '');
    if (!/^\d{6}$/.test(cleanCode)) {
      return { success: false, message: 'Masukkan 6 digit kode angka dari aplikasi Google Authenticator.' };
    }

    const cache = CacheService.getScriptCache();
    const rawSession = cache.get('2fa_' + pendingToken);
    if (!rawSession) {
      return { success: false, expired: true, message: 'Sesi verifikasi 2FA telah kedaluwarsa (maks. 5 menit). Silakan login ulang.' };
    }

    const session = JSON.parse(rawSession);
    const isValid = verifyTOTPCode(session.tempSecret, cleanCode, 1);
    if (!isValid) {
      return { success: false, message: 'Kode Google Authenticator salah atau sudah kedaluwarsa. Pastikan waktu HP Anda otomatis/sinkron.' };
    }

    const ss = getDatabase();
    const userHeaders = ['id', 'username', 'password', 'nama', 'role', 'status', 'totpSecret', 'totpEnabled'];
    const users = getSheetDataAsJson('users', userHeaders);
    const userIndex = users.findIndex(u => String(u.id) === String(session.userId));
    if (userIndex === -1) {
      return { success: false, expired: true, message: 'Akun pengguna tidak ditemukan.' };
    }
    const user = users[userIndex];
    if (user.status && user.status.toString().toLowerCase() !== 'aktif') {
      return { success: false, expired: true, message: 'Akun Anda sedang dinonaktifkan.' };
    }

    // Jika ini aktivasi pertama kali, simpan totpSecret & totpEnabled ke sheet users
    if (session.isSetup) {
      const uSheet = ss.getSheetByName('users');
      if (uSheet) {
        const headers = uSheet.getRange(1, 1, 1, uSheet.getLastColumn()).getValues()[0];
        const secColIdx = headers.indexOf('totpSecret');
        const enColIdx = headers.indexOf('totpEnabled');
        if (secColIdx !== -1) {
          uSheet.getRange(userIndex + 2, secColIdx + 1).setValue(session.tempSecret);
        }
        if (enColIdx !== -1) {
          uSheet.getRange(userIndex + 2, enColIdx + 1).setValue('true');
        }
      }
    }

    // Hapus token satu kali pakai
    cache.remove('2fa_' + pendingToken);

    // Sinkronkan Tahun Anggaran aktif ke sheet pengaturan (kecuali Kepala Desa read-only)
    try {
      const roleLower = String(user.role || '').toLowerCase();
      if (session.activeYear && !roleLower.includes('kepala') && !roleLower.includes('kades')) {
        setActiveYearSetting(ss, session.activeYear);
      }
    } catch (syncErr) {}

    return {
      success: true,
      user: {
        id: user.id,
        username: user.username,
        nama: user.nama || 'Pengguna SIPAB',
        role: user.role || 'Operator Desa',
        activeYear: session.activeYear
      }
    };
  } catch(e) {
    return { success: false, message: 'Gagal memverifikasi Google Authenticator: ' + e.toString() };
  }
}

function resetUser2FA(userId, userRole) {
  try {
    if (!userId) return { success: false, message: 'ID pengguna tidak valid.' };
    const r = (userRole || '').toString().toLowerCase();
    const isAdmin = r.includes('admin') || r.includes('kaur keuangan');
    if (!isAdmin) {
      return { success: false, message: 'Akses ditolak: Hanya Admin / Kaur Keuangan yang dapat mereset Google Authenticator pengguna.' };
    }

    const ss = getDatabase();
    const userHeaders = ['id', 'username', 'password', 'nama', 'role', 'status', 'totpSecret', 'totpEnabled'];
    const uSheet = getOrCreateSheet(ss, 'users', userHeaders);
    const lastRow = uSheet.getLastRow();
    if (lastRow <= 1) return { success: false, message: 'Data pengguna kosong.' };

    const headers = uSheet.getRange(1, 1, 1, uSheet.getLastColumn()).getValues()[0];
    const idColIdx = headers.indexOf('id');
    const secColIdx = headers.indexOf('totpSecret');
    const enColIdx = headers.indexOf('totpEnabled');

    if (idColIdx === -1) return { success: false, message: 'Kolom ID tidak ditemukan.' };

    const ids = uSheet.getRange(2, idColIdx + 1, lastRow - 1, 1).getValues().map(row => row[0].toString());
    const matchIndex = ids.indexOf(userId.toString());
    if (matchIndex === -1) return { success: false, message: 'Pengguna tidak ditemukan.' };

    if (secColIdx !== -1) {
      uSheet.getRange(matchIndex + 2, secColIdx + 1).setValue('');
    }
    if (enColIdx !== -1) {
      uSheet.getRange(matchIndex + 2, enColIdx + 1).setValue('false');
    }

    return {
      success: true,
      message: 'Google Authenticator berhasil direset. Pengguna akan diminta memindai QR Code baru pada login berikutnya.'
    };
  } catch(e) {
    return { success: false, message: 'Gagal mereset 2FA: ' + e.toString() };
  }
}

function initTahunAnggaranSheet(ss) {
  const headers = ['id', 'tahun', 'keterangan', 'status'];
  const sheet = getOrCreateSheet(ss, 'tahun_anggaran', headers);
  if (sheet.getLastRow() <= 1) {
    const detectedYears = new Set();
    try {
      const kegSheet = ss.getSheetByName('kegiatan');
      if (kegSheet && kegSheet.getLastRow() > 1) {
        const kegHeaders = kegSheet.getRange(1, 1, 1, kegSheet.getLastColumn()).getValues()[0];
        const yrCol = kegHeaders.indexOf('tahun');
        if (yrCol !== -1) {
          const vals = kegSheet.getRange(2, yrCol + 1, kegSheet.getLastRow() - 1, 1).getValues();
          vals.forEach(r => {
            const y = Number(r[0]);
            if (y >= 2000 && y <= 2100) detectedYears.add(y);
          });
        }
      }
    } catch(e) {}

    if (detectedYears.size === 0) {
      detectedYears.add(new Date().getFullYear());
    }

    const sorted = Array.from(detectedYears).sort((a, b) => a - b);
    sorted.forEach(yr => {
      sheet.appendRow([
        'ta-' + yr,
        yr,
        'APBDes Tahun Anggaran ' + yr,
        'aktif'
      ]);
    });
  }
  return sheet;
}

function collectAvailableYears(tahunList, kegiatanList) {
  const yearsSet = new Set();
  (tahunList || []).forEach(t => {
    const y = Number(t.tahun);
    if (y >= 2000 && y <= 2100) yearsSet.add(y);
  });
  (kegiatanList || []).forEach(k => {
    const y = Number(k.tahun);
    if (y >= 2000 && y <= 2100) yearsSet.add(y);
  });
  if (yearsSet.size === 0) {
    yearsSet.add(new Date().getFullYear());
  }
  return Array.from(yearsSet).sort((a, b) => a - b);
}

function isYearLocked(ss, year) {
  try {
    const yr = Number(year);
    if (!yr) return false;
    const list = getSheetDataAsJson('tahun_anggaran', ['id', 'tahun', 'keterangan', 'status']);
    const match = list.find(t => Number(t.tahun) === yr);
    return !!(match && String(match.status || '').toLowerCase() === 'terkunci');
  } catch(e) {
    return false;
  }
}

function extractYearFromItem(sheetName, item) {
  if (!item) return null;
  if (sheetName === 'kegiatan' && item.tahun) return Number(item.tahun) || null;
  if (sheetName === 'auctions') {
    if (item.infoPagu && /^\d{4}/.test(String(item.infoPagu))) return Number(String(item.infoPagu).substring(0, 4));
    const d = item.tanggal || item.tglSah;
    if (d) { const y = new Date(d).getFullYear(); if (!isNaN(y)) return y; }
  }
  if (sheetName === 'procurements') {
    const d = item.tglCair || item.tglPesan || item.tanggal;
    if (d) { const y = new Date(d).getFullYear(); if (!isNaN(y)) return y; }
  }
  if (sheetName === 'workers') {
    const d = item.tglBayar || item.tglMulai;
    if (d) { const y = new Date(d).getFullYear(); if (!isNaN(y)) return y; }
  }
  if (sheetName === 'basts') {
    if (item.tanggal) { const y = new Date(item.tanggal).getFullYear(); if (!isNaN(y)) return y; }
  }
  return null;
}

function getAvailableYears() {
  try {
    const ss = getDatabase();
    initTahunAnggaranSheet(ss);
    const tahunList = getSheetDataAsJson('tahun_anggaran', ['id', 'tahun', 'keterangan', 'status']);
    const kegList = getSheetDataAsJson('kegiatan', ['id', 'kode', 'nama', 'pagu', 'sumber', 'pelaksanaId', 'tahun']);
    return collectAvailableYears(tahunList, kegList);
  } catch(e) {
    return [new Date().getFullYear()];
  }
}

/**
 * Menyimpan Tahun Anggaran yang sedang aktif di aplikasi SPJ BARU ke sheet 'pengaturan'
 * agar Website Desa dapat otomatis menampilkan tahun yang sama secara real-time.
 */
function setActiveYearSetting(ss, year) {
  const yrStr = String(year || '').trim();
  if (!/^\d{4}$/.test(yrStr)) return false;

  let sheet = ss.getSheetByName('pengaturan');
  if (!sheet) {
    sheet = ss.insertSheet('pengaturan');
    sheet.appendRow(['key', 'value']);
    try { sheet.hideSheet(); } catch (e) {}
  }

  const upsertKey = (k, v) => {
    const lastRow = sheet.getLastRow();
    if (lastRow > 1) {
      const vals = sheet.getRange(1, 1, lastRow, 2).getValues();
      for (let i = 1; i < vals.length; i++) {
        if (String(vals[i][0] || '').trim().toLowerCase() === k.toLowerCase()) {
          sheet.getRange(i + 1, 2).setValue(v);
          return;
        }
      }
    }
    sheet.appendRow([k, v]);
  };

  upsertKey('active_year', yrStr);
  upsertKey('updated_at', Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd HH:mm:ss'));
  SpreadsheetApp.flush();
  return true;
}

function setActiveYear(year, userRole) {
  try {
    if (userRole) {
      const r = userRole.toString().toLowerCase();
      if (r.includes('kepala') || r.includes('kades')) {
        return { success: true, skipped: true, activeYear: Number(year) || new Date().getFullYear() };
      }
    }
    const yr = Number(year);
    if (!yr || yr < 2000 || yr > 2100) {
      return { success: false, message: 'Tahun anggaran tidak valid.' };
    }
    const ss = getDatabase();
    setActiveYearSetting(ss, yr);
    return { success: true, activeYear: yr };
  } catch (e) {
    return { success: false, message: 'Gagal menyimpan tahun aktif: ' + ((e && e.message) ? e.message : String(e)) };
  }
}

function uploadKopSurat(supplierId, base64Data) {
  try {
    let folder;
    try {
      folder = DriveApp.getFolderById(FOLDER_KOP_ID);
    } catch(errFolder) {
      const folders = DriveApp.getFoldersByName('SIPAB_KOP_SUPPLIER');
      if (folders.hasNext()) {
        folder = folders.next();
      } else {
        folder = DriveApp.createFolder('SIPAB_KOP_SUPPLIER');
      }
    }
    
    let contentType = 'image/png';
    let rawData = base64Data;
    
    if (base64Data.indexOf(',') !== -1) {
      const splitData = base64Data.split(',');
      const matchType = splitData[0].match(/:(.*?);/);
      if (matchType) contentType = matchType[1];
      rawData = splitData[1];
    }
    
    const decoded = Utilities.base64Decode(rawData);
    const fileName = `KOP_SUPPLIER_${supplierId}.png`;
    const blob = Utilities.newBlob(decoded, contentType, fileName);
    
    try {
      const oldFiles = folder.getFilesByName(fileName);
      while (oldFiles.hasNext()) {
        oldFiles.next().setTrashed(true);
      }
    } catch(errOld) {}
    
    const file = folder.createFile(blob);
    try {
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    } catch(errShare) {}
    
    return { success: true, url: file.getUrl(), fileId: file.getId() };
  } catch(e) {
    return { success: false, message: e.toString() };
  }
}

function getIndonesianDay(dateStr) {
  if (!dateStr) return 'Senin';
  const date = new Date(dateStr);
  const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  return days[date.getDay()];
}

function getIndonesianMonth(dateStr) {
  if (!dateStr) return 'Januari';
  const date = new Date(dateStr);
  const months = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
  return months[date.getMonth()];
}

function terbilangAngka(nominal) {
  const bil = Math.floor(Math.abs(nominal));
  const angkaList = ["", "Satu", "Dua", "Tiga", "Empat", "Lima", "Enam", "Tujuh", "Delapan", "Sembilan", "Sepuluh", "Sebelas"];
  const konv = (n) => {
    let temp = "";
    if (n < 12) temp = " " + angkaList[n];
    else if (n < 20) temp = konv(n - 10) + " Belas";
    else if (n < 100) temp = konv(Math.floor(n / 10)) + " Puluh" + konv(n % 10);
    else if (n < 200) temp = " Seratus" + konv(n - 100);
    else if (n < 1000) temp = konv(Math.floor(n / 100)) + " Ratus" + konv(n % 100);
    else if (n < 2000) temp = " Seribu" + konv(n - 1000);
    else if (n < 1000000) temp = konv(Math.floor(n / 1000)) + " Ribu" + konv(n % 1000);
    else if (n < 1000000000) temp = konv(Math.floor(n / 1000000)) + " Juta" + konv(n % 1000000);
    else if (n < 1000000000000) temp = konv(Math.floor(n / 1000000000)) + " Miliar" + konv(n % 1000000000);
    return temp;
  };
  return (bil === 0 ? "Nol" : konv(bil).trim());
}

function getTerbilangTanggal(dateStr) {
  if (!dateStr) return 'Satu';
  const date = new Date(dateStr);
  return terbilangAngka(date.getDate());
}

function getTerbilangTahun(dateStr) {
  if (!dateStr) return 'Dua Ribu Dua Puluh Enam';
  const date = new Date(dateStr);
  return terbilangAngka(date.getFullYear());
}

function generatePDF(type, id, userRole) {
  try {
    if (userRole) {
      const r = userRole.toString().toLowerCase();
      if (r.includes('kepala') || r.includes('kades')) {
        return { success: false, message: 'Akses ditolak: Kepala Desa hanya memiliki hak akses melihat (read-only) dan tidak diizinkan membuat/menerbitkan dokumen PDF.' };
      }
    }
    const ss = getDatabase();
    const rootPdfFolder = DriveApp.getFolderById(FOLDER_PDF_ID);
    const pdfFolder = getOrCreateModulePdfFolder(rootPdfFolder, type);
    
    const allData = getAllData();
    let dataObj = null;
    let docName = '';

    if (type === 'lelang') {
      dataObj = allData.auctions.find(x => x.id === id);
      docName = `SPJ_Lelang_${dataObj.no.replace(/\//g, '-')}`;
    } else if (type === 'spj_barang') {
      dataObj = allData.procurements.find(x => x.id === id);
      docName = `SPJ_Barang_${dataObj.no.replace(/\//g, '-')}`;
    } else if (type === 'spj_pekerja') {
      dataObj = allData.workers.find(x => x.id === id);
      docName = `Daftar_Upah_${dataObj.no.replace(/\//g, '-')}`;
    } else if (type === 'bast') {
      dataObj = allData.basts.find(x => x.id === id);
      docName = `BAST_${dataObj.no.replace(/\//g, '-')}`;
    }

    if (!dataObj) throw new Error('Data rekaman dokumen tidak ditemukan.');

    // Proteksi Kunci Tahun: cegah penerbitan/penimpaan PDF baru pada tahun yang dikunci
    const targetSheetForLock = type === 'lelang' ? 'auctions' : type === 'spj_barang' ? 'procurements' : type === 'spj_pekerja' ? 'workers' : 'basts';
    const docYear = extractYearFromItem(targetSheetForLock, dataObj);
    if (docYear && isYearLocked(ss, docYear)) {
      return { success: false, message: 'Akses ditolak: Tahun Anggaran ' + docYear + ' sedang DIKUNCI (Arsip/Tutup Buku). Pembuatan/penerbitan PDF baru dinonaktifkan.' };
    }

    const oldPdfUrl = dataObj.pdfUrl || '';
    const replacements = getReplacements(type, dataObj, allData);
    const htmlContent = buildSpjPdfHtmlByType(type, dataObj, allData, replacements);
    if (!htmlContent) throw new Error('Format dokumen PDF tidak dikenal: ' + type);

    const pdfBlob = Utilities.newBlob(htmlContent, 'text/html', docName + '.html')
      .getAs(MimeType.PDF)
      .setName(docName + '.pdf');
    const pdfFile = pdfFolder.createFile(pdfBlob);

    pdfFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

    const generatedUrl = pdfFile.getUrl();

    if (oldPdfUrl) {
      try {
        const oldFileId = getFileIdFromUrl(oldPdfUrl);
        if (oldFileId) {
          const oldFile = DriveApp.getFileById(oldFileId);
          oldFile.setTrashed(true);
        }
      } catch (err) {}
    }

    const schemas = {
      auctions: ['id', 'no', 'noBa', 'tanggal', 'tglDeadline', 'tglSah', 'nama', 'tpk', 'infoPagu', 'items', 'suppliers', 'pemenang', 'kontrak', 'pengirimanPemenang', 'pdfUrl'],
      procurements: ['id', 'no', 'kegiatanId', 'kegiatan', 'penyediaId', 'penyedia', 'items', 'total', 'tglPesan', 'tglBAPeriksa', 'jamPeriksa', 'tglBATerima', 'tglMohon', 'tglLaporan', 'tglCair', 'tanggal', 'pdfUrl'],
      workers: ['id', 'no', 'proyek', 'nama', 'qty', 'tarif', 'hari', 'kotor', 'pajakPersen', 'pajakNilai', 'net', 'pdfUrl', 'tglMulai', 'tglBayar', 'siklus', 'details'],
      basts: ['id', 'no', 'tanggal', 'pihak1', 'jabatan1', 'pihak2', 'jabatan2', 'uraian', 'pdfUrl', 'kegiatanId', 'kegiatan', 'jenis']
    };

    dataObj.pdfUrl = generatedUrl;
    let sheetName = type === 'lelang' ? 'auctions' : type === 'spj_barang' ? 'procurements' : type === 'spj_pekerja' ? 'workers' : 'basts';
    saveItem(sheetName, schemas[sheetName], dataObj);

    return { success: true, pdfUrl: generatedUrl, downloadUrl: pdfFile.getDownloadUrl() };
  } catch(e) {
    return { success: false, message: e.toString() };
  }
}

function getFileIdFromUrl(url) {
  if (!url) return null;
  const match = url.match(/[-\w]{25,}/);
  return match ? match[0] : null;
}

function getRomanMonth(dateStr) {
  const dates = new Date(dateStr);
  const roman = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];
  return roman[dates.getMonth()];
}

function getReplacements(type, obj, allData) {
  const map = {};
  
  const formatTgl = (str) => {
    if (!str) return '-';
    const dates = new Date(str);
    const months = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
    const day = String(dates.getDate()).padStart(2, '0');
    return `${day} ${months[dates.getMonth()]} ${dates.getFullYear()}`;
  };

  const formatRp = (num) => {
    return new Intl.NumberFormat('id-ID', { minimumFractionDigits: 0 }).format(num);
  };

  const terbilang = (nominal) => {
    return terbilangAngka(nominal) + " Rupiah";
  };

  const kades = allData.pejabat.find(p => p.jabatan === 'Kepala Desa')?.nama || 'H. Hermawan, M.Si';
  const bendahara = allData.pejabat.find(p => p.jabatan === 'Kaur Keuangan')?.nama || 'Siti Rahmawati, S.E.';

  map['KADES'] = kades;
  map['KADES_NAMA'] = kades;
  map['BENDAHARA'] = bendahara;
  map['BENDAHARA_NAMA'] = bendahara;

  if (type === 'lelang') {
    const s1Name = obj.suppliers[0]?.nama;
    const s1 = allData.supplier.find(s => s.nama === s1Name);
    const s2Name = obj.suppliers[1]?.nama;
    const s2 = allData.supplier.find(s => s.nama === s2Name);
    const matchKeg = allData.kegiatan.find(k => k.nama === obj.nama);
    const pel = matchKeg ? allData.pelaksana.find(p => p.id === matchKeg.pelaksanaId) : null;

    map['NAMA_DESA'] = 'Tegalsari';
    map['TGL_SPP'] = formatTgl(obj.tanggal);
    map['NO_SPP'] = obj.no;
    map['KEGIATAN'] = obj.nama;
    map['SUMBER_DANA'] = obj.infoPagu.split(' - ')[1] || 'DDS (Dana Desa)';
    map['TAHUN_ANGGARAN'] = obj.infoPagu.split(' - ')[0] || new Date(obj.tanggal).getFullYear().toString();
    map['BATAS_WAKTU'] = formatTgl(obj.tglDeadline);

    map['SUPLAYER_1'] = s1Name || 'Supplier 1';
    map['ALAMAT_SINGKAT_1'] = s1 ? s1.alamatSingkat : '-';
    map['ALAMAT_1'] = s1 ? s1.alamatLengkap : '-';
    map['DIREKTUR_1'] = s1 ? s1.pemilik : '-';
    map['TGL_S1'] = formatTgl(obj.suppliers[0]?.tanggalPenawaran || obj.tanggal);
    map['NO_S1'] = s1 ? `01/PH-${s1.kode}/${getRomanMonth(obj.tanggal)}/${map['TAHUN_ANGGARAN']}` : '01/PH/S1';
    map['TOTAL_S1'] = formatRp(obj.suppliers[0]?.totalBid || 0);
    map['TERBILANG_S1'] = terbilang(obj.suppliers[0]?.totalBid || 0);
    map['TEMPO_S1'] = `${obj.suppliers[0]?.pengiriman || 0} Hari Kerja`;

    map['SUPLAYER_2'] = s2Name || 'Supplier 2';
    map['ALAMAT_SINGKAT_2'] = s2 ? s2.alamatSingkat : '-';
    map['ALAMAT_2'] = s2 ? s2.alamatLengkap : '-';
    map['DIREKTUR_2'] = s2 ? s2.pemilik : '-';
    map['TGL_S2'] = formatTgl(obj.suppliers[1]?.tanggalPenawaran || obj.tanggal);
    map['NO_S2'] = s2 ? `02/PH-${s2.kode}/${getRomanMonth(obj.tanggal)}/${map['TAHUN_ANGGARAN']}` : '02/PH/S2';
    map['TOTAL_S2'] = formatRp(obj.suppliers[1]?.totalBid || 0);
    map['TERBILANG_S2'] = terbilang(obj.suppliers[1]?.totalBid || 0);
    map['TEMPO_S2'] = `${obj.suppliers[1]?.pengiriman || 0} Hari Kerja`;

    map['TGL_EVALUASI'] = formatTgl(obj.tglSah);
    map['NO_EVALUASI'] = obj.noBa || '-';
    map['TOTAL_RAB'] = formatRp(matchKeg ? matchKeg.pagu : 0);
    map['PEMENANG'] = obj.pemenang;
    map['TOTAL_MENANG'] = formatRp(obj.kontrak);
    map['TERBILANG_MENANG'] = terbilang(obj.kontrak);
    map['KRITERIA'] = 'Kesesuaian kualifikasi teknis fisik pembangunan serta pengajuan harga penawaran terendah.';
    map['CATATAN_EVALUASI'] = `Berdasarkan rapat evaluasi TPK, penawaran dari ${obj.pemenang} disahkan.`;

    map['PELAKSANA'] = pel ? pel.nama : 'Pelaksana Kegiatan';
    
    const matchTpk = allData.tpk.find(t => t.nama === obj.tpk);
    map['KETUA_TPK'] = matchTpk ? matchTpk.ketua : 'Ketua TPK';
    map['SEKRETARIS_TPK'] = matchTpk ? matchTpk.sekretaris : 'Sekretaris TPK';
    map['ANGGOTA_TPK'] = matchTpk ? matchTpk.anggota : 'Anggota TPK';
    map['SK_TPK'] = matchTpk ? matchTpk.noSk : '-';
  } else if (type === 'spj_barang') {
    const matchedSupplier = allData.supplier.find(s => s.nama === obj.penyedia || s.id === obj.penyediaId);
    const matchedKeg = allData.kegiatan.find(k => k.nama === obj.kegiatan || k.id === obj.kegiatanId);
    const matchedPel = matchedKeg ? allData.pelaksana.find(p => p.id === matchedKeg.pelaksanaId) : null;
    const matchTpk = allData.tpk[0] || { nama: 'TPK Desa', ketua: 'Heri Cahyono', sekretaris: 'Dewi Lestari', anggota: 'Joko Susilo', noSk: '141/04/SK-TPK/2026', tglSk: '2026-01-05' };

    map['NO_SPJ'] = obj.no;
    map['KEGIATAN'] = obj.kegiatan;
    map['SUPLAYER'] = obj.penyedia;
    map['DIREKTUR'] = matchedSupplier ? matchedSupplier.pemilik : '-';
    map['ALAMAT_SUPLAYER'] = matchedSupplier ? matchedSupplier.alamatLengkap : '-';
    map['ALAMAT_SINGKAT_SUPLAYER'] = matchedSupplier ? matchedSupplier.alamatSingkat : '-';
    map['TOTAL_BELANJA'] = formatRp(obj.total);
    map['TERBILANG'] = terbilang(obj.total);

    map['SUMBER_DANA'] = matchedKeg ? matchedKeg.sumber : 'DDS (Dana Desa)';
    map['TAHUN_ANGGARAN'] = matchedKeg ? matchedKeg.tahun.toString() : new Date(obj.tanggal).getFullYear().toString();

    map['TGL_PEMESANAN'] = formatTgl(obj.tglPesan);
    map['TGL_PERIKSA'] = formatTgl(obj.tglBAPeriksa);
    map['TGL_PEMERIKSAAN'] = formatTgl(obj.tglBAPeriksa);
    map['TGL_PENERIMAAN'] = formatTgl(obj.tglBATerima);
    map['TGL_PERMOHONAN'] = formatTgl(obj.tglMohon);
    map['TGL_LAPORAN'] = formatTgl(obj.tglLaporan);
    map['TGL_PEMBAYARAN'] = formatTgl(obj.tglCair);

    map['PELAKSANA'] = matchedPel ? matchedPel.nama : '-';
    map['PELAKSANA_NAMA'] = matchedPel ? matchedPel.nama : '-';
    map['PELAKSANA_JABATAN'] = matchedPel ? matchedPel.jabatan : '-';

    map['HARI_PEMERIKSAAN'] = getIndonesianDay(obj.tglBAPeriksa);
    map['TANGGAL_TERBILANG_PEMERIKSAAN'] = getTerbilangTanggal(obj.tglBAPeriksa);
    map['BULAN_PEMERIKSAAN'] = getIndonesianMonth(obj.tglBAPeriksa);
    map['TAHUN_TERBILANG_PEMERIKSAAN'] = getTerbilangTahun(obj.tglBAPeriksa);
    map['WAKTU_PEMERIKSAAN'] = obj.jamPeriksa || '10:00';

    map['HARI_PENERIMAAN'] = getIndonesianDay(obj.tglBATerima);
    map['TANGGAL_TERBILANG_PENERIMAAN'] = getTerbilangTanggal(obj.tglBATerima);
    map['BULAN_PENERIMAAN'] = getIndonesianMonth(obj.tglBATerima);
    map['TAHUN_TERBILANG_PENERIMAAN'] = getTerbilangTahun(obj.tglBATerima);

    map['SK_TPK_1'] = matchTpk.noSk;
    map['TGL_SK_TPK_1'] = formatTgl(matchTpk.tglSk);
    map['TPK_1'] = matchTpk.ketua;
    map['TPK_2'] = matchTpk.sekretaris;
    map['TPK_3'] = matchTpk.anggota;
  } else if (type === 'spj_pekerja') {
    const matchedKeg = allData.kegiatan.find(k => k.nama === obj.proyek);
    const matchedPel = matchedKeg ? allData.pelaksana.find(p => p.id === matchedKeg.pelaksanaId) : null;
    const matchTpk = allData.tpk[0];

    map['NO_UPAH'] = obj.no;
    map['PROYEK'] = obj.proyek;
    map['KEGIATAN'] = obj.proyek;
    map['TGL_MULAI'] = formatTgl(obj.tglMulai);
    map['TGL_BAYAR'] = formatTgl(obj.tglBayar);
    map['TOTAL_UPAH'] = formatRp(obj.net || obj.kotor || 0);
    map['TERBILANG_UPAH'] = terbilang(obj.net || obj.kotor || 0);
    map['PELAKSANA_NAMA'] = obj.nama || (matchedPel ? matchedPel.nama : '-');
    map['PELAKSANA'] = obj.nama || (matchedPel ? matchedPel.nama : '-');
    map['PELAKSANA_JABATAN'] = matchedPel ? matchedPel.jabatan : 'Pelaksana Kegiatan';
    map['KAUR_KEUANGAN'] = bendahara;
    map['KETUA_TPK'] = matchTpk ? matchTpk.ketua : 'Ketua TPK';

    let tglAkhirSiklus = obj.tglMulai;
    if (obj.tglMulai && obj.siklus) {
      const d = new Date(obj.tglMulai);
      d.setDate(d.getDate() + (parseInt(obj.siklus) * 7 - 1));
      tglAkhirSiklus = d.toISOString().substring(0, 10);
    }
    map['TGL_AKHIR_SIKLUS'] = formatTgl(tglAkhirSiklus);
  } else if (type === 'bast') {
    // Upaya pemulihan data kegiatan untuk data BAST lama
    let kegiatanName = obj.kegiatan || '';
    let kegiatanId = obj.kegiatanId || '';
    
    if (!kegiatanName && obj.uraian) {
      const match = obj.uraian.match(/kegiatan\s*:\s*(.+)$/i) || obj.uraian.match(/kegiatan\s+(.+)$/i);
      if (match) {
        kegiatanName = match[1].trim();
      } else {
        kegiatanName = obj.uraian.trim();
      }
    }

    if (kegiatanName) {
      const matchKeg = allData.kegiatan.find(k => k.nama.toString().trim().toLowerCase() === kegiatanName.toString().trim().toLowerCase() || k.id.toString().trim().toLowerCase() === kegiatanName.toString().trim().toLowerCase());
      if (matchKeg) {
        kegiatanId = matchKeg.id;
        kegiatanName = matchKeg.nama;
      }
    }

    let jenis = obj.jenis || 'barang';
    let grandTotal = 0;

    if (jenis === 'barang' || jenis === 'gabungan') {
      const matchingProcurements = allData.procurements.filter(p => {
        const matchById = kegiatanId && p.kegiatanId && p.kegiatanId.toString() === kegiatanId.toString();
        const matchByName = kegiatanName && p.kegiatan && p.kegiatan.toString().trim().toLowerCase() === kegiatanName.toString().trim().toLowerCase();
        return matchById || matchByName;
      });

      matchingProcurements.forEach(p => {
        let pItems = p.items;
        if (typeof pItems === 'string') {
          try { pItems = JSON.parse(pItems); } catch(e) { pItems = []; }
        }
        if (Array.isArray(pItems)) {
          pItems.forEach(it => {
            const total = it.total || (it.qty * it.harga) || 0;
            grandTotal += total;
          });
        }
      });
    }

    if (jenis === 'pekerja' || jenis === 'gabungan') {
      const matchingWorkers = allData.workers.filter(w => {
        return kegiatanName && w.proyek && w.proyek.toString().trim().toLowerCase() === kegiatanName.toString().trim().toLowerCase();
      });

      matchingWorkers.forEach(w => {
        let detailsList = w.details;
        if (typeof detailsList === 'string') {
          try { detailsList = JSON.parse(detailsList); } catch(e) { detailsList = []; }
        }
        if (Array.isArray(detailsList)) {
          detailsList.forEach(it => {
            const qty = sumWorkerAttendance(it.kehadiran, it.hadir);
            const harga = it.harian || 0;
            grandTotal += (qty * harga);
          });
        }
      });
    }

    map['NO_BAST'] = obj.no;
    map['TANGGAL_BAST'] = formatTgl(obj.tanggal);
    map['TGL_TEXT_BAST'] = convertDateToText(obj.tanggal);
    map['TGL_BAST'] = formatTgl(obj.tanggal);
    map['PIHAK_1'] = obj.pihak1;
    map['JABATAN_1'] = obj.jabatan1;
    map['PIHAK_2'] = obj.pihak2;
    map['JABATAN_2'] = obj.jabatan2;
    map['URAIAN_KERJA'] = obj.uraian;
    map['KEGIATAN'] = kegiatanName || '-';
    map['TOTAL_SERAH_TERIMA'] = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 0 }).format(grandTotal);
    map['TXT_TOTAL_SERAH_TERIMA'] = terbilangRupiah(grandTotal);
    map['KADES'] = obj.pihak2;
    map['PELAKSANA'] = obj.pihak1;

    // TPK info
    let matchTpk = null;
    if (kegiatanName) {
      const matchAuction = allData.auctions.find(a => a.nama.toString().trim().toLowerCase() === kegiatanName.toString().trim().toLowerCase());
      if (matchAuction) {
        matchTpk = allData.tpk.find(t => t.nama === matchAuction.tpk);
      }
    }
    if (!matchTpk && allData.tpk.length > 0) {
      matchTpk = allData.tpk[0];
    }
    
    map['TPK_1'] = matchTpk ? matchTpk.ketua : '-';
    map['TPK_2'] = matchTpk ? matchTpk.sekretaris : '-';
    map['TPK_3'] = matchTpk ? matchTpk.anggota : '-';
    map['TGL_SK_TPK_1'] = matchTpk ? formatTgl(matchTpk.tglSk) : '-';
    map['SK_TPK_1'] = matchTpk ? matchTpk.noSk : '-';

    // Pelaksana info
    const matchPel = allData.pelaksana.find(p => p.nama === obj.pihak1);
    let skPelaksanaText = '-';
    let tglSkPelaksanaText = '-';
    if (matchPel) {
      skPelaksanaText = matchPel.noSk || '-';
      tglSkPelaksanaText = formatTgl(matchPel.tglSk);
    }
    map['SK_PELAKSANA'] = skPelaksanaText;
    map['NO_SK_PELAKSANA'] = skPelaksanaText;
    map['TGL_SK_PELAKSANA'] = tglSkPelaksanaText;

    // Kegiatan info
    let paguText = '-';
    let sumberText = '-';
    let tahunText = '-';
    if (kegiatanId) {
      const matchKeg = allData.kegiatan.find(k => k.id.toString() === kegiatanId.toString());
      if (matchKeg) {
        paguText = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(matchKeg.pagu);
        sumberText = matchKeg.sumber;
        tahunText = matchKeg.tahun || '-';
      }
    }
    map['PAGU'] = paguText;
    map['SUMBER_DANA'] = sumberText;
    map['TAHUN_ANGGARAN'] = tahunText;
  }
  return map;
}

function populateLelangDynamicTables(body, items, dataObj, allData) {
  const formatRp = (num) => {
    return new Intl.NumberFormat('id-ID', { minimumFractionDigits: 0 }).format(num);
  };

  const tables = body.getTables();
  for (let t = 0; t < tables.length; t++) {
    const table = tables[t];
    let templateRow = null;
    let rowType = "";

    for (let r = 0; r < table.getNumRows(); r++) {
      const row = table.getRow(r);
      const text = row.getText();
      if (text.indexOf("{{URAIAN_RAB}}") !== -1) {
        templateRow = row;
        rowType = "rab";
        break;
      } else if (text.indexOf("{{URAIAN_S1}}") !== -1) {
        templateRow = row;
        rowType = "s1";
        break;
      } else if (text.indexOf("{{URAIAN_S2}}") !== -1) {
        templateRow = row;
        rowType = "s2";
        break;
      } else if (text.indexOf("{{URAIAN_MX}}") !== -1) {
        templateRow = row;
        rowType = "mx";
        break;
      }
    }

    if (templateRow) {
      const rowIndex = table.getChildIndex(templateRow);
      
      items.forEach((item, idx) => {
        const clonedRow = templateRow.copy();
        
        for (let c = 0; c < clonedRow.getNumCells(); c++) {
          const cell = clonedRow.getCell(c);
          
          if (rowType === "rab") {
            cell.replaceText("{{NO_RAB}}", (idx + 1).toString());
            cell.replaceText("{{URAIAN_RAB}}", item.nama);
            cell.replaceText("{{QTY_RAB}}", item.qty.toString());
            cell.replaceText("{{SAT_RAB}}", item.satuan);
          } else if (rowType === "s1") {
            const price = dataObj.suppliers[0]?.bids[item.index] || 0;
            cell.replaceText("{{INDEX_S1}}", (idx + 1).toString());
            cell.replaceText("{{URAIAN_S1}}", item.nama);
            cell.replaceText("{{QTY_S1}}", item.qty.toString());
            cell.replaceText("{{SAT_S1}}", item.satuan);
            cell.replaceText("{{H_S1}}", formatRp(price));
            cell.replaceText("{{SUB_S1}}", formatRp(item.qty * price));
          } else if (rowType === "s2") {
            const price = dataObj.suppliers[1]?.bids[item.index] || 0;
            cell.replaceText("{{INDEX_S2}}", (idx + 1).toString());
            cell.replaceText("{{URAIAN_S2}}", item.nama);
            cell.replaceText("{{QTY_S2}}", item.qty.toString());
            cell.replaceText("{{SAT_S2}}", item.satuan);
            cell.replaceText("{{H_S2}}", formatRp(price));
            cell.replaceText("{{SUB_S2}}", formatRp(item.qty * price));
          } else if (rowType === "mx") {
            const masterPrice = allData.barang.find(b => b.nama === item.nama)?.harga || 0;
            const price1 = dataObj.suppliers[0]?.bids[item.index] || 0;
            const price2 = dataObj.suppliers[1]?.bids[item.index] || 0;
            
            cell.replaceText("{{NO_MX}}", (idx + 1).toString());
            cell.replaceText("{{URAIAN_MX}}", item.nama);
            cell.replaceText("{{QTY_MX}}", item.qty.toString());
            cell.replaceText("{{SAT_MX}}", item.satuan);
            cell.replaceText("{{H_RAB_MX}}", formatRp(masterPrice));
            cell.replaceText("{{H_S1_MX}}", formatRp(price1));
            cell.replaceText("{{H_S2_MX}}", formatRp(price2));
          }
        }
        table.insertTableRow(rowIndex + idx + 1, clonedRow);
      });
      
      table.removeRow(rowIndex);
    }
  }
}

function populateSpjBarangDynamicTables(body, items, dataObj, allData) {
  const formatRp = (num) => {
    return new Intl.NumberFormat('id-ID', { minimumFractionDigits: 0 }).format(num);
  };

  const tables = body.getTables();
  for (let t = 0; t < tables.length; t++) {
    const table = tables[t];
    let templateRow = null;
    let rowType = "";

    for (let r = 0; r < table.getNumRows(); r++) {
      const row = table.getRow(r);
      const text = row.getText();
      
      if (text.indexOf("{{NO}}") !== -1 && text.indexOf("{{URAIAN}}") !== -1 && text.indexOf("{{QTY}}") !== -1 && text.indexOf("{{SATUAN}}") !== -1 && text.indexOf("{{HARGA}}") === -1) {
        templateRow = row;
        rowType = "pemesanan";
        break;
      } else if (text.indexOf("{{NO}}") !== -1 && text.indexOf("{{URAIAN}}") !== -1 && text.indexOf("{{SATUAN}}") !== -1 && text.indexOf("{{QTY}}") !== -1 && row.getNumCells() >= 8) {
        templateRow = row;
        rowType = "lampiran";
        break;
      } else if (text.indexOf("{{URAIAN}}") !== -1 && text.indexOf("{{QTY}}") !== -1 && text.indexOf("{{SATUAN}}") !== -1 && text.indexOf("{{HARGA}}") !== -1) {
        templateRow = row;
        rowType = "penerimaan";
        break;
      }
    }

    if (templateRow) {
      const rowIndex = table.getChildIndex(templateRow);
      
      items.forEach((item, idx) => {
        const clonedRow = templateRow.copy();
        
        for (let c = 0; c < clonedRow.getNumCells(); c++) {
          const cell = clonedRow.getCell(c);
          
          if (rowType === "pemesanan") {
            cell.replaceText("{{NO}}", (idx + 1).toString());
            cell.replaceText("{{URAIAN}}", item.nama);
            cell.replaceText("{{QTY}}", item.qty.toString());
            cell.replaceText("{{SATUAN}}", item.satuan);
          } else if (rowType === "lampiran") {
            cell.replaceText("{{NO}}", (idx + 1).toString());
            cell.replaceText("{{URAIAN}}", item.nama);
            cell.replaceText("{{SATUAN}}", item.satuan);
            cell.replaceText("{{QTY}}", item.qty.toString());
          } else if (rowType === "penerimaan") {
            cell.replaceText("{{NO}}", (idx + 1).toString());
            cell.replaceText("{{URAIAN}}", item.nama);
            cell.replaceText("{{QTY}}", item.qty.toString());
            cell.replaceText("{{SATUAN}}", item.satuan);
            cell.replaceText("{{HARGA}}", formatRp(item.harga));
            cell.replaceText("{{JUMLAH}}", formatRp(item.qty * item.harga));
          }
        }
        table.insertTableRow(rowIndex + idx + 1, clonedRow);
      });
      
      table.removeRow(rowIndex);
    }
  }

  const singleItemNames = items.map(x => `- ${x.nama} (${x.qty} ${x.satuan})`).join('\n');
  body.replaceText("-{{URAIAN}}", singleItemNames);
}

function populateSpjPekerjaDynamicTables(body, pekerjaList, tglMulai) {
  const formatRp = (num) => {
    return new Intl.NumberFormat('id-ID', { minimumFractionDigits: 0 }).format(num);
  };

  let list = pekerjaList;
  if (typeof list === 'string') {
    try { list = JSON.parse(list); } catch(e) { list = []; }
  }
  if (!Array.isArray(list)) list = [];

  // Calculate global summary values for replacements
  const countL = list.filter(w => w.gender === 'Laki-laki').length;
  const countP = list.filter(w => w.gender === 'Perempuan').length;
  const countRtm = list.filter(w => w.vulnerability && (w.vulnerability.toLowerCase().includes('miskin') || w.vulnerability.toUpperCase() === 'RTM' || w.vulnerability === 'Rentan / Difabel')).length;
  const countPenganggur = list.filter(w => w.vulnerability && w.vulnerability.toLowerCase().includes('penganggur')).length;
  const totalHariKerja = Math.round(list.reduce((sum, w) => sum + sumWorkerAttendance(w.kehadiran, w.hadir), 0) * 100) / 100;

  // Perform global body replacements for footer totals
  body.replaceText('{{PEKERJA_L}}', countL.toString());
  body.replaceText('{{PEKERJA_P}}', countP.toString());
  body.replaceText('{{JUMLAH_RTM}}', countRtm.toString());
  body.replaceText('{{JUMLAH_PENGANGGUR}}', countPenganggur.toString());
  body.replaceText('{{TOTAL_HARI_KERJA}}', formatHokDisplay(totalHariKerja));

  // Perform global body replacements for date headers
  if (tglMulai) {
    const months = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
    const start = new Date(tglMulai);
    for (let d = 1; d <= 7; d++) {
      const curr = new Date(start);
      curr.setDate(start.getDate() + (d - 1));
      const dayNum = String(curr.getDate()).padStart(2, '0');
      const monthName = months[curr.getMonth()];
      body.replaceText(`{{TGL_${d}}}`, `${dayNum} ${monthName}`);
    }
  } else {
    for (let d = 1; d <= 7; d++) {
      body.replaceText(`{{TGL_${d}}}`, `H${d}`);
    }
  }

  const tables = body.getTables();
  for (let t = 0; t < tables.length; t++) {
    const table = tables[t];
    let templateRow = null;
    let tableType = ''; // 'calon', 'absen', 'bayar'

    for (let r = 0; r < table.getNumRows(); r++) {
      const row = table.getRow(r);
      const rowText = row.getText();
      if (rowText.indexOf("{{NAMA_PEKERJA}}") !== -1) {
        templateRow = row;
        if (rowText.indexOf("{{KLASIFIKASI}}") !== -1) {
          tableType = 'calon';
        } else if (rowText.indexOf("{{H_1}}") !== -1) {
          tableType = 'absen';
        } else if (rowText.indexOf("{{UPAH_HARIAN}}") !== -1) {
          tableType = 'bayar';
        }
        break;
      }
    }

    if (templateRow && tableType) {
      const rowIndex = table.getChildIndex(templateRow);
      list.forEach((pek, idx) => {
        const clonedRow = templateRow.copy();
        
        const hadirCount = sumWorkerAttendance(pek.kehadiran, pek.hadir);
        const dailyRate = pek.harian !== undefined ? pek.harian : (pek.rate || 0);
        const totalPay = Math.round(dailyRate * hadirCount);
        const jkText = pek.gender === 'Laki-laki' ? 'L' : (pek.gender === 'Perempuan' ? 'P' : (pek.gender || ''));
        
        clonedRow.replaceText('{{NO}}', (idx + 1).toString());
        clonedRow.replaceText('{{NAMA_PEKERJA}}', pek.nama || '');
        clonedRow.replaceText('{{STATUS}}', pek.role || '');
        clonedRow.replaceText('{{JK}}', jkText);

        if (tableType === 'calon') {
          let klasifikasiText = pek.vulnerability || '';
          if (klasifikasiText.toLowerCase().includes('miskin')) {
            klasifikasiText = 'RTM';
          } else if (klasifikasiText.toLowerCase().includes('penganggur')) {
            klasifikasiText = 'Penganggur';
          }
          clonedRow.replaceText('{{KLASIFIKASI}}', klasifikasiText);
        } else if (tableType === 'absen') {
          for (let d = 1; d <= 7; d++) {
            const attVal = Array.isArray(pek.kehadiran) ? getAttendanceValue(pek.kehadiran[d - 1]) : 0;
            const attLabel = attVal > 0 ? formatHokDisplay(attVal) : '-';
            clonedRow.replaceText(`{{H_${d}}}`, attLabel);
          }
          clonedRow.replaceText('{{HARI_KERJA}}', formatHokDisplay(hadirCount));
        } else if (tableType === 'bayar') {
          let ttdL = '';
          let ttdR = '';

          if ((idx + 1) % 2 !== 0) {
            ttdL = `${idx + 1}.`;
            ttdR = '';
          } else {
            ttdL = '';
            ttdR = `${idx + 1}.`;
          }
          
          clonedRow.replaceText('{{HARI_KERJA}}', formatHokDisplay(hadirCount));
          clonedRow.replaceText('{{UPAH_HARIAN}}', formatRp(dailyRate));
          clonedRow.replaceText('{{TOTAL_UPAH_PEK}}', formatRp(totalPay));
          clonedRow.replaceText('{{TTD_L}}', ttdL);
          clonedRow.replaceText('{{TTD_R}}', ttdR);
        }

        table.insertTableRow(rowIndex + idx + 1, clonedRow);
      });
      table.removeRow(rowIndex);
    }
  }
}

function injectSupplierKops(body, dataObj, allData) {
  try {
    const folder = DriveApp.getFolderById(FOLDER_KOP_ID);
    
    const s1Name = dataObj.suppliers[0]?.nama;
    const s1 = allData.supplier.find(s => s.nama === s1Name);
    if (s1) {
      const files1 = folder.getFilesByName(`KOP_SUPPLIER_${s1.id}.png`);
      if (files1.hasNext()) {
        const blob1 = files1.next().getBlob();
        const pos1 = body.findText('{{KOP_1}}');
        if (pos1) {
          const elem = pos1.getElement();
          const para = elem.getParent().asParagraph();
          elem.setText('');
          const img = para.appendInlineImage(blob1);
          img.setWidth(500);
          img.setHeight(80);
          para.setAlignment(DocumentApp.HorizontalAlignment.CENTER);
        }
      } else {
        body.replaceText('{{KOP_1}}', '');
      }
    }

    const s2Name = dataObj.suppliers[1]?.nama;
    const s2 = allData.supplier.find(s => s.nama === s2Name);
    if (s2) {
      const files2 = folder.getFilesByName(`KOP_SUPPLIER_${s2.id}.png`);
      if (files2.hasNext()) {
        const blob2 = files2.next().getBlob();
        const pos2 = body.findText('{{KOP_2}}');
        if (pos2) {
          const elem = pos2.getElement();
          const para = elem.getParent().asParagraph();
          elem.setText('');
          const img = para.appendInlineImage(blob2);
          img.setWidth(500);
          img.setHeight(80);
          para.setAlignment(DocumentApp.HorizontalAlignment.CENTER);
        }
      } else {
        body.replaceText('{{KOP_2}}', '');
      }
    }
  } catch(e) {
    Logger.log('Gagal injeksi kop supplier lelang: ' + e.toString());
  }
}

function injectCustomKop(body, supplierId) {
  try {
    const folder = DriveApp.getFolderById(FOLDER_KOP_ID);
    const files = folder.getFilesByName(`KOP_SUPPLIER_${supplierId}.png`);
    
    if (files.hasNext()) {
      const kopFile = files.next();
      const imageBlob = kopFile.getBlob();
      
      const positions = ['{{KOP_SURAT}}', '{{KOP_SURAT_IMAGE}}'];
      
      positions.forEach(tag => {
        const position = body.findText(tag);
        if (position) {
          const textElement = position.getElement();
          const parentParagraph = textElement.getParent().asParagraph();
          
          textElement.setText('');
          const inlineImg = parentParagraph.appendInlineImage(imageBlob);
          
          inlineImg.setWidth(500);
          inlineImg.setHeight(80);
          parentParagraph.setAlignment(DocumentApp.HorizontalAlignment.CENTER);
        }
      });
    } else {
      body.replaceText('{{KOP_SURAT}}', '');
      body.replaceText('{{KOP_SURAT_IMAGE}}', '');
    }
  } catch(e) {
    Logger.log('Gagal injeksi kop surat: ' + e.toString());
  }
}

function populateBastDynamicTables(body, dataObj, allData) {
  const formatRp = (num) => {
    return new Intl.NumberFormat('id-ID', { minimumFractionDigits: 0 }).format(num);
  };

  const tables = body.getTables();
  
  // Upaya pemulihan data kegiatan untuk data BAST lama
  let kegiatanName = dataObj.kegiatan || '';
  let kegiatanId = dataObj.kegiatanId || '';
  
  if (!kegiatanName && dataObj.uraian) {
    const match = dataObj.uraian.match(/kegiatan\s*:\s*(.+)$/i) || dataObj.uraian.match(/kegiatan\s+(.+)$/i);
    if (match) {
      kegiatanName = match[1].trim();
    } else {
      kegiatanName = dataObj.uraian.trim();
    }
  }

  if (kegiatanName) {
    const matchKeg = allData.kegiatan.find(k => k.nama.toString().trim().toLowerCase() === kegiatanName.toString().trim().toLowerCase() || k.id.toString().trim().toLowerCase() === kegiatanName.toString().trim().toLowerCase());
    if (matchKeg) {
      kegiatanId = matchKeg.id;
      kegiatanName = matchKeg.nama;
    }
  }

  let jenis = dataObj.jenis || 'barang';
  let items = [];

  if (jenis === 'barang' || jenis === 'gabungan') {
    const matchingProcurements = allData.procurements.filter(p => {
      const matchById = kegiatanId && p.kegiatanId && p.kegiatanId.toString() === kegiatanId.toString();
      const matchByName = kegiatanName && p.kegiatan && p.kegiatan.toString().trim().toLowerCase() === kegiatanName.toString().trim().toLowerCase();
      return matchById || matchByName;
    });

    matchingProcurements.forEach(p => {
      let pItems = p.items;
      if (typeof pItems === 'string') {
        try { pItems = JSON.parse(pItems); } catch(e) { pItems = []; }
      }
      if (Array.isArray(pItems)) {
        pItems.forEach(it => {
          items.push({
            nama: it.nama || '-',
            qty: it.qty || 0,
            satuan: it.satuan || '',
            harga: it.harga || 0,
            total: it.total || (it.qty * it.harga) || 0,
            penyedia: p.penyedia || '-'
          });
        });
      }
    });
  }

  if (jenis === 'pekerja' || jenis === 'gabungan') {
    const matchingWorkers = allData.workers.filter(w => {
      return kegiatanName && w.proyek && w.proyek.toString().trim().toLowerCase() === kegiatanName.toString().trim().toLowerCase();
    });

    const roleSummary = {};
    matchingWorkers.forEach(w => {
      let detailsList = w.details;
      if (typeof detailsList === 'string') {
        try { detailsList = JSON.parse(detailsList); } catch(e) { detailsList = []; }
      }
      if (Array.isArray(detailsList)) {
        detailsList.forEach(it => {
          const role = it.role || 'Pekerja';
          const qty = sumWorkerAttendance(it.kehadiran, it.hadir);
          const harga = it.harian || 0;
          const total = Math.round(qty * harga);
          if (!roleSummary[role]) {
            roleSummary[role] = { hok: 0, total: 0 };
          }
          roleSummary[role].hok += qty;
          roleSummary[role].total += total;
        });
      }
    });

    for (let role in roleSummary) {
      const summaryData = roleSummary[role];
      if (summaryData.hok > 0 || summaryData.total > 0) {
        const avgHarga = summaryData.hok > 0 ? Math.round(summaryData.total / summaryData.hok) : 0;
        items.push({
          nama: `Upah Tenaga Kerja - ${role}`,
          qty: summaryData.hok,
          satuan: 'HOK',
          harga: avgHarga,
          total: summaryData.total,
          penyedia: 'Swakelola Masyarakat'
        });
      }
    }
  }

  let grandTotal = items.reduce((sum, it) => sum + it.total, 0);

  // Ganti placeholder di seluruh body jika ada {{TOTAL_ALL}}
  body.replaceText("{{TOTAL_ALL}}", formatRp(grandTotal));

  for (let t = 0; t < tables.length; t++) {
    const table = tables[t];
    let templateRow = null;

    for (let r = 0; r < table.getNumRows(); r++) {
      const row = table.getRow(r);
      const text = row.getText();
      
      // Deteksi baris template barang BAST
      if (text.indexOf("{{NO}}") !== -1 && text.indexOf("{{URAIAN}}") !== -1 && text.indexOf("{{QTY}}") !== -1 && text.indexOf("{{SATUAN}}") !== -1 && (text.indexOf("{{JUMLAH}}") !== -1 || text.indexOf("{{HARGA}}") !== -1)) {
        templateRow = row;
        break;
      }
    }

    if (templateRow) {
      const rowIndex = table.getChildIndex(templateRow);
      
      items.forEach((item, idx) => {
        const clonedRow = templateRow.copy();
        const bobotVal = grandTotal > 0 ? ((item.total / grandTotal) * 100).toFixed(2).replace('.', ',') + '%' : '0%';
        
        for (let c = 0; c < clonedRow.getNumCells(); c++) {
          const cell = clonedRow.getCell(c);
          cell.replaceText("{{NO}}", (idx + 1).toString());
          cell.replaceText("{{URAIAN}}", item.nama);
          cell.replaceText("{{QTY}}", item.qty.toString());
          cell.replaceText("{{SATUAN}}", item.satuan);
          cell.replaceText("{{HARGA}}", formatRp(item.harga));
          cell.replaceText("{{JUMLAH}}", formatRp(item.total));
          cell.replaceText("{{BOBOT}}", bobotVal);
          cell.replaceText("{{SUPPLIER}}", item.penyedia);
        }
        
        table.insertTableRow(rowIndex + idx + 1, clonedRow);
      });

      table.removeRow(rowIndex);
    }
  }
}

function convertDateToText(dateStr) {
  if (!dateStr) return '';
  const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const months = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];
  
  const d = new Date(dateStr);
  const dayName = days[d.getDay()];
  const dateNum = d.getDate();
  const monthName = months[d.getMonth()];
  const yearNum = d.getFullYear();
  
  const terbilang = (num) => {
    const angka = ['', 'Satu', 'Dua', 'Tiga', 'Empat', 'Lima', 'Enam', 'Tujuh', 'Delapan', 'Sembilan', 'Sepuluh', 'Sebelas'];
    if (num < 12) return angka[num];
    if (num < 20) return terbilang(num - 10) + ' Belas';
    if (num < 100) {
      const puluh = Math.floor(num / 10);
      const sisa = num % 10;
      return angka[puluh] + ' Puluh' + (sisa ? ' ' + terbilang(sisa) : '');
    }
    if (num === 100) return 'Seratus';
    return num.toString(); // Fallback
  };
  
  const terbilangTahun = (year) => {
    if (year === 2026) return 'Dua Ribu Dua Puluh Enam';
    if (year === 2027) return 'Dua Ribu Dua Puluh Tujuh';
    if (year === 2028) return 'Dua Ribu Dua Puluh Delapan';
    if (year === 2029) return 'Dua Ribu Dua Puluh Sembilan';
    if (year === 2030) return 'Dua Ribu Tiga Puluh';
    if (year === 2024) return 'Dua Ribu Dua Puluh Empat';
    if (year === 2025) return 'Dua Ribu Dua Puluh Lima';
    
    const ribuan = Math.floor(year / 1000);
    const sisaRibu = year % 1000;
    const puluhan = sisaRibu % 100;
    return terbilang(ribuan) + ' Ribu' + (puluhan ? ' ' + terbilang(puluhan) : '');
  };

  return `${dayName} tanggal ${terbilang(dateNum)} bulan ${monthName} tahun ${terbilangTahun(yearNum)}`;
}

function terbilangRupiah(nominal) {
  const angka = ['', 'Satu', 'Dua', 'Tiga', 'Empat', 'Lima', 'Enam', 'Tujuh', 'Delapan', 'Sembilan', 'Sepuluh', 'Sebelas'];
  
  const konversi = (num) => {
    if (num < 12) return angka[num];
    if (num < 20) return konversi(num - 10) + ' Belas';
    if (num < 100) {
      const puluh = Math.floor(num / 10);
      const sisa = num % 10;
      return angka[puluh] + ' Puluh' + (sisa ? ' ' + konversi(sisa) : '');
    }
    if (num < 200) return 'Seratus ' + konversi(num - 100);
    if (num < 1000) {
      const ratus = Math.floor(num / 100);
      const sisa = num % 100;
      return konversi(ratus) + ' Ratus' + (sisa ? ' ' + konversi(sisa) : '');
    }
    if (num < 2000) return 'Seribu ' + konversi(num - 1000);
    if (num < 1000000) {
      const ribu = Math.floor(num / 1000);
      const sisa = num % 1000;
      return konversi(ribu) + ' Ribu' + (sisa ? ' ' + konversi(sisa) : '');
    }
    if (num < 1000000000) {
      const juta = Math.floor(num / 1000000);
      const sisa = num % 1000000;
      return konversi(juta) + ' Juta' + (sisa ? ' ' + konversi(sisa) : '');
    }
    if (num < 1000000000000) {
      const milyar = Math.floor(num / 1000000000);
      const sisa = num % 1000000000;
      return konversi(milyar) + ' Milyar' + (sisa ? ' ' + konversi(sisa) : '');
    }
    return num.toString();
  };

  const cleanNominal = Math.floor(nominal);
  if (cleanNominal === 0) return 'Nol Rupiah';
  return konversi(cleanNominal) + ' Rupiah';
}

function generateExcelRekap(startDate, endDate, type, format, filterKegiatan, allTime, selectedYear, userRole, forceOverwrite) {
  try {
    format = (format || 'excel').toLowerCase();
    forceOverwrite = !!forceOverwrite;
    if (format === 'pdf' && userRole) {
      const r = userRole.toString().toLowerCase();
      if (r.includes('kepala') || r.includes('kades')) {
        return { success: false, message: 'Akses ditolak: Kepala Desa hanya memiliki hak akses melihat data dan tidak diizinkan membuat laporan PDF.' };
      }
    }
    type = (type || 'barang').toLowerCase();
    allTime = !!allTime;
    filterKegiatan = (filterKegiatan || '').trim();

    const allData = getAllData(selectedYear);
    let rows = [];
    let headers = [];
    let filename = "";

    const normalizeDateStr = (d) => {
      if (!d) return '';
      if (d instanceof Date) {
        let y = d.getFullYear();
        let m = String(d.getMonth() + 1).padStart(2, '0');
        let day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
      }
      let str = String(d).trim();
      if (str.length >= 10 && /^\d{4}-\d{2}-\d{2}/.test(str)) {
        return str.substring(0, 10);
      }
      try {
        let parsed = new Date(str);
        if (!isNaN(parsed.getTime())) {
          let y = parsed.getFullYear();
          let m = String(parsed.getMonth() + 1).padStart(2, '0');
          let day = String(parsed.getDate()).padStart(2, '0');
          return `${y}-${m}-${day}`;
        }
      } catch(e) {}
      return str;
    };

    const cleanStart = normalizeDateStr(startDate);
    const cleanEnd = normalizeDateStr(endDate);

    const formatTglIndo = (str) => {
      if (!str) return '-';
      try {
        const d = new Date(str);
        if (isNaN(d.getTime())) return str;
        const months = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
        return `${String(d.getDate()).padStart(2, '0')} ${months[d.getMonth()]} ${d.getFullYear()}`;
      } catch(e) {
        return str;
      }
    };

    const formatRp = (num) => {
      return 'Rp ' + (Number(num) || 0).toLocaleString('id-ID');
    };

    if (type === 'barang') {
      headers = ['No', 'Nomor SPJ', 'Tanggal', 'Kegiatan Proyek', 'Penyedia / Supplier', 'Rincian Belanja Barang', 'Total Belanja (Rp)'];
      let cleanKeg = filterKegiatan ? filterKegiatan.replace(/[^a-zA-Z0-9_-]/g, '_') : 'Semua';
      filename = `Rekap_SPJ_Barang_${cleanKeg}_${allTime ? 'Semua_Waktu' : cleanStart + '_sd_' + cleanEnd}`;
      
      let dataList = (allData.procurements || []).filter(p => {
        if (filterKegiatan) {
          let pKeg = (p.kegiatan || '').trim().toLowerCase();
          let match = pKeg === filterKegiatan.toLowerCase() ||
                      (p.kegiatanId && String(p.kegiatanId).trim() === filterKegiatan);
          if (!match) return false;
        }
        if (allTime) return true;
        let tgl = normalizeDateStr(p.tanggal || p.tglCair || p.tglPesan || '');
        return (!cleanStart || tgl >= cleanStart) && (!cleanEnd || tgl <= cleanEnd);
      });

      dataList.forEach((p, idx) => {
        let itemsList = p.items;
        if (typeof itemsList === 'string') {
          try { itemsList = JSON.parse(itemsList); } catch(e) { itemsList = []; }
        }
        let itemsStr = '-';
        if (Array.isArray(itemsList) && itemsList.length > 0) {
          itemsStr = itemsList.map((it, i) => `${i + 1}. ${it.nama || '-'} (${it.qty || 0} ${it.satuan || ''} @ ${formatRp(it.harga || 0)})`).join('\n');
        }

        let tglDisplay = formatTglIndo(p.tanggal || p.tglCair || p.tglPesan);
        rows.push([
          idx + 1,
          p.no || '-',
          tglDisplay,
          p.kegiatan || '-',
          p.penyedia || '-',
          itemsStr,
          Number(p.total) || 0
        ]);
      });

    } else if (type === 'pekerja') {
      headers = ['No', 'Nomor SPJ Upah', 'Tanggal Bayar', 'Kegiatan Proyek', 'PKA Pelaksana', 'Jumlah Pekerja', 'Siklus / Hari Kerja', 'Upah Kotor (Rp)', 'Pot. Pajak (Rp)', 'Upah Bersih (Rp)'];
      let cleanKeg = filterKegiatan ? filterKegiatan.replace(/[^a-zA-Z0-9_-]/g, '_') : 'Semua';
      filename = `Rekap_SPJ_Upah_Pekerja_${cleanKeg}_${allTime ? 'Semua_Waktu' : cleanStart + '_sd_' + cleanEnd}`;

      let dataList = (allData.workers || []).filter(w => {
        if (filterKegiatan) {
          let wKeg = (w.proyek || w.kegiatan || '').trim().toLowerCase();
          let match = wKeg === filterKegiatan.toLowerCase() ||
                      (w.kegiatanId && String(w.kegiatanId).trim() === filterKegiatan);
          if (!match) return false;
        }
        if (allTime) return true;
        let tgl = normalizeDateStr(w.tglBayar || w.tglMulai || '');
        return (!cleanStart || tgl >= cleanStart) && (!cleanEnd || tgl <= cleanEnd);
      });

      dataList.forEach((w, idx) => {
        let tglDisplay = formatTglIndo(w.tglBayar || w.tglMulai);
        let qtyVal = Number(w.qty) || 0;
        if (!qtyVal && w.details) {
          try {
            let parsed = typeof w.details === 'string' ? JSON.parse(w.details) : w.details;
            if (Array.isArray(parsed)) qtyVal = parsed.length;
          } catch(e) {}
        }
        if (!qtyVal) qtyVal = 1;

        let siklusText = '-';
        if (w.siklus) {
          siklusText = `${w.siklus} Siklus (${w.hari || (w.siklus * 7)} Hari)`;
        } else if (w.hari) {
          siklusText = `${w.hari} Hari`;
        }

        rows.push([
          idx + 1,
          w.no || '-',
          tglDisplay,
          w.proyek || w.kegiatan || '-',
          w.nama || '-',
          `${qtyVal} Orang`,
          siklusText,
          Number(w.kotor) || 0,
          Number(w.pajakNilai) || 0,
          Number(w.net) || 0
        ]);
      });
    } else if (type === 'kegiatan') {
      let cleanKegName = filterKegiatan ? filterKegiatan.replace(/[^a-zA-Z0-9_-]/g, '_') : 'Semua';
      filename = `Laporan_Per_Kegiatan_${cleanKegName}_${allTime ? 'Semua_Waktu' : cleanStart + '_sd_' + cleanEnd}`;
    } else if (type === 'fisik') {
      let cleanKegName = filterKegiatan ? filterKegiatan.replace(/[^a-zA-Z0-9_-]/g, '_') : 'Semua';
      let yrSuffix = (selectedYear && selectedYear !== 'all') ? `TA_${selectedYear}_` : '';
      filename = `Laporan_Kegiatan_Fisik_PKT_${yrSuffix}${cleanKegName}_${allTime ? 'Semua_Waktu' : cleanStart + '_sd_' + cleanEnd}`;
    }

    let destFolder = DriveApp.getRootFolder();
    if (FOLDER_PDF_ID) {
      try {
        const rootPdf = DriveApp.getFolderById(FOLDER_PDF_ID);
        destFolder = getOrCreateModulePdfFolder(rootPdf, 'rekap');
      } catch(e) {}
    }

    // Khusus format PDF: jika belum forceOverwrite, cek apakah file PDF dengan nama sama sudah ada di folder PDF
    const pdfTargetNames = [
      filename + '.pdf',
      filename.replace('_sd_', '_to_') + '.pdf'
    ];

    if (format === 'pdf' && !forceOverwrite) {
      let existingPdf = null;
      for (let i = 0; i < pdfTargetNames.length; i++) {
        try {
          if (destFolder) {
            const it = destFolder.getFilesByName(pdfTargetNames[i]);
            while (it.hasNext()) {
              const f = it.next();
              if (!f.isTrashed()) {
                existingPdf = f;
                break;
              }
            }
          }
          if (existingPdf) break;
        } catch(errCheck) {}
      }

      if (existingPdf) {
        let updatedAtStr = '';
        try {
          updatedAtStr = Utilities.formatDate(existingPdf.getLastUpdated(), Session.getScriptTimeZone() || 'Asia/Jakarta', 'dd/MM/yyyy HH:mm');
        } catch(errDt) {}
        return {
          success: true,
          alreadyExists: true,
          format: 'pdf',
          filename: filename,
          existingFileName: existingPdf.getName(),
          existingUpdatedAt: updatedAtStr,
          pdfUrl: existingPdf.getUrl(),
          previewUrl: `https://drive.google.com/file/d/${existingPdf.getId()}/preview`,
          downloadUrl: existingPdf.getDownloadUrl()
        };
      }
    }

    // Hapus berkas lama sesuai format yang diekspor (timpa/gantikan dengan file baru agar tidak menumpuk di Drive)
    const namesToClean = format === 'pdf'
      ? pdfTargetNames
      : [
          filename,
          filename + '.xlsx',
          filename.replace('_sd_', '_to_'),
          filename.replace('_sd_', '_to_') + '.xlsx'
        ];

    let deletedOldCount = 0;
    namesToClean.forEach(name => {
      try {
        if (destFolder) {
          const folderFiles = destFolder.getFilesByName(name);
          while (folderFiles.hasNext()) {
            const oldFile = folderFiles.next();
            if (!oldFile.isTrashed()) {
              oldFile.setTrashed(true);
              deletedOldCount++;
            }
          }
        }
      } catch(errF) {}

      try {
        const rootFiles = DriveApp.getRootFolder().getFilesByName(name);
        while (rootFiles.hasNext()) {
          const oldRoot = rootFiles.next();
          if (!oldRoot.isTrashed()) {
            oldRoot.setTrashed(true);
            deletedOldCount++;
          }
        }
      } catch(errR) {}
    });

    const tempFile = SpreadsheetApp.create(filename);
    const sheet = tempFile.getActiveSheet();
    sheet.setName(type === 'fisik' ? 'LAPORAN' : (type === 'kegiatan' ? 'Laporan Kegiatan' : 'Rekapitulasi'));
    sheet.clear();

    if (type === 'fisik') {
      const lastCol = 28; // A s/d AB
      if (sheet.getMaxColumns() < lastCol) {
        sheet.insertColumnsAfter(sheet.getMaxColumns(), lastCol - sheet.getMaxColumns());
      }
      const tahunLbl = (selectedYear && selectedYear !== 'all') ? `TAHUN ANGGARAN ${selectedYear}` : 'SEMUA TAHUN ANGGARAN';
      const titleText = `LAPORAN REALISASI KEGIATAN FISIK & PADAT KARYA TUNAI (PKT) — ${tahunLbl}`;
      const periodText = allTime
        ? 'Periode Transaksi: Seluruh Riwayat Kegiatan (Akumulatif)'
        : `Periode Transaksi: ${formatTglIndo(cleanStart)} s/d ${formatTglIndo(cleanEnd)}`;

      // Baris 1: Judul
      sheet.getRange(1, 1).setValue(titleText);
      sheet.getRange(1, 1, 1, lastCol)
           .merge()
           .setFontFamily('Arial')
           .setFontSize(13)
           .setFontWeight('bold')
           .setHorizontalAlignment('center')
           .setVerticalAlignment('middle')
           .setFontColor('#0f172a');
      sheet.setRowHeight(1, 30);

      // Baris 2: Subjudul
      sheet.getRange(2, 1).setValue(periodText + (filterKegiatan ? `   |   Filter Kegiatan: ${filterKegiatan}` : ''));
      sheet.getRange(2, 1, 1, lastCol)
           .merge()
           .setFontFamily('Arial')
           .setFontSize(9.5)
           .setFontStyle('italic')
           .setHorizontalAlignment('center')
           .setVerticalAlignment('middle')
           .setFontColor('#475569');
      sheet.setRowHeight(2, 20);
      sheet.setRowHeight(3, 8);

      // Header bertingkat Baris 4 & Baris 5 (persis struktur LAPORAN KEGIATAN FISIK)
      const hRow1 = 4;
      const hRow2 = 5;
      sheet.getRange(hRow1, 1, 2, lastCol).setValues([
        [
          'NO', 'Nama Kegiatan', 'SUMBER DANA', 'Lokasi',
          'Rencana', '', '', '', '', '', '',
          'Realisasi', '', '', '', '', '', '',
          'Detail Realisasi PKT', '', '', '', '', '', '', '', '',
          'Sisa Anggaran'
        ],
        [
          '', '', '', '',
          'Anggaran (Rp)', 'Anggaran Material', 'Anggaran HOK', 'P', 'L', 'T', 'Unit',
          'Belanja', 'Material', 'HOK', 'P', 'L', 'T', 'Unit',
          'Tukang OH', 'Pekerja OH', 'Jumlah Tukang', 'Jumlah Pekerja', 'Jumlah Hari Kerja', 'LK', 'Pr', 'Penganggur', 'RTM',
          ''
        ]
      ]);

      // Merge header bertingkat
      sheet.getRange(hRow1, 1, 2, 1).merge();  // NO
      sheet.getRange(hRow1, 2, 2, 1).merge();  // Nama Kegiatan
      sheet.getRange(hRow1, 3, 2, 1).merge();  // SUMBER DANA
      sheet.getRange(hRow1, 4, 2, 1).merge();  // Lokasi
      sheet.getRange(hRow1, 5, 1, 7).merge();  // Rencana (E:K)
      sheet.getRange(hRow1, 12, 1, 7).merge(); // Realisasi (L:R)
      sheet.getRange(hRow1, 19, 1, 9).merge(); // Detail Realisasi PKT (S:AA)
      sheet.getRange(hRow1, 28, 2, 1).merge(); // Sisa Anggaran (AB)

      // Styling Header
      sheet.getRange(hRow1, 1, 2, lastCol)
           .setFontFamily('Arial')
           .setFontSize(8.5)
           .setFontWeight('bold')
           .setHorizontalAlignment('center')
           .setVerticalAlignment('middle')
           .setWrap(true)
           .setBorder(true, true, true, true, true, true, '#94a3b8', SpreadsheetApp.BorderStyle.SOLID);

      // Warna kelompok header agar sangat mudah dibaca
      sheet.getRange(hRow1, 1, 2, 4).setBackground('#1e293b').setFontColor('#ffffff');
      sheet.getRange(hRow1, 5, 1, 7).setBackground('#1d4ed8').setFontColor('#ffffff');
      sheet.getRange(hRow2, 5, 1, 7).setBackground('#dbeafe').setFontColor('#1e3a8a');
      sheet.getRange(hRow1, 12, 1, 7).setBackground('#047857').setFontColor('#ffffff');
      sheet.getRange(hRow2, 12, 1, 7).setBackground('#d1fae5').setFontColor('#065f46');
      sheet.getRange(hRow1, 19, 1, 9).setBackground('#b45309').setFontColor('#ffffff');
      sheet.getRange(hRow2, 19, 1, 9).setBackground('#fef3c7').setFontColor('#78350f');
      sheet.getRange(hRow1, 28, 2, 1).setBackground('#334155').setFontColor('#ffffff');

      sheet.setRowHeight(hRow1, 24);
      sheet.setRowHeight(hRow2, 30);

      // Filter daftar kegiatan fisik
      let activities = (allData.kegiatan || []).filter(k => String(k.isFisik || '').trim().toLowerCase() !== 'tidak');
      if (filterKegiatan) {
        activities = activities.filter(k =>
          (k.nama || '').trim().toLowerCase() === filterKegiatan.toLowerCase() ||
          (k.id && String(k.id).trim() === filterKegiatan)
        );
      } else if (selectedYear && selectedYear !== 'all') {
        activities = activities.filter(k => !k.tahun || parseInt(k.tahun, 10) === parseInt(selectedYear, 10));
      } else if (!allTime) {
        let yr = null;
        if (cleanStart && cleanStart.length >= 4) yr = parseInt(cleanStart.substring(0, 4), 10);
        else if (cleanEnd && cleanEnd.length >= 4) yr = parseInt(cleanEnd.substring(0, 4), 10);
        if (yr) {
          activities = activities.filter(k => !k.tahun || parseInt(k.tahun, 10) === yr);
        }
      }

      const startDataRow = 6;
      const parseNumOrDash = (val) => {
        if (val === '' || val === null || val === undefined || val === '-') return '-';
        const n = Number(val);
        return isNaN(n) ? String(val) : n;
      };

      if (activities.length === 0) {
        sheet.getRange(startDataRow, 1).setValue('Belum ada data kegiatan fisik pada periode / filter yang dipilih.');
        sheet.getRange(startDataRow, 1, 1, lastCol)
             .merge()
             .setFontFamily('Arial')
             .setFontSize(9)
             .setFontStyle('italic')
             .setFontColor('#64748b')
             .setHorizontalAlignment('center')
             .setVerticalAlignment('middle')
             .setBackground('#f8fafc')
             .setBorder(true, true, true, true, true, true, '#cbd5e1', SpreadsheetApp.BorderStyle.SOLID);
        sheet.setRowHeight(startDataRow, 30);
      } else {
        const fisikRows = [];

        activities.forEach((k, idx) => {
          const rNum = startDataRow + idx;
          const kegNama = (k.nama || '').trim();
          const kegId = String(k.id || '').trim();
          const pagu = Number(k.pagu) || 0;
          const paguMat = (k.paguMaterial !== '' && k.paguMaterial !== undefined && k.paguMaterial !== null) ? (Number(k.paguMaterial) || 0) : 0;
          const paguHok = (k.paguHok !== '' && k.paguHok !== undefined && k.paguHok !== null) ? (Number(k.paguHok) || 0) : 0;

          // Akumulasi realisasi material dari procurements
          const procs = (allData.procurements || []).filter(p => {
            const matchKeg = (kegId && p.kegiatanId && String(p.kegiatanId).trim() === kegId) ||
                             ((p.kegiatan || '').trim().toLowerCase() === kegNama.toLowerCase());
            if (!matchKeg) return false;
            if (allTime) return true;
            const tgl = normalizeDateStr(p.tanggal || p.tglCair || p.tglPesan || '');
            return (!cleanStart || tgl >= cleanStart) && (!cleanEnd || tgl <= cleanEnd);
          });
          const realMat = procs.reduce((s, p) => s + (Number(p.total) || 0), 0);

          // Akumulasi realisasi HOK (net) & detail PKT dari workers
          const works = (allData.workers || []).filter(w => {
            const matchKeg = (w.proyek || w.kegiatan || '').trim().toLowerCase() === kegNama.toLowerCase();
            if (!matchKeg) return false;
            if (allTime) return true;
            const tgl = normalizeDateStr(w.tglBayar || w.tglMulai || '');
            return (!cleanStart || tgl >= cleanStart) && (!cleanEnd || tgl <= cleanEnd);
          });

          let realHok = 0;
          let tukangOH = 0;
          let pekerjaOH = 0;
          const uniqueWorkers = {};
          const activeDateSet = new Set();
          let fallbackDaysSum = 0;

          works.forEach((w, wIdx) => {
            realHok += (Number(w.net) || 0);
            let detailsList = w.details;
            if (typeof detailsList === 'string') {
              try { detailsList = JSON.parse(detailsList); } catch(e) { detailsList = []; }
            }

            if (Array.isArray(detailsList) && detailsList.length > 0) {
              const tglMulaiStr = normalizeDateStr(w.tglMulai || '');
              const startDt = tglMulaiStr ? new Date(tglMulaiStr + 'T00:00:00') : null;
              const activeDayIdxInThisSpj = new Set();

              detailsList.forEach((pek, pIdx) => {
                const roleCat = classifyWorkerRole(pek.role);
                const oh = sumWorkerAttendance(pek.kehadiran, pek.hadir);
                if (roleCat === 'tukang') tukangOH += oh;
                else pekerjaOH += oh;

                if (Array.isArray(pek.kehadiran)) {
                  pek.kehadiran.forEach((v, dIdx) => {
                    if (getAttendanceValue(v) > 0) {
                      activeDayIdxInThisSpj.add(dIdx);
                      if (startDt && !isNaN(startDt.getTime())) {
                        const dt = new Date(startDt.getTime());
                        dt.setDate(dt.getDate() + dIdx);
                        const iso = `${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,'0')}-${String(dt.getDate()).padStart(2,'0')}`;
                        activeDateSet.add(iso);
                      }
                    }
                  });
                }

                // Dedup tenaga kerja per nama + kategori peran
                const normName = String(pek.nama || '').trim().toLowerCase();
                const uniqKey = normName ? `${normName}||${roleCat}` : `anon_${wIdx}_${pIdx}||${roleCat}`;
                if (!uniqueWorkers[uniqKey]) {
                  uniqueWorkers[uniqKey] = {
                    roleCat: roleCat,
                    gender: String(pek.gender || '').trim().toLowerCase(),
                    vuln: String(pek.vulnerability || '').trim().toLowerCase()
                  };
                }
              });

              if (!(startDt && !isNaN(startDt.getTime()))) {
                fallbackDaysSum += (activeDayIdxInThisSpj.size || Number(w.hari) || 0);
              }
            } else {
              // Fallback data workers legacy tanpa details
              const qtyVal = Number(w.qty) || 0;
              const hariVal = Number(w.hari) || 0;
              pekerjaOH += qtyVal * hariVal;
              fallbackDaysSum += hariVal;
              for (let q = 0; q < qtyVal; q++) {
                uniqueWorkers[`legacy_${wIdx}_${q}`] = { roleCat: 'pekerja', gender: 'laki-laki', vuln: '' };
              }
            }
          });

          let jmlTukang = 0, jmlPekerja = 0, jmlLk = 0, jmlPr = 0, jmlPenganggur = 0, jmlRtm = 0;
          Object.keys(uniqueWorkers).forEach(uk => {
            const u = uniqueWorkers[uk];
            if (u.roleCat === 'tukang') jmlTukang++;
            else jmlPekerja++;
            if (u.gender === 'perempuan' || u.gender === 'p') jmlPr++;
            else if (u.gender === 'laki-laki' || u.gender === 'l') jmlLk++;
            if (u.vuln.includes('penganggur')) jmlPenganggur++;
            if (u.vuln.includes('miskin') || u.vuln === 'rtm' || u.vuln.includes('rentan')) jmlRtm++;
          });

          const jmlHariKerja = activeDateSet.size > 0 ? activeDateSet.size : fallbackDaysSum;
          tukangOH = Math.round(tukangOH * 100) / 100;
          pekerjaOH = Math.round(pekerjaOH * 100) / 100;

          fisikRows.push([
            idx + 1,
            kegNama || '-',
            k.sumber || '-',
            k.lokasi || '-',
            pagu,
            paguMat,
            paguHok,
            parseNumOrDash(k.rencanaP),
            parseNumOrDash(k.rencanaL),
            parseNumOrDash(k.rencanaT),
            k.rencanaUnit || '-',
            `=M${rNum}+N${rNum}`, // Realisasi Belanja (rumus)
            realMat,
            realHok,
            parseNumOrDash(k.realisasiP),
            parseNumOrDash(k.realisasiL),
            parseNumOrDash(k.realisasiT),
            k.realisasiUnit || k.rencanaUnit || '-',
            tukangOH,
            pekerjaOH,
            jmlTukang,
            jmlPekerja,
            jmlHariKerja,
            jmlLk,
            jmlPr,
            jmlPenganggur,
            jmlRtm,
            `=E${rNum}-L${rNum}` // Sisa Anggaran (rumus)
          ]);
        });

        const numDataRows = fisikRows.length;
        const endDataRow = startDataRow + numDataRows - 1;
        sheet.getRange(startDataRow, 1, numDataRows, lastCol).setValues(fisikRows);

        const dataRange = sheet.getRange(startDataRow, 1, numDataRows, lastCol);
        dataRange.setFontFamily('Arial')
                 .setFontSize(8.5)
                 .setFontColor('#0f172a')
                 .setVerticalAlignment('middle')
                 .setBorder(true, true, true, true, true, true, '#cbd5e1', SpreadsheetApp.BorderStyle.SOLID);

        for (let i = 0; i < numDataRows; i++) {
          const rIdx = startDataRow + i;
          sheet.setRowHeight(rIdx, 26);
          if (i % 2 === 1) {
            sheet.getRange(rIdx, 1, 1, lastCol).setBackground('#f8fafc');
          }
        }

        // Perataan & format angka
        sheet.getRange(startDataRow, 1, numDataRows, 1).setHorizontalAlignment('center');
        sheet.getRange(startDataRow, 2, numDataRows, 1).setHorizontalAlignment('left').setWrap(true);
        sheet.getRange(startDataRow, 3, numDataRows, 2).setHorizontalAlignment('center').setWrap(true);
        // Nominal Rupiah (E:G, L:N, AB)
        sheet.getRange(startDataRow, 5, numDataRows, 3).setNumberFormat('#,##0').setHorizontalAlignment('right');
        sheet.getRange(startDataRow, 12, numDataRows, 3).setNumberFormat('#,##0').setHorizontalAlignment('right');
        sheet.getRange(startDataRow, 28, numDataRows, 1).setNumberFormat('#,##0').setHorizontalAlignment('right');
        // Dimensi (H:K, O:R)
        sheet.getRange(startDataRow, 8, numDataRows, 3).setNumberFormat('#,##0.##').setHorizontalAlignment('center');
        sheet.getRange(startDataRow, 11, numDataRows, 1).setHorizontalAlignment('center');
        sheet.getRange(startDataRow, 15, numDataRows, 3).setNumberFormat('#,##0.##').setHorizontalAlignment('center');
        sheet.getRange(startDataRow, 18, numDataRows, 1).setHorizontalAlignment('center');
        // PKT (S:AA)
        sheet.getRange(startDataRow, 19, numDataRows, 2).setNumberFormat('#,##0.##').setHorizontalAlignment('center');
        sheet.getRange(startDataRow, 21, numDataRows, 7).setNumberFormat('#,##0').setHorizontalAlignment('center');

        // Baris TOTAL KESELURUHAN dengan rumus =SUM(...)
        const totRow = endDataRow + 1;
        sheet.getRange(totRow, 1, 1, lastCol).setValues([[
          '', 'TOTAL KESELURUHAN', '', '',
          `=SUM(E${startDataRow}:E${endDataRow})`,
          `=SUM(F${startDataRow}:F${endDataRow})`,
          `=SUM(G${startDataRow}:G${endDataRow})`,
          '', '', '', '',
          `=SUM(L${startDataRow}:L${endDataRow})`,
          `=SUM(M${startDataRow}:M${endDataRow})`,
          `=SUM(N${startDataRow}:N${endDataRow})`,
          '', '', '', '',
          `=SUM(S${startDataRow}:S${endDataRow})`,
          `=SUM(T${startDataRow}:T${endDataRow})`,
          `=SUM(U${startDataRow}:U${endDataRow})`,
          `=SUM(V${startDataRow}:V${endDataRow})`,
          `=SUM(W${startDataRow}:W${endDataRow})`,
          `=SUM(X${startDataRow}:X${endDataRow})`,
          `=SUM(Y${startDataRow}:Y${endDataRow})`,
          `=SUM(Z${startDataRow}:Z${endDataRow})`,
          `=SUM(AA${startDataRow}:AA${endDataRow})`,
          `=SUM(AB${startDataRow}:AB${endDataRow})`
        ]]);
        sheet.getRange(totRow, 1, 1, 4).merge().setValue('TOTAL KESELURUHAN').setHorizontalAlignment('right');
        sheet.getRange(totRow, 1, 1, lastCol)
             .setFontFamily('Arial')
             .setFontSize(9)
             .setFontWeight('bold')
             .setBackground('#e2e8f0')
             .setFontColor('#0f172a')
             .setVerticalAlignment('middle')
             .setBorder(true, true, true, true, true, true, '#64748b', SpreadsheetApp.BorderStyle.SOLID);
        sheet.getRange(totRow, 5, 1, 3).setNumberFormat('#,##0').setHorizontalAlignment('right');
        sheet.getRange(totRow, 12, 1, 3).setNumberFormat('#,##0').setHorizontalAlignment('right');
        sheet.getRange(totRow, 19, 1, 2).setNumberFormat('#,##0.##').setHorizontalAlignment('center');
        sheet.getRange(totRow, 21, 1, 7).setNumberFormat('#,##0').setHorizontalAlignment('center');
        sheet.getRange(totRow, 28, 1, 1).setNumberFormat('#,##0').setHorizontalAlignment('right');
        sheet.setRowHeight(totRow, 28);

        // Baris Indikator Ringkasan (% Serapan & % HOK PKT)
        const indRow = totRow + 1;
        sheet.getRange(indRow, 1, 1, 4).merge();
        sheet.getRange(indRow, 1).setValue('INDIKATOR KINERJA').setHorizontalAlignment('right');
        sheet.getRange(indRow, 5, 1, 7).merge();
        sheet.getRange(indRow, 5).setFormula(`="Rencana HOK: "&TEXT(IF(E${totRow}>0,G${totRow}/E${totRow},0),"0.0%")`).setHorizontalAlignment('center');
        sheet.getRange(indRow, 12, 1, 7).merge();
        sheet.getRange(indRow, 12).setFormula(`="Serapan: "&TEXT(IF(E${totRow}>0,L${totRow}/E${totRow},0),"0.0%")&"  |  Porsi HOK PKT: "&TEXT(IF(L${totRow}>0,N${totRow}/L${totRow},0),"0.0%")`).setHorizontalAlignment('center');
        sheet.getRange(indRow, 19, 1, 9).merge();
        sheet.getRange(indRow, 19).setFormula(`="Total OH: "&TEXT(S${totRow}+T${totRow},"#,##0.##")&" OH  |  Total Tenaga Kerja: "&(U${totRow}+V${totRow})&" Orang"`).setHorizontalAlignment('center');
        sheet.getRange(indRow, 28, 1, 1).setFormula(`=IF(E${totRow}>0,AB${totRow}/E${totRow},0)`).setNumberFormat('0.0%').setHorizontalAlignment('right');
        sheet.getRange(indRow, 1, 1, lastCol)
             .setFontFamily('Arial')
             .setFontSize(8.5)
             .setFontWeight('bold')
             .setFontStyle('italic')
             .setBackground('#f1f5f9')
             .setFontColor('#1e293b')
             .setVerticalAlignment('middle')
             .setBorder(true, true, true, true, true, true, '#94a3b8', SpreadsheetApp.BorderStyle.SOLID);
        sheet.setRowHeight(indRow, 24);
      }

      // Lebar kolom proporsional untuk 28 kolom
      const colWidths = [
        34, 240, 82, 78,                // A-D: NO, Nama, Sumber, Lokasi
        95, 92, 88, 46, 42, 40, 42,     // E-K: Rencana
        95, 92, 88, 46, 42, 40, 42,     // L-R: Realisasi
        54, 54, 52, 52, 54, 36, 36, 56, 42, // S-AA: PKT
        95                              // AB: Sisa Anggaran
      ];
      colWidths.forEach((w, i) => sheet.setColumnWidth(i + 1, w));
      // Hanya bekukan baris header (1..5); jangan freeze kolom karena ada sel merge horizontal (judul & total)
      sheet.setFrozenRows(hRow2);

    } else if (type === 'kegiatan') {
      const titleText = 'LAPORAN REALISASI PER-KEGIATAN (PENGADAAN & UPAH)';
      const periodText = allTime ? 'Periode: Seluruh Riwayat Kegiatan (Akumulatif)' : `Periode Transaksi: ${formatTglIndo(cleanStart)} s/d ${formatTglIndo(cleanEnd)}`;
      const lastCol = 7;

      sheet.getRange(1, 1).setValue(titleText);
      sheet.getRange(1, 1, 1, lastCol)
           .merge()
           .setFontFamily('Arial')
           .setFontSize(14)
           .setFontWeight('bold')
           .setHorizontalAlignment('center')
           .setVerticalAlignment('middle')
           .setFontColor('#0f172a');
      sheet.setRowHeight(1, 32);

      sheet.getRange(2, 1).setValue(periodText);
      sheet.getRange(2, 1, 1, lastCol)
           .merge()
           .setFontFamily('Arial')
           .setFontSize(10)
           .setFontStyle('italic')
           .setHorizontalAlignment('center')
           .setVerticalAlignment('middle')
           .setFontColor('#475569');
      sheet.setRowHeight(2, 22);

      sheet.setRowHeight(3, 12);

      let activities = allData.kegiatan || [];
      if (filterKegiatan) {
        activities = activities.filter(k => (k.nama || '').trim().toLowerCase() === filterKegiatan.toLowerCase());
        if (activities.length === 0) {
          activities = [{ nama: filterKegiatan, pagu: 0, lokasi: '-', output: '-' }];
        }
      } else if (selectedYear && selectedYear !== 'all') {
        activities = activities.filter(k => !k.tahun || parseInt(k.tahun, 10) === parseInt(selectedYear, 10));
      } else if (!allTime) {
        let yr = null;
        if (cleanStart && cleanStart.length >= 4) yr = parseInt(cleanStart.substring(0, 4), 10);
        else if (cleanEnd && cleanEnd.length >= 4) yr = parseInt(cleanEnd.substring(0, 4), 10);
        if (yr) {
          activities = activities.filter(k => !k.tahun || parseInt(k.tahun, 10) === yr);
        }
      }

      let curRow = 4;

      if (activities.length === 0) {
        sheet.getRange(curRow, 1).setValue('Belum ada data kegiatan terdaftar.');
        sheet.getRange(curRow, 1, 1, lastCol)
             .merge()
             .setFontFamily('Arial')
             .setFontStyle('italic')
             .setFontColor('#64748b')
             .setHorizontalAlignment('center')
             .setVerticalAlignment('middle')
             .setBackground('#f8fafc');
        sheet.setRowHeight(curRow, 32);
      }

      activities.forEach((k, kIdx) => {
        let kegNama = k.nama || `Kegiatan ${kIdx + 1}`;
        let pagu = Number(k.pagu) || 0;
        let lokasi = k.lokasi || '-';
        let output = k.output || '-';

        // Filter Transaksi Barang untuk Kegiatan ini
        let procs = (allData.procurements || []).filter(p => {
          let matchKeg = (p.kegiatan || '').trim().toLowerCase() === kegNama.trim().toLowerCase();
          if (!matchKeg) return false;
          if (allTime) return true;
          let tgl = normalizeDateStr(p.tanggal || p.tglCair || p.tglPesan || '');
          return (!cleanStart || tgl >= cleanStart) && (!cleanEnd || tgl <= cleanEnd);
        });

        // Filter Transaksi Upah untuk Kegiatan ini
        let works = (allData.workers || []).filter(w => {
          let matchKeg = (w.proyek || w.kegiatan || '').trim().toLowerCase() === kegNama.trim().toLowerCase();
          if (!matchKeg) return false;
          if (allTime) return true;
          let tgl = normalizeDateStr(w.tglBayar || w.tglMulai || '');
          return (!cleanStart || tgl >= cleanStart) && (!cleanEnd || tgl <= cleanEnd);
        });

        // Banner Judul Kegiatan
        sheet.getRange(curRow, 1).setValue(`KEGIATAN ${kIdx + 1}: ${kegNama.toUpperCase()}`);
        sheet.getRange(curRow, 1, 1, lastCol)
             .merge()
             .setFontFamily('Arial')
             .setFontSize(11)
             .setFontWeight('bold')
             .setBackground('#1e293b')
             .setFontColor('#ffffff')
             .setVerticalAlignment('middle');
        sheet.setRowHeight(curRow, 28);
        curRow++;

        // Metadata Kegiatan (Lokasi, Pagu, Output)
        sheet.getRange(curRow, 1).setValue(`Lokasi: ${lokasi}   |   Pagu Anggaran: ${formatRp(pagu)}   |   Target Output: ${output}`);
        sheet.getRange(curRow, 1, 1, lastCol)
             .merge()
             .setFontFamily('Arial')
             .setFontSize(9)
             .setBackground('#334155')
             .setFontColor('#f1f5f9')
             .setVerticalAlignment('middle');
        sheet.setRowHeight(curRow, 22);
        curRow++;

        // Bagian A: Pengadaan Barang
        sheet.getRange(curRow, 1).setValue('A. PENGADAAN BARANG / MATERIAL (BERDASARKAN TOKO / PENYEDIA)');
        sheet.getRange(curRow, 1, 1, lastCol)
             .merge()
             .setFontFamily('Arial')
             .setFontSize(9.5)
             .setFontWeight('bold')
             .setBackground('#e2e8f0')
             .setFontColor('#0f172a')
             .setVerticalAlignment('middle');
        sheet.setRowHeight(curRow, 24);
        curRow++;

        // Header Tabel Barang
        sheet.getRange(curRow, 1, 1, lastCol).setValues([
          ['No', 'Rincian Barang / Material', 'Penyedia / Toko', 'Volume', 'Satuan', 'Harga Satuan (Rp)', 'Total Belanja (Rp)']
        ]);
        sheet.getRange(curRow, 1, 1, lastCol)
             .setFontFamily('Arial')
             .setFontSize(9)
             .setFontWeight('bold')
             .setBackground('#f8fafc')
             .setFontColor('#334155')
             .setHorizontalAlignment('center')
             .setVerticalAlignment('middle')
             .setBorder(true, true, true, true, true, true, '#cbd5e1', SpreadsheetApp.BorderStyle.SOLID);
        sheet.setRowHeight(curRow, 26);
        curRow++;

        // Kelompokkan per toko
        let tokoMap = {};
        procs.forEach(p => {
          let tokoName = (p.penyedia || 'Tanpa Toko / Lainnya').trim();
          if (!tokoMap[tokoName]) {
            tokoMap[tokoName] = {
              nama: tokoName,
              noSpj: p.no || '-',
              tgl: p.tanggal || p.tglCair || p.tglPesan || '',
              items: [],
              total: 0
            };
          }
          let itemsList = p.items;
          if (typeof itemsList === 'string') {
            try { itemsList = JSON.parse(itemsList); } catch(e) { itemsList = []; }
          }
          if (Array.isArray(itemsList) && itemsList.length > 0) {
            itemsList.forEach(it => {
              let itQty = Number(it.qty) || 1;
              let itHarga = Number(it.harga) || 0;
              let itTotal = Number(it.total) || (itQty * itHarga);
              tokoMap[tokoName].items.push({
                nama: it.nama || '-',
                qty: itQty,
                satuan: it.satuan || '',
                harga: itHarga,
                total: itTotal
              });
              tokoMap[tokoName].total += itTotal;
            });
          } else {
            let pTotal = Number(p.total) || 0;
            tokoMap[tokoName].items.push({
              nama: 'Pengadaan Belanja Barang',
              qty: 1,
              satuan: 'Paket',
              harga: pTotal,
              total: pTotal
            });
            tokoMap[tokoName].total += pTotal;
          }
        });

        let totalBarang = 0;
        let tokoKeys = Object.keys(tokoMap);

        if (tokoKeys.length > 0) {
          let bItemNo = 1;
          tokoKeys.forEach(tKey => {
            let tk = tokoMap[tKey];
            totalBarang += tk.total;

            // Subheader toko
            sheet.getRange(curRow, 1).setValue(`Toko: ${tk.nama} (SPJ: ${tk.noSpj} | Tanggal: ${formatTglIndo(tk.tgl)})`);
            sheet.getRange(curRow, 1, 1, lastCol)
                 .merge()
                 .setFontFamily('Arial')
                 .setFontSize(9)
                 .setFontWeight('bold')
                 .setBackground('#f1f5f9')
                 .setFontColor('#0284c7')
                 .setVerticalAlignment('middle')
                 .setBorder(true, true, true, true, true, true, '#e2e8f0', SpreadsheetApp.BorderStyle.SOLID);
            sheet.setRowHeight(curRow, 22);
            curRow++;

            tk.items.forEach(it => {
              sheet.getRange(curRow, 1, 1, lastCol).setValues([
                [bItemNo++, it.nama, tk.nama, it.qty, it.satuan, it.harga, it.total]
              ]);
              sheet.getRange(curRow, 1, 1, lastCol)
                   .setFontFamily('Arial')
                   .setFontSize(8.5)
                   .setFontColor('#0f172a')
                   .setVerticalAlignment('middle')
                   .setBorder(true, true, true, true, true, true, '#f1f5f9', SpreadsheetApp.BorderStyle.SOLID);
              sheet.getRange(curRow, 1).setHorizontalAlignment('center');
              sheet.getRange(curRow, 4, 1, 2).setHorizontalAlignment('center');
              sheet.getRange(curRow, 6, 1, 2)
                   .setNumberFormat('[$Rp-421] #,##0')
                   .setHorizontalAlignment('right');
              sheet.setRowHeight(curRow, 22);
              curRow++;
            });

            // Subtotal belanja toko
            sheet.getRange(curRow, 1).setValue(`Subtotal Belanja di ${tk.nama}`);
            sheet.getRange(curRow, 1, 1, 6)
                 .merge()
                 .setFontFamily('Arial')
                 .setFontSize(8.5)
                 .setFontWeight('bold')
                 .setHorizontalAlignment('right')
                 .setVerticalAlignment('middle')
                 .setFontColor('#334155');
            sheet.getRange(curRow, 7)
                 .setValue(tk.total)
                 .setFontFamily('Arial')
                 .setFontSize(8.5)
                 .setFontWeight('bold')
                 .setNumberFormat('[$Rp-421] #,##0')
                 .setHorizontalAlignment('right')
                 .setVerticalAlignment('middle');
            sheet.getRange(curRow, 1, 1, lastCol)
                 .setBackground('#f8fafc')
                 .setBorder(true, true, true, true, true, true, '#cbd5e1', SpreadsheetApp.BorderStyle.SOLID);
            sheet.setRowHeight(curRow, 22);
            curRow++;
          });
        } else {
          sheet.getRange(curRow, 1).setValue('Belum ada transaksi belanja barang untuk kegiatan ini.');
          sheet.getRange(curRow, 1, 1, lastCol)
               .merge()
               .setFontFamily('Arial')
               .setFontSize(8.5)
               .setFontStyle('italic')
               .setFontColor('#64748b')
               .setHorizontalAlignment('center')
               .setVerticalAlignment('middle')
               .setBorder(true, true, true, true, true, true, '#e2e8f0', SpreadsheetApp.BorderStyle.SOLID);
          sheet.setRowHeight(curRow, 24);
          curRow++;
        }

        // Baris Total Belanja Barang
        sheet.getRange(curRow, 1).setValue('TOTAL BELANJA BARANG / MATERIAL (A)');
        sheet.getRange(curRow, 1, 1, 6)
             .merge()
             .setFontFamily('Arial')
             .setFontSize(9)
             .setFontWeight('bold')
             .setHorizontalAlignment('right')
             .setVerticalAlignment('middle')
             .setFontColor('#0369a1');
        sheet.getRange(curRow, 7)
             .setValue(totalBarang)
             .setFontFamily('Arial')
             .setFontSize(9)
             .setFontWeight('bold')
             .setNumberFormat('[$Rp-421] #,##0')
             .setHorizontalAlignment('right')
             .setVerticalAlignment('middle')
             .setFontColor('#0369a1');
        sheet.getRange(curRow, 1, 1, lastCol)
             .setBackground('#f0f9ff')
             .setBorder(true, true, true, true, true, true, '#bae6fd', SpreadsheetApp.BorderStyle.SOLID);
        sheet.setRowHeight(curRow, 26);
        curRow++;

        sheet.setRowHeight(curRow, 10);
        curRow++;

        // Bagian B: Upah Tenaga Kerja
        sheet.getRange(curRow, 1).setValue('B. UPAH TENAGA KERJA / PEKERJA SWAKELOLA');
        sheet.getRange(curRow, 1, 1, lastCol)
             .merge()
             .setFontFamily('Arial')
             .setFontSize(9.5)
             .setFontWeight('bold')
             .setBackground('#e2e8f0')
             .setFontColor('#0f172a')
             .setVerticalAlignment('middle');
        sheet.setRowHeight(curRow, 24);
        curRow++;

        // Header Tabel Upah
        sheet.getRange(curRow, 1, 1, lastCol).setValues([
          ['No', 'Nomor SPJ Upah / Periode Bayar', 'PKA Pelaksana', 'Jumlah Pekerja', 'Siklus / Durasi', 'Upah Kotor (Rp)', 'Upah Bersih Diterima (Rp)']
        ]);
        sheet.getRange(curRow, 1, 1, lastCol)
             .setFontFamily('Arial')
             .setFontSize(9)
             .setFontWeight('bold')
             .setBackground('#f8fafc')
             .setFontColor('#334155')
             .setHorizontalAlignment('center')
             .setVerticalAlignment('middle')
             .setBorder(true, true, true, true, true, true, '#cbd5e1', SpreadsheetApp.BorderStyle.SOLID);
        sheet.setRowHeight(curRow, 26);
        curRow++;

        let totalUpahNet = 0;
        let totalUpahKotor = 0;
        let totalUpahPajak = 0;

        if (works.length > 0) {
          works.forEach((w, wIdx) => {
            let kotor = Number(w.kotor) || 0;
            let pajak = Number(w.pajakNilai) || 0;
            let net = Number(w.net) || 0;
            totalUpahKotor += kotor;
            totalUpahPajak += pajak;
            totalUpahNet += net;

            let qtyVal = Number(w.qty) || 0;
            if (!qtyVal && w.details) {
              try {
                let parsed = typeof w.details === 'string' ? JSON.parse(w.details) : w.details;
                if (Array.isArray(parsed)) qtyVal = parsed.length;
              } catch(e) {}
            }
            if (!qtyVal) qtyVal = 1;

            let durasi = w.siklus ? `${w.siklus} Siklus` : (w.hari ? `${w.hari} Hari` : '-');

            sheet.getRange(curRow, 1, 1, lastCol).setValues([
              [wIdx + 1, `${w.no || '-'} (${formatTglIndo(w.tglBayar)})`, w.nama || '-', `${qtyVal} Orang`, durasi, kotor, net]
            ]);
            sheet.getRange(curRow, 1, 1, lastCol)
                 .setFontFamily('Arial')
                 .setFontSize(8.5)
                 .setFontColor('#0f172a')
                 .setVerticalAlignment('middle')
                 .setBorder(true, true, true, true, true, true, '#f1f5f9', SpreadsheetApp.BorderStyle.SOLID);
            sheet.getRange(curRow, 1).setHorizontalAlignment('center');
            sheet.getRange(curRow, 4, 1, 2).setHorizontalAlignment('center');
            sheet.getRange(curRow, 6, 1, 2)
                 .setNumberFormat('[$Rp-421] #,##0')
                 .setHorizontalAlignment('right');
            sheet.setRowHeight(curRow, 22);
            curRow++;
          });
        } else {
          sheet.getRange(curRow, 1).setValue('Belum ada transaksi upah pekerja untuk kegiatan ini.');
          sheet.getRange(curRow, 1, 1, lastCol)
               .merge()
               .setFontFamily('Arial')
               .setFontSize(8.5)
               .setFontStyle('italic')
               .setFontColor('#64748b')
               .setHorizontalAlignment('center')
               .setVerticalAlignment('middle')
               .setBorder(true, true, true, true, true, true, '#e2e8f0', SpreadsheetApp.BorderStyle.SOLID);
          sheet.setRowHeight(curRow, 24);
          curRow++;
        }

        // Baris Total Belanja Upah
        sheet.getRange(curRow, 1).setValue('TOTAL BELANJA UPAH PEKERJA (B)');
        sheet.getRange(curRow, 1, 1, 6)
             .merge()
             .setFontFamily('Arial')
             .setFontSize(9)
             .setFontWeight('bold')
             .setHorizontalAlignment('right')
             .setVerticalAlignment('middle')
             .setFontColor('#0369a1');
        sheet.getRange(curRow, 7)
             .setValue(totalUpahNet)
             .setFontFamily('Arial')
             .setFontSize(9)
             .setFontWeight('bold')
             .setNumberFormat('[$Rp-421] #,##0')
             .setHorizontalAlignment('right')
             .setVerticalAlignment('middle')
             .setFontColor('#0369a1');
        sheet.getRange(curRow, 1, 1, lastCol)
             .setBackground('#f0f9ff')
             .setBorder(true, true, true, true, true, true, '#bae6fd', SpreadsheetApp.BorderStyle.SOLID);
        sheet.setRowHeight(curRow, 26);
        curRow++;

        sheet.setRowHeight(curRow, 10);
        curRow++;

        // Bagian C: Ringkasan Saldo & Sisa Anggaran
        let totalRealisasi = totalBarang + totalUpahNet;
        let sisaAnggaran = pagu - totalRealisasi;
        let pctRealisasi = pagu > 0 ? ((totalRealisasi / pagu) * 100).toFixed(1) : '0';

        sheet.getRange(curRow, 1).setValue('C. RINGKASAN SALDO & SISA ANGGARAN KEGIATAN');
        sheet.getRange(curRow, 1, 1, lastCol)
             .merge()
             .setFontFamily('Arial')
             .setFontSize(9.5)
             .setFontWeight('bold')
             .setBackground('#1e293b')
             .setFontColor('#ffffff')
             .setVerticalAlignment('middle');
        sheet.setRowHeight(curRow, 24);
        curRow++;

        const summaryRows = [
          ['1. Pagu Anggaran Kegiatan (DPA/APBDes)', pagu, false, '#ffffff'],
          ['2. Total Realisasi Belanja Barang / Material (A)', totalBarang, false, '#ffffff'],
          ['3. Total Realisasi Belanja Upah Pekerja (B)', totalUpahNet, false, '#ffffff'],
          ['4. Total Akumulasi Realisasi Belanja (A + B)', totalRealisasi, true, '#f8fafc'],
          ['5. SISA SALDO ANGGARAN KEGIATAN (Pagu - Realisasi)', sisaAnggaran, true, sisaAnggaran >= 0 ? '#dcfce7' : '#fee2e2']
        ];

        summaryRows.forEach(sr => {
          sheet.getRange(curRow, 1).setValue(sr[0]);
          sheet.getRange(curRow, 1, 1, 6)
               .merge()
               .setFontFamily('Arial')
               .setFontSize(9)
               .setFontWeight(sr[2] ? 'bold' : 'normal')
               .setFontColor('#0f172a')
               .setVerticalAlignment('middle');
          sheet.getRange(curRow, 7)
               .setValue(sr[1])
               .setFontFamily('Arial')
               .setFontSize(9)
               .setFontWeight(sr[2] ? 'bold' : 'normal')
               .setNumberFormat('[$Rp-421] #,##0')
               .setHorizontalAlignment('right')
               .setVerticalAlignment('middle')
               .setFontColor(sr[0].startsWith('5') ? (sisaAnggaran >= 0 ? '#15803d' : '#b91c1c') : '#0f172a');
          sheet.getRange(curRow, 1, 1, lastCol)
               .setBackground(sr[3])
               .setBorder(true, true, true, true, true, true, '#cbd5e1', SpreadsheetApp.BorderStyle.SOLID);
          sheet.setRowHeight(curRow, 24);
          curRow++;
        });

        // Persentase & Status
        let statusText = `Tingkat Penyerapan Anggaran: ${pctRealisasi}%   —   Status: ${sisaAnggaran < 0 ? 'DEFISIT / OVER BUDGET' : (totalRealisasi === 0 ? 'BELUM ADA REALISASI' : 'TERKENDALI / AMAN')}`;
        sheet.getRange(curRow, 1).setValue(statusText);
        sheet.getRange(curRow, 1, 1, lastCol)
             .merge()
             .setFontFamily('Arial')
             .setFontSize(8.5)
             .setFontStyle('italic')
             .setFontWeight('bold')
             .setFontColor(sisaAnggaran < 0 ? '#b91c1c' : '#15803d')
             .setHorizontalAlignment('center')
             .setVerticalAlignment('middle')
             .setBackground('#f8fafc')
             .setBorder(true, true, true, true, true, true, '#cbd5e1', SpreadsheetApp.BorderStyle.SOLID);
        sheet.setRowHeight(curRow, 24);
        curRow += 3;
      });

      // Atur lebar kolom untuk type 'kegiatan' agar proporsional & presisi di A4 Landscape
      sheet.setColumnWidth(1, 40);  // No
      sheet.setColumnWidth(2, 320); // Uraian Barang / Komponen
      sheet.setColumnWidth(3, 180); // Rekanan / Toko / Pelaksana
      sheet.setColumnWidth(4, 65);  // Volume
      sheet.setColumnWidth(5, 65);  // Satuan
      sheet.setColumnWidth(6, 130); // Harga Satuan
      sheet.setColumnWidth(7, 150); // Total Belanja

    } else {
      // Header Title
      const titleText = `LAPORAN REKAPITULASI ${type === 'barang' ? 'SPJ PENGADAAN BARANG / MATERIAL' : 'SPJ UPAH PEKERJA SWAKELOLA'} DESA`;
      let periodText = allTime ? 'Periode: Seluruh Riwayat Transaksi (Akumulatif)' : `Periode: ${formatTglIndo(cleanStart)} s/d ${formatTglIndo(cleanEnd)}`;
      if (filterKegiatan) {
        periodText += `   |   Kegiatan: ${filterKegiatan}`;
      } else {
        periodText += `   |   Kegiatan: Seluruh Kegiatan`;
      }
      const lastCol = headers.length;

      // Baris 1: Judul Utama
      sheet.getRange(1, 1).setValue(titleText);
      sheet.getRange(1, 1, 1, lastCol)
           .merge()
           .setFontFamily('Arial')
           .setFontSize(13)
           .setFontWeight('bold')
           .setHorizontalAlignment('center')
           .setVerticalAlignment('middle')
           .setFontColor('#0f172a');
      sheet.setRowHeight(1, 30);

      // Baris 2: Sub-judul Periode
      sheet.getRange(2, 1).setValue(periodText);
      sheet.getRange(2, 1, 1, lastCol)
           .merge()
           .setFontFamily('Arial')
           .setFontSize(10)
           .setFontStyle('italic')
           .setHorizontalAlignment('center')
           .setVerticalAlignment('middle')
           .setFontColor('#475569');
      sheet.setRowHeight(2, 22);

      // Baris 3: Spacer pemisah
      sheet.setRowHeight(3, 10);

      // Baris 4: HEADER TABEL
      const headerRow = 4;
      sheet.getRange(headerRow, 1, 1, lastCol).setValues([headers]);
      sheet.getRange(headerRow, 1, 1, lastCol)
           .setFontFamily('Arial')
           .setFontSize(10)
           .setFontWeight('bold')
           .setBackground('#1e293b') // Header Navy Gelap Resmi
           .setFontColor('#ffffff')
           .setHorizontalAlignment('center')
           .setVerticalAlignment('middle')
           .setWrap(true);
      sheet.setRowHeight(headerRow, 32);

      // Baris Data: Dimulai tepat di Baris 5
      const startDataRow = 5;
      const numDataRows = rows.length;

      if (numDataRows > 0) {
        sheet.getRange(startDataRow, 1, numDataRows, lastCol).setValues(rows);

        const dataRange = sheet.getRange(startDataRow, 1, numDataRows, lastCol);
        dataRange.setFontFamily('Arial')
                 .setFontSize(9)
                 .setFontColor('#0f172a')
                 .setVerticalAlignment('middle')
                 .setWrap(true);

        // Zebra striping halus dan tinggi baris proporsional
        for (let i = 0; i < numDataRows; i++) {
          const rowIdx = startDataRow + i;
          sheet.setRowHeight(rowIdx, 26);
          if (i % 2 === 1) {
            sheet.getRange(rowIdx, 1, 1, lastCol).setBackground('#f8fafc');
          } else {
            sheet.getRange(rowIdx, 1, 1, lastCol).setBackground('#ffffff');
          }
        }

        // Format Perataan Kolom
        sheet.getRange(startDataRow, 1, numDataRows, 1).setHorizontalAlignment('center'); // No urut
        sheet.getRange(startDataRow, 3, numDataRows, 1).setHorizontalAlignment('center'); // Tanggal

        if (type === 'barang') {
          sheet.getRange(startDataRow, 2, numDataRows, 1).setHorizontalAlignment('left'); // No SPJ
          sheet.getRange(startDataRow, 4, numDataRows, 1).setHorizontalAlignment('left'); // Kegiatan
          sheet.getRange(startDataRow, 5, numDataRows, 1).setHorizontalAlignment('left'); // Penyedia
          sheet.getRange(startDataRow, 6, numDataRows, 1).setHorizontalAlignment('left'); // Rincian Barang
          sheet.getRange(startDataRow, 7, numDataRows, 1)
               .setNumberFormat('[$Rp-421] #,##0')
               .setHorizontalAlignment('right'); // Total Belanja
        } else if (type === 'pekerja') {
          sheet.getRange(startDataRow, 2, numDataRows, 1).setHorizontalAlignment('left'); // No SPJ Upah
          sheet.getRange(startDataRow, 4, numDataRows, 1).setHorizontalAlignment('left'); // Kegiatan Proyek
          sheet.getRange(startDataRow, 5, numDataRows, 1).setHorizontalAlignment('left'); // PKA Pelaksana
          sheet.getRange(startDataRow, 6, numDataRows, 2).setHorizontalAlignment('center'); // Jml Pekerja & Siklus
          sheet.getRange(startDataRow, 8, numDataRows, 3)
               .setNumberFormat('[$Rp-421] #,##0')
               .setHorizontalAlignment('right'); // Upah Kotor, Pajak, Upah Bersih
        }

        // Garis Batas Tabel (Grid borders)
        sheet.getRange(headerRow, 1, numDataRows + 1, lastCol)
             .setBorder(true, true, true, true, true, true, '#cbd5e1', SpreadsheetApp.BorderStyle.SOLID);

        // Baris TOTAL KESELURUHAN
        const totalRowIdx = startDataRow + numDataRows;
        const endDataRow = totalRowIdx - 1;

        if (type === 'barang') {
          sheet.getRange(totalRowIdx, 1, 1, lastCol).setValues([
            ['', '', '', '', '', 'TOTAL KESELURUHAN', `=SUM(G${startDataRow}:G${endDataRow})`]
          ]);
          sheet.getRange(totalRowIdx, 1, 1, lastCol)
               .setFontFamily('Arial')
               .setFontSize(10)
               .setFontWeight('bold')
               .setBackground('#f1f5f9')
               .setFontColor('#0f172a')
               .setVerticalAlignment('middle');
          sheet.getRange(totalRowIdx, 6).setHorizontalAlignment('right');
          sheet.getRange(totalRowIdx, 7)
               .setNumberFormat('[$Rp-421] #,##0')
               .setHorizontalAlignment('right');
          sheet.getRange(totalRowIdx, 1, 1, lastCol)
               .setBorder(true, true, true, true, true, true, '#94a3b8', SpreadsheetApp.BorderStyle.SOLID);
          sheet.setRowHeight(totalRowIdx, 28);
        } else if (type === 'pekerja') {
          sheet.getRange(totalRowIdx, 1, 1, lastCol).setValues([
            ['', '', '', '', '', '', 'TOTAL KESELURUHAN', `=SUM(H${startDataRow}:H${endDataRow})`, `=SUM(I${startDataRow}:I${endDataRow})`, `=SUM(J${startDataRow}:J${endDataRow})`]
          ]);
          sheet.getRange(totalRowIdx, 1, 1, lastCol)
               .setFontFamily('Arial')
               .setFontSize(10)
               .setFontWeight('bold')
               .setBackground('#f1f5f9')
               .setFontColor('#0f172a')
               .setVerticalAlignment('middle');
          sheet.getRange(totalRowIdx, 7).setHorizontalAlignment('right');
          sheet.getRange(totalRowIdx, 8, 1, 3)
               .setNumberFormat('[$Rp-421] #,##0')
               .setHorizontalAlignment('right');
          sheet.getRange(totalRowIdx, 1, 1, lastCol)
               .setBorder(true, true, true, true, true, true, '#94a3b8', SpreadsheetApp.BorderStyle.SOLID);
          sheet.setRowHeight(totalRowIdx, 28);
        }
      } else {
        // Keadaan data kosong
        const emptyMsg = filterKegiatan
          ? `Tidak ada data transaksi untuk kegiatan "${filterKegiatan}" pada periode yang dipilih.`
          : 'Tidak ada data transaksi pada periode tanggal yang dipilih.';
        sheet.getRange(startDataRow, 1).setValue(emptyMsg);
        sheet.getRange(startDataRow, 1, 1, lastCol)
             .merge()
             .setFontFamily('Arial')
             .setFontStyle('italic')
             .setFontColor('#64748b')
             .setHorizontalAlignment('center')
             .setVerticalAlignment('middle')
             .setBackground('#f8fafc');
        sheet.setRowHeight(startDataRow, 32);
        sheet.getRange(headerRow, 1, 2, lastCol)
             .setBorder(true, true, true, true, true, true, '#cbd5e1', SpreadsheetApp.BorderStyle.SOLID);
      }

      // Penentuan Lebar Kolom yang Rapi & Proporsional
      if (type === 'barang') {
        sheet.setColumnWidth(1, 40);  // No
        sheet.setColumnWidth(2, 170); // Nomor SPJ
        sheet.setColumnWidth(3, 110); // Tanggal
        sheet.setColumnWidth(4, 220); // Kegiatan Proyek
        sheet.setColumnWidth(5, 160); // Penyedia / Supplier
        sheet.setColumnWidth(6, 280); // Rincian Barang
        sheet.setColumnWidth(7, 140); // Total Belanja
      } else if (type === 'pekerja') {
        sheet.setColumnWidth(1, 40);  // No
        sheet.setColumnWidth(2, 170); // Nomor SPJ Upah
        sheet.setColumnWidth(3, 105); // Tanggal Bayar
        sheet.setColumnWidth(4, 210); // Kegiatan Proyek
        sheet.setColumnWidth(5, 140); // PKA Pelaksana
        sheet.setColumnWidth(6, 90);  // Jumlah Pekerja
        sheet.setColumnWidth(7, 110); // Siklus / Hari Kerja
        sheet.setColumnWidth(8, 125); // Upah Kotor (Rp)
        sheet.setColumnWidth(9, 95);  // Pot. Pajak (Rp)
        sheet.setColumnWidth(10, 125); // Upah Bersih (Rp)
      }

      // Bekukan (Freeze) baris header (Baris 1 s/d 4)
      sheet.setFrozenRows(headerRow);
    }

    // PENTING: Pangkas kolom dan baris kosong agar PDF render 100% presisi dan tidak mengecil ke sudut
    const targetCols = type === 'fisik' ? 28 : (type === 'pekerja' ? 10 : 7);
    const maxCols = sheet.getMaxColumns();
    if (maxCols > targetCols) {
      sheet.deleteColumns(targetCols + 1, maxCols - targetCols);
    }

    const maxRows = sheet.getMaxRows();
    const finalRowUsed = Math.max(sheet.getLastRow(), 5);
    if (maxRows > finalRowUsed) {
      sheet.deleteRows(finalRowUsed + 1, maxRows - finalRowUsed);
    }

    // Simpan semua perubahan sel ke server
    SpreadsheetApp.flush();

    const spreadsheetId = tempFile.getId();
    const xlsxUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/export?format=xlsx`;
    
    // PDF Export URL diformat agar presisi, proporsional, pas di kertas A4 Landscape
    const pdfExportUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/export?` +
      `format=pdf` +
      `&size=7` +
      `&portrait=false` +
      `&fitw=true` +
      `&gridlines=false` +
      `&printtitle=false` +
      `&sheetnames=false` +
      `&fzr=false` +
      `&top_margin=0.35` +
      `&bottom_margin=0.35` +
      `&left_margin=0.35` +
      `&right_margin=0.35` +
      `&horizontal_alignment=CENTER` +
      `&vertical_alignment=TOP` +
      `&gid=${sheet.getSheetId()}`;

    let pdfFile = null;
    let pdfUrl = '';
    let pdfDownloadUrl = pdfExportUrl;
    let previewUrl = pdfExportUrl;

    if (format === 'excel') {
      // Pindahkan spreadsheet Excel ke folder target
      if (FOLDER_PDF_ID && destFolder) {
        try {
          const file = DriveApp.getFileById(tempFile.getId());
          file.moveTo(destFolder);
        } catch (errMove) {
          console.warn('Gagal memindahkan spreadsheet ke folder: ' + errMove);
        }
      }
      try {
        const file = DriveApp.getFileById(tempFile.getId());
        file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      } catch(e) {}
    } else if (format === 'pdf') {
      try {
        Utilities.sleep(1200); // Beri waktu Drive sinkronisasi render & layout
        const token = ScriptApp.getOAuthToken();
        const pdfResp = UrlFetchApp.fetch(pdfExportUrl, {
          headers: {
            'Authorization': 'Bearer ' + token
          },
          muteHttpExceptions: true
        });

        if (pdfResp.getResponseCode() === 200) {
          const pdfBlob = pdfResp.getBlob().setName(filename + '.pdf');
          pdfFile = destFolder.createFile(pdfBlob);
          try { pdfFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch(e) {}
          pdfUrl = pdfFile.getUrl();
          pdfDownloadUrl = pdfFile.getDownloadUrl();
          previewUrl = `https://drive.google.com/file/d/${pdfFile.getId()}/preview`;

          // Hapus spreadsheet sementara karena dokumen PDF sudah berhasil diterbitkan
          try {
            DriveApp.getFileById(tempFile.getId()).setTrashed(true);
          } catch(errTrashTemp) {
            console.warn('Gagal menghapus temp spreadsheet: ' + errTrashTemp);
          }
        } else {
          console.warn("UrlFetchApp returned response code: " + pdfResp.getResponseCode());
        }
      } catch(errPdf) {
        console.warn("UrlFetchApp PDF generation failed: " + errPdf);
      }

      // Jika konversi ke PDF gagal (fallback), pertahankan spreadsheet sementara di folder
      if (!pdfFile && FOLDER_PDF_ID && destFolder) {
        try {
          const file = DriveApp.getFileById(tempFile.getId());
          file.moveTo(destFolder);
          file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
        } catch(e) {}
      }
    }

    return {
      success: true,
      alreadyExists: false,
      replacedExisting: forceOverwrite || deletedOldCount > 0,
      format: format,
      filename: filename,
      downloadUrl: format === 'pdf' ? (pdfFile ? pdfDownloadUrl : pdfExportUrl) : xlsxUrl,
      pdfUrl: pdfUrl || (pdfFile ? pdfFile.getUrl() : ''),
      previewUrl: previewUrl,
      spreadsheetUrl: format === 'pdf' ? (pdfUrl || '') : tempFile.getUrl(),
      recordCount: type === 'fisik'
        ? (allData.kegiatan || []).filter(k => String(k.isFisik || '').trim().toLowerCase() !== 'tidak').length
        : (type === 'kegiatan' ? (allData.kegiatan || []).length : rows.length)
    };
  } catch (e) {
    return { success: false, message: e.toString() };
  }
}


// ============================================================================
// PENGELOLAAN SUBFOLDER PDF PER MODUL & PEMBERSIHAN PDF TAK TERPAKAI DI DRIVE
// ============================================================================
const PDF_MODULE_FOLDER_NAMES = {
  lelang: '01_Lelang',
  spj_barang: '02_SPJ_Pengadaan',
  spj_pekerja: '03_SPJ_Pekerja',
  bast: '04_BAST',
  rekap: '05_Ekspor_Laporan',
  lainnya: '06_Lainnya'
};

function getOrCreateModulePdfFolder(rootFolder, moduleKey) {
  const folderName = PDF_MODULE_FOLDER_NAMES[moduleKey] || PDF_MODULE_FOLDER_NAMES.lainnya;
  const it = rootFolder.getFoldersByName(folderName);
  if (it.hasNext()) {
    return it.next();
  }
  return rootFolder.createFolder(folderName);
}

/**
 * Merapikan seluruh file PDF di FOLDER_PDF_ID:
 * 1. Membuat 6 subfolder modul: 01_Lelang, 02_SPJ_Pengadaan, 03_SPJ_Pekerja, 04_BAST, 05_Ekspor_Laporan, 06_Lainnya
 * 2. Memindahkan setiap file PDF yang masih terhubung (aktif) di Spreadsheet ke subfolder modulnya (tanpa mengubah URL/link!)
 * 3. Memindahkan file PDF/dokumen yang TIDAK terhubung di sheet manapun ke Sampah Google Drive (setTrashed(true))
 */
function rapikanDanBersihkanDrivePdf() {
  try {
    const ss = getDatabase();
    const rootFolder = DriveApp.getFolderById(FOLDER_PDF_ID);

    // 1. Pastikan seluruh 6 subfolder tersedia
    const folders = {};
    Object.keys(PDF_MODULE_FOLDER_NAMES).forEach(function (k) {
      folders[k] = getOrCreateModulePdfFolder(rootFolder, k);
    });

    // 2. Kumpulkan seluruh ID file PDF yang masih terhubung di semua sheet (termasuk semua tahun anggaran)
    const linkedMap = {}; // { fileId: moduleKey }
    const sheetToModule = [
      { prefix: 'auctions', moduleKey: 'lelang' },
      { prefix: 'procurements', moduleKey: 'spj_barang' },
      { prefix: 'workers', moduleKey: 'spj_pekerja' },
      { prefix: 'basts', moduleKey: 'bast' }
    ];

    const allSheets = ss.getSheets();
    allSheets.forEach(function (sh) {
      const shName = String(sh.getName() || '').trim();
      const lowerName = shName.toLowerCase();
      let matchedMod = null;
      for (let i = 0; i < sheetToModule.length; i++) {
        if (lowerName === sheetToModule[i].prefix || lowerName.indexOf(sheetToModule[i].prefix + '_') === 0) {
          matchedMod = sheetToModule[i].moduleKey;
          break;
        }
      }
      if (!matchedMod) return;

      const lastRow = sh.getLastRow();
      const lastCol = sh.getLastColumn();
      if (lastRow < 2 || lastCol < 1) return;

      const values = sh.getRange(1, 1, lastRow, lastCol).getValues();
      const headers = values[0].map(function (h) { return String(h || '').trim().toLowerCase(); });
      let pdfColIdx = headers.indexOf('pdfurl');
      if (pdfColIdx === -1) {
        pdfColIdx = headers.findIndex(function (h) { return h.indexOf('pdf') !== -1 || h.indexOf('url') !== -1; });
      }

      for (let r = 1; r < values.length; r++) {
        if (pdfColIdx !== -1) {
          const fid = getFileIdFromUrl(String(values[r][pdfColIdx] || ''));
          if (fid) linkedMap[fid] = matchedMod;
        } else {
          // Cadangan: pindai semua kolom baris tersebut bila nama header berbeda
          for (let c = 0; c < values[r].length; c++) {
            const cellStr = String(values[r][c] || '');
            if (cellStr.indexOf('drive.google.com') !== -1) {
              const fid = getFileIdFromUrl(cellStr);
              if (fid) linkedMap[fid] = matchedMod;
            }
          }
        }
      }
    });

    // 3. Pindai file di rootFolder dan seluruh subfolder modul
    let movedCount = 0;
    let keptCount = 0;
    let trashedCount = 0;
    const processedIds = {};

    const processFolder = function (folderObj, currentModuleKey) {
      const files = folderObj.getFiles();
      while (files.hasNext()) {
        const file = files.next();
        if (file.isTrashed()) continue;
        const fid = file.getId();
        if (processedIds[fid]) continue;
        processedIds[fid] = true;

        const targetModule = linkedMap[fid];
        if (targetModule) {
          const targetFolder = folders[targetModule];
          if (currentModuleKey !== targetModule) {
            try {
              file.moveTo(targetFolder);
              movedCount++;
            } catch (eMove) {
              keptCount++;
            }
          } else {
            keptCount++;
          }
        } else {
          // File tidak ngelink di data aplikasi manapun -> pindahkan ke Sampah Drive
          try {
            file.setTrashed(true);
            trashedCount++;
          } catch (eTrash) {}
        }
      }
    };

    processFolder(rootFolder, null);
    Object.keys(folders).forEach(function (k) {
      processFolder(folders[k], k);
    });

    return {
      success: true,
      moved: movedCount,
      kept: keptCount,
      trashed: trashedCount,
      folders: Object.keys(PDF_MODULE_FOLDER_NAMES).map(function (k) { return PDF_MODULE_FOLDER_NAMES[k]; }),
      message: 'Selesai! ' + movedCount + ' PDF aktif dipindah ke subfolder modul, ' + keptCount + ' sudah rapi, dan ' + trashedCount + ' file PDF tak terpakai dihapus ke Sampah Drive.'
    };
  } catch (err) {
    return {
      success: false,
      message: 'Gagal merapikan Drive PDF: ' + err.toString()
    };
  }
}

/**
 * Mengambil isi PDF (base64) khusus untuk penampil QR Code (salinan.html)
 * agar browser dapat menempelkan watermark merah "SALINAN" di tiap halaman
 * tanpa mengubah file PDF asli di Google Drive.
 * Keamanan: hanya mengizinkan file PDF di dalam FOLDER_PDF_ID atau subfoldernya.
 */
function getPdfSalinanBase64(fileId) {
  try {
    const cleanId = String(fileId || '').trim();
    if (!/^[a-zA-Z0-9_-]{15,80}$/.test(cleanId)) {
      return { success: false, message: 'ID file PDF tidak valid.' };
    }

    const file = DriveApp.getFileById(cleanId);
    if (file.isTrashed()) {
      return { success: false, message: 'Dokumen PDF sudah dihapus atau berada di Sampah Drive.' };
    }

    // Validasi bahwa file berada di dalam FOLDER_PDF_ID atau salah satu subfoldernya
    const allowedFolderIds = {};
    allowedFolderIds[FOLDER_PDF_ID] = true;
    try {
      const rootFolder = DriveApp.getFolderById(FOLDER_PDF_ID);
      const subIt = rootFolder.getFolders();
      while (subIt.hasNext()) {
        allowedFolderIds[subIt.next().getId()] = true;
      }
    } catch (eSub) {}

    let isAllowed = false;
    const parents = file.getParents();
    while (parents.hasNext()) {
      if (allowedFolderIds[parents.next().getId()]) {
        isAllowed = true;
        break;
      }
    }
    if (!isAllowed) {
      return { success: false, message: 'Akses ditolak: file tidak berada dalam folder arsip SPJ.' };
    }

    const blob = file.getBlob();
    const mime = blob.getContentType() || 'application/pdf';
    const pdfBlob = mime === 'application/pdf' ? blob : blob.getAs('application/pdf');
    const bytes = pdfBlob.getBytes();

    return {
      success: true,
      fileName: file.getName(),
      mimeType: 'application/pdf',
      base64: Utilities.base64Encode(bytes)
    };
  } catch (err) {
    return {
      success: false,
      message: 'Gagal mengambil dokumen PDF: ' + err.toString()
    };
  }
}


// ============================================================================================
// PURE HTML-TO-PDF ENGINE (TANPA TEMPLATE GOOGLE DOCS — LELANG, SPJ BARANG, SPJ PEKERJA, BAST)
// ============================================================================================

function _pdfEsc(str) {
  return String(str === null || str === undefined ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function _pdfRp(num) {
  const n = Math.round(Number(num) || 0);
  return new Intl.NumberFormat('id-ID', { minimumFractionDigits: 0 }).format(n);
}

function _pdfParseArr(val) {
  if (Array.isArray(val)) return val;
  if (typeof val === 'string' && val.trim() !== '') {
    try {
      const p = JSON.parse(val);
      return Array.isArray(p) ? p : [];
    } catch (e) {
      return [];
    }
  }
  return [];
}

function _getSupplierKopDataUri(supplierId) {
  if (!supplierId) return '';
  try {
    const folder = DriveApp.getFolderById(FOLDER_KOP_ID);
    const files = folder.getFilesByName('KOP_SUPPLIER_' + supplierId + '.png');
    if (files.hasNext()) {
      const blob = files.next().getBlob();
      const mime = blob.getContentType() || 'image/png';
      return 'data:' + mime + ';base64,' + Utilities.base64Encode(blob.getBytes());
    }
  } catch (e) {}
  return '';
}

function _renderKopTpkHtml() {
  return `
    <div class="kop-box">
      <div class="kop-title">TIM PELAKSANA KEGIATAN (TPK)</div>
      <div class="kop-title">PENGADAAN BARANG/JASA</div>
      <div class="kop-sub">DESA TEGALSARI KECAMATAN TEGALSARI</div>
      <div class="kop-addr">Alamat: Jl. Jendral Sudirman No. 05 Tegalsari Telp. (0333) 844069</div>
      <div class="kop-city">TEGALSARI &mdash; BANYUWANGI</div>
    </div>
  `;
}

function _renderKopDesaHtml() {
  return `
    <div class="kop-box">
      <div class="kop-sub">PEMERINTAH KABUPATEN BANYUWANGI</div>
      <div class="kop-sub">KECAMATAN TEGALSARI</div>
      <div class="kop-title">DESA TEGALSARI</div>
      <div class="kop-addr">Alamat: Jl. Jendral Sudirman No. 05 Tegalsari Telp. (0333) 844069</div>
    </div>
  `;
}

function _renderKopSupplierHtml(supplierObj, fallbackName, fallbackAddr) {
  const kopUri = supplierObj ? _getSupplierKopDataUri(supplierObj.id) : '';
  if (kopUri) {
    return `<div class="kop-img-wrap"><img src="${kopUri}" alt="Kop Supplier"></div>`;
  }
  const nama = (supplierObj && supplierObj.nama) || fallbackName || 'PENYEDIA BARANG/JASA';
  const addr = (supplierObj && supplierObj.alamatLengkap) || fallbackAddr || 'Tegalsari - Banyuwangi';
  const hp = (supplierObj && supplierObj.hp) ? ('Telp/HP: ' + supplierObj.hp) : '';
  return `
    <div class="kop-box">
      <div class="kop-title">${_pdfEsc(nama)}</div>
      <div class="kop-addr">${_pdfEsc(addr)} ${hp ? '&bull; ' + _pdfEsc(hp) : ''}</div>
    </div>
  `;
}

function _wrapSpjPdfHtml(title, bodyHtml, pageOrientation) {
  const orient = pageOrientation === 'landscape' ? 'A4 landscape' : 'A4 portrait';
  return `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8">
<title>${_pdfEsc(title)}</title>
<style>
  @page { size: ${orient}; margin: 14mm 16mm 14mm 16mm; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: 'Times New Roman', Times, serif;
    font-size: 10.5pt;
    line-height: 1.42;
    color: #000000;
  }
  .page-break { page-break-before: always; break-before: page; }
  .avoid-break { page-break-inside: avoid; break-inside: avoid; }
  .kop-box {
    text-align: center;
    border-bottom: 3px double #000000;
    padding-bottom: 7px;
    margin-bottom: 12px;
  }
  .kop-img-wrap {
    text-align: center;
    border-bottom: 2px solid #000000;
    padding-bottom: 6px;
    margin-bottom: 12px;
  }
  .kop-img-wrap img {
    max-width: 100%;
    max-height: 92px;
    object-fit: contain;
  }
  .kop-title { font-size: 13pt; font-weight: bold; letter-spacing: 0.4px; }
  .kop-sub { font-size: 11.5pt; font-weight: bold; letter-spacing: 0.3px; }
  .kop-addr { font-size: 9.5pt; font-style: italic; margin-top: 2px; }
  .kop-city { font-size: 10.5pt; font-weight: bold; letter-spacing: 1.2px; margin-top: 2px; }
  .doc-heading {
    text-align: center;
    margin: 6px 0 12px 0;
  }
  .doc-heading-title {
    font-size: 12pt;
    font-weight: bold;
    text-decoration: underline;
    text-transform: uppercase;
  }
  .doc-heading-no { font-size: 10.5pt; margin-top: 2px; }
  .date-right { text-align: right; margin-bottom: 8px; }
  table.meta-grid { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
  table.meta-grid td { vertical-align: top; padding: 1.5px 3px; }
  table.data-tbl {
    width: 100%;
    border-collapse: collapse;
    margin: 8px 0 10px 0;
    font-size: 9.5pt;
  }
  table.data-tbl th, table.data-tbl td {
    border: 1px solid #000000;
    padding: 4px 6px;
    vertical-align: top;
  }
  table.data-tbl thead th {
    background: #f1f5f9;
    font-weight: bold;
    text-align: center;
    vertical-align: middle;
  }
  .tc { text-align: center; }
  .tr { text-align: right; }
  .tl { text-align: left; }
  .bold { font-weight: bold; }
  .nowrap { white-space: nowrap; }
  p { margin: 0 0 8px 0; text-align: justify; }
  ol, ul { margin: 4px 0 8px 20px; padding: 0; }
  li { margin-bottom: 3px; text-align: justify; }
  table.sign-tbl {
    width: 100%;
    border-collapse: collapse;
    margin-top: 16px;
    page-break-inside: avoid;
    break-inside: avoid;
  }
  table.sign-tbl td {
    vertical-align: top;
    text-align: center;
    padding: 3px 6px;
  }
  .sign-space { height: 54px; }
  .sign-name { font-weight: bold; text-decoration: underline; }
  .tpk-list { text-align: left; display: inline-block; margin-top: 6px; font-size: 9.8pt; }
  .tpk-row { margin: 9px 0; white-space: nowrap; }
  .kwitansi-box {
    border: 2px solid #000000;
    padding: 14px 16px;
  }
  .kwitansi-title {
    text-align: center;
    font-size: 12.5pt;
    font-weight: bold;
    text-decoration: underline;
    margin: 6px 0 12px 0;
  }
  .kwitansi-amount {
    display: inline-block;
    border: 1.5px solid #000000;
    background: #f8fafc;
    padding: 4px 14px;
    font-weight: bold;
    font-size: 11.5pt;
  }
</style>
</head>
<body>
${bodyHtml}
</body>
</html>`;
}

function buildSpjPdfHtmlByType(type, dataObj, allData, rep) {
  if (type === 'lelang') return buildLelangPdfHtml(dataObj, allData, rep);
  if (type === 'spj_barang') return buildSpjBarangPdfHtml(dataObj, allData, rep);
  if (type === 'spj_pekerja') return buildSpjPekerjaPdfHtml(dataObj, allData, rep);
  if (type === 'bast') return buildBastPdfHtml(dataObj, allData, rep);
  return '';
}

// ---------- 1. LELANG TPK (SPP + SPH PER KOMPETITOR + BA EVALUASI & PENETAPAN PEMENANG) ----------
function buildLelangPdfHtml(obj, allData, rep) {
  const items = _pdfParseArr(obj.items);
  const suppliers = _pdfParseArr(obj.suppliers);
  const pages = [];

  // A. Surat Permintaan Penawaran (SPP) untuk tiap kompetitor
  suppliers.forEach(function (supItem, idx) {
    const supMaster = (allData.supplier || []).find(s => s.nama === supItem.nama || s.id === supItem.id);
    const supAlamatSingkat = (supMaster && supMaster.alamatSingkat) ? supMaster.alamatSingkat : 'TEGALSARI';
    const itemRows = items.map(function (it, i) {
      return `<tr>
        <td class="tc">${i + 1}</td>
        <td>${_pdfEsc(it.nama || '-')}</td>
        <td class="tc">${_pdfEsc(it.qty || 0)}</td>
        <td class="tc">${_pdfEsc(it.satuan || '-')}</td>
        <td class="tc">Harga+Pajak</td>
      </tr>`;
    }).join('');

    pages.push(`
      <div class="${pages.length > 0 ? 'page-break' : ''}">
        ${_renderKopTpkHtml()}
        <div class="date-right">Tegalsari, ${_pdfEsc(rep.TGL_SPP)}</div>
        <table class="meta-grid">
          <tr>
            <td style="width:14%;">Nomor</td><td style="width:2%;">:</td><td style="width:44%;">${_pdfEsc(rep.NO_SPP)}</td>
            <td style="width:40%;" rowspan="4">
              Kepada Yth.<br>
              <strong>&ldquo;${_pdfEsc(supItem.nama || ('Supplier ' + (idx + 1)))}&rdquo;</strong><br>
              Di &ndash; <u>${_pdfEsc(supAlamatSingkat)}</u>
            </td>
          </tr>
          <tr><td>Sifat</td><td>:</td><td>Segera</td></tr>
          <tr><td>Lampiran</td><td>:</td><td>-</td></tr>
          <tr><td>Perihal</td><td>:</td><td><strong>Informasi Pengadaan Material ${_pdfEsc(rep.KEGIATAN)} dari ${_pdfEsc(rep.SUMBER_DANA)} Tahun Anggaran ${_pdfEsc(rep.TAHUN_ANGGARAN)}</strong></td></tr>
        </table>
        <p>Sehubungan dengan pelaksanaan kegiatan/pekerjaan <strong>${_pdfEsc(rep.KEGIATAN)}</strong>, bersama ini kami mengundang Saudara untuk mengajukan penawaran harga pengadaan bahan/material dengan spesifikasi teknis yang kami persyaratkan sebagai berikut:</p>
        <table class="data-tbl">
          <thead>
            <tr>
              <th style="width:32px;">No.</th>
              <th>Rincian Barang / Material</th>
              <th style="width:62px;">Volume</th>
              <th style="width:62px;">Satuan</th>
              <th style="width:92px;">Keterangan</th>
            </tr>
          </thead>
          <tbody>${itemRows}</tbody>
        </table>
        <p>Apabila Saudara berminat dan bersedia melaksanakan pekerjaan pengadaan material tersebut, diminta segera mengajukan surat penawaran harga. Adapun surat penawaran dialamatkan kepada Ketua Tim Pelaksana Kegiatan (TPK) Desa Tegalsari Kecamatan Tegalsari paling lambat pada tanggal <strong>${_pdfEsc(rep.BATAS_WAKTU)}</strong>.</p>
        <p>Demikian surat permintaan penawaran ini kami sampaikan, atas perhatian dan kerjasamanya disampaikan terima kasih.</p>
        <table class="sign-tbl">
          <tr>
            <td style="width:55%;"></td>
            <td style="width:45%;">
              Tim Pelaksana Kegiatan<br>Pengadaan Barang/Jasa<br>Ketua,
              <div class="sign-space"></div>
              <div class="sign-name">${_pdfEsc(rep.KETUA_TPK)}</div>
            </td>
          </tr>
        </table>
      </div>
    `);
  });

  // B. Surat Penawaran Harga (SPH) dari tiap kompetitor
  suppliers.forEach(function (supItem, idx) {
    const supMaster = (allData.supplier || []).find(s => s.nama === supItem.nama || s.id === supItem.id);
    const tglSph = idx === 0 ? rep.TGL_S1 : (idx === 1 ? rep.TGL_S2 : rep.TGL_SPP);
    const pemilik = (supMaster && supMaster.pemilik) || (idx === 0 ? rep.DIREKTUR_1 : rep.DIREKTUR_2) || '-';
    const alamat = (supMaster && supMaster.alamatLengkap) || (idx === 0 ? rep.ALAMAT_1 : rep.ALAMAT_2) || '-';
    const tempo = (supItem.pengiriman || 0) + ' Hari Kerja';
    const bidPrices = Array.isArray(supItem.prices) ? supItem.prices : [];
    let totalBid = 0;

    const sphRows = items.map(function (it, i) {
      const qty = Number(it.qty) || 0;
      const harga = Number(bidPrices[i] !== undefined ? bidPrices[i] : (it.harga || 0)) || 0;
      const sub = qty * harga;
      totalBid += sub;
      return `<tr>
        <td class="tc">${i + 1}</td>
        <td>${_pdfEsc(it.nama || '-')}</td>
        <td class="tc">${qty}</td>
        <td class="tc">${_pdfEsc(it.satuan || '-')}</td>
        <td class="tr nowrap">${_pdfRp(harga)}</td>
        <td class="tr nowrap">${_pdfRp(sub)}</td>
        <td class="tc">Harga+Pajak</td>
      </tr>`;
    }).join('');

    const finalTotal = Number(supItem.totalBid) || totalBid;
    const terbilangTxt = terbilangAngka(Math.round(finalTotal)) + ' Rupiah';

    pages.push(`
      <div class="page-break">
        ${_renderKopSupplierHtml(supMaster, supItem.nama, alamat)}
        <div class="date-right">Tegalsari, ${_pdfEsc(tglSph)}</div>
        <table class="meta-grid">
          <tr>
            <td style="width:14%;">Nomor</td><td style="width:2%;">:</td><td style="width:44%;">-</td>
            <td style="width:40%;" rowspan="4">
              Kepada Yth.<br>
              <strong>Tim Pelaksana Kegiatan (TPK)</strong><br>
              Di &ndash; <u>Desa Tegalsari</u>
            </td>
          </tr>
          <tr><td>Sifat</td><td>:</td><td>Penting</td></tr>
          <tr><td>Lampiran</td><td>:</td><td>-</td></tr>
          <tr><td>Perihal</td><td>:</td><td><strong>Penawaran Pengadaan Material ${_pdfEsc(rep.KEGIATAN)} dari ${_pdfEsc(rep.SUMBER_DANA)} Tahun Anggaran ${_pdfEsc(rep.TAHUN_ANGGARAN)}</strong></td></tr>
        </table>
        <p>Menanggapi Surat Permintaan Penawaran (SPP) dari Tim Pelaksana Kegiatan (TPK) Desa Tegalsari Nomor: <strong>${_pdfEsc(rep.NO_SPP)}</strong> tanggal <strong>${_pdfEsc(rep.TGL_SPP)}</strong> perihal Permintaan Penawaran Harga Bahan/Material untuk proyek pembangunan fisik, maka dengan ini kami atas nama:</p>
        <table class="meta-grid" style="margin-left:14px;width:95%;">
          <tr><td style="width:26%;">Nama Perusahaan</td><td style="width:2%;">:</td><td><strong>${_pdfEsc(supItem.nama || '-')}</strong></td></tr>
          <tr><td>Alamat</td><td>:</td><td>${_pdfEsc(alamat)}</td></tr>
          <tr><td>Pimpinan/Pemilik</td><td>:</td><td><strong>${_pdfEsc(pemilik)}</strong></td></tr>
        </table>
        <p>Menyatakan sanggup dan bersedia untuk menyuplai serta mengirimkan kebutuhan bahan/material pembangunan untuk kegiatan <strong>${_pdfEsc(rep.KEGIATAN)}</strong> dengan rincian harga penawaran sebagai berikut:</p>
        <table class="data-tbl">
          <thead>
            <tr>
              <th style="width:28px;">No.</th>
              <th>Rincian</th>
              <th style="width:46px;">Qty</th>
              <th style="width:52px;">Satuan</th>
              <th style="width:80px;">Harga Satuan</th>
              <th style="width:92px;">Jumlah</th>
              <th style="width:76px;">Keterangan</th>
            </tr>
          </thead>
          <tbody>
            ${sphRows}
            <tr>
              <td colspan="5" class="tr bold">Total</td>
              <td class="tr bold nowrap">${_pdfRp(finalTotal)}</td>
              <td></td>
            </tr>
          </tbody>
        </table>
        <div class="avoid-break">
          <p>Adapun total nilai harga penawaran yang kami ajukan adalah sebesar <strong>Rp ${_pdfRp(finalTotal)}</strong> (<em>${_pdfEsc(terbilangTxt)}</em>).</p>
          <p>Kami menjamin bahwa seluruh material yang kami kirimkan memiliki kualitas terbaik sesuai spesifikasi yang diminta, dan kami sanggup menyelesaikan pengiriman barang ke lokasi fisik pembangunan dalam waktu <strong>${_pdfEsc(tempo)}</strong> setelah diterimanya Surat Pesanan resmi dari TPK.</p>
          <p>Demikian Surat Penawaran Harga ini kami ajukan dengan penuh tanggung jawab, atas perhatian dan kesempatannya kami ucapkan terima kasih.</p>
          <table class="sign-tbl">
            <tr>
              <td style="width:55%;"></td>
              <td style="width:45%;">
                Hormat Kami,<br>Direktur/Pimpinan<br><strong>${_pdfEsc(supItem.nama || '-')}</strong>
                <div class="sign-space"></div>
                <div class="sign-name">${_pdfEsc(pemilik)}</div>
              </td>
            </tr>
          </table>
        </div>
      </div>
    `);
  });

  // C. Berita Acara Evaluasi & Penetapan Pemenang
  const supHeaders = suppliers.map(s => `<th>${_pdfEsc(s.nama || '-')}</th>`).join('');
  const evalRows = items.map(function (it, i) {
    const supCells = suppliers.map(function (s) {
      const prices = Array.isArray(s.prices) ? s.prices : [];
      const h = Number(prices[i] !== undefined ? prices[i] : (it.harga || 0)) || 0;
      return `<td class="tr nowrap">${_pdfRp(h)}</td>`;
    }).join('');
    return `<tr>
      <td class="tc">${i + 1}</td>
      <td>${_pdfEsc(it.nama || '-')}</td>
      <td class="tc">${_pdfEsc(it.qty || 0)}</td>
      <td class="tc">${_pdfEsc(it.satuan || '-')}</td>
      ${supCells}
    </tr>`;
  }).join('');

  const totalCells = suppliers.map(s => `<td class="tr bold nowrap">${_pdfRp(s.totalBid || 0)}</td>`).join('');
  const tempoCells = suppliers.map(s => `<td class="tc">${_pdfEsc((s.pengiriman || 0) + ' Hari Kerja')}</td>`).join('');

  pages.push(`
    <div class="page-break">
      ${_renderKopTpkHtml()}
      <div class="date-right">Tegalsari, ${_pdfEsc(rep.TGL_EVALUASI)}</div>
      <table class="meta-grid">
        <tr>
          <td style="width:14%;">Nomor</td><td style="width:2%;">:</td><td style="width:44%;">${_pdfEsc(rep.NO_EVALUASI !== '-' ? rep.NO_EVALUASI : rep.NO_SPP)}</td>
          <td style="width:40%;" rowspan="4">
            Kepada Yth.<br>
            1. Kepala Desa Tegalsari<br>
            2. Pelaksana Kegiatan<br>
            Di &ndash; <u>TEGALSARI</u>
          </td>
        </tr>
        <tr><td>Sifat</td><td>:</td><td>Segera</td></tr>
        <tr><td>Lampiran</td><td>:</td><td>-</td></tr>
        <tr><td>Perihal</td><td>:</td><td><strong>Penetapan Penyedia Material ${_pdfEsc(rep.KEGIATAN)} dari ${_pdfEsc(rep.SUMBER_DANA)} Tahun Anggaran ${_pdfEsc(rep.TAHUN_ANGGARAN)}</strong></td></tr>
      </table>
      <p>Pada hari ini, tanggal <strong>${_pdfEsc(rep.TGL_EVALUASI)}</strong>, bertempat di Kantor Desa Tegalsari, kami yang bertanda tangan di bawah ini, Tim Pelaksana Kegiatan (TPK) Desa Tegalsari, telah melaksanakan rapat evaluasi penawaran harga dan menetapkan pemenang lelang untuk paket pekerjaan:</p>
      <table class="meta-grid" style="margin-left:14px;width:95%;">
        <tr><td style="width:24%;">Kegiatan</td><td style="width:2%;">:</td><td><strong>${_pdfEsc(rep.KEGIATAN)}</strong></td></tr>
        <tr><td>Tahun Anggaran</td><td>:</td><td>${_pdfEsc(rep.TAHUN_ANGGARAN)}</td></tr>
        <tr><td>Sumber Dana</td><td>:</td><td>${_pdfEsc(rep.SUMBER_DANA)}</td></tr>
      </table>
      <p>Berdasarkan hasil pembukaan dokumen Surat Penawaran Harga (SPH) yang masuk sebelum batas waktu penutupan, berikut adalah rincian perbandingan harga penawaran dari para supplier rekanan:</p>
      <table class="data-tbl">
        <thead>
          <tr>
            <th style="width:28px;">NO.</th>
            <th>Uraian</th>
            <th style="width:46px;">Qty</th>
            <th style="width:52px;">Satuan</th>
            ${supHeaders}
          </tr>
        </thead>
        <tbody>
          ${evalRows}
          <tr><td colspan="4" class="tr bold">Nilai Total</td>${totalCells}</tr>
          <tr><td colspan="4" class="tr bold">Waktu Pengiriman</td>${tempoCells}</tr>
        </tbody>
      </table>

      <div class="avoid-break">
        <p class="bold" style="margin-top:10px;">1. METODE DAN KRITERIA EVALUASI</p>
        <p>Evaluasi dilakukan oleh TPK dengan menggunakan metode kualifikasi teknis dan harga terendah dengan ketentuan sebagai berikut:</p>
        <ol>
          <li><strong>Kesesuaian Spesifikasi:</strong> Material yang ditawarkan wajib memenuhi standar kualitas.</li>
          <li><strong>Kriteria Harga Terendah:</strong> Penawaran harga total yang sah dan paling efisien.</li>
          <li><strong>Kapasitas Pengiriman:</strong> Sanggup menyuplai material ke lokasi proyek tanpa mengganggu target lini waktu pengerjaan fisik.</li>
        </ol>

        <p class="bold">2. KEPUTUSAN DAN PENETAPAN PEMENANG</p>
        <p>Berdasarkan matriks komparasi dan kriteria evaluasi di atas, TPK menetapkan Pemenang Lelang Pengadaan Barang/Jasa ini adalah:</p>
        <ul>
          <li>Nama Toko/Perusahaan: <strong>${_pdfEsc(rep.PEMENANG)}</strong></li>
          <li>Nilai Kontrak Final: <strong>Rp ${_pdfEsc(rep.TOTAL_MENANG)}</strong></li>
          <li>Terbilang: <em>${_pdfEsc(rep.TERBILANG_MENANG)}</em></li>
          <li>Dasar Pemilihan: ${_pdfEsc(rep.KRITERIA)}</li>
        </ul>
        <p><strong>Justifikasi Keputusan:</strong> ${_pdfEsc(rep.CATATAN_EVALUASI)}</p>

        <p class="bold">3. LEMBAR PENGESAHAN KEPUTUSAN</p>
        <p>Demikian Berita Acara ini dibuat dengan sebenar-benarnya untuk digunakan sebagaimana mestinya.</p>
        <table class="sign-tbl">
          <tr>
            <td style="width:46%;">
              Pelaksana Kegiatan
              <div class="sign-space"></div>
              <div class="sign-name">${_pdfEsc(rep.PELAKSANA)}</div>
            </td>
            <td style="width:54%;">
              Tim Pelaksana Kegiatan<br>Pengadaan Barang/Jasa
              <div class="tpk-list">
                <div class="tpk-row">1. ${_pdfEsc(rep.KETUA_TPK)} &nbsp;: ..........................</div>
                <div class="tpk-row">2. ${_pdfEsc(rep.SEKRETARIS_TPK)} &nbsp;: ..........................</div>
                <div class="tpk-row">3. ${_pdfEsc(rep.ANGGOTA_TPK)} &nbsp;: ..........................</div>
              </div>
            </td>
          </tr>
          <tr>
            <td colspan="2" style="padding-top:14px;">
              Mengetahui,<br>Kepala Desa Tegalsari
              <div class="sign-space"></div>
              <div class="sign-name">${_pdfEsc(rep.KADES)}</div>
            </td>
          </tr>
        </table>
      </div>
    </div>
  `);

  return _wrapSpjPdfHtml('SPJ Lelang - ' + rep.KEGIATAN, pages.join('\n'), 'portrait');
}

// ---------- 2. SPJ PENGADAAN BARANG (9 HALAMAN LENGKAP) ----------
function buildSpjBarangPdfHtml(obj, allData, rep) {
  const items = _pdfParseArr(obj.items);
  const supMaster = (allData.supplier || []).find(s => s.id === obj.penyediaId || s.nama === obj.penyedia);

  const pesanRows = items.map((it, i) => `
    <tr>
      <td class="tc">${i + 1}</td>
      <td>${_pdfEsc(it.nama || '-')}</td>
      <td class="tc">${_pdfEsc(it.qty || 0)}</td>
      <td class="tc">${_pdfEsc(it.satuan || '-')}</td>
      <td class="tc">Harga+Pajak</td>
    </tr>
  `).join('');

  const lampPeriksaRows = items.map((it, i) => `
    <tr>
      <td class="tc">${i + 1}</td>
      <td>${_pdfEsc(it.nama || '-')}</td>
      <td class="tc">${_pdfEsc(it.satuan || '-')}</td>
      <td class="tc">${_pdfEsc(it.qty || 0)}</td>
      <td class="tc">${_pdfEsc(it.qty || 0)}</td>
      <td class="tc">-</td>
      <td class="tc">${_pdfEsc(it.qty || 0)}</td>
      <td class="tc">100%</td>
      <td class="tc">Baik</td>
      <td class="tc">-</td>
    </tr>
  `).join('');

  const lampTerimaRows = items.map((it, i) => `
    <tr>
      <td class="tc">${i + 1}</td>
      <td>${_pdfEsc(it.nama || '-')}</td>
      <td class="tc">${_pdfEsc(it.satuan || '-')}</td>
      <td class="tc">${_pdfEsc(it.qty || 0)}</td>
      <td class="tc">${_pdfEsc(it.qty || 0)}</td>
      <td class="tc">-</td>
      <td class="tc">${_pdfEsc(it.qty || 0)}</td>
      <td class="tc">100%</td>
      <td class="tc">Diterima</td>
      <td class="tc">-</td>
    </tr>
  `).join('');

  const notaRows = items.map(it => {
    const sub = Number(it.total) || ((Number(it.qty) || 0) * (Number(it.harga) || 0));
    return `<tr>
      <td class="tc nowrap">${_pdfEsc(it.qty || 0)} ${_pdfEsc(it.satuan || '')}</td>
      <td>${_pdfEsc(it.nama || '-')}</td>
      <td class="tr nowrap">${_pdfRp(it.harga || 0)}</td>
      <td class="tr nowrap">${_pdfRp(sub)}</td>
    </tr>`;
  }).join('');

  const kwitansiRincian = items.map(it => `&ndash; ${_pdfEsc(it.nama || '-')} (${_pdfEsc(it.qty || 0)} ${_pdfEsc(it.satuan || '')})`).join('<br>');
  const kopSupplierHtml = _renderKopSupplierHtml(supMaster, rep.SUPLAYER, rep.ALAMAT_SUPLAYER);

  const html = `
    <!-- HALAMAN 1: SURAT PEMESANAN -->
    <div>
      ${_renderKopTpkHtml()}
      <div class="date-right">Tegalsari, ${_pdfEsc(rep.TGL_PEMESANAN)}</div>
      <table class="meta-grid">
        <tr>
          <td style="width:14%;">Nomor</td><td style="width:2%;">:</td><td style="width:44%;">${_pdfEsc(rep.NO_SPJ)}</td>
          <td style="width:40%;" rowspan="4">
            Kepada Yth.<br>
            <strong>&ldquo;${_pdfEsc(rep.SUPLAYER)}&rdquo;</strong><br>
            Di &ndash; <u>${_pdfEsc(rep.ALAMAT_SINGKAT_SUPLAYER || 'TEGALSARI')}</u>
          </td>
        </tr>
        <tr><td>Sifat</td><td>:</td><td>Segera</td></tr>
        <tr><td>Lampiran</td><td>:</td><td>-</td></tr>
        <tr><td>Perihal</td><td>:</td><td><strong>Pemesanan Material ${_pdfEsc(rep.KEGIATAN)} dari ${_pdfEsc(rep.SUMBER_DANA)} Tahun Anggaran ${_pdfEsc(rep.TAHUN_ANGGARAN)}</strong></td></tr>
      </table>
      <p>Sehubungan dengan pelaksanaan kegiatan/pekerjaan <strong>${_pdfEsc(rep.KEGIATAN)}</strong>, bersama ini mohon dapat dipenuhi kebutuhan pengadaan Barang/Jasa kegiatan belanja bahan pembangunan dengan rincian sebagai berikut:</p>
      <table class="data-tbl">
        <thead>
          <tr><th style="width:32px;">No.</th><th>Rincian</th><th style="width:65px;">Volume</th><th style="width:65px;">Satuan</th><th style="width:92px;">Keterangan</th></tr>
        </thead>
        <tbody>${pesanRows}</tbody>
      </table>
      <p>Demikian untuk menjadi maklum dan atas kerjasamanya disampaikan terima kasih.</p>
      <table class="sign-tbl">
        <tr>
          <td style="width:55%;"></td>
          <td style="width:45%;">
            Tim Pelaksana Kegiatan<br>Pengadaan Barang/Jasa<br>Ketua,
            <div class="sign-space"></div>
            <div class="sign-name">${_pdfEsc(rep.TPK_1)}</div>
          </td>
        </tr>
      </table>
    </div>

    <!-- HALAMAN 2: BERITA ACARA PEMERIKSAAN BARANG/JASA -->
    <div class="page-break">
      ${_renderKopTpkHtml()}
      <div class="doc-heading">
        <div class="doc-heading-title">BERITA ACARA PEMERIKSAAN BARANG/JASA</div>
        <div class="doc-heading-no">Nomor : ${_pdfEsc(rep.NO_SPJ)}</div>
      </div>
      <p>Pada hari ini <strong>${_pdfEsc(rep.HARI_PEMERIKSAAN)}</strong> tanggal <strong>${_pdfEsc(rep.TANGGAL_TERBILANG_PEMERIKSAAN)}</strong> bulan <strong>${_pdfEsc(rep.BULAN_PEMERIKSAAN)}</strong> tahun <strong>${_pdfEsc(rep.TAHUN_TERBILANG_PEMERIKSAAN)}</strong> pada pukul <strong>${_pdfEsc(rep.WAKTU_PEMERIKSAAN)} WIB</strong> bertempat di Kantor Desa Tegalsari, kami yang bertanda tangan di bawah ini, berdasarkan Surat Keputusan Kepala Desa Tegalsari Nomor: <strong>${_pdfEsc(rep.SK_TPK_1)}</strong> tanggal <strong>${_pdfEsc(rep.TGL_SK_TPK_1)}</strong> tentang Penetapan Tim Pelaksana Kegiatan Pengadaan Barang/Jasa Desa Tegalsari Tahun ${_pdfEsc(rep.TAHUN_ANGGARAN)}, telah melakukan pemeriksaan atas pekerjaan pengadaan bahan material bangunan yang dikerjakan Penyedia barang/jasa dari <strong>&ldquo;${_pdfEsc(rep.SUPLAYER)}&rdquo;</strong>. Rapat dipimpin oleh Ketua Tim Pelaksana Kegiatan Pengadaan Barang/Jasa Desa Tegalsari bersama pihak Penyedia barang/jasa dengan hasil sebagai berikut:</p>
      <ol>
        <li>Bahwa Tim Pelaksana Kegiatan Desa Tegalsari telah memeriksa dan dengan ini menyatakan <strong>MENERIMA</strong> hasil pekerjaan yang telah diserahkan oleh penyedia barang/jasa dari <strong>&ldquo;${_pdfEsc(rep.SUPLAYER)}&rdquo;</strong>.</li>
        <li>Penyedia barang/jasa dari <strong>&ldquo;${_pdfEsc(rep.SUPLAYER)}&rdquo;</strong> menerima hasil Berita Acara ini dan untuk selanjutnya segera melanjutkan ke proses berikutnya.</li>
      </ol>
      <p>Demikian Berita Acara ini dibuat untuk dipertanggungjawabkan sesuai peraturan perundang-undangan yang berlaku.</p>
      <table class="sign-tbl">
        <tr>
          <td style="width:46%;">
            Direktur/Pimpinan<br><strong>${_pdfEsc(rep.SUPLAYER)}</strong>
            <div class="sign-space"></div>
            <div class="sign-name">${_pdfEsc(rep.DIREKTUR)}</div>
          </td>
          <td style="width:54%;">
            Tim Pelaksana Kegiatan<br>Pengadaan Barang/Jasa
            <div class="tpk-list">
              <div class="tpk-row">1. ${_pdfEsc(rep.TPK_1)} &nbsp;: ..........................</div>
              <div class="tpk-row">2. ${_pdfEsc(rep.TPK_2)} &nbsp;: ..........................</div>
              <div class="tpk-row">3. ${_pdfEsc(rep.TPK_3)} &nbsp;: ..........................</div>
            </div>
          </td>
        </tr>
        <tr>
          <td colspan="2" style="padding-top:14px;">
            Pelaksana Kegiatan
            <div class="sign-space"></div>
            <div class="sign-name">${_pdfEsc(rep.PELAKSANA)}</div>
          </td>
        </tr>
      </table>
    </div>

    <!-- HALAMAN 3: LAMPIRAN BA PEMERIKSAAN -->
    <div class="page-break">
      <table class="meta-grid" style="width:65%;margin-left:auto;">
        <tr><td style="width:28%;">Lampiran</td><td style="width:3%;">:</td><td>Berita Acara Pemeriksaan Barang/Jasa</td></tr>
        <tr><td>Nomor</td><td>:</td><td>${_pdfEsc(rep.NO_SPJ)}</td></tr>
        <tr><td>Tanggal</td><td>:</td><td>${_pdfEsc(rep.TGL_PERIKSA)}</td></tr>
      </table>
      <table class="data-tbl">
        <thead>
          <tr>
            <th rowspan="2" style="width:26px;">NO</th>
            <th rowspan="2">URAIAN</th>
            <th rowspan="2" style="width:48px;">SATUAN</th>
            <th colspan="4">VOLUME</th>
            <th rowspan="2" style="width:62px;">TINGKAT<br>SELESAI (%)</th>
            <th colspan="2">KETERANGAN</th>
          </tr>
          <tr>
            <th style="width:44px;">Pesanan</th>
            <th style="width:44px;">Saat ini</th>
            <th style="width:44px;">s/d Lalu</th>
            <th style="width:44px;">s/d Kini</th>
            <th style="width:46px;">Baik</th>
            <th style="width:46px;">Tidak Baik</th>
          </tr>
          <tr style="font-size:8pt;background:#f8fafc;">
            <th>0</th><th>1</th><th>2</th><th>3</th><th>4</th><th>5</th><th>6</th><th>7</th><th>8</th><th>9</th>
          </tr>
        </thead>
        <tbody>${lampPeriksaRows}</tbody>
      </table>
      <table class="sign-tbl">
        <tr>
          <td style="width:46%;">
            Direktur/Pimpinan<br><strong>${_pdfEsc(rep.SUPLAYER)}</strong>
            <div class="sign-space"></div>
            <div class="sign-name">${_pdfEsc(rep.DIREKTUR)}</div>
          </td>
          <td style="width:54%;">
            Tim Pelaksana Kegiatan<br>Pengadaan Barang/Jasa
            <div class="tpk-list">
              <div class="tpk-row">1. ${_pdfEsc(rep.TPK_1)} &nbsp;: ..........................</div>
              <div class="tpk-row">2. ${_pdfEsc(rep.TPK_2)} &nbsp;: ..........................</div>
              <div class="tpk-row">3. ${_pdfEsc(rep.TPK_3)} &nbsp;: ..........................</div>
            </div>
          </td>
        </tr>
      </table>
    </div>

    <!-- HALAMAN 4: BERITA ACARA PENERIMAAN BARANG/JASA -->
    <div class="page-break">
      ${_renderKopTpkHtml()}
      <div class="doc-heading">
        <div class="doc-heading-title">BERITA ACARA PENERIMAAN BARANG/JASA</div>
        <div class="doc-heading-no">Nomor : ${_pdfEsc(rep.NO_SPJ)}</div>
      </div>
      <p>Pada hari ini <strong>${_pdfEsc(rep.HARI_PENERIMAAN)}</strong> tanggal <strong>${_pdfEsc(rep.TANGGAL_TERBILANG_PENERIMAAN)}</strong> bulan <strong>${_pdfEsc(rep.BULAN_PENERIMAAN)}</strong> tahun <strong>${_pdfEsc(rep.TAHUN_TERBILANG_PENERIMAAN)}</strong> kami yang bertanda tangan di bawah ini:</p>
      <table class="meta-grid" style="margin-left:14px;width:95%;">
        <tr><td style="width:18%;">Nama</td><td style="width:2%;">:</td><td><strong>${_pdfEsc(rep.TPK_1)}</strong></td></tr>
        <tr><td>Jabatan</td><td>:</td><td>Ketua Tim Pelaksana Kegiatan Pengadaan Barang/Jasa Desa Tegalsari Kecamatan Tegalsari Kabupaten Banyuwangi Tahun Anggaran ${_pdfEsc(rep.TAHUN_ANGGARAN)}</td></tr>
      </table>
      <p>Berdasarkan Surat Keputusan Kepala Desa Tegalsari tanggal <strong>${_pdfEsc(rep.TGL_SK_TPK_1)}</strong> Nomor: <strong>${_pdfEsc(rep.SK_TPK_1)}</strong> tentang Penetapan Tim Pelaksana Kegiatan Pengadaan Barang/Jasa Desa Tegalsari Tahun Anggaran ${_pdfEsc(rep.TAHUN_ANGGARAN)}, telah menerima barang yang diserahkan oleh:</p>
      <div style="text-align:center;margin:6px 0 10px 0;">
        <strong>${_pdfEsc(rep.SUPLAYER)}</strong><br>
        <span style="font-size:9.5pt;">Alamat: ${_pdfEsc(rep.ALAMAT_SUPLAYER)}</span>
      </div>
      <p>Sesuai dengan nota pengiriman barang sebagaimana tersebut di bawah ini:</p>
      <table class="data-tbl">
        <thead>
          <tr><th style="width:88px;">BANYAKNYA</th><th>NAMA BARANG</th><th style="width:92px;">HARGA SATUAN</th><th style="width:102px;">JUMLAH</th></tr>
        </thead>
        <tbody>
          ${notaRows}
          <tr><td colspan="3" class="tr bold">TOTAL</td><td class="tr bold nowrap">${_pdfEsc(rep.TOTAL_BELANJA)}</td></tr>
        </tbody>
      </table>
      <p>Demikian Berita Acara Penerimaan Barang ini dibuat untuk dipergunakan sebagaimana mestinya.</p>
      <table class="sign-tbl">
        <tr>
          <td style="width:50%;">
            Yang Menerima,<br>Tim Pelaksana Kegiatan<br>Pengadaan Barang/Jasa<br>Ketua,
            <div class="sign-space"></div>
            <div class="sign-name">${_pdfEsc(rep.TPK_1)}</div>
          </td>
          <td style="width:50%;">
            Yang Menyerahkan,<br>Penyedia Barang/Jasa<br><strong>${_pdfEsc(rep.SUPLAYER)}</strong><br>&nbsp;
            <div class="sign-space"></div>
            <div class="sign-name">${_pdfEsc(rep.DIREKTUR)}</div>
          </td>
        </tr>
        <tr>
          <td colspan="2" style="padding-top:12px;">
            Menyetujui,<br>Pelaksana Kegiatan
            <div class="sign-space"></div>
            <div class="sign-name">${_pdfEsc(rep.PELAKSANA)}</div>
          </td>
        </tr>
      </table>
    </div>

    <!-- HALAMAN 5: LAMPIRAN BA PENERIMAAN -->
    <div class="page-break">
      <table class="meta-grid" style="width:65%;margin-left:auto;">
        <tr><td style="width:28%;">Lampiran</td><td style="width:3%;">:</td><td>Berita Acara Penerimaan Barang/Jasa</td></tr>
        <tr><td>Nomor</td><td>:</td><td>${_pdfEsc(rep.NO_SPJ)}</td></tr>
        <tr><td>Tanggal</td><td>:</td><td>${_pdfEsc(rep.TGL_PENERIMAAN)}</td></tr>
      </table>
      <table class="data-tbl">
        <thead>
          <tr>
            <th rowspan="2" style="width:26px;">NO</th>
            <th rowspan="2">URAIAN</th>
            <th rowspan="2" style="width:46px;">SAT</th>
            <th colspan="4">VOLUME</th>
            <th rowspan="2" style="width:62px;">TINGKAT<br>SELESAI (%)</th>
            <th colspan="2">KETERANGAN</th>
          </tr>
          <tr>
            <th style="width:44px;">Pesanan</th>
            <th style="width:44px;">Saat ini</th>
            <th style="width:44px;">s/d Lalu</th>
            <th style="width:44px;">s/d Kini</th>
            <th style="width:52px;">Diterima</th>
            <th style="width:44px;">Ditolak</th>
          </tr>
          <tr style="font-size:8pt;background:#f8fafc;">
            <th>0</th><th>1</th><th>2</th><th>3</th><th>4</th><th>5</th><th>6</th><th>7</th><th>8</th><th>9</th>
          </tr>
        </thead>
        <tbody>${lampTerimaRows}</tbody>
      </table>
      <table class="sign-tbl">
        <tr>
          <td style="width:50%;">
            Direktur/Pimpinan<br><strong>${_pdfEsc(rep.SUPLAYER)}</strong>
            <div class="sign-space"></div>
            <div class="sign-name">${_pdfEsc(rep.DIREKTUR)}</div>
          </td>
          <td style="width:50%;">
            Tim Pelaksana Kegiatan<br>Pengadaan Barang/Jasa<br>Ketua,
            <div class="sign-space"></div>
            <div class="sign-name">${_pdfEsc(rep.TPK_1)}</div>
          </td>
        </tr>
      </table>
    </div>

    <!-- HALAMAN 6: PERMOHONAN PEMBAYARAN -->
    <div class="page-break">
      ${kopSupplierHtml}
      <div class="date-right">Tegalsari, ${_pdfEsc(rep.TGL_PERMOHONAN)}</div>
      <table class="meta-grid">
        <tr>
          <td style="width:56%;vertical-align:bottom;">Perihal : <strong>Permohonan Pembayaran</strong></td>
          <td style="width:44%;">
            Kepada Yth.<br>
            <strong>Kepala Desa Tegalsari</strong><br>
            Di &ndash; <u>TEGALSARI</u>
          </td>
        </tr>
      </table>
      <p style="margin-top:14px;">Sehubungan dengan telah kami kirimnya sebagian/seluruh kebutuhan pengadaan bahan material sesuai Nota terlampir untuk kegiatan/pekerjaan pembangunan:</p>
      <p style="text-align:center;font-weight:bold;margin:8px 0;">&ldquo;${_pdfEsc(rep.KEGIATAN)}&rdquo;</p>
      <p>Sesuai Surat Pemesanan Nomor: <strong>${_pdfEsc(rep.NO_SPJ)}</strong> tanggal <strong>${_pdfEsc(rep.TGL_PEMESANAN)}</strong>, maka bersama ini kami mengajukan permohonan pembayaran atas barang/jasa dimaksud (nota terlampir) sebesar <strong>Rp ${_pdfEsc(rep.TOTAL_BELANJA)}</strong> (<em>${_pdfEsc(rep.TERBILANG)}</em>).</p>
      <p>Demikian untuk menjadikan maklum.</p>
      <table class="sign-tbl">
        <tr>
          <td style="width:55%;"></td>
          <td style="width:45%;">
            Hormat Kami,<br><strong>${_pdfEsc(rep.SUPLAYER)}</strong>
            <div class="sign-space"></div>
            <div class="sign-name">${_pdfEsc(rep.DIREKTUR)}</div>
          </td>
        </tr>
      </table>
    </div>

    <!-- HALAMAN 7: NOTA PEMBELIAN -->
    <div class="page-break">
      ${kopSupplierHtml}
      <table class="meta-grid">
        <tr>
          <td style="width:55%;"><strong>NOTA No.</strong> ............................</td>
          <td style="width:45%;text-align:right;">
            Tegalsari, ${_pdfEsc(rep.TGL_PERMOHONAN)}<br>
            Kepada Yth. <strong>DESA TEGALSARI</strong>
          </td>
        </tr>
      </table>
      <table class="data-tbl">
        <thead>
          <tr><th style="width:88px;">BANYAKNYA</th><th>NAMA BARANG</th><th style="width:92px;">HARGA SATUAN</th><th style="width:102px;">JUMLAH</th></tr>
        </thead>
        <tbody>
          ${notaRows}
          <tr><td colspan="3" class="tr bold">TOTAL</td><td class="tr bold nowrap">${_pdfEsc(rep.TOTAL_BELANJA)}</td></tr>
        </tbody>
      </table>
      <table class="sign-tbl">
        <tr>
          <td style="width:50%;">
            Tanda Terima,<br>Tim Pelaksana Kegiatan<br>Pengadaan Barang/Jasa<br>Ketua,
            <div class="sign-space"></div>
            <div class="sign-name">${_pdfEsc(rep.TPK_1)}</div>
          </td>
          <td style="width:50%;">
            Hormat Kami,<br><strong>${_pdfEsc(rep.SUPLAYER)}</strong><br>&nbsp;<br>&nbsp;
            <div class="sign-space"></div>
            <div class="sign-name">${_pdfEsc(rep.DIREKTUR)}</div>
          </td>
        </tr>
      </table>
    </div>

    <!-- HALAMAN 8: LAPORAN HASIL PEKERJAAN -->
    <div class="page-break">
      ${_renderKopTpkHtml()}
      <div class="date-right">Tegalsari, ${_pdfEsc(rep.TGL_LAPORAN)}</div>
      <table class="meta-grid">
        <tr>
          <td style="width:14%;">Nomor</td><td style="width:2%;">:</td><td style="width:44%;">${_pdfEsc(rep.NO_SPJ)}</td>
          <td style="width:40%;" rowspan="4">
            Kepada Yth.<br>
            <strong>Pelaksana Kegiatan</strong><br>
            Desa Tegalsari<br>
            Di &ndash; <u>TEGALSARI</u>
          </td>
        </tr>
        <tr><td>Sifat</td><td>:</td><td>Segera</td></tr>
        <tr><td>Lampiran</td><td>:</td><td>-</td></tr>
        <tr><td>Perihal</td><td>:</td><td><strong>Laporan Hasil Pekerjaan</strong></td></tr>
      </table>
      <p style="margin-top:10px;">Berdasarkan Keputusan Kepala Desa Nomor: <strong>${_pdfEsc(rep.SK_TPK_1)}</strong> Tahun ${_pdfEsc(rep.TAHUN_ANGGARAN)} tentang Penetapan Tim Pelaksana Kegiatan dan Berita Acara Pemeriksaan/Penerimaan Barang/Jasa Nomor: <strong>${_pdfEsc(rep.NO_SPJ)}</strong> tanggal <strong>${_pdfEsc(rep.TGL_PERIKSA)}</strong>, maka dengan ini kami laporkan bahwa pada tanggal <strong>${_pdfEsc(rep.TGL_LAPORAN)}</strong> kegiatan pengadaan material <strong>${_pdfEsc(rep.KEGIATAN)}</strong> yang dikerjakan oleh <strong>${_pdfEsc(rep.SUPLAYER)}</strong> telah dilaksanakan mencapai <strong>100% (Seratus Persen)</strong>. Adapun dokumen sebagaimana terlampir.</p>
      <p>Demikian atas perhatiannya diucapkan terima kasih.</p>
      <table class="sign-tbl">
        <tr>
          <td style="width:55%;"></td>
          <td style="width:45%;">
            Tim Pelaksana Kegiatan<br>Pengadaan Barang/Jasa<br>Ketua,
            <div class="sign-space"></div>
            <div class="sign-name">${_pdfEsc(rep.TPK_1)}</div>
          </td>
        </tr>
      </table>
    </div>

    <!-- HALAMAN 9: TANDA BUKTI PENGELUARAN UANG (KWITANSI) -->
    <div class="page-break">
      <div class="kwitansi-box">
        <table class="meta-grid" style="margin-bottom:6px;font-size:9.5pt;">
          <tr><td style="width:18%;">Kantor Desa</td><td style="width:2%;">:</td><td>Tegalsari Kecamatan Tegalsari</td></tr>
          <tr><td>Kabupaten</td><td>:</td><td>Banyuwangi</td></tr>
        </table>
        <div class="kwitansi-title">TANDA BUKTI PENGELUARAN UANG</div>
        <table class="meta-grid">
          <tr><td style="width:24%;">Telah terima dari</td><td style="width:2%;">:</td><td><strong>Kaur Keuangan Desa Tegalsari</strong></td></tr>
          <tr><td>Uang Sebesar</td><td>:</td><td><span class="kwitansi-amount">Rp ${_pdfEsc(rep.TOTAL_BELANJA)}</span></td></tr>
          <tr><td>Terbilang</td><td>:</td><td><em>(${_pdfEsc(rep.TERBILANG)})</em></td></tr>
          <tr>
            <td>Sebagai Pembayaran</td><td>:</td>
            <td>
              Belanja Kebutuhan <strong>${_pdfEsc(rep.KEGIATAN)}</strong><br>
              <div style="font-size:9.2pt;margin-top:3px;">${kwitansiRincian}</div>
            </td>
          </tr>
        </table>
        <div class="date-right" style="margin-top:14px;">Tegalsari, ${_pdfEsc(rep.TGL_PEMBAYARAN)}</div>
        <table class="sign-tbl" style="margin-top:6px;">
          <tr>
            <td style="width:50%;">
              Yang Memberi,<br>Kaur Keuangan
              <div class="sign-space"></div>
              <div class="sign-name">${_pdfEsc(rep.BENDAHARA)}</div>
            </td>
            <td style="width:50%;">
              Yang Menerima,<br><strong>${_pdfEsc(rep.SUPLAYER)}</strong>
              <div class="sign-space"></div>
              <div class="sign-name">${_pdfEsc(rep.DIREKTUR)}</div>
            </td>
          </tr>
          <tr>
            <td colspan="2" style="padding-top:14px;">
              Mengetahui,<br><strong>KEPALA DESA TEGALSARI</strong>
              <div class="sign-space"></div>
              <div class="sign-name">${_pdfEsc(rep.KADES)}</div>
            </td>
          </tr>
        </table>
      </div>
    </div>
  `;

  return _wrapSpjPdfHtml('SPJ Pengadaan - ' + rep.KEGIATAN, html, 'portrait');
}

// ---------- 3. SPJ PEKERJA / DAFTAR UPAH (3 BAGIAN RAPI, ANTI TANDA TANGAN TERPOTONG) ----------
function buildSpjPekerjaPdfHtml(obj, allData, rep) {
  const details = _pdfParseArr(obj.details);
  const matchedKeg = (allData.kegiatan || []).find(k => k.nama === obj.proyek || k.nama === obj.kegiatan);
  const lokasiStr = (matchedKeg && matchedKeg.lokasi) ? matchedKeg.lokasi : 'Desa Tegalsari';
  const siklus = Math.max(1, parseInt(obj.siklus, 10) || 1);
  const totalDays = siklus * 7;

  // Hitung tanggal per kolom absensi
  const monthsShort = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Ags', 'Sep', 'Okt', 'Nov', 'Des'];
  const dateHeaders = [];
  const startDt = obj.tglMulai ? new Date(obj.tglMulai) : new Date();
  for (let d = 0; d < totalDays; d++) {
    const dt = new Date(startDt.getTime());
    dt.setDate(startDt.getDate() + d);
    dateHeaders.push(String(dt.getDate()).padStart(2, '0') + ' ' + monthsShort[dt.getMonth()]);
  }

  let countL = 0, countP = 0, countRtm = 0, countPenganggur = 0;
  const calonRows = details.map(function (w, i) {
    const g = String(w.gender || 'L').toUpperCase();
    if (g === 'P') countP++; else countL++;
    const ket = String(w.ket || 'Penganggur');
    if (ket.toLowerCase().includes('rtm')) countRtm++; else countPenganggur++;
    return `<tr>
      <td class="tc">${i + 1}</td>
      <td>${_pdfEsc(w.nama || '-')}</td>
      <td class="tc">${_pdfEsc(w.role || 'Pekerja')}</td>
      <td class="tc">${_pdfEsc(g)}</td>
      <td class="tc">${_pdfEsc(ket)}</td>
    </tr>`;
  }).join('');

  let grandTotalHok = 0;
  const hadirRows = details.map(function (w, i) {
    const keh = Array.isArray(w.kehadiran) ? w.kehadiran : [];
    const totalHadir = sumWorkerAttendance(keh, w.hadir);
    grandTotalHok += totalHadir;
    const dayCells = dateHeaders.map(function (_, dIdx) {
      const v = getAttendanceValue(keh[dIdx]);
      const disp = v === 0 ? '-' : (v === 0.5 ? '0,5' : String(v));
      return `<td class="tc" style="font-size:8.5pt;">${disp}</td>`;
    }).join('');
    return `<tr>
      <td class="tc">${i + 1}</td>
      <td>${_pdfEsc(w.nama || '-')}</td>
      <td class="tc">${_pdfEsc(w.role || 'Pekerja')}</td>
      <td class="tc">${_pdfEsc(w.gender || 'L')}</td>
      ${dayCells}
      <td class="tc bold">${totalHadir}</td>
    </tr>`;
  }).join('');

  let grandKotor = 0;
  const bayarRows = details.map(function (w, i) {
    const totalHadir = sumWorkerAttendance(w.kehadiran, w.hadir);
    const tarif = Number(w.harian) || 0;
    const sub = Math.round(totalHadir * tarif);
    grandKotor += sub;
    const ttdAlign = (i % 2 === 0) ? 'tl' : 'tc';
    return `<tr>
      <td class="tc">${i + 1}</td>
      <td>${_pdfEsc(w.nama || '-')}</td>
      <td class="tc">${_pdfEsc(w.role || 'Pekerja')}</td>
      <td class="tc">${_pdfEsc(w.gender || 'L')}</td>
      <td class="tc">${totalHadir}</td>
      <td class="tr nowrap">${_pdfRp(tarif)}</td>
      <td class="tr bold nowrap">${_pdfRp(sub)}</td>
      <td class="${ttdAlign}" style="padding-top:6px;padding-bottom:6px;width:95px;">${i + 1}. ............</td>
    </tr>`;
  }).join('');

  const pajakPersen = Number(obj.pajakPersen) || 0;
  const pajakNilai = Number(obj.pajakNilai) || Math.round((grandKotor * pajakPersen) / 100);
  const netVal = grandKotor - pajakNilai;
  const pajakSummaryRows = pajakPersen > 0
    ? `<tr><td colspan="6" class="tr bold">Potongan Pajak PPh 21 (${pajakPersen}%)</td><td class="tr bold nowrap">${_pdfRp(pajakNilai)}</td><td></td></tr>
       <tr><td colspan="6" class="tr bold">Jumlah Bersih Diterima (Netto)</td><td class="tr bold nowrap">${_pdfRp(netVal)}</td><td></td></tr>`
    : '';

  const html = `
    <!-- HALAMAN 1: FORM CALON PEKERJA -->
    <div>
      ${_renderKopDesaHtml()}
      <div class="doc-heading">
        <div class="doc-heading-title">FORM CALON PEKERJA</div>
      </div>
      <table class="meta-grid" style="margin-bottom:8px;">
        <tr><td style="width:22%;"><strong>JENIS KEGIATAN</strong></td><td style="width:2%;">:</td><td><strong>${_pdfEsc(rep.PROYEK)}</strong></td></tr>
        <tr><td><strong>LOKASI KEGIATAN</strong></td><td>:</td><td>${_pdfEsc(lokasiStr)}</td></tr>
      </table>
      <table class="data-tbl">
        <thead>
          <tr>
            <th style="width:30px;">No.</th>
            <th>Nama Calon Pekerja</th>
            <th style="width:95px;">Status</th>
            <th style="width:72px;">Jenis Kelamin (L/P)</th>
            <th style="width:120px;">Keterangan (RTM/Penganggur)</th>
          </tr>
        </thead>
        <tbody>
          ${calonRows}
          <tr>
            <td colspan="3" class="tc bold">Jumlah</td>
            <td class="tc bold">L: ${countL} / P: ${countP}</td>
            <td class="tc bold">RTM: ${countRtm} / Penganggur: ${countPenganggur}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- HALAMAN 2: FORM DAFTAR HADIR OH -->
    <div class="page-break">
      ${_renderKopDesaHtml()}
      <div class="doc-heading">
        <div class="doc-heading-title">FORM DAFTAR HADIR OH)*</div>
      </div>
      <table class="meta-grid" style="margin-bottom:8px;">
        <tr><td style="width:22%;"><strong>JENIS KEGIATAN</strong></td><td style="width:2%;">:</td><td><strong>${_pdfEsc(rep.PROYEK)}</strong></td></tr>
        <tr><td><strong>LOKASI KEGIATAN</strong></td><td>:</td><td>${_pdfEsc(lokasiStr)}</td></tr>
      </table>
      <table class="data-tbl" style="font-size:8.8pt;">
        <thead>
          <tr>
            <th rowspan="2" style="width:26px;">No.</th>
            <th rowspan="2">Nama Pekerja</th>
            <th rowspan="2" style="width:72px;">Status</th>
            <th rowspan="2" style="width:34px;">L/P</th>
            <th colspan="${dateHeaders.length}">Hari Kerja / Tanggal Kerja</th>
            <th rowspan="2" style="width:52px;">Jumlah<br>Hari</th>
          </tr>
          <tr>
            ${dateHeaders.map(dh => `<th style="font-size:7.8pt;padding:3px 2px;">${dh}</th>`).join('')}
          </tr>
        </thead>
        <tbody>
          ${hadirRows}
          <tr>
            <td colspan="${4 + dateHeaders.length}" class="tr bold">Jumlah Total Hari Orang Kerja (HOK)</td>
            <td class="tc bold">${Math.round(grandTotalHok * 100) / 100}</td>
          </tr>
        </tbody>
      </table>
      <div class="avoid-break">
        <p style="font-size:9pt;font-style:italic;">Ket)* : 1 OH = 7 jam kerja/hari</p>
        <div class="date-right">Tegalsari, ${_pdfEsc(rep.TGL_AKHIR_SIKLUS)}</div>
        <table class="sign-tbl" style="margin-top:4px;">
          <tr>
            <td style="width:50%;">
              Tim Pelaksana Kegiatan<br>Pengadaan Barang/Jasa<br>Ketua,
              <div class="sign-space"></div>
              <div class="sign-name">${_pdfEsc(rep.KETUA_TPK)}</div>
            </td>
            <td style="width:50%;">
              Pelaksana Kegiatan<br>&nbsp;<br>&nbsp;
              <div class="sign-space"></div>
              <div class="sign-name">${_pdfEsc(rep.PELAKSANA)}</div>
            </td>
          </tr>
        </table>
      </div>
    </div>

    <!-- HALAMAN 3: FORM PEMBAYARAN OH -->
    <div class="page-break">
      ${_renderKopDesaHtml()}
      <div class="doc-heading">
        <div class="doc-heading-title">FORM PEMBAYARAN OH)*</div>
      </div>
      <table class="meta-grid" style="margin-bottom:8px;">
        <tr><td style="width:22%;"><strong>JENIS KEGIATAN</strong></td><td style="width:2%;">:</td><td><strong>${_pdfEsc(rep.PROYEK)}</strong></td></tr>
        <tr><td><strong>LOKASI KEGIATAN</strong></td><td>:</td><td>${_pdfEsc(lokasiStr)}</td></tr>
      </table>
      <table class="data-tbl">
        <thead>
          <tr>
            <th style="width:28px;">No.</th>
            <th>Nama Pekerja</th>
            <th style="width:76px;">Status</th>
            <th style="width:36px;">L/P</th>
            <th style="width:52px;">Jumlah<br>Hari</th>
            <th style="width:78px;">Upah/Hari</th>
            <th style="width:88px;">Jumlah Upah</th>
            <th style="width:95px;">Tanda Tangan</th>
          </tr>
        </thead>
        <tbody>
          ${bayarRows}
          <tr>
            <td colspan="6" class="tr bold">Jumlah</td>
            <td class="tr bold nowrap">${_pdfRp(grandKotor)}</td>
            <td></td>
          </tr>
          ${pajakSummaryRows}
        </tbody>
      </table>
      <div class="avoid-break">
        <div class="date-right" style="margin-top:8px;">Tegalsari, ${_pdfEsc(rep.TGL_BAYAR)}</div>
        <table class="sign-tbl" style="margin-top:4px;">
          <tr>
            <td style="width:50%;">
              &nbsp;<br>Pelaksana Kegiatan
              <div class="sign-space"></div>
              <div class="sign-name">${_pdfEsc(rep.PELAKSANA)}</div>
            </td>
            <td style="width:50%;">
              Lunas Dibayar,<br>Kaur Keuangan
              <div class="sign-space"></div>
              <div class="sign-name">${_pdfEsc(rep.KAUR_KEUANGAN)}</div>
            </td>
          </tr>
          <tr>
            <td colspan="2" style="padding-top:12px;">
              Mengetahui,<br><strong>KEPALA DESA TEGALSARI</strong>
              <div class="sign-space"></div>
              <div class="sign-name">${_pdfEsc(rep.KADES)}</div>
            </td>
          </tr>
        </table>
      </div>
    </div>
  `;

  return _wrapSpjPdfHtml('Daftar Upah - ' + rep.PROYEK, html, totalDays > 7 ? 'landscape' : 'portrait');
}

// ---------- 4. BAST RESMI (BARANG / PEKERJA / GABUNGAN) ----------
function buildBastPdfHtml(obj, allData, rep) {
  const jenis = obj.jenis || 'barang';
  const kegiatanName = rep.KEGIATAN || obj.kegiatan || '';
  const kegiatanId = obj.kegiatanId || '';
  const kegNorm = String(kegiatanName).trim().toLowerCase();

  const aggRows = [];

  if (jenis === 'barang' || jenis === 'gabungan') {
    const matchedProcs = (allData.procurements || []).filter(p =>
      (kegiatanId && p.kegiatanId && String(p.kegiatanId) === String(kegiatanId)) ||
      (kegNorm && p.kegiatan && String(p.kegiatan).trim().toLowerCase() === kegNorm)
    );
    matchedProcs.forEach(p => {
      _pdfParseArr(p.items).forEach(it => {
        const sub = Number(it.total) || ((Number(it.qty) || 0) * (Number(it.harga) || 0));
        aggRows.push({
          uraian: it.nama || '-',
          volume: (it.qty || 0) + ' ' + (it.satuan || ''),
          jumlah: sub
        });
      });
    });
  }

  if (jenis === 'pekerja' || jenis === 'gabungan') {
    const roleAgg = {};
    const matchedWorkers = (allData.workers || []).filter(w =>
      kegNorm && (w.proyek || w.kegiatan) && String(w.proyek || w.kegiatan).trim().toLowerCase() === kegNorm
    );
    matchedWorkers.forEach(w => {
      _pdfParseArr(w.details).forEach(it => {
        const role = it.role || 'Pekerja';
        const hok = sumWorkerAttendance(it.kehadiran, it.hadir);
        const sub = Math.round(hok * (Number(it.harian) || 0));
        if (!roleAgg[role]) roleAgg[role] = { hok: 0, jumlah: 0 };
        roleAgg[role].hok += hok;
        roleAgg[role].jumlah += sub;
      });
    });
    Object.keys(roleAgg).forEach(role => {
      aggRows.push({
        uraian: 'Upah Tenaga Kerja - ' + role,
        volume: (Math.round(roleAgg[role].hok * 100) / 100) + ' HOK',
        jumlah: roleAgg[role].jumlah
      });
    });
  }

  const grandTotal = aggRows.reduce((s, r) => s + (Number(r.jumlah) || 0), 0);
  const jenisPhrase = jenis === 'pekerja'
    ? 'pekerjaan swakelola (upah tenaga kerja)'
    : (jenis === 'gabungan' ? 'kegiatan pengadaan material dan upah tenaga kerja' : 'kegiatan pengadaan material');

  const lampRowsHtml = aggRows.length === 0
    ? `<tr><td colspan="7" class="tc" style="font-style:italic;">Belum ada rincian transaksi tercatat untuk kegiatan ini.</td></tr>`
    : aggRows.map(function (r, idx) {
        const bobot = grandTotal > 0 ? ((r.jumlah / grandTotal) * 100).toFixed(2).replace('.', ',') + '%' : '0,00%';
        return `<tr>
          <td class="tc">${idx + 1}</td>
          <td>${_pdfEsc(r.uraian)}</td>
          <td class="tc nowrap">${_pdfEsc(r.volume)}</td>
          <td class="tr nowrap">${_pdfRp(r.jumlah)}</td>
          <td class="tc nowrap">${bobot}</td>
          <td class="tc">100%</td>
          <td class="tc">-</td>
        </tr>`;
      }).join('');

  const html = `
    <!-- HALAMAN 1: BERITA ACARA PEMERIKSAAN HASIL PEKERJAAN -->
    <div>
      ${_renderKopTpkHtml()}
      <div class="doc-heading">
        <div class="doc-heading-title">BERITA ACARA PEMERIKSAAN HASIL PEKERJAAN PENGADAAN BARANG/JASA</div>
        <div class="doc-heading-no">Nomor : ${_pdfEsc(rep.NO_BAST)}</div>
      </div>
      <p>Pada hari ini <strong>${_pdfEsc(rep.TGL_TEXT_BAST)}</strong>, kami yang bertanda tangan di bawah ini:</p>
      <table class="meta-grid" style="margin-left:14px;width:95%;">
        <tr><td style="width:4%;">1.</td><td style="width:16%;">Nama</td><td style="width:2%;">:</td><td><strong>${_pdfEsc(rep.TPK_1)}</strong></td></tr>
        <tr><td></td><td>Jabatan</td><td>:</td><td>Ketua Tim Pelaksana Kegiatan</td></tr>
        <tr><td>2.</td><td>Nama</td><td>:</td><td><strong>${_pdfEsc(rep.TPK_2)}</strong></td></tr>
        <tr><td></td><td>Jabatan</td><td>:</td><td>Sekretaris Tim Pelaksana Kegiatan</td></tr>
        <tr><td>3.</td><td>Nama</td><td>:</td><td><strong>${_pdfEsc(rep.TPK_3)}</strong></td></tr>
        <tr><td></td><td>Jabatan</td><td>:</td><td>Anggota Tim Pelaksana Kegiatan</td></tr>
      </table>
      <p>Berdasarkan Surat Keputusan Kepala Desa Tegalsari tanggal <strong>${_pdfEsc(rep.TGL_SK_TPK_1)}</strong> Nomor: <strong>${_pdfEsc(rep.SK_TPK_1)}</strong> tentang Penetapan Tim Pelaksana Kegiatan Pengadaan Barang/Jasa Desa Tegalsari dan Surat Keputusan Kepala Desa Tegalsari tanggal <strong>${_pdfEsc(rep.TGL_SK_PELAKSANA)}</strong> Nomor: <strong>${_pdfEsc(rep.SK_PELAKSANA)}</strong> tentang Penetapan Pelaksana Kegiatan, telah melakukan pemeriksaan atas ${jenisPhrase} <strong>${_pdfEsc(kegiatanName)}</strong> dengan jumlah dana sebesar <strong>Rp ${_pdfEsc(rep.TOTAL_SERAH_TERIMA)}</strong> (<em>${_pdfEsc(rep.TXT_TOTAL_SERAH_TERIMA)}</em>), dengan kesimpulan bahwa pekerjaan dimaksud telah selesai mencapai <strong>100%</strong> sebagaimana terlampir dan telah sesuai dengan Rencana Anggaran Biaya (RAB) serta Standar Satuan Harga yang berlaku.</p>
      <p>Demikian berita acara ini dibuat untuk dipergunakan sebagaimana mestinya.</p>
      <table class="sign-tbl">
        <tr>
          <td style="width:46%;">
            Pelaksana Kegiatan<br>Pengadaan Barang/Jasa
            <div class="sign-space"></div>
            <div class="sign-name">${_pdfEsc(rep.PELAKSANA)}</div>
          </td>
          <td style="width:54%;">
            Tim Pelaksana Kegiatan<br>Pengadaan Barang/Jasa
            <div class="tpk-list">
              <div class="tpk-row">1. ${_pdfEsc(rep.TPK_1)} &nbsp;: ..........................</div>
              <div class="tpk-row">2. ${_pdfEsc(rep.TPK_2)} &nbsp;: ..........................</div>
              <div class="tpk-row">3. ${_pdfEsc(rep.TPK_3)} &nbsp;: ..........................</div>
            </div>
          </td>
        </tr>
      </table>
    </div>

    <!-- HALAMAN 2: LAMPIRAN BA PEMERIKSAAN -->
    <div class="page-break">
      <table class="meta-grid" style="width:65%;margin-left:auto;">
        <tr><td style="width:28%;">Lampiran</td><td style="width:3%;">:</td><td>Berita Acara Pemeriksaan Barang/Jasa</td></tr>
        <tr><td>Nomor</td><td>:</td><td>${_pdfEsc(rep.NO_BAST)}</td></tr>
        <tr><td>Tanggal</td><td>:</td><td>${_pdfEsc(rep.TANGGAL_BAST)}</td></tr>
      </table>
      <table class="data-tbl">
        <thead>
          <tr>
            <th style="width:28px;">NO.</th>
            <th>URAIAN</th>
            <th style="width:76px;">VOLUME</th>
            <th style="width:94px;">JUMLAH</th>
            <th style="width:58px;">BOBOT</th>
            <th style="width:76px;">PENYELESAIAN</th>
            <th style="width:62px;">KET.</th>
          </tr>
        </thead>
        <tbody>
          ${lampRowsHtml}
          <tr>
            <td colspan="3" class="tr bold">JUMLAH TOTAL</td>
            <td class="tr bold nowrap">${_pdfRp(grandTotal)}</td>
            <td class="tc bold">100%</td>
            <td class="tc bold">100%</td>
            <td></td>
          </tr>
        </tbody>
      </table>
      <table class="sign-tbl">
        <tr>
          <td style="width:46%;">
            Pelaksana Kegiatan<br>Pengadaan Barang/Jasa
            <div class="sign-space"></div>
            <div class="sign-name">${_pdfEsc(rep.PELAKSANA)}</div>
          </td>
          <td style="width:54%;">
            Tim Pelaksana Kegiatan<br>Pengadaan Barang/Jasa
            <div class="tpk-list">
              <div class="tpk-row">1. ${_pdfEsc(rep.TPK_1)} &nbsp;: ..........................</div>
              <div class="tpk-row">2. ${_pdfEsc(rep.TPK_2)} &nbsp;: ..........................</div>
              <div class="tpk-row">3. ${_pdfEsc(rep.TPK_3)} &nbsp;: ..........................</div>
            </div>
          </td>
        </tr>
      </table>
    </div>

    <!-- HALAMAN 3: BERITA ACARA SERAH TERIMA HASIL PEKERJAAN -->
    <div class="page-break">
      ${_renderKopDesaHtml()}
      <div class="doc-heading">
        <div class="doc-heading-title">BERITA ACARA SERAH TERIMA HASIL PEKERJAAN PENGADAAN BARANG/JASA</div>
        <div class="doc-heading-no">Nomor : ${_pdfEsc(rep.NO_BAST)}</div>
      </div>
      <p>Pada hari ini <strong>${_pdfEsc(rep.TGL_TEXT_BAST)}</strong>, bertempat di Kantor Desa Tegalsari telah dilaksanakan serah terima hasil ${jenisPhrase} <strong>${_pdfEsc(kegiatanName)}</strong> antara:</p>
      <table class="meta-grid" style="margin-left:14px;width:95%;">
        <tr><td style="width:4%;">1.</td><td style="width:16%;">Nama</td><td style="width:2%;">:</td><td><strong>${_pdfEsc(rep.PIHAK_1)}</strong></td></tr>
        <tr><td></td><td>Jabatan</td><td>:</td><td>${_pdfEsc(rep.JABATAN_1 || 'Pelaksana Kegiatan')}<br>Selanjutnya disebut <strong>PIHAK PERTAMA</strong></td></tr>
        <tr><td style="padding-top:6px;">2.</td><td style="padding-top:6px;">Nama</td><td style="padding-top:6px;">:</td><td style="padding-top:6px;"><strong>${_pdfEsc(rep.PIHAK_2)}</strong></td></tr>
        <tr><td></td><td>Jabatan</td><td>:</td><td>${_pdfEsc(rep.JABATAN_2 || 'Kepala Desa Tegalsari Selaku Pemegang Kekuasaan Pengelolaan Keuangan Desa')}<br>Selanjutnya disebut <strong>PIHAK KEDUA</strong></td></tr>
      </table>
      <p>Berdasarkan Peraturan Bupati Banyuwangi Nomor 59 Tahun 2020 tentang Pengadaan Barang/Jasa di Desa, Surat Keputusan Kepala Desa Tegalsari tanggal <strong>${_pdfEsc(rep.TGL_SK_PELAKSANA)}</strong> Nomor: <strong>${_pdfEsc(rep.SK_PELAKSANA)}</strong> tentang Penetapan Pelaksana Kegiatan Pengadaan Barang/Jasa, dengan ini kedua belah pihak setuju dan sepakat untuk melaksanakan <strong>SERAH TERIMA PEKERJAAN</strong> dimaksud dengan ketentuan:</p>
      <ol>
        <li><strong>PIHAK PERTAMA</strong> menyerahkan hasil ${jenisPhrase} <strong>${_pdfEsc(kegiatanName)}</strong> kepada <strong>PIHAK KEDUA</strong>.</li>
        <li><strong>PIHAK KEDUA</strong> menerima pekerjaan dari <strong>PIHAK PERTAMA</strong> berupa hasil ${jenisPhrase} <strong>${_pdfEsc(kegiatanName)}</strong> sesuai hasil pemeriksaan Tim Pelaksana Kegiatan Pengadaan Barang/Jasa berdasarkan Surat Keputusan Kepala Desa Tegalsari Nomor: <strong>${_pdfEsc(rep.SK_TPK_1)}</strong> tentang Tim Pelaksana Kegiatan Pengadaan Barang/Jasa Desa Tegalsari.</li>
      </ol>
      <p>Demikian berita acara ini dibuat untuk dipertanggungjawabkan sesuai peraturan perundang-undangan yang berlaku, untuk selanjutnya berita acara ini akan dijadikan sebagai dasar pembayaran pekerjaan sebagaimana tersebut di atas.</p>
      <table class="sign-tbl">
        <tr>
          <td style="width:48%;">
            PIHAK PERTAMA,<br>${_pdfEsc(rep.JABATAN_1 || 'Pelaksana Kegiatan')}
            <div class="sign-space"></div>
            <div class="sign-name">${_pdfEsc(rep.PIHAK_1)}</div>
          </td>
          <td style="width:52%;">
            PIHAK KEDUA,<br>Kepala Desa Tegalsari<br>Selaku Pemegang Kekuasaan<br>Pengelolaan Keuangan Desa
            <div class="sign-space"></div>
            <div class="sign-name">${_pdfEsc(rep.PIHAK_2)}</div>
          </td>
        </tr>
      </table>
    </div>
  `;

  return _wrapSpjPdfHtml('BAST - ' + kegiatanName, html, 'portrait');
}
