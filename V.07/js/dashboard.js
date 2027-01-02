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
                sisaEl.className = 'hz-mini-stat-val truncate text-rose-600 animate-pulse';
            } else {
                sisaEl.className = 'hz-mini-stat-val truncate';
            }

            document.getElementById('dash-realisasi-percent').textContent = `${percent.toFixed(1)}%`;
            const progBarEl = document.getElementById('dash-realisasi-progress');
            const targetPctWidth = `${Math.min(percent, 100)}%`;
            progBarEl.dataset.targetWidth = targetPctWidth;
            progBarEl.style.width = targetPctWidth;

            const statusTag = document.getElementById('dash-serapan-status-tag');
            if (percent > 100) {
                progBarEl.className = 'bg-rose-500 h-full rounded-full transition-all duration-500';
                if (statusTag) {
                    statusTag.textContent = 'Melebihi Pagu';
                    statusTag.className = 'text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-rose-500/15 text-rose-600';
                }
            } else if (percent >= 85) {
                progBarEl.className = 'bg-emerald-500 h-full rounded-full transition-all duration-500';
                if (statusTag) {
                    statusTag.textContent = 'Serapan Optimal';
                    statusTag.className = 'text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700';
                }
            } else {
                progBarEl.className = 'hz-accent-progress h-full rounded-full transition-all duration-500';
                if (statusTag) {
                    statusTag.textContent = totalKegiatan > 0 ? `${totalKegiatan} Kegiatan APBDes` : 'Menunggu Data';
                    statusTag.className = 'text-[11px] font-bold px-2.5 py-0.5 rounded-full spj-badge-theme';
                }
            }

            // Perbarui Grafik Visualisasi Dashboard (Donut, Kapsul Vertikal, Top Performers & Tabel Progres)
            renderDashboardCharts(spjTot, netTot, totalPagu, sisaAnggaran, percent);

            // Perbarui Running Ticker, Obsidian Card & Tabel Kegiatan Belum Dikerjakan
            renderDashboardUnworkedKegiatan();
        }

        function renderDashboardCharts(spjTot, netTot, totalPagu, sisaAnggaran, percent) {
            const accentHex = _getSpjThemeAccentHex();
            const pctEl = document.getElementById('dash-donut-center-pct');
            const legBrg = document.getElementById('dash-legend-barang');
            const legUpah = document.getElementById('dash-legend-upah');
            const legSisa = document.getElementById('dash-legend-sisa');

            const pctBrgEl = document.getElementById('dash-fmt-pct-barang');
            const pctUpahEl = document.getElementById('dash-fmt-pct-upah');
            const pctSisaEl = document.getElementById('dash-fmt-pct-sisa');

            const pctBrg = totalPagu > 0 ? ((spjTot / totalPagu) * 100) : 0;
            const pctUpah = totalPagu > 0 ? ((netTot / totalPagu) * 100) : 0;
            const pctSisa = totalPagu > 0 ? ((Math.max(sisaAnggaran, 0) / totalPagu) * 100) : 0;

            if (pctEl) pctEl.textContent = percent.toFixed(1) + '%';
            if (legBrg) legBrg.textContent = formatRupiah(spjTot);
            if (legUpah) legUpah.textContent = formatRupiah(netTot);
            if (legSisa) {
                legSisa.textContent = formatRupiah(sisaAnggaran);
                legSisa.className = sisaAnggaran < 0
                    ? 'hz-format-val block truncate text-rose-600'
                    : 'hz-format-val block truncate';
            }
            if (pctBrgEl) pctBrgEl.textContent = pctBrg.toFixed(1) + '%';
            if (pctUpahEl) pctUpahEl.textContent = pctUpah.toFixed(1) + '%';
            if (pctSisaEl) pctSisaEl.textContent = (sisaAnggaran < 0 ? '-' : '') + (totalPagu > 0 ? (Math.abs(sisaAnggaran) / totalPagu * 100).toFixed(1) : '0.0') + '%';

            // 1. Donut Chart: Komposisi Anggaran Desa
            if (typeof Chart !== 'undefined') {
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
                        ? [accentHex, '#1f2937', sisaAnggaran < 0 ? '#e11d48' : '#e5dfd9']
                        : [isDark ? '#334155' : '#e5e7eb'];

                    window.dashCompositionChart = new Chart(donutCanvas, {
                        type: 'doughnut',
                        data: {
                            labels: donutLabels,
                            datasets: [{
                                data: donutData,
                                backgroundColor: donutColors,
                                borderColor: isDark ? 'rgba(24, 24, 27, 0.9)' : '#ffffff',
                                borderWidth: 2.5,
                                borderRadius: 5,
                                hoverOffset: 5
                            }]
                        },
                        options: {
                            responsive: true,
                            maintainAspectRatio: false,
                            cutout: '72%',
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
                                    padding: 9,
                                    cornerRadius: 10,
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

            // 2. Olah Data Kegiatan untuk Kapsul Vertikal, Top Performers & Tabel Progres
            const progTbody = document.getElementById('dash-kegiatan-progress-tbody');
            const barWrap = document.getElementById('dash-chart-bar-wrap');
            const barEmpty = document.getElementById('dash-chart-bar-empty');
            const barCount = document.getElementById('dash-chart-bar-count');
            const capsuleBox = document.getElementById('dash-capsule-bars');
            const topListBox = document.getElementById('dash-top-kegiatan-list');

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

            // Urutkan: kegiatan aktif dulu (berdasarkan % serapan tertinggi lalu pagu terbesar), lalu yang tidak dilaksanakan
            const sortedKegs = kegList.slice().sort(function (a, b) {
                if (a.isSkipped !== b.isSkipped) return a.isSkipped ? 1 : -1;
                return (b.percent - a.percent) || (b.pagu - a.pagu);
            });

            // 2A. Render 6 Batang Kapsul Vertikal (Persis grafik kapsul di "Average KPI Score" HiReazec)
            if (capsuleBox) {
                const activeOnly = sortedKegs.filter(k => !k.isSkipped);
                const slots = [];
                for (let i = 0; i < 6; i++) {
                    slots.push(activeOnly[i] || null);
                }
                capsuleBox.innerHTML = slots.map(function (item, idx) {
                    if (!item) {
                        return `
                            <div class="flex flex-col items-center gap-1.5 h-full justify-end">
                                <div class="hz-capsule-track">
                                    <div class="hz-capsule-fill" style="height: 6%; opacity: 0.25;"></div>
                                </div>
                                <span class="text-[10px] font-semibold opacity-40">-</span>
                            </div>
                        `;
                    }
                    const safeNamaAttr = String(item.nama).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;');
                    const hPct = Math.min(100, Math.max(item.percent > 0 ? Math.max(item.percent, 10) : 5, 5));
                    const shortLabel = item.kode
                        ? String(item.kode).split('.').slice(-1)[0].slice(0, 6)
                        : ('K' + (idx + 1));
                    return `
                        <div onclick="if(typeof viewLaporanKegiatan==='function') viewLaporanKegiatan('${safeNamaAttr}')"
                            title="${_escapeDashHtml(item.nama)} (${item.percent}%)"
                            class="flex flex-col items-center gap-1.5 h-full justify-end cursor-pointer group">
                            <div class="hz-capsule-track group-hover:scale-[1.04] transition-transform">
                                <div class="hz-capsule-fill" style="height: ${hPct}%;"></div>
                            </div>
                            <span class="text-[10px] font-bold opacity-65 group-hover:opacity-100 truncate max-w-full">${_escapeDashHtml(shortLabel)}</span>
                        </div>
                    `;
                }).join('');
            }

            // 2B. Render Top 3 Kegiatan di Kartu Putih Inset (Persis "Top Performance" berperingkat 1, 2, 3)
            if (topListBox) {
                const topItems = sortedKegs.filter(k => !k.isSkipped).slice(0, 3);
                if (topItems.length === 0) {
                    topListBox.innerHTML = `<p class="text-[11px] opacity-55 text-center py-3 italic">Belum ada data serapan kegiatan.</p>`;
                } else {
                    topListBox.innerHTML = topItems.map(function (item, idx) {
                        const safeNamaAttr = String(item.nama).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;');
                        const words = String(item.nama || 'K').trim().split(/\s+/);
                        const initials = ((words[0] ? words[0][0] : 'K') + (words[1] ? words[1][0] : '')).toUpperCase();
                        return `
                            <div onclick="if(typeof viewLaporanKegiatan==='function') viewLaporanKegiatan('${safeNamaAttr}')"
                                class="flex items-center gap-2.5 p-1.5 rounded-xl hover:bg-black/5 transition-colors cursor-pointer">
                                <div class="hz-rank-avatar shrink-0">
                                    <span>${_escapeDashHtml(initials)}</span>
                                    <em class="hz-rank-badge">${idx + 1}</em>
                                </div>
                                <div class="min-w-0 flex-1">
                                    <p class="text-[11.5px] font-bold truncate leading-tight">${_escapeDashHtml(item.nama)}</p>
                                    <p class="text-[10px] opacity-60 truncate mt-0.5">${formatRupiah(item.used)} &bull; <strong>${item.percent}%</strong></p>
                                </div>
                            </div>
                        `;
                    }).join('');
                }
            }

            // 2C. Render Tabel Progres Serapan per Kegiatan (Persis "Employees" Table HiReazec)
            if (!progTbody) return;
            if (kegList.length === 0) {
                if (barWrap) barWrap.classList.add('hidden');
                if (barEmpty) barEmpty.classList.remove('hidden');
                progTbody.innerHTML = '';
                return;
            }
            if (barWrap) barWrap.classList.remove('hidden');
            if (barEmpty) barEmpty.classList.add('hidden');

            progTbody.innerHTML = sortedKegs.map(function (k, idx) {
                const safeNamaAttr = String(k.nama).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;');
                const barWidth = Math.min(Math.max(k.percent, 0), 100);
                let barStyle = `width: ${barWidth}%; background: linear-gradient(90deg, #5b463c 0%, ${accentHex} 65%, #f3b37a 100%);`;
                let pctCls = 'spj-text-theme';
                if (k.isSkipped) {
                    barStyle = `width: ${barWidth}%; background: #94a3b8;`;
                    pctCls = 'opacity-50';
                } else if (k.percent > 100) {
                    barStyle = `width: 100%; background: #e11d48;`;
                    pctCls = 'text-rose-600';
                } else if (k.percent === 0) {
                    barStyle = `width: 4%; background: rgba(148,163,184,0.45);`;
                    pctCls = 'opacity-50';
                }

                const statusBadge = k.isSkipped
                    ? `<span class="inline-block ml-1.5 px-1.5 py-0.5 rounded text-[9px] font-bold bg-black/5 opacity-70 uppercase">Tidak Dilaksanakan</span>`
                    : '';

                return `
                    <tr onclick="if(typeof viewLaporanKegiatan==='function') viewLaporanKegiatan('${safeNamaAttr}')"
                        class="hz-table-row transition-colors cursor-pointer group ${k.isSkipped ? 'opacity-60' : ''}">
                        <td class="py-3 px-3 font-mono font-semibold opacity-60 text-[11px]">${idx + 1}</td>
                        <td class="py-3 px-3">
                            <div class="font-bold leading-snug text-[12px] group-hover:underline">${_escapeDashHtml(k.nama)}${statusBadge}</div>
                            ${k.kode ? `<div class="text-[10px] font-mono opacity-55 mt-0.5">${_escapeDashHtml(k.kode)}</div>` : ''}
                        </td>
                        <td class="py-3 px-3 text-right font-mono whitespace-nowrap">
                            <div class="text-[11.5px] font-bold">${formatRupiah(k.used)}</div>
                            <div class="text-[10px] opacity-55">dari ${formatRupiah(k.pagu)}</div>
                        </td>
                        <td class="py-3 px-3">
                            <div class="flex items-center gap-2.5">
                                <div class="flex-1">
                                    <div class="flex items-center justify-between text-[10.5px] font-extrabold font-mono mb-1">
                                        <span class="${pctCls}">${k.percent}%</span>
                                    </div>
                                    <div class="w-full h-1.5 bg-black/10 rounded-full overflow-hidden">
                                        <div class="h-full rounded-full transition-all duration-500" style="${barStyle}"></div>
                                    </div>
                                </div>
                                <span class="opacity-40 group-hover:opacity-90 text-xs"><i class="fa-solid fa-ellipsis"></i></span>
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

            const obsBadge = document.getElementById('dash-obsidian-badge');
            const obsPagu = document.getElementById('dash-obsidian-pagu');
            const obsList = document.getElementById('dash-obsidian-list');

            if (!tbody || !tickerTrack) return;

            // Filter kegiatan yang belum dikerjakan sama sekali (used === 0)
            // Abaikan kegiatan yang sengaja ditandai "Tidak Dilaksanakan"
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
            if (obsBadge) obsBadge.textContent = `${unworked.length} Kegiatan`;
            if (obsPagu) obsPagu.textContent = formatRupiah(totalUnworkedPagu);

            const perms = (typeof getCurrentUserPermissions === 'function') ? getCurrentUserPermissions() : {};
            const yearLocked = (typeof isActiveYearLocked === 'function') ? isActiveYearLocked() : false;

            // Render Kartu Spotlight Hitam Obsidian (Persis "Upcoming Meeting" di HiReazec)
            if (obsList) {
                if (unworked.length === 0) {
                    obsList.innerHTML = `
                        <div class="py-6 text-center space-y-2">
                            <div class="w-11 h-11 rounded-full bg-emerald-500/20 text-emerald-300 mx-auto flex items-center justify-center text-lg">
                                <i class="fa-solid fa-check"></i>
                            </div>
                            <p class="text-xs font-bold text-white">Seluruh Kegiatan Telah Berjalan</p>
                            <p class="text-[11px] text-white/60">Tidak ada kegiatan aktif dengan realisasi 0% saat ini.</p>
                        </div>
                    `;
                } else {
                    obsList.innerHTML = unworked.slice(0, 3).map(function (k) {
                        const safeNamaJs = String(k.nama || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
                        const pkaInitials = String(k.pelaksanaNama || 'PK')
                            .trim()
                            .split(/\s+/)
                            .map(w => w ? w[0] : '')
                            .join('')
                            .slice(0, 2)
                            .toUpperCase() || 'PK';

                        return `
                            <div class="hz-obsidian-item flex items-start gap-3">
                                <span class="w-2 h-2 rounded-full bg-white mt-1.5 shrink-0"></span>
                                <div class="min-w-0 flex-1">
                                    <p class="text-[13px] font-bold text-white leading-snug truncate" title="${_escapeDashHtml(k.nama)}">
                                        ${_escapeDashHtml(k.nama)}
                                    </p>
                                    <p class="text-[11px] text-white/55 mt-0.5 truncate">
                                        ${_escapeDashHtml(k.kode || 'APBDes')} &bull; ${formatRupiah(k.paguNum)}
                                    </p>
                                    <div class="flex items-center justify-between gap-2 mt-2">
                                        <div class="flex items-center -space-x-1.5">
                                            <span class="hz-obs-chip bg-[#c86d3b] text-white" title="PKA: ${_escapeDashHtml(k.pelaksanaNama)}">${_escapeDashHtml(pkaInitials)}</span>
                                            <span class="hz-obs-chip bg-white/15 text-white/90" title="${_escapeDashHtml(k.sumber || 'APBDes')}">
                                                <i class="fa-solid ${k.hasAuction ? 'fa-gavel text-amber-300' : 'fa-hourglass-start text-white/80'} text-[9px]"></i>
                                            </span>
                                        </div>
                                        ${!yearLocked ? `
                                        <div class="flex items-center gap-1">
                                            ${perms.canCreateSpjBarang ? `<button type="button" onclick="quickStartSpjBarang('${k.id}')" class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/12 hover:bg-white/25 text-white transition-colors cursor-pointer border-0">+ Barang</button>` : ''}
                                            ${perms.canCreateSpjPekerja ? `<button type="button" onclick="quickStartSpjPekerja('${safeNamaJs}')" class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/12 hover:bg-white/25 text-white transition-colors cursor-pointer border-0">+ Upah</button>` : ''}
                                        </div>` : ''}
                                    </div>
                                </div>
                            </div>
                        `;
                    }).join('');
                }
            }

            // Update Ticker Berjalan & Tabel Bawah
            if (unworked.length === 0) {
                if (tickerBadgeText) tickerBadgeText.textContent = 'STATUS AMAN';
                const safeHtml = `<span class="flex items-center gap-2 text-emerald-700 font-bold px-4"><i class="fa-solid fa-circle-check"></i> Luar biasa! Seluruh (${appState.kegiatan.length}) kegiatan APBDes telah aktif berjalan dan memiliki realisasi belanja / upah.</span>`;
                tickerTrack.innerHTML = safeHtml;
                if (tickerTrackDup) tickerTrackDup.innerHTML = safeHtml;
                tbody.innerHTML = '';
                if (emptyState) emptyState.classList.remove('hidden');
            } else {
                if (tickerBadgeText) tickerBadgeText.textContent = `${unworked.length} BELUM JALAN`;

                let tickerHtml = unworked.map(k => `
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

                if (emptyState) emptyState.classList.add('hidden');
                let rowsHtml = '';
                unworked.forEach((k, idx) => {
                    const safeNamaJs = String(k.nama || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
                    const statusBadge = k.hasAuction
                        ? `<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/12 text-blue-700 border border-blue-500/20"><i class="fa-solid fa-gavel"></i> Tahap Lelang</span>`
                        : `<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/12 text-rose-700 border border-rose-500/20"><i class="fa-regular fa-clock"></i> Belum Dikerjakan (0%)</span>`;

                    rowsHtml += `
                        <tr class="hz-table-row transition-colors">
                            <td class="p-3 text-center opacity-55 font-mono font-semibold">${idx + 1}</td>
                            <td class="p-3">
                                <div class="font-bold flex items-center gap-1.5 flex-wrap">
                                    <span class="font-mono text-[10px] px-1.5 py-0.5 bg-black/5 rounded font-semibold">${_escapeDashHtml(k.kode)}</span>
                                    <span>${_escapeDashHtml(k.nama)}</span>
                                </div>
                                <div class="text-[10px] opacity-55 mt-0.5">Tahun Anggaran: ${_escapeDashHtml(k.tahun || '-')}</div>
                            </td>
                            <td class="p-3 text-right font-extrabold font-mono">
                                ${formatRupiah(k.paguNum)}
                            </td>
                            <td class="p-3">
                                <span class="inline-block px-2 py-0.5 rounded-lg bg-black/5 text-[10px] font-semibold">
                                    ${_escapeDashHtml(k.sumber || 'DDS / APBDes')}
                                </span>
                            </td>
                            <td class="p-3">
                                <i class="fa-solid fa-user-tie text-[10px] opacity-45 mr-1"></i>${_escapeDashHtml(k.pelaksanaNama)}
                            </td>
                            <td class="p-3 text-center">
                                ${statusBadge}
                            </td>
                            <td class="p-3 text-center">
                                ${yearLocked
                            ? '<span class="inline-flex items-center gap-1 px-2.5 py-1 bg-black/5 opacity-60 rounded-lg text-[10px] font-bold" title="Tahun Anggaran dikunci"><i class="fa-solid fa-lock text-[9px]"></i> Terkunci</span>'
                            : `<div class="inline-flex items-center gap-1.5">
                                        ${perms.canCreateSpjBarang ? `<button onclick="quickStartSpjBarang('${k.id}')" class="spj-btn-theme px-2.5 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1 shadow-sm transition-all" title="Mulai input SPJ Barang untuk kegiatan ini"><i class="fa-solid fa-boxes-packing text-[9px]"></i> + Barang</button>` : ''}
                                        ${perms.canCreateSpjPekerja ? `<button onclick="quickStartSpjPekerja('${safeNamaJs}')" class="px-2.5 py-1 bg-neutral-900 hover:bg-neutral-800 text-white rounded-lg text-[10px] font-bold flex items-center gap-1 shadow-sm transition-all" title="Mulai input SPJ Upah Pekerja untuk kegiatan ini"><i class="fa-solid fa-person-digging text-[9px]"></i> + Upah</button>` : ''}
                                        ${(!perms.canCreateSpjBarang && !perms.canCreateSpjPekerja) ? '<span class="text-[10px] opacity-50 font-mono">Read-Only</span>' : ''}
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
