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

        function getKegiatanBudgetUsage(kegIdOrName) {
            const keg = appState.kegiatan.find(k => k.id === kegIdOrName || k.nama === kegIdOrName);
            if (!keg) return { pagu: 0, used: 0, remaining: 0, percent: 0, status: 'safe' };

            const pagu = Number(keg.pagu) || 0;

            // Calculate spent on Goods/Services (procurements/SPJ Barang)
            const spentBarang = appState.procurements
                .filter(p => p.kegiatanId === keg.id || p.kegiatan === keg.nama)
                .reduce((sum, p) => sum + (Number(p.total) || 0), 0);

            // Calculate spent on Labor (workers/SPJ Pekerja)
            const spentPekerja = appState.workers
                .filter(w => w.proyek === keg.nama)
                .reduce((sum, w) => sum + (Number(w.net) || Number(w.kotor) || 0), 0);

            const used = spentBarang + spentPekerja;
            const remaining = pagu - used;
            const percent = pagu > 0 ? (used / pagu) * 100 : 0;

            let status = 'safe'; // 'safe', 'warning', 'danger'
            if (remaining < 0) {
                status = 'danger';
            } else if (percent >= 90) {
                status = 'warning';
            }

            return {
                pagu: pagu,
                used: used,
                remaining: remaining,
                percent: percent,
                status: status
            };
        }

        function showBudgetWarningWidget(element, usage) {
            if (!element) return;
            element.classList.remove('hidden');

            let bgClass = 'bg-emerald-50 border border-emerald-200 text-emerald-800';
            let icon = 'fa-circle-check text-emerald-500';
            let warningText = 'Anggaran dalam batas aman.';

            if (usage.status === 'danger') {
                bgClass = 'bg-rose-50 border border-rose-300 text-rose-800 animate-pulse';
                icon = 'fa-triangle-exclamation text-rose-500 text-sm';
                warningText = '⚠️ MELEBIHI PAGU ANGGARAN! Harap tinjau kembali rincian belanja Anda.';
            } else if (usage.status === 'warning') {
                bgClass = 'bg-amber-50 border border-amber-300 text-amber-800';
                icon = 'fa-circle-exclamation text-amber-500';
                warningText = '⚠️ Anggaran hampir habis (penggunaan > 90%).';
            }

            element.className = `mt-2 p-3 rounded-lg flex flex-col gap-1.5 text-[11px] font-semibold leading-relaxed shadow-sm ${bgClass}`;
            element.innerHTML = `
                <div class="flex items-center gap-1.5 font-bold">
                    <i class="fa-solid ${icon}"></i>
                    <span>Informasi Status Anggaran Kegiatan</span>
                </div>
                <div class="grid grid-cols-3 gap-2 mt-1 font-mono text-[10px] uppercase text-slate-600">
                    <div>
                        <span class="block text-[8px] font-sans font-semibold text-slate-400">Pagu Anggaran</span>
                        <span class="font-bold text-slate-800">${formatRupiah(usage.pagu)}</span>
                    </div>
                    <div>
                        <span class="block text-[8px] font-sans font-semibold text-slate-400">Terpakai (Realisasi)</span>
                        <span class="font-bold text-slate-800">${formatRupiah(usage.used)} (${usage.percent.toFixed(1)}%)</span>
                    </div>
                    <div>
                        <span class="block text-[8px] font-sans font-semibold text-slate-400">Sisa Anggaran</span>
                        <span class="font-bold ${usage.remaining < 0 ? 'text-rose-600' : 'text-emerald-700'}">${formatRupiah(usage.remaining)}</span>
                    </div>
                </div>
                <p class="text-[10px] italic mt-1 font-sans text-slate-500">${warningText}</p>
            `;
            scheduleCountUp(element, { fromZero: true, duration: 650 });
        }

        function onSpjPekerjaProyekChange() {
            const projName = document.getElementById('spj-pekerja-proyek').value;
            const warningContainer = document.getElementById('spj-pekerja-budget-warning-container');
            const warningEl = document.getElementById('spj-pekerja-budget-warning');
            const matchKeg = appState.kegiatan.find(k => k.nama === projName);
            if (matchKeg) {
                const usage = getKegiatanBudgetUsage(matchKeg.id);
                showBudgetWarningWidget(warningEl, usage);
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

        function showLoading(show, text = 'Menghubungkan ke Google Drive...') {
            const overlay = document.getElementById('loading-overlay');
            if (!overlay) return;

            const overlayText = document.getElementById('loading-text');
            const stepText = document.getElementById('loading-step-text');
            const badgeEl = document.getElementById('loading-badge');
            const accentBar = document.getElementById('loading-accent-bar');
            const visualEl = document.getElementById('loading-visual');
            const fillEl = document.getElementById('loading-progress-fill');
            const pctEl = document.getElementById('loading-pct');
            const timerEl = document.getElementById('loading-timer');

            if (show) {
                _clearLoadingTimers();
                const profile = _detectLoadingProfile(text);
                _loadingCtrl.active = true;
                _loadingCtrl.completing = false;
                _loadingCtrl.startTs = Date.now();
                _loadingCtrl.progress = 12;
                _loadingCtrl.stepIdx = 0;
                _loadingCtrl.steps = profile.steps;

                if (overlayText) overlayText.textContent = text;
                if (stepText) stepText.textContent = profile.steps[0] || '';
                if (badgeEl) {
                    badgeEl.className = 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider border ' + profile.badgeCls;
                    badgeEl.innerHTML = `<span class="w-1.5 h-1.5 rounded-full ${profile.dotCls} animate-pulse"></span>${profile.badge}`;
                }
                if (accentBar) accentBar.className = 'h-1.5 w-full bg-gradient-to-r ' + profile.accentCls;
                if (visualEl) visualEl.innerHTML = _getLoadingSvg(profile.mode);
                if (fillEl) {
                    fillEl.style.backgroundImage = profile.barBg;
                    fillEl.style.width = '12%';
                }
                if (pctEl) pctEl.textContent = '12%';
                if (timerEl) timerEl.textContent = '0,0 dtk';
                _renderLoadingStepDots(profile.steps.length, 0, false);

                overlay.classList.remove('hidden', 'is-leaving');
                overlay.classList.add('flex');
                requestAnimationFrame(() => overlay.classList.add('is-visible'));

                _loadingCtrl.tickInterval = setInterval(() => {
                    if (!_loadingCtrl.active || _loadingCtrl.completing) return;
                    const elapsedMs = Date.now() - _loadingCtrl.startTs;
                    const secStr = (elapsedMs / 1000).toFixed(1).replace('.', ',');
                    if (timerEl) timerEl.textContent = secStr + ' dtk';

                    // Kurva progres asimtotik halus (mendekati 92% agar tidak tampak macet)
                    const remaining = Math.max(0, 92 - _loadingCtrl.progress);
                    _loadingCtrl.progress = Math.min(92, _loadingCtrl.progress + Math.max(0.45, remaining * 0.045));
                    const pctRound = Math.round(_loadingCtrl.progress);
                    if (fillEl) fillEl.style.width = pctRound + '%';
                    if (pctEl) pctEl.textContent = pctRound + '%';

                    const nextIdx = Math.min(profile.steps.length - 1, Math.floor(elapsedMs / profile.stepMs));
                    if (nextIdx !== _loadingCtrl.stepIdx) {
                        _loadingCtrl.stepIdx = nextIdx;
                        if (stepText) stepText.textContent = profile.steps[nextIdx];
                        _renderLoadingStepDots(profile.steps.length, nextIdx, false);
                    }
                }, 140);
                return;
            }

            // show === false: jika overlay belum pernah aktif, abaikan
            if (!_loadingCtrl.active) {
                dismissLoadingImmediately();
                return;
            }

            // Tunda singkat 24ms agar jika langsung disambung showLoading(true) / error toast tidak berkedip
            if (_loadingCtrl.deferTimer) clearTimeout(_loadingCtrl.deferTimer);
            _loadingCtrl.deferTimer = setTimeout(() => {
                if (!_loadingCtrl.active) return;
                _loadingCtrl.completing = true;
                if (_loadingCtrl.tickInterval) { clearInterval(_loadingCtrl.tickInterval); _loadingCtrl.tickInterval = null; }

                const elapsedSec = Math.max(0.1, (Date.now() - _loadingCtrl.startTs) / 1000);
                const secStr = elapsedSec.toFixed(1).replace('.', ',');

                if (badgeEl) {
                    badgeEl.className = 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider border bg-emerald-50 text-emerald-700 border-emerald-200/80';
                    badgeEl.innerHTML = '<i class="fa-solid fa-check text-[9px]"></i>SELESAI';
                }
                if (accentBar) accentBar.className = 'h-1.5 w-full bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-400';
                if (visualEl) visualEl.innerHTML = _getLoadingSvg('done');
                if (overlayText) overlayText.textContent = 'Proses Selesai!';
                if (stepText) stepText.textContent = `Tuntas dalam ${secStr} detik`;
                if (timerEl) timerEl.textContent = secStr + ' dtk';
                if (fillEl) {
                    fillEl.style.backgroundImage = 'linear-gradient(90deg,#10b981,#059669,#10b981)';
                    fillEl.style.width = '100%';
                }
                if (pctEl) pctEl.textContent = '100%';
                _renderLoadingStepDots((_loadingCtrl.steps || []).length || 3, 99, true);

                _loadingCtrl.hideTimer = setTimeout(() => {
                    overlay.classList.add('is-leaving');
                    overlay.classList.remove('is-visible');
                    _loadingCtrl.hideTimer = setTimeout(() => {
                        dismissLoadingImmediately();
                    }, 240);
                }, 480);
            }, 24);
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

        // ==================== THEME, WALLPAPER, TRANSPARENCY & 4-ZONE COLOR CONTROLLER ====================
        const SPJ_THEME_STORAGE_KEY = 'sipab_theme_prefs';
        const SPJ_THEME_BG_IMG_KEY = 'sipab_theme_bg_image';
        let _spjThemeDraft = null;

        function _hexToRgb(hex) {
            const clean = String(hex || '').replace('#', '').trim();
            if (clean.length === 3) {
                return {
                    r: parseInt(clean[0] + clean[0], 16),
                    g: parseInt(clean[1] + clean[1], 16),
                    b: parseInt(clean[2] + clean[2], 16)
                };
            }
            if (clean.length === 6) {
                return {
                    r: parseInt(clean.slice(0, 2), 16),
                    g: parseInt(clean.slice(2, 4), 16),
                    b: parseInt(clean.slice(4, 6), 16)
                };
            }
            return { r: 255, g: 255, b: 255 };
        }

        function _isHexDark(hex) {
            const { r, g, b } = _hexToRgb(hex);
            const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
            return lum < 0.56;
        }

        function _hexToRgba(hex, alpha) {
            const { r, g, b } = _hexToRgb(hex);
            return `rgba(${r}, ${g}, ${b}, ${alpha})`;
        }

        function getSpjThemePrefs() {
            if (_spjThemeDraft) return { ..._spjThemeDraft };
            try {
                const raw = JSON.parse(localStorage.getItem(SPJ_THEME_STORAGE_KEY) || '{}');
                return {
                    style: raw.style || 'classic',
                    accent: raw.accent || 'blue',
                    sidebar: raw.sidebar || 'light',
                    bgColor: raw.bgColor || '',
                    hasBgImage: !!raw.hasBgImage,
                    headerColor: raw.headerColor || '',
                    brandColor: raw.brandColor || '',
                    sidebarColor: raw.sidebarColor || '',
                    cardColor: raw.cardColor || '',
                    cardAlpha: typeof raw.cardAlpha === 'number' ? raw.cardAlpha : 100
                };
            } catch (e) {
                return {
                    style: 'classic', accent: 'blue', sidebar: 'light',
                    bgColor: '', hasBgImage: false,
                    headerColor: '', brandColor: '', sidebarColor: '', cardColor: '', cardAlpha: 100
                };
            }
        }

        function syncThemePopoverUI(prefs) {
            const p = prefs || getSpjThemePrefs();
            document.querySelectorAll('#theme-switcher-popover .theme-style-opt').forEach(btn => {
                btn.classList.toggle('active', btn.getAttribute('data-theme-style') === p.style);
            });
            document.querySelectorAll('#theme-switcher-popover .theme-accent-dot').forEach(btn => {
                const isAct = btn.getAttribute('data-theme-accent') === p.accent;
                btn.classList.toggle('active', isAct);
                btn.innerHTML = isAct ? '<i class="fa-solid fa-check"></i>' : '';
            });

            const elBgColor = document.getElementById('theme-bg-color');
            const elBgClear = document.getElementById('btn-clear-bg');
            const elBgLabel = document.getElementById('theme-bg-img-label');
            if (elBgColor) elBgColor.value = p.bgColor || '#eef2f7';
            if (elBgClear) elBgClear.classList.toggle('hidden', !p.bgColor && !p.hasBgImage);
            if (elBgLabel) elBgLabel.textContent = p.hasBgImage ? 'Ganti Gambar ✓' : 'Upload Gambar';

            const elHeader = document.getElementById('theme-color-header');
            const elBrand = document.getElementById('theme-color-brand');
            const elSidebar = document.getElementById('theme-color-sidebar');
            const elCard = document.getElementById('theme-color-card');
            if (elHeader) elHeader.value = p.headerColor || '#ffffff';
            if (elBrand) elBrand.value = p.brandColor || '#2c5bf2';
            if (elSidebar) elSidebar.value = p.sidebarColor || '#ffffff';
            if (elCard) elCard.value = p.cardColor || (p.style === 'dark' ? '#1e293b' : '#ffffff');

            const alphaVal = typeof p.cardAlpha === 'number' ? p.cardAlpha : 100;
            const elAlpha = document.getElementById('theme-card-alpha');
            const elAlphaLbl = document.getElementById('theme-alpha-label');
            if (elAlpha) elAlpha.value = alphaVal;
            if (elAlphaLbl) elAlphaLbl.textContent = alphaVal >= 100 ? '100% Solid' : `${alphaVal}% Kaca`;
        }

        function applySpjTheme(prefs, persist) {
            const p = {
                style: (prefs && prefs.style) || 'classic',
                accent: (prefs && prefs.accent) || 'blue',
                sidebar: (prefs && prefs.sidebar) || 'light',
                bgColor: (prefs && prefs.bgColor) || '',
                hasBgImage: !!(prefs && prefs.hasBgImage),
                headerColor: (prefs && prefs.headerColor) || '',
                brandColor: (prefs && prefs.brandColor) || '',
                sidebarColor: (prefs && prefs.sidebarColor) || '',
                cardColor: (prefs && prefs.cardColor) || '',
                cardAlpha: (prefs && typeof prefs.cardAlpha === 'number') ? prefs.cardAlpha : 100
            };
            _spjThemeDraft = { ...p };

            const root = document.documentElement;
            root.setAttribute('data-spj-style', p.style);
            root.setAttribute('data-spj-accent', p.accent);
            root.setAttribute('data-spj-sidebar', p.sidebar);

            // 1. Background Warna / Gambar
            let bgImgData = '';
            if (p.hasBgImage) {
                try { bgImgData = localStorage.getItem(SPJ_THEME_BG_IMG_KEY) || ''; } catch (e) {}
            }
            if (bgImgData || p.bgColor) {
                root.setAttribute('data-spj-has-bg', '1');
                root.style.setProperty('--spj-bg-color', p.bgColor || '#eef2f7');
                root.style.setProperty('--spj-bg-image', bgImgData ? `url("${bgImgData}")` : 'none');
            } else {
                root.removeAttribute('data-spj-has-bg');
                root.style.removeProperty('--spj-bg-color');
                root.style.removeProperty('--spj-bg-image');
            }

            const alphaDec = Math.max(0.25, Math.min(1, p.cardAlpha / 100));
            const blurVal = alphaDec < 0.99 ? 'blur(16px) saturate(165%)' : 'none';
            root.style.setProperty('--spj-glass-blur-opt', blurVal);

            // 2. Bagian 1: Header Atas
            if (p.headerColor) {
                root.setAttribute('data-spj-custom-header', '1');
                root.setAttribute('data-spj-header-dark', _isHexDark(p.headerColor) ? '1' : '0');
                root.style.setProperty('--spj-header-rgba', _hexToRgba(p.headerColor, alphaDec));
            } else {
                root.removeAttribute('data-spj-custom-header');
                root.removeAttribute('data-spj-header-dark');
                root.style.removeProperty('--spj-header-rgba');
            }

            // 3. Bagian 2: Logo Sidebar
            if (p.brandColor) {
                root.setAttribute('data-spj-custom-brand', '1');
                root.setAttribute('data-spj-brand-dark', _isHexDark(p.brandColor) ? '1' : '0');
                root.style.setProperty('--spj-brand-bg', p.brandColor);
            } else {
                root.removeAttribute('data-spj-custom-brand');
                root.removeAttribute('data-spj-brand-dark');
                root.style.removeProperty('--spj-brand-bg');
            }

            // 4. Bagian 3: Sidebar Menu
            if (p.sidebarColor) {
                root.setAttribute('data-spj-custom-sidebar', '1');
                root.setAttribute('data-spj-sidebar-dark', _isHexDark(p.sidebarColor) ? '1' : '0');
                root.style.setProperty('--spj-sidebar-rgba', _hexToRgba(p.sidebarColor, alphaDec));
            } else {
                root.removeAttribute('data-spj-custom-sidebar');
                root.removeAttribute('data-spj-sidebar-dark');
                root.style.removeProperty('--spj-sidebar-rgba');
            }

            // 5. Bagian 4: Halaman / Kartu Konten + Transparansi
            const effectiveCardHex = p.cardColor || (p.style === 'dark' ? '#1e293b' : '#ffffff');
            if (p.cardColor || alphaDec < 0.99) {
                root.setAttribute('data-spj-custom-card', '1');
                root.setAttribute('data-spj-card-dark', _isHexDark(effectiveCardHex) ? '1' : '0');
                root.style.setProperty('--spj-card-rgba', _hexToRgba(effectiveCardHex, alphaDec));
                root.style.setProperty('--spj-card-sub-rgba', _hexToRgba(effectiveCardHex, Math.max(0.2, alphaDec - 0.12)));
                root.style.setProperty('--spj-card-blur', blurVal);
            } else {
                root.removeAttribute('data-spj-custom-card');
                root.removeAttribute('data-spj-card-dark');
                root.style.removeProperty('--spj-card-rgba');
                root.style.removeProperty('--spj-card-sub-rgba');
                root.style.removeProperty('--spj-card-blur');
            }

            if (persist !== false) {
                try {
                    localStorage.setItem(SPJ_THEME_STORAGE_KEY, JSON.stringify(p));
                } catch (e) {}
            }
            syncThemePopoverUI(p);
        }

        function toggleThemePopover(ev) {
            if (ev) ev.stopPropagation();
            const pop = document.getElementById('theme-switcher-popover');
            if (!pop) return;
            const willOpen = pop.classList.contains('hidden');
            pop.classList.toggle('hidden', !willOpen);
            if (willOpen) syncThemePopoverUI();
        }

        function setSpjThemeStyle(style) {
            const p = getSpjThemePrefs();
            p.style = style;
            applySpjTheme(p, true);
        }

        function setSpjThemeAccent(accent) {
            const p = getSpjThemePrefs();
            p.accent = accent;
            applySpjTheme(p, true);
        }

        function setSpjThemeSidebar(sidebar) {
            const p = getSpjThemePrefs();
            p.sidebar = sidebar;
            applySpjTheme(p, true);
        }

        function setSpjBgColor(hex) {
            const p = getSpjThemePrefs();
            p.bgColor = hex;
            p.hasBgImage = false;
            try { localStorage.removeItem(SPJ_THEME_BG_IMG_KEY); } catch (e) {}
            applySpjTheme(p, true);
        }

        function handleSpjBgUpload(ev) {
            const file = ev && ev.target && ev.target.files ? ev.target.files[0] : null;
            if (!file) return;
            const reader = new FileReader();
            reader.onload = function (e) {
                const img = new Image();
                img.onload = function () {
                    const maxW = 1600;
                    const scale = img.width > maxW ? (maxW / img.width) : 1;
                    const canvas = document.createElement('canvas');
                    canvas.width = Math.round(img.width * scale);
                    canvas.height = Math.round(img.height * scale);
                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                    const compressed = canvas.toDataURL('image/jpeg', 0.80);
                    try {
                        localStorage.setItem(SPJ_THEME_BG_IMG_KEY, compressed);
                        const p = getSpjThemePrefs();
                        p.hasBgImage = true;
                        // Jika transparansi masih 100%, sarankan sedikit transparan (85%) agar gambar latar langsung terlihat cantik
                        if (p.cardAlpha >= 100 && p.style !== 'modern') {
                            p.cardAlpha = 85;
                        }
                        applySpjTheme(p, true);
                        showToast('Gambar latar berhasil diunggah & diterapkan!', 'success');
                    } catch (err) {
                        showToast('Ukuran gambar terlalu besar untuk penyimpanan browser. Pilih gambar yang lebih kecil.', 'error');
                    }
                };
                img.src = e.target.result;
            };
            reader.readAsDataURL(file);
            ev.target.value = '';
        }

        function clearSpjBg() {
            const p = getSpjThemePrefs();
            p.bgColor = '';
            p.hasBgImage = false;
            try { localStorage.removeItem(SPJ_THEME_BG_IMG_KEY); } catch (e) {}
            applySpjTheme(p, true);
            showToast('Latar belakang dikembalikan ke bawaan tema.', 'info');
        }

        function setSpjZoneColor(zoneKey, hex) {
            const p = getSpjThemePrefs();
            p[zoneKey] = hex;
            applySpjTheme(p, true);
        }

        function clearSpjZoneColor(zoneKey) {
            const p = getSpjThemePrefs();
            p[zoneKey] = '';
            applySpjTheme(p, true);
        }

        function setSpjCardAlpha(val) {
            const p = getSpjThemePrefs();
            p.cardAlpha = Number(val) || 100;
            applySpjTheme(p, true);
        }

        function saveSpjThemeExplicit() {
            const p = getSpjThemePrefs();
            applySpjTheme(p, true);
            const pop = document.getElementById('theme-switcher-popover');
            if (pop) pop.classList.add('hidden');
            showToast('Pengaturan tema, latar, warna 4 bagian & transparansi berhasil disimpan!', 'success');
        }

        function resetSpjTheme() {
            try { localStorage.removeItem(SPJ_THEME_BG_IMG_KEY); } catch (e) {}
            applySpjTheme({
                style: 'classic', accent: 'blue', sidebar: 'light',
                bgColor: '', hasBgImage: false,
                headerColor: '', brandColor: '', sidebarColor: '', cardColor: '', cardAlpha: 100
            }, true);
            showToast('Tema & seluruh warna dikembalikan ke standar Flash Able.', 'info');
        }

        document.addEventListener('click', function (ev) {
            const wrap = document.getElementById('theme-switcher-wrap');
            const pop = document.getElementById('theme-switcher-popover');
            if (wrap && pop && !pop.classList.contains('hidden') && !wrap.contains(ev.target)) {
                pop.classList.add('hidden');
            }
        });

        document.addEventListener('DOMContentLoaded', function () {
            applySpjTheme(getSpjThemePrefs(), false);
        });
