        // ==================== PDF DIRECT VIEWER CONTROLLER ====================
        function getDirectPdfUrl(driveUrl) {
            if (!driveUrl) return '';
            const raw = String(driveUrl).trim();
            const matchFile = raw.match(/\/file\/d\/([a-zA-Z0-9-_]+)/);
            if (matchFile && matchFile[1]) {
                return 'https://drive.google.com/file/d/' + matchFile[1] + '/view';
            }
            const matchDoc = raw.match(/\/document\/d\/([a-zA-Z0-9-_]+)/);
            if (matchDoc && matchDoc[1]) {
                return 'https://docs.google.com/document/d/' + matchDoc[1] + '/preview';
            }
            return raw;
        }

        function getEmbedUrl(driveUrl) {
            if (!driveUrl) return '';
            const raw = String(driveUrl).trim();
            const matchFile = raw.match(/\/file\/d\/([a-zA-Z0-9-_]+)/);
            if (matchFile && matchFile[1]) {
                return 'https://drive.google.com/file/d/' + matchFile[1] + '/preview';
            }
            const matchDoc = raw.match(/\/document\/d\/([a-zA-Z0-9-_]+)/);
            if (matchDoc && matchDoc[1]) {
                return 'https://docs.google.com/document/d/' + matchDoc[1] + '/preview';
            }
            return raw;
        }

        function openPdfInNewTab(url) {
            const targetUrl = getDirectPdfUrl(url);
            if (!targetUrl) return false;
            const win = window.open(targetUrl, '_blank', 'noopener,noreferrer');
            if (!win) {
                triggerBrowserDownload(targetUrl);
            }
            return true;
        }

        function viewPDF(type, id) {
            // Cari data di state lokal berdasarkan tipe modul
            const stateMap = {
                'lelang': 'auctions',
                'spj_barang': 'procurements',
                'spj_pekerja': 'workers',
                'bast': 'basts'
            };

            const listKey = stateMap[type];
            const item = (appState[listKey] || []).find(x => x.id === id);

            if (!item) {
                showToast('Terjadi kesalahan, data tidak ditemukan di memori.', 'error');
                return;
            }

            if (item.pdfUrl) {
                // Langsung buka dokumen PDF di tab baru (tanpa pop-up modal)
                openPdfInNewTab(item.pdfUrl);
                return;
            }

            // Jika PDF belum diterbitkan
            const perms = getCurrentUserPermissions();
            const canCreatePdf = perms && perms.canCreatePdf;
            if (canCreatePdf) {
                showToast('Dokumen PDF belum tersedia — menerbitkan otomatis ke Google Drive...', 'info');
                printCloudPDF(type, item.id);
            } else {
                showToast('Dokumen PDF belum diterbitkan oleh Operator / Kaur Keuangan.', 'warning');
            }
        }

        function closePdfViewer() {
            document.getElementById('pdf-viewer-content').innerHTML = ''; // bersihkan iframe agar suara/proses stop
            const driveBtn = document.getElementById('pdf-drive-btn');
            const dlBtn = document.getElementById('pdf-download-btn');
            if (driveBtn) { driveBtn.href = '#'; driveBtn.classList.add('hidden'); }
            if (dlBtn) { dlBtn.href = '#'; dlBtn.classList.add('hidden'); }
            closeModal('modal-pdf-viewer');
        }

        function getRekapItemDate(item, type) {
            let val = '';
            if (type === 'barang') {
                val = item.tanggal || item.tglCair || item.tglPesan || '';
            } else if (type === 'pekerja') {
                val = item.tglBayar || item.tglMulai || '';
            }
            if (!val) return '';
            let str = String(val).trim();
            if (str.length >= 10 && /^\d{4}-\d{2}-\d{2}/.test(str)) {
                return str.substring(0, 10);
            }
            return str;
        }

        function triggerBrowserDownload(url, filename) {
            if (!url) return;
            try {
                const a = document.createElement('a');
                a.href = url;
                if (filename) a.download = filename;
                a.target = '_blank';
                a.rel = 'noopener noreferrer';
                document.body.appendChild(a);
                a.click();
                setTimeout(() => {
                    if (a.parentNode) a.parentNode.removeChild(a);
                }, 150);
            } catch (err) {
                console.warn('Auto download error: ', err);
            }
        }

        function handleRekapExportSuccess(res, format, type, preOpenedTab = null) {
            const isPdf = format === 'pdf';
            const dlUrl = res.downloadUrl;
            const openUrl = isPdf
                ? (res.previewUrl || res.pdfUrl || res.url || dlUrl)
                : (res.url || dlUrl);
            const ext = isPdf ? '.pdf' : '.xlsx';
            const fullFilename = (res.filename || (type === 'fisik' ? 'Laporan_Kegiatan_Fisik_PKT' : (type === 'barang' ? 'Rekap_SPJ_Barang' : 'Rekap_SPJ_Upah_Pekerja'))) + ext;

            const openResultInNewTab = function (targetUrl) {
                if (!targetUrl) return;
                if (preOpenedTab && !preOpenedTab.closed) {
                    try {
                        preOpenedTab.location.href = targetUrl;
                        preOpenedTab.focus();
                        return;
                    } catch (e) {}
                }
                window.open(targetUrl, '_blank', 'noopener');
            };

            if (isPdf) {
                openResultInNewTab(openUrl);
                const msg = res.replacedExisting
                    ? `File PDF lama diganti dengan "${fullFilename}" & dibuka di tab baru!`
                    : `File PDF "${fullFilename}" berhasil dibuat & dibuka di tab baru!`;
                showToast(msg, 'success');
            } else {
                openResultInNewTab(openUrl);
                // Coba trigger browser download otomatis khusus Excel
                triggerBrowserDownload(dlUrl, fullFilename);

                // Tampilkan Modal Hasil Ekspor Excel
                const header = document.getElementById('export-result-header');
                const icon = document.getElementById('export-result-icon');
                const badgeIcon = document.getElementById('export-result-badge-icon');
                const title = document.getElementById('export-result-title');
                const filenameEl = document.getElementById('export-result-filename');
                const dlBtn = document.getElementById('export-result-download-btn');
                const viewBtn = document.getElementById('export-result-view-btn');

                if (header) header.className = "p-4 text-white flex items-center justify-between bg-emerald-600";
                if (icon) icon.className = "fa-solid fa-file-excel text-base";
                if (badgeIcon) {
                    badgeIcon.className = "w-12 h-12 rounded-full flex items-center justify-center bg-emerald-100 text-emerald-600 text-xl font-bold flex-shrink-0";
                    badgeIcon.innerHTML = `<i class="fa-solid fa-file-excel"></i>`;
                }
                if (title) title.textContent = "Laporan Excel Berhasil Dibuat";
                if (filenameEl) filenameEl.textContent = fullFilename;
                if (dlBtn) {
                    dlBtn.href = dlUrl;
                    dlBtn.className = "w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded font-bold text-xs shadow flex items-center justify-center gap-2 transition-all";
                    dlBtn.innerHTML = `<i class="fa-solid fa-download"></i> Unduh Berkas Excel (.xlsx)`;
                }
                if (viewBtn) {
                    viewBtn.href = res.spreadsheetUrl || dlUrl;
                    viewBtn.innerHTML = `<i class="fa-solid fa-table"></i> Buka di Google Sheets`;
                }

                openModal('modal-export-rekap-result');
            }
        }

        function showRekapPdfExistsConfirm(res, onForceCreate) {
            const modal = document.getElementById('modal-confirm-regen-pdf');
            if (!modal) {
                if (confirm('File PDF laporan ini sudah ada di folder PDF. Tetap buat baru dan timpa file PDF lama?')) {
                    if (typeof onForceCreate === 'function') onForceCreate();
                }
                return;
            }

            const iconWrap = document.getElementById('regen-pdf-icon-wrap');
            const iconEl = document.getElementById('regen-pdf-icon');
            const titleEl = document.getElementById('regen-pdf-title');
            const docLabelEl = document.getElementById('regen-pdf-doc-label');
            const msgEl = document.getElementById('regen-pdf-message');
            const btnCancel = document.getElementById('btn-regen-pdf-cancel');
            const btnOpen = document.getElementById('btn-regen-pdf-open');
            const btnOpenLabel = document.getElementById('btn-regen-pdf-open-label');
            const btnProceed = document.getElementById('btn-regen-pdf-proceed');
            const btnProceedIcon = document.getElementById('btn-regen-pdf-proceed-icon');
            const btnProceedLabel = document.getElementById('btn-regen-pdf-proceed-label');

            if (iconWrap) iconWrap.className = 'w-10 h-10 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0';
            if (iconEl) iconEl.className = 'fa-solid fa-file-pdf text-lg text-amber-600';
            if (titleEl) titleEl.textContent = 'File PDF Laporan Sudah Ada';

            const fileLabel = res.existingFileName || ((res.filename || 'Laporan_Rekap') + '.pdf');
            const updatedInfo = res.existingUpdatedAt ? ` • Diperbarui: ${res.existingUpdatedAt}` : '';
            if (docLabelEl) docLabelEl.textContent = `${fileLabel}${updatedInfo}`;

            if (msgEl) {
                msgEl.textContent = 'File PDF laporan ini sudah tersedia di folder PDF Google Drive. Anda ingin membuka file PDF yang sudah ada, atau tetap membuat baru? Jika tetap membuat baru, file PDF lama akan dihapus/ditimpa dan digantikan dengan file PDF terbaru.';
            }

            if (btnOpen) {
                btnOpen.classList.remove('hidden');
                btnOpen.onclick = function () {
                    closeModal('modal-confirm-regen-pdf');
                    const existingUrl = res.pdfUrl || res.previewUrl || res.downloadUrl;
                    if (existingUrl) {
                        openPdfInNewTab(existingUrl);
                    } else {
                        showToast('Tautan file PDF lama tidak ditemukan.', 'warning');
                    }
                };
            }
            if (btnOpenLabel) btnOpenLabel.textContent = 'Buka PDF yang Ada';

            if (btnProceed) {
                btnProceed.className = 'px-4 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold shadow-sm inline-flex items-center gap-1.5 transition-colors';
                btnProceed.onclick = function () {
                    closeModal('modal-confirm-regen-pdf');
                    if (typeof onForceCreate === 'function') onForceCreate();
                };
            }
            if (btnProceedIcon) btnProceedIcon.className = 'fa-solid fa-rotate text-[10px]';
            if (btnProceedLabel) btnProceedLabel.textContent = 'Tetap Buat Baru (Timpa)';

            if (btnCancel) {
                btnCancel.onclick = function () {
                    closeModal('modal-confirm-regen-pdf');
                };
            }

            openModal('modal-confirm-regen-pdf');
        }

        function handleRekapTypeChange() {
            const type = document.getElementById('rekap-type')?.value || 'kegiatan';
            const colKeg = document.getElementById('col-filter-kegiatan');
            if (colKeg) {
                colKeg.classList.remove('hidden');
            }
            const wrapNonFisik = document.getElementById('wrap-fisik-show-nonfisik');
            if (wrapNonFisik) {
                wrapNonFisik.classList.toggle('hidden', type !== 'fisik');
            }
            if (type !== 'fisik') {
                closeQuickFisikPanel();
            }
            previewRekap();
        }

        function viewLaporanKegiatan(kegNama) {
            switchTab('rekap');
            const typeSel = document.getElementById('rekap-type');
            if (typeSel) typeSel.value = 'kegiatan';
            handleRekapTypeChange();
            const kegSel = document.getElementById('rekap-kegiatan');
            if (kegSel && kegNama) kegSel.value = kegNama;
            const allTimeCb = document.getElementById('rekap-all-time');
            if (allTimeCb) allTimeCb.checked = true;
            previewRekap();
        }

        function printLaporanPreview() {
            window.print();
        }

        function populateRekapTahunOptions() {
            const select = document.getElementById('rekap-tahun');
            if (!select) return;

            const activeYear = currentActiveYear || (currentUser ? currentUser.activeYear : null) || new Date().getFullYear();

            // Sesuai tahun yang dipilih saat login, hanya tampilkan tahun aktif tersebut
            select.innerHTML = `<option value="${activeYear}" selected>Tahun Anggaran ${activeYear}</option>`;
            select.value = activeYear;

            // Pastikan rentang tanggal rekap berada di dalam tahun yang dipilih saat login
            const startEl = document.getElementById('rekap-start-date');
            const endEl = document.getElementById('rekap-end-date');
            if (startEl && (!startEl.value || !startEl.value.startsWith(String(activeYear)))) {
                startEl.value = `${activeYear}-01-01`;
            }
            if (endEl && (!endEl.value || !endEl.value.startsWith(String(activeYear)))) {
                endEl.value = `${activeYear}-12-31`;
            }

            // Perbarui pilihan dropdown kegiatan rekap agar hanya memuat kegiatan tahun aktif
            updateRekapKegiatanOptions(activeYear);
        }

        function onRekapTahunChange() {
            const thn = document.getElementById('rekap-tahun')?.value || currentActiveYear;
            const startEl = document.getElementById('rekap-start-date');
            const endEl = document.getElementById('rekap-end-date');

            if (thn && thn !== 'all') {
                if (startEl && (!startEl.value || !startEl.value.startsWith(String(thn)))) {
                    startEl.value = `${thn}-01-01`;
                }
                if (endEl && (!endEl.value || !endEl.value.startsWith(String(thn)))) {
                    endEl.value = `${thn}-12-31`;
                }
                updateRekapKegiatanOptions(thn);
            }
            previewRekap();
        }

        function onRekapDateChange() {
            previewRekap();
        }

        function previewRekap() {
            const start = document.getElementById('rekap-start-date')?.value || '';
            const end = document.getElementById('rekap-end-date')?.value || '';
            const type = document.getElementById('rekap-type')?.value || 'kegiatan';
            const targetKegiatan = document.getElementById('rekap-kegiatan')?.value || '';
            const allTime = document.getElementById('rekap-all-time')?.checked ?? false;
            const selectedTahun = document.getElementById('rekap-tahun')?.value || 'all';

            const badge = document.getElementById('rekap-preview-badge');
            const containerKegiatan = document.getElementById('rekap-kegiatan-container');
            const containerFisik = document.getElementById('rekap-fisik-container');
            const wrapperTable = document.getElementById('rekap-table-wrapper');
            const thead = document.getElementById('rekap-preview-thead');
            const tbody = document.getElementById('rekap-preview-tbody');

            if (!containerKegiatan || !wrapperTable) return;

            // Reset semua kontainer agar jenis laporan tidak pernah tercampur
            containerKegiatan.innerHTML = '';
            if (containerFisik) {
                containerFisik.innerHTML = '';
                containerFisik.classList.add('hidden');
            }
            if (tbody) tbody.innerHTML = '';
            if (thead) thead.innerHTML = '';

            if (type === 'fisik') {
                containerKegiatan.classList.add('hidden');
                wrapperTable.classList.add('hidden');
                if (containerFisik) containerFisik.classList.remove('hidden');
                renderLaporanKegiatanFisik(containerFisik, badge, { start, end, targetKegiatan, allTime, selectedTahun });
                return;
            }

            if (type === 'kegiatan') {
                containerKegiatan.classList.remove('hidden');
                wrapperTable.classList.add('hidden');
                containerKegiatan.innerHTML = '';
                if (tbody) tbody.innerHTML = '';

                // Filter kegiatan target dan tahun anggaran
                let kegiatanList = (appState.kegiatan || []).slice();

                if (selectedTahun && selectedTahun !== 'all') {
                    // Wajib saring hanya kegiatan pada tahun anggaran yang dipilih
                    kegiatanList = kegiatanList.filter(k => String(k.tahun) === String(selectedTahun));
                } else if (!allTime && start) {
                    // Jika tidak all-time, otomatis batasi sesuai tahun tanggal mulai
                    const detectedYear = new Date(start).getFullYear();
                    if (!isNaN(detectedYear) && detectedYear > 2000) {
                        kegiatanList = kegiatanList.filter(k => !k.tahun || String(k.tahun) === String(detectedYear));
                    }
                }

                if (targetKegiatan) {
                    kegiatanList = kegiatanList.filter(k => k.nama === targetKegiatan || k.id === targetKegiatan);
                }

                if (kegiatanList.length === 0) {
                    containerKegiatan.innerHTML = `
                        <div class="p-8 text-center bg-slate-50 border border-slate-200 rounded-lg text-slate-400">
                            <i class="fa-solid fa-folder-open text-3xl mb-2 text-slate-300"></i>
                            <p class="text-xs font-semibold text-slate-600">Tidak ada data kegiatan pada Tahun Anggaran / filter yang dipilih.</p>
                        </div>
                    `;
                    if (badge) badge.textContent = '0 kegiatan';
                    return;
                }

                let totalFound = 0;
                let fullHtml = '';
                const chartConfigs = [];

                kegiatanList.forEach((keg, kegIdx) => {
                    const pel = appState.pelaksana.find(p => p.id === keg.pelaksanaId || p.nama === keg.pelaksanaId);
                    const pelaksanaName = pel ? pel.nama : (keg.pelaksana || '-');

                    // Filter Pengadaan Barang
                    let procList = (appState.procurements || []).filter(p => {
                        const matchKeg = p.kegiatanId === keg.id || p.kegiatan === keg.nama;
                        if (!matchKeg) return false;
                        if (allTime) return true;
                        const t = getRekapItemDate(p, 'barang');
                        return t >= start && t <= end;
                    });

                    // Filter SPJ Upah Pekerja
                    let workerList = (appState.workers || []).filter(w => {
                        const matchKeg = w.proyek === keg.nama || w.kegiatan === keg.nama || w.kegiatanId === keg.id;
                        if (!matchKeg) return false;
                        if (allTime) return true;
                        const t = getRekapItemDate(w, 'pekerja');
                        return t >= start && t <= end;
                    });

                    const pagu = Number(keg.pagu) || 0;
                    const totalBarang = procList.reduce((sum, p) => sum + (Number(p.total) || 0), 0);
                    const totalPekerja = workerList.reduce((sum, w) => sum + (Number(w.net) || Number(w.kotor) || 0), 0);
                    const totalRealisasi = totalBarang + totalPekerja;
                    const sisaAnggaran = pagu - totalRealisasi;

                    const persenRealisasi = pagu > 0 ? (totalRealisasi / pagu) * 100 : 0;
                    const persenBarang = pagu > 0 ? (totalBarang / pagu) * 100 : 0;
                    const persenPekerja = pagu > 0 ? (totalPekerja / pagu) * 100 : 0;
                    const persenSisa = pagu > 0 ? (sisaAnggaran / pagu) * 100 : 0;

                    let sisaColor = 'text-emerald-700';
                    let sisaStatusText = 'Sisa Anggaran Aman';
                    let sisaStatusColor = 'text-emerald-400';
                    if (sisaAnggaran < 0) {
                        sisaColor = 'text-rose-600 animate-pulse';
                        sisaStatusText = 'Defisit / Melampaui Pagu!';
                        sisaStatusColor = 'text-rose-400';
                    } else if (persenRealisasi >= 90) {
                        sisaColor = 'text-amber-600';
                        sisaStatusText = 'Pagu Hampir Terserap Penuh';
                        sisaStatusColor = 'text-amber-400';
                    }

                    // Perhitungan Kurva Realisasi per Tanggal & Bulan Transaksi
                    const bulanShort = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
                    const bulanLong = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
                    const dateMap = {};

                    procList.forEach(p => {
                        const t = getRekapItemDate(p, 'barang');
                        if (t && /^\d{4}-\d{2}-\d{2}/.test(t)) {
                            if (!dateMap[t]) dateMap[t] = { barang: 0, pekerja: 0 };
                            dateMap[t].barang += (Number(p.total) || 0);
                        }
                    });

                    workerList.forEach(w => {
                        const t = getRekapItemDate(w, 'pekerja');
                        if (t && /^\d{4}-\d{2}-\d{2}/.test(t)) {
                            if (!dateMap[t]) dateMap[t] = { barang: 0, pekerja: 0 };
                            dateMap[t].pekerja += (Number(w.net) || Number(w.kotor) || 0);
                        }
                    });

                    const sortedDates = Object.keys(dateMap).sort();

                    let timelineLabels = [];
                    let fullDates = [];
                    let timelinePercentKumulatif = [];
                    let timelineKumulatifRp = [];
                    let timelineDailyBarang = [];
                    let timelineDailyPekerja = [];
                    let timelineDailyTotal = [];
                    let timelineSisaRp = [];
                    let timelineEvents = [];

                    const actYear = keg.tahun || new Date().getFullYear();

                    if (sortedDates.length === 0) {
                        for (let m = 0; m < 12; m++) {
                            timelineLabels.push(`01 ${bulanShort[m]}`);
                            fullDates.push(`01 ${bulanLong[m]} ${actYear}`);
                            timelinePercentKumulatif.push(0);
                            timelineKumulatifRp.push(0);
                            timelineDailyBarang.push(0);
                            timelineDailyPekerja.push(0);
                            timelineDailyTotal.push(0);
                            timelineSisaRp.push(pagu);
                        }
                    } else {
                        const firstDate = sortedDates[0];
                        const startDateBaseline = `${actYear}-01-01`;

                        let runningSum = 0;
                        if (firstDate > startDateBaseline) {
                            timelineLabels.push(`01 Jan`);
                            fullDates.push(`01 Januari ${actYear} (Awal Tahun)`);
                            timelinePercentKumulatif.push(0);
                            timelineKumulatifRp.push(0);
                            timelineDailyBarang.push(0);
                            timelineDailyPekerja.push(0);
                            timelineDailyTotal.push(0);
                            timelineSisaRp.push(pagu);
                        }

                        sortedDates.forEach(dt => {
                            const dObj = new Date(dt + 'T00:00:00');
                            const day = String(dObj.getDate()).padStart(2, '0');
                            const mIdx = dObj.getMonth();
                            const shortLbl = `${day} ${bulanShort[mIdx]}`;
                            const longLbl = `${day} ${bulanLong[mIdx]} ${dObj.getFullYear()}`;

                            const bVal = dateMap[dt].barang || 0;
                            const pVal = dateMap[dt].pekerja || 0;
                            const dayTotal = bVal + pVal;
                            runningSum += dayTotal;

                            const pctKumulatif = pagu > 0 ? Number(((runningSum / pagu) * 100).toFixed(1)) : 0;
                            const sisaKini = pagu - runningSum;

                            timelineLabels.push(shortLbl);
                            fullDates.push(longLbl);
                            timelinePercentKumulatif.push(pctKumulatif);
                            timelineKumulatifRp.push(runningSum);
                            timelineDailyBarang.push(bVal);
                            timelineDailyPekerja.push(pVal);
                            timelineDailyTotal.push(dayTotal);
                            timelineSisaRp.push(sisaKini);

                            timelineEvents.push({
                                tgl: longLbl,
                                tglShort: shortLbl,
                                barang: bVal,
                                pekerja: pVal,
                                total: dayTotal,
                                kumulatif: runningSum,
                                persen: pctKumulatif,
                                sisa: sisaKini
                            });
                        });
                    }

                    // Baris Tabel Kronologis Progres per Tanggal
                    let timelineTableRowsHtml = '';
                    if (timelineEvents.length > 0) {
                        timelineTableRowsHtml = timelineEvents.map((ev, eIdx) => {
                            return `
                                <tr class="hover:bg-blue-50/50 transition-colors">
                                    <td class="p-2 text-center font-bold text-slate-400 border-b border-slate-100">${eIdx + 1}</td>
                                    <td class="p-2 font-bold text-slate-800 border-b border-slate-100 whitespace-nowrap">
                                        <i class="fa-regular fa-calendar-check text-blue-500 mr-1"></i>${ev.tgl}
                                    </td>
                                    <td class="p-2 text-right font-mono text-emerald-700 border-b border-slate-100">${formatRupiah(ev.barang)}</td>
                                    <td class="p-2 text-right font-mono text-amber-700 border-b border-slate-100">${formatRupiah(ev.pekerja)}</td>
                                    <td class="p-2 text-right font-mono font-bold text-slate-900 border-b border-slate-100">${formatRupiah(ev.total)}</td>
                                    <td class="p-2 text-center border-b border-slate-100">
                                        <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-blue-100 text-blue-800 border border-blue-200">
                                            <i class="fa-solid fa-arrow-trend-up text-[10px]"></i> ${ev.persen}%
                                        </span>
                                    </td>
                                    <td class="p-2 text-right font-mono font-semibold ${ev.sisa < 0 ? 'text-rose-600' : 'text-slate-600'} border-b border-slate-100">${formatRupiah(ev.sisa)}</td>
                                </tr>
                            `;
                        }).join('');
                    } else {
                        timelineTableRowsHtml = `
                            <tr>
                                <td colspan="7" class="p-4 text-center text-slate-400 italic bg-slate-50">
                                    Belum ada transaksi realisasi (SPJ pengadaan atau upah pekerja) pada kegiatan ini.
                                </td>
                            </tr>
                        `;
                    }

                    const chartCanvasId = 'chart-keg-' + (keg.id ? String(keg.id).replace(/[^a-zA-Z0-9_-]/g, '_') : kegIdx);
                    chartConfigs.push({
                        canvasId: chartCanvasId,
                        labels: timelineLabels,
                        fullDates: fullDates,
                        percentKumulatif: timelinePercentKumulatif,
                        cumulativeRp: timelineKumulatifRp,
                        dailyBarang: timelineDailyBarang,
                        dailyPekerja: timelineDailyPekerja,
                        dailyTotal: timelineDailyTotal,
                        sisaRp: timelineSisaRp,
                        pagu: pagu,
                        persenRealisasi: persenRealisasi
                    });

                    // Grouping belanja per supplier / toko
                    const supplierMap = {};
                    procList.forEach(p => {
                        const sName = (p.penyedia || 'Toko / Rekanan Tanpa Nama').trim();
                        if (!supplierMap[sName]) supplierMap[sName] = { count: 0, total: 0 };
                        supplierMap[sName].count += 1;
                        supplierMap[sName].total += (Number(p.total) || 0);
                    });

                    const supplierNames = Object.keys(supplierMap);
                    let supplierChipsHtml = '';
                    if (supplierNames.length > 0) {
                        supplierChipsHtml = `
                            <div class="p-2.5 bg-slate-50 border border-slate-200 rounded space-y-1.5">
                                <span class="text-[10px] font-bold text-slate-500 uppercase block tracking-wider">
                                    <i class="fa-solid fa-store mr-1 text-lte-green"></i>Distribusi Nilai Belanja Per Toko / Supplier:
                                </span>
                                <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
                                    ${supplierNames.map(s => `
                                        <div class="bg-white p-2 rounded border border-slate-200 shadow-2xs flex items-center justify-between">
                                            <div class="truncate mr-2">
                                                <span class="block text-[11px] font-bold text-slate-800 truncate" title="${s}">${s}</span>
                                                <span class="text-[9px] text-slate-400">${supplierMap[s].count} Berkas SPJ</span>
                                            </div>
                                            <span class="text-xs font-mono font-extrabold text-emerald-700">${formatRupiah(supplierMap[s].total)}</span>
                                        </div>
                                    `).join('')}
                                </div>
                            </div>
                        `;
                    } else {
                        supplierChipsHtml = `
                            <div class="p-2.5 bg-slate-50 border border-slate-200 rounded text-[11px] text-slate-400 italic">
                                Belum ada transaksi pengadaan barang/material di toko manapun pada kegiatan ini.
                            </div>
                        `;
                    }

                    // Baris Tabel Belanja Barang
                    let barangRowsHtml = '';
                    if (procList.length > 0) {
                        barangRowsHtml = procList.map((p, idx) => {
                            let itemsList = p.items;
                            if (typeof itemsList === 'string') {
                                try { itemsList = JSON.parse(itemsList); } catch (e) { itemsList = []; }
                            }
                            let itemsStr = Array.isArray(itemsList) && itemsList.length > 0
                                ? itemsList.map(it => `<span class="block text-[11px]">• ${it.nama || '-'} (${it.qty || 0} ${it.satuan || ''} @${formatRupiah(it.harga || 0)})</span>`).join('')
                                : (p.deskripsi || '-');

                            const tgl = getRekapItemDate(p, 'barang');

                            return `
                                <tr class="hover:bg-slate-50 transition-colors">
                                    <td class="p-2 border-b border-slate-100 text-center font-semibold text-slate-400">${idx + 1}</td>
                                    <td class="p-2 border-b border-slate-100 font-mono font-bold text-slate-800">${p.no || '-'}</td>
                                    <td class="p-2 border-b border-slate-100 text-center text-slate-600">${formatDateIndonesia(tgl)}</td>
                                    <td class="p-2 border-b border-slate-100 font-bold text-emerald-700">${p.penyedia || '-'}</td>
                                    <td class="p-2 border-b border-slate-100">${itemsStr}</td>
                                    <td class="p-2 border-b border-slate-100 text-right font-mono font-bold text-slate-800">${formatRupiah(p.total)}</td>
                                </tr>
                            `;
                        }).join('');
                    } else {
                        barangRowsHtml = `<tr><td colspan="6" class="p-4 text-center text-slate-400 italic bg-slate-50">Belum ada pengadaan barang tercatat.</td></tr>`;
                    }

                    // Baris Tabel Upah Pekerja
                    let pekerjaRowsHtml = '';
                    if (workerList.length > 0) {
                        pekerjaRowsHtml = workerList.map((w, idx) => {
                            let qtyVal = Number(w.qty) || 0;
                            if (!qtyVal && w.details) {
                                try {
                                    const parsed = typeof w.details === 'string' ? JSON.parse(w.details) : w.details;
                                    if (Array.isArray(parsed)) qtyVal = parsed.length;
                                } catch (e) { }
                            }
                            if (!qtyVal) qtyVal = 1;

                            let siklusText = '-';
                            if (w.siklus) {
                                siklusText = `${w.siklus} Siklus (${w.hari || (w.siklus * 7)} Hari)`;
                            } else if (w.hari) {
                                siklusText = `${w.hari} Hari`;
                            }

                            const tgl = getRekapItemDate(w, 'pekerja');

                            return `
                                <tr class="hover:bg-slate-50 transition-colors">
                                    <td class="p-2 border-b border-slate-100 text-center font-semibold text-slate-400">${idx + 1}</td>
                                    <td class="p-2 border-b border-slate-100 font-mono font-bold text-slate-800">${w.no || '-'}</td>
                                    <td class="p-2 border-b border-slate-100 text-center text-slate-600">${formatDateIndonesia(tgl)}</td>
                                    <td class="p-2 border-b border-slate-100 font-bold text-slate-700">${w.nama || '-'}</td>
                                    <td class="p-2 border-b border-slate-100 text-center font-semibold text-slate-700">${qtyVal} Orang</td>
                                    <td class="p-2 border-b border-slate-100 text-center text-slate-600">${siklusText}</td>
                                    <td class="p-2 border-b border-slate-100 text-right font-mono text-slate-600">${formatRupiah(w.kotor)}</td>
                                    <td class="p-2 border-b border-slate-100 text-right font-mono text-rose-600">${formatRupiah(w.pajakNilai)}</td>
                                    <td class="p-2 border-b border-slate-100 text-right font-mono font-bold text-amber-700">${formatRupiah(w.net)}</td>
                                </tr>
                            `;
                        }).join('');
                    } else {
                        pekerjaRowsHtml = `<tr><td colspan="9" class="p-4 text-center text-slate-400 italic bg-white">Belum ada pembayaran upah pekerja tercatat.</td></tr>`;
                    }

                    fullHtml += `
                        <div class="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden print-kegiatan-card">
                            <!-- Header Profil Kegiatan -->
                            <div class="bg-gradient-to-r from-slate-900 to-slate-800 text-white p-4">
                                <div class="flex flex-col md:flex-row md:items-center justify-between gap-2">
                                    <div>
                                        <span class="inline-block px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-mono font-bold mb-1 border border-emerald-500/30">
                                            KODE: ${keg.kode || '-'} • TA ${keg.tahun || new Date().getFullYear()}
                                        </span>
                                        <h3 class="text-base font-extrabold text-white tracking-wide">${keg.nama}</h3>
                                        <p class="text-xs text-slate-300 mt-0.5 flex items-center gap-3 flex-wrap">
                                            <span><i class="fa-solid fa-coins text-amber-400 mr-1"></i>Sumber: <strong>${keg.sumber || 'APBDes'}</strong></span>
                                            <span><i class="fa-solid fa-user-tie text-blue-400 mr-1"></i>PKA: <strong>${pelaksanaName}</strong></span>
                                            ${keg.lokasi ? `<span><i class="fa-solid fa-location-dot text-rose-400 mr-1"></i>Lokasi: <strong>${keg.lokasi}</strong></span>` : ''}
                                        </p>
                                    </div>
                                    <div class="text-left md:text-right bg-slate-800/80 p-2.5 rounded border border-slate-700 min-w-[200px]">
                                        <span class="text-[10px] uppercase text-slate-400 block font-bold">Pagu Anggaran Kegiatan</span>
                                        <span class="text-lg font-black text-emerald-400 font-mono">${formatRupiah(pagu)}</span>
                                    </div>
                                </div>

                                <!-- 4 Grid Metrik Anggaran -->
                                <div class="grid grid-cols-2 md:grid-cols-4 gap-2.5 mt-3 pt-3 border-t border-slate-700/60 text-xs">
                                    <div class="bg-slate-800/60 p-2 rounded border border-slate-700/40">
                                        <span class="text-[10px] text-slate-400 block font-semibold">1. Belanja Barang/Material</span>
                                        <span class="text-sm font-bold text-white font-mono block mt-0.5">${formatRupiah(totalBarang)}</span>
                                        <span class="text-[10px] text-teal-400 font-semibold">${persenBarang.toFixed(1)}% pagu (${procList.length} SPJ)</span>
                                    </div>
                                    <div class="bg-slate-800/60 p-2 rounded border border-slate-700/40">
                                        <span class="text-[10px] text-slate-400 block font-semibold">2. Upah Pekerja Lapangan</span>
                                        <span class="text-sm font-bold text-white font-mono block mt-0.5">${formatRupiah(totalPekerja)}</span>
                                        <span class="text-[10px] text-amber-400 font-semibold">${persenPekerja.toFixed(1)}% pagu (${workerList.length} SPJ)</span>
                                    </div>
                                    <div class="bg-slate-800/60 p-2 rounded border border-slate-700/40">
                                        <span class="text-[10px] text-slate-400 block font-semibold">Total Realisasi Belanja</span>
                                        <span class="text-sm font-extrabold text-blue-300 font-mono block mt-0.5">${formatRupiah(totalRealisasi)}</span>
                                        <span class="text-[10px] text-blue-400 font-semibold">${persenRealisasi.toFixed(1)}% total penyerapan</span>
                                    </div>
                                    <div class="bg-slate-800/60 p-2 rounded border border-slate-700/40">
                                        <span class="text-[10px] text-slate-400 block font-semibold">Sisa Anggaran Kas</span>
                                        <span class="text-sm font-black ${sisaColor} font-mono block mt-0.5">${formatRupiah(sisaAnggaran)}</span>
                                        <span class="text-[10px] ${sisaStatusColor} font-bold">${sisaStatusText}</span>
                                    </div>
                                </div>
                            </div>

                            <!-- Kurva-S Progres Pekerjaan per Tanggal & Tabel Kronologis Transaksi -->
                            <div class="p-4 border-b border-slate-200 bg-slate-50/70 space-y-3">
                                <div class="flex items-center justify-between flex-wrap gap-2">
                                    <div>
                                        <h4 class="text-xs font-extrabold text-slate-800 uppercase tracking-wide flex items-center gap-1.5">
                                            <i class="fa-solid fa-chart-line text-blue-600"></i>
                                            Kurva-S & Progres Kumulatif Pekerjaan per Tanggal
                                        </h4>
                                        <p class="text-[10px] text-slate-500 mt-0.5">Pantauan persentase penyelesaian dan penyerapan anggaran secara kronologis per tanggal transaksi SPJ.</p>
                                    </div>
                                    <div class="flex items-center gap-2 flex-wrap text-[10px]">
                                        <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-blue-50 text-blue-700 border border-blue-200 shadow-2xs font-bold">
                                            <i class="fa-solid fa-flag-checkered text-blue-600"></i> Progres: ${persenRealisasi.toFixed(1)}%
                                        </span>
                                        <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-2xs font-bold font-mono">
                                            <i class="fa-solid fa-coins text-emerald-600"></i> ${formatRupiah(totalRealisasi)} / ${formatRupiah(pagu)}
                                        </span>
                                    </div>
                                </div>
                                <div class="bg-white p-3 rounded-lg border border-slate-200 shadow-2xs relative" style="height: 230px;">
                                    <canvas id="${chartCanvasId}"></canvas>
                                </div>

                                <!-- Tabel Riwayat Progres Kronologis per Tanggal Transaksi -->
                                <div class="bg-white rounded-lg border border-slate-200 overflow-hidden shadow-2xs">
                                    <div class="px-3 py-2 bg-slate-100/70 border-b border-slate-200 flex items-center justify-between">
                                        <span class="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                                            <i class="fa-solid fa-timeline text-blue-600"></i>
                                            Tabel Rincian Progres per Tanggal Transaksi
                                        </span>
                                        <span class="text-[10px] text-slate-500 font-medium">Diurutkan kronologis tanggal SPJ</span>
                                    </div>
                                    <div class="overflow-x-auto custom-scrollbar max-h-56">
                                        <table class="w-full text-left text-xs border-collapse">
                                            <thead class="bg-slate-50 text-[10px] text-slate-600 uppercase font-extrabold border-b border-slate-200 sticky top-0 z-10 shadow-2xs">
                                                <tr>
                                                    <th class="p-2 text-center w-8">No</th>
                                                    <th class="p-2">Tanggal Transaksi</th>
                                                    <th class="p-2 text-right">Barang/Material</th>
                                                    <th class="p-2 text-right">Upah Pekerja</th>
                                                    <th class="p-2 text-right">Total Transaksi</th>
                                                    <th class="p-2 text-center">Progres (%)</th>
                                                    <th class="p-2 text-right">Sisa Anggaran</th>
                                                </tr>
                                            </thead>
                                            <tbody class="divide-y divide-slate-100 text-xs">
                                                ${timelineTableRowsHtml}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            </div>

                            <!-- Rincian Bagian A: Belanja Barang / Material per Toko -->
                            <div class="p-4 border-b border-slate-200 space-y-3">
                                <div class="flex items-center justify-between flex-wrap gap-2">
                                    <h4 class="text-xs font-extrabold text-slate-800 uppercase tracking-wide flex items-center gap-1.5">
                                        <span class="w-5 h-5 rounded-full bg-lte-green text-white flex items-center justify-center text-[10px] font-black">A</span>
                                        Rincian Belanja Pengadaan Barang / Material (Per Toko/Supplier)
                                    </h4>
                                    <span class="text-xs font-bold text-lte-green bg-green-50 px-2.5 py-0.5 rounded border border-green-200 font-mono">
                                        Subtotal Belanja Barang: ${formatRupiah(totalBarang)}
                                    </span>
                                </div>

                                <!-- Ringkasan Toko A, B, C, D (Chips per Supplier) -->
                                ${supplierChipsHtml}

                                <!-- Tabel Detail Belanja Barang -->
                                <div class="overflow-x-auto custom-scrollbar border border-slate-200 rounded">
                                    <table class="w-full text-left text-xs border-collapse">
                                        <thead class="bg-slate-50 text-[10px] text-slate-500 uppercase font-bold border-b border-slate-200">
                                            <tr>
                                                <th class="p-2 w-10 text-center">No</th>
                                                <th class="p-2">No. SPJ</th>
                                                <th class="p-2 text-center">Tanggal</th>
                                                <th class="p-2">Penyedia / Toko</th>
                                                <th class="p-2">Rincian Barang & Kuantitas</th>
                                                <th class="p-2 text-right">Nilai Belanja</th>
                                            </tr>
                                        </thead>
                                        <tbody class="divide-y divide-slate-100">
                                            ${barangRowsHtml}
                                        </tbody>
                                    </table>
                                </div>
                            </div>

                            <!-- Rincian Bagian B: Belanja Upah Tenaga Kerja -->
                            <div class="p-4 border-b border-slate-200 space-y-3 bg-slate-50/40">
                                <div class="flex items-center justify-between flex-wrap gap-2">
                                    <h4 class="text-xs font-extrabold text-slate-800 uppercase tracking-wide flex items-center gap-1.5">
                                        <span class="w-5 h-5 rounded-full bg-yellow-600 text-white flex items-center justify-center text-[10px] font-black">B</span>
                                        Rincian Belanja Upah Tenaga Kerja Lapangan (Swakelola)
                                    </h4>
                                    <span class="text-xs font-bold text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded border border-amber-200 font-mono">
                                        Subtotal Upah Pekerja: ${formatRupiah(totalPekerja)}
                                    </span>
                                </div>

                                <!-- Tabel Detail Belanja Upah -->
                                <div class="overflow-x-auto custom-scrollbar border border-slate-200 rounded bg-white">
                                    <table class="w-full text-left text-xs border-collapse">
                                        <thead class="bg-slate-50 text-[10px] text-slate-500 uppercase font-bold border-b border-slate-200">
                                            <tr>
                                                <th class="p-2 w-10 text-center">No</th>
                                                <th class="p-2">No. SPJ Upah</th>
                                                <th class="p-2 text-center">Tanggal Bayar</th>
                                                <th class="p-2">PKA Pelaksana</th>
                                                <th class="p-2 text-center">Jumlah Pekerja</th>
                                                <th class="p-2 text-center">Masa Kerja (Siklus/Hari)</th>
                                                <th class="p-2 text-right">Upah Kotor</th>
                                                <th class="p-2 text-right">Pot. PPh 21</th>
                                                <th class="p-2 text-right">Upah Bersih (Netto)</th>
                                            </tr>
                                        </thead>
                                        <tbody class="divide-y divide-slate-100">
                                            ${pekerjaRowsHtml}
                                        </tbody>
                                    </table>
                                </div>
                            </div>

                            <!-- Rincian Bagian C: Ringkasan Rekapitulasi Anggaran & Sisa -->
                            <div class="p-4 bg-slate-50 space-y-2">
                                <h4 class="text-xs font-extrabold text-slate-800 uppercase tracking-wide flex items-center gap-1.5">
                                    <span class="w-5 h-5 rounded-full bg-slate-800 text-white flex items-center justify-center text-[10px] font-black">C</span>
                                    Lembar Rekapitulasi & Pertanggungjawaban Sisa Anggaran
                                </h4>
                                <div class="overflow-x-auto custom-scrollbar border border-slate-200 rounded bg-white">
                                    <table class="w-full text-left text-xs border-collapse font-semibold">
                                        <tbody>
                                            <tr class="border-b border-slate-100">
                                                <td class="p-2.5 text-slate-600">Pagu Anggaran Kegiatan (APBDes)</td>
                                                <td class="p-2.5 text-right font-mono font-bold text-slate-800 text-sm">${formatRupiah(pagu)}</td>
                                                <td class="p-2.5 text-right font-mono text-slate-400 w-24">100.0%</td>
                                            </tr>
                                            <tr class="border-b border-slate-100">
                                                <td class="p-2.5 text-slate-600">(-) Total Realisasi Pengadaan Barang / Material (Toko/Supplier)</td>
                                                <td class="p-2.5 text-right font-mono font-bold text-emerald-700">${formatRupiah(totalBarang)}</td>
                                                <td class="p-2.5 text-right font-mono text-emerald-600 w-24">${persenBarang.toFixed(1)}%</td>
                                            </tr>
                                            <tr class="border-b border-slate-100">
                                                <td class="p-2.5 text-slate-600">(-) Total Realisasi Belanja Upah Tenaga Kerja Lapangan</td>
                                                <td class="p-2.5 text-right font-mono font-bold text-amber-700">${formatRupiah(totalPekerja)}</td>
                                                <td class="p-2.5 text-right font-mono text-amber-600 w-24">${persenPekerja.toFixed(1)}%</td>
                                            </tr>
                                            <tr class="border-b border-slate-200 bg-slate-50 font-extrabold">
                                                <td class="p-2.5 text-slate-900 uppercase">Total Seluruh Realisasi Pengeluaran (Barang + Upah)</td>
                                                <td class="p-2.5 text-right font-mono font-black text-blue-700 text-sm">${formatRupiah(totalRealisasi)}</td>
                                                <td class="p-2.5 text-right font-mono text-blue-700 w-24">${persenRealisasi.toFixed(1)}%</td>
                                            </tr>
                                            <tr class="bg-emerald-50/60 font-black text-sm">
                                                <td class="p-3 text-slate-900 uppercase flex items-center gap-1.5">
                                                    <i class="fa-solid fa-piggy-bank text-emerald-600 text-base"></i>
                                                    SISA ANGGARAN KAS KEGIATAN
                                                </td>
                                                <td class="p-3 text-right font-mono ${sisaColor} text-base">${formatRupiah(sisaAnggaran)}</td>
                                                <td class="p-3 text-right font-mono ${sisaColor} w-24">${persenSisa.toFixed(1)}%</td>
                                            </tr>
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </div>
                    `;
                    totalFound++;
                });

                containerKegiatan.innerHTML = fullHtml;
                if (badge) badge.textContent = `${totalFound} Kegiatan Ditampilkan`;

                // Inisialisasi Grafik Chart.js untuk setiap kegiatan yang ditampilkan
                window.rekapCharts = window.rekapCharts || {};
                chartConfigs.forEach(cfg => {
                    const canvas = document.getElementById(cfg.canvasId);
                    if (!canvas) return;

                    if (window.rekapCharts[cfg.canvasId]) {
                        try { window.rekapCharts[cfg.canvasId].destroy(); } catch (e) { }
                    }

                    const chartLabels = (cfg.labels && cfg.labels.length > 0) ? cfg.labels : ['Belum Ada Transaksi'];
                    const chartPercentData = (cfg.percentKumulatif && cfg.percentKumulatif.length > 0) ? cfg.percentKumulatif : [0];
                    const targetLineData = chartLabels.map(() => 100);

                    window.rekapCharts[cfg.canvasId] = new Chart(canvas, {
                        type: 'line',
                        data: {
                            labels: chartLabels,
                            datasets: [
                                {
                                    label: 'Progres Kumulatif (%)',
                                    data: chartPercentData,
                                    borderColor: '#1d4ed8',
                                    backgroundColor: 'rgba(29, 78, 216, 0.12)',
                                    fill: true,
                                    borderWidth: 3,
                                    pointBackgroundColor: '#1d4ed8',
                                    pointBorderColor: '#ffffff',
                                    pointBorderWidth: 2,
                                    pointRadius: 5,
                                    pointHoverRadius: 7,
                                    tension: 0.25,
                                    order: 1
                                },
                                {
                                    label: 'Target Pagu (100%)',
                                    data: targetLineData,
                                    borderColor: '#ef4444',
                                    borderDash: [6, 6],
                                    borderWidth: 1.5,
                                    pointRadius: 0,
                                    fill: false,
                                    order: 2
                                }
                            ]
                        },
                        options: {
                            responsive: true,
                            maintainAspectRatio: false,
                            interaction: {
                                mode: 'index',
                                intersect: false
                            },
                            plugins: {
                                legend: {
                                    display: true,
                                    position: 'top',
                                    labels: {
                                        boxWidth: 12,
                                        font: { size: 10, weight: 'bold' }
                                    }
                                },
                                tooltip: {
                                    backgroundColor: 'rgba(15, 23, 42, 0.95)',
                                    titleColor: '#ffffff',
                                    titleFont: { size: 12, weight: 'bold' },
                                    bodyColor: '#e2e8f0',
                                    bodyFont: { size: 11 },
                                    padding: 12,
                                    cornerRadius: 8,
                                    borderColor: '#3b82f6',
                                    borderWidth: 1,
                                    callbacks: {
                                        title: function (items) {
                                            if (!items || !items.length) return '';
                                            const idx = items[0].dataIndex;
                                            return `📅 Tanggal: ${cfg.fullDates && cfg.fullDates[idx] ? cfg.fullDates[idx] : items[0].label}`;
                                        },
                                        label: function (context) {
                                            const idx = context.dataIndex;
                                            if (context.datasetIndex === 1) {
                                                return ' 🎯 Target Anggaran Kegiatan: 100%';
                                            }
                                            const pct = cfg.percentKumulatif && cfg.percentKumulatif[idx] !== undefined ? cfg.percentKumulatif[idx] : context.parsed.y;
                                            const rpKum = cfg.cumulativeRp && cfg.cumulativeRp[idx] !== undefined ? cfg.cumulativeRp[idx] : 0;
                                            return ` 📈 Capaian Progres: ${pct}% (${formatRupiah(rpKum)})`;
                                        },
                                        afterBody: function (items) {
                                            if (!items || !items.length) return [];
                                            const idx = items[0].dataIndex;
                                            if (!cfg.dailyTotal || cfg.dailyTotal[idx] === undefined) return [];
                                            const dTot = cfg.dailyTotal[idx] || 0;
                                            const dBrg = cfg.dailyBarang[idx] || 0;
                                            const dPkr = cfg.dailyPekerja[idx] || 0;
                                            const sisa = cfg.sisaRp[idx] !== undefined ? cfg.sisaRp[idx] : 0;
                                            return [
                                                `--------------------------------------`,
                                                `💳 Transaksi Hari Ini: ${formatRupiah(dTot)}`,
                                                `   • Belanja Material: ${formatRupiah(dBrg)}`,
                                                `   • Upah Pekerja: ${formatRupiah(dPkr)}`,
                                                `💰 Sisa Anggaran: ${formatRupiah(sisa)}`
                                            ];
                                        }
                                    }
                                }
                            },
                            scales: {
                                x: {
                                    grid: {
                                        color: 'rgba(226, 232, 240, 0.6)'
                                    },
                                    ticks: {
                                        font: { size: 10, weight: '600' },
                                        color: '#475569'
                                    }
                                },
                                y: {
                                    min: 0,
                                    suggestedMax: 100,
                                    grid: {
                                        color: 'rgba(226, 232, 240, 0.6)'
                                    },
                                    ticks: {
                                        font: { size: 10, family: 'monospace', weight: 'bold' },
                                        color: '#1e293b',
                                        callback: function (val) {
                                            return val + '%';
                                        }
                                    }
                                }
                            }
                        }
                    });
                });

            } else {
                // Modul standar (Barang / Pekerja)
                containerKegiatan.classList.add('hidden');
                containerKegiatan.innerHTML = '';
                wrapperTable.classList.remove('hidden');
                if (tbody) tbody.innerHTML = '';

                const bannerTitle = document.getElementById('rekap-table-banner-title');
                const bannerSub = document.getElementById('rekap-table-banner-subtitle');
                const periodText = allTime
                    ? 'Periode: Seluruh Riwayat Transaksi (Akumulatif)'
                    : `Periode: ${start ? formatDateIndonesia(start) : '-'} s/d ${end ? formatDateIndonesia(end) : '-'}`;
                const kegText = targetKegiatan ? `Kegiatan: ${targetKegiatan}` : 'Semua Kegiatan';

                if (bannerSub) bannerSub.textContent = `${periodText}  •  ${kegText}`;

                if (type === 'barang') {
                    if (bannerTitle) bannerTitle.textContent = 'Laporan Rekapitulasi SPJ Pengadaan Barang / Material';
                    thead.innerHTML = `
                        <tr class="bg-slate-100 border-b border-slate-200 text-[10px] text-slate-500 uppercase font-bold">
                            <th class="p-2.5 w-12 text-center">No</th>
                            <th class="p-2.5">Nomor SPJ</th>
                            <th class="p-2.5 text-center">Tanggal</th>
                            <th class="p-2.5">Kegiatan Proyek</th>
                            <th class="p-2.5">Supplier / Penyedia</th>
                            <th class="p-2.5">Rincian Barang</th>
                            <th class="p-2.5 text-right">Total Belanja</th>
                        </tr>
                    `;

                    const filtered = (appState.procurements || []).filter(p => {
                        if (selectedTahun && selectedTahun !== 'all') {
                            const pKeg = appState.kegiatan.find(k => k.id === p.kegiatanId || k.nama === p.kegiatan);
                            if (pKeg && pKeg.tahun && String(pKeg.tahun) !== String(selectedTahun)) {
                                return false;
                            }
                            const t = getRekapItemDate(p, 'barang');
                            if (t && t.length >= 4 && t.substring(0, 4) !== String(selectedTahun) && (!pKeg || !pKeg.tahun)) {
                                return false;
                            }
                        }
                        if (targetKegiatan) {
                            const match = (p.kegiatan && p.kegiatan.trim().toLowerCase() === targetKegiatan.trim().toLowerCase()) ||
                                (p.kegiatanId && String(p.kegiatanId).trim() === targetKegiatan.trim());
                            if (!match) return false;
                        }
                        if (allTime) return true;
                        const t = getRekapItemDate(p, 'barang');
                        return (!start || t >= start) && (!end || t <= end);
                    });

                    const kegBadge = targetKegiatan ? ` [${targetKegiatan}]` : '';
                    if (badge) badge.textContent = `${filtered.length} Transaksi SPJ Barang${kegBadge}`;

                    if (filtered.length === 0) {
                        const emptyMsg = targetKegiatan
                            ? `Tidak ditemukan data SPJ Pengadaan Barang untuk kegiatan "${targetKegiatan}" pada filter yang ditentukan.`
                            : `Tidak ditemukan data SPJ Pengadaan Barang pada periode / filter yang ditentukan.`;
                        tbody.innerHTML = `<tr><td colspan="7" class="p-6 text-center text-slate-400 italic bg-slate-50">${emptyMsg}</td></tr>`;
                        return;
                    }

                    let totalSum = 0;
                    tbody.innerHTML = '';
                    filtered.forEach((p, idx) => {
                        totalSum += Number(p.total) || 0;
                        let itemsList = p.items;
                        if (typeof itemsList === 'string') {
                            try { itemsList = JSON.parse(itemsList); } catch (e) { itemsList = []; }
                        }
                        let itemsStr = Array.isArray(itemsList) && itemsList.length > 0
                            ? itemsList.map(it => `<span class="block text-[11px]">• ${it.nama || '-'} (${it.qty || 0} ${it.satuan || ''} @${formatRupiah(it.harga || 0)})</span>`).join('')
                            : '-';

                        const itemDate = getRekapItemDate(p, 'barang');

                        tbody.innerHTML += `
                            <tr class="hover:bg-slate-50 transition-colors">
                                <td class="p-2.5 border-b border-slate-100 text-center font-semibold text-slate-500">${idx + 1}</td>
                                <td class="p-2.5 border-b border-slate-100 font-mono font-bold text-slate-800">${p.no || '-'}</td>
                                <td class="p-2.5 border-b border-slate-100 text-center font-medium">${formatDateIndonesia(itemDate)}</td>
                                <td class="p-2.5 border-b border-slate-100 font-bold text-slate-700">${p.kegiatan || '-'}</td>
                                <td class="p-2.5 border-b border-slate-100 text-teal-700 font-bold">${p.penyedia || '-'}</td>
                                <td class="p-2.5 border-b border-slate-100">${itemsStr}</td>
                                <td class="p-2.5 border-b border-slate-100 text-right font-bold text-slate-800 font-mono">${formatRupiah(p.total)}</td>
                            </tr>
                        `;
                    });

                    tbody.innerHTML += `
                        <tr class="bg-slate-50 font-extrabold text-slate-800">
                            <td colspan="6" class="p-3 border-b border-slate-200 text-right uppercase text-[11px]">Total Keseluruhan</td>
                            <td class="p-3 border-b border-slate-200 text-right text-emerald-700 font-mono text-sm">${formatRupiah(totalSum)}</td>
                        </tr>
                    `;

                } else if (type === 'pekerja') {
                    if (bannerTitle) bannerTitle.textContent = 'Laporan Rekapitulasi SPJ Upah Pekerja Swakelola';
                    thead.innerHTML = `
                        <tr class="bg-slate-100 border-b border-slate-200 text-[10px] text-slate-500 uppercase font-bold">
                            <th class="p-2.5 w-12 text-center">No</th>
                            <th class="p-2.5">Nomor SPJ Upah</th>
                            <th class="p-2.5 text-center">Tanggal Bayar</th>
                            <th class="p-2.5">Kegiatan Proyek</th>
                            <th class="p-2.5">PKA Pelaksana</th>
                            <th class="p-2.5 text-center">Jml Pekerja</th>
                            <th class="p-2.5 text-center">Siklus / Hari</th>
                            <th class="p-2.5 text-right">Upah Kotor</th>
                            <th class="p-2.5 text-right">Pot. Pajak</th>
                            <th class="p-2.5 text-right">Upah Bersih</th>
                        </tr>
                    `;

                    const filtered = (appState.workers || []).filter(w => {
                        if (selectedTahun && selectedTahun !== 'all') {
                            const wKeg = appState.kegiatan.find(k => k.id === w.kegiatanId || k.nama === (w.proyek || w.kegiatan));
                            if (wKeg && wKeg.tahun && String(wKeg.tahun) !== String(selectedTahun)) {
                                return false;
                            }
                            const t = getRekapItemDate(w, 'pekerja');
                            if (t && t.length >= 4 && t.substring(0, 4) !== String(selectedTahun) && (!wKeg || !wKeg.tahun)) {
                                return false;
                            }
                        }
                        if (targetKegiatan) {
                            const wKeg = (w.proyek || w.kegiatan || '').trim().toLowerCase();
                            const match = wKeg === targetKegiatan.trim().toLowerCase() ||
                                (w.kegiatanId && String(w.kegiatanId).trim() === targetKegiatan.trim());
                            if (!match) return false;
                        }
                        if (allTime) return true;
                        const t = getRekapItemDate(w, 'pekerja');
                        return (!start || t >= start) && (!end || t <= end);
                    });

                    const kegBadge = targetKegiatan ? ` [${targetKegiatan}]` : '';
                    if (badge) badge.textContent = `${filtered.length} Transaksi SPJ Upah${kegBadge}`;

                    if (filtered.length === 0) {
                        const emptyMsg = targetKegiatan
                            ? `Tidak ditemukan data SPJ Upah Pekerja untuk kegiatan "${targetKegiatan}" pada filter yang ditentukan.`
                            : `Tidak ditemukan data SPJ Upah Pekerja pada periode / filter yang ditentukan.`;
                        tbody.innerHTML = `<tr><td colspan="10" class="p-6 text-center text-slate-400 italic bg-slate-50">${emptyMsg}</td></tr>`;
                        return;
                    }

                    let sumKotor = 0;
                    let sumPajak = 0;
                    let sumNet = 0;
                    tbody.innerHTML = '';
                    filtered.forEach((w, idx) => {
                        sumKotor += Number(w.kotor) || 0;
                        sumPajak += Number(w.pajakNilai) || 0;
                        sumNet += Number(w.net) || 0;

                        let qtyVal = Number(w.qty) || 0;
                        if (!qtyVal && w.details) {
                            try {
                                const parsed = typeof w.details === 'string' ? JSON.parse(w.details) : w.details;
                                if (Array.isArray(parsed)) qtyVal = parsed.length;
                            } catch (e) { }
                        }
                        if (!qtyVal) qtyVal = 1;

                        let siklusText = '-';
                        if (w.siklus) {
                            siklusText = `${w.siklus} Siklus (${w.hari || (w.siklus * 7)} Hari)`;
                        } else if (w.hari) {
                            siklusText = `${w.hari} Hari`;
                        }

                        const itemDate = getRekapItemDate(w, 'pekerja');

                        tbody.innerHTML += `
                            <tr class="hover:bg-slate-50 transition-colors">
                                <td class="p-2.5 border-b border-slate-100 text-center font-semibold text-slate-500">${idx + 1}</td>
                                <td class="p-2.5 border-b border-slate-100 font-mono font-bold text-slate-800">${w.no || '-'}</td>
                                <td class="p-2.5 border-b border-slate-100 text-center font-medium">${formatDateIndonesia(itemDate)}</td>
                                <td class="p-2.5 border-b border-slate-100 font-bold text-slate-700">${w.proyek || w.kegiatan || '-'}</td>
                                <td class="p-2.5 border-b border-slate-100 font-bold text-slate-700">${w.nama || '-'}</td>
                                <td class="p-2.5 border-b border-slate-100 text-center font-semibold text-slate-600">${qtyVal} Orang</td>
                                <td class="p-2.5 border-b border-slate-100 text-center font-semibold text-slate-600">${siklusText}</td>
                                <td class="p-2.5 border-b border-slate-100 text-right font-mono text-slate-700">${formatRupiah(w.kotor)}</td>
                                <td class="p-2.5 border-b border-slate-100 text-right text-rose-600 font-mono">${formatRupiah(w.pajakNilai)}</td>
                                <td class="p-2.5 border-b border-slate-100 text-right font-bold text-emerald-700 font-mono text-xs">${formatRupiah(w.net)}</td>
                            </tr>
                        `;
                    });

                    tbody.innerHTML += `
                        <tr class="bg-slate-50 font-extrabold text-slate-800">
                            <td colspan="7" class="p-3 border-b border-slate-200 text-right uppercase text-[11px]">Total Keseluruhan</td>
                            <td class="p-3 border-b border-slate-200 text-right font-mono text-slate-800">${formatRupiah(sumKotor)}</td>
                            <td class="p-3 border-b border-slate-200 text-right text-rose-600 font-mono">${formatRupiah(sumPajak)}</td>
                            <td class="p-3 border-b border-slate-200 text-right text-emerald-700 font-mono text-sm">${formatRupiah(sumNet)}</td>
                        </tr>
                    `;
                }
            }
        }

        // ==================== LAPORAN KEGIATAN FISIK & PKT + PANEL EDIT CEPAT ====================
        let lastFisikDisplayedIds = [];

        function computeFisikPktMetrics(keg, start, end, allTime) {
            const kegNama = (keg.nama || '').trim();
            const kegId = String(keg.id || '').trim();

            const procs = (appState.procurements || []).filter(p => {
                const matchKeg = (kegId && p.kegiatanId && String(p.kegiatanId).trim() === kegId) ||
                    ((p.kegiatan || '').trim().toLowerCase() === kegNama.toLowerCase());
                if (!matchKeg) return false;
                if (allTime) return true;
                const t = getRekapItemDate(p, 'barang');
                return (!start || t >= start) && (!end || t <= end);
            });
            const realMat = procs.reduce((s, p) => s + (Number(p.total) || 0), 0);

            const works = (appState.workers || []).filter(w => {
                const matchKeg = (w.proyek || w.kegiatan || '').trim().toLowerCase() === kegNama.toLowerCase();
                if (!matchKeg) return false;
                if (allTime) return true;
                const t = getRekapItemDate(w, 'pekerja');
                return (!start || t >= start) && (!end || t <= end);
            });

            let realHok = 0; // Menggunakan net sesuai ketentuan
            let tukangOH = 0;
            let pekerjaOH = 0;
            const uniqueWorkers = {};
            const activeDateSet = new Set();
            let fallbackDaysSum = 0;

            works.forEach((w, wIdx) => {
                realHok += (Number(w.net) || 0);
                let detailsList = w.details;
                if (typeof detailsList === 'string') {
                    try { detailsList = JSON.parse(detailsList); } catch (e) { detailsList = []; }
                }

                if (Array.isArray(detailsList) && detailsList.length > 0) {
                    const tglMulaiRaw = String(w.tglMulai || '').trim().substring(0, 10);
                    const startDt = /^\d{4}-\d{2}-\d{2}$/.test(tglMulaiRaw) ? new Date(tglMulaiRaw + 'T00:00:00') : null;
                    const activeDayIdxSet = new Set();

                    detailsList.forEach((pek, pIdx) => {
                        const roleCat = classifyWorkerRole(pek.role);
                        const oh = sumWorkerAttendance(pek.kehadiran, pek.hadir);
                        if (roleCat === 'tukang') tukangOH += oh;
                        else pekerjaOH += oh;

                        if (Array.isArray(pek.kehadiran)) {
                            pek.kehadiran.forEach((v, dIdx) => {
                                if (getAttendanceValue(v) > 0) {
                                    activeDayIdxSet.add(dIdx);
                                    if (startDt && !isNaN(startDt.getTime())) {
                                        const dt = new Date(startDt.getTime());
                                        dt.setDate(dt.getDate() + dIdx);
                                        const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
                                        activeDateSet.add(iso);
                                    }
                                }
                            });
                        }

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
                        fallbackDaysSum += (activeDayIdxSet.size || Number(w.hari) || 0);
                    }
                } else {
                    const qtyVal = Number(w.qty) || 0;
                    const hariVal = Number(w.hari) || 0;
                    pekerjaOH += qtyVal * hariVal;
                    fallbackDaysSum += hariVal;
                    for (let q = 0; q < qtyVal; q++) {
                        uniqueWorkers[`legacy_${wIdx}_${q}`] = { roleCat: 'pekerja', gender: 'laki-laki', vuln: '' };
                    }
                }
            });

            let jmlTukang = 0, jmlPekerja = 0, lk = 0, pr = 0, penganggur = 0, rtm = 0;
            Object.keys(uniqueWorkers).forEach(uk => {
                const u = uniqueWorkers[uk];
                if (u.roleCat === 'tukang') jmlTukang++;
                else jmlPekerja++;
                if (u.gender === 'perempuan' || u.gender === 'p') pr++;
                else if (u.gender === 'laki-laki' || u.gender === 'l') lk++;
                if (u.vuln.includes('penganggur')) penganggur++;
                if (u.vuln.includes('miskin') || u.vuln === 'rtm' || u.vuln.includes('rentan')) rtm++;
            });

            const pagu = Number(keg.pagu) || 0;
            const paguMat = (keg.paguMaterial !== '' && keg.paguMaterial !== undefined && keg.paguMaterial !== null) ? (Number(keg.paguMaterial) || 0) : 0;
            const paguHok = (keg.paguHok !== '' && keg.paguHok !== undefined && keg.paguHok !== null) ? (Number(keg.paguHok) || 0) : 0;
            const realBelanja = realMat + realHok;
            const sisa = pagu - realBelanja;
            const hokPct = realBelanja > 0 ? (realHok / realBelanja) * 100 : 0;
            const serapanPct = pagu > 0 ? (realBelanja / pagu) * 100 : 0;

            return {
                pagu, paguMat, paguHok,
                realBelanja, realMat, realHok, sisa,
                hokPct, serapanPct,
                tukangOH: Math.round(tukangOH * 100) / 100,
                pekerjaOH: Math.round(pekerjaOH * 100) / 100,
                jmlTukang, jmlPekerja,
                hariKerja: activeDateSet.size > 0 ? activeDateSet.size : fallbackDaysSum,
                lk, pr, penganggur, rtm
            };
        }

        function formatNumPlain(n) {
            return new Intl.NumberFormat('id-ID', { minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(Math.round(Number(n) || 0));
        }

        function formatDimDisplay(val) {
            if (val === '' || val === null || val === undefined || val === '-') return '-';
            const num = Number(val);
            if (isNaN(num)) return String(val);
            return new Intl.NumberFormat('id-ID', { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(num);
        }

        function renderLaporanKegiatanFisik(container, badge, opts) {
            if (!container) return;
            const { start, end, targetKegiatan, allTime, selectedTahun } = opts;
            const showNonFisik = document.getElementById('rekap-fisik-show-nonfisik')?.checked ?? false;
            const perms = getCurrentUserPermissions();
            const canEditFisik = (!currentUser || (perms.masterAllowed && perms.masterAllowed.includes('kegiatan'))) && !isActiveYearLocked();
            const activeEditId = document.getElementById('qf-keg-id')?.value || '';

            let kegiatanList = (appState.kegiatan || []).slice();
            if (selectedTahun && selectedTahun !== 'all') {
                kegiatanList = kegiatanList.filter(k => !k.tahun || String(k.tahun) === String(selectedTahun));
            } else if (!allTime && start) {
                const yr = new Date(start).getFullYear();
                if (!isNaN(yr) && yr > 2000) {
                    kegiatanList = kegiatanList.filter(k => !k.tahun || String(k.tahun) === String(yr));
                }
            }
            if (targetKegiatan) {
                kegiatanList = kegiatanList.filter(k => k.nama === targetKegiatan || k.id === targetKegiatan);
            }

            const hiddenNonFisikCount = kegiatanList.filter(k => String(k.isFisik || '').trim().toLowerCase() === 'tidak').length;
            if (!showNonFisik) {
                kegiatanList = kegiatanList.filter(k => String(k.isFisik || '').trim().toLowerCase() !== 'tidak');
            }

            lastFisikDisplayedIds = kegiatanList.map(k => k.id);

            if (badge) {
                const nfNote = (!showNonFisik && hiddenNonFisikCount > 0) ? ` (${hiddenNonFisikCount} non-fisik disembunyikan)` : '';
                badge.textContent = `${kegiatanList.length} Kegiatan Fisik${nfNote}`;
            }

            if (kegiatanList.length === 0) {
                container.innerHTML = `
                    <div class="p-8 text-center bg-slate-50 border border-slate-200 rounded-lg text-slate-400">
                        <i class="fa-solid fa-helmet-safety text-3xl mb-2 text-slate-300"></i>
                        <p class="text-xs font-semibold text-slate-600">Tidak ada data kegiatan fisik pada Tahun Anggaran / filter yang dipilih.</p>
                        ${hiddenNonFisikCount > 0 ? `<p class="text-[11px] text-amber-600 mt-1">Ada ${hiddenNonFisikCount} kegiatan berstatus Non-Fisik. Centang "Tampilkan juga kegiatan Non-Fisik" untuk melihatnya.</p>` : ''}
                    </div>
                `;
                return;
            }

            // Akumulasi total keseluruhan
            const tot = {
                pagu: 0, paguMat: 0, paguHok: 0,
                realBelanja: 0, realMat: 0, realHok: 0, sisa: 0,
                tukangOH: 0, pekerjaOH: 0, jmlTukang: 0, jmlPekerja: 0,
                hariKerja: 0, lk: 0, pr: 0, penganggur: 0, rtm: 0
            };

            let rowsHtml = '';
            kegiatanList.forEach((k, idx) => {
                const m = computeFisikPktMetrics(k, start, end, allTime);
                const isNonFisik = String(k.isFisik || '').trim().toLowerCase() === 'tidak';
                const isEditingRow = activeEditId && activeEditId === k.id;

                // Hanya hitung total dari kegiatan fisik (jika non-fisik sedang ditampilkan, tetap tampil tapi beri tanda jelas)
                if (!isNonFisik) {
                    tot.pagu += m.pagu;
                    tot.paguMat += m.paguMat;
                    tot.paguHok += m.paguHok;
                    tot.realBelanja += m.realBelanja;
                    tot.realMat += m.realMat;
                    tot.realHok += m.realHok;
                    tot.sisa += m.sisa;
                    tot.tukangOH += m.tukangOH;
                    tot.pekerjaOH += m.pekerjaOH;
                    tot.jmlTukang += m.jmlTukang;
                    tot.jmlPekerja += m.jmlPekerja;
                    tot.hariKerja += m.hariKerja;
                    tot.lk += m.lk;
                    tot.pr += m.pr;
                    tot.penganggur += m.penganggur;
                    tot.rtm += m.rtm;
                }

                const hokBadge = m.realBelanja > 0
                    ? `<span class="block text-[9px] font-bold ${m.hokPct >= 30 ? 'text-emerald-600' : 'text-amber-600'}">${m.hokPct.toFixed(1)}%</span>`
                    : '';
                const rowBg = isEditingRow
                    ? 'bg-teal-50/90 ring-1 ring-inset ring-teal-400'
                    : (isNonFisik ? 'bg-slate-100/80 opacity-75' : (idx % 2 === 1 ? 'bg-slate-50/60 hover:bg-blue-50/30' : 'bg-white hover:bg-blue-50/30'));
                const stickyBg = isEditingRow ? 'bg-teal-50' : (isNonFisik ? 'bg-slate-100' : (idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'));
                const safeId = String(k.id || '').replace(/'/g, "\\'");

                rowsHtml += `
                    <tr class="${rowBg} transition-colors text-[11px] border-b border-slate-200">
                        <td class="p-1.5 text-center font-mono font-bold text-slate-500 border-r border-slate-200 sticky left-0 ${stickyBg} z-10">${idx + 1}</td>
                        <td class="p-1.5 font-bold text-slate-800 border-r border-slate-200 min-w-[210px] max-w-[270px] sticky left-[34px] ${stickyBg} z-10">
                            <span class="block leading-snug">${k.nama || '-'}</span>
                            ${isNonFisik ? '<span class="inline-block mt-0.5 px-1.5 py-0.2 rounded bg-slate-200 text-slate-600 text-[9px] font-bold uppercase">Non-Fisik</span>' : ''}
                        </td>
                        <td class="p-1.5 text-center text-slate-600 border-r border-slate-200 whitespace-nowrap text-[10px]">${k.sumber || '-'}</td>
                        <td class="p-1.5 text-center font-semibold border-r border-slate-200 whitespace-nowrap ${k.lokasi ? 'text-slate-700' : 'text-slate-300 italic'}">${k.lokasi || 'Belum diisi'}</td>
                        <!-- Rencana -->
                        <td class="p-1.5 text-right font-mono font-bold text-slate-800 border-r border-slate-200 bg-blue-50/20 whitespace-nowrap">${formatNumPlain(m.pagu)}</td>
                        <td class="p-1.5 text-right font-mono text-slate-700 border-r border-slate-200 bg-blue-50/20 whitespace-nowrap">${m.paguMat > 0 ? formatNumPlain(m.paguMat) : '<span class="text-slate-300">-</span>'}</td>
                        <td class="p-1.5 text-right font-mono text-slate-700 border-r border-slate-200 bg-blue-50/20 whitespace-nowrap">${m.paguHok > 0 ? formatNumPlain(m.paguHok) : '<span class="text-slate-300">-</span>'}</td>
                        <td class="p-1.5 text-center font-mono text-slate-700 border-r border-slate-200 bg-blue-50/20">${formatDimDisplay(k.rencanaP)}</td>
                        <td class="p-1.5 text-center font-mono text-slate-700 border-r border-slate-200 bg-blue-50/20">${formatDimDisplay(k.rencanaL)}</td>
                        <td class="p-1.5 text-center font-mono text-slate-700 border-r border-slate-200 bg-blue-50/20">${formatDimDisplay(k.rencanaT)}</td>
                        <td class="p-1.5 text-center font-semibold text-slate-600 border-r border-slate-300 bg-blue-50/20">${k.rencanaUnit || '-'}</td>
                        <!-- Realisasi -->
                        <td class="p-1.5 text-right font-mono font-bold text-emerald-800 border-r border-slate-200 bg-emerald-50/20 whitespace-nowrap">${formatNumPlain(m.realBelanja)}</td>
                        <td class="p-1.5 text-right font-mono text-slate-700 border-r border-slate-200 bg-emerald-50/20 whitespace-nowrap">${formatNumPlain(m.realMat)}</td>
                        <td class="p-1.5 text-right font-mono text-slate-700 border-r border-slate-200 bg-emerald-50/20 whitespace-nowrap">${formatNumPlain(m.realHok)}${hokBadge}</td>
                        <td class="p-1.5 text-center font-mono font-semibold text-emerald-800 border-r border-slate-200 bg-emerald-50/20">${formatDimDisplay(k.realisasiP)}</td>
                        <td class="p-1.5 text-center font-mono font-semibold text-emerald-800 border-r border-slate-200 bg-emerald-50/20">${formatDimDisplay(k.realisasiL)}</td>
                        <td class="p-1.5 text-center font-mono font-semibold text-emerald-800 border-r border-slate-200 bg-emerald-50/20">${formatDimDisplay(k.realisasiT)}</td>
                        <td class="p-1.5 text-center font-semibold text-slate-600 border-r border-slate-300 bg-emerald-50/20">${k.realisasiUnit || k.rencanaUnit || '-'}</td>
                        <!-- Detail Realisasi PKT -->
                        <td class="p-1.5 text-center font-mono text-amber-900 border-r border-slate-200 bg-amber-50/20">${formatHokDisplay(m.tukangOH)}</td>
                        <td class="p-1.5 text-center font-mono text-amber-900 border-r border-slate-200 bg-amber-50/20">${formatHokDisplay(m.pekerjaOH)}</td>
                        <td class="p-1.5 text-center font-mono text-slate-700 border-r border-slate-200 bg-amber-50/20">${m.jmlTukang}</td>
                        <td class="p-1.5 text-center font-mono text-slate-700 border-r border-slate-200 bg-amber-50/20">${m.jmlPekerja}</td>
                        <td class="p-1.5 text-center font-mono text-slate-700 border-r border-slate-200 bg-amber-50/20">${m.hariKerja}</td>
                        <td class="p-1.5 text-center font-mono text-slate-700 border-r border-slate-200 bg-amber-50/20">${m.lk}</td>
                        <td class="p-1.5 text-center font-mono text-slate-700 border-r border-slate-200 bg-amber-50/20">${m.pr}</td>
                        <td class="p-1.5 text-center font-mono text-slate-700 border-r border-slate-200 bg-amber-50/20">${m.penganggur}</td>
                        <td class="p-1.5 text-center font-mono text-slate-700 border-r border-slate-300 bg-amber-50/20">${m.rtm}</td>
                        <!-- Sisa Anggaran -->
                        <td class="p-1.5 text-right font-mono font-extrabold border-r border-slate-200 whitespace-nowrap ${m.sisa < 0 ? 'text-rose-600 bg-rose-50/60' : 'text-slate-800'}">${formatNumPlain(m.sisa)}</td>
                        <!-- Aksi Edit Cepat -->
                        <td class="p-1.5 text-center no-print">
                            ${canEditFisik
                                ? `<button type="button" onclick="openQuickFisikPanel('${safeId}')" class="px-2 py-1 rounded text-[10px] font-bold transition-colors ${isEditingRow ? 'bg-teal-600 text-white' : 'bg-teal-50 hover:bg-teal-600 text-teal-700 hover:text-white border border-teal-200'}" title="Edit Cepat Lokasi, RAB & Volume Fisik"><i class="fa-solid fa-pen-to-square"></i></button>`
                                : '<span class="text-slate-300 text-[10px]">-</span>'}
                        </td>
                    </tr>
                `;
            });

            tot.tukangOH = Math.round(tot.tukangOH * 100) / 100;
            tot.pekerjaOH = Math.round(tot.pekerjaOH * 100) / 100;
            const totalSerapanPct = tot.pagu > 0 ? (tot.realBelanja / tot.pagu) * 100 : 0;
            const totalHokPct = tot.realBelanja > 0 ? (tot.realHok / tot.realBelanja) * 100 : 0;
            const totalSisaPct = tot.pagu > 0 ? (tot.sisa / tot.pagu) * 100 : 0;
            const totalOH = Math.round((tot.tukangOH + tot.pekerjaOH) * 100) / 100;
            const totalOrang = tot.jmlTukang + tot.jmlPekerja;
            const tahunLbl = (selectedTahun && selectedTahun !== 'all') ? `Tahun Anggaran ${selectedTahun}` : 'Semua Tahun Anggaran';
            const periodText = allTime
                ? 'Seluruh Riwayat Transaksi (Akumulatif)'
                : `${start ? formatDateIndonesia(start) : '-'} s/d ${end ? formatDateIndonesia(end) : '-'}`;

            container.innerHTML = `
                <!-- KPI Summary Cards -->
                <div class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5 no-print">
                    <div class="bg-white border border-slate-200 rounded-lg p-3 shadow-2xs">
                        <span class="block text-[9px] font-bold uppercase text-slate-400">Kegiatan Fisik</span>
                        <span class="text-lg font-black text-slate-800 font-mono">${kegiatanList.filter(k => String(k.isFisik || '').toLowerCase() !== 'tidak').length}</span>
                        <span class="block text-[10px] text-slate-500 mt-0.5">${tahunLbl}</span>
                    </div>
                    <div class="bg-white border border-blue-200 rounded-lg p-3 shadow-2xs">
                        <span class="block text-[9px] font-bold uppercase text-blue-600">Total Pagu Rencana</span>
                        <span class="text-sm font-black text-slate-800 font-mono block mt-1">${formatRupiah(tot.pagu)}</span>
                        <span class="block text-[10px] text-slate-500 mt-0.5">RAB Mat: ${formatNumPlain(tot.paguMat)}</span>
                    </div>
                    <div class="bg-white border border-emerald-200 rounded-lg p-3 shadow-2xs">
                        <span class="block text-[9px] font-bold uppercase text-emerald-600">Realisasi Belanja</span>
                        <span class="text-sm font-black text-emerald-700 font-mono block mt-1">${formatRupiah(tot.realBelanja)}</span>
                        <span class="block text-[10px] font-bold text-emerald-600 mt-0.5">Serapan: ${totalSerapanPct.toFixed(2)}%</span>
                    </div>
                    <div class="bg-white border border-slate-200 rounded-lg p-3 shadow-2xs">
                        <span class="block text-[9px] font-bold uppercase text-slate-500">Sisa Anggaran</span>
                        <span class="text-sm font-black ${tot.sisa < 0 ? 'text-rose-600' : 'text-slate-800'} font-mono block mt-1">${formatRupiah(tot.sisa)}</span>
                        <span class="block text-[10px] text-slate-500 mt-0.5">${totalSisaPct.toFixed(2)}% dari Pagu</span>
                    </div>
                    <div class="bg-white border ${totalHokPct >= 30 ? 'border-emerald-200' : 'border-amber-300'} rounded-lg p-3 shadow-2xs">
                        <span class="block text-[9px] font-bold uppercase text-amber-700">Porsi HOK PKT (Net)</span>
                        <span class="text-lg font-black ${totalHokPct >= 30 ? 'text-emerald-700' : 'text-amber-600'} font-mono">${totalHokPct.toFixed(2)}%</span>
                        <span class="block text-[10px] text-slate-500 mt-0.5">${formatRupiah(tot.realHok)}</span>
                    </div>
                    <div class="bg-white border border-amber-200 rounded-lg p-3 shadow-2xs">
                        <span class="block text-[9px] font-bold uppercase text-amber-700">Tenaga Kerja PKT</span>
                        <span class="text-sm font-black text-slate-800 font-mono block mt-1">${formatHokDisplay(totalOH)} OH</span>
                        <span class="block text-[10px] text-slate-500 mt-0.5">${totalOrang} Org (L:${tot.lk} P:${tot.pr} RTM:${tot.rtm})</span>
                    </div>
                </div>

                <!-- Tabel Utama Laporan Kegiatan Fisik & PKT -->
                <div class="border border-slate-300 rounded-lg bg-white overflow-hidden shadow-2xs">
                    <div class="p-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between flex-wrap gap-2">
                        <div>
                            <h3 class="text-xs sm:text-sm font-extrabold text-slate-800 uppercase tracking-wide">
                                Laporan Realisasi Kegiatan Fisik &amp; Padat Karya Tunai (PKT) — ${tahunLbl}
                            </h3>
                            <p class="text-[11px] text-slate-500 font-medium mt-0.5">
                                Periode: ${periodText}  •  Upah HOK memakai nilai bersih (Net)  •  ${canEditFisik ? 'Klik ikon pensil di kanan baris untuk Edit Cepat Lokasi, RAB & Volume Fisik' : 'Mode Baca'}
                            </p>
                        </div>
                    </div>

                    <div class="overflow-x-auto custom-scrollbar">
                        <table class="w-full text-left border-collapse fisik-print-table">
                            <thead>
                                <tr class="text-[10px] uppercase font-extrabold tracking-tight text-center">
                                    <th rowspan="2" class="p-1.5 w-[34px] bg-slate-800 text-white border border-slate-600 sticky left-0 z-20">No</th>
                                    <th rowspan="2" class="p-1.5 min-w-[210px] bg-slate-800 text-white border border-slate-600 sticky left-[34px] z-20">Nama Kegiatan</th>
                                    <th rowspan="2" class="p-1.5 bg-slate-800 text-white border border-slate-600 whitespace-nowrap">Sumber Dana</th>
                                    <th rowspan="2" class="p-1.5 bg-slate-800 text-white border border-slate-600 whitespace-nowrap">Lokasi</th>
                                    <th colspan="7" class="p-1.5 bg-blue-700 text-white border border-blue-500">Rencana (RAB)</th>
                                    <th colspan="7" class="p-1.5 bg-emerald-700 text-white border border-emerald-500">Realisasi</th>
                                    <th colspan="9" class="p-1.5 bg-amber-700 text-white border border-amber-500">Detail Realisasi PKT</th>
                                    <th rowspan="2" class="p-1.5 bg-slate-700 text-white border border-slate-600 whitespace-nowrap">Sisa Anggaran</th>
                                    <th rowspan="2" class="p-1.5 bg-slate-800 text-white border border-slate-600 no-print">Edit</th>
                                </tr>
                                <tr class="text-[9.5px] uppercase font-bold text-center">
                                    <th class="p-1.5 bg-blue-100 text-blue-900 border border-blue-200 whitespace-nowrap">Anggaran (Rp)</th>
                                    <th class="p-1.5 bg-blue-100 text-blue-900 border border-blue-200 whitespace-nowrap">Angg. Material</th>
                                    <th class="p-1.5 bg-blue-100 text-blue-900 border border-blue-200 whitespace-nowrap">Angg. HOK</th>
                                    <th class="p-1.5 bg-blue-100 text-blue-900 border border-blue-200">P</th>
                                    <th class="p-1.5 bg-blue-100 text-blue-900 border border-blue-200">L</th>
                                    <th class="p-1.5 bg-blue-100 text-blue-900 border border-blue-200">T</th>
                                    <th class="p-1.5 bg-blue-100 text-blue-900 border border-slate-300">Unit</th>

                                    <th class="p-1.5 bg-emerald-100 text-emerald-900 border border-emerald-200 whitespace-nowrap">Belanja</th>
                                    <th class="p-1.5 bg-emerald-100 text-emerald-900 border border-emerald-200 whitespace-nowrap">Material</th>
                                    <th class="p-1.5 bg-emerald-100 text-emerald-900 border border-emerald-200 whitespace-nowrap">HOK</th>
                                    <th class="p-1.5 bg-emerald-100 text-emerald-900 border border-emerald-200">P</th>
                                    <th class="p-1.5 bg-emerald-100 text-emerald-900 border border-emerald-200">L</th>
                                    <th class="p-1.5 bg-emerald-100 text-emerald-900 border border-emerald-200">T</th>
                                    <th class="p-1.5 bg-emerald-100 text-emerald-900 border border-slate-300">Unit</th>

                                    <th class="p-1.5 bg-amber-100 text-amber-900 border border-amber-200 whitespace-nowrap">Tukang OH</th>
                                    <th class="p-1.5 bg-amber-100 text-amber-900 border border-amber-200 whitespace-nowrap">Pekerja OH</th>
                                    <th class="p-1.5 bg-amber-100 text-amber-900 border border-amber-200 whitespace-nowrap">Jml Tukang</th>
                                    <th class="p-1.5 bg-amber-100 text-amber-900 border border-amber-200 whitespace-nowrap">Jml Pekerja</th>
                                    <th class="p-1.5 bg-amber-100 text-amber-900 border border-amber-200 whitespace-nowrap">Hari Kerja</th>
                                    <th class="p-1.5 bg-amber-100 text-amber-900 border border-amber-200">LK</th>
                                    <th class="p-1.5 bg-amber-100 text-amber-900 border border-amber-200">Pr</th>
                                    <th class="p-1.5 bg-amber-100 text-amber-900 border border-amber-200">Penganggur</th>
                                    <th class="p-1.5 bg-amber-100 text-amber-900 border border-slate-300">RTM</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${rowsHtml}
                            </tbody>
                            <tfoot>
                                <tr class="bg-slate-200 text-slate-900 font-extrabold text-[11px] border-t-2 border-slate-400">
                                    <td colspan="4" class="p-2 text-right uppercase border-r border-slate-300 sticky left-0 bg-slate-200 z-10">Total Keseluruhan</td>
                                    <td class="p-2 text-right font-mono border-r border-slate-300 whitespace-nowrap">${formatNumPlain(tot.pagu)}</td>
                                    <td class="p-2 text-right font-mono border-r border-slate-300 whitespace-nowrap">${formatNumPlain(tot.paguMat)}</td>
                                    <td class="p-2 text-right font-mono border-r border-slate-300 whitespace-nowrap">${formatNumPlain(tot.paguHok)}</td>
                                    <td colspan="4" class="p-2 text-center text-[10px] text-slate-500 border-r border-slate-400">-</td>
                                    <td class="p-2 text-right font-mono text-emerald-900 border-r border-slate-300 whitespace-nowrap">${formatNumPlain(tot.realBelanja)}</td>
                                    <td class="p-2 text-right font-mono border-r border-slate-300 whitespace-nowrap">${formatNumPlain(tot.realMat)}</td>
                                    <td class="p-2 text-right font-mono border-r border-slate-300 whitespace-nowrap">${formatNumPlain(tot.realHok)}</td>
                                    <td colspan="4" class="p-2 text-center text-[10px] text-emerald-800 border-r border-slate-400">Serapan ${totalSerapanPct.toFixed(1)}%</td>
                                    <td class="p-2 text-center font-mono border-r border-slate-300">${formatHokDisplay(tot.tukangOH)}</td>
                                    <td class="p-2 text-center font-mono border-r border-slate-300">${formatHokDisplay(tot.pekerjaOH)}</td>
                                    <td class="p-2 text-center font-mono border-r border-slate-300">${tot.jmlTukang}</td>
                                    <td class="p-2 text-center font-mono border-r border-slate-300">${tot.jmlPekerja}</td>
                                    <td class="p-2 text-center font-mono border-r border-slate-300">${tot.hariKerja}</td>
                                    <td class="p-2 text-center font-mono border-r border-slate-300">${tot.lk}</td>
                                    <td class="p-2 text-center font-mono border-r border-slate-300">${tot.pr}</td>
                                    <td class="p-2 text-center font-mono border-r border-slate-300">${tot.penganggur}</td>
                                    <td class="p-2 text-center font-mono border-r border-slate-400">${tot.rtm}</td>
                                    <td class="p-2 text-right font-mono border-r border-slate-300 whitespace-nowrap ${tot.sisa < 0 ? 'text-rose-700' : 'text-slate-900'}">${formatNumPlain(tot.sisa)}</td>
                                    <td class="p-2 no-print"></td>
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                </div>
            `;
        }

        function openQuickFisikPanel(kegId) {
            const perms = getCurrentUserPermissions();
            if (currentUser && (!perms.masterAllowed || !perms.masterAllowed.includes('kegiatan'))) {
                showToast(`Peran ${perms.label} tidak memiliki hak mengubah data kegiatan.`, 'error');
                return;
            }
            if (isActiveYearLocked()) {
                showToast('Tahun Anggaran ' + currentActiveYear + ' sedang DIKUNCI. Tidak dapat mengubah data kegiatan.', 'warning');
                return;
            }

            const keg = (appState.kegiatan || []).find(k => k.id === kegId);
            if (!keg) return;

            // Update daftar saran lokasi dari seluruh kegiatan
            const dl = document.getElementById('qf-lokasi-list');
            if (dl) {
                const defaultLoks = ['Krajan 1', 'Krajan 2', 'Mojoroto'];
                const existingLoks = (appState.kegiatan || []).map(k => (k.lokasi || '').trim()).filter(Boolean);
                const allLoks = [...new Set([...defaultLoks, ...existingLoks])];
                dl.innerHTML = allLoks.map(l => `<option value="${l}"></option>`).join('');
            }

            document.getElementById('qf-keg-id').value = keg.id;
            document.getElementById('qf-pagu-val').value = Number(keg.pagu) || 0;
            document.getElementById('qf-kode-badge').textContent = keg.kode || 'KEG';
            document.getElementById('qf-nama-display').textContent = keg.nama || '-';
            document.getElementById('qf-pagu-display').textContent = formatRupiah(Number(keg.pagu) || 0);

            const isFisikVal = String(keg.isFisik || '').trim().toLowerCase() === 'tidak' ? 'Tidak' : 'Ya';
            document.getElementById('qf-is-fisik').value = isFisikVal;
            document.getElementById('qf-lokasi').value = keg.lokasi || '';
            document.getElementById('qf-pagu-material').value = (keg.paguMaterial !== '' && keg.paguMaterial !== undefined && keg.paguMaterial !== null) ? keg.paguMaterial : '';
            document.getElementById('qf-pagu-hok').value = (keg.paguHok !== '' && keg.paguHok !== undefined && keg.paguHok !== null) ? keg.paguHok : '';
            document.getElementById('qf-rencana-p').value = (keg.rencanaP !== '' && keg.rencanaP !== undefined && keg.rencanaP !== null) ? keg.rencanaP : '';
            document.getElementById('qf-rencana-l').value = (keg.rencanaL !== '' && keg.rencanaL !== undefined && keg.rencanaL !== null) ? keg.rencanaL : '';
            document.getElementById('qf-rencana-t').value = (keg.rencanaT !== '' && keg.rencanaT !== undefined && keg.rencanaT !== null) ? keg.rencanaT : '';
            document.getElementById('qf-rencana-unit').value = keg.rencanaUnit || 'M';
            document.getElementById('qf-realisasi-p').value = (keg.realisasiP !== '' && keg.realisasiP !== undefined && keg.realisasiP !== null) ? keg.realisasiP : '';
            document.getElementById('qf-realisasi-l').value = (keg.realisasiL !== '' && keg.realisasiL !== undefined && keg.realisasiL !== null) ? keg.realisasiL : '';
            document.getElementById('qf-realisasi-t').value = (keg.realisasiT !== '' && keg.realisasiT !== undefined && keg.realisasiT !== null) ? keg.realisasiT : '';
            document.getElementById('qf-realisasi-unit').value = keg.realisasiUnit || keg.rencanaUnit || 'M';

            // Sembunyikan tombol "Simpan & Lanjut" jika ini baris terakhir
            const idxInList = lastFisikDisplayedIds.indexOf(keg.id);
            const btnNext = document.getElementById('btn-qf-save-next');
            if (btnNext) {
                btnNext.classList.toggle('hidden', idxInList === -1 || idxInList >= lastFisikDisplayedIds.length - 1);
            }

            updateQuickFisikRabIndicator();

            const panel = document.getElementById('panel-edit-cepat-fisik');
            if (panel) {
                panel.classList.remove('hidden');
                panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }
            previewRekap();
        }

        function closeQuickFisikPanel() {
            const panel = document.getElementById('panel-edit-cepat-fisik');
            const idEl = document.getElementById('qf-keg-id');
            const wasOpen = panel && !panel.classList.contains('hidden');
            if (idEl) idEl.value = '';
            if (panel) panel.classList.add('hidden');
            if (wasOpen && document.getElementById('rekap-type')?.value === 'fisik') {
                previewRekap();
            }
        }

        function onQuickFisikRabChange() {
            updateQuickFisikRabIndicator();
        }

        function calcQuickFisikAutoHok() {
            const pagu = Number(document.getElementById('qf-pagu-val')?.value) || 0;
            const mat = Number(document.getElementById('qf-pagu-material')?.value) || 0;
            const sisaHok = Math.max(0, pagu - mat);
            document.getElementById('qf-pagu-hok').value = sisaHok;
            updateQuickFisikRabIndicator();
        }

        function updateQuickFisikRabIndicator() {
            const pagu = Number(document.getElementById('qf-pagu-val')?.value) || 0;
            const matRaw = document.getElementById('qf-pagu-material')?.value;
            const hokRaw = document.getElementById('qf-pagu-hok')?.value;
            const mat = Number(matRaw) || 0;
            const hok = Number(hokRaw) || 0;
            const totalRab = mat + hok;
            const selisih = pagu - totalRab;
            const hokPct = pagu > 0 ? ((hok / pagu) * 100).toFixed(1) : '0.0';

            const statusEl = document.getElementById('qf-rab-status');
            if (!statusEl) return;

            if (matRaw === '' && hokRaw === '') {
                statusEl.className = 'text-[11px] font-semibold px-3 py-1.5 rounded border flex items-center justify-between flex-wrap gap-2 bg-white border-slate-200 text-slate-500';
                statusEl.innerHTML = `<span><i class="fa-solid fa-circle-info mr-1 text-blue-500"></i>Isi pecahan Anggaran Material &amp; HOK sesuai RAB (Pagu: ${formatRupiah(pagu)}).</span><span class="font-mono font-bold">Porsi HOK: 0.0%</span>`;
            } else if (Math.abs(selisih) < 1) {
                statusEl.className = 'text-[11px] font-bold px-3 py-1.5 rounded border flex items-center justify-between flex-wrap gap-2 bg-emerald-50 border-emerald-300 text-emerald-800';
                statusEl.innerHTML = `<span><i class="fa-solid fa-circle-check mr-1 text-emerald-600"></i>Rencana Material + HOK klop 100% dengan Pagu (${formatRupiah(pagu)}).</span><span class="font-mono font-extrabold ${Number(hokPct) >= 30 ? 'text-emerald-700' : 'text-amber-700'}">Rencana HOK: ${hokPct}% ${Number(hokPct) >= 30 ? '(≥30% PKT ✓)' : '(<30%)'}</span>`;
            } else {
                const labelSelisih = selisih > 0 ? `Kurang ${formatRupiah(selisih)} dari Pagu` : `Melebihi Pagu sebesar ${formatRupiah(Math.abs(selisih))}`;
                statusEl.className = 'text-[11px] font-bold px-3 py-1.5 rounded border flex items-center justify-between flex-wrap gap-2 bg-amber-50 border-amber-300 text-amber-800';
                statusEl.innerHTML = `<span><i class="fa-solid fa-triangle-exclamation mr-1 text-amber-600"></i>Material + HOK = ${formatRupiah(totalRab)} (${labelSelisih}).</span><span class="font-mono font-extrabold">Rencana HOK: ${hokPct}%</span>`;
            }
        }

        function copyRencanaToRealisasi() {
            document.getElementById('qf-realisasi-p').value = document.getElementById('qf-rencana-p').value;
            document.getElementById('qf-realisasi-l').value = document.getElementById('qf-rencana-l').value;
            document.getElementById('qf-realisasi-t').value = document.getElementById('qf-rencana-t').value;
            document.getElementById('qf-realisasi-unit').value = document.getElementById('qf-rencana-unit').value;
            showToast('Dimensi rencana berhasil disalin ke kolom realisasi.', 'success');
        }

        function saveQuickFisikEdit(advanceNext) {
            const kegId = document.getElementById('qf-keg-id')?.value;
            if (!kegId) return;
            const existing = (appState.kegiatan || []).find(k => k.id === kegId);
            if (!existing) return;

            const parseOptNum = (elId) => {
                const raw = (document.getElementById(elId)?.value || '').trim();
                if (raw === '') return '';
                const n = Number(raw);
                return isNaN(n) ? raw : n;
            };

            const updatedPayload = {
                id: existing.id,
                kode: existing.kode || '',
                nama: existing.nama || '',
                pagu: Number(existing.pagu) || 0,
                sumber: existing.sumber || '',
                pelaksanaId: existing.pelaksanaId || '',
                tahun: Number(existing.tahun) || currentActiveYear || new Date().getFullYear(),
                isFisik: document.getElementById('qf-is-fisik').value || 'Ya',
                lokasi: (document.getElementById('qf-lokasi').value || '').trim(),
                paguMaterial: parseOptNum('qf-pagu-material'),
                paguHok: parseOptNum('qf-pagu-hok'),
                rencanaP: parseOptNum('qf-rencana-p'),
                rencanaL: parseOptNum('qf-rencana-l'),
                rencanaT: parseOptNum('qf-rencana-t'),
                rencanaUnit: (document.getElementById('qf-rencana-unit').value || '').trim(),
                realisasiP: parseOptNum('qf-realisasi-p'),
                realisasiL: parseOptNum('qf-realisasi-l'),
                realisasiT: parseOptNum('qf-realisasi-t'),
                realisasiUnit: (document.getElementById('qf-realisasi-unit').value || '').trim()
            };

            const curIdx = lastFisikDisplayedIds.indexOf(kegId);
            const nextId = (advanceNext && curIdx !== -1 && curIdx < lastFisikDisplayedIds.length - 1)
                ? lastFisikDisplayedIds[curIdx + 1]
                : '';

            const userRole = currentUser ? (currentUser.role || '') : '';
            showLoading(true, 'Menyimpan Data Fisik & RAB ke Google Sheets...');
            google.script.run
                .withSuccessHandler(function (res) {
                    showLoading(false);
                    if (res && res.success === false) {
                        showToast(res.message || 'Gagal menyimpan data fisik.', 'error');
                        return;
                    }
                    // Perbarui state lokal secara instan agar tampilan langsung responsif
                    const localIdx = (appState.kegiatan || []).findIndex(k => k.id === kegId);
                    if (localIdx !== -1) {
                        appState.kegiatan[localIdx] = Object.assign({}, appState.kegiatan[localIdx], updatedPayload);
                    }
                    showToast(`Data fisik "${updatedPayload.nama}" berhasil disimpan!`, 'success');
                    if (nextId) {
                        openQuickFisikPanel(nextId);
                    } else {
                        closeQuickFisikPanel();
                        previewRekap();
                    }
                })
                .withFailureHandler(function (err) {
                    showLoading(false);
                    showToast('Gagal menyimpan data fisik: ' + err.toString(), 'error');
                })
                .saveItem('kegiatan', schemas.kegiatan, updatedPayload, userRole);
        }

        // Export helper calling GAS generateExcelRekap
        function exportRekap(format, forceOverwrite = false) {
            const perms = getCurrentUserPermissions();
            if (format === 'pdf' && currentUser && !perms.canCreatePdf) {
                showToast(`Peran ${perms.label} hanya memiliki hak melihat (read-only) dan tidak diizinkan membuat laporan PDF.`, 'error');
                return;
            }
            const start = document.getElementById('rekap-start-date')?.value || '';
            const end = document.getElementById('rekap-end-date')?.value || '';
            const type = document.getElementById('rekap-type')?.value || 'kegiatan';
            const filterKegiatan = document.getElementById('rekap-kegiatan')?.value || '';
            const allTime = document.getElementById('rekap-all-time')?.checked ?? false;

            if (!allTime && (!start || !end)) {
                showToast('Mohon tentukan rentang tanggal atau centang seluruh riwayat kegiatan!', 'error');
                return;
            }

            let count = 0;
            const selectedTahun = document.getElementById('rekap-tahun')?.value || currentActiveYear || 'all';
            if (type === 'kegiatan' || type === 'fisik') {
                let kegList = (appState.kegiatan || []);
                if (type === 'fisik') {
                    kegList = kegList.filter(k => String(k.isFisik || '').trim().toLowerCase() !== 'tidak');
                }
                if (selectedTahun && selectedTahun !== 'all') {
                    kegList = kegList.filter(k => !k.tahun || String(k.tahun) === String(selectedTahun));
                } else if (!allTime && start) {
                    const yr = new Date(start).getFullYear();
                    if (!isNaN(yr) && yr > 2000) {
                        kegList = kegList.filter(k => !k.tahun || String(k.tahun) === String(yr));
                    }
                }
                if (filterKegiatan) {
                    kegList = kegList.filter(k => k.nama === filterKegiatan || k.id === filterKegiatan);
                }
                count = kegList.length;
            } else if (type === 'barang') {
                count = (appState.procurements || []).filter(p => {
                    if (selectedTahun && selectedTahun !== 'all') {
                        const pKeg = appState.kegiatan.find(k => k.id === p.kegiatanId || k.nama === p.kegiatan);
                        if (pKeg && pKeg.tahun && String(pKeg.tahun) !== String(selectedTahun)) {
                            return false;
                        }
                        const t = getRekapItemDate(p, 'barang');
                        if (t && t.length >= 4 && t.substring(0, 4) !== String(selectedTahun) && (!pKeg || !pKeg.tahun)) {
                            return false;
                        }
                    }
                    if (filterKegiatan) {
                        const match = (p.kegiatan && p.kegiatan.trim().toLowerCase() === filterKegiatan.trim().toLowerCase()) ||
                            (p.kegiatanId && String(p.kegiatanId).trim() === filterKegiatan.trim());
                        if (!match) return false;
                    }
                    if (allTime) return true;
                    const t = getRekapItemDate(p, 'barang');
                    return (!start || t >= start) && (!end || t <= end);
                }).length;
            } else if (type === 'pekerja') {
                count = (appState.workers || []).filter(w => {
                    if (selectedTahun && selectedTahun !== 'all') {
                        const wKeg = appState.kegiatan.find(k => k.id === w.kegiatanId || k.nama === (w.proyek || w.kegiatan));
                        if (wKeg && wKeg.tahun && String(wKeg.tahun) !== String(selectedTahun)) {
                            return false;
                        }
                        const t = getRekapItemDate(w, 'pekerja');
                        if (t && t.length >= 4 && t.substring(0, 4) !== String(selectedTahun) && (!wKeg || !wKeg.tahun)) {
                            return false;
                        }
                    }
                    if (filterKegiatan) {
                        const wKeg = (w.proyek || w.kegiatan || '').trim().toLowerCase();
                        const match = wKeg === filterKegiatan.trim().toLowerCase() ||
                            (w.kegiatanId && String(w.kegiatanId).trim() === filterKegiatan.trim());
                        if (!match) return false;
                    }
                    if (allTime) return true;
                    const t = getRekapItemDate(w, 'pekerja');
                    return (!start || t >= start) && (!end || t <= end);
                }).length;
            }

            if (count === 0) {
                showToast('Tidak ada data pada periode / filter tersebut untuk diekspor!', 'error');
                return;
            }

            const typeLabel = type === 'fisik' ? 'Kegiatan Fisik & PKT' : (type === 'kegiatan' ? 'Realisasi Kegiatan' : type === 'barang' ? 'SPJ Barang' : 'SPJ Upah Pekerja');
            const loadingMsg = (format === 'pdf')
                ? (forceOverwrite
                    ? `Menghapus PDF lama & menyimpan Laporan ${typeLabel} (PDF) baru...`
                    : `Memeriksa & menyimpan Laporan ${typeLabel} ke folder PDF...`)
                : `Sedang membuat Laporan ${typeLabel} (${format.toUpperCase()})...`;
            showLoading(true, loadingMsg);

            // Siapkan tab baru sejak klik user agar tidak diblokir popup blocker browser
            let preOpenedTab = null;
            try {
                preOpenedTab = window.open('', '_blank');
                if (preOpenedTab && preOpenedTab.document) {
                    preOpenedTab.document.write(`<!DOCTYPE html><html><head><title>Menyiapkan Laporan...</title><style>body{font-family:Inter,system-ui,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;background:#f4f6f9;color:#1e293b}.box{text-align:center;background:#fff;padding:28px 36px;border-radius:8px;border:1px solid #e2e8f0;box-shadow:0 4px 16px rgba(15,23,42,.08)}.sp{width:34px;height:34px;border:3px solid #e2e8f0;border-top-color:#2c5bf2;border-radius:50%;animation:s .8s linear infinite;margin:0 auto 14px}@keyframes s{to{transform:rotate(360deg)}}</style></head><body><div class="box"><div class="sp"></div><div style="font-weight:700;font-size:14px">Menyiapkan Hasil Ekspor ${typeLabel}...</div><div style="font-size:12px;color:#64748b;margin-top:6px">Dokumen akan tampil otomatis di tab ini.</div></div></body></html>`);
                    preOpenedTab.document.close();
                }
            } catch (eWin) {
                preOpenedTab = null;
            }
            const closePreOpenedTab = function () {
                try { if (preOpenedTab && !preOpenedTab.closed) preOpenedTab.close(); } catch (e) {}
            };

            const userRole = currentUser ? (currentUser.role || '') : '';
            google.script.run
                .withSuccessHandler(function (res) {
                    showLoading(false);
                    if (res && res.success && res.alreadyExists) {
                        closePreOpenedTab();
                        showRekapPdfExistsConfirm(res, function () {
                            exportRekap('pdf', true);
                        });
                    } else if (res && res.success) {
                        handleRekapExportSuccess(res, format, type, preOpenedTab);
                    } else {
                        closePreOpenedTab();
                        showToast('Gagal membuat laporan: ' + (res ? res.message : 'Respon kosong'), 'error');
                    }
                })
                .withFailureHandler(function (err) {
                    showLoading(false);
                    closePreOpenedTab();
                    showToast('Terjadi kesalahan ekspor: ' + err.toString(), 'error');
                })
                .generateExcelRekap(start, end, type, format, filterKegiatan, allTime, selectedTahun, userRole, !!forceOverwrite);
        }

        function renderAll() {
            applyRolePermissions();
            renderMasterTables();
            updateFilterKegiatanOptions();
            renderLelang();
            renderSpjBarang();
            renderSpjPekerja();
            renderBast();
            updateDashboardStats();
            updateSidebarBadges();
            populateRekapTahunOptions();
            previewRekap();
            if (typeof renderBundelArsip === 'function') renderBundelArsip();

            // Jalankan Animated Number Counter pada sidebar & tab aktif
            scheduleCountUp(document.getElementById('sidebar'), { fromZero: true, duration: 750 });
            const activeTabEl = document.querySelector('.tab-content:not(.hidden)');
            if (activeTabEl) {
                scheduleCountUp(activeTabEl, { fromZero: true, duration: 800 });
            }
        }

        // Hubungkan fungsi render & perhitungan langsung ke Animated Number Counter
        function initGlobalCountUpHooks() {
            const bindAfter = function (fnName, getTarget, opts) {
                if (typeof window[fnName] !== 'function') return;
                const orig = window[fnName];
                window[fnName] = function () {
                    const res = orig.apply(this, arguments);
                    const target = typeof getTarget === 'function' ? getTarget() : document.getElementById(getTarget);
                    if (target) scheduleCountUp(target, opts);
                    return res;
                };
            };

            bindAfter('renderLelang', 'tab-lelang', { fromZero: true, duration: 700 });
            bindAfter('renderSpjBarang', 'tab-spj-barang', { fromZero: true, duration: 700 });
            bindAfter('renderSpjPekerja', 'tab-spj-pekerja', { fromZero: true, duration: 700 });
            bindAfter('renderBast', 'tab-bast', { fromZero: true, duration: 700 });
            bindAfter('previewRekap', 'tab-rekap', { fromZero: true, duration: 750 });
            bindAfter('renderMasterTables', 'tab-master', { fromZero: true, duration: 700 });
            bindAfter('updateDashboardStats', 'tab-dashboard', { fromZero: true, duration: 800 });
            bindAfter('updateSidebarBadges', 'sidebar', { fromZero: true, duration: 700 });

            // Efek odometer halus (rolling dari nilai sebelumnya) saat pengguna mengetik rincian di modal
            bindAfter('recalcAllSpjTotals', 'modal-spj-barang', { fromZero: false, duration: 320 });
            bindAfter('recalcAllSalaryCalculations', 'modal-spj-pekerja', { fromZero: false, duration: 320 });
            bindAfter('calculateSupplierTotalBid', 'modal-lelang', { fromZero: false, duration: 320 });
            bindAfter('onBastKegiatanChange', 'modal-bast', { fromZero: true, duration: 550 });
        }