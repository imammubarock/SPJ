        function generateNoBast() {
            const dateVal = document.getElementById('bast-tanggal') ? document.getElementById('bast-tanggal').value : '';
            const year = dateVal ? new Date(dateVal).getFullYear() : (currentActiveYear || new Date().getFullYear());
            const num = getDocSequenceForYear(appState.basts, ['tanggal'], year);
            const padNum = String(num).padStart(3, '0');
            return `027/${padNum}/429.523.01/${year}`;
        }

        function openBastModal() {
            const perms = getCurrentUserPermissions();
            if (currentUser && !perms.canCreateBast) {
                showToast(`Peran ${perms.label} tidak memiliki hak untuk merekam dokumen BAST.`, 'error');
                return;
            }

            document.getElementById('bast-edit-id').value = '';
            const radioBarang = document.getElementById('bast-jenis-barang');
            if (radioBarang) radioBarang.checked = true;

            const today = new Date().toISOString().substring(0, 10);
            document.getElementById('bast-tanggal').value = today;
            document.getElementById('bast-no').value = generateNoBast();
            document.getElementById('bast-tanggal').onchange = function () {
                if (!document.getElementById('bast-edit-id').value) {
                    document.getElementById('bast-no').value = generateNoBast();
                }
            };

            populateSelectOptions('bast-pihak1', appState.pelaksana, 'id', 'nama', '-- Pilih Pelaksana --');
            populateSelectOptions('bast-pihak2', appState.pejabat, 'id', 'nama', '-- Pilih Pejabat --');

            const kades = appState.pejabat.find(p => (p.jabatan || '').toLowerCase().includes('kepala desa'));
            if (kades) {
                document.getElementById('bast-pihak2').value = kades.id;
                autoFillBastPihak2();
            } else {
                document.getElementById('bast-jabatan2').value = '';
            }
            document.getElementById('bast-jabatan1').value = '';
            document.getElementById('bast-uraian').value = '';

            onBastJenisChange();
            openModal('modal-bast');
        }

        function onBastJenisChange() {
            const jenisRadio = document.querySelector('input[name="bast-jenis"]:checked');
            const jenis = jenisRadio ? jenisRadio.value : 'barang';

            let realizedKegIds = [];
            if (jenis === 'barang') {
                realizedKegIds = [...new Set(appState.procurements.map(p => p.kegiatanId))];
            } else if (jenis === 'pekerja') {
                realizedKegIds = [...new Set(appState.workers.map(w => {
                    const keg = appState.kegiatan.find(k => k.nama === w.proyek);
                    return keg ? keg.id : null;
                }).filter(Boolean))];
            } else if (jenis === 'gabungan') {
                const pIds = appState.procurements.map(p => p.kegiatanId);
                const wIds = appState.workers.map(w => {
                    const keg = appState.kegiatan.find(k => k.nama === w.proyek);
                    return keg ? keg.id : null;
                }).filter(Boolean);
                realizedKegIds = [...new Set([...pIds, ...wIds])];
            }

            const realizedKegiatans = appState.kegiatan.filter(k => realizedKegIds.includes(k.id) && !(typeof isKegiatanTidakDilaksanakan === 'function' && isKegiatanTidakDilaksanakan(k)));
            populateSelectOptions('bast-kegiatan', realizedKegiatans, 'id', 'nama', '-- Pilih Kegiatan Realisasi --');
            onBastKegiatanChange();
        }

        function onBastKegiatanChange() {
            const kegId = document.getElementById('bast-kegiatan').value;
            const previewBody = document.getElementById('bast-items-preview-body');
            const countBadge = document.getElementById('bast-items-count');
            const jenisRadio = document.querySelector('input[name="bast-jenis"]:checked');
            const jenis = jenisRadio ? jenisRadio.value : 'barang';

            if (!kegId) {
                previewBody.innerHTML = `<tr><td colspan="7" class="p-3 text-center text-slate-400 italic">Pilih kegiatan terlebih dahulu untuk melihat daftar barang belanja.</td></tr>`;
                countBadge.textContent = '0 Item';
                return;
            }

            const matchKeg = appState.kegiatan.find(k => k.id === kegId);
            if (matchKeg) {
                if (matchKeg.pelaksanaId) {
                    document.getElementById('bast-pihak1').value = matchKeg.pelaksanaId;
                    autoFillBastPihak1();
                }
                let uraianText = '';
                if (jenis === 'barang') {
                    uraianText = `Serah terima hasil pekerjaan belanja pengadaan barang/jasa untuk kegiatan: ${matchKeg.nama}`;
                } else if (jenis === 'pekerja') {
                    uraianText = `Serah terima hasil pekerjaan upah tenaga kerja swakelola untuk kegiatan: ${matchKeg.nama}`;
                } else {
                    uraianText = `Serah terima hasil pekerjaan belanja pengadaan barang dan upah tenaga kerja swakelola untuk kegiatan: ${matchKeg.nama}`;
                }
                document.getElementById('bast-uraian').value = uraianText;
            }

            // Gather items
            let totalItems = 0;
            previewBody.innerHTML = '';
            let noIdx = 1;

            // 1. Goods (Procurements)
            if (jenis === 'barang' || jenis === 'gabungan') {
                const matchingProcurements = appState.procurements.filter(p => p.kegiatanId === kegId);
                matchingProcurements.forEach(p => {
                    let itemsList = p.items;
                    if (typeof itemsList === 'string') {
                        try { itemsList = JSON.parse(itemsList); } catch (e) { itemsList = []; }
                    }
                    if (Array.isArray(itemsList)) {
                        itemsList.forEach(it => {
                            const totalHarga = it.total || (it.qty * it.harga) || 0;
                            previewBody.innerHTML += `
                                <tr class="hover:bg-slate-50 transition-colors">
                                    <td class="p-2 font-mono text-[10px] text-center">${noIdx++}</td>
                                    <td class="p-2 font-semibold text-slate-700">${it.nama}</td>
                                    <td class="p-2 text-center font-bold">${it.qty}</td>
                                    <td class="p-2 text-center text-slate-500">${it.satuan}</td>
                                    <td class="p-2 text-right font-mono">${formatRupiah(it.harga)}</td>
                                    <td class="p-2 text-right font-black text-purple-700 font-mono">${formatRupiah(totalHarga)}</td>
                                    <td class="p-2 text-[10px] text-slate-400 font-medium">${p.penyedia || '-'}</td>
                                </tr>
                            `;
                            totalItems++;
                        });
                    }
                });
            }

            // 2. Workers (Upah)
            if (jenis === 'pekerja' || jenis === 'gabungan') {
                if (matchKeg) {
                    const matchingWorkers = appState.workers.filter(w => w.proyek === matchKeg.nama);
                    const roleSummary = {};
                    matchingWorkers.forEach(w => {
                        let detailsList = w.details;
                        if (typeof detailsList === 'string') {
                            try { detailsList = JSON.parse(detailsList); } catch (e) { detailsList = []; }
                        }
                        if (Array.isArray(detailsList)) {
                            detailsList.forEach(it => {
                                const role = it.role || 'Pekerja';
                                const qty = sumWorkerAttendance(it.kehadiran, it.hadir);
                                const harga = it.harian || 0;
                                const totalHarga = Math.round(qty * harga);
                                if (!roleSummary[role]) {
                                    roleSummary[role] = { hok: 0, total: 0 };
                                }
                                roleSummary[role].hok += qty;
                                roleSummary[role].total += totalHarga;
                            });
                        }
                    });

                    Object.keys(roleSummary).forEach(role => {
                        const summaryData = roleSummary[role];
                        if (summaryData.hok > 0 || summaryData.total > 0) {
                            const avgHarga = summaryData.hok > 0 ? Math.round(summaryData.total / summaryData.hok) : 0;
                            previewBody.innerHTML += `
                                <tr class="hover:bg-slate-50 transition-colors bg-purple-50/20">
                                    <td class="p-2 font-mono text-[10px] text-center">${noIdx++}</td>
                                    <td class="p-2 font-semibold text-slate-700">Upah Tenaga Kerja - ${role}</td>
                                    <td class="p-2 text-center font-bold">${summaryData.hok}</td>
                                    <td class="p-2 text-center text-slate-500">HOK</td>
                                    <td class="p-2 text-right font-mono">${formatRupiah(avgHarga)}</td>
                                    <td class="p-2 text-right font-black text-purple-700 font-mono">${formatRupiah(summaryData.total)}</td>
                                    <td class="p-2 text-[10px] text-slate-400 font-medium">Swakelola Masyarakat</td>
                                </tr>
                            `;
                            totalItems++;
                        }
                    });
                }
            }

            countBadge.textContent = `${totalItems} Item`;

            if (totalItems === 0) {
                previewBody.innerHTML = `<tr><td colspan="7" class="p-3 text-center text-rose-500 italic font-bold">Peringatan: Belum ada realisasi belanja / upah yang tercatat untuk kegiatan ini!</td></tr>`;
            }
        }

        function autoFillBastPihak1() {
            const pelId = document.getElementById('bast-pihak1').value;
            const match = appState.pelaksana.find(p => p.id === pelId || p.nama === pelId);
            if (match) {
                document.getElementById('bast-jabatan1').value = `${match.jabatan} (SK: ${match.noSk})`;
            } else {
                document.getElementById('bast-jabatan1').value = '';
            }
        }

        function autoFillBastPihak2() {
            const pejId = document.getElementById('bast-pihak2').value;
            const match = appState.pejabat.find(p => p.id === pejId || p.nama === pejId);
            if (match) {
                document.getElementById('bast-jabatan2').value = match.jabatan;
            } else {
                document.getElementById('bast-jabatan2').value = '';
            }
        }

        function renderBast() {
            const body = document.getElementById('table-bast-body');
            if (!body) return;
            body.innerHTML = '';

            const perms = getCurrentUserPermissions();
            const canDelete = perms.canDelete;
            const canEditBast = perms.canEditBast;

            const selectedKeg = (document.getElementById('filter-bast-kegiatan')?.value || '').trim();
            const searchKeyword = (document.getElementById('search-bast')?.value || '').trim().toLowerCase();
            const btnClear = document.getElementById('btn-clear-bast');
            if (btnClear) {
                btnClear.classList.toggle('hidden', !searchKeyword && !selectedKeg);
            }

            const total = (appState.basts || []).length;
            if (total === 0) {
                body.innerHTML = `<tr><td colspan="7" class="p-4 text-center text-slate-400">Belum ada data BAST terbit.</td></tr>`;
                const badge = document.getElementById('badge-count-bast');
                if (badge) badge.textContent = '0 data';
                return;
            }

            const filtered = appState.basts.filter((item) => {
                const kegName = item.kegiatan || '-';
                if (selectedKeg) {
                    const matchKeg = appState.kegiatan.find(k => k.id === item.kegiatanId);
                    const kName = kegName || (matchKeg ? matchKeg.nama : '');
                    if (kName !== selectedKeg && item.kegiatanId !== selectedKeg) {
                        return false;
                    }
                }
                if (searchKeyword) {
                    const searchBlob = [
                        item.no,
                        kegName,
                        item.pihak1,
                        item.jabatan1,
                        item.pihak2,
                        item.jabatan2,
                        item.uraian,
                        item.jenis
                    ].filter(Boolean).join(' ').toLowerCase();

                    if (!searchBlob.includes(searchKeyword)) {
                        return false;
                    }
                }
                return true;
            });

            const badge = document.getElementById('badge-count-bast');
            if (badge) {
                badge.textContent = `${filtered.length} dari ${total} data`;
            }

            if (filtered.length === 0) {
                body.innerHTML = `
                    <tr>
                        <td colspan="7" class="p-8 text-center bg-slate-50/50">
                            <div class="flex flex-col items-center justify-center text-slate-400">
                                <i class="fa-solid fa-filter-circle-xmark text-3xl mb-2 text-slate-300"></i>
                                <p class="text-xs font-semibold text-slate-600">Tidak ada dokumen BAST yang sesuai dengan filter / kata kunci.</p>
                                <p class="text-[11px] text-slate-400 mt-0.5">Coba ubah opsi kegiatan atau bersihkan kata kunci pencarian.</p>
                                <button type="button" onclick="clearFilterBast()" class="mt-2.5 px-3 py-1 bg-purple-50 hover:bg-purple-100 text-purple-700 rounded border border-purple-200 text-xs font-bold transition-all">
                                    <i class="fa-solid fa-rotate-left mr-1"></i> Reset Filter
                                </button>
                            </div>
                        </td>
                    </tr>
                `;
                return;
            }

            filtered.forEach((item, idx) => {
                const jenis = item.jenis || 'barang';
                const jenisLabel = jenis === 'gabungan' ? 'Gabungan' : jenis === 'pekerja' ? 'Pekerja' : 'Barang';
                const jenisClass = jenis === 'gabungan' ? 'bg-indigo-100 text-indigo-700' : jenis === 'pekerja' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-700';

                const btnEdit = canEditBast ? `<button onclick="editBast('${item.id}')" class="p-1 text-blue-500 hover:text-blue-800 hover:bg-blue-50 rounded" title="Edit"><i class="fa-solid fa-pen"></i></button>` : '';
                const btnDel = canDelete ? `<button onclick="deleteItem('basts', '${item.id}', 'bast')" class="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded" title="Hapus"><i class="fa-solid fa-trash-can"></i></button>` : '';
                const btnDraft = perms.canCreatePdf ? `<button onclick="openDraftDocWorkflow('bast', '${item.id}')" class="p-1 text-blue-600 hover:text-blue-900 hover:bg-blue-50 rounded" title="Atur Draf di Google Docs dulu sebelum jadi PDF"><i class="fa-solid fa-file-pen text-sm"></i></button>` : '';
                const btnPdf = perms.canCreatePdf ? `<button onclick="printCloudPDF('bast', '${item.id}')" class="p-1 text-rose-600 hover:text-rose-900 hover:bg-slate-100 rounded" title="Cetak PDF Langsung"><i class="fa-solid fa-file-pdf text-sm"></i></button>` : '';

                body.innerHTML += `
                    <tr class="hover:bg-slate-50 transition-colors">
                        <td class="p-3 text-center font-mono font-bold text-slate-400">${idx + 1}</td>
                        <td class="p-3">
                            <span class="block font-bold text-purple-700 font-mono text-[11px]">${item.no || '-'}</span>
                            <span class="inline-block mt-1 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${jenisClass}">${jenisLabel}</span>
                        </td>
                        <td class="p-3 font-medium text-slate-600">${formatDateIndonesia(item.tanggal)}</td>
                        <td class="p-3">
                            <span class="font-bold text-slate-800 block">${item.pihak1 || '-'}</span>
                            <span class="text-[10px] text-slate-400 block">${item.jabatan1 || '-'}</span>
                        </td>
                        <td class="p-3">
                            <span class="font-bold text-slate-800 block">${item.pihak2 || '-'}</span>
                            <span class="text-[10px] text-slate-400 block">${item.jabatan2 || '-'}</span>
                        </td>
                        <td class="p-3">
                            <span class="font-bold text-slate-800 block">${item.kegiatan || '-'}</span>
                            <span class="text-[11px] text-slate-500 block mt-0.5">${item.uraian || '-'}</span>
                        </td>
                        <td class="p-3 text-center">
                            <div class="flex items-center justify-center gap-1">
                                <button onclick="viewPDF('bast', '${item.id}')" class="p-1 text-indigo-600 hover:text-indigo-950 hover:bg-slate-100 rounded" title="Lihat Pratinjau"><i class="fa-solid fa-eye text-sm"></i></button>
                                ${btnDraft}
                                ${btnPdf}
                                ${btnEdit}
                                ${btnDel}
                            </div>
                        </td>
                    </tr>
                `;
            });
        }

        function submitBast(e) {
            if (e) e.preventDefault();
            const editId = document.getElementById('bast-edit-id').value;
            const perms = getCurrentUserPermissions();
            if (currentUser && ((editId && !perms.canEditBast) || (!editId && !perms.canCreateBast))) {
                showToast(`Peran ${perms.label} tidak memiliki hak untuk menyimpan dokumen BAST.`, 'error');
                return;
            }

            const existing = editId ? appState.basts.find(x => x.id === editId) : null;
            const jenisRadio = document.querySelector('input[name="bast-jenis"]:checked');
            const jenis = jenisRadio ? jenisRadio.value : 'barang';
            const kegId = document.getElementById('bast-kegiatan').value;
            const matchKeg = appState.kegiatan.find(k => k.id === kegId);
            if (matchKeg && typeof isKegiatanTidakDilaksanakan === 'function' && isKegiatanTidakDilaksanakan(matchKeg)) {
                showToast(`Gagal: Kegiatan "${matchKeg.nama}" berstatus TIDAK DILAKSANAKAN sehingga tidak dapat dibuatkan BAST!`, 'error');
                return;
            }
            const p1Id = document.getElementById('bast-pihak1').value;
            const matchP1 = appState.pelaksana.find(p => p.id === p1Id || p.nama === p1Id);
            const p2Id = document.getElementById('bast-pihak2').value;
            const matchP2 = appState.pejabat.find(p => p.id === p2Id || p.nama === p2Id);

            const payload = {
                id: editId || 'bast-' + Date.now().toString(),
                no: document.getElementById('bast-no').value.trim(),
                tanggal: document.getElementById('bast-tanggal').value,
                pihak1: matchP1 ? matchP1.nama : p1Id,
                jabatan1: document.getElementById('bast-jabatan1').value.trim(),
                pihak2: matchP2 ? matchP2.nama : p2Id,
                jabatan2: document.getElementById('bast-jabatan2').value.trim(),
                uraian: document.getElementById('bast-uraian').value.trim(),
                pdfUrl: existing ? (existing.pdfUrl || '') : '',
                kegiatanId: kegId,
                kegiatan: matchKeg ? matchKeg.nama : '',
                jenis: jenis
            };

            const userRole = currentUser ? (currentUser.role || '') : '';
            showLoading(true, 'Menyimpan Dokumen BAST ke Google Sheets...');
            google.script.run
                .withSuccessHandler(function (res) {
                    if (res && res.success === false) {
                        showLoading(false);
                        showToast(res.message || 'Gagal menyimpan BAST.', 'error');
                    } else {
                        closeModal('modal-bast');
                        refreshCloudData();
                        showToast('Dokumen BAST berhasil disimpan ke cloud.');
                    }
                })
                .withFailureHandler(function (err) {
                    showLoading(false);
                    showToast('Gagal menyimpan BAST: ' + err.toString(), 'error');
                })
                .saveItem('basts', schemas.basts, payload, userRole);
        }

        function editBast(id, skipPdfWarning) {
            const perms = getCurrentUserPermissions();
            if (currentUser && !perms.canEditBast) {
                showToast(`Peran ${perms.label} tidak memiliki hak untuk mengedit dokumen BAST.`, 'error');
                return;
            }

            const item = appState.basts.find(x => x.id === id);
            if (!item) return;

            if (!skipPdfWarning && item.pdfUrl && String(item.pdfUrl).trim() !== '') {
                confirmPdfProtectedAction('edit', item, () => editBast(id, true));
                return;
            }

            document.getElementById('bast-edit-id').value = item.id;

            const jenis = item.jenis || 'barang';
            const radioEl = document.getElementById(`bast-jenis-${jenis}`);
            if (radioEl) radioEl.checked = true;

            // Populate kegiatan dropdown based on the selected jenis
            let realizedKegIds = [];
            if (jenis === 'barang') {
                realizedKegIds = [...new Set(appState.procurements.map(p => p.kegiatanId))];
            } else if (jenis === 'pekerja') {
                realizedKegIds = [...new Set(appState.workers.map(w => {
                    const keg = appState.kegiatan.find(k => k.nama === w.proyek);
                    return keg ? keg.id : null;
                }).filter(Boolean))];
            } else if (jenis === 'gabungan') {
                const pIds = appState.procurements.map(p => p.kegiatanId);
                const wIds = appState.workers.map(w => {
                    const keg = appState.kegiatan.find(k => k.nama === w.proyek);
                    return keg ? keg.id : null;
                }).filter(Boolean);
                realizedKegIds = [...new Set([...pIds, ...wIds])];
            }

            if (item.kegiatanId && !realizedKegIds.includes(item.kegiatanId)) {
                realizedKegIds.push(item.kegiatanId);
            }
            const realizedKegiatans = appState.kegiatan.filter(k => realizedKegIds.includes(k.id));
            populateSelectOptions('bast-kegiatan', realizedKegiatans, 'id', 'nama');

            populateSelectOptions('bast-pihak1', appState.pelaksana, 'id', 'nama');
            populateSelectOptions('bast-pihak2', appState.pejabat, 'id', 'nama');

            document.getElementById('bast-kegiatan').value = item.kegiatanId || '';
            document.getElementById('bast-no').value = item.no;
            document.getElementById('bast-tanggal').value = item.tanggal;

            const matchP1 = appState.pelaksana.find(p => p.nama === item.pihak1);
            document.getElementById('bast-pihak1').value = matchP1 ? matchP1.id : '';

            const matchP2 = appState.pejabat.find(p => p.nama === item.pihak2);
            document.getElementById('bast-pihak2').value = matchP2 ? matchP2.id : '';

            document.getElementById('bast-jabatan1').value = item.jabatan1;
            document.getElementById('bast-jabatan2').value = item.jabatan2;
            document.getElementById('bast-uraian').value = item.uraian;

            // Render preview barang/pekerja belanja
            onBastKegiatanChange();

            openModal('modal-bast');
        }

        function confirmPdfProtectedAction(actionType, item, onProceed) {
            const titleEl = document.getElementById('regen-pdf-title');
            const msgEl = document.getElementById('regen-pdf-message');
            const labelEl = document.getElementById('regen-pdf-doc-label');
            const iconWrap = document.getElementById('regen-pdf-icon-wrap');
            const iconEl = document.getElementById('regen-pdf-icon');
            const btnCancel = document.getElementById('btn-regen-pdf-cancel');
            const btnOpen = document.getElementById('btn-regen-pdf-open');
            const btnOpenLbl = document.getElementById('btn-regen-pdf-open-label');
            const btnProceed = document.getElementById('btn-regen-pdf-proceed');
            const btnProceedIcon = document.getElementById('btn-regen-pdf-proceed-icon');
            const btnProceedLbl = document.getElementById('btn-regen-pdf-proceed-label');

            const docTitle = (item && (item.no || item.nama || item.kegiatan || item.proyek)) || 'Dokumen SPJ';
            if (labelEl) labelEl.textContent = docTitle;

            const configs = {
                regen: {
                    title: 'File PDF Sudah Tersedia',
                    message: 'Apakah Anda yakin akan membuat ulang file PDF ini? File PDF lama di Google Drive akan digantikan dengan versi baru sesuai data terbaru.',
                    iconWrapCls: 'w-10 h-10 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0',
                    iconCls: 'fa-solid fa-file-pdf text-lg text-amber-600',
                    openLabel: 'Buka PDF Lama',
                    proceedLabel: 'Ya, Buat Ulang',
                    proceedIcon: 'fa-solid fa-rotate text-[10px]',
                    proceedCls: 'px-4 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold shadow-sm inline-flex items-center gap-1.5 transition-colors'
                },
                edit: {
                    title: 'Dokumen PDF Sudah Diterbitkan',
                    message: 'Data ini sudah memiliki file PDF resmi di Google Drive. Apakah Anda yakin ingin mengedit data ini? Setelah perubahan disimpan, silakan buat ulang file PDF agar dokumen tetap sinkron.',
                    iconWrapCls: 'w-10 h-10 rounded-full bg-blue-50 border border-blue-200 flex items-center justify-center shrink-0',
                    iconCls: 'fa-solid fa-pen-to-square text-lg text-blue-600',
                    openLabel: 'Buka PDF',
                    proceedLabel: 'Ya, Tetap Edit',
                    proceedIcon: 'fa-solid fa-pen text-[10px]',
                    proceedCls: 'px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold shadow-sm inline-flex items-center gap-1.5 transition-colors'
                },
                delete: {
                    title: 'Peringatan: Data Memiliki File PDF',
                    message: 'Data ini sudah memiliki file PDF resmi di Google Drive. Apakah Anda yakin ingin menghapus data ini secara permanen beserta file PDF-nya dari Google Drive?',
                    iconWrapCls: 'w-10 h-10 rounded-full bg-rose-50 border border-rose-200 flex items-center justify-center shrink-0',
                    iconCls: 'fa-solid fa-triangle-exclamation text-lg text-rose-600',
                    openLabel: 'Buka PDF',
                    proceedLabel: 'Ya, Hapus Permanen',
                    proceedIcon: 'fa-solid fa-trash-can text-[10px]',
                    proceedCls: 'px-4 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold shadow-sm inline-flex items-center gap-1.5 transition-colors'
                }
            };
            const cfg = configs[actionType] || configs.regen;

            if (titleEl) titleEl.textContent = cfg.title;
            if (msgEl) msgEl.textContent = cfg.message;
            if (iconWrap) iconWrap.className = cfg.iconWrapCls;
            if (iconEl) iconEl.className = cfg.iconCls;
            if (btnOpenLbl) btnOpenLbl.textContent = cfg.openLabel;
            if (btnProceed) btnProceed.className = cfg.proceedCls;
            if (btnProceedIcon) btnProceedIcon.className = cfg.proceedIcon;
            if (btnProceedLbl) btnProceedLbl.textContent = cfg.proceedLabel;

            if (btnCancel) {
                btnCancel.onclick = () => closeModal('modal-confirm-regen-pdf');
            }
            if (btnOpen) {
                if (item && item.pdfUrl && String(item.pdfUrl).trim() !== '') {
                    btnOpen.classList.remove('hidden');
                    btnOpen.classList.add('inline-flex');
                    btnOpen.onclick = () => {
                        closeModal('modal-confirm-regen-pdf');
                        openPdfInNewTab(item.pdfUrl);
                    };
                } else {
                    btnOpen.classList.add('hidden');
                    btnOpen.classList.remove('inline-flex');
                }
            }
            if (btnProceed) {
                btnProceed.onclick = () => {
                    closeModal('modal-confirm-regen-pdf');
                    if (typeof onProceed === 'function') onProceed();
                };
            }
            openModal('modal-confirm-regen-pdf');
        }

        function confirmMasterAction(actionType, masterType, item, onProceed) {
            const normType = masterType === 'tahun_anggaran' ? 'tahun' : masterType;
            const meta = MASTER_FORM_META[normType] || { label: String(masterType || 'Master Data').toUpperCase() };

            let docLabel = '';
            if (item) {
                if (normType === 'tahun') {
                    docLabel = `TA ${item.tahun}${item.keterangan ? ' • ' + item.keterangan : ''}`;
                } else if (normType === 'users') {
                    docLabel = `${item.username || ''}${item.nama ? ' • ' + item.nama : ''}`;
                } else {
                    docLabel = [item.kode, item.nama].filter(Boolean).join(' • ') || item.id || '';
                }
            }

            const titleEl = document.getElementById('regen-pdf-title');
            const msgEl = document.getElementById('regen-pdf-message');
            const labelEl = document.getElementById('regen-pdf-doc-label');
            const iconWrap = document.getElementById('regen-pdf-icon-wrap');
            const iconEl = document.getElementById('regen-pdf-icon');
            const btnCancel = document.getElementById('btn-regen-pdf-cancel');
            const btnOpen = document.getElementById('btn-regen-pdf-open');
            const btnProceed = document.getElementById('btn-regen-pdf-proceed');
            const btnProceedIcon = document.getElementById('btn-regen-pdf-proceed-icon');
            const btnProceedLbl = document.getElementById('btn-regen-pdf-proceed-label');

            const isDel = actionType === 'delete';
            if (titleEl) titleEl.textContent = isDel ? `Konfirmasi Hapus ${meta.label}` : `Konfirmasi Edit ${meta.label}`;
            if (labelEl) labelEl.textContent = docLabel;
            if (msgEl) {
                msgEl.textContent = isDel
                    ? `Apakah Anda yakin ingin menghapus data "${docLabel || meta.label}" secara permanen dari Master Data Terpadu? Penghapusan dapat memengaruhi referensi transaksi SPJ/BAST yang terkait.`
                    : `Apakah Anda yakin ingin mengedit data "${docLabel || meta.label}" pada Master Data Terpadu? Perubahan data master dapat memengaruhi transaksi atau dokumen SPJ yang terhubung.`;
            }
            if (iconWrap) {
                iconWrap.className = isDel
                    ? 'w-10 h-10 rounded-full bg-rose-50 border border-rose-200 flex items-center justify-center shrink-0'
                    : 'w-10 h-10 rounded-full bg-blue-50 border border-blue-200 flex items-center justify-center shrink-0';
            }
            if (iconEl) {
                iconEl.className = isDel
                    ? 'fa-solid fa-triangle-exclamation text-lg text-rose-600'
                    : 'fa-solid fa-pen-to-square text-lg text-blue-600';
            }
            if (btnOpen) {
                btnOpen.classList.add('hidden');
                btnOpen.classList.remove('inline-flex');
            }
            if (btnProceed) {
                btnProceed.className = isDel
                    ? 'px-4 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold shadow-sm inline-flex items-center gap-1.5 transition-colors'
                    : 'px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold shadow-sm inline-flex items-center gap-1.5 transition-colors';
            }
            if (btnProceedIcon) btnProceedIcon.className = isDel ? 'fa-solid fa-trash-can text-[10px]' : 'fa-solid fa-pen text-[10px]';
            if (btnProceedLbl) btnProceedLbl.textContent = isDel ? 'Ya, Hapus Permanen' : 'Ya, Lanjut Edit';

            if (btnCancel) btnCancel.onclick = () => closeModal('modal-confirm-regen-pdf');
            if (btnProceed) {
                btnProceed.onclick = () => {
                    closeModal('modal-confirm-regen-pdf');
                    if (typeof onProceed === 'function') onProceed();
                };
            }
            openModal('modal-confirm-regen-pdf');
        }

        function executeConfirmedDelete() {
            if (!deleteContext) return;
            const perms = getCurrentUserPermissions();
            if (currentUser && !perms.canDelete) {
                showToast('Hanya Admin / Kaur Keuangan yang memiliki izin menghapus data.', 'error');
                return;
            }

            const { stateKey, id } = deleteContext;
            const userRole = currentUser ? (currentUser.role || '') : '';
            showLoading(true, 'Menghapus data di Google Sheets...');
            google.script.run
                .withSuccessHandler(function (res) {
                    if (res && res.success === false) {
                        showLoading(false);
                        showToast(res.message || 'Gagal menghapus: Akses ditolak server.', 'error');
                    } else {
                        refreshCloudData();
                        showToast('Data berhasil dihapus dari cloud.');
                    }
                })
                .withFailureHandler(function (err) {
                    showLoading(false);
                    showToast('Gagal menghapus: ' + err.toString(), 'error');
                })
                .deleteItem(stateKey, id, userRole);
        }

        function deleteItem(stateKey, id, renderKey) {
            const perms = getCurrentUserPermissions();
            if (currentUser && !perms.canDelete) {
                showToast(`Hanya Admin / Kaur Keuangan yang memiliki izin menghapus data dari sistem.`, 'error');
                return;
            }

            deleteContext = { stateKey, id, renderKey };

            // Jika data memiliki file PDF resmi (Lelang / SPJ Barang / SPJ Pekerja / BAST), tampilkan peringatan khusus PDF
            const pdfSheets = ['auctions', 'procurements', 'workers', 'basts'];
            if (pdfSheets.includes(stateKey)) {
                const existingItem = (appState[stateKey] || []).find(x => x.id === id);
                if (existingItem && existingItem.pdfUrl && String(existingItem.pdfUrl).trim() !== '') {
                    confirmPdfProtectedAction('delete', existingItem, executeConfirmedDelete);
                    return;
                }
            }

            // Jika data berasal dari Master Data Terpadu, tampilkan peringatan konfirmasi spesifik item master
            const masterSheets = ['kegiatan', 'pejabat', 'pelaksana', 'tpk', 'supplier', 'barang', 'users', 'tahun_anggaran'];
            if (masterSheets.includes(stateKey)) {
                const existingMaster = (appState[stateKey] || []).find(x => String(x.id) === String(id));
                confirmMasterAction('delete', stateKey, existingMaster, executeConfirmedDelete);
                return;
            }

            openModal('modal-confirm');
        }

        // Bind delete action to custom confirmation proceed button (dipanggil setelah partial modal dimuat)
        function initConfirmModalBindings() {
            const btnCancel = document.getElementById('btn-confirm-cancel');
            const btnProceed = document.getElementById('btn-confirm-proceed');
            if (btnCancel) btnCancel.onclick = () => closeModal('modal-confirm');
            if (btnProceed) {
                btnProceed.onclick = () => {
                    closeModal('modal-confirm');
                    executeConfirmedDelete();
                };
            }
        }

        function executePrintCloudPDF(type, id) {
            const userRole = currentUser ? (currentUser.role || '') : '';
            showLoading(true, 'Google Docs sedang memproses PDF... Mohon tunggu sebentar.');
            google.script.run
                .withSuccessHandler(function (res) {
                    showLoading(false);
                    if (res && res.success) {
                        showToast('Dokumen PDF berhasil diterbitkan ke Google Drive!');
                        refreshCloudData(); // Refresh state untuk mendapatkan tgl & url pdf terbaru
                        openPdfInNewTab(res.pdfUrl);
                    } else {
                        showToast('Gagal memproses dokumen: ' + (res ? res.message : 'Respon kosong'), 'error');
                    }
                })
                .withFailureHandler(function (err) {
                    showLoading(false);
                    showToast('Kesalahan Server: ' + err.toString(), 'error');
                })
                .generatePDF(type, id, userRole);
        }

        function printCloudPDF(type, id) {
            const perms = getCurrentUserPermissions();
            if (currentUser && !perms.canCreatePdf) {
                showToast(`Peran ${perms.label} hanya memiliki hak melihat (read-only) dan tidak diizinkan membuat dokumen PDF.`, 'error');
                return;
            }

            // Cek apakah file PDF untuk item ini sudah tersedia sebelumnya
            const stateMap = {
                'lelang': 'auctions',
                'spj_barang': 'procurements',
                'spj_pekerja': 'workers',
                'bast': 'basts'
            };
            const listKey = stateMap[type];
            const item = listKey ? (appState[listKey] || []).find(x => x.id === id) : null;

            if (item && item.pdfUrl && String(item.pdfUrl).trim() !== '') {
                confirmPdfProtectedAction('regen', item, () => executePrintCloudPDF(type, id));
                return;
            }

            executePrintCloudPDF(type, id);
        }
