        // ==================== BUNDEL ARSIP SPJ PER KEGIATAN (COVER + DAFTAR ISI + QR CODE PDF) ====================

        function _bundelNorm(str) {
            return String(str || '').trim().toLowerCase();
        }

        function _bundelEsc(str) {
            return String(str === null || str === undefined ? '' : str)
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;');
        }

        function populateBundelKegiatanDropdown() {
            const sel = document.getElementById('bundel-select-kegiatan');
            if (!sel) return;
            const prevVal = sel.value;
            const kegList = appState.kegiatan || [];

            if (kegList.length === 0) {
                sel.innerHTML = '<option value="">-- Belum ada data kegiatan pada Tahun Anggaran ini --</option>';
                return;
            }

            let html = '<option value="">-- Pilih Kegiatan Pembangunan --</option>';
            kegList.forEach((k, idx) => {
                const usage = (typeof getKegiatanBudgetUsage === 'function') ? getKegiatanBudgetUsage(k.id) : { percent: 0 };
                const kodeStr = k.kode ? `[${k.kode}] ` : '';
                const stNorm = String(k.statusPelaksanaan || 'aktif').trim().toLowerCase();
                const skippedStr = (stNorm === 'tidak dilaksanakan' || stNorm === 'tidak_dilaksanakan') ? ' (Tidak Dilaksanakan)' : '';
                html += `<option value="${_bundelEsc(k.id)}">${idx + 1}. ${_bundelEsc(kodeStr + (k.nama || 'Kegiatan') + skippedStr)} — Serapan ${Number(usage.percent || 0).toFixed(1)}%</option>`;
            });
            sel.innerHTML = html;

            if (prevVal && kegList.some(k => String(k.id) === String(prevVal))) {
                sel.value = prevVal;
            } else {
                // Otomatis pilih kegiatan pertama yang sudah memiliki dokumen/realisasi, atau kegiatan pertama
                const firstActive = kegList.find(k => {
                    const b = collectBundelData(k.id);
                    return b && b.docs.length > 0;
                }) || kegList[0];
                if (firstActive) sel.value = firstActive.id;
            }
        }

        function collectBundelData(kegiatanId) {
            const keg = (appState.kegiatan || []).find(k => String(k.id) === String(kegiatanId));
            if (!keg) return null;

            const kegNameNorm = _bundelNorm(keg.nama);
            const usage = (typeof getKegiatanBudgetUsage === 'function')
                ? getKegiatanBudgetUsage(keg.id)
                : { pagu: Number(keg.pagu) || 0, used: 0, remaining: Number(keg.pagu) || 0, percent: 0 };

            const pelaksanaObj = (appState.pelaksana || []).find(p => String(p.id) === String(keg.pelaksanaId));
            const kadesObj = (appState.pejabat || []).find(p => _bundelNorm(p.jabatan).includes('kepala desa')) || (appState.pejabat || [])[0] || null;

            const docs = [];

            // 1. Lelang TPK
            const matchedLelang = (appState.auctions || []).filter(a => _bundelNorm(a.nama) === kegNameNorm);
            matchedLelang.forEach(item => {
                const rawPdf = String(item.pdfUrl || '').trim();
                docs.push({
                    catOrder: 1,
                    catLabel: 'Lelang TPK',
                    catBadgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
                    printColor: '#dc2626',
                    type: 'lelang',
                    id: item.id,
                    no: item.no || item.noBa || '-',
                    subNo: item.noBa ? `BAHP: ${item.noBa}` : '',
                    tanggal: item.tanggal || item.tglSah || '',
                    uraian: `Pemenang: ${item.pemenang || '-'} (TPK: ${item.tpk || '-'})`,
                    nilai: Number(item.kontrak) || 0,
                    pdfUrl: rawPdf,
                    directUrl: rawPdf ? (typeof getDirectPdfUrl === 'function' ? getDirectPdfUrl(rawPdf) : rawPdf) : ''
                });
            });

            // 2. SPJ Pengadaan Barang
            const matchedBarang = (appState.procurements || []).filter(p =>
                String(p.kegiatanId || '') === String(keg.id) || _bundelNorm(p.kegiatan) === kegNameNorm
            );
            matchedBarang.forEach(item => {
                let itemsArr = item.items;
                if (typeof itemsArr === 'string') { try { itemsArr = JSON.parse(itemsArr); } catch (e) { itemsArr = []; } }
                const firstItem = Array.isArray(itemsArr) && itemsArr[0] ? itemsArr[0].nama : (item.nama || 'Pengadaan Barang');
                const extraCnt = Array.isArray(itemsArr) && itemsArr.length > 1 ? ` (+${itemsArr.length - 1} item)` : '';
                const rawPdf = String(item.pdfUrl || '').trim();
                docs.push({
                    catOrder: 2,
                    catLabel: 'SPJ Pengadaan',
                    catBadgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
                    printColor: '#2563eb',
                    type: 'spj_barang',
                    id: item.id,
                    no: item.no || '-',
                    subNo: item.penyedia ? `Penyedia: ${item.penyedia}` : '',
                    tanggal: item.tglCair || item.tanggal || item.tglPesan || '',
                    uraian: `${firstItem}${extraCnt}`,
                    nilai: Number(item.total) || 0,
                    pdfUrl: rawPdf,
                    directUrl: rawPdf ? (typeof getDirectPdfUrl === 'function' ? getDirectPdfUrl(rawPdf) : rawPdf) : ''
                });
            });

            // 3. SPJ Pekerja (Upah)
            const matchedPekerja = (appState.workers || []).filter(w =>
                _bundelNorm(w.proyek || w.kegiatan) === kegNameNorm
            );
            matchedPekerja.forEach(item => {
                const rawPdf = String(item.pdfUrl || '').trim();
                const siklus = item.siklus || item.cycles || 1;
                const hari = item.hari || (siklus * 7);
                docs.push({
                    catOrder: 3,
                    catLabel: 'SPJ Pekerja',
                    catBadgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                    printColor: '#16a34a',
                    type: 'spj_pekerja',
                    id: item.id,
                    no: item.no || '-',
                    subNo: item.nama ? `Pelaksana: ${item.nama}` : '',
                    tanggal: item.tglBayar || item.tglMulai || '',
                    uraian: `Upah Pekerja Swakelola (${siklus} Siklus / ${hari} Hari)`,
                    nilai: Number(item.kotor || item.net || item.totalUpah) || 0,
                    pdfUrl: rawPdf,
                    directUrl: rawPdf ? (typeof getDirectPdfUrl === 'function' ? getDirectPdfUrl(rawPdf) : rawPdf) : ''
                });
            });

            // 4. BAST Resmi
            const matchedBast = (appState.basts || []).filter(b =>
                String(b.kegiatanId || '') === String(keg.id) || _bundelNorm(b.kegiatan) === kegNameNorm
            );
            matchedBast.forEach(item => {
                const rawPdf = String(item.pdfUrl || '').trim();
                const jenisLabel = item.jenis === 'gabungan' ? 'Gabungan' : item.jenis === 'pekerja' ? 'Pekerja' : 'Barang';
                docs.push({
                    catOrder: 4,
                    catLabel: 'BAST Resmi',
                    catBadgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
                    printColor: '#d97706',
                    type: 'bast',
                    id: item.id,
                    no: item.no || '-',
                    subNo: `Jenis: BAST ${jenisLabel}`,
                    tanggal: item.tanggal || '',
                    uraian: item.uraian || `${item.pihak1 || '-'} → ${item.pihak2 || '-'}`,
                    nilai: 0,
                    pdfUrl: rawPdf,
                    directUrl: rawPdf ? (typeof getDirectPdfUrl === 'function' ? getDirectPdfUrl(rawPdf) : rawPdf) : ''
                });
            });

            const pdfReadyDocs = docs.filter(d => d.directUrl !== '');

            return {
                keg,
                usage,
                pelaksana: pelaksanaObj,
                kades: kadesObj,
                counts: {
                    lelang: matchedLelang.length,
                    barang: matchedBarang.length,
                    pekerja: matchedPekerja.length,
                    bast: matchedBast.length
                },
                docs,
                pdfReadyDocs
            };
        }

        function _extractDriveFileId(url) {
            const s = String(url || '').trim();
            if (!s) return '';
            const m1 = s.match(/\/d\/([a-zA-Z0-9_-]{15,80})/);
            if (m1 && m1[1]) return m1[1];
            const m2 = s.match(/[?&]id=([a-zA-Z0-9_-]{15,80})/);
            if (m2 && m2[1]) return m2[1];
            return '';
        }

        function buildSalinanQrUrl(doc, keg) {
            const fileId = _extractDriveFileId(doc.pdfUrl || doc.directUrl);
            if (!fileId) return doc.directUrl || doc.pdfUrl || '';
            try {
                const u = new URL('./salinan.html', window.location.href);
                u.searchParams.set('id', fileId);
                if (doc.no) u.searchParams.set('no', doc.no);
                if (doc.catLabel) u.searchParams.set('cat', doc.catLabel);
                if (keg && keg.nama) u.searchParams.set('keg', keg.nama);
                return u.href;
            } catch (e) {
                return doc.directUrl || doc.pdfUrl || '';
            }
        }

        function generateQrDataUrl(text, size) {
            const qrSize = size || 132;
            if (typeof QRCode === 'undefined' || !text) return '';
            const temp = document.createElement('div');
            temp.style.position = 'fixed';
            temp.style.left = '-9999px';
            temp.style.top = '-9999px';
            document.body.appendChild(temp);
            let dataUrl = '';
            try {
                new QRCode(temp, {
                    text: text,
                    width: qrSize,
                    height: qrSize,
                    colorDark: '#0f172a',
                    colorLight: '#ffffff',
                    correctLevel: QRCode.CorrectLevel.M
                });
                const canvas = temp.querySelector('canvas');
                if (canvas) {
                    dataUrl = canvas.toDataURL('image/png');
                } else {
                    const img = temp.querySelector('img');
                    if (img && img.src) dataUrl = img.src;
                }
            } catch (e) {
                console.warn('QR generate error:', e);
            } finally {
                if (temp.parentNode) temp.parentNode.removeChild(temp);
            }
            return dataUrl;
        }

        function renderBundelArsip() {
            populateBundelKegiatanDropdown();
            const sel = document.getElementById('bundel-select-kegiatan');
            const summaryStrip = document.getElementById('bundel-summary-strip');
            const tbody = document.getElementById('bundel-doc-tbody');
            const docBadge = document.getElementById('bundel-doc-badge');
            const qrGrid = document.getElementById('bundel-qr-grid');
            const qrEmpty = document.getElementById('bundel-qr-empty');
            const qrBadge = document.getElementById('bundel-qr-badge');

            if (!sel || !tbody) return;
            const kegId = sel.value;
            const data = kegId ? collectBundelData(kegId) : null;

            if (!data) {
                if (summaryStrip) summaryStrip.classList.add('hidden');
                if (docBadge) docBadge.textContent = '0 Dokumen';
                if (qrBadge) qrBadge.textContent = '0 QR Aktif';
                tbody.innerHTML = `<tr><td colspan="6" class="p-8 text-center text-slate-400 italic">Pilih kegiatan di atas untuk menampilkan daftar isi dokumen SPJ dan QR Code PDF-nya.</td></tr>`;
                if (qrGrid) qrGrid.innerHTML = '';
                if (qrEmpty) qrEmpty.classList.remove('hidden');
                return;
            }

            if (summaryStrip) summaryStrip.classList.remove('hidden');

            // Update 4 Kartu Ringkasan
            const totalDocs = data.docs.length;
            const readyCount = data.pdfReadyDocs.length;
            const readyPct = totalDocs > 0 ? Math.round((readyCount / totalDocs) * 100) : 0;

            const elPagu = document.getElementById('bundel-stat-pagu');
            const elPka = document.getElementById('bundel-stat-pka');
            const elReal = document.getElementById('bundel-stat-realisasi');
            const elPersen = document.getElementById('bundel-stat-persen');
            const elDocs = document.getElementById('bundel-stat-docs');
            const elBreak = document.getElementById('bundel-stat-breakdown');
            const elPdf = document.getElementById('bundel-stat-pdf');
            const elPdfBar = document.getElementById('bundel-stat-pdf-bar');

            if (elPagu) elPagu.textContent = formatRupiah(data.usage.pagu);
            if (elPka) elPka.textContent = 'PKA: ' + (data.pelaksana ? data.pelaksana.nama : '-');
            if (elReal) elReal.textContent = formatRupiah(data.usage.used);
            if (elPersen) elPersen.textContent = `Serapan: ${Number(data.usage.percent || 0).toFixed(1)}% • Sisa: ${formatRupiah(data.usage.remaining)}`;
            if (elDocs) elDocs.textContent = `${totalDocs} Berkas`;
            if (elBreak) elBreak.textContent = `Lelang: ${data.counts.lelang} • Barang: ${data.counts.barang} • Upah: ${data.counts.pekerja} • BAST: ${data.counts.bast}`;
            if (elPdf) elPdf.textContent = `${readyCount} / ${totalDocs} Siap QR`;
            if (elPdfBar) elPdfBar.style.width = `${readyPct}%`;

            if (docBadge) docBadge.textContent = `${totalDocs} Dokumen`;
            if (qrBadge) qrBadge.textContent = `${readyCount} QR Aktif`;

            // Render Tabel Daftar Isi
            const perms = (typeof getCurrentUserPermissions === 'function') ? getCurrentUserPermissions() : { canCreatePdf: true };

            if (totalDocs === 0) {
                tbody.innerHTML = `<tr><td colspan="6" class="p-8 text-center text-slate-400 italic">Belum ada dokumen Lelang, SPJ Pengadaan, SPJ Pekerja, atau BAST yang tercatat untuk kegiatan ini.</td></tr>`;
            } else {
                tbody.innerHTML = data.docs.map((d, idx) => {
                    const tglFmt = d.tanggal ? formatDateIndonesia(d.tanggal) : '-';
                    const nilaiStr = d.nilai > 0 ? formatRupiah(d.nilai) : '<span class="text-slate-400">-</span>';
                    const safeUrl = _bundelEsc(d.directUrl);
                    const aksiHtml = d.directUrl
                        ? `<div class="flex items-center justify-center gap-1.5">
                               <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200"><i class="fa-solid fa-qrcode mr-1"></i>Siap</span>
                               <button type="button" onclick="openPdfInNewTab('${safeUrl}')" class="px-2 py-1 rounded text-[10.5px] font-bold bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 transition-colors" title="Buka PDF di Drive">
                                   <i class="fa-solid fa-arrow-up-right-from-square mr-1"></i>PDF
                               </button>
                           </div>`
                        : `<div class="flex items-center justify-center gap-1.5">
                               <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-500 border border-slate-200">Belum PDF</span>
                               ${perms.canCreatePdf ? `<button type="button" onclick="printCloudPDF('${d.type}', '${_bundelEsc(d.id)}')" class="px-2 py-1 rounded text-[10.5px] font-bold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 transition-colors" title="Buat PDF ke Drive sekarang"><i class="fa-solid fa-file-pdf mr-1"></i>Buat PDF</button>` : ''}
                           </div>`;

                    return `
                        <tr class="hover:bg-slate-50 transition-colors">
                            <td class="p-3 text-center font-mono font-bold text-slate-400">${idx + 1}</td>
                            <td class="p-3">
                                <span class="inline-block px-2 py-0.5 rounded text-[10px] font-bold border ${d.catBadgeClass}">${d.catLabel}</span>
                            </td>
                            <td class="p-3">
                                <span class="block font-bold text-slate-800 font-mono text-[11px]">${_bundelEsc(d.no)}</span>
                                <span class="block text-[10px] text-slate-400 mt-0.5">${tglFmt}${d.subNo ? ' • ' + _bundelEsc(d.subNo) : ''}</span>
                            </td>
                            <td class="p-3 text-slate-700 font-medium">${_bundelEsc(d.uraian)}</td>
                            <td class="p-3 text-right font-mono font-bold text-slate-800 whitespace-nowrap">${nilaiStr}</td>
                            <td class="p-3 text-center">${aksiHtml}</td>
                        </tr>
                    `;
                }).join('');
            }

            // Render Galeri QR Code
            if (!qrGrid || !qrEmpty) return;
            if (readyCount === 0) {
                qrGrid.innerHTML = '';
                qrEmpty.classList.remove('hidden');
                return;
            }
            qrEmpty.classList.add('hidden');
            qrGrid.innerHTML = data.pdfReadyDocs.map((d, idx) => {
                const qrTargetUrl = buildSalinanQrUrl(d, data.keg);
                const qrDataUrl = generateQrDataUrl(qrTargetUrl, 136);
                const tglFmt = d.tanggal ? formatDateIndonesia(d.tanggal) : '-';
                const safeOrigUrl = _bundelEsc(d.directUrl);
                const safeSalinanUrl = _bundelEsc(qrTargetUrl);
                return `
                    <div class="border border-slate-200 rounded-lg p-3.5 bg-white hover:border-blue-300 hover:shadow-sm transition-all flex items-start gap-3.5">
                        <div class="flex-shrink-0 p-1.5 bg-white border border-slate-200 rounded-md shadow-xs text-center">
                            ${qrDataUrl
                                ? `<img src="${qrDataUrl}" alt="QR ${_bundelEsc(d.no)}" class="w-[88px] h-[88px] block">`
                                : `<div class="w-[88px] h-[88px] flex items-center justify-center bg-slate-50 text-slate-300"><i class="fa-solid fa-qrcode text-2xl"></i></div>`}
                            <span class="block text-[8.5px] font-extrabold text-rose-600 tracking-wider mt-1 uppercase">Watermark Salinan</span>
                        </div>
                        <div class="min-w-0 flex-1">
                            <div class="flex items-center justify-between gap-1 mb-1">
                                <span class="px-1.5 py-0.5 rounded text-[9.5px] font-bold border ${d.catBadgeClass}">${d.catLabel}</span>
                                <span class="text-[10px] font-mono font-bold text-slate-400">#${idx + 1}</span>
                            </div>
                            <p class="font-bold text-slate-800 font-mono text-[11px] truncate" title="${_bundelEsc(d.no)}">${_bundelEsc(d.no)}</p>
                            <p class="text-[11px] text-slate-600 line-clamp-2 mt-0.5 leading-snug">${_bundelEsc(d.uraian)}</p>
                            <div class="flex items-center justify-between gap-2 mt-2 pt-1.5 border-t border-slate-100">
                                <span class="text-[10px] text-slate-400">${tglFmt}</span>
                                <div class="flex items-center gap-2">
                                    <button type="button" onclick="window.open('${safeSalinanUrl}', '_blank', 'noopener,noreferrer')" class="text-[10.5px] font-bold text-rose-600 hover:underline flex items-center gap-1" title="Uji buka tampilan QR (dengan watermark merah SALINAN)">
                                        Salinan <i class="fa-solid fa-stamp text-[9px]"></i>
                                    </button>
                                    <button type="button" onclick="openPdfInNewTab('${safeOrigUrl}')" class="text-[10.5px] font-bold text-[#2c5bf2] hover:underline flex items-center gap-1" title="Buka file asli di Drive">
                                        Asli <i class="fa-solid fa-arrow-up-right-from-square text-[9px]"></i>
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                `;
            }).join('');
        }

        function printBundelSpj(mode) {
            const sel = document.getElementById('bundel-select-kegiatan');
            const kegId = sel ? sel.value : '';
            const data = kegId ? collectBundelData(kegId) : null;
            if (!data) {
                showToast('Pilih kegiatan terlebih dahulu sebelum mencetak Bundel SPJ.', 'warning');
                return;
            }
            if (mode === 'qr' && data.pdfReadyDocs.length === 0) {
                showToast('Belum ada dokumen yang memiliki link PDF Drive pada kegiatan ini. Buat PDF dokumennya terlebih dahulu.', 'warning');
                return;
            }

            const win = window.open('', '_blank', 'width=980,height=780');
            if (!win) {
                showToast('Pop-up diblokir browser. Izinkan pop-up untuk mencetak Bundel SPJ.', 'warning');
                return;
            }

            const logoUrl = new URL('./img/logo-desa.png', window.location.href).href;
            const tahunAktif = (typeof currentActiveYear !== 'undefined' && currentActiveYear) ? currentActiveYear : new Date().getFullYear();
            const k = data.keg;
            const u = data.usage;
            const pkaName = data.pelaksana ? data.pelaksana.nama : '........................................';
            const pkaJab = data.pelaksana && data.pelaksana.jabatan ? data.pelaksana.jabatan : 'Pelaksana Kegiatan Anggaran (PKA)';
            const kadesName = data.kades ? data.kades.nama : '........................................';
            const todayStr = formatDateIndonesia(new Date().toISOString().slice(0, 10));

            // 1. Halaman Cover
            const coverHtml = `
                <div class="page cover-page">
                    <div class="cover-frame">
                        <div class="cover-top">
                            <img src="${logoUrl}" alt="Logo Desa" class="cover-logo">
                            <div class="cover-gov">PEMERINTAH DESA TEGALSARI</div>
                            <div class="cover-subgov">KECAMATAN TEGALSARI &bull; KABUPATEN BANYUWANGI</div>
                        </div>

                        <div class="cover-title-box">
                            <div class="cover-kicker">DOKUMEN ARSIP &amp; PERTANGGUNGJAWABAN</div>
                            <h1 class="cover-title">LAPORAN PERTANGGUNGJAWABAN (SPJ)<br>KEGIATAN PEMBANGUNAN DESA</h1>
                            <div class="cover-year-pill">TAHUN ANGGARAN ${tahunAktif}</div>
                        </div>

                        <table class="cover-meta-table">
                            <tr><td class="lbl">Nama Kegiatan</td><td class="sep">:</td><td class="val"><strong>${_bundelEsc(k.nama)}</strong></td></tr>
                            <tr><td class="lbl">Kode Kegiatan</td><td class="sep">:</td><td class="val">${_bundelEsc(k.kode || '-')}</td></tr>
                            <tr><td class="lbl">Sumber Dana</td><td class="sep">:</td><td class="val">${_bundelEsc(k.sumber || '-')}</td></tr>
                            <tr><td class="lbl">Lokasi / Wilayah</td><td class="sep">:</td><td class="val">${_bundelEsc(k.lokasi || 'Desa Tegalsari')}</td></tr>
                            <tr><td class="lbl">Pelaksana (PKA)</td><td class="sep">:</td><td class="val">${_bundelEsc(pkaName)}</td></tr>
                            <tr><td class="lbl">Pagu Anggaran</td><td class="sep">:</td><td class="val"><strong>${formatRupiah(u.pagu)}</strong></td></tr>
                            <tr><td class="lbl">Total Realisasi</td><td class="sep">:</td><td class="val"><strong>${formatRupiah(u.used)}</strong> (${Number(u.percent || 0).toFixed(1)}%)</td></tr>
                            <tr><td class="lbl">Sisa Anggaran</td><td class="sep">:</td><td class="val">${formatRupiah(u.remaining)}</td></tr>
                            <tr><td class="lbl">Kelengkapan Arsip</td><td class="sep">:</td><td class="val">${data.docs.length} Berkas Tercatat (${data.pdfReadyDocs.length} Arsip PDF Digital &amp; QR Code)</td></tr>
                        </table>

                        <div class="cover-footer">
                            <div class="cover-footer-line"></div>
                            <div class="cover-footer-main">SISTEM INFORMASI LAPORAN PERTANGGUNGJAWABAN (SI-LPJ DESA)</div>
                            <div class="cover-footer-sub">Dicetak pada ${todayStr}</div>
                        </div>
                    </div>
                </div>
            `;

            // 2. Halaman Daftar Isi
            const totalNilaiDocs = data.docs.reduce((sum, d) => sum + (Number(d.nilai) || 0), 0);
            const tocRows = data.docs.length === 0
                ? `<tr><td colspan="6" style="text-align:center;color:#64748b;padding:18px;font-style:italic;">Belum ada dokumen tercatat pada kegiatan ini.</td></tr>`
                : data.docs.map((d, idx) => `
                    <tr>
                        <td style="text-align:center;font-weight:700;">${idx + 1}</td>
                        <td><span class="cat-tag" style="border-color:${d.printColor};color:${d.printColor};">${_bundelEsc(d.catLabel)}</span></td>
                        <td style="font-family:monospace;font-weight:700;">${_bundelEsc(d.no)}</td>
                        <td>${_bundelEsc(d.uraian)}${d.subNo ? `<div style="font-size:8.5pt;color:#64748b;">${_bundelEsc(d.subNo)}</div>` : ''}</td>
                        <td style="white-space:nowrap;">${d.tanggal ? formatDateIndonesia(d.tanggal) : '-'}</td>
                        <td style="text-align:right;font-family:monospace;white-space:nowrap;">${d.nilai > 0 ? formatRupiah(d.nilai) : '-'}</td>
                        <td style="text-align:center;font-weight:700;color:${d.directUrl ? '#15803d' : '#94a3b8'};">${d.directUrl ? '&#10004; QR Siap' : 'Belum PDF'}</td>
                    </tr>
                `).join('');

            const tocHtml = `
                <div class="page">
                    <div class="sec-header">
                        <div class="sec-title">DAFTAR ISI &amp; KELENGKAPAN DOKUMEN SPJ</div>
                        <div class="sec-sub">${_bundelEsc(k.kode ? k.kode + ' — ' : '')}${_bundelEsc(k.nama)} (TA ${tahunAktif})</div>
                    </div>

                    <table class="toc-table">
                        <thead>
                            <tr>
                                <th style="width:28px;text-align:center;">No</th>
                                <th style="width:92px;">Kategori</th>
                                <th style="width:125px;">No. Dokumen</th>
                                <th>Uraian / Pihak Terkait</th>
                                <th style="width:88px;">Tanggal</th>
                                <th style="width:95px;text-align:right;">Nilai (Rp)</th>
                                <th style="width:68px;text-align:center;">Arsip PDF</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${tocRows}
                        </tbody>
                        <tfoot>
                            <tr>
                                <td colspan="5" style="text-align:right;font-weight:700;">TOTAL NILAI DOKUMEN TERCATAT</td>
                                <td style="text-align:right;font-family:monospace;font-weight:800;">${formatRupiah(totalNilaiDocs)}</td>
                                <td style="text-align:center;font-weight:700;">${data.pdfReadyDocs.length}/${data.docs.length}</td>
                            </tr>
                        </tfoot>
                    </table>

                    <div class="sign-grid">
                        <div class="sign-col">
                            <div>Mengetahui,</div>
                            <div style="font-weight:700;">Kepala Desa Tegalsari</div>
                            <div class="sign-space"></div>
                            <div class="sign-name">${_bundelEsc(kadesName)}</div>
                        </div>
                        <div class="sign-col">
                            <div>Tegalsari, ${todayStr}</div>
                            <div style="font-weight:700;">${_bundelEsc(pkaJab)}</div>
                            <div class="sign-space"></div>
                            <div class="sign-name">${_bundelEsc(pkaName)}</div>
                        </div>
                    </div>
                </div>
            `;

            // 3. Halaman Kumpulan QR Code Link PDF
            const missingDocs = data.docs.filter(d => !d.directUrl);
            const qrCardsHtml = data.pdfReadyDocs.length === 0
                ? `<div style="padding:28px;text-align:center;border:1.5px dashed #cbd5e1;border-radius:8px;color:#64748b;">Belum ada arsip PDF Google Drive yang terhubung untuk kegiatan ini.</div>`
                : `<div class="qr-grid">` + data.pdfReadyDocs.map((d, idx) => {
                    const qrSrc = generateQrDataUrl(buildSalinanQrUrl(d, k), 160);
                    return `
                        <div class="qr-card">
                            <div class="qr-card-left">
                                <img src="${qrSrc}" alt="QR ${_bundelEsc(d.no)}" class="qr-img">
                                <div class="qr-scan-hint">Pindai QR Salinan</div>
                            </div>
                            <div class="qr-card-right">
                                <div class="qr-card-head">
                                    <span class="cat-tag" style="border-color:${d.printColor};color:${d.printColor};">${_bundelEsc(d.catLabel)}</span>
                                    <span class="qr-idx">#${idx + 1}</span>
                                </div>
                                <div class="qr-no">${_bundelEsc(d.no)}</div>
                                <div class="qr-desc">${_bundelEsc(d.uraian)}</div>
                                <div class="qr-meta">
                                    <div>Tgl: ${d.tanggal ? formatDateIndonesia(d.tanggal) : '-'}</div>
                                    ${d.nilai > 0 ? `<div><strong>${formatRupiah(d.nilai)}</strong></div>` : ''}
                                </div>
                            </div>
                        </div>
                    `;
                }).join('') + `</div>`;

            const missingNoticeHtml = missingDocs.length > 0
                ? `<div class="missing-box">
                       <strong>Catatan:</strong> Terdapat ${missingDocs.length} dokumen yang belum dicetak ke PDF Google Drive (${missingDocs.map(m => _bundelEsc(m.catLabel + ' ' + m.no)).join(', ')}).
                   </div>`
                : '';

            const qrPageHtml = `
                <div class="page">
                    <div class="sec-header">
                        <div class="sec-title">LAMPIRAN KUMPULAN QR CODE ARSIP PDF DIGITAL</div>
                        <div class="sec-sub">${_bundelEsc(k.kode ? k.kode + ' — ' : '')}${_bundelEsc(k.nama)} (TA ${tahunAktif}) &bull; Pindai QR Code dengan kamera HP untuk membuka PDF asli di Google Drive</div>
                    </div>
                    ${qrCardsHtml}
                    ${missingNoticeHtml}
                </div>
            `;

            const bodyContent = mode === 'qr' ? qrPageHtml : (coverHtml + tocHtml + qrPageHtml);

            win.document.open();
            win.document.write(`<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8">
<title>Bundel SPJ - ${_bundelEsc(k.nama)} (TA ${tahunAktif})</title>
<style>
    @page { size: A4 portrait; margin: 12mm; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; background: #e2e8f0; font-size: 10pt; }
    .toolbar { position: sticky; top: 0; z-index: 99; background: #1e293b; color: #fff; padding: 10px 18px; display: flex; align-items: center; justify-content: space-between; font-size: 12px; }
    .toolbar button { border: none; border-radius: 6px; padding: 7px 14px; font-weight: 700; cursor: pointer; font-size: 12px; margin-left: 8px; }
    .btn-print { background: #2c5bf2; color: #fff; }
    .btn-close { background: #475569; color: #fff; }
    .page { width: 210mm; min-height: 272mm; margin: 14px auto; background: #fff; padding: 14mm; box-shadow: 0 6px 24px rgba(15,23,42,0.16); page-break-after: always; }
    .page:last-child { page-break-after: auto; }
    .cover-page { display: flex; flex-direction: column; }
    .cover-frame { flex: 1; border: 3px double #1e3a8a; padding: 16mm 14mm; display: flex; flex-direction: column; justify-content: space-between; }
    .cover-top { text-align: center; }
    .cover-logo { width: 78px; height: 78px; object-fit: contain; margin-bottom: 10px; }
    .cover-gov { font-size: 15pt; font-weight: 800; letter-spacing: 0.08em; color: #0f172a; }
    .cover-subgov { font-size: 9.5pt; font-weight: 600; letter-spacing: 0.12em; color: #475569; margin-top: 3px; }
    .cover-title-box { text-align: center; padding: 16px 0; border-top: 2px solid #2c5bf2; border-bottom: 2px solid #2c5bf2; margin: 18px 0; }
    .cover-kicker { font-size: 9pt; font-weight: 700; letter-spacing: 0.18em; color: #2c5bf2; margin-bottom: 8px; }
    .cover-title { font-size: 16pt; font-weight: 800; line-height: 1.35; margin: 0; color: #0f172a; }
    .cover-year-pill { display: inline-block; margin-top: 12px; padding: 5px 18px; border-radius: 99px; background: #2c5bf2; color: #fff; font-size: 10pt; font-weight: 800; letter-spacing: 0.08em; }
    .cover-meta-table { width: 100%; border-collapse: collapse; margin: 10px 0 18px 0; font-size: 10pt; }
    .cover-meta-table td { padding: 7px 6px; border-bottom: 1px dashed #cbd5e1; vertical-align: top; }
    .cover-meta-table td.lbl { width: 34%; font-weight: 700; color: #334155; }
    .cover-meta-table td.sep { width: 14px; text-align: center; }
    .cover-footer { text-align: center; }
    .cover-footer-line { height: 2px; background: #1e3a8a; width: 90px; margin: 0 auto 10px auto; }
    .cover-footer-main { font-size: 9.5pt; font-weight: 800; letter-spacing: 0.06em; color: #1e3a8a; }
    .cover-footer-sub { font-size: 8.5pt; color: #64748b; margin-top: 4px; }
    .sec-header { border-bottom: 2px solid #2c5bf2; padding-bottom: 8px; margin-bottom: 14px; }
    .sec-title { font-size: 12.5pt; font-weight: 800; color: #0f172a; letter-spacing: 0.03em; }
    .sec-sub { font-size: 9pt; color: #475569; margin-top: 3px; }
    .toc-table { width: 100%; border-collapse: collapse; font-size: 8.8pt; }
    .toc-table th, .toc-table td { border: 1px solid #cbd5e1; padding: 6px 7px; vertical-align: top; }
    .toc-table thead th { background: #f1f5f9; font-weight: 700; color: #1e293b; text-transform: uppercase; font-size: 8pt; }
    .toc-table tfoot td { background: #f8fafc; }
    .cat-tag { display: inline-block; padding: 1px 6px; border: 1px solid; border-radius: 4px; font-size: 7.5pt; font-weight: 700; white-space: nowrap; }
    .sign-grid { display: flex; justify-content: space-between; margin-top: 28px; font-size: 9.5pt; page-break-inside: avoid; }
    .sign-col { width: 44%; text-align: center; }
    .sign-space { height: 64px; }
    .sign-name { font-weight: 800; text-decoration: underline; }
    .qr-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .qr-card { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px; display: flex; gap: 10px; align-items: flex-start; break-inside: avoid; page-break-inside: avoid; background: #fff; }
    .qr-card-left { flex-shrink: 0; text-align: center; }
    .qr-img { width: 92px; height: 92px; display: block; border: 1px solid #e2e8f0; padding: 3px; border-radius: 4px; }
    .qr-scan-hint { font-size: 7pt; color: #64748b; margin-top: 3px; font-weight: 600; }
    .qr-card-right { flex: 1; min-width: 0; }
    .qr-card-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px; }
    .qr-idx { font-size: 8pt; font-weight: 700; color: #94a3b8; font-family: monospace; }
    .qr-no { font-family: monospace; font-size: 8.8pt; font-weight: 800; color: #0f172a; word-break: break-all; }
    .qr-desc { font-size: 8.3pt; color: #334155; margin-top: 3px; line-height: 1.35; }
    .qr-meta { font-size: 8pt; color: #475569; margin-top: 6px; padding-top: 4px; border-top: 1px dashed #e2e8f0; display: flex; justify-content: space-between; flex-wrap: wrap; gap: 4px; }
    .missing-box { margin-top: 14px; padding: 9px 12px; border-radius: 6px; background: #fffbeb; border: 1px solid #fcd34d; color: #92400e; font-size: 8.5pt; }
    @media print {
        body { background: #fff; }
        .toolbar { display: none !important; }
        .page { width: auto; min-height: auto; margin: 0; padding: 0; box-shadow: none; }
        .cover-frame { min-height: 266mm; }
    }
</style>
</head>
<body>
    <div class="toolbar">
        <div><strong>Pratinjau Cetak Bundel Arsip SPJ</strong> &mdash; ${_bundelEsc(k.nama)}</div>
        <div>
            <button class="btn-print" onclick="window.print()">Cetak / Simpan PDF</button>
            <button class="btn-close" onclick="window.close()">Tutup</button>
        </div>
    </div>
    ${bodyContent}
    <script>
        window.addEventListener('load', function () {
            setTimeout(function () { window.print(); }, 350);
        });
    </script>
</body>
</html>`);
            win.document.close();
        }
