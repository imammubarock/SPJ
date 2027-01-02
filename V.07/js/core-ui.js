        let appState = {
            auctions: [],
            procurements: [],
            workers: [],
            basts: [],
            pejabat: [],
            pelaksana: [],
            tpk: [],
            kegiatan: [],
            supplier: [],
            barang: [],
            users: [],
            tahun_anggaran: [],
            kegiatanCountByYear: {},
            lockedYears: []
        };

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
            users: ['id', 'username', 'password', 'nama', 'role', 'status'],
            tahun_anggaran: ['id', 'tahun', 'keterangan', 'status']
        };

        let wizardResult = {};
        let currentLelangItems = [];
        let currentLelangSuppliers = [];
        let deleteContext = null;

        // Pekerja State untuk Modul Absensi & Rekap Terperinci
        let activeWorkersList = [];

        // Helper Kehadiran Pekerja (mendukung penuh = 1/true, setengah hari = 0.5, absen = 0/false)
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

        function formatRupiah(number) {
            return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(number);
        }

        function isKegiatanTidakDilaksanakan(keg) {
            if (!keg) return false;
            const st = String(keg.statusPelaksanaan || 'aktif').trim().toLowerCase();
            return st === 'tidak dilaksanakan' || st === 'tidak_dilaksanakan';
        }

        function getActiveKegiatanList() {
            return (appState.kegiatan || []).filter(k => !isKegiatanTidakDilaksanakan(k));
        }

        function getKegiatanMissingFields(keg) {
            if (!keg) return [];
            const missing = [];
            const hasMat = keg.paguMaterial !== '' && keg.paguMaterial !== undefined && keg.paguMaterial !== null;
            const hasHok = keg.paguHok !== '' && keg.paguHok !== undefined && keg.paguHok !== null;
            if (!hasMat && !hasHok) {
                missing.push('Pagu Material/Bahan Baku');
                missing.push('Pagu Upah/Tenaga');
            } else {
                if (!hasMat) missing.push('Pagu Material/Bahan Baku');
                if (!hasHok) missing.push('Pagu Upah/Tenaga');
            }
            const hasVol = Number(keg.rencanaP) > 0 || Number(keg.rencanaL) > 0 || Number(keg.rencanaT) > 0;
            if (!hasVol) missing.push('Volume Rencana');
            if (!String(keg.lokasi || '').trim()) missing.push('Lokasi/Dusun');
            return missing;
        }

        function jumpToEditMasterKegiatan(kegId) {
            if (!kegId) return;
            ['modal-lelang', 'modal-spj-barang', 'modal-spj-pekerja', 'modal-bast'].forEach(mid => {
                if (typeof closeModal === 'function') closeModal(mid);
            });
            if (typeof switchTab === 'function') switchTab('master');
            if (typeof switchMasterSubTab === 'function') switchMasterSubTab('kegiatan');
            setTimeout(() => {
                if (typeof editMaster === 'function') editMaster('kegiatan', kegId, true);
            }, 120);
        }

        function getKegiatanBudgetUsage(kegIdOrName, opts) {
            const o = opts || {};
            const keg = (appState.kegiatan || []).find(k => k.id === kegIdOrName || k.nama === kegIdOrName);
            if (!keg) {
                return {
                    pagu: 0, used: 0, remaining: 0, percent: 0, status: 'safe',
                    paguMaterial: 0, spentBarang: 0, remainingMaterial: 0, percentMaterial: 0, overMaterial: false,
                    paguHok: 0, spentPekerja: 0, remainingHok: 0, percentHok: 0, overHok: false
                };
            }

            const pagu = Number(keg.pagu) || 0;
            const paguMaterial = Number(keg.paguMaterial) || 0;
            const paguHok = Number(keg.paguHok) || 0;

            // Belanja Material/Barang (procurements) — kecualikan ID yang sedang diedit jika ada
            const spentBarangExisting = (appState.procurements || [])
                .filter(p => (p.kegiatanId === keg.id || p.kegiatan === keg.nama) && (!o.excludeProcurementId || String(p.id) !== String(o.excludeProcurementId)))
                .reduce((sum, p) => sum + (Number(p.total) || 0), 0);

            // Belanja Upah Pekerja (workers) — kecualikan ID yang sedang diedit jika ada
            const spentPekerjaExisting = (appState.workers || [])
                .filter(w => (w.proyek === keg.nama || w.kegiatan === keg.nama) && (!o.excludeWorkerId || String(w.id) !== String(o.excludeWorkerId)))
                .reduce((sum, w) => sum + (Number(w.kotor) || Number(w.net) || 0), 0);

            const pendingBarang = Number(o.pendingBarang) || 0;
            const pendingPekerja = Number(o.pendingPekerja) || 0;

            const spentBarang = spentBarangExisting + pendingBarang;
            const spentPekerja = spentPekerjaExisting + pendingPekerja;

            const used = spentBarang + spentPekerja;
            const remaining = pagu - used;
            const percent = pagu > 0 ? (used / pagu) * 100 : 0;

            const remainingMaterial = paguMaterial > 0 ? (paguMaterial - spentBarang) : remaining;
            const percentMaterial = paguMaterial > 0 ? (spentBarang / paguMaterial) * 100 : 0;
            const overMaterial = paguMaterial > 0 && remainingMaterial < 0;

            const remainingHok = paguHok > 0 ? (paguHok - spentPekerja) : remaining;
            const percentHok = paguHok > 0 ? (spentPekerja / paguHok) * 100 : 0;
            const overHok = paguHok > 0 && remainingHok < 0;

            let status = 'safe'; // 'safe', 'warning', 'danger'
            if (remaining < 0 || overMaterial || overHok) {
                status = 'danger';
            } else if (percent >= 90 || (paguMaterial > 0 && percentMaterial >= 90) || (paguHok > 0 && percentHok >= 90)) {
                status = 'warning';
            }

            return {
                kegId: keg.id,
                kegNama: keg.nama || '',
                missingFields: getKegiatanMissingFields(keg),
                pagu: pagu,
                used: used,
                remaining: remaining,
                percent: percent,
                status: status,
                paguMaterial: paguMaterial,
                spentBarang: spentBarang,
                spentBarangExisting: spentBarangExisting,
                remainingMaterial: remainingMaterial,
                percentMaterial: percentMaterial,
                overMaterial: overMaterial,
                paguHok: paguHok,
                spentPekerja: spentPekerja,
                spentPekerjaExisting: spentPekerjaExisting,
                remainingHok: remainingHok,
                percentHok: percentHok,
                overHok: overHok
            };
        }

        function showBudgetWarningWidget(element, usage, focusType) {
            if (!element) return;
            element.classList.remove('hidden');

            const isBarangFocus = focusType === 'barang';
            const isPekerjaFocus = focusType === 'pekerja';
            const isOverTotal = usage.remaining < 0;
            const isOverFocus = (isBarangFocus && usage.overMaterial) || (isPekerjaFocus && usage.overHok);
            const isDanger = isOverTotal || isOverFocus;
            const isWarning = !isDanger && (
                usage.percent >= 90 ||
                (isBarangFocus && usage.paguMaterial > 0 && usage.percentMaterial >= 90) ||
                (isPekerjaFocus && usage.paguHok > 0 && usage.percentHok >= 90)
            );

            let bgClass = 'bg-emerald-50 border border-emerald-200 text-emerald-800';
            let icon = 'fa-circle-check text-emerald-500';
            let warningText = 'Anggaran dalam batas aman.';

            if (isOverFocus && isBarangFocus) {
                bgClass = 'bg-rose-50 border-2 border-rose-400 text-rose-800';
                icon = 'fa-triangle-exclamation text-rose-600 text-sm';
                warningText = `⛔ OVER BUDGET MATERIAL/BAHAN BAKU sebesar ${formatRupiah(Math.abs(usage.remainingMaterial))}! Kurangi rincian belanja barang agar tidak melebihi Pagu Material.`;
            } else if (isOverFocus && isPekerjaFocus) {
                bgClass = 'bg-rose-50 border-2 border-rose-400 text-rose-800';
                icon = 'fa-triangle-exclamation text-rose-600 text-sm';
                warningText = `⛔ OVER BUDGET UPAH/TENAGA sebesar ${formatRupiah(Math.abs(usage.remainingHok))}! Kurangi HOK/tarif pekerja agar tidak melebihi Pagu Upah.`;
            } else if (isOverTotal) {
                bgClass = 'bg-rose-50 border-2 border-rose-400 text-rose-800';
                icon = 'fa-triangle-exclamation text-rose-600 text-sm';
                warningText = `⛔ MELEBIHI TOTAL PAGU KEGIATAN sebesar ${formatRupiah(Math.abs(usage.remaining))}! Harap tinjau kembali rincian belanja Anda.`;
            } else if (isWarning) {
                bgClass = 'bg-amber-50 border border-amber-300 text-amber-800';
                icon = 'fa-circle-exclamation text-amber-500';
                warningText = '⚠️ Anggaran hampir habis (penggunaan ≥ 90%).';
            }

            let subBudgetHtml = '';
            if (isBarangFocus && usage.paguMaterial > 0) {
                subBudgetHtml = `
                    <div class="grid grid-cols-3 gap-2 pt-2 mt-1 border-t border-black/10 font-mono text-[10px] uppercase text-slate-600">
                        <div>
                            <span class="block text-[8px] font-sans font-bold text-blue-600">Pagu Material / Bahan Baku</span>
                            <span class="font-bold text-slate-800">${formatRupiah(usage.paguMaterial)}</span>
                        </div>
                        <div>
                            <span class="block text-[8px] font-sans font-bold text-blue-600">Terpakai Material (+ Draf)</span>
                            <span class="font-bold text-slate-800">${formatRupiah(usage.spentBarang)} (${usage.percentMaterial.toFixed(1)}%)</span>
                        </div>
                        <div>
                            <span class="block text-[8px] font-sans font-bold text-blue-600">Sisa Pagu Material</span>
                            <span class="font-extrabold ${usage.remainingMaterial < 0 ? 'text-rose-600' : 'text-emerald-700'}">${formatRupiah(usage.remainingMaterial)}</span>
                        </div>
                    </div>
                `;
            } else if (isPekerjaFocus && usage.paguHok > 0) {
                subBudgetHtml = `
                    <div class="grid grid-cols-3 gap-2 pt-2 mt-1 border-t border-black/10 font-mono text-[10px] uppercase text-slate-600">
                        <div>
                            <span class="block text-[8px] font-sans font-bold text-emerald-700">Pagu Upah / Tenaga</span>
                            <span class="font-bold text-slate-800">${formatRupiah(usage.paguHok)}</span>
                        </div>
                        <div>
                            <span class="block text-[8px] font-sans font-bold text-emerald-700">Terpakai Upah (+ Draf)</span>
                            <span class="font-bold text-slate-800">${formatRupiah(usage.spentPekerja)} (${usage.percentHok.toFixed(1)}%)</span>
                        </div>
                        <div>
                            <span class="block text-[8px] font-sans font-bold text-emerald-700">Sisa Pagu Upah</span>
                            <span class="font-extrabold ${usage.remainingHok < 0 ? 'text-rose-600' : 'text-emerald-700'}">${formatRupiah(usage.remainingHok)}</span>
                        </div>
                    </div>
                `;
            }

            const missingList = Array.isArray(usage.missingFields) ? usage.missingFields : [];
            const missingHtml = missingList.length > 0
                ? `<div class="mt-1.5 p-2 rounded bg-amber-50 border border-amber-300 text-amber-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2 font-sans">
                       <div class="text-[10.5px] leading-snug">
                           <i class="fa-solid fa-circle-info text-amber-600 mr-1"></i>
                           Kegiatan <strong>"${String(usage.kegNama || 'ini').replace(/</g, '&lt;')}"</strong> belum memiliki rincian:
                           <strong class="text-rose-700">${missingList.join(', ')}</strong>.
                       </div>
                       ${usage.kegId ? `<button type="button" onclick="jumpToEditMasterKegiatan('${usage.kegId}')" class="shrink-0 px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-bold transition-colors">Lengkapi Sekarang &rarr;</button>` : ''}
                   </div>`
                : '';

            element.className = `mt-2 p-3 rounded-lg flex flex-col gap-1.5 text-[11px] font-semibold leading-relaxed shadow-sm ${bgClass}`;
            element.innerHTML = `
                <div class="flex items-center gap-1.5 font-bold">
                    <i class="fa-solid ${icon}"></i>
                    <span>Informasi Status Anggaran Kegiatan</span>
                </div>
                <div class="grid grid-cols-3 gap-2 mt-1 font-mono text-[10px] uppercase text-slate-600">
                    <div>
                        <span class="block text-[8px] font-sans font-semibold text-slate-400">Total Pagu Kegiatan</span>
                        <span class="font-bold text-slate-800">${formatRupiah(usage.pagu)}</span>
                    </div>
                    <div>
                        <span class="block text-[8px] font-sans font-semibold text-slate-400">Total Realisasi (+ Draf)</span>
                        <span class="font-bold text-slate-800">${formatRupiah(usage.used)} (${usage.percent.toFixed(1)}%)</span>
                    </div>
                    <div>
                        <span class="block text-[8px] font-sans font-semibold text-slate-400">Sisa Total Pagu</span>
                        <span class="font-bold ${usage.remaining < 0 ? 'text-rose-600' : 'text-emerald-700'}">${formatRupiah(usage.remaining)}</span>
                    </div>
                </div>
                ${subBudgetHtml}
                <p class="text-[10.5px] mt-1 font-sans ${isDanger ? 'font-bold text-rose-700' : 'italic text-slate-500'}">${warningText}</p>
                ${missingHtml}
            `;
        }

        function onSpjPekerjaProyekChange() {
            const projName = document.getElementById('spj-pekerja-proyek')?.value || '';
            const warningContainer = document.getElementById('spj-pekerja-budget-warning-container');
            const warningEl = document.getElementById('spj-pekerja-budget-warning');
            const matchKeg = (appState.kegiatan || []).find(k => k.nama === projName);
            if (matchKeg) {
                if (typeof recalcAllSalaryCalculations === 'function') {
                    recalcAllSalaryCalculations();
                } else {
                    const editId = document.getElementById('spj-pekerja-edit-id')?.value || '';
                    const usage = getKegiatanBudgetUsage(matchKeg.id, { excludeWorkerId: editId });
                    showBudgetWarningWidget(warningEl, usage, 'pekerja');
                }
                if (warningContainer) warningContainer.classList.remove('hidden');
            } else {
                if (warningContainer) warningContainer.classList.add('hidden');
            }
        }

        function formatDateIndonesia(dateStr) {
            if (!dateStr) return '-';
            const dateObj = new Date(dateStr);
            const months = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
            const day = String(dateObj.getDate()).padStart(2, '0');
            const month = months[dateObj.getMonth()];
            const year = dateObj.getFullYear();
            return `${day} ${month} ${year}`;
        }

        function getRomanMonth(dateStr) {
            const date = dateStr ? new Date(dateStr) : new Date();
            const roman = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];
            return roman[date.getMonth()];
        }

        function showToast(message, type = 'success') {
            if ((type === 'error' || type === 'warning') && typeof dismissLoadingImmediately === 'function') {
                dismissLoadingImmediately();
            }
            const container = document.getElementById('toast-container');
            if (!container) return;

            const themes = {
                success: {
                    title: 'Berhasil',
                    icon: 'fa-circle-check',
                    iconBg: 'rgba(16, 185, 129, 0.14)',
                    iconColor: '#059669',
                    barColor: 'linear-gradient(90deg, #10b981, #059669)'
                },
                error: {
                    title: 'Terjadi Kesalahan',
                    icon: 'fa-circle-xmark',
                    iconBg: 'rgba(244, 63, 94, 0.14)',
                    iconColor: '#e11d48',
                    barColor: 'linear-gradient(90deg, #f43f5e, #e11d48)'
                },
                warning: {
                    title: 'Perhatian',
                    icon: 'fa-triangle-exclamation',
                    iconBg: 'rgba(245, 158, 11, 0.16)',
                    iconColor: '#d97706',
                    barColor: 'linear-gradient(90deg, #f59e0b, #d97706)'
                },
                info: {
                    title: 'Informasi',
                    icon: 'fa-circle-info',
                    iconBg: 'rgba(59, 130, 246, 0.14)',
                    iconColor: '#2563eb',
                    barColor: 'linear-gradient(90deg, #3b82f6, #1d4ed8)'
                }
            };
            const cfg = themes[type] || themes.success;

            const toast = document.createElement('div');
            toast.className = 'glass-toast';

            const iconWrap = document.createElement('div');
            iconWrap.style.cssText = 'width:30px;height:30px;border-radius:10px;display:flex;align-items:center;justify-content:center;flex-shrink:0;background:' + cfg.iconBg + ';color:' + cfg.iconColor + ';font-size:14px;';
            iconWrap.innerHTML = '<i class="fa-solid ' + cfg.icon + '"></i>';

            const bodyWrap = document.createElement('div');
            bodyWrap.style.cssText = 'flex:1;min-width:0;';
            const titleEl = document.createElement('p');
            titleEl.style.cssText = 'margin:0;font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;color:' + cfg.iconColor + ';';
            titleEl.textContent = cfg.title;
            const msgEl = document.createElement('p');
            msgEl.style.cssText = 'margin:2px 0 0 0;font-size:12px;font-weight:600;color:#1e293b;line-height:1.35;word-break:break-word;';
            msgEl.textContent = message;
            bodyWrap.appendChild(titleEl);
            bodyWrap.appendChild(msgEl);

            const closeBtn = document.createElement('button');
            closeBtn.type = 'button';
            closeBtn.title = 'Tutup';
            closeBtn.style.cssText = 'background:transparent;border:none;color:#94a3b8;cursor:pointer;padding:2px 4px;font-size:12px;line-height:1;flex-shrink:0;';
            closeBtn.innerHTML = '<i class="fa-solid fa-xmark"></i>';

            const progBar = document.createElement('div');
            progBar.className = 'glass-toast-progress';
            progBar.style.background = cfg.barColor;

            toast.appendChild(iconWrap);
            toast.appendChild(bodyWrap);
            toast.appendChild(closeBtn);
            toast.appendChild(progBar);
            container.appendChild(toast);

            let dismissed = false;
            const dismiss = function () {
                if (dismissed) return;
                dismissed = true;
                toast.classList.add('toast-leaving');
                setTimeout(function () {
                    if (toast.parentNode) toast.parentNode.removeChild(toast);
                }, 240);
            };

            closeBtn.onclick = dismiss;

            let remaining = 4000;
            let startTs = Date.now();
            let timerId = setTimeout(dismiss, remaining);

            toast.addEventListener('mouseenter', function () {
                clearTimeout(timerId);
                remaining = Math.max(400, remaining - (Date.now() - startTs));
            });
            toast.addEventListener('mouseleave', function () {
                startTs = Date.now();
                timerId = setTimeout(dismiss, remaining);
            });
        }

        const _loadingCtrl = {
            active: false,
            completing: false,
            startTs: 0,
            progress: 0,
            stepIdx: 0,
            steps: [],
            tickInterval: null,
            deferTimer: null,
            hideTimer: null
        };

        function _detectLoadingProfile(text) {
            const t = String(text || '').toLowerCase();
            if (/pdf|google docs|laporan|excel|rekap|bast/.test(t) && !/menyimpan/.test(t)) {
                return {
                    mode: 'pdf',
                    badge: 'GENERATOR DOKUMEN',
                    badgeCls: 'bg-indigo-50 text-indigo-700 border-indigo-200/80',
                    dotCls: 'bg-indigo-500',
                    accentCls: 'from-indigo-500 via-blue-500 to-cyan-500',
                    barBg: 'linear-gradient(90deg,#4f46e5,#2563eb,#06b6d4,#4f46e5)',
                    steps: [
                        'Menyiapkan template & format dokumen...',
                        'Mengisi rincian kegiatan, nominal & pajak...',
                        'Merender berkas di server Google Cloud...',
                        'Menyelesaikan tautan arsip Google Drive...'
                    ],
                    stepMs: 2400
                };
            }
            if (/hapus|delete|mereset|mengunci|membuka kunci/.test(t)) {
                return {
                    mode: 'delete',
                    badge: /hapus|delete/.test(t) ? 'PEMBARUAN ARSIP' : 'KEAMANAN SISTEM',
                    badgeCls: 'bg-amber-50 text-amber-700 border-amber-200/80',
                    dotCls: 'bg-amber-500',
                    accentCls: 'from-amber-500 via-orange-500 to-rose-500',
                    barBg: 'linear-gradient(90deg,#d97706,#f59e0b,#ea580c,#d97706)',
                    steps: [
                        'Memverifikasi izin akses & status tahun...',
                        'Memperbarui catatan di Google Sheets...',
                        'Menyelesaikan perubahan database...'
                    ],
                    stepMs: 1600
                };
            }
            if (/simpan|memperbarui|unggah|impor|import/.test(t)) {
                return {
                    mode: 'save',
                    badge: 'SIMPAN KE CLOUD',
                    badgeCls: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
                    dotCls: 'bg-emerald-500',
                    accentCls: 'from-emerald-500 via-teal-500 to-cyan-500',
                    barBg: 'linear-gradient(90deg,#059669,#10b981,#14b8a6,#059669)',
                    steps: [
                        'Memvalidasi kelengkapan data masukan...',
                        'Menulis data aman ke Google Sheets...',
                        'Memastikan sinkronisasi arsip cloud...'
                    ],
                    stepMs: 1500
                };
            }
            return {
                mode: 'sync',
                badge: 'SINKRONISASI CLOUD',
                badgeCls: 'bg-teal-50 text-teal-700 border-teal-200/80',
                dotCls: 'bg-teal-500',
                accentCls: 'from-teal-500 via-emerald-500 to-cyan-500',
                barBg: 'linear-gradient(90deg,#0d9488,#10b981,#14b8a6,#0d9488)',
                steps: [
                    'Menghubungkan ke Google Spreadsheet...',
                    'Memuat data kegiatan, pengadaan & BAST...',
                    'Menyiapkan tampilan dashboard SIPAB...'
                ],
                stepMs: 1600
            };
        }

        function _getLoadingSvg(mode) {
            if (mode === 'done') {
                return `
                    <svg viewBox="0 0 80 80" class="w-20 h-20 sipab-success-pop" fill="none">
                        <circle cx="40" cy="40" r="34" fill="#ecfdf5"/>
                        <circle cx="40" cy="40" r="26" stroke="#10b981" stroke-width="4" stroke-linecap="round" class="sipab-check-circle"/>
                        <path d="M28 41.5L36.5 50L53 32.5" stroke="#059669" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round" class="sipab-check-mark"/>
                    </svg>`;
            }
            if (mode === 'pdf') {
                return `
                    <svg viewBox="0 0 80 80" class="w-20 h-20" fill="none">
                        <circle cx="40" cy="40" r="34" fill="#eef2ff" class="sipab-pulse-ring"/>
                        <rect x="21" y="14" width="38" height="50" rx="6" fill="#ffffff" stroke="#6366f1" stroke-width="2.5"/>
                        <path d="M47 14V24H59" stroke="#6366f1" stroke-width="2.2" stroke-linejoin="round"/>
                        <rect x="27" y="28" width="22" height="3.5" rx="1.75" fill="#c7d2fe"/>
                        <rect x="27" y="36" width="26" height="3.5" rx="1.75" fill="#a5b4fc"/>
                        <rect x="27" y="44" width="18" height="3.5" rx="1.75" fill="#c7d2fe"/>
                        <rect x="27" y="52" width="24" height="3.5" rx="1.75" fill="#e0e7ff"/>
                        <g class="sipab-scan">
                            <rect x="17" y="21" width="46" height="3.5" rx="1.75" fill="#4f46e5"/>
                            <rect x="19" y="24.5" width="42" height="8" fill="url(#sipabPdfGlow)" opacity="0.35"/>
                        </g>
                        <defs>
                            <linearGradient id="sipabPdfGlow" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stop-color="#4f46e5"/>
                                <stop offset="100%" stop-color="#4f46e5" stop-opacity="0"/>
                            </linearGradient>
                        </defs>
                    </svg>`;
            }
            if (mode === 'save') {
                return `
                    <svg viewBox="0 0 80 80" class="w-20 h-20" fill="none">
                        <circle cx="40" cy="40" r="34" fill="#ecfdf5" class="sipab-pulse-ring"/>
                        <circle cx="40" cy="40" r="30" stroke="#a7f3d0" stroke-width="2" stroke-dasharray="14 8" class="sipab-orbit"/>
                        <path d="M27 50H54C58.4 50 62 46.6 62 42.3C62 38.4 59 35.2 55.2 34.7C53.9 27.9 47.9 23 40.7 23C33.1 23 26.8 28.9 26.1 36.4C22.1 37.1 19 40.5 19 44.6C19 47.6 22.6 50 27 50Z" fill="#ffffff" stroke="#059669" stroke-width="2.5" stroke-linejoin="round"/>
                        <path d="M40 44V32M40 32L35.5 36.5M40 32L44.5 36.5" stroke="#10b981" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" class="sipab-float-1"/>
                        <circle cx="32" cy="45" r="2" fill="#34d399" class="sipab-float-2"/>
                        <circle cx="49" cy="44" r="2" fill="#10b981" class="sipab-float-3"/>
                    </svg>`;
            }
            if (mode === 'delete') {
                return `
                    <svg viewBox="0 0 80 80" class="w-20 h-20" fill="none">
                        <circle cx="40" cy="40" r="34" fill="#fffbeb" class="sipab-pulse-ring"/>
                        <circle cx="40" cy="40" r="28" stroke="#fcd34d" stroke-width="3" stroke-dasharray="20 12" class="sipab-orbit"/>
                        <circle cx="40" cy="40" r="21" stroke="#f59e0b" stroke-width="2.5" stroke-dasharray="12 10" class="sipab-orbit-rev"/>
                        <rect x="31" y="29" width="18" height="22" rx="4" fill="#ffffff" stroke="#d97706" stroke-width="2.4"/>
                        <path d="M35 36H45M35 41H45M35 46H41" stroke="#f59e0b" stroke-width="2.2" stroke-linecap="round"/>
                    </svg>`;
            }
            return `
                <svg viewBox="0 0 80 80" class="w-20 h-20" fill="none">
                    <circle cx="40" cy="40" r="34" fill="#f0fdfa" class="sipab-pulse-ring"/>
                    <circle cx="40" cy="40" r="29" stroke="#14b8a6" stroke-width="3" stroke-linecap="round" stroke-dasharray="46 36" class="sipab-orbit"/>
                    <circle cx="40" cy="40" r="21" stroke="#0d9488" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="28 24" class="sipab-orbit-rev"/>
                    <ellipse cx="40" cy="34" rx="10" ry="4" fill="#ffffff" stroke="#0f766e" stroke-width="2.2"/>
                    <path d="M30 34V45C30 47.2 34.5 49 40 49C45.5 49 50 47.2 50 45V34" fill="#ffffff" stroke="#0f766e" stroke-width="2.2"/>
                    <path d="M30 39.5C30 41.7 34.5 43.5 40 43.5C45.5 43.5 50 41.7 50 39.5" stroke="#14b8a6" stroke-width="2"/>
                </svg>`;
        }

        function _renderLoadingStepDots(total, activeIdx, allDone) {
            const box = document.getElementById('loading-steps-dots');
            if (!box) return;
            let html = '';
            for (let i = 0; i < total; i++) {
                if (allDone || i < activeIdx) {
                    html += '<span class="w-4 h-1.5 rounded-full bg-emerald-500 transition-all duration-300"></span>';
                } else if (i === activeIdx) {
                    html += '<span class="w-6 h-1.5 rounded-full bg-teal-600 animate-pulse transition-all duration-300"></span>';
                } else {
                    html += '<span class="w-2 h-1.5 rounded-full bg-slate-200 transition-all duration-300"></span>';
                }
            }
            box.innerHTML = html;
        }

        function _clearLoadingTimers() {
            if (_loadingCtrl.tickInterval) { clearInterval(_loadingCtrl.tickInterval); _loadingCtrl.tickInterval = null; }
            if (_loadingCtrl.deferTimer) { clearTimeout(_loadingCtrl.deferTimer); _loadingCtrl.deferTimer = null; }
            if (_loadingCtrl.hideTimer) { clearTimeout(_loadingCtrl.hideTimer); _loadingCtrl.hideTimer = null; }
        }

        function dismissLoadingImmediately() {
            const overlay = document.getElementById('loading-overlay');
            _clearLoadingTimers();
            _loadingCtrl.active = false;
            _loadingCtrl.completing = false;
            if (!overlay) return;
            overlay.classList.remove('is-visible', 'is-leaving', 'flex');
            overlay.classList.add('hidden');
        }

        // ==================== GLOBAL LOADING BUTTON ENGINE (ANTI DOUBLE-CLICK) ====================
        window._spjLastActionBtn = null;
        window._spjActiveLoadingBtns = new Set();

        function _deriveShortLoadingLabel(msg) {
            const s = String(msg || '').toLowerCase();
            if (s.includes('pdf') || s.includes('cetak')) return 'Membuat PDF...';
            if (s.includes('hapus') || s.includes('delete')) return 'Menghapus...';
            if (s.includes('ekspor') || s.includes('export') || s.includes('rekap')) return 'Mengekspor...';
            if (s.includes('impor') || s.includes('import')) return 'Mengimpor...';
            if (s.includes('rapikan') || s.includes('drive')) return 'Merapikan...';
            if (s.includes('sinkron') || s.includes('refresh') || s.includes('memuat')) return 'Menyinkronkan...';
            if (s.includes('perbarui') || s.includes('update')) return 'Memperbarui...';
            if (s.includes('simpan') || s.includes('save')) return 'Menyimpan...';
            return 'Memproses...';
        }

        function setButtonLoading(btn, isLoading, loadingText) {
            if (!btn || !(btn instanceof HTMLElement)) return;
            if (isLoading) {
                if (btn.dataset.spjBtnLoading === '1') return;
                btn.dataset.spjOrigHtml = btn.innerHTML;
                btn.dataset.spjOrigDisabled = btn.disabled ? '1' : '0';
                btn.dataset.spjBtnLoading = '1';
                btn.disabled = true;
                btn.classList.add('spj-btn-loading');

                const isIconOnly = (btn.textContent || '').trim() === '';
                if (isIconOnly) {
                    btn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i>';
                } else {
                    const label = loadingText || 'Memproses...';
                    btn.innerHTML = `<i class="fa-solid fa-circle-notch fa-spin mr-1.5"></i><span>${label}</span>`;
                }
                window._spjActiveLoadingBtns.add(btn);
            } else {
                if (btn.dataset.spjBtnLoading !== '1') return;
                if (btn.dataset.spjOrigHtml !== undefined) {
                    btn.innerHTML = btn.dataset.spjOrigHtml;
                }
                btn.disabled = (btn.dataset.spjOrigDisabled === '1');
                btn.classList.remove('spj-btn-loading');
                delete btn.dataset.spjOrigHtml;
                delete btn.dataset.spjOrigDisabled;
                delete btn.dataset.spjBtnLoading;
                window._spjActiveLoadingBtns.delete(btn);
            }
        }

        function resetAllLoadingButtons() {
            Array.from(window._spjActiveLoadingBtns).forEach(btn => {
                try { setButtonLoading(btn, false); } catch (e) {}
            });
            window._spjActiveLoadingBtns.clear();
        }

        function _ensureMiniLoadingBar() {
            let bar = document.getElementById('spj-top-loading-bar');
            if (!bar) {
                bar = document.createElement('div');
                bar.id = 'spj-top-loading-bar';
                bar.className = 'spj-top-loading-bar hidden';
                document.body.appendChild(bar);
            }
            return bar;
        }

        function _ensureLoadingStatusPill() {
            let pill = document.getElementById('spj-live-loading-pill');
            if (!pill) {
                pill = document.createElement('div');
                pill.id = 'spj-live-loading-pill';
                pill.className = 'spj-live-loading-pill hidden';
                pill.innerHTML = `
                    <span class="spj-pill-spinner" id="spj-pill-icon"><i class="fa-solid fa-circle-notch fa-spin"></i></span>
                    <span class="spj-pill-text" id="spj-pill-text">Sedang memproses...</span>
                    <span class="spj-pill-timer" id="spj-pill-timer">0,0 dtk</span>
                `;
                document.body.appendChild(pill);
            }
            return pill;
        }

        // Capture-phase listener: proteksi ketat anti double-click (debounce 450ms + blokir klik tombol aksi saat proses berjalan)
        document.addEventListener('click', function (ev) {
            const btn = ev.target && ev.target.closest ? ev.target.closest('button') : null;
            if (!btn) return;

            // 1. Jika tombol sedang loading atau disabled -> blokir mutlak
            if (btn.dataset.spjBtnLoading === '1' || btn.disabled) {
                ev.preventDefault();
                ev.stopImmediatePropagation();
                return;
            }

            // 2. Izinkan tombol navigasi sidebar, subtab, dan tombol buka ulang/tutup modal
            const isNavOrSafe =
                btn.classList.contains('nav-btn') ||
                btn.classList.contains('side-sub-btn') ||
                btn.classList.contains('sub-master-btn') ||
                btn.id === 'btn-reopen-draft-doc' ||
                (btn.getAttribute('onclick') || '').includes('closeModal') ||
                (btn.getAttribute('onclick') || '').includes('toggleSidebar');
            if (isNavOrSafe) return;

            // 3. Jika sedang ada proses cloud aktif -> cegah klik tombol aksi lain agar tidak tabrakan / double submit
            if (_loadingCtrl && _loadingCtrl.active) {
                ev.preventDefault();
                ev.stopImmediatePropagation();
                const pill = document.getElementById('spj-live-loading-pill');
                if (pill) {
                    pill.style.transform = 'translateX(-50%) scale(1.05)';
                    setTimeout(() => { pill.style.transform = 'translateX(-50%)'; }, 160);
                }
                return;
            }

            // 4. Cooldown cepat 450ms pada tombol yang sama untuk mencegah klik ganda tak sengaja (double-tap)
            const nowTs = Date.now();
            if (btn._spjLastClickTs && (nowTs - btn._spjLastClickTs) < 450) {
                ev.preventDefault();
                ev.stopImmediatePropagation();
                return;
            }
            btn._spjLastClickTs = nowTs;
            window._spjLastActionBtn = { el: btn, ts: nowTs };
        }, true);

        document.addEventListener('submit', function (ev) {
            const form = ev.target;
            if (!form || !form.querySelector) return;
            if (_loadingCtrl && _loadingCtrl.active) {
                ev.preventDefault();
                ev.stopImmediatePropagation();
                return;
            }
            const submitBtn = form.querySelector('button[type="submit"]');
            if (submitBtn) {
                if (submitBtn.dataset.spjBtnLoading === '1') {
                    ev.preventDefault();
                    ev.stopImmediatePropagation();
                    return;
                }
                window._spjLastActionBtn = { el: submitBtn, ts: Date.now() };
            }
        }, true);

        function showLoading(show, text = 'Menghubungkan ke Google Drive...') {
            // Pastikan fullscreen overlay lama selalu tersembunyi (diganti Loading Button + Pill Status Jelas + Top Bar)
            dismissLoadingImmediately();
            const topBar = _ensureMiniLoadingBar();
            const pill = _ensureLoadingStatusPill();
            const pillText = document.getElementById('spj-pill-text');
            const pillIcon = document.getElementById('spj-pill-icon');
            const pillTimer = document.getElementById('spj-pill-timer');

            if (show) {
                _clearLoadingTimers();
                _loadingCtrl.active = true;
                _loadingCtrl.startTs = Date.now();
                if (topBar) topBar.classList.remove('hidden');

                if (pill) {
                    pill.classList.remove('hidden', 'is-done');
                    if (pillIcon) pillIcon.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i>';
                    if (pillText) pillText.textContent = text || 'Sedang memproses...';
                    if (pillTimer) pillTimer.textContent = '0,0 dtk';
                }

                _loadingCtrl.tickInterval = setInterval(() => {
                    if (!_loadingCtrl.active) return;
                    const secStr = ((Date.now() - _loadingCtrl.startTs) / 1000).toFixed(1).replace('.', ',');
                    if (pillTimer) pillTimer.textContent = secStr + ' dtk';
                }, 150);

                const last = window._spjLastActionBtn;
                if (last && last.el && (Date.now() - last.ts) < 2500 && document.body.contains(last.el)) {
                    setButtonLoading(last.el, true, _deriveShortLoadingLabel(text));
                }
                return;
            }

            const wasActive = !!_loadingCtrl.active;
            _clearLoadingTimers();
            _loadingCtrl.active = false;
            if (topBar) topBar.classList.add('hidden');
            resetAllLoadingButtons();

            if (pill) {
                if (wasActive && !pill.classList.contains('hidden')) {
                    pill.classList.add('is-done');
                    if (pillIcon) pillIcon.innerHTML = '<i class="fa-solid fa-circle-check"></i>';
                    if (pillText) pillText.textContent = 'Proses Selesai';
                    _loadingCtrl.hideTimer = setTimeout(() => {
                        pill.classList.add('hidden');
                        pill.classList.remove('is-done');
                    }, 550);
                } else {
                    pill.classList.add('hidden');
                    pill.classList.remove('is-done');
                }
            }
        }

        function toggleSidebar() {
            const sidebar = document.getElementById('sidebar');
            const overlay = document.getElementById('sidebar-overlay');
            if (window.innerWidth >= 768) {
                toggleSidebarCollapse();
                return;
            }
            if (sidebar.classList.contains('-translate-x-full')) {
                sidebar.classList.remove('-translate-x-full');
                overlay.classList.remove('hidden');
            } else {
                sidebar.classList.add('-translate-x-full');
                overlay.classList.add('hidden');
            }
        }

        function toggleSidebarCollapse(forceState) {
            const sidebar = document.getElementById('sidebar');
            if (!sidebar) return;
            const shouldCollapse = typeof forceState === 'boolean'
                ? forceState
                : !sidebar.classList.contains('sidebar-collapsed');

            sidebar.classList.toggle('sidebar-collapsed', shouldCollapse);
            try {
                localStorage.setItem('sipab_sidebar_collapsed', shouldCollapse ? '1' : '0');
            } catch (e) { }

            hideMiniRailTooltip();

            // Perbarui posisi indikator aktif setelah animasi lebar sidebar selesai
            setTimeout(function () {
                const activeNav = document.querySelector('#sidebar-nav .nav-btn.nav-active') || document.getElementById('btn-dashboard');
                if (activeNav && typeof moveSidebarIndicator === 'function') {
                    moveSidebarIndicator(activeNav);
                }
            }, 340);
        }

        // ==================== DARK MODE & SIDEBAR QUICK SEARCH (ECOMIC GLASS UI) ====================
        function syncSpjDarkModeUI() {
            const isDark = document.documentElement.classList.contains('dark-mode');
            const sw = document.getElementById('eco-darkmode-switch');
            const ic = document.getElementById('eco-darkmode-icon');
            if (sw) sw.classList.toggle('is-on', isDark);
            if (ic) ic.className = isDark ? 'fa-solid fa-sun w-4 text-center text-amber-400' : 'fa-regular fa-moon w-4 text-center';
        }

        function toggleSpjDarkMode(forceState) {
            const nextDark = typeof forceState === 'boolean'
                ? forceState
                : !document.documentElement.classList.contains('dark-mode');
            document.documentElement.classList.toggle('dark-mode', nextDark);
            try {
                localStorage.setItem('sipab_dark_mode', nextDark ? '1' : '0');
            } catch (e) {}
            syncSpjDarkModeUI();
            if (typeof updateDashboardStats === 'function' && window.dashCompositionChart) {
                try { updateDashboardStats(); } catch (eChart) {}
            }
        }

        function filterSidebarMenu(rawQuery) {
            const q = String(rawQuery || '').trim().toLowerCase();
            const navBtns = document.querySelectorAll('#sidebar-nav .nav-btn');
            const subBtns = document.querySelectorAll('#master-accordion-panel .side-sub-btn');
            const perms = (typeof getCurrentUserPermissions === 'function') ? getCurrentUserPermissions() : null;

            let anyMasterSubMatch = false;
            subBtns.forEach(sb => {
                const txt = (sb.textContent || '').trim().toLowerCase();
                const match = !q || txt.includes(q);
                sb.style.display = match ? '' : 'none';
                if (q && match) anyMasterSubMatch = true;
            });

            navBtns.forEach(btn => {
                const tabKey = (btn.id || '').replace(/^btn-/, '');
                if (currentUser && perms && perms.tabs && !perms.tabs.includes(tabKey)) {
                    return;
                }
                const txt = ((btn.textContent || '') + ' ' + (btn.getAttribute('data-tooltip') || '')).toLowerCase();
                const match = !q || txt.includes(q) || (tabKey === 'master' && anyMasterSubMatch);
                btn.style.display = match ? '' : 'none';
            });

            if (q && anyMasterSubMatch) {
                setMasterAccordionOpen(true);
            }
            const activeNav = document.querySelector('#sidebar-nav .nav-btn.nav-active');
            if (activeNav && activeNav.style.display !== 'none') {
                requestAnimationFrame(() => moveSidebarIndicator(activeNav));
            }
        }

        document.addEventListener('keydown', function (ev) {
            if ((ev.ctrlKey || ev.metaKey) && ev.key === '1') {
                const searchEl = document.getElementById('sidebar-menu-search');
                if (searchEl && searchEl.offsetParent !== null) {
                    ev.preventDefault();
                    searchEl.focus();
                    searchEl.select();
                }
            }
        });
        setTimeout(syncSpjDarkModeUI, 50);

        function setMasterAccordionOpen(open) {
            const panel = document.getElementById('master-accordion-panel');
            const chev = document.getElementById('master-accordion-chevron');
            if (panel) panel.classList.toggle('open', !!open);
            if (chev) chev.classList.toggle('rotated', !!open);
            setTimeout(function () {
                const activeNav = document.querySelector('#sidebar-nav .nav-btn.nav-active');
                if (activeNav && typeof moveSidebarIndicator === 'function') {
                    moveSidebarIndicator(activeNav);
                }
            }, 330);
        }

        function handleMasterMenuClick() {
            const sidebar = document.getElementById('sidebar');
            const panel = document.getElementById('master-accordion-panel');
            const isMasterActive = document.getElementById('btn-master')?.classList.contains('nav-active');
            const isCollapsed = sidebar && sidebar.classList.contains('sidebar-collapsed') && window.innerWidth >= 768;

            if (isCollapsed) {
                switchTab('master');
                return;
            }

            if (isMasterActive && panel && panel.classList.contains('open')) {
                setMasterAccordionOpen(false);
            } else {
                setMasterAccordionOpen(true);
                switchTab('master');
            }
        }

        function openMasterFromSidebar(panelId) {
            const perms = getCurrentUserPermissions();
            if ((panelId === 'users' || panelId === 'tahun' || panelId === 'setting') && currentUser && !perms.canManageUsers) {
                showToast('Hanya Admin / Kaur Keuangan yang memiliki hak kelola menu ini.', 'warning');
                return;
            }
            const masterTab = document.getElementById('tab-master');
            const isAlreadyOnMaster = masterTab && !masterTab.classList.contains('hidden');
            setMasterAccordionOpen(true);
            if (!isAlreadyOnMaster) {
                switchTab('master');
            }
            switchMasterSubTab(panelId);

            if (window.innerWidth < 768) {
                document.getElementById('sidebar').classList.add('-translate-x-full');
                document.getElementById('sidebar-overlay').classList.add('hidden');
            }
        }

        function showMiniRailTooltip(btn) {
            const sidebar = document.getElementById('sidebar');
            const tip = document.getElementById('sidebar-mini-tooltip');
            if (!sidebar || !tip || !btn) return;
            if (!sidebar.classList.contains('sidebar-collapsed') || window.innerWidth < 768) {
                hideMiniRailTooltip();
                return;
            }
            const label = btn.getAttribute('data-tooltip') || '';
            if (!label) return;
            const badgeEl = btn.querySelector('.nav-count-badge');
            const badgeText = badgeEl ? badgeEl.textContent.trim() : '';

            tip.innerHTML = badgeText
                ? '<span>' + label + '</span><span style="background:#3b82f6;color:#fff;padding:1px 6px;border-radius:99px;font-size:10px;">' + badgeText + '</span>'
                : '<span>' + label + '</span>';

            const rect = btn.getBoundingClientRect();
            tip.style.left = (rect.right + 14) + 'px';
            tip.style.top = (rect.top + rect.height / 2 - 15) + 'px';
            tip.classList.add('visible');
        }

        function hideMiniRailTooltip() {
            const tip = document.getElementById('sidebar-mini-tooltip');
            if (tip) tip.classList.remove('visible');
        }

        (function initFloatingMiniRailUI() {
            document.addEventListener('mouseover', function (ev) {
                const btn = ev.target && ev.target.closest ? ev.target.closest('#sidebar-nav .nav-btn') : null;
                if (btn) showMiniRailTooltip(btn);
            });
            document.addEventListener('mouseout', function (ev) {
                const btn = ev.target && ev.target.closest ? ev.target.closest('#sidebar-nav .nav-btn') : null;
                if (btn && (!ev.relatedTarget || !btn.contains(ev.relatedTarget))) {
                    hideMiniRailTooltip();
                }
            });
            try {
                if (localStorage.getItem('sipab_sidebar_collapsed') === '1' && window.innerWidth >= 768) {
                    const sb = document.getElementById('sidebar');
                    if (sb) sb.classList.add('sidebar-collapsed');
                }
            } catch (e) { }
        })();

        // ==================== UNIVERSAL ANIMATED NUMBER COUNTER (COUNT-UP / ODOMETER) ====================
        const activeCountUpRegistry = new Set();
        const countUpScheduleMap = new Map();

        function finishAllCountUps() {
            activeCountUpRegistry.forEach(function (finishFn) {
                try { finishFn(); } catch (e) { }
            });
            activeCountUpRegistry.clear();
        }
        window.addEventListener('beforeprint', finishAllCountUps);

        function formatCountUpIntID(num) {
            const absRounded = Math.round(Math.abs(num));
            return absRounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
        }

        function formatCountUpDecimal(num, decimals, decSep, useThousandSep) {
            const sign = num < 0 ? '-' : '';
            const fixed = Math.abs(num).toFixed(decimals);
            const parts = fixed.split('.');
            const intPart = useThousandSep ? parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') : parts[0];
            if (decimals > 0 && parts.length > 1) {
                return sign + intPart + decSep + parts[1];
            }
            return sign + intPart;
        }

        function parseCountUpTokens(text, parentEl) {
            const tokens = [];
            if (!text || !/\d/.test(text)) return tokens;

            // Gabungan pola: 1) Mata uang Rupiah, 2) Persentase, 3) Qty: N, 4) Angka dengan satuan/keterangan
            const combinedRegex = /(-?)Rp([\u00A0\s]+)(-?)(\d{1,3}(?:\.\d{3})*(?:,\d+)?|\d+(?:,\d+)?)|(-?\d+(?:[.,]\d+)?)%|(Qty:\s*)(\d+)|\b(\d{1,3}(?:\.\d{3})*|\d+)(?=\s+(?:Kegiatan|Orang|Hari|Siklus|Berkas|Transaksi|Item|data|dari|Paket|Dokumen|Unit|Sak|Batang|M3|Rim|Pcs|Buah|Kg|Liter|Meter|Set|Box|Dus|Lusin)\b)/gi;

            let match;
            while ((match = combinedRegex.exec(text)) !== null) {
                const start = match.index;
                const end = start + match[0].length;

                if (match[4] !== undefined) {
                    // Format Rupiah (contoh: Rp 150.000.000 atau -Rp 500.000)
                    const sign1 = match[1] || '';
                    const spc = match[2] || ' ';
                    const sign2 = match[3] || '';
                    const numStr = match[4];
                    const isNeg = (sign1 === '-' || sign2 === '-');
                    const decParts = numStr.split(',');
                    const decimals = decParts.length > 1 ? decParts[1].length : 0;
                    const rawVal = parseFloat(numStr.replace(/\./g, '').replace(',', '.')) * (isNeg ? -1 : 1);
                    if (!isNaN(rawVal) && rawVal !== 0) {
                        tokens.push({
                            start: start,
                            end: end,
                            val: rawVal,
                            format: function (v) {
                                const neg = v < 0;
                                const body = formatCountUpDecimal(Math.abs(v), decimals, ',', true);
                                if (neg) {
                                    return sign2 === '-' && !sign1 ? ('Rp' + spc + '-' + body) : ('-Rp' + spc + body);
                                }
                                return 'Rp' + spc + body;
                            }
                        });
                    }
                } else if (match[5] !== undefined) {
                    // Format Persentase (contoh: 45.5% atau 100%)
                    const numStr = match[5];
                    const decSep = numStr.indexOf(',') !== -1 ? ',' : '.';
                    const parts = numStr.split(/[.,]/);
                    const decimals = parts.length > 1 ? parts[1].length : 0;
                    const rawVal = parseFloat(numStr.replace(',', '.'));
                    if (!isNaN(rawVal) && rawVal !== 0) {
                        tokens.push({
                            start: start,
                            end: end,
                            val: rawVal,
                            format: function (v) {
                                return formatCountUpDecimal(v, decimals, decSep, false) + '%';
                            }
                        });
                    }
                } else if (match[7] !== undefined) {
                    // Format Qty: N
                    const prefix = match[6] || 'Qty: ';
                    const rawVal = parseInt(match[7], 10);
                    if (!isNaN(rawVal) && rawVal !== 0) {
                        tokens.push({
                            start: start,
                            end: end,
                            val: rawVal,
                            format: function (v) {
                                return prefix + Math.round(v).toString();
                            }
                        });
                    }
                } else if (match[8] !== undefined) {
                    // Format Angka + Satuan (contoh: 12 Kegiatan, 5 dari 10 data, 7 Hari)
                    const numStr = match[8];
                    const hasSep = numStr.indexOf('.') !== -1;
                    const rawVal = parseInt(numStr.replace(/\./g, ''), 10);
                    if (!isNaN(rawVal) && rawVal !== 0) {
                        tokens.push({
                            start: start,
                            end: end,
                            val: rawVal,
                            format: function (v) {
                                return hasSep ? formatCountUpIntID(v) : Math.round(v).toString();
                            }
                        });
                    }
                }
            }

            // Jika belum ada token terdeteksi, cek apakah seluruh teks adalah angka murni (stat card, badge, dll.)
            if (tokens.length === 0) {
                const standalone = text.match(/^(\s*)(-?)(\d{1,3}(?:\.\d{3})*|\d+)(\s*)$/);
                if (standalone) {
                    const lead = standalone[1] || '';
                    const sign = standalone[2] || '';
                    const digitsStr = standalone[3];
                    const trail = standalone[4] || '';
                    const plainDigits = digitsStr.replace(/\./g, '');

                    // Hindari nomor HP/rekening berawalan 0 (panjang > 1), tahun (2020-2035), dan kolom No urut tabel
                    const isLeadingZero = plainDigits.length > 1 && plainDigits.charAt(0) === '0';
                    const rawVal = parseInt(plainDigits, 10) * (sign === '-' ? -1 : 1);
                    const isYear = Math.abs(rawVal) >= 2020 && Math.abs(rawVal) <= 2035;
                    const isTableIndexCol = parentEl && parentEl.tagName === 'TD' && parentEl.cellIndex === 0;

                    if (!isLeadingZero && !isYear && !isTableIndexCol && !isNaN(rawVal) && rawVal !== 0) {
                        const hasSep = digitsStr.indexOf('.') !== -1;
                        tokens.push({
                            start: lead.length,
                            end: text.length - trail.length,
                            val: rawVal,
                            format: function (v) {
                                const neg = v < 0 ? '-' : '';
                                return neg + (hasSep ? formatCountUpIntID(v) : Math.round(Math.abs(v)).toString());
                            }
                        });
                    }
                }
            }

            return tokens;
        }

        function isCountUpExcluded(parentEl) {
            if (!parentEl || parentEl.nodeType !== 1) return true;
            const tag = parentEl.tagName;
            if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'INPUT' ||
                tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'OPTION' || tag === 'CODE' ||
                tag === 'SVG' || tag === 'CANVAS' || tag === 'IFRAME' || tag === 'TITLE') {
                return true;
            }
            if (parentEl.closest('#login-screen, #currentTime, #dash-ticker-wrapper, #sidebar-active-tahun, #dash-banner-tahun, footer, [data-no-countup]')) {
                return true;
            }
            if (parentEl.closest('.hidden')) {
                return true;
            }
            // Pada tombol navigasi/subtab, hanya animasikan badge angka (bukan label seperti "Data TPK (3 Orang)")
            if (parentEl.closest('.sub-master-btn')) {
                return true;
            }
            if (parentEl.closest('.nav-btn') && !(parentEl.id && parentEl.id.indexOf('badge-') === 0)) {
                return true;
            }
            return false;
        }

        function animateTextNodeNumbers(node, opts, delayMs) {
            const parentEl = node.parentElement;
            if (isCountUpExcluded(parentEl)) return;

            if (node._cuRafId) {
                cancelAnimationFrame(node._cuRafId);
                node._cuRafId = null;
            }
            if (node._cuFinishFn) {
                activeCountUpRegistry.delete(node._cuFinishFn);
                node._cuFinishFn = null;
            }

            // Ambil teks target asli secara aman walau animasi sebelumnya terpotong
            let targetText;
            if (node._cuLastAnimText !== undefined && node.nodeValue === node._cuLastAnimText) {
                targetText = node._cuTargetText;
            } else {
                targetText = node.nodeValue;
            }

            const tokens = parseCountUpTokens(targetText, parentEl);
            if (tokens.length === 0) return;

            const fromZero = opts && opts.fromZero === false ? false : true;
            const duration = (opts && opts.duration) ? opts.duration : 720;
            const isSingleTextChild = parentEl.childNodes.length === 1;

            const startVals = tokens.map(function (tk, idx) {
                if (!fromZero) {
                    if (node._cuCurrentVals && node._cuCurrentVals[idx] !== undefined) {
                        return node._cuCurrentVals[idx];
                    }
                    if (isSingleTextChild && parentEl._cuLastVals && parentEl._cuLastVals[idx] !== undefined) {
                        return parentEl._cuLastVals[idx];
                    }
                }
                return 0;
            });

            // Jika seluruh nilai awal sama dengan target, tidak perlu animasi
            const hasDiff = tokens.some(function (tk, idx) { return startVals[idx] !== tk.val; });
            if (!hasDiff) return;

            node._cuTargetText = targetText;
            parentEl.classList.add('countup-active');

            if (fromZero) {
                parentEl.classList.remove('countup-enter');
                void parentEl.offsetWidth;
                parentEl.classList.add('countup-enter');
            }

            const startTime = performance.now() + (delayMs || 0);

            const buildText = function (progress) {
                // Ease-out quartic untuk efek odometer/count-up yang halus
                const eased = 1 - Math.pow(1 - progress, 4);
                let result = '';
                let cursor = 0;
                const curVals = [];
                for (let i = 0; i < tokens.length; i++) {
                    const tk = tokens[i];
                    result += targetText.slice(cursor, tk.start);
                    const curVal = startVals[i] + (tk.val - startVals[i]) * eased;
                    curVals.push(curVal);
                    result += tk.format(curVal);
                    cursor = tk.end;
                }
                result += targetText.slice(cursor);
                node._cuCurrentVals = curVals;
                if (isSingleTextChild) parentEl._cuLastVals = curVals;
                return result;
            };

            const finishFn = function () {
                if (node._cuRafId) {
                    cancelAnimationFrame(node._cuRafId);
                    node._cuRafId = null;
                }
                node.nodeValue = targetText;
                node._cuLastAnimText = targetText;
                const finalVals = tokens.map(function (tk) { return tk.val; });
                node._cuCurrentVals = finalVals;
                if (isSingleTextChild) parentEl._cuLastVals = finalVals;
                activeCountUpRegistry.delete(finishFn);
                node._cuFinishFn = null;
            };

            node._cuFinishFn = finishFn;
            activeCountUpRegistry.add(finishFn);

            // Set frame awal segera agar tidak terlihat melompat
            if (fromZero) {
                const initText = buildText(0);
                node.nodeValue = initText;
                node._cuLastAnimText = initText;
            }

            const tick = function (now) {
                if (!document.body.contains(node)) {
                    activeCountUpRegistry.delete(finishFn);
                    node._cuRafId = null;
                    node._cuFinishFn = null;
                    return;
                }
                if (now < startTime) {
                    node._cuRafId = requestAnimationFrame(tick);
                    return;
                }
                const elapsed = now - startTime;
                const progress = Math.min(elapsed / duration, 1);
                if (progress >= 1) {
                    finishFn();
                    return;
                }
                const rendered = buildText(progress);
                node.nodeValue = rendered;
                node._cuLastAnimText = rendered;
                node._cuRafId = requestAnimationFrame(tick);
            };

            node._cuRafId = requestAnimationFrame(tick);
        }

        function animateNumbersInContainer(container, opts) {
            if (!container) return;
            const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, null, false);
            const textNodes = [];
            let currentNode;
            while ((currentNode = walker.nextNode())) {
                if (currentNode.nodeValue && /\d/.test(currentNode.nodeValue)) {
                    textNodes.push(currentNode);
                }
            }
            const staggerStep = (opts && opts.fromZero === false) ? 0 : 12;
            textNodes.forEach(function (tn, idx) {
                const delay = Math.min(idx * staggerStep, 180);
                animateTextNodeNumbers(tn, opts, delay);
            });

            // Animasikan juga progress bar realisasi di Dashboard dari 0%
            if ((opts === undefined || opts.fromZero !== false) &&
                (container.id === 'tab-dashboard' || (container.querySelector && container.querySelector('#dash-realisasi-progress')))) {
                const prog = document.getElementById('dash-realisasi-progress');
                if (prog) {
                    const targetWidth = prog.dataset.targetWidth || prog.style.width || '0%';
                    prog.dataset.targetWidth = targetWidth;
                    prog.style.transition = 'none';
                    prog.style.width = '0%';
                    void prog.offsetWidth;
                    requestAnimationFrame(function () {
                        prog.style.transition = 'width 0.8s cubic-bezier(0.16, 1, 0.3, 1)';
                        prog.style.width = targetWidth;
                    });
                }
            }
        }

        function scheduleCountUp(container, opts) {
            if (!container) return;
            if (countUpScheduleMap.has(container)) {
                cancelAnimationFrame(countUpScheduleMap.get(container));
            }
            const rafId = requestAnimationFrame(function () {
                countUpScheduleMap.delete(container);
                animateNumbersInContainer(container, opts);
            });
            countUpScheduleMap.set(container, rafId);
        }

        // ==================== MENU ANIMATIONS CONTROLLER (SLIDING INDICATOR, RIPPLE, STAGGER, TRANSITION) ====================
        function moveSidebarIndicator(activeBtn) {
            const indicator = document.getElementById('sidebar-active-indicator');
            const nav = document.getElementById('sidebar-nav');
            if (!indicator || !nav || !activeBtn || activeBtn.classList.contains('hidden')) return;
            const top = activeBtn.offsetTop;
            const height = activeBtn.offsetHeight;
            if (height <= 0) return;
            indicator.style.opacity = '1';
            indicator.style.height = height + 'px';
            indicator.style.transform = 'translateY(' + top + 'px)';
        }

        function moveMasterSubTabIndicator(activeBtn) {
            const indicator = document.getElementById('master-subtab-indicator');
            const bar = document.getElementById('master-subtabs-bar');
            if (!indicator || !bar || !activeBtn || activeBtn.classList.contains('hidden')) return;
            const left = activeBtn.offsetLeft;
            const width = activeBtn.offsetWidth;
            if (width <= 0) return;
            indicator.style.width = width + 'px';
            indicator.style.transform = 'translateX(' + left + 'px)';
        }

        function triggerTabEntranceAnimation(el) {
            if (!el) return;
            el.classList.remove('tab-enter-anim');
            void el.offsetWidth;
            el.classList.add('tab-enter-anim');
        }

        function playSidebarStaggerEntrance() {
            const btns = document.querySelectorAll('#sidebar-nav .nav-btn:not(.hidden)');
            btns.forEach(function (btn, idx) {
                btn.classList.remove('nav-stagger-in');
                btn.style.animationDelay = (idx * 45) + 'ms';
                void btn.offsetWidth;
                btn.classList.add('nav-stagger-in');
            });
            setTimeout(function () {
                const activeNav = document.querySelector('#sidebar-nav .nav-btn.nav-active') || document.getElementById('btn-dashboard');
                moveSidebarIndicator(activeNav);
            }, 60);
        }

        function spawnMenuRipple(btn, ev) {
            if (!btn) return;
            const rect = btn.getBoundingClientRect();
            const size = Math.max(rect.width, rect.height);
            const x = ev && ev.clientX ? (ev.clientX - rect.left - size / 2) : (rect.width / 2 - size / 2);
            const y = ev && ev.clientY ? (ev.clientY - rect.top - size / 2) : (rect.height / 2 - size / 2);
            const ripple = document.createElement('span');
            ripple.className = 'menu-ripple';
            ripple.style.width = size + 'px';
            ripple.style.height = size + 'px';
            ripple.style.left = x + 'px';
            ripple.style.top = y + 'px';
            btn.appendChild(ripple);
            ripple.addEventListener('animationend', function () {
                if (ripple.parentNode) ripple.parentNode.removeChild(ripple);
            });
        }

        document.addEventListener('click', function (ev) {
            const btn = ev.target && ev.target.closest ? ev.target.closest('.nav-btn, .sub-master-btn, .side-sub-btn') : null;
            if (btn) spawnMenuRipple(btn, ev);
        });

        window.addEventListener('resize', function () {
            const activeNav = document.querySelector('#sidebar-nav .nav-btn.nav-active');
            if (activeNav) moveSidebarIndicator(activeNav);
            const activeSub = document.querySelector('#master-subtabs-bar .sub-master-btn.sub-active');
            if (activeSub) moveMasterSubTabIndicator(activeSub);
        });

        function switchTab(tabId) {
            const perms = getCurrentUserPermissions();
            if (currentUser && perms && perms.tabs && !perms.tabs.includes(tabId)) {
                showToast(`Peran ${perms.label} tidak memiliki hak akses ke modul ini.`, 'warning');
                return;
            }

            document.querySelectorAll('.tab-content').forEach(x => x.classList.add('hidden'));
            const targetTab = document.getElementById(`tab-${tabId}`);
            if (targetTab) {
                targetTab.classList.remove('hidden');
            }

            document.querySelectorAll('.nav-btn').forEach(x => {
                x.classList.remove('nav-active');
                x.style.background = '';
                x.style.borderLeft = '';
            });

            const activeBtn = document.getElementById(`btn-${tabId}`);
            if (activeBtn) {
                activeBtn.classList.add('nav-active');
                moveSidebarIndicator(activeBtn);
            }

            const pageTitle = tabId === 'spj-barang' ? 'SPJ Pengadaan' : tabId === 'spj-pekerja' ? 'SPJ Pekerja (Upah)' : tabId === 'bast' ? 'BAST Resmi' : tabId === 'lelang' ? 'Lelang Barang (TPK)' : tabId === 'rekap' ? 'Ekspor Laporan Rekapitulasi' : tabId === 'bundel' ? 'Bundel Arsip SPJ' : tabId.charAt(0).toUpperCase() + tabId.slice(1);
            document.getElementById('breadcrumb-title').textContent = pageTitle;

            // Tutup otomatis submenu Master Data Terpadu saat berpindah ke tab lain
            if (tabId !== 'master') {
                setMasterAccordionOpen(false);
            }

            if (tabId === 'rekap') {
                requestAnimationFrame(function () {
                    previewRekap();
                });
            } else if (tabId === 'bundel') {
                requestAnimationFrame(function () {
                    if (typeof renderBundelArsip === 'function') renderBundelArsip();
                });
            } else if (tabId === 'master') {
                requestAnimationFrame(function () {
                    const activeSub = document.querySelector('#master-subtabs-bar .sub-master-btn.sub-active') || document.getElementById('subbtn-kegiatan');
                    if (activeSub) moveMasterSubTabIndicator(activeSub);
                });
            }

            const isMobile = window.innerWidth < 768;
            if (isMobile) {
                document.getElementById('sidebar').classList.add('-translate-x-full');
                document.getElementById('sidebar-overlay').classList.add('hidden');
            }
        }

        function switchMasterSubTab(panelId) {
            const perms = getCurrentUserPermissions();
            if ((panelId === 'users' || panelId === 'tahun' || panelId === 'setting') && currentUser && !perms.canManageUsers) {
                showToast('Hanya Admin / Kaur Keuangan yang memiliki hak kelola menu ini.', 'warning');
                return;
            }

            document.querySelectorAll('.master-subpanel').forEach(x => x.classList.add('hidden'));
            const targetSub = document.getElementById(`subpanel-${panelId}`);
            if (targetSub) targetSub.classList.remove('hidden');

            document.querySelectorAll('.sub-master-btn').forEach(x => {
                x.className = "sub-master-btn px-4 py-2.5 text-xs font-bold border-r border-lte-border flex items-center gap-1.5 text-slate-600 transition-all";
            });

            const activeSub = document.getElementById(`subbtn-${panelId}`);
            if (activeSub) {
                activeSub.className = "sub-master-btn sub-active px-4 py-2.5 text-xs font-bold border-r border-lte-border flex items-center gap-1.5 transition-all";
                requestAnimationFrame(function () {
                    moveMasterSubTabIndicator(activeSub);
                });
            }

            // Sinkronkan sorotan aktif pada sub-menu accordion di sidebar
            document.querySelectorAll('#master-accordion-panel .side-sub-btn').forEach(function (sb) {
                sb.classList.remove('side-sub-active');
            });
            const activeSideSub = document.getElementById('side-sub-' + panelId);
            if (activeSideSub) {
                activeSideSub.classList.add('side-sub-active');
            }

            // Jalankan Animated Number Counter pada sub-tab Master Data yang diklik
            scheduleCountUp(targetSub, { fromZero: true, duration: 700 });
        }

        function openModal(id) {
            const modalEl = document.getElementById(id);
            if (!modalEl) return;
            if (modalEl._closeTimer) {
                clearTimeout(modalEl._closeTimer);
                modalEl._closeTimer = null;
            }
            modalEl.classList.remove('hidden', 'modal-closing', 'modal-opening');
            void modalEl.offsetWidth;
            modalEl.classList.add('modal-opening');
            scheduleCountUp(modalEl, { fromZero: true, duration: 550 });
        }

        function closeModal(id) {
            const modalEl = document.getElementById(id);
            if (!modalEl || modalEl.classList.contains('hidden')) return;
            if (modalEl._closeTimer) {
                clearTimeout(modalEl._closeTimer);
            }
            modalEl.classList.remove('modal-opening');
            modalEl.classList.add('modal-closing');
            modalEl._closeTimer = setTimeout(function () {
                modalEl.classList.add('hidden');
                modalEl.classList.remove('modal-closing');
                modalEl._closeTimer = null;
            }, 180);
        }

        document.addEventListener('keydown', function (ev) {
            if (ev.key === 'Escape') {
                const openModals = Array.from(document.querySelectorAll('[id^="modal-"]:not(.hidden)'));
                if (openModals.length > 0) {
                    const topModal = openModals[openModals.length - 1];
                    if (topModal.id === 'modal-pdf-viewer' && typeof closePdfViewer === 'function') {
                        closePdfViewer();
                    } else if (topModal.id === 'modal-master-form' && typeof closeMasterFormModal === 'function') {
                        closeMasterFormModal();
                    } else {
                        closeModal(topModal.id);
                    }
                }
            }
        });

        function populateSelectOptions(elemId, dataList, valueKey, labelKey, placeholder = '') {
            const select = document.getElementById(elemId);
            if (!select) return;
            select.innerHTML = '';
            if (placeholder) {
                select.innerHTML += `<option value="">${placeholder}</option>`;
            }
            dataList.forEach(x => {
                select.innerHTML += `<option value="${x[valueKey]}">${x[labelKey]}</option>`;
            });
        }

        function refreshCloudData(activeYear) {
            if (!currentUser && !checkAuthSession()) {
                return;
            }
            const targetYear = activeYear || currentActiveYear || new Date().getFullYear();
            currentActiveYear = Number(targetYear);
            updateActiveYearUI(currentActiveYear);

            showLoading(true, `Sinkronisasi Data Tahun Anggaran ${currentActiveYear}...`);
            google.script.run
                .withSuccessHandler(function (response) {
                    try {
                        appState = response;
                        if (response.availableYears && Array.isArray(response.availableYears)) {
                            populateYearDropdowns(response.availableYears);
                        }
                        renderAll();
                    } catch (e) {
                        console.error('Error saat render data:', e);
                        showToast('Data berhasil dimuat tapi terjadi kesalahan tampilan: ' + e.message, 'error');
                    } finally {
                        showLoading(false);
                    }
                })
                .withFailureHandler(function (err) {
                    showLoading(false);
                    showToast('Gagal sinkronisasi data cloud: ' + err.toString(), 'error');
                })
                .getAllData(currentActiveYear);
        }

        function rapikanDrivePdfAdmin() {
            const perms = (typeof getCurrentUserPermissions === 'function') ? getCurrentUserPermissions() : null;
            if (currentUser && perms && !perms.canManageUsers) {
                showToast('Hanya Administrator yang dapat merapikan & membersihkan Drive PDF.', 'warning');
                return;
            }
            const ok = confirm(
                'Rapikan Folder Drive PDF & Hapus File Tak Terpakai?\n\n' +
                '1. Membuat subfolder otomatis: 01_Lelang, 02_SPJ_Pengadaan, 03_SPJ_Pekerja, 04_BAST, 05_Ekspor_Laporan, 06_Lainnya.\n' +
                '2. Memindahkan semua PDF aktif yang terhubung ke aplikasi ke foldernya masing-masing (link PDF tidak berubah).\n' +
                '3. Memindahkan file PDF yang TIDAK terhubung ke aplikasi ke Sampah Google Drive.'
            );
            if (!ok) return;

            showLoading(true, 'Merapikan folder Drive & membersihkan PDF tak terpakai...');
            google.script.run
                .withSuccessHandler(function (res) {
                    showLoading(false);
                    const box = document.getElementById('drive-cleanup-result-box');
                    if (res && res.success) {
                        const msg = res.message || 'Folder Drive PDF berhasil dirapikan & dibersihkan!';
                        showToast(msg, 'success');
                        if (box) {
                            box.innerHTML = '<i class="fa-solid fa-circle-check mr-1 text-emerald-600"></i> ' + msg;
                            box.classList.remove('hidden');
                        }
                    } else {
                        showToast((res && res.message) || 'Gagal merapikan Drive PDF.', 'error');
                    }
                })
                .withFailureHandler(function (err) {
                    showLoading(false);
                    showToast('Gagal merapikan Drive PDF: ' + err.toString(), 'error');
                })
                .rapikanDanBersihkanDrivePdf();
        }
