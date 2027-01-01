        // ==================== IMPOR DATA KEGIATAN DARI SPREADSHEET EKSTERNAL ====================
        const DEFAULT_EXTERNAL_KEGIATAN_SS_ID = '1lQtwes4ScNIZWlX8E2Z4YDogfauo6twWzXulJfx8YAU';
        let extKegiatanState = {
            headers: [],
            rows: [],
            pkaMap: {},
            selectedIndexes: new Set()
        };

        function parseIndonesianNumber(val) {
            if (typeof val === 'number' && !isNaN(val)) return Math.round(val);
            let s = String(val || '').trim();
            if (!s) return 0;
            s = s.replace(/rp\.?/gi, '').replace(/\s+/g, '');
            // Format Indonesia: 150.000.000,00 atau 150.000.000
            if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) {
                s = s.replace(/\./g, '').replace(',', '.');
            } else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) {
                s = s.replace(/,/g, '');
            } else {
                s = s.replace(/[^\d.-]/g, '');
            }
            const num = parseFloat(s);
            return isNaN(num) ? 0 : Math.round(num);
        }

        function openImportKegiatanModal() {
            const perms = getCurrentUserPermissions();
            if (currentUser && (!perms.masterAllowed || !perms.masterAllowed.includes('kegiatan'))) {
                showToast('Anda tidak memiliki izin menambahkan Data Kegiatan.', 'error');
                return;
            }
            if (isActiveYearLocked()) {
                showToast(`Tahun Anggaran ${currentActiveYear} sedang dikunci.`, 'warning');
                return;
            }

            const ssInput = document.getElementById('imp-keg-ss-id');
            if (ssInput && !ssInput.value.trim()) ssInput.value = DEFAULT_EXTERNAL_KEGIATAN_SS_ID;

            const yrInput = document.getElementById('imp-default-tahun');
            if (yrInput) yrInput.value = currentActiveYear || new Date().getFullYear();

            const pelSelect = document.getElementById('imp-default-pelaksana');
            if (pelSelect) {
                pelSelect.innerHTML = '<option value="">-- Tanpa Default Pelaksana --</option>';
                (appState.pelaksana || []).forEach(p => {
                    pelSelect.innerHTML += `<option value="${p.id}">${p.nama}${p.jabatan ? ' (' + p.jabatan + ')' : ''}</option>`;
                });
            }

            const searchInput = document.getElementById('imp-keg-search');
            if (searchInput) searchInput.value = '';

            const targetBadge = document.getElementById('imp-keg-target-badge');
            if (targetBadge) targetBadge.textContent = `Impor ke TA SPJ: ${currentActiveYear || new Date().getFullYear()}`;

            openModal('modal-import-kegiatan');
            // Default: langsung baca Tahun Aktif Siskeudes (tab utama 'kegiatan')
            loadExternalKegiatanData('', '');
        }

        function loadExternalKegiatanData(sheetName, requestedYear) {
            const ssId = (document.getElementById('imp-keg-ss-id')?.value || DEFAULT_EXTERNAL_KEGIATAN_SS_ID).trim();
            const reqYrStr = (requestedYear !== undefined && requestedYear !== null && String(requestedYear).trim() !== '')
                ? String(requestedYear).trim()
                : '';
            const tbody = document.getElementById('imp-keg-preview-body');
            if (tbody) {
                tbody.innerHTML = `<tr><td colspan="8" class="p-6 text-center text-slate-500"><i class="fa-solid fa-spinner fa-spin mr-1.5 text-emerald-600"></i> Membaca data Siskeudes${reqYrStr ? ' TA ' + reqYrStr : ' (Tahun Aktif)'} dari Google Spreadsheet...</td></tr>`;
            }

            google.script.run
                .withSuccessHandler(function (res) {
                    if (!res || !res.success) {
                        const msg = (res && res.message) ? res.message : 'Gagal membaca spreadsheet eksternal.';
                        if (tbody) {
                            tbody.innerHTML = `<tr><td colspan="8" class="p-6 text-center text-rose-600 font-semibold"><i class="fa-solid fa-triangle-exclamation mr-1"></i> ${msg}</td></tr>`;
                        }
                        showToast(msg, 'error');
                        return;
                    }

                    const selYr = String(res.selectedYear || res.siskeudesActiveYear || reqYrStr || '');
                    const actSiskYr = String(res.siskeudesActiveYear || '');
                    extKegiatanState.selectedYear = selYr;
                    extKegiatanState.siskeudesActiveYear = actSiskYr;
                    extKegiatanState.activeSheet = res.activeSheet || '';
                    extKegiatanState.requestedYearNotFound = !!res.requestedYearNotFound;

                    const titleEl = document.getElementById('imp-keg-ss-title');
                    if (titleEl) {
                        const yrLabel = selYr ? `TA ${selYr} • ` : '';
                        titleEl.textContent = `Sinkronisasi Data APBDes Siskeudes • ${yrLabel}${res.rows ? res.rows.length : 0} kegiatan tersedia`;
                    }

                    const yearSel = document.getElementById('imp-keg-year-select');
                    if (yearSel) {
                        const avail = Array.isArray(res.availableYears) ? res.availableYears : [];
                        yearSel.innerHTML = '';
                        if (avail.length > 0) {
                            avail.forEach(item => {
                                const opt = document.createElement('option');
                                opt.value = String(item.tahun);
                                opt.textContent = item.status === 'aktif'
                                    ? `TA ${item.tahun} (Aktif di Siskeudes)`
                                    : `TA ${item.tahun} (Arsip Siskeudes)`;
                                if (String(item.tahun) === selYr) opt.selected = true;
                                yearSel.appendChild(opt);
                            });
                        } else {
                            const opt = document.createElement('option');
                            opt.value = selYr || '';
                            opt.textContent = selYr ? `TA ${selYr}` : (res.activeSheet || 'kegiatan');
                            opt.selected = true;
                            yearSel.appendChild(opt);
                        }
                    }

                    const yearInfo = document.getElementById('imp-keg-year-info');
                    if (yearInfo) {
                        const spjYrStr = String(currentActiveYear || new Date().getFullYear());
                        if (res.requestedYearNotFound && reqYrStr) {
                            yearInfo.innerHTML = `<span class="text-amber-700 font-semibold"><i class="fa-solid fa-circle-info mr-1"></i>TA ${reqYrStr} belum ada di Siskeudes — menampilkan TA ${selYr || '-'} (tab '${res.activeSheet || 'kegiatan'}')</span>`;
                        } else if (selYr && selYr !== spjYrStr) {
                            yearInfo.innerHTML = `<span class="text-amber-700 font-semibold"><i class="fa-solid fa-triangle-exclamation mr-1"></i>Sumber: Siskeudes TA ${selYr} (tab '${res.activeSheet || 'kegiatan'}') • Tahun SPJ aktif saat ini TA ${spjYrStr}</span>`;
                        } else {
                            yearInfo.textContent = `Tab '${res.activeSheet || 'kegiatan'}'` + (actSiskYr ? ` • Sinkron TA Aktif Siskeudes ${actSiskYr}` : '');
                        }
                    }

                    const sheetSel = document.getElementById('imp-keg-sheet-select');
                    if (sheetSel && Array.isArray(res.sheets)) {
                        sheetSel.innerHTML = '';
                        res.sheets.forEach(sn => {
                            const opt = document.createElement('option');
                            opt.value = sn;
                            opt.textContent = sn;
                            if (sn === res.activeSheet) opt.selected = true;
                            sheetSel.appendChild(opt);
                        });
                    }

                    extKegiatanState.headers = Array.isArray(res.headers) ? res.headers : [];
                    extKegiatanState.rows = Array.isArray(res.rows) ? res.rows : [];
                    extKegiatanState.pkaMap = (res.pkaMap && typeof res.pkaMap === 'object') ? res.pkaMap : {};
                    extKegiatanState.selectedIndexes = new Set();

                    const rowInfo = document.getElementById('imp-keg-row-info');
                    if (rowInfo) rowInfo.textContent = `Header baris ke-${res.headerRowIndex || 1} • ${extKegiatanState.rows.length} baris ditemukan`;

                    populateImportColumnMappers(extKegiatanState.headers);

                    // Auto-centang semua baris baru yang valid
                    const parsed = buildImportKegiatanCandidates();
                    parsed.forEach(item => {
                        if (item.valid && !item.isDuplicate) extKegiatanState.selectedIndexes.add(item.rowIdx);
                    });

                    renderImportKegiatanPreview();
                })
                .withFailureHandler(function (err) {
                    const msg = 'Error koneksi ke Spreadsheet: ' + (err && err.message ? err.message : String(err));
                    if (tbody) {
                        tbody.innerHTML = `<tr><td colspan="8" class="p-6 text-center text-rose-600 font-semibold">${msg}</td></tr>`;
                    }
                    showToast(msg, 'error');
                })
                .fetchExternalKegiatanSheet(ssId, sheetName || '', reqYrStr);
        }

        function populateImportColumnMappers(headers) {
            const selectIds = ['imp-map-nama', 'imp-map-pagu', 'imp-map-sumber', 'imp-map-pelaksana', 'imp-map-tahun', 'imp-map-kode'];
            const isCodeHeader = (h) => /(^|\b|_)(kode|code|kd|id|no|rek|rekening)(\b|_|$)/i.test(String(h || ''));
            const looksLikeCodeOrNumber = (v) => {
                const s = String(v || '').trim();
                if (!s) return true;
                return /^[\d.\-\/\s]+$/.test(s) || /^[a-z]{1,4}[-_]\d+$/i.test(s);
            };

            const sampleRows = (extKegiatanState.rows || []).slice(0, 15);
            const columnLooksLikeDescriptiveText = (colIdx) => {
                let textCount = 0;
                let totalLen = 0;
                sampleRows.forEach(r => {
                    const s = String(r[colIdx] || '').trim();
                    if (s && !looksLikeCodeOrNumber(s) && s.length >= 1) {
                        textCount++;
                        totalLen += s.length;
                    }
                });
                return { textCount, avgLen: textCount > 0 ? (totalLen / textCount) : 0 };
            };

            const patterns = {
                'imp-map-nama': /nama\s*kegiatan|uraian\s*kegiatan|nama\s*paket|uraian\s*belanja|nama\s*pekerjaan|uraian|kegiatan|pekerjaan|program|paket|nama|deskripsi|sub\s*kegiatan/i,
                'imp-map-pagu': /pagu|anggaran|jumlah|nilai|biaya|total|nominal/i,
                'imp-map-sumber': /sumber\s*dana|sumberdana|sumber|\bdana\b/i,
                'imp-map-pelaksana': /pelaksana|pka|kasi|kaur|penanggung/i,
                'imp-map-tahun': /tahun|\bta\b/i,
                'imp-map-kode': /^code$|^kode$|kode\s*kegiatan|kd_keg|kode|kd|rek|rekening/i
            };

            selectIds.forEach(id => {
                const sel = document.getElementById(id);
                if (!sel) return;
                sel.innerHTML = '<option value="-1">-- Tidak Ada / Default --</option>';
                headers.forEach((h, idx) => {
                    const opt = document.createElement('option');
                    opt.value = String(idx);
                    opt.textContent = h;
                    sel.appendChild(opt);
                });

                let matchedIdx = -1;

                if (id === 'imp-map-nama') {
                    // Prioritas 1: Header cocok nama/uraian kegiatan DAN bukan kolom kode/id/rek
                    for (let idx = 0; idx < headers.length; idx++) {
                        const h = String(headers[idx] || '');
                        if (isCodeHeader(h)) continue;
                        if (patterns[id].test(h)) {
                            const stats = columnLooksLikeDescriptiveText(idx);
                            if (stats.textCount > 0 || sampleRows.length === 0 || /^nama$/i.test(h.trim())) {
                                matchedIdx = idx;
                                break;
                            }
                        }
                    }
                    // Prioritas 2: Jika tidak cocok nama header, cari kolom dengan teks deskriptif terpanjang (bukan kode 01.01.01)
                    if (matchedIdx === -1 && headers.length > 0) {
                        let bestAvg = 0;
                        for (let idx = 0; idx < headers.length; idx++) {
                            const h = String(headers[idx] || '');
                            if (isCodeHeader(h) || /sumber|pelaksana|pka|tahun|pagu|anggaran|jumlah|bulan/i.test(h)) continue;
                            const stats = columnLooksLikeDescriptiveText(idx);
                            if (stats.textCount > 0 && stats.avgLen > bestAvg) {
                                bestAvg = stats.avgLen;
                                matchedIdx = idx;
                            }
                        }
                    }
                } else if (id === 'imp-map-sumber') {
                    for (let idx = 0; idx < headers.length; idx++) {
                        const h = String(headers[idx] || '');
                        if (/pagu|anggaran|jumlah|total/i.test(h)) continue;
                        if (patterns[id].test(h)) {
                            matchedIdx = idx;
                            break;
                        }
                    }
                } else if (id === 'imp-map-kode') {
                    for (let idx = 0; idx < headers.length; idx++) {
                        const h = String(headers[idx] || '').trim();
                        if (/^(code|kode|kode\s*kegiatan|kd_keg)$/i.test(h)) {
                            matchedIdx = idx;
                            break;
                        }
                    }
                    if (matchedIdx === -1) {
                        for (let idx = 0; idx < headers.length; idx++) {
                            if (patterns[id].test(String(headers[idx] || ''))) {
                                matchedIdx = idx;
                                break;
                            }
                        }
                    }
                } else {
                    for (let idx = 0; idx < headers.length; idx++) {
                        if (patterns[id] && patterns[id].test(String(headers[idx] || ''))) {
                            matchedIdx = idx;
                            break;
                        }
                    }
                }

                sel.value = String(matchedIdx);
            });
        }

        function normalizePelaksanaCode(str) {
            return String(str || '')
                .trim()
                .toLowerCase()
                .replace(/[^a-z0-9]/g, '')
                .replace(/([a-z]+)0+(\d+)/g, '$1$2');
        }

        function matchPelaksanaIdFromText(rawText, fallbackId) {
            const txt = String(rawText || '').trim().toLowerCase();
            if (!txt) return fallbackId || '';
            const normTxt = normalizePelaksanaCode(txt);
            const pelList = appState.pelaksana || [];

            // 1. Cocokkan langsung dengan id, kode, atau kode yang dinormalisasi (misal: pka-1 === PKA-01)
            let found = pelList.find(p => {
                const pId = String(p.id || '').trim().toLowerCase();
                const pKode = String(p.kode || '').trim().toLowerCase();
                return pId === txt ||
                    pKode === txt ||
                    (normTxt && normalizePelaksanaCode(pKode) === normTxt) ||
                    (normTxt && normalizePelaksanaCode(pId) === normTxt);
            });
            if (found) return found.id;

            // 2. Cocokkan nama atau jabatan
            found = pelList.find(p => {
                const pNama = String(p.nama || '').trim().toLowerCase();
                const pJab = String(p.jabatan || '').trim().toLowerCase();
                return (pNama && (pNama.includes(txt) || txt.includes(pNama))) ||
                    (pJab && (pJab.includes(txt) || txt.includes(pJab)));
            });
            if (found) return found.id;

            // 3. Cocokkan berdasarkan nomor urut PKA (misal pka-1 / 1 -> urutan ke-1 di Master Pelaksana)
            const numMatch = txt.match(/(?:pka|pel|pelaksana)?\s*[-_.]?\s*0*(\d+)$/i);
            if (numMatch) {
                const seqNum = parseInt(numMatch[1], 10);
                found = pelList.find(p => {
                    const m = String(p.kode || '').match(/(\d+)$/);
                    return m && parseInt(m[1], 10) === seqNum;
                });
                if (found) return found.id;
                if (seqNum >= 1 && seqNum <= pelList.length) {
                    return pelList[seqNum - 1].id;
                }
            }

            return fallbackId || '';
        }

        function getNextKegiatanRegisterSeq() {
            let maxSeq = 0;
            (appState.kegiatan || []).forEach(k => {
                const m = String(k.kode || '').match(/KEG-(\d+)/i);
                if (m) {
                    const n = parseInt(m[1], 10);
                    if (!isNaN(n) && n > maxSeq) maxSeq = n;
                }
            });
            return maxSeq;
        }

        function buildImportKegiatanCandidates() {
            const idxNama = parseInt(document.getElementById('imp-map-nama')?.value ?? '-1', 10);
            const idxPagu = parseInt(document.getElementById('imp-map-pagu')?.value ?? '-1', 10);
            const idxSumber = parseInt(document.getElementById('imp-map-sumber')?.value ?? '-1', 10);
            const idxPel = parseInt(document.getElementById('imp-map-pelaksana')?.value ?? '-1', 10);
            const idxTahun = parseInt(document.getElementById('imp-map-tahun')?.value ?? '-1', 10);
            const idxKode = parseInt(document.getElementById('imp-map-kode')?.value ?? '-1', 10);

            const defSumber = document.getElementById('imp-default-sumber')?.value || 'DDS (Dana Desa)';
            const defPelId = document.getElementById('imp-default-pelaksana')?.value || '';
            const defTahun = parseInt(document.getElementById('imp-default-tahun')?.value, 10) || currentActiveYear || new Date().getFullYear();

            const existingSet = new Set(
                (appState.kegiatan || []).map(k => String(k.nama || '').trim().toLowerCase() + '||' + String(k.tahun || ''))
            );

            let nextSeq = getNextKegiatanRegisterSeq();

            return extKegiatanState.rows.map((row, rowIdx) => {
                const nama = idxNama >= 0 ? String(row[idxNama] || '').trim() : '';
                const pagu = idxPagu >= 0 ? parseIndonesianNumber(row[idxPagu]) : 0;
                const rawSumber = idxSumber >= 0 ? String(row[idxSumber] || '').trim() : '';
                const sumber = rawSumber || defSumber;
                const rawPel = idxPel >= 0 ? String(row[idxPel] || '').trim() : '';
                const pkaMap = extKegiatanState.pkaMap || {};
                const extPka = rawPel
                    ? (pkaMap[rawPel.toLowerCase()] || pkaMap[normalizePelaksanaCode(rawPel)] || null)
                    : null;
                const resolvedPelName = extPka ? extPka.nama : '';
                const pelaksanaId = matchPelaksanaIdFromText(resolvedPelName || rawPel, defPelId);
                const pelObj = (appState.pelaksana || []).find(p => p.id === pelaksanaId);
                let pelaksanaLabel = '-';
                if (extPka && extPka.nama) {
                    pelaksanaLabel = `${extPka.nama}${extPka.jabatan ? ' — ' + extPka.jabatan : ''}`;
                } else if (pelObj) {
                    pelaksanaLabel = `${pelObj.nama}${pelObj.kode ? ' (' + pelObj.kode + ')' : ''}`;
                } else if (rawPel) {
                    pelaksanaLabel = rawPel;
                }

                let tahun = defTahun;
                if (idxTahun >= 0) {
                    const parsedYr = parseInt(String(row[idxTahun] || '').replace(/[^\d]/g, ''), 10);
                    if (parsedYr >= 2000 && parsedYr <= 2100) tahun = parsedYr;
                }

                const valid = nama.length > 0;
                const isDuplicate = valid && existingSet.has(nama.toLowerCase() + '||' + String(tahun));

                const rawKode = idxKode >= 0 ? String(row[idxKode] || '').trim() : '';
                let kode = rawKode || '-';
                if (valid && !isDuplicate && (!rawKode || rawKode === '-')) {
                    nextSeq++;
                    kode = 'KEG-' + String(nextSeq).padStart(2, '0');
                }

                return { rowIdx, kode, nama, pagu, sumber, pelaksanaId, pelaksanaLabel, tahun, valid, isDuplicate };
            }).filter(item => item.valid);
        }

        function renderImportKegiatanPreview() {
            const tbody = document.getElementById('imp-keg-preview-body');
            if (!tbody) return;

            const keyword = (document.getElementById('imp-keg-search')?.value || '').trim().toLowerCase();
            const allItems = buildImportKegiatanCandidates();
            const visibleItems = keyword
                ? allItems.filter(it => it.nama.toLowerCase().includes(keyword) || (it.kode && it.kode.toLowerCase().includes(keyword)) || it.sumber.toLowerCase().includes(keyword))
                : allItems;

            if (visibleItems.length === 0) {
                const yrInfo = extKegiatanState.selectedYear ? `TA ${extKegiatanState.selectedYear}` : 'tahun terpilih';
                const shInfo = extKegiatanState.activeSheet ? ` (tab '${extKegiatanState.activeSheet}')` : '';
                const emptyMsg = (!extKegiatanState.rows || extKegiatanState.rows.length === 0)
                    ? `Belum ada data kegiatan di Siskeudes ${yrInfo}${shInfo}. Pastikan kegiatan sudah ditambahkan pada Siskeudes ${yrInfo} atau pilih tahun Siskeudes lain di atas.`
                    : `Tidak ada baris kegiatan yang cocok dengan pencarian "${keyword}".`;
                tbody.innerHTML = `<tr><td colspan="8" class="p-6 text-center text-slate-500 italic">${emptyMsg}</td></tr>`;
                updateImportSelectedBadge();
                return;
            }

            tbody.innerHTML = visibleItems.map(it => {
                const checked = !it.isDuplicate && extKegiatanState.selectedIndexes.has(it.rowIdx);
                const statusBadge = it.isDuplicate
                    ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 text-slate-600">Sudah Ada</span>`
                    : `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700">Baru</span>`;
                return `
                    <tr class="${it.isDuplicate ? 'bg-slate-50/80 text-slate-400' : 'hover:bg-emerald-50/40'}">
                        <td class="p-2 text-center">
                            <input type="checkbox" ${checked ? 'checked' : ''} ${it.isDuplicate ? 'disabled' : ''}
                                onchange="toggleImportKegiatanRow(${it.rowIdx}, this.checked)"
                                class="rounded border-slate-300 text-emerald-600">
                        </td>
                        <td class="p-2 font-mono text-[11px] font-semibold ${it.isDuplicate ? 'text-slate-400' : 'text-slate-600'}">${it.kode || '-'}</td>
                        <td class="p-2 font-bold ${it.isDuplicate ? 'text-slate-400' : 'text-slate-800'}">${it.nama}</td>
                        <td class="p-2 text-right font-mono font-bold ${it.isDuplicate ? 'text-slate-400' : 'text-emerald-700'}">${formatRupiah(it.pagu)}</td>
                        <td class="p-2 text-[11px]">${it.sumber}</td>
                        <td class="p-2 text-[11px]">${it.pelaksanaLabel}</td>
                        <td class="p-2 text-center font-mono font-bold">${it.tahun}</td>
                        <td class="p-2 text-center">${statusBadge}</td>
                    </tr>
                `;
            }).join('');

            const newVisible = visibleItems.filter(it => !it.isDuplicate);
            const checkAllEl = document.getElementById('imp-keg-check-all');
            if (checkAllEl) {
                checkAllEl.checked = newVisible.length > 0 && newVisible.every(it => extKegiatanState.selectedIndexes.has(it.rowIdx));
            }
            updateImportSelectedBadge();
        }

        function toggleImportKegiatanRow(rowIdx, checked) {
            if (checked) extKegiatanState.selectedIndexes.add(rowIdx);
            else extKegiatanState.selectedIndexes.delete(rowIdx);
            updateImportSelectedBadge();
        }

        function toggleSelectAllImportKegiatan(checked) {
            const keyword = (document.getElementById('imp-keg-search')?.value || '').trim().toLowerCase();
            const allItems = buildImportKegiatanCandidates();
            allItems.forEach(it => {
                if (it.isDuplicate) return;
                if (keyword && !it.nama.toLowerCase().includes(keyword) && !it.sumber.toLowerCase().includes(keyword)) return;
                if (checked) extKegiatanState.selectedIndexes.add(it.rowIdx);
                else extKegiatanState.selectedIndexes.delete(it.rowIdx);
            });
            renderImportKegiatanPreview();
        }

        function updateImportSelectedBadge() {
            const badge = document.getElementById('imp-keg-selected-badge');
            if (badge) badge.textContent = `${extKegiatanState.selectedIndexes.size} dipilih`;
        }

        function submitImportKegiatan() {
            const allItems = buildImportKegiatanCandidates();
            const selected = allItems
                .filter(it => !it.isDuplicate && extKegiatanState.selectedIndexes.has(it.rowIdx))
                .map(it => ({
                    kode: (it.kode && it.kode !== '-') ? it.kode : '',
                    nama: it.nama,
                    pagu: it.pagu,
                    sumber: it.sumber,
                    pelaksanaId: it.pelaksanaId,
                    tahun: it.tahun
                }));

            if (selected.length === 0) {
                showToast('Pilih minimal 1 data kegiatan baru terlebih dahulu.', 'warning');
                return;
            }

            const userRole = currentUser ? (currentUser.role || '') : '';
            showLoading(true, `Menyimpan ${selected.length} Data Kegiatan ke Cloud...`);

            google.script.run
                .withSuccessHandler(function (res) {
                    showLoading(false);
                    if (res && res.success) {
                        closeModal('modal-import-kegiatan');
                        const skipInfo = res.skipped > 0 ? ` (${res.skipped} dilewati karena sudah ada)` : '';
                        showToast(`Berhasil menambahkan ${res.added} Data Kegiatan dari Spreadsheet!${skipInfo}`, 'success');
                        refreshCloudData(currentActiveYear);
                    } else {
                        showToast((res && res.message) ? res.message : 'Gagal menyimpan data kegiatan.', 'error');
                    }
                })
                .withFailureHandler(function (err) {
                    showLoading(false);
                    showToast('Gagal menyimpan data kegiatan: ' + (err && err.message ? err.message : String(err)), 'error');
                })
                .importExternalKegiatanBatch(selected, userRole);
        }
