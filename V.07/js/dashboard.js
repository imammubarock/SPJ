        function updateDashboardStats() {
            document.getElementById('stat-lelang').textContent = appState.auctions.length;

            let spjTot = appState.procurements.reduce((sum, item) => sum + (Number(item.total) || 0), 0);
            document.getElementById('stat-spj-barang').textContent = formatRupiah(spjTot);

            let netTot = appState.workers.reduce((sum, item) => sum + (Number(item.net) || 0), 0);
            document.getElementById('stat-spj-pekerja').textContent = formatRupiah(netTot);

            document.getElementById('stat-bast').textContent = appState.basts.length;

            // Update Ringkasan Realisasi Anggaran & Kegiatan
            const totalKegiatan = appState.kegiatan.length;
            const totalPagu = appState.kegiatan.reduce((sum, item) => sum + (Number(item.pagu) || 0), 0);

            // Total Realisasi = SPJ Barang (total) + SPJ Pekerja (net)
            const totalRealisasi = spjTot + netTot;
            const sisaAnggaran = totalPagu - totalRealisasi;
            const percent = totalPagu > 0 ? (totalRealisasi / totalPagu) * 100 : 0;

            document.getElementById('dash-total-kegiatan').textContent = totalKegiatan;
            document.getElementById('dash-total-pagu').textContent = formatRupiah(totalPagu);
            document.getElementById('dash-total-realisasi').textContent = formatRupiah(totalRealisasi);

            const sisaEl = document.getElementById('dash-sisa-anggaran');
            sisaEl.textContent = formatRupiah(sisaAnggaran);
            if (sisaAnggaran < 0) {
                sisaEl.className = "text-base font-black text-rose-600 animate-pulse";
            } else {
                sisaEl.className = "text-base font-black text-slate-800";
            }

            document.getElementById('dash-realisasi-percent').textContent = `${percent.toFixed(1)}%`;
            const progBarEl = document.getElementById('dash-realisasi-progress');
            const targetPctWidth = `${Math.min(percent, 100)}%`;
            progBarEl.dataset.targetWidth = targetPctWidth;
            progBarEl.style.width = targetPctWidth;

            // Adjust progress bar color based on absorption
            const progressEl = document.getElementById('dash-realisasi-progress');
            if (percent > 100) {
                progressEl.className = "bg-rose-500 h-full rounded-full transition-all duration-500";
            } else if (percent >= 90) {
                progressEl.className = "bg-amber-500 h-full rounded-full transition-all duration-500";
            } else {
                progressEl.className = "bg-gradient-to-r from-[#2584f4] to-[#38bdf8] h-full rounded-full transition-all duration-500";
            }

            // Perbarui Grafik Visualisasi Dashboard (Donut & Bar Chart)
            renderDashboardCharts(spjTot, netTot, totalPagu, sisaAnggaran, percent);

            // Perbarui Running Ticker & Ringkasan Kegiatan Belum Dikerjakan
            renderDashboardUnworkedKegiatan();
        }

        function renderDashboardCharts(spjTot, netTot, totalPagu, sisaAnggaran, percent) {
            const pctEl = document.getElementById('dash-donut-center-pct');
            const legBrg = document.getElementById('dash-legend-barang');
            const legUpah = document.getElementById('dash-legend-upah');
            const legSisa = document.getElementById('dash-legend-sisa');
            if (pctEl) pctEl.textContent = percent.toFixed(1) + '%';
            if (legBrg) legBrg.textContent = formatRupiah(spjTot);
            if (legUpah) legUpah.textContent = formatRupiah(netTot);
            if (legSisa) {
                legSisa.textContent = formatRupiah(sisaAnggaran);
                legSisa.className = sisaAnggaran < 0
                    ? 'text-[11px] font-extrabold text-rose-600 font-mono mt-0.5 truncate'
                    : 'text-[11px] font-extrabold text-slate-800 font-mono mt-0.5 truncate';
            }

            if (typeof Chart === 'undefined') return;

            // 1. Donut Chart: Komposisi Anggaran Desa
            const donutCanvas = document.getElementById('dash-chart-composition');
            if (donutCanvas) {
                if (window.dashCompositionChart) {
                    try { window.dashCompositionChart.destroy(); } catch (e) { }
                }

                const hasBudgetData = (spjTot > 0 || netTot > 0 || totalPagu > 0);
                const sisaChartVal = Math.max(sisaAnggaran, 0);
                const donutLabels = hasBudgetData
                    ? ['Belanja Barang', 'Upah Pekerja', sisaAnggaran < 0 ? 'Melebihi Pagu' : 'Sisa Anggaran']
                    : ['Belum Ada Anggaran'];
                const donutData = hasBudgetData
                    ? [spjTot, netTot, sisaAnggaran < 0 ? Math.abs(sisaAnggaran) : sisaChartVal]
                    : [1];
                const isDark = document.documentElement.classList.contains('dark-mode');
                const donutColors = hasBudgetData
                    ? ['#2584f4', '#eab308', sisaAnggaran < 0 ? '#f43f5e' : '#fb923c']
                    : [isDark ? '#334155' : '#e2e8f0'];

                window.dashCompositionChart = new Chart(donutCanvas, {
                    type: 'doughnut',
                    data: {
                        labels: donutLabels,
                        datasets: [{
                            data: donutData,
                            backgroundColor: donutColors,
                            borderColor: isDark ? 'rgba(15, 23, 42, 0.85)' : 'rgba(255, 255, 255, 0.95)',
                            borderWidth: 2.5,
                            borderRadius: 6,
                            hoverOffset: 7
                        }]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        cutout: '70%',
                        animation: {
                            animateRotate: true,
                            animateScale: true,
                            duration: 850,
                            easing: 'easeOutQuart'
                        },
                        plugins: {
                            legend: { display: false },
                            tooltip: {
                                enabled: hasBudgetData,
                                backgroundColor: 'rgba(15, 23, 42, 0.94)',
                                titleColor: '#ffffff',
                                bodyColor: '#e2e8f0',
                                padding: 10,
                                cornerRadius: 10,
                                borderColor: 'rgba(147, 197, 253, 0.4)',
                                borderWidth: 1,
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

            // 2. Tabel Progres Serapan per Kegiatan (Flash Able Clean Progress Table)
            const progTbody = document.getElementById('dash-kegiatan-progress-tbody');
            const barWrap = document.getElementById('dash-chart-bar-wrap');
            const barEmpty = document.getElementById('dash-chart-bar-empty');
            const barCount = document.getElementById('dash-chart-bar-count');
            if (!progTbody) return;

            if (window.dashKegiatanBarChart) {
                try { window.dashKegiatanBarChart.destroy(); window.dashKegiatanBarChart = null; } catch (e) { }
            }

            const kegList = (appState.kegiatan || []).map(function (k) {
                const usage = getKegiatanBudgetUsage(k.id);
                const stNorm = String(k.statusPelaksanaan || 'aktif').trim().toLowerCase();
                const isSkipped = stNorm === 'tidak dilaksanakan' || stNorm === 'tidak_dilaksanakan';
                return {
                    id: k.id,
                    kode: k.kode || '',
                    nama: k.nama || 'Kegiatan',
                    pagu: usage.pagu,
                    used: usage.used,
                    remaining: usage.remaining,
                    percent: Number(usage.percent.toFixed(1)),
                    isSkipped: isSkipped
                };
            });

            if (barCount) barCount.textContent = kegList.length + ' Kegiatan';

            if (kegList.length === 0) {
                if (barWrap) barWrap.classList.add('hidden');
                if (barEmpty) barEmpty.classList.remove('hidden');
                progTbody.innerHTML = '';
                return;
            }
            if (barWrap) barWrap.classList.remove('hidden');
            if (barEmpty) barEmpty.classList.add('hidden');

            // Urutkan: kegiatan aktif dulu (berdasarkan % serapan tertinggi lalu pagu terbesar), lalu yang tidak dilaksanakan
            const sortedKegs = kegList.sort(function (a, b) {
                if (a.isSkipped !== b.isSkipped) return a.isSkipped ? 1 : -1;
                return (b.percent - a.percent) || (b.pagu - a.pagu);
            });

            progTbody.innerHTML = sortedKegs.map(function (k, idx) {
                const safeNamaAttr = String(k.nama).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;');
                const barWidth = Math.min(Math.max(k.percent, 0), 100);
                let barColor = '#cbd5e1';
                let pctColor = 'text-slate-400';
                if (k.isSkipped) {
                    barColor = '#94a3b8';
                    pctColor = 'text-slate-400';
                } else if (k.percent > 100) {
                    barColor = '#e53935';
                    pctColor = 'text-rose-600';
                } else if (k.percent >= 90) {
                    barColor = '#22c55e';
                    pctColor = 'text-emerald-600';
                } else if (k.percent > 0) {
                    barColor = '#2c5bf2';
                    pctColor = 'text-blue-600';
                }

                const statusBadge = k.isSkipped
                    ? `<span class="inline-block ml-1.5 px-1.5 py-0.5 rounded text-[9px] font-bold bg-slate-100 text-slate-500 border border-slate-200 uppercase">Tidak Dilaksanakan</span>`
                    : '';

                return `
                    <tr onclick="if(typeof viewLaporanKegiatan==='function') viewLaporanKegiatan('${safeNamaAttr}')"
                        class="hover:bg-blue-50/60 transition-colors cursor-pointer group ${k.isSkipped ? 'opacity-65' : ''}">
                        <td class="py-2.5 px-3 text-center font-mono font-bold text-slate-400 text-[11px]">${idx + 1}</td>
                        <td class="py-2.5 px-3">
                            <div class="font-semibold text-slate-800 group-hover:text-blue-700 leading-snug text-[11.5px]">${k.nama}${statusBadge}</div>
                            ${k.kode ? `<div class="text-[10px] font-mono text-slate-400 mt-0.5">${k.kode}</div>` : ''}
                        </td>
                        <td class="py-2.5 px-3 text-right font-mono whitespace-nowrap">
                            <div class="text-[11px] font-bold text-slate-700">${formatRupiah(k.used)}</div>
                            <div class="text-[10px] text-slate-400">dari ${formatRupiah(k.pagu)}</div>
                        </td>
                        <td class="py-2.5 px-3">
                            <div class="flex items-center justify-between gap-2 mb-1">
                                <span class="text-[11px] font-extrabold font-mono ${pctColor}">${k.percent}%</span>
                                <span class="text-[9.5px] text-slate-400 group-hover:text-blue-600"><i class="fa-solid fa-arrow-up-right-from-square"></i></span>
                            </div>
                            <div class="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                <div class="h-full rounded-full transition-all duration-500" style="width: ${barWidth}%; background-color: ${barColor};"></div>
                            </div>
                        </td>
                    </tr>
                `;
            }).join('');
        }

        function renderDashboardUnworkedKegiatan() {
            const tickerTrack = document.getElementById('dash-ticker-track');
            const tickerTrackDup = document.getElementById('dash-ticker-track-dup');
            const tickerBadgeText = document.getElementById('dash-ticker-badge-text');
            const tbody = document.getElementById('dash-unworked-tbody');
            const countBadge = document.getElementById('dash-unworked-count-badge');
            const totalPaguEl = document.getElementById('dash-unworked-total-pagu');
            const emptyState = document.getElementById('dash-unworked-empty');

            if (!tbody || !tickerTrack) return;

            // Filter kegiatan yang belum dikerjakan sama sekali (used === 0)
            // Abaikan kegiatan yang memang sengaja ditandai "Tidak Dilaksanakan"
            const unworked = [];
            let totalUnworkedPagu = 0;

            (appState.kegiatan || []).forEach(k => {
                if (String(k.statusPelaksanaan || '').trim().toLowerCase() === 'tidak dilaksanakan') {
                    return;
                }
                const usage = getKegiatanBudgetUsage(k.id);
                if (usage.used === 0) {
                    const pel = (appState.pelaksana || []).find(p => p.id === k.pelaksanaId);
                    const hasAuction = (appState.auctions || []).some(a => a.nama === k.nama);
                    unworked.push({
                        ...k,
                        paguNum: Number(k.pagu) || 0,
                        pelaksanaNama: pel ? pel.nama : '-',
                        hasAuction: hasAuction
                    });
                    totalUnworkedPagu += (Number(k.pagu) || 0);
                }
            });

            if (countBadge) countBadge.textContent = `${unworked.length} Kegiatan`;
            if (totalPaguEl) totalPaguEl.textContent = formatRupiah(totalUnworkedPagu);

            // Update Ticker Berjalan
            if (unworked.length === 0) {
                if (tickerBadgeText) tickerBadgeText.textContent = 'STATUS AMAN';
                const safeHtml = `<span class="flex items-center gap-2 text-emerald-400 font-semibold px-4"><i class="fa-solid fa-circle-check"></i> Luar biasa! Seluruh (${appState.kegiatan.length}) kegiatan APBDes telah aktif berjalan dan memiliki realisasi belanja / upah.</span>`;
                tickerTrack.innerHTML = safeHtml;
                if (tickerTrackDup) tickerTrackDup.innerHTML = safeHtml;
                tbody.innerHTML = '';
                if (emptyState) emptyState.classList.remove('hidden');
            } else {
                if (tickerBadgeText) tickerBadgeText.textContent = `${unworked.length} KEGIATAN BELUM JALAN`;

                // Ticker Item HTML
                let tickerHtml = unworked.map(k => `
                    <span class="inline-flex items-center gap-2 bg-slate-800/90 hover:bg-slate-700/90 text-slate-200 border border-slate-700 px-3 py-1 rounded cursor-pointer transition-colors" onclick="quickStartSpjBarang('${k.id}')" title="Klik untuk mulai SPJ Barang">
                        <span class="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse"></span>
                        <strong class="text-amber-300 font-mono">${k.kode}</strong>
                        <span>${k.nama}</span>
                        <span class="text-slate-400 font-mono text-[11px]">(Pagu: <strong class="text-emerald-400">${formatRupiah(k.paguNum)}</strong>)</span>
                        <span class="text-[10px] bg-slate-700/60 text-slate-300 px-1.5 py-0.5 rounded">${k.sumber || 'APBDes'}</span>
                    </span>
                    <span class="text-slate-500 font-bold">•</span>
                `).join('');

                tickerTrack.innerHTML = tickerHtml;
                if (tickerTrackDup) tickerTrackDup.innerHTML = tickerHtml;

                // Table Rows HTML
                if (emptyState) emptyState.classList.add('hidden');
                let rowsHtml = '';
                unworked.forEach((k, idx) => {
                    const statusBadge = k.hasAuction
                        ? `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-200"><i class="fa-solid fa-gavel"></i> Tahap Lelang</span>`
                        : `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200"><i class="fa-solid fa-clock"></i> Belum Dikerjakan (0%)</span>`;

                    rowsHtml += `
                        <tr class="hover:bg-amber-50/40 transition-colors">
                            <td class="p-2.5 border-b border-slate-100 text-center text-slate-400 font-medium">${idx + 1}</td>
                            <td class="p-2.5 border-b border-slate-100">
                                <div class="font-bold text-slate-800 flex items-center gap-1.5">
                                    <span class="font-mono text-[10px] px-1.5 py-0.5 bg-slate-100 text-slate-600 rounded font-semibold">${k.kode}</span>
                                    <span>${k.nama}</span>
                                </div>
                                <div class="text-[10px] text-slate-400 mt-0.5">Tahun Anggaran: ${k.tahun || '-'}</div>
                            </td>
                            <td class="p-2.5 border-b border-slate-100 text-right font-black text-slate-800 font-mono">
                                ${formatRupiah(k.paguNum)}
                            </td>
                            <td class="p-2.5 border-b border-slate-100">
                                <span class="inline-block px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-semibold border border-slate-200">
                                    ${k.sumber || 'DDS / APBDes'}
                                </span>
                            </td>
                            <td class="p-2.5 border-b border-slate-100 text-slate-600">
                                <i class="fa-solid fa-user-tie text-[10px] text-slate-400 mr-1"></i>${k.pelaksanaNama}
                            </td>
                            <td class="p-2.5 border-b border-slate-100 text-center">
                                ${statusBadge}
                            </td>
                            <td class="p-2.5 border-b border-slate-100 text-center">
                                ${isActiveYearLocked()
                            ? '<span class="inline-flex items-center gap-1 px-2 py-1 bg-slate-100 text-slate-400 border border-slate-200 rounded text-[10px] font-bold" title="Tahun Anggaran dikunci"><i class="fa-solid fa-lock text-[9px]"></i> Terkunci</span>'
                            : `<div class="inline-flex items-center gap-1">
                                        ${getCurrentUserPermissions().canCreateSpjBarang ? `<button onclick="quickStartSpjBarang('${k.id}')" class="px-2 py-1 bg-lte-green hover:bg-emerald-600 text-white rounded text-[10px] font-bold flex items-center gap-1 shadow-sm transition-all" title="Mulai input SPJ Barang untuk kegiatan ini"><i class="fa-solid fa-boxes-packing text-[9px]"></i> + SPJ Barang</button>` : ''}
                                        ${getCurrentUserPermissions().canCreateSpjPekerja ? `<button onclick="quickStartSpjPekerja('${k.nama.replace(/'/g, "\\'")}')" class="px-2 py-1 bg-amber-500 hover:bg-amber-600 text-slate-900 rounded text-[10px] font-bold flex items-center gap-1 shadow-sm transition-all" title="Mulai input SPJ Upah Pekerja untuk kegiatan ini"><i class="fa-solid fa-person-digging text-[9px]"></i> + SPJ Upah</button>` : ''}
                                        ${(!getCurrentUserPermissions().canCreateSpjBarang && !getCurrentUserPermissions().canCreateSpjPekerja) ? '<span class="text-[10px] text-slate-400 font-mono">Read-Only</span>' : ''}
                                    </div>`}
                            </td>
                        </tr>
                    `;
                });
                tbody.innerHTML = rowsHtml;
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
