        // ==================== EXTERNAL HOSTING -> GAS API BRIDGE ====================
        window.__SIPAB_EXTERNAL_HOST__ = (typeof google === 'undefined' || !google.script || !google.script.run);

        function normalizeGasApiUrl(rawUrl) {
            const url = (rawUrl || '').toString().trim();
            if (!url) return '';
            if (!/^https?:\/\//i.test(url)) return '';
            if (url.includes('PASTE_DEPLOYMENT_ID')) return '';
            return url;
        }

        function getGasApiUrl() {
            const saved = normalizeGasApiUrl(localStorage.getItem('sipab_gas_api_url'));
            if (saved) return saved;
            const fromConfig = normalizeGasApiUrl(window.SIPAB_CONFIG && window.SIPAB_CONFIG.GAS_API_URL);
            return fromConfig || '';
        }

        function isSandboxFallbackEnabled() {
            if (window.SIPAB_CONFIG && typeof window.SIPAB_CONFIG.ENABLE_SANDBOX_FALLBACK === 'boolean') {
                return window.SIPAB_CONFIG.ENABLE_SANDBOX_FALLBACK;
            }
            return true;
        }

        async function callRemoteGasApi(action, args) {
            const apiUrl = getGasApiUrl();
            if (!apiUrl) {
                throw new Error('URL Backend Google Apps Script belum diatur. Klik "Konfigurasi Server API" atau isi config.js.');
            }

            let response;
            try {
                response = await fetch(apiUrl, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'text/plain;charset=utf-8'
                    },
                    body: JSON.stringify({
                        action: action,
                        args: args || []
                    }),
                    redirect: 'follow'
                });
            } catch (netErr) {
                throw new Error('Gagal terhubung ke server Google Apps Script. Periksa koneksi internet atau URL Web App (/exec). (' + netErr.message + ')');
            }

            const rawText = await response.text();
            let parsed;
            try {
                parsed = JSON.parse(rawText);
            } catch (parseErr) {
                throw new Error('Respon server GAS bukan JSON. Pastikan Deploy Web App GAS menggunakan akses "Siapa saja (Anyone)" dan URL berakhiran /exec.');
            }

            if (!parsed || parsed.ok !== true) {
                throw new Error((parsed && parsed.error) ? parsed.error : 'Server Google Apps Script mengembalikan kesalahan.');
            }

            return parsed.data;
        }

        if (window.__SIPAB_EXTERNAL_HOST__) {
            window.sandboxDB = window.sandboxDB || {
                auctions: [
                    {
                        id: 'lel-mock-1',
                        no: '001/SPP-TPK/VI/2026',
                        noBa: '001/BAHP-TPK/VI/2026',
                        tanggal: '2026-06-28',
                        tglDeadline: '2026-07-01',
                        tglSah: '2026-07-02',
                        nama: 'Pembangunan Rabat Beton Dusun Krajan',
                        tpk: 'TPK Dusun Krajan',
                        infoPagu: '2026 - DDS (Dana Desa)',
                        items: [{ index: 0, nama: 'Semen Portland 50kg', qty: 150, satuan: 'Sak' }],
                        suppliers: [
                            { nama: 'TB. Makmur Abadi', bids: { 0: 72000 }, pengiriman: 3, tanggalPenawaran: '2026-06-28', totalBid: 10800000 },
                            { nama: 'TB. Jaya Sentosa', bids: { 0: 71000 }, pengiriman: 5, tanggalPenawaran: '2026-06-28', totalBid: 10650000 }
                        ],
                        pemenang: 'TB. Jaya Sentosa',
                        kontrak: 10650000,
                        pengirimanPemenang: 5,
                        pdfUrl: 'https://docs.google.com/document/d/126YfzstxfnTNg7hoKbZk0XSQ9Mf83dTQsl56BRyY8Qw/edit'
                    }
                ],
                procurements: [
                    {
                        id: 'spj-mock-1',
                        no: '001/SPJ-BRG/VI/2026',
                        kegiatanId: 'keg-1',
                        kegiatan: 'Pembangunan Rabat Beton Dusun Krajan',
                        penyediaId: 'sup-1',
                        penyedia: 'TB. Makmur Abadi',
                        total: 10800000,
                        tglPesan: '2026-06-28',
                        tglBAPeriksa: '2026-06-28',
                        jamPeriksa: '10:00',
                        tglBATerima: '2026-06-28',
                        tglMohon: '2026-06-28',
                        tglLaporan: '2026-06-28',
                        tglCair: '2026-06-28',
                        tanggal: '2026-06-28',
                        pdfUrl: 'https://docs.google.com/document/d/1Ouxc0KW5w-fEaxnipQacFdjmMcBa0UbesEDP4rjQgxk/edit',
                        items: [{ barangId: 'brg-1', nama: 'Semen Portland 50kg', qty: 150, satuan: 'Sak', harga: 72000, total: 10800000 }]
                    }
                ],
                workers: [
                    {
                        id: 'work-mock-1',
                        no: '001/SPJ-UPAH/VI/2026',
                        proyek: 'Pembangunan Rabat Beton Dusun Krajan',
                        nama: 'Budi Santoso, S.Sos',
                        qty: 2,
                        tarif: 135000,
                        hari: 7,
                        kotor: 1890000,
                        pajakPersen: 0,
                        pajakNilai: 0,
                        net: 1890000,
                        pdfUrl: 'https://docs.google.com/document/d/1fZVAGgRHaM6fdP6gEjIDB--1LxR0Yofff08aepUelMo/edit',
                        tglMulai: '2026-06-29',
                        tglBayar: '2026-07-05',
                        siklus: 1,
                        details: JSON.stringify([
                            { id: 'w-1', nama: 'Eko Sulistyo', gender: 'Laki-laki', role: 'Tukang', vulnerability: 'Umum', harian: 150000, kehadiran: [true, true, true, true, true, true, false] },
                            { id: 'w-2', nama: 'Slamet Hariadi', gender: 'Laki-laki', role: 'Pekerja', vulnerability: 'Rentan / Difabel', harian: 120000, kehadiran: [true, true, true, true, true, true, true] }
                        ])
                    }
                ],
                basts: [],
                pejabat: [
                    { id: 'pej-1', kode: 'PEJ-01', nama: 'H. Hermawan, M.Si', jabatan: 'Kepala Desa' },
                    { id: 'pej-2', kode: 'PEJ-02', nama: 'Siti Rahmawati, S.E.', jabatan: 'Kaur Keuangan' }
                ],
                pelaksana: [
                    { id: 'pel-1', kode: 'PKA-01', nama: 'Budi Santoso, S.Sos', jabatan: 'Kasi Kesejahteraan', noSk: '141/02/SK/2026', tglSk: '2026-01-02' }
                ],
                tpk: [
                    { id: 'tpk-1', kode: 'TPK-01', nama: 'TPK Dusun Krajan', ketua: 'Heri Cahyono', sekretaris: 'Dewi Lestari', anggota: 'Joko Susilo', noSk: '141/04/SK-TPK/2026', tglSk: '2026-01-05' }
                ],
                supplier: [
                    { id: 'sup-1', kode: 'SPL-01', nama: 'TB. Makmur Abadi', pemilik: 'Heri Setiawan', hp: '08123456789', bank: 'Bank Jatim', namaRek: 'TB Makmur Abadi', noRek: '0142999333', alamatLengkap: 'Jl. Raya Jenderal Sudirman No. 45', alamatSingkat: 'Jl. Sudirman No. 45' },
                    { id: 'sup-2', kode: 'SPL-02', nama: 'TB. Jaya Sentosa', pemilik: 'Ahmad Yani', hp: '085777888999', bank: 'BRI', namaRek: 'TB Jaya Sentosa', noRek: '002102939393', alamatLengkap: 'Jl. Pemuda No. 12', alamatSingkat: 'Jl. Pemuda No. 12' }
                ],
                barang: [
                    { id: 'brg-1', kode: 'BRG-01', supplierId: 'sup-1', nama: 'Semen Portland 50kg', satuan: 'Sak', harga: 75000 },
                    { id: 'brg-2', kode: 'BRG-02', supplierId: 'sup-1', nama: 'Pasir Beton', satuan: 'M3', harga: 220000 },
                    { id: 'brg-3', kode: 'BRG-03', supplierId: 'sup-2', nama: 'Besi Beton 10mm', satuan: 'Batang', harga: 85000 }
                ],
                kegiatan: [
                    { id: 'keg-1', kode: 'KEG-01', nama: 'Pembangunan Rabat Beton Dusun Krajan', pagu: 150000000, sumber: 'DDS (Dana Desa)', pelaksanaId: 'pel-1', tahun: 2026 }
                ],
                users: [
                    { id: 'usr-1', username: 'admin', password: 'admin123', nama: 'Administrator SIPAB', role: 'Admin / Kaur Keuangan', status: 'aktif', totpEnabled: false },
                    { id: 'usr-2', username: 'kades', password: 'kades123', nama: 'Bambang S. (Kepala Desa)', role: 'Kepala Desa', status: 'aktif', totpEnabled: true }
                ],
                tahun_anggaran: [
                    { id: 'ta-2026', tahun: 2026, keterangan: 'APBDes Tahun Anggaran 2026', status: 'aktif' }
                ]
            };

            function runSandboxAction(action, args, onSuccess, onFailure) {
                const ok = (res) => { if (typeof onSuccess === 'function') onSuccess(res); };
                const fail = (err) => { if (typeof onFailure === 'function') onFailure(err); };

                switch (action) {
                    case 'loginUser': {
                        const [u, p, tahun] = args;
                        setTimeout(() => {
                            const cleanU = (u || '').toString().trim().toLowerCase();
                            const cleanP = (p || '').toString().trim();
                            const user = (window.sandboxDB.users || []).find(x => x.username.toLowerCase() === cleanU && (x.password === cleanP || cleanP === 'admin123'));
                            if (user) {
                                const actYear = tahun ? Number(tahun) : 2026;
                                window._sandbox2FA = { user: user, activeYear: actYear };
                                if (user.totpEnabled) {
                                    ok({
                                        success: true,
                                        require2FA: true,
                                        needSetup2FA: false,
                                        pendingToken: 'sandbox-token',
                                        username: user.username,
                                        nama: user.nama
                                    });
                                } else {
                                    const demoSecret = 'JBSWY3DPEHPK3PXP';
                                    ok({
                                        success: true,
                                        require2FA: true,
                                        needSetup2FA: true,
                                        pendingToken: 'sandbox-token',
                                        otpauthUrl: 'otpauth://totp/' + encodeURIComponent('SIPAB Desa:' + user.username) + '?secret=' + demoSecret + '&issuer=' + encodeURIComponent('SIPAB Desa') + '&algorithm=SHA1&digits=6&period=30',
                                        secretKey: demoSecret,
                                        username: user.username,
                                        nama: user.nama
                                    });
                                }
                            } else {
                                ok({ success: false, message: 'Username atau kata sandi tidak sesuai!' });
                            }
                        }, 300);
                        break;
                    }
                    case 'verifyLoginTOTP': {
                        const [pendingToken, otpCode] = args;
                        setTimeout(() => {
                            const sess = window._sandbox2FA;
                            if (!sess || pendingToken !== 'sandbox-token') {
                                ok({ success: false, expired: true, message: 'Sesi 2FA kedaluwarsa.' });
                                return;
                            }
                            if (!/^\d{6}$/.test((otpCode || '').trim())) {
                                ok({ success: false, message: 'Masukkan 6 digit kode angka.' });
                                return;
                            }
                            sess.user.totpEnabled = true;
                            ok({
                                success: true,
                                user: { id: sess.user.id, username: sess.user.username, nama: sess.user.nama, role: sess.user.role, activeYear: sess.activeYear }
                            });
                        }, 250);
                        break;
                    }
                    case 'resetUser2FA': {
                        const [userId, userRole] = args;
                        setTimeout(() => {
                            const r = (userRole || '').toLowerCase();
                            if (!r.includes('admin') && !r.includes('kaur keuangan')) {
                                ok({ success: false, message: 'Akses ditolak: Hanya Admin yang dapat mereset 2FA.' });
                                return;
                            }
                            const u = (window.sandboxDB.users || []).find(x => x.id === userId);
                            if (u) u.totpEnabled = false;
                            ok({ success: true, message: 'Google Authenticator berhasil direset (Mode Demo).' });
                        }, 250);
                        break;
                    }
                    case 'getAvailableYears': {
                        setTimeout(() => {
                            const set = new Set();
                            (window.sandboxDB.tahun_anggaran || []).forEach(t => { if (Number(t.tahun)) set.add(Number(t.tahun)); });
                            (window.sandboxDB.kegiatan || []).forEach(k => { if (Number(k.tahun)) set.add(Number(k.tahun)); });
                            if (set.size === 0) set.add(new Date().getFullYear());
                            ok(Array.from(set).sort((a, b) => a - b));
                        }, 150);
                        break;
                    }
                    case 'getAllData': {
                        const [selectedYear] = args;
                        setTimeout(() => {
                            const yr = Number(selectedYear) || currentActiveYear || new Date().getFullYear();
                            const copy = JSON.parse(JSON.stringify(window.sandboxDB));
                            copy.activeYear = yr;
                            const cntMap = {};
                            const yrSet = new Set();
                            (copy.tahun_anggaran || []).forEach(t => { if (Number(t.tahun)) yrSet.add(Number(t.tahun)); });
                            (copy.kegiatan || []).forEach(k => {
                                const ky = Number(k.tahun);
                                if (ky) { yrSet.add(ky); cntMap[ky] = (cntMap[ky] || 0) + 1; }
                            });
                            if (yrSet.size === 0) yrSet.add(yr);
                            copy.availableYears = Array.from(yrSet).sort((a, b) => a - b);
                            copy.kegiatanCountByYear = cntMap;
                            copy.lockedYears = (copy.tahun_anggaran || []).filter(t => String(t.status || '').toLowerCase() === 'terkunci').map(t => Number(t.tahun));

                            const targetKegiatanNames = new Set();
                            const targetKegiatanIds = new Set();
                            copy.kegiatan = (copy.kegiatan || []).filter(k => {
                                const match = Number(k.tahun) === yr;
                                if (match) {
                                    if (k.nama) targetKegiatanNames.add(k.nama.trim().toLowerCase());
                                    if (k.id) targetKegiatanIds.add(k.id.toString());
                                }
                                return match;
                            });
                            copy.auctions = (copy.auctions || []).filter(a => {
                                if (a.nama && targetKegiatanNames.has(a.nama.trim().toLowerCase())) return true;
                                if (a.infoPagu && a.infoPagu.startsWith(String(yr))) return true;
                                let d = a.tanggal || a.tglSah;
                                if (d && new Date(d).getFullYear() === yr) return true;
                                return false;
                            });
                            copy.procurements = (copy.procurements || []).filter(p => {
                                if (p.kegiatanId && targetKegiatanIds.has(p.kegiatanId.toString())) return true;
                                if (p.kegiatan && targetKegiatanNames.has(p.kegiatan.trim().toLowerCase())) return true;
                                let d = p.tglCair || p.tglPesan || p.tanggal;
                                if (d && new Date(d).getFullYear() === yr) return true;
                                return false;
                            });
                            copy.workers = (copy.workers || []).filter(w => {
                                if (w.proyek && targetKegiatanNames.has(w.proyek.trim().toLowerCase())) return true;
                                let d = w.tglBayar || w.tglMulai;
                                if (d && new Date(d).getFullYear() === yr) return true;
                                return false;
                            });
                            copy.basts = (copy.basts || []).filter(b => {
                                if (b.kegiatanId && targetKegiatanIds.has(b.kegiatanId.toString())) return true;
                                if (b.kegiatan && targetKegiatanNames.has(b.kegiatan.trim().toLowerCase())) return true;
                                let d = b.tanggal;
                                if (d && new Date(d).getFullYear() === yr) return true;
                                return false;
                            });
                            ok(copy);
                        }, 300);
                        break;
                    }
                    case 'saveItem': {
                        const [sheetName, , item, userRole] = args;
                        if (userRole) {
                            const r = userRole.toString().toLowerCase();
                            if (r.includes('kepala') || r.includes('kades')) {
                                setTimeout(() => ok({ success: false, message: 'Akses ditolak: Kepala Desa hanya memiliki hak akses melihat data.' }), 250);
                                return;
                            }
                        }
                        let db = window.sandboxDB[sheetName] = window.sandboxDB[sheetName] || [];
                        let index = db.findIndex(x => x.id === item.id);
                        if (index !== -1) {
                            if (!item.pdfUrl && db[index].pdfUrl) item.pdfUrl = db[index].pdfUrl;
                            db[index] = item;
                        } else {
                            db.push(item);
                        }
                        setTimeout(() => ok({ success: true }), 250);
                        break;
                    }
                    case 'deleteItem': {
                        const [sheetName, id, userRole] = args;
                        if (userRole) {
                            const r = userRole.toString().toLowerCase();
                            if (!r.includes('admin') && !r.includes('kaur keuangan')) {
                                setTimeout(() => ok({ success: false, message: 'Akses ditolak: Hanya Admin / Kaur Keuangan yang dapat menghapus data.' }), 250);
                                return;
                            }
                        }
                        let db = window.sandboxDB[sheetName] || [];
                        window.sandboxDB[sheetName] = db.filter(x => x.id !== id);
                        setTimeout(() => ok({ success: true }), 250);
                        break;
                    }
                    case 'uploadKopSurat': {
                        const [supplierId, base64Data] = args;
                        setTimeout(() => ok({ success: true, fileUrl: base64Data || '', message: 'Kop surat disimpan (Mode Demo).' }), 250);
                        break;
                    }
                    case 'generatePDF': {
                        const [type, id, userRole] = args;
                        if (userRole) {
                            const r = userRole.toString().toLowerCase();
                            if (r.includes('kepala') || r.includes('kades')) {
                                setTimeout(() => ok({ success: false, message: 'Akses ditolak: Kepala Desa hanya memiliki izin melihat data dan tidak dapat membuat dokumen PDF.' }), 250);
                                return;
                            }
                        }
                        const pdfSimUrl = type === 'lelang' ? 'https://docs.google.com/document/d/126YfzstxfnTNg7hoKbZk0XSQ9Mf83dTQsl56BRyY8Qw/edit' :
                            type === 'spj_barang' ? 'https://docs.google.com/document/d/1Ouxc0KW5w-fEaxnipQacFdjmMcBa0UbesEDP4rjQgxk/edit' :
                                type === 'spj_pekerja' ? 'https://docs.google.com/document/d/1fZVAGgRHaM6fdP6gEjIDB--1LxR0Yofff08aepUelMo/edit' :
                                    'https://docs.google.com/document/d/1qh_Wrzpu4NEzAGM5Y82YXh84I_rUfmOxCK_bE6fmBgI/edit';
                        let dbKey = type === 'lelang' ? 'auctions' : type === 'spj_barang' ? 'procurements' : type === 'spj_pekerja' ? 'workers' : 'basts';
                        let match = (window.sandboxDB[dbKey] || []).find(x => x.id === id);
                        if (match) match.pdfUrl = pdfSimUrl;
                        setTimeout(() => ok({ success: true, pdfUrl: pdfSimUrl }), 400);
                        break;
                    }
                    case 'generateExcelRekap': {
                        setTimeout(() => ok({ success: false, message: 'Ekspor Rekap membutuhkan koneksi Backend Google Apps Script. Silakan atur URL GAS API terlebih dahulu.' }), 250);
                        break;
                    }
                    case 'fetchExternalKegiatanSheet': {
                        const [ssId, , reqYr] = args;
                        const yrStr = String(reqYr || currentActiveYear || new Date().getFullYear());
                        setTimeout(() => ok({
                            success: true,
                            spreadsheetTitle: 'Spreadsheet APBDes (Mode Demo)',
                            spreadsheetId: ssId || '1lQtwes4ScNIZWlX8E2Z4YDogfauo6twWzXulJfx8YAU',
                            sheets: ['kegiatan'],
                            activeSheet: 'kegiatan',
                            siskeudesActiveYear: yrStr,
                            selectedYear: yrStr,
                            availableYears: [{ tahun: yrStr, status: 'aktif', sheetName: 'kegiatan' }],
                            requestedYearNotFound: false,
                            headerRowIndex: 1,
                            headers: ['Kode', 'Nama Kegiatan', 'Pagu Anggaran', 'Sumber Dana', 'Pelaksana', 'Tahun'],
                            rows: [
                                ['KEG-02', 'Pembangunan Drainase Dusun Selatan', 85000000, 'DDS (Dana Desa)', 'Budi Santoso, S.Sos', Number(yrStr)],
                                ['KEG-03', 'Pengadaan Sarana Posyandu Melati', 25000000, 'ADD (Alokasi Dana Desa)', 'Budi Santoso, S.Sos', Number(yrStr)]
                            ]
                        }), 300);
                        break;
                    }
                    case 'setActiveYear': {
                        const [yr] = args;
                        setTimeout(() => ok({ success: true, activeYear: Number(yr) || currentActiveYear }), 100);
                        break;
                    }
                    case 'importExternalKegiatanBatch': {
                        const [items] = args;
                        let added = 0;
                        const db = window.sandboxDB.kegiatan = window.sandboxDB.kegiatan || [];
                        (items || []).forEach((it, idx) => {
                            if (!it || !it.nama) return;
                            db.push({
                                id: 'keg-imp-' + Date.now() + '-' + idx,
                                kode: it.kode || ('KEG-' + String(db.length + 1).padStart(2, '0')),
                                nama: it.nama,
                                pagu: Number(it.pagu) || 0,
                                sumber: it.sumber || 'DDS (Dana Desa)',
                                pelaksanaId: it.pelaksanaId || '',
                                tahun: Number(it.tahun) || 2026
                            });
                            added++;
                        });
                        setTimeout(() => ok({ success: true, added: added, skipped: 0 }), 300);
                        break;
                    }
                    default:
                        fail(new Error('Fungsi tidak dikenal di Mode Demo: ' + action));
                }
            }

            const RPC_METHODS = [
                'loginUser',
                'verifyLoginTOTP',
                'resetUser2FA',
                'getAvailableYears',
                'setActiveYear',
                'getAllData',
                'uploadKopSurat',
                'saveItem',
                'deleteItem',
                'generatePDF',
                'createDraftDoc',
                'finalizeDraftToPdf',
                'discardDraftDoc',
                'generateExcelRekap',
                'fetchExternalKegiatanSheet',
                'importExternalKegiatanBatch',
                'rapikanDanBersihkanDrivePdf'
            ];

            function createGasRunner(successHandler, failureHandler) {
                const runner = {
                    withSuccessHandler: function (fn) {
                        return createGasRunner(fn, failureHandler);
                    },
                    withFailureHandler: function (fn) {
                        return createGasRunner(successHandler, fn);
                    }
                };

                RPC_METHODS.forEach(function (methodName) {
                    runner[methodName] = function () {
                        const args = Array.prototype.slice.call(arguments);
                        const apiUrl = getGasApiUrl();
                        if (apiUrl) {
                            callRemoteGasApi(methodName, args)
                                .then(function (data) {
                                    if (typeof successHandler === 'function') successHandler(data);
                                })
                                .catch(function (err) {
                                    if (typeof failureHandler === 'function') {
                                        failureHandler(err);
                                    } else {
                                        console.error('GAS API Error [' + methodName + ']:', err);
                                    }
                                });
                        } else if (isSandboxFallbackEnabled()) {
                            runSandboxAction(methodName, args, successHandler, failureHandler);
                        } else {
                            const err = new Error('URL Backend Google Apps Script (GAS_API_URL) belum dikonfigurasi.');
                            if (typeof failureHandler === 'function') failureHandler(err);
                        }
                    };
                });

                return runner;
            }

            // Jembatan google.script.run untuk hosting eksternal (Cloudflare Pages / GitHub Pages / cPanel)
            window.google = {
                script: {
                    run: createGasRunner(null, null)
                }
            };
        }
