        function _getSpjThemeAccentHex() {
            try {
                const raw = getComputedStyle(document.documentElement).getPropertyValue('--spj-accent').trim();
                if (raw && /^#[0-9a-fA-F]{6}$/.test(raw)) return raw;
            } catch (e) {}
            return '#c86d3b';
        }

        function _escapeDashHtml(str) {
            return String(str || '')
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;');
        }

        /**
         * Menentukan apakah seluruh kegiatan aktif sudah habis/selesai dilaksanakan.
         * Jika seluruh kegiatan aktif sudah memiliki BAST, atau sudah terealisasi penuh pada komponennya
         * (tidak ada lagi kegiatan 0% maupun komponen Pagu Material/HOK yang belum tersentuh),
         * atau Tahun Anggaran sudah dikunci, maka sisa anggaran otomatis berstatus "Silpa".
         */
        function _isAllKegiatanHabis() {
            const activeKegs = (typeof getActiveKegiatanList === 'function')
                ? getActiveKegiatanList()
                : (appState.kegiatan || []).filter(k => {
                    const st = String(k.statusPelaksanaan || 'aktif').trim().toLowerCase();
                    return st !== 'tidak dilaksanakan' && st !== 'tidak_dilaksanakan';
                });

            if (activeKegs.length === 0) return false;
            if (typeof isActiveYearLocked === 'function' && isActiveYearLocked()) return true;

            const basts = appState.basts || [];
            return activeKegs.every(function (k) {
                const hasBast = basts.some(function (b) {
                    return (b.kegiatanId && String(b.kegiatanId) === String(k.id)) ||
                        (b.kegiatan && String(b.kegiatan).trim() === String(k.nama).trim());
                });
                if (hasBast) return true;

                const usage = getKegiatanBudgetUsage(k.id);
                if (usage.used <= 0) return false;
                if (usage.remaining <= 0) return true;
                if (usage.paguMaterial > 0 && usage.spentBarang <= 0) return false;
                if (usage.paguHok > 0 && usage.spentPekerja <= 0) return false;
                return true;
            });
        }

        function updateDashboardStats() {
            const statLelang = document.getElementById('stat-lelang');
            const statBarang = document.getElementById('stat-spj-barang');
            const statPekerja = document.getElementById('stat-spj-pekerja');
            const statBast = document.getElementById('stat-bast');

            if (statLelang) statLelang.textContent = appState.auctions.length;

            const spjTot = appState.procurements.reduce((sum, item) => sum + (Number(item.total) || 0), 0);
            if (statBarang) statBarang.textContent = formatRupiah(spjTot);

            const netTot = appState.workers.reduce((sum, item) => sum + (Number(item.net) || 0), 0);
            if (statPekerja) statPekerja.textContent = formatRupiah(netTot);

            if (statBast) statBast.textContent = appState.basts.length;

            const totalKegiatan = appState.kegiatan.length;
            const activeKegs = (typeof getActiveKegiatanList === 'function') ? getActiveKegiatanList() : (appState.kegiatan || []);
            const totalPagu = appState.kegiatan.reduce((sum, item) => sum + (Number(item.pagu) || 0), 0);

            const totalRealisasi = spjTot + netTot;
            const sisaAnggaran = totalPagu - totalRealisasi;
            const percent = totalPagu > 0 ? (totalRealisasi / totalPagu) * 100 : 0;
            const isKegiatanHabis = _isAllKegiatanHabis();
            const dynamicSisaTitle = isKegiatanHabis ? 'Silpa' : 'Siap di belanjakan';

            const totKegEl = document.getElementById('dash-total-kegiatan');
            if (totKegEl) totKegEl.textContent = totalKegiatan;

            const paguEl = document.getElementById('dash-total-pagu');
            if (paguEl) paguEl.textContent = formatRupiah(totalPagu);

            const paguSubEl = document.getElementById('dash-pagu-sub');
            if (paguSubEl) {
                paguSubEl.textContent = `${activeKegs.length} Kegiatan Aktif Terdaftar`;
            }

            const realEl = document.getElementById('dash-total-realisasi');
            if (realEl) realEl.textContent = formatRupiah(totalRealisasi);

            const realSubEl = document.getElementById('dash-realisasi-sub');
            if (realSubEl) {
                realSubEl.textContent = `Terserap ${percent.toFixed(1)}% dari Total Pagu`;
            }

            // Label & Nilai Dinamis: "Siap di belanjakan" vs "Silpa"
            const sisaLabelEl = document.getElementById('dash-sisa-label');
            const fmtSisaLabelEl = document.getElementById('dash-fmt-sisa-label');
            const sisaPillEl = document.getElementById('dash-sisa-status-pill');
            const sisaSubEl = document.getElementById('dash-sisa-sub');
            const sisaEl = document.getElementById('dash-sisa-anggaran');

            if (sisaLabelEl) sisaLabelEl.textContent = dynamicSisaTitle;
            if (fmtSisaLabelEl) fmtSisaLabelEl.textContent = dynamicSisaTitle;

            if (sisaEl) {
                sisaEl.textContent = formatRupiah(sisaAnggaran);
                if (sisaAnggaran < 0) {
                    sisaEl.className = 'hz-fin-value text-rose-400 animate-pulse';
                } else {
                    sisaEl.className = 'hz-fin-value';
                }
            }

            if (sisaPillEl) {
                if (sisaAnggaran < 0) {
                    sisaPillEl.textContent = 'Over Pagu';
                    sisaPillEl.className = 'px-2.5 py-1 rounded-full text-[10.5px] font-bold bg-rose-500/25 text-rose-200 border border-rose-400/30';
                } else if (isKegiatanHabis) {
                    sisaPillEl.textContent = 'Kegiatan Selesai';
                    sisaPillEl.className = 'px-2.5 py-1 rounded-full text-[10.5px] font-bold bg-emerald-500/22 text-emerald-200 border border-emerald-400/30';
                } else {
                    sisaPillEl.textContent = 'Aktif';
                    sisaPillEl.className = 'px-2.5 py-1 rounded-full text-[10.5px] font-bold bg-white/14 text-white/90 border border-white/15';
                }
            }

            if (sisaSubEl) {
                sisaSubEl.textContent = isKegiatanHabis
                    ? 'Seluruh kegiatan aktif telah selesai dilaksanakan (SiLPA)'
                    : 'Anggaran terbuka siap direalisasikan untuk kegiatan';
            }

            // Perbarui Grafik Komposisi Anggaran
            renderDashboardCharts(spjTot, netTot, totalPagu, sisaAnggaran, percent, dynamicSisaTitle);

            // Perbarui Running Ticker di bagian atas
            renderDashboardUnworkedKegiatan();
        }

        function renderDashboardCharts(spjTot, netTot, totalPagu, sisaAnggaran, percent, dynamicSisaTitle) {
            const accentHex = _getSpjThemeAccentHex();
            const sisaTitle = dynamicSisaTitle || (_isAllKegiatanHabis() ? 'Silpa' : 'Siap di belanjakan');

            const pctEl = document.getElementById('dash-donut-center-pct');
            const legBrg = document.getElementById('dash-legend-barang');
            const legUpah = document.getElementById('dash-legend-upah');
            const legSisa = document.getElementById('dash-legend-sisa');

            const pctBrgEl = document.getElementById('dash-fmt-pct-barang');
            const pctUpahEl = document.getElementById('dash-fmt-pct-upah');
            const pctSisaEl = document.getElementById('dash-fmt-pct-sisa');

            const pctBrg = totalPagu > 0 ? ((spjTot / totalPagu) * 100) : 0;
            const pctUpah = totalPagu > 0 ? ((netTot / totalPagu) * 100) : 0;

            if (pctEl) pctEl.textContent = percent.toFixed(1) + '%';
            if (legBrg) legBrg.textContent = formatRupiah(spjTot);
            if (legUpah) legUpah.textContent = formatRupiah(netTot);
            if (legSisa) {
                legSisa.textContent = formatRupiah(sisaAnggaran);
                legSisa.className = sisaAnggaran < 0
                    ? 'hz-format-val block text-rose-600'
                    : 'hz-format-val block';
            }
            if (pctBrgEl) pctBrgEl.textContent = pctBrg.toFixed(1) + '%';
            if (pctUpahEl) pctUpahEl.textContent = pctUpah.toFixed(1) + '%';
            if (pctSisaEl) {
                pctSisaEl.textContent = (sisaAnggaran < 0 ? '-' : '') +
                    (totalPagu > 0 ? (Math.abs(sisaAnggaran) / totalPagu * 100).toFixed(1) : '0.0') + '%';
            }

            if (typeof Chart === 'undefined') return;

            const donutCanvas = document.getElementById('dash-chart-composition');
            if (donutCanvas) {
                if (window.dashCompositionChart) {
                    try { window.dashCompositionChart.destroy(); } catch (e) { }
                }

                const hasBudgetData = (spjTot > 0 || netTot > 0 || totalPagu > 0);
                const sisaChartVal = Math.max(sisaAnggaran, 0);
                const donutLabels = hasBudgetData
                    ? ['Belanja Barang', 'Upah Pekerja', sisaAnggaran < 0 ? 'Melebihi Pagu' : sisaTitle]
                    : ['Belum Ada Anggaran'];
                const donutData = hasBudgetData
                    ? [spjTot, netTot, sisaAnggaran < 0 ? Math.abs(sisaAnggaran) : sisaChartVal]
                    : [1];
                const isDark = document.documentElement.classList.contains('dark-mode');
                const donutColors = hasBudgetData
                    ? [accentHex, '#1f2937', sisaAnggaran < 0 ? '#e11d48' : '#e6dfd9']
                    : [isDark ? '#334155' : '#e5e7eb'];

                window.dashCompositionChart = new Chart(donutCanvas, {
                    type: 'doughnut',
                    data: {
                        labels: donutLabels,
                        datasets: [{
                            data: donutData,
                            backgroundColor: donutColors,
                            borderColor: isDark ? 'rgba(24, 24, 27, 0.9)' : '#ffffff',
                            borderWidth: 3,
                            borderRadius: 6,
                            hoverOffset: 6
                        }]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        cutout: '73%',
                        animation: {
                            animateRotate: true,
                            animateScale: true,
                            duration: 750,
                            easing: 'easeOutQuart'
                        },
                        plugins: {
                            legend: { display: false },
                            tooltip: {
                                enabled: hasBudgetData,
                                backgroundColor: 'rgba(20, 20, 22, 0.95)',
                                titleColor: '#ffffff',
                                bodyColor: '#e4e4e7',
                                padding: 10,
                                cornerRadius: 12,
                                callbacks: {
                                    label: function (ctx) {
                                        const val = ctx.parsed || 0;
                                        const pct = totalPagu > 0 ? ((val / totalPagu) * 100).toFixed(1) : '0.0';
                                        return ' ' + ctx.label + ': ' + formatRupiah(val) + ' (' + pct + '%)';
                                    }
                                }
                            }
                        }
                    }
                });
            }
        }

        function renderDashboardUnworkedKegiatan() {
            const tickerTrack = document.getElementById('dash-ticker-track');
            const tickerTrackDup = document.getElementById('dash-ticker-track-dup');
            const tickerBadgeText = document.getElementById('dash-ticker-badge-text');
            if (!tickerTrack) return;

            const unworked = [];
            (appState.kegiatan || []).forEach(k => {
                const st = String(k.statusPelaksanaan || '').trim().toLowerCase();
                if (st === 'tidak dilaksanakan' || st === 'tidak_dilaksanakan') {
                    return;
                }
                const usage = getKegiatanBudgetUsage(k.id);
                if (usage.used === 0) {
                    unworked.push({
                        ...k,
                        paguNum: Number(k.pagu) || 0
                    });
                }
            });

            if (unworked.length === 0) {
                if (tickerBadgeText) tickerBadgeText.textContent = 'STATUS AMAN';
                const safeHtml = `<span class="flex items-center gap-2 text-emerald-700 font-bold px-4"><i class="fa-solid fa-circle-check"></i> Luar biasa! Seluruh (${appState.kegiatan.length}) kegiatan APBDes telah aktif berjalan dan memiliki realisasi belanja / upah.</span>`;
                tickerTrack.innerHTML = safeHtml;
                if (tickerTrackDup) tickerTrackDup.innerHTML = safeHtml;
            } else {
                if (tickerBadgeText) tickerBadgeText.textContent = `${unworked.length} BELUM JALAN`;
                const tickerHtml = unworked.map(k => `
                    <span class="hz-ticker-chip inline-flex items-center gap-2 px-3 py-1 rounded-full cursor-pointer transition-all" onclick="quickStartSpjBarang('${k.id}')" title="Klik untuk mulai SPJ Barang">
                        <span class="w-1.5 h-1.5 rounded-full spj-bg-theme animate-pulse"></span>
                        <strong class="spj-text-theme font-mono">${_escapeDashHtml(k.kode)}</strong>
                        <span class="font-semibold">${_escapeDashHtml(k.nama)}</span>
                        <span class="opacity-75 font-mono text-[11px]">(${formatRupiah(k.paguNum)})</span>
                    </span>
                    <span class="opacity-40 font-bold">•</span>
                `).join('');
                tickerTrack.innerHTML = tickerHtml;
                if (tickerTrackDup) tickerTrackDup.innerHTML = tickerHtml;
            }
        }

        function quickStartSpjBarang(kegId) {
            if (isActiveYearLocked()) {
                showToast('Tahun Anggaran ' + currentActiveYear + ' sedang DIKUNCI (Mode Arsip). Tidak dapat menginput SPJ Barang.', 'warning');
                return;
            }
            const perms = getCurrentUserPermissions();
            if (!perms.canCreateSpjBarang) {
                showToast('Anda tidak memiliki izin menginput SPJ Barang.', 'warning');
                return;
            }
            switchTab('spj-barang');
            openSpjBarangModal();
            setTimeout(() => {
                const select = document.getElementById('spj-barang-kegiatan');
                if (select) {
                    select.value = kegId;
                    if (typeof onSpjKegiatanChange === 'function') {
                        onSpjKegiatanChange();
                    }
                }
            }, 80);
        }

        function quickStartSpjPekerja(kegNama) {
            if (isActiveYearLocked()) {
                showToast('Tahun Anggaran ' + currentActiveYear + ' sedang DIKUNCI (Mode Arsip). Tidak dapat menginput SPJ Upah Pekerja.', 'warning');
                return;
            }
            const perms = getCurrentUserPermissions();
            if (!perms.canCreateSpjPekerja) {
                showToast('Anda tidak memiliki izin menginput SPJ Upah Pekerja.', 'warning');
                return;
            }
            switchTab('spj-pekerja');
            openSpjPekerjaModal();
            setTimeout(() => {
                const select = document.getElementById('spj-pekerja-proyek');
                if (select) {
                    select.value = kegNama;
                    if (typeof onSpjPekerjaProyekChange === 'function') {
                        onSpjPekerjaProyekChange();
                    }
                }
            }, 80);
        }

        function updateSidebarBadges() {
            document.getElementById('badge-lelang').textContent = appState.auctions.length;
            document.getElementById('badge-procurements').textContent = appState.procurements.length;
            document.getElementById('badge-workers').textContent = appState.workers.length;
            document.getElementById('badge-bast').textContent = appState.basts.length;
        }
