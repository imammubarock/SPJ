        let _activeMasterFormType = null;

        const MASTER_FORM_META = {
            kegiatan: { label: 'Data Kegiatan', icon: 'fa-folder-open', headerBg: 'linear-gradient(135deg, #1e3a8a 0%, #1d4ed8 100%)', maxW: 'max-w-2xl', subtitle: 'Catat nama kegiatan, pagu anggaran, sumber dana & pelaksana' },
            pejabat: { label: 'Data Pejabat', icon: 'fa-user-tie', headerBg: 'linear-gradient(135deg, #1e3a8a 0%, #1d4ed8 100%)', maxW: 'max-w-lg', subtitle: 'Data pejabat resmi penanda tangan dokumen pemerintahan desa' },
            pelaksana: { label: 'Pelaksana Kegiatan (PKA)', icon: 'fa-user-check', headerBg: 'linear-gradient(135deg, #1e3a8a 0%, #1d4ed8 100%)', maxW: 'max-w-2xl', subtitle: 'Perangkat desa (Kasi/Kaur) pelaksana kegiatan anggaran' },
            tpk: { label: 'Struktur TPK (3 Orang)', icon: 'fa-people-group', headerBg: 'linear-gradient(135deg, #1e3a8a 0%, #1d4ed8 100%)', maxW: 'max-w-2xl', subtitle: 'Susunan Ketua, Sekretaris, dan Anggota Tim Pengelola Kegiatan' },
            supplier: { label: 'Data Supplier / Rekanan', icon: 'fa-store', headerBg: 'linear-gradient(135deg, #1e3a8a 0%, #1d4ed8 100%)', maxW: 'max-w-3xl', subtitle: 'Informasi penyedia barang/toko, rekening bank & kop surat' },
            barang: { label: 'Data Barang', icon: 'fa-cubes', headerBg: 'linear-gradient(135deg, #1e3a8a 0%, #1d4ed8 100%)', maxW: 'max-w-2xl', subtitle: 'Daftar standar barang, satuan pembelian & harga satuan' },
            users: { label: 'Pengguna & Hak Akses', icon: 'fa-user-shield', headerBg: 'linear-gradient(135deg, #1e3a8a 0%, #1d4ed8 100%)', maxW: 'max-w-2xl', subtitle: 'Kelola akun login, kata sandi, dan peran akses aplikasi' },
            tahun: { label: 'Tahun Anggaran', icon: 'fa-calendar-plus', headerBg: 'linear-gradient(135deg, #b45309 0%, #d97706 100%)', maxW: 'max-w-lg', subtitle: 'Tambah tahun anggaran baru atau ubah status kunci arsip' }
        };

        function openMasterFormModal(type, isEdit) {
            const container = document.getElementById(`form-container-${type}`);
            const modalBody = document.getElementById('mf-body');
            if (!container || !modalBody) return;

            // Sembunyikan form master lain yang mungkin berada di dalam modal body
            Array.from(modalBody.children).forEach(ch => {
                if (ch.id !== `form-container-${type}`) ch.classList.add('hidden');
            });

            if (container.parentElement !== modalBody) {
                modalBody.appendChild(container);
            }
            container.classList.remove('hidden');
            _activeMasterFormType = type;

            const meta = MASTER_FORM_META[type] || { label: type.toUpperCase(), icon: 'fa-database', headerBg: 'linear-gradient(135deg, #1e3a8a 0%, #1d4ed8 100%)', maxW: 'max-w-2xl', subtitle: 'Lengkapi data isian berikut lalu klik Simpan' };
            const cardEl = document.getElementById('mf-card');
            const headerEl = document.getElementById('mf-header');
            const iconEl = document.getElementById('mf-icon');
            const titleEl = document.getElementById('mf-title');
            const subEl = document.getElementById('mf-subtitle');

            if (cardEl) cardEl.className = `bg-white rounded-2xl w-full ${meta.maxW} max-h-[90vh] flex flex-col overflow-hidden`;
            if (headerEl) headerEl.style.background = meta.headerBg;
            if (iconEl) iconEl.className = `fa-solid ${meta.icon}`;
            if (titleEl) titleEl.textContent = (isEdit ? 'Edit ' : 'Tambah ') + meta.label;
            if (subEl) subEl.textContent = meta.subtitle;

            openModal('modal-master-form');

            // Fokuskan input pertama yang bisa diisi
            setTimeout(() => {
                const firstInput = container.querySelector('input:not([type="hidden"]):not([readonly]):not([type="file"]), select');
                if (firstInput) firstInput.focus();
            }, 90);
        }

        function closeMasterFormModal() {
            const activeType = _activeMasterFormType;
            _activeMasterFormType = null;
            closeModal('modal-master-form');
            if (activeType) {
                setTimeout(() => {
                    if (_activeMasterFormType !== activeType) {
                        const c = document.getElementById(`form-container-${activeType}`);
                        if (c) c.classList.add('hidden');
                    }
                }, 190);
            }
        }

        function toggleMasterForm(type) {
            const modalEl = document.getElementById('modal-master-form');
            const isSameOpen = modalEl && !modalEl.classList.contains('hidden') && _activeMasterFormType === type;
            if (isSameOpen) {
                closeMasterFormModal();
                return;
            }

            const perms = getCurrentUserPermissions();
            const isAllowed = (type === 'users' || type === 'tahun') ? perms.canManageUsers : (perms.masterAllowed && perms.masterAllowed.includes(type));
            if (currentUser && !isAllowed) {
                showToast(`Peran ${perms.label} tidak memiliki hak menambah data master ${type}.`, 'error');
                return;
            }
            if (type === 'kegiatan' && isActiveYearLocked()) {
                showToast('Tahun Anggaran ' + currentActiveYear + ' sedang DIKUNCI (Mode Arsip). Tidak dapat menambah kegiatan.', 'warning');
                return;
            }

            const container = document.getElementById(`form-container-${type}`);
            if (!container) return;

            const titleInside = document.getElementById(`form-title-${type}`);
            if (titleInside) titleInside.textContent = type === 'tahun' ? 'Perekaman Tahun Anggaran Baru' : `Perekaman ${type.toUpperCase()} Baru`;
            const idInput = document.getElementById(`m-${type}-id`);
            if (idInput) idInput.value = '';

            const inputs = container.querySelectorAll('input, select');
            inputs.forEach(input => {
                if (input.id !== `m-${type}-kode` && input.id !== 'm-kegiatan-tahun') {
                    input.value = '';
                }
            });

            const kodeInput = document.getElementById(`m-${type}-kode`);
            if (kodeInput) {
                let prefix = type === 'kegiatan' ? 'KEG-' : type === 'pejabat' ? 'PEJ-' : type === 'pelaksana' ? 'PKA-' : type === 'tpk' ? 'TPK-' : type === 'supplier' ? 'SPL-' : 'BRG-';
                let currentLen = (appState[type] || []).length + 1;
                kodeInput.value = prefix + String(currentLen).padStart(2, '0');
            }

            if (type === 'kegiatan') {
                populateSelectOptions('m-kegiatan-pelaksana', appState.pelaksana, 'id', 'nama', '-- Pilih Pelaksana --');
                resetSumberDanaKegiatanUI();
                const kegYrEl = document.getElementById('m-kegiatan-tahun');
                if (kegYrEl) kegYrEl.value = currentActiveYear || new Date().getFullYear();
                const stEl = document.getElementById('m-kegiatan-status-pelaksanaan');
                if (stEl) stEl.value = 'Aktif';
                updateMasterKegiatanPaguCheck();
            } else if (type === 'pejabat') {
                const jabEl = document.getElementById('m-pejabat-jabatan');
                if (jabEl && !jabEl.value) jabEl.value = 'Kepala Desa';
            } else if (type === 'pelaksana') {
                const jabPelEl = document.getElementById('m-pelaksana-jabatan');
                if (jabPelEl && !jabPelEl.value) jabPelEl.value = 'Kasi Kesejahteraan';
            } else if (type === 'barang') {
                populateSelectOptions('m-barang-supplier', appState.supplier, 'id', 'nama', '-- Pilih Supplier --');
            } else if (type === 'supplier') {
                document.getElementById('m-supplier-kop').value = '';
                document.getElementById('m-supplier-kop-data').value = '';
                document.getElementById('m-supplier-kop-preview').classList.add('hidden');
            } else if (type === 'users') {
                const roleEl = document.getElementById('m-users-role');
                const statusEl = document.getElementById('m-users-status');
                if (roleEl && !roleEl.value) roleEl.value = 'Operator SPJ Desa';
                if (statusEl && !statusEl.value) statusEl.value = 'aktif';
            } else if (type === 'tahun') {
                const existingYrs = (appState.tahun_anggaran || []).map(t => Number(t.tahun)).filter(y => y >= 2000 && y <= 2100);
                const maxYr = existingYrs.length > 0 ? Math.max.apply(null, existingYrs) : (currentActiveYear || new Date().getFullYear());
                const nextYr = maxYr + 1;
                document.getElementById('m-tahun-tahun').value = nextYr;
                document.getElementById('m-tahun-keterangan').value = 'APBDes Tahun Anggaran ' + nextYr;
                document.getElementById('m-tahun-status').value = 'aktif';
            }

            openMasterFormModal(type, false);
        }

        // --- Helper Sumber Dana Kegiatan (Pilihan Standar / Ketik Manual) ---
        function resetSumberDanaKegiatanUI() {
            const selectEl = document.getElementById('m-kegiatan-sumber-select');
            const manualEl = document.getElementById('m-kegiatan-sumber-manual');
            const hiddenEl = document.getElementById('m-kegiatan-sumber');
            const manualContainer = document.getElementById('container-sumber-manual');
            const btnText = document.getElementById('text-toggle-manual-sumber');

            if (selectEl) selectEl.value = 'DDS (Dana Desa)';
            if (manualEl) manualEl.value = '';
            if (hiddenEl) hiddenEl.value = 'DDS (Dana Desa)';
            if (manualContainer) manualContainer.classList.add('hidden');
            if (btnText) btnText.textContent = 'Tulis Manual';
        }

        function onSumberDanaSelectChange(val) {
            const manualContainer = document.getElementById('container-sumber-manual');
            const manualEl = document.getElementById('m-kegiatan-sumber-manual');
            const hiddenEl = document.getElementById('m-kegiatan-sumber');
            const btnText = document.getElementById('text-toggle-manual-sumber');

            if (val === '__MANUAL__') {
                if (manualContainer) manualContainer.classList.remove('hidden');
                if (manualEl) {
                    manualEl.focus();
                    if (hiddenEl) hiddenEl.value = manualEl.value.trim();
                }
                if (btnText) btnText.textContent = 'Pilih Dropdown';
            } else {
                if (manualContainer) manualContainer.classList.add('hidden');
                if (hiddenEl) hiddenEl.value = val;
                if (btnText) btnText.textContent = 'Tulis Manual';
            }
        }

        function toggleManualSumberDana() {
            const manualContainer = document.getElementById('container-sumber-manual');
            const selectEl = document.getElementById('m-kegiatan-sumber-select');
            const manualEl = document.getElementById('m-kegiatan-sumber-manual');
            const hiddenEl = document.getElementById('m-kegiatan-sumber');
            const btnText = document.getElementById('text-toggle-manual-sumber');

            const isCurrentlyManual = manualContainer && !manualContainer.classList.contains('hidden');

            if (isCurrentlyManual) {
                if (manualContainer) manualContainer.classList.add('hidden');
                if (selectEl) {
                    selectEl.value = 'DDS (Dana Desa)';
                    if (hiddenEl) hiddenEl.value = selectEl.value;
                }
                if (btnText) btnText.textContent = 'Tulis Manual';
            } else {
                if (manualContainer) manualContainer.classList.remove('hidden');
                if (selectEl) selectEl.value = '__MANUAL__';
                if (manualEl) {
                    manualEl.focus();
                    if (hiddenEl) hiddenEl.value = manualEl.value.trim();
                }
                if (btnText) btnText.textContent = 'Pilih Dropdown';
            }
        }

        function setSumberDanaKegiatanUI(sumberValue) {
            const selectEl = document.getElementById('m-kegiatan-sumber-select');
            const manualEl = document.getElementById('m-kegiatan-sumber-manual');
            const hiddenEl = document.getElementById('m-kegiatan-sumber');
            const manualContainer = document.getElementById('container-sumber-manual');
            const btnText = document.getElementById('text-toggle-manual-sumber');

            if (hiddenEl) hiddenEl.value = sumberValue || '';

            let matchInOptions = false;
            if (selectEl) {
                for (let i = 0; i < selectEl.options.length; i++) {
                    if (selectEl.options[i].value === sumberValue && selectEl.options[i].value !== '__MANUAL__') {
                        matchInOptions = true;
                        break;
                    }
                }
            }

            if (matchInOptions) {
                if (selectEl) selectEl.value = sumberValue;
                if (manualEl) manualEl.value = '';
                if (manualContainer) manualContainer.classList.add('hidden');
                if (btnText) btnText.textContent = 'Tulis Manual';
            } else {
                if (selectEl) selectEl.value = '__MANUAL__';
                if (manualEl) manualEl.value = sumberValue || '';
                if (manualContainer) manualContainer.classList.remove('hidden');
                if (btnText) btnText.textContent = 'Pilih Dropdown';
            }
        }

        function editMaster(type, id, skipConfirm) {
            const perms = getCurrentUserPermissions();
            if (currentUser && (!perms.masterAllowed || !perms.masterAllowed.includes(type))) {
                showToast(`Peran ${perms.label} tidak memiliki hak mengedit master data ${type}.`, 'error');
                return;
            }
            if (type === 'kegiatan' && isActiveYearLocked()) {
                showToast('Tahun Anggaran ' + currentActiveYear + ' sedang DIKUNCI (Mode Arsip). Tidak dapat mengedit kegiatan.', 'warning');
                return;
            }

            const list = appState[type] || [];
            const match = list.find(x => x.id === id);
            if (!match) return;

            if (!skipConfirm) {
                confirmMasterAction('edit', type, match, () => editMaster(type, id, true));
                return;
            }

            document.getElementById(`form-title-${type}`).textContent = `Edit Data ${type.toUpperCase()}`;
            document.getElementById(`m-${type}-id`).value = match.id;
            document.getElementById(`m-${type}-kode`).value = match.kode;

            if (type === 'kegiatan') {
                populateSelectOptions('m-kegiatan-pelaksana', appState.pelaksana, 'id', 'nama');
                document.getElementById('m-kegiatan-nama').value = match.nama;
                const lokEl = document.getElementById('m-kegiatan-lokasi');
                if (lokEl) lokEl.value = match.lokasi || '';
                document.getElementById('m-kegiatan-pagu').value = match.pagu;
                const matEl = document.getElementById('m-kegiatan-pagu-material');
                const hokEl = document.getElementById('m-kegiatan-pagu-hok');
                if (matEl) matEl.value = (match.paguMaterial !== '' && match.paguMaterial !== undefined && match.paguMaterial !== null) ? match.paguMaterial : '';
                if (hokEl) hokEl.value = (match.paguHok !== '' && match.paguHok !== undefined && match.paguHok !== null) ? match.paguHok : '';
                const rPEl = document.getElementById('m-kegiatan-rencana-p');
                const rLEl = document.getElementById('m-kegiatan-rencana-l');
                const rTEl = document.getElementById('m-kegiatan-rencana-t');
                const rUEl = document.getElementById('m-kegiatan-rencana-unit');
                if (rPEl) rPEl.value = (match.rencanaP !== '' && match.rencanaP !== undefined && match.rencanaP !== null) ? match.rencanaP : '';
                if (rLEl) rLEl.value = (match.rencanaL !== '' && match.rencanaL !== undefined && match.rencanaL !== null) ? match.rencanaL : '';
                if (rTEl) rTEl.value = (match.rencanaT !== '' && match.rencanaT !== undefined && match.rencanaT !== null) ? match.rencanaT : '';
                if (rUEl) rUEl.value = match.rencanaUnit || '';
                setSumberDanaKegiatanUI(match.sumber);
                document.getElementById('m-kegiatan-pelaksana').value = match.pelaksanaId;
                document.getElementById('m-kegiatan-tahun').value = match.tahun;
                const stEl = document.getElementById('m-kegiatan-status-pelaksanaan');
                if (stEl) stEl.value = (match.statusPelaksanaan === 'Tidak Dilaksanakan') ? 'Tidak Dilaksanakan' : 'Aktif';
                updateMasterKegiatanPaguCheck();
            } else if (type === 'pejabat') {
                document.getElementById('m-pejabat-nama').value = match.nama;
                document.getElementById('m-pejabat-jabatan').value = match.jabatan;
            } else if (type === 'pelaksana') {
                document.getElementById('m-pelaksana-nama').value = match.nama;
                document.getElementById('m-pelaksana-jabatan').value = match.jabatan;
                document.getElementById('m-pelaksana-sk').value = match.noSk;
                document.getElementById('m-pelaksana-tglsk').value = match.tglSk;
            } else if (type === 'tpk') {
                document.getElementById('m-tpk-nama').value = match.nama;
                document.getElementById('m-tpk-ketua').value = match.ketua;
                document.getElementById('m-tpk-sekretaris').value = match.sekretaris;
                document.getElementById('m-tpk-anggota').value = match.anggota;
                document.getElementById('m-tpk-sk').value = match.noSk;
                document.getElementById('m-tpk-tglsk').value = match.tglSk;
            } else if (type === 'supplier') {
                document.getElementById('m-supplier-nama').value = match.nama;
                document.getElementById('m-supplier-pemilik').value = match.pemilik;
                document.getElementById('m-supplier-hp').value = match.hp;
                document.getElementById('m-supplier-bank').value = match.bank;
                document.getElementById('m-supplier-namarek').value = match.namaRek;
                document.getElementById('m-supplier-norek').value = match.noRek;
                document.getElementById('m-supplier-alamat-lengkap').value = match.alamatLengkap;
                document.getElementById('m-supplier-alamat-singkat').value = match.alamatSingkat;
                document.getElementById('m-supplier-kop-data').value = match.kopSurat || '';
                const previewEl = document.getElementById('m-supplier-kop-preview');
                if (match.kopSurat) {
                    previewEl.innerHTML = `<a href="${match.kopSurat}" target="_blank" class="underline hover:text-teal-800 font-bold">✓ Kop Surat Terpasang (Lihat Google Drive)</a>`;
                    previewEl.classList.remove('hidden');
                } else {
                    previewEl.classList.add('hidden');
                }
            } else if (type === 'barang') {
                populateSelectOptions('m-barang-supplier', appState.supplier, 'id', 'nama');
                document.getElementById('m-barang-supplier').value = match.supplierId;
                document.getElementById('m-barang-nama').value = match.nama;
                document.getElementById('m-barang-satuan').value = match.satuan;
                document.getElementById('m-barang-harga').value = match.harga;
            }

            openMasterFormModal(type, true);
        }

        function updateMasterKegiatanPaguCheck() {
            const box = document.getElementById('m-kegiatan-pagu-check');
            const saveBtn = document.getElementById('btn-save-master-kegiatan');
            if (!box) return;
            const totalPagu = Number(document.getElementById('m-kegiatan-pagu')?.value) || 0;
            const rawMat = (document.getElementById('m-kegiatan-pagu-material')?.value || '').trim();
            const rawHok = (document.getElementById('m-kegiatan-pagu-hok')?.value || '').trim();
            const paguMat = rawMat !== '' ? (Number(rawMat) || 0) : 0;
            const paguHok = rawHok !== '' ? (Number(rawHok) || 0) : 0;

            const setBtnLocked = function (locked, label) {
                if (!saveBtn) return;
                saveBtn.disabled = !!locked;
                if (locked) {
                    saveBtn.className = 'px-4 py-1 bg-rose-400 text-white rounded font-semibold text-[10px] cursor-not-allowed opacity-85';
                    saveBtn.textContent = label || 'Sisa Pagu Harus Rp 0';
                } else {
                    saveBtn.className = 'px-4 py-1 bg-teal-600 hover:bg-teal-700 text-white rounded font-semibold text-[10px]';
                    saveBtn.textContent = 'Simpan Data';
                }
            };

            if (rawMat === '' && rawHok === '') {
                box.classList.add('hidden');
                setBtnLocked(false);
                return;
            }

            const sumSub = paguMat + paguHok;
            const selisih = totalPagu - sumSub;
            box.classList.remove('hidden');

            if (totalPagu > 0 && selisih < 0) {
                box.className = 'px-3 py-2 rounded border text-[11px] font-semibold bg-rose-50 border-rose-300 text-rose-700';
                box.innerHTML = `<i class="fa-solid fa-triangle-exclamation mr-1"></i> Total Material + Upah (<strong>${formatRupiah(sumSub)}</strong>) melebihi Pagu Kegiatan (<strong>${formatRupiah(totalPagu)}</strong>) sebesar <strong>${formatRupiah(Math.abs(selisih))}</strong>. Sisa harus <strong>Rp 0</strong> agar bisa disimpan!`;
                setBtnLocked(true, 'Melebihi Pagu (Sisa ≠ 0)');
            } else if (totalPagu > 0 && selisih > 0) {
                box.className = 'px-3 py-2 rounded border text-[11px] font-semibold bg-rose-50 border-rose-300 text-rose-700';
                box.innerHTML = `<i class="fa-solid fa-triangle-exclamation mr-1"></i> Total Material + Upah (<strong>${formatRupiah(sumSub)}</strong>) belum sesuai Pagu Kegiatan (<strong>${formatRupiah(totalPagu)}</strong>). Masih ada sisa <strong>${formatRupiah(selisih)}</strong> — sisa harus <strong>Rp 0</strong> agar bisa disimpan!`;
                setBtnLocked(true, 'Belum Sesuai Pagu (Sisa ≠ 0)');
            } else if (totalPagu > 0 && selisih === 0) {
                box.className = 'px-3 py-2 rounded border text-[11px] font-semibold bg-emerald-50 border-emerald-300 text-emerald-800';
                box.innerHTML = `<i class="fa-solid fa-circle-check mr-1 text-emerald-600"></i> Sesuai Pagu! Material (<strong>${formatRupiah(paguMat)}</strong>) + Upah (<strong>${formatRupiah(paguHok)}</strong>) = <strong>${formatRupiah(sumSub)}</strong> &bull; Sisa: <strong>Rp 0</strong> (Siap Disimpan).`;
                setBtnLocked(false);
            } else {
                box.className = 'px-3 py-2 rounded border text-[11px] font-semibold bg-amber-50 border-amber-300 text-amber-800';
                box.innerHTML = `<i class="fa-solid fa-circle-info mr-1"></i> Isi Nilai Anggaran (Pagu) terlebih dahulu agar kecocokan Material + Upah dapat diverifikasi.`;
                setBtnLocked(true, 'Isi Nilai Pagu Dulu');
            }
        }

        function saveMasterKegiatan() {
            const manualContainer = document.getElementById('container-sumber-manual');
            const isManual = manualContainer && !manualContainer.classList.contains('hidden');
            let sumberVal = '';

            if (isManual) {
                sumberVal = (document.getElementById('m-kegiatan-sumber-manual').value || '').trim();
                if (!sumberVal) {
                    showToast('Harap isi nama Sumber Dana manual!', 'warning');
                    document.getElementById('m-kegiatan-sumber-manual').focus();
                    return;
                }
            } else {
                sumberVal = document.getElementById('m-kegiatan-sumber-select').value;
            }
            document.getElementById('m-kegiatan-sumber').value = sumberVal;

            const editId = document.getElementById('m-kegiatan-id').value;
            const existingKeg = editId ? (appState.kegiatan || []).find(k => k.id === editId) : null;

            const rawPaguMat = (document.getElementById('m-kegiatan-pagu-material')?.value || '').trim();
            const rawPaguHok = (document.getElementById('m-kegiatan-pagu-hok')?.value || '').trim();
            const paguTotalVal = Number(document.getElementById('m-kegiatan-pagu').value) || 0;
            const paguMatVal = rawPaguMat !== '' ? Math.max(0, Number(rawPaguMat) || 0) : '';
            const paguHokVal = rawPaguHok !== '' ? Math.max(0, Number(rawPaguHok) || 0) : '';

            if ((rawPaguMat !== '' || rawPaguHok !== '') && paguTotalVal > 0) {
                const sumMatHok = (Number(paguMatVal) || 0) + (Number(paguHokVal) || 0);
                const selisihPagu = paguTotalVal - sumMatHok;
                if (selisihPagu !== 0) {
                    const ketSelisih = selisihPagu > 0
                        ? `masih tersisa ${formatRupiah(selisihPagu)}`
                        : `melebihi pagu sebesar ${formatRupiah(Math.abs(selisihPagu))}`;
                    showToast(`Tidak dapat disimpan! Total Pagu Material + Upah (${formatRupiah(sumMatHok)}) belum sesuai Nilai Anggaran (${formatRupiah(paguTotalVal)}) — ${ketSelisih}. Sisa harus Rp 0.`, 'error');
                    return;
                }
            }

            const parseOptDim = function (elId, fallbackVal) {
                const el = document.getElementById(elId);
                if (!el) return fallbackVal ?? '';
                const raw = String(el.value || '').trim();
                if (raw === '') return '';
                const num = Number(raw);
                return isNaN(num) ? '' : num;
            };
            const rencanaPVal = parseOptDim('m-kegiatan-rencana-p', existingKeg ? existingKeg.rencanaP : '');
            const rencanaLVal = parseOptDim('m-kegiatan-rencana-l', existingKeg ? existingKeg.rencanaL : '');
            const rencanaTVal = parseOptDim('m-kegiatan-rencana-t', existingKeg ? existingKeg.rencanaT : '');
            const rencanaUnitEl = document.getElementById('m-kegiatan-rencana-unit');
            const rencanaUnitVal = rencanaUnitEl ? String(rencanaUnitEl.value || '').trim() : (existingKeg ? (existingKeg.rencanaUnit || '') : '');

            const payload = {
                id: editId || 'keg-' + Date.now().toString(),
                kode: document.getElementById('m-kegiatan-kode').value,
                nama: document.getElementById('m-kegiatan-nama').value,
                pagu: paguTotalVal,
                sumber: sumberVal,
                pelaksanaId: document.getElementById('m-kegiatan-pelaksana').value,
                tahun: Number(document.getElementById('m-kegiatan-tahun').value),
                isFisik: existingKeg ? (existingKeg.isFisik || '') : '',
                lokasi: (document.getElementById('m-kegiatan-lokasi')?.value || '').trim(),
                paguMaterial: paguMatVal,
                paguHok: paguHokVal,
                rencanaP: rencanaPVal,
                rencanaL: rencanaLVal,
                rencanaT: rencanaTVal,
                rencanaUnit: rencanaUnitVal,
                realisasiP: existingKeg ? (existingKeg.realisasiP ?? '') : '',
                realisasiL: existingKeg ? (existingKeg.realisasiL ?? '') : '',
                realisasiT: existingKeg ? (existingKeg.realisasiT ?? '') : '',
                realisasiUnit: existingKeg ? (existingKeg.realisasiUnit || '') : '',
                statusPelaksanaan: (document.getElementById('m-kegiatan-status-pelaksanaan') && document.getElementById('m-kegiatan-status-pelaksanaan').value) || 'Aktif'
            };

            if (!payload.nama || !payload.pagu || !payload.sumber) {
                showToast('Mohon lengkapi Nama Kegiatan, Nilai Anggaran, dan Sumber Dana!', 'warning');
                return;
            }

            submitMasterCloud('kegiatan', schemas.kegiatan, payload);
        }

        function saveMasterPejabat() {
            const payload = {
                id: document.getElementById('m-pejabat-id').value || 'pej-' + Date.now().toString(),
                kode: document.getElementById('m-pejabat-kode').value,
                nama: document.getElementById('m-pejabat-nama').value,
                jabatan: document.getElementById('m-pejabat-jabatan').value
            };
            submitMasterCloud('pejabat', schemas.pejabat, payload);
        }

        function saveMasterPelaksana() {
            const payload = {
                id: document.getElementById('m-pelaksana-id').value || 'pel-' + Date.now().toString(),
                kode: document.getElementById('m-pelaksana-kode').value,
                nama: document.getElementById('m-pelaksana-nama').value,
                jabatan: document.getElementById('m-pelaksana-jabatan').value,
                noSk: document.getElementById('m-pelaksana-sk').value,
                tglSk: document.getElementById('m-pelaksana-tglsk').value
            };
            submitMasterCloud('pelaksana', schemas.pelaksana, payload);
        }

        function saveMasterTpk() {
            const payload = {
                id: document.getElementById('m-tpk-id').value || 'tpk-' + Date.now().toString(),
                kode: document.getElementById('m-tpk-kode').value,
                nama: document.getElementById('m-tpk-nama').value,
                ketua: document.getElementById('m-tpk-ketua').value,
                sekretaris: document.getElementById('m-tpk-sekretaris').value,
                anggota: document.getElementById('m-tpk-anggota').value,
                noSk: document.getElementById('m-tpk-sk').value,
                tglSk: document.getElementById('m-tpk-tglsk').value
            };
            submitMasterCloud('tpk', schemas.tpk, payload);
        }

        function saveMasterSupplier() {
            const supplierId = document.getElementById('m-supplier-id').value || 'sup-' + Date.now().toString();
            const kopData = document.getElementById('m-supplier-kop-data').value || '';

            const payload = {
                id: supplierId,
                kode: document.getElementById('m-supplier-kode').value,
                nama: document.getElementById('m-supplier-nama').value,
                pemilik: document.getElementById('m-supplier-pemilik').value,
                hp: document.getElementById('m-supplier-hp').value,
                bank: document.getElementById('m-supplier-bank').value,
                namaRek: document.getElementById('m-supplier-namarek').value,
                noRek: document.getElementById('m-supplier-norek').value,
                alamatLengkap: document.getElementById('m-supplier-alamat-lengkap').value,
                alamatSingkat: document.getElementById('m-supplier-alamat-singkat').value,
                kopSurat: kopData
            };

            if (kopData.startsWith('data:image')) {
                showLoading(true, 'Mengunggah berkas Kop Surat ke Google Drive...');
                google.script.run
                    .withSuccessHandler(function (res) {
                        if (res.success) {
                            payload.kopSurat = res.url;
                            submitMasterCloud('supplier', schemas.supplier, payload);
                        } else {
                            showLoading(false);
                            showToast('Gagal mengunggah Kop Surat: ' + res.message, 'error');
                        }
                    })
                    .withFailureHandler(function (err) {
                        showLoading(false);
                        showToast('Kesalahan server saat unggah Kop Surat: ' + err.toString(), 'error');
                    })
                    .uploadKopSurat(supplierId, kopData);
            } else {
                submitMasterCloud('supplier', schemas.supplier, payload);
            }
        }

        function handleKopUpload(event) {
            const file = event.target.files[0];
            if (!file) return;
            if (file.size > 5 * 1024 * 1024) {
                showToast('Ukuran berkas Kop Surat terlalu besar (Maksimal 5MB)!', 'error');
                event.target.value = '';
                return;
            }
            const reader = new FileReader();
            reader.onload = function (e) {
                document.getElementById('m-supplier-kop-data').value = e.target.result;
                const previewEl = document.getElementById('m-supplier-kop-preview');
                previewEl.textContent = '✓ Berkas kop surat terpilih siap diunggah ke Drive';
                previewEl.classList.remove('hidden');
            };
            reader.readAsDataURL(file);
        }

        function saveMasterBarang() {
            const payload = {
                id: document.getElementById('m-barang-id').value || 'brg-' + Date.now().toString(),
                kode: document.getElementById('m-barang-kode').value,
                supplierId: document.getElementById('m-barang-supplier').value,
                nama: document.getElementById('m-barang-nama').value,
                satuan: document.getElementById('m-barang-satuan').value,
                harga: Number(document.getElementById('m-barang-harga').value)
            };
            submitMasterCloud('barang', schemas.barang, payload);
        }

        function submitMasterCloud(sheetName, headers, payload) {
            const perms = getCurrentUserPermissions();
            const isAllowed = (sheetName === 'users' || sheetName === 'tahun_anggaran') ? perms.canManageUsers : (perms.masterAllowed && perms.masterAllowed.includes(sheetName));
            if (currentUser && !isAllowed) {
                showToast(`Peran ${perms.label} hanya memiliki hak melihat data dan tidak diizinkan menyimpan data master ${sheetName}.`, 'error');
                return;
            }
            const userRole = currentUser ? (currentUser.role || '') : '';
            showLoading(true, 'Menyimpan ke Google Sheets...');
            google.script.run
                .withSuccessHandler(function (res) {
                    if (res && res.success === false) {
                        showLoading(false);
                        showToast(res.message || 'Gagal menyimpan data.', 'error');
                        return;
                    }
                    closeMasterFormModal();
                    refreshCloudData();
                })
                .withFailureHandler(function (err) {
                    showLoading(false);
                    showToast('Gagal menyimpan ke Google Sheets: ' + err.toString(), 'error');
                })
                .saveItem(sheetName, headers, payload, userRole);
        }

        function renderMasterTables() {
            const perms = getCurrentUserPermissions();
            const canDelete = perms.canDelete;

            // Render Kegiatan
            let htmlKeg = '';
            const incompleteActiveNames = [];
            appState.kegiatan.forEach((x, index) => {
                const pel = appState.pelaksana.find(p => p.id === x.pelaksanaId);
                const usage = getKegiatanBudgetUsage(x.id);

                let sisaClass = 'text-emerald-700 font-bold';
                let sisaBadge = '';
                if (usage.remaining < 0) {
                    sisaClass = 'text-rose-600 font-black';
                    sisaBadge = `<span class="inline-block px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[9px] font-extrabold ml-1 animate-pulse"><i class="fa-solid fa-triangle-exclamation mr-0.5"></i>Over</span>`;
                } else if (usage.percent >= 90) {
                    sisaClass = 'text-amber-600 font-bold';
                }

                const isTidakDilaksanakan = String(x.statusPelaksanaan || '').trim().toLowerCase() === 'tidak dilaksanakan';
                const canEditKeg = perms.masterAllowed && perms.masterAllowed.includes('kegiatan');
                const btnToggleStatus = canEditKeg
                    ? `<button onclick="toggleStatusPelaksanaanKegiatan('${x.id}')" class="${isTidakDilaksanakan ? 'text-emerald-600 hover:text-emerald-800' : 'text-amber-600 hover:text-amber-800'} mx-1" title="${isTidakDilaksanakan ? 'Aktifkan kembali kegiatan ini' : 'Tandai sebagai Tidak Dilaksanakan (keluarkan dari daftar belum dikerjakan)'}"><i class="fa-solid ${isTidakDilaksanakan ? 'fa-rotate-left' : 'fa-ban'}"></i></button>`
                    : '';
                const btnEdit = canEditKeg ? `<button onclick="editMaster('kegiatan', '${x.id}')" class="text-blue-500 hover:text-blue-700 mx-1" title="Edit"><i class="fa-solid fa-pen"></i></button>` : '';
                const btnDel = canDelete ? `<button onclick="deleteItem('kegiatan', '${x.id}')" class="text-rose-500 hover:text-rose-700 mx-1" title="Hapus"><i class="fa-solid fa-trash-can"></i></button>` : '';
                const actionsContent = (btnToggleStatus || btnEdit || btnDel) ? `${btnToggleStatus}${btnEdit}${btnDel}` : '<span class="text-[10px] text-slate-400 font-mono">-</span>';
                const statusTagHtml = isTidakDilaksanakan
                    ? `<span class="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded bg-slate-200 text-slate-700 text-[9.5px] font-bold uppercase"><i class="fa-solid fa-ban text-[8.5px] text-rose-500"></i> Tidak Dilaksanakan</span>`
                    : '';

                const pMatNum = Number(x.paguMaterial) || 0;
                const pHokNum = Number(x.paguHok) || 0;
                const subPaguHtml = (pMatNum > 0 || pHokNum > 0)
                    ? `<div class="text-[9.5px] font-normal text-slate-400 mt-0.5 space-y-0.5">
                           ${pMatNum > 0 ? `<div><span class="text-blue-600 font-semibold">Mat:</span> ${formatRupiah(pMatNum)}</div>` : ''}
                           ${pHokNum > 0 ? `<div><span class="text-emerald-600 font-semibold">Upah:</span> ${formatRupiah(pHokNum)}</div>` : ''}
                       </div>`
                    : '';

                const volParts = [x.rencanaP, x.rencanaL, x.rencanaT].filter(v => v !== '' && v !== undefined && v !== null && Number(v) > 0);
                const volTagHtml = volParts.length > 0
                    ? `<span class="inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[9.5px] font-mono font-semibold"><i class="fa-solid fa-ruler-combined text-[8.5px]"></i> Vol: ${volParts.join(' &times; ')}${x.rencanaUnit ? ' ' + x.rencanaUnit : ''}</span>`
                    : '';
                const lokTagHtml = x.lokasi
                    ? `<span class="inline-flex items-center gap-1 mt-1 ml-1 px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[9.5px] font-semibold"><i class="fa-solid fa-location-dot text-[8.5px]"></i> ${x.lokasi}</span>`
                    : '';

                const missingFields = (typeof getKegiatanMissingFields === 'function') ? getKegiatanMissingFields(x) : [];
                if (!isTidakDilaksanakan && missingFields.length > 0) {
                    incompleteActiveNames.push(x.nama);
                }
                const missingTagHtml = (!isTidakDilaksanakan && missingFields.length > 0)
                    ? `<button type="button" onclick="editMaster('kegiatan', '${x.id}', true)" class="inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 text-[9.5px] font-semibold transition-colors text-left" title="Klik untuk melengkapi rincian kegiatan ini"><i class="fa-solid fa-triangle-exclamation text-amber-600 text-[8.5px]"></i> Belum lengkap: ${missingFields.join(', ')}</button>`
                    : '';

                htmlKeg += `
                    <tr class="hover:bg-slate-50 ${isTidakDilaksanakan ? 'bg-slate-50/80 opacity-80' : ''}">
                        <td class="p-2 border-b border-slate-100 text-center">${index + 1}</td>
                        <td class="p-2 border-b border-slate-100 font-mono font-semibold">${x.kode}</td>
                        <td class="p-2 border-b border-slate-100 font-bold ${isTidakDilaksanakan ? 'text-slate-500' : ''}"><span class="${isTidakDilaksanakan ? 'line-through' : ''}">${x.nama}</span>${(volTagHtml || lokTagHtml) ? '<br>' + volTagHtml + lokTagHtml : ''}${missingTagHtml ? '<br>' + missingTagHtml : ''}${statusTagHtml ? '<br>' + statusTagHtml : ''}</td>
                        <td class="p-2 border-b border-slate-100 text-right font-semibold text-slate-700">${formatRupiah(x.pagu)}${subPaguHtml}</td>
                        <td class="p-2 border-b border-slate-100 text-right font-semibold text-slate-500">${formatRupiah(usage.used)}</td>
                        <td class="p-2 border-b border-slate-100 text-right ${sisaClass}">${formatRupiah(usage.remaining)}${sisaBadge}</td>
                        <td class="p-2 border-b border-slate-100">${x.sumber}</td>
                        <td class="p-2 border-b border-slate-100">${pel ? pel.nama : '-'}</td>
                        <td class="p-2 border-b border-slate-100 text-center">${x.tahun}</td>
                        <td class="p-2 border-b border-slate-100 text-center">
                            <button onclick="viewLaporanKegiatan('${x.nama}')" class="text-emerald-600 hover:text-emerald-800 mx-1" title="Lihat Laporan Realisasi Detail"><i class="fa-solid fa-file-invoice-dollar text-sm"></i></button>
                            ${actionsContent}
                        </td>
                    </tr>
                `;
            });
            document.getElementById('table-master-kegiatan').innerHTML = htmlKeg || '<tr><td colspan="10" class="p-4 text-center text-slate-400">Belum ada data.</td></tr>';

            const incompleteAlertEl = document.getElementById('master-kegiatan-incomplete-alert');
            if (incompleteAlertEl) {
                if (incompleteActiveNames.length > 0) {
                    const previewNames = incompleteActiveNames.slice(0, 3).map(n => `<strong>${n}</strong>`).join(', ');
                    const moreStr = incompleteActiveNames.length > 3 ? ` dan ${incompleteActiveNames.length - 3} kegiatan lainnya` : '';
                    incompleteAlertEl.innerHTML = `
                        <i class="fa-solid fa-triangle-exclamation text-amber-600 text-sm mt-0.5 shrink-0"></i>
                        <div class="leading-relaxed">
                            <strong>Perhatian (${incompleteActiveNames.length} Kegiatan Belum Lengkap):</strong>
                            ${previewNames}${moreStr} belum memiliki rincian lengkap <em>Pagu Material/Bahan Baku, Pagu Upah/Tenaga, Volume Rencana, atau Lokasi/Dusun</em>. Klik badge kuning pada baris kegiatan untuk melengkapinya.
                        </div>
                    `;
                    incompleteAlertEl.classList.remove('hidden');
                } else {
                    incompleteAlertEl.classList.add('hidden');
                }
            }

            // Render Pejabat
            let htmlPej = '';
            appState.pejabat.forEach((x, index) => {
                const canEditPej = perms.masterAllowed && perms.masterAllowed.includes('pejabat');
                const btnEdit = canEditPej ? `<button onclick="editMaster('pejabat', '${x.id}')" class="text-blue-500 hover:text-blue-700 mx-1"><i class="fa-solid fa-pen"></i></button>` : '';
                const btnDel = canDelete ? `<button onclick="deleteItem('pejabat', '${x.id}')" class="text-rose-500 hover:text-rose-700 mx-1"><i class="fa-solid fa-trash-can"></i></button>` : '';
                const actionsContent = (btnEdit || btnDel) ? `${btnEdit}${btnDel}` : '<span class="text-[10px] text-slate-400 font-mono">-</span>';

                htmlPej += `
                    <tr class="hover:bg-slate-50">
                        <td class="p-2 border-b border-slate-100 text-center">${index + 1}</td>
                        <td class="p-2 border-b border-slate-100 font-mono font-semibold">${x.kode}</td>
                        <td class="p-2 border-b border-slate-100 font-bold">${x.nama}</td>
                        <td class="p-2 border-b border-slate-100">${x.jabatan}</td>
                        <td class="p-2 border-b border-slate-100 text-center">
                            ${actionsContent}
                        </td>
                    </tr>
                `;
            });
            document.getElementById('table-master-pejabat').innerHTML = htmlPej || '<tr><td colspan="5" class="p-4 text-center text-slate-400">Belum ada data.</td></tr>';

            // Render Pelaksana
            let htmlPel = '';
            appState.pelaksana.forEach((x, index) => {
                const canEditPel = perms.masterAllowed && perms.masterAllowed.includes('pelaksana');
                const btnEdit = canEditPel ? `<button onclick="editMaster('pelaksana', '${x.id}')" class="text-blue-500 hover:text-blue-700 mx-1"><i class="fa-solid fa-pen"></i></button>` : '';
                const btnDel = canDelete ? `<button onclick="deleteItem('pelaksana', '${x.id}')" class="text-rose-500 hover:text-rose-700 mx-1"><i class="fa-solid fa-trash-can"></i></button>` : '';
                const actionsContent = (btnEdit || btnDel) ? `${btnEdit}${btnDel}` : '<span class="text-[10px] text-slate-400 font-mono">-</span>';

                htmlPel += `
                    <tr class="hover:bg-slate-50">
                        <td class="p-2 border-b border-slate-100 text-center">${index + 1}</td>
                        <td class="p-2 border-b border-slate-100 font-mono font-semibold">${x.kode}</td>
                        <td class="p-2 border-b border-slate-100 font-bold">${x.nama}</td>
                        <td class="p-2 border-b border-slate-100">${x.jabatan}</td>
                        <td class="p-2 border-b border-slate-100 font-mono">${x.noSk}</td>
                        <td class="p-2 border-b border-slate-100">${formatDateIndonesia(x.tglSk)}</td>
                        <td class="p-2 border-b border-slate-100 text-center">
                            ${actionsContent}
                        </td>
                    </tr>
                `;
            });
            document.getElementById('table-master-pelaksana').innerHTML = htmlPel || '<tr><td colspan="7" class="p-4 text-center text-slate-400">Belum ada data.</td></tr>';

            // Render TPK
            let htmlTpk = '';
            appState.tpk.forEach((x, index) => {
                const canEditTpk = perms.masterAllowed && perms.masterAllowed.includes('tpk');
                const btnEdit = canEditTpk ? `<button onclick="editMaster('tpk', '${x.id}')" class="text-blue-500 hover:text-blue-700 mx-1"><i class="fa-solid fa-pen"></i></button>` : '';
                const btnDel = canDelete ? `<button onclick="deleteItem('tpk', '${x.id}')" class="text-rose-500 hover:text-rose-700 mx-1"><i class="fa-solid fa-trash-can"></i></button>` : '';
                const actionsContent = (btnEdit || btnDel) ? `${btnEdit}${btnDel}` : '<span class="text-[10px] text-slate-400 font-mono">-</span>';

                htmlTpk += `
                    <tr class="hover:bg-slate-50">
                        <td class="p-2 border-b border-slate-100 text-center">${index + 1}</td>
                        <td class="p-2 border-b border-slate-100 font-mono font-semibold">${x.kode}</td>
                        <td class="p-2 border-b border-slate-100 font-bold">${x.nama}</td>
                        <td class="p-2 border-b border-slate-100 font-semibold">${x.ketua}</td>
                        <td class="p-2 border-b border-slate-100">${x.sekretaris}</td>
                        <td class="p-2 border-b border-slate-100">${x.anggota}</td>
                        <td class="p-2 border-b border-slate-100 font-mono">${x.noSk}</td>
                        <td class="p-2 border-b border-slate-100">${formatDateIndonesia(x.tglSk)}</td>
                        <td class="p-2 border-b border-slate-100 text-center">
                            ${actionsContent}
                        </td>
                    </tr>
                `;
            });
            document.getElementById('table-master-tpk').innerHTML = htmlTpk || '<tr><td colspan="9" class="p-4 text-center text-slate-400">Belum ada data.</td></tr>';

            // Render Supplier
            let htmlSup = '';
            appState.supplier.forEach((x, index) => {
                const canEditSup = perms.masterAllowed && perms.masterAllowed.includes('supplier');
                const btnEdit = canEditSup ? `<button onclick="editMaster('supplier', '${x.id}')" class="text-blue-500 hover:text-blue-700 mx-1"><i class="fa-solid fa-pen"></i></button>` : '';
                const btnDel = canDelete ? `<button onclick="deleteItem('supplier', '${x.id}')" class="text-rose-500 hover:text-rose-700 mx-1"><i class="fa-solid fa-trash-can"></i></button>` : '';
                const actionsContent = (btnEdit || btnDel) ? `${btnEdit}${btnDel}` : '<span class="text-[10px] text-slate-400 font-mono">-</span>';

                htmlSup += `
                    <tr class="hover:bg-slate-50">
                        <td class="p-2 border-b border-slate-100 text-center">${index + 1}</td>
                        <td class="p-2 border-b border-slate-100 font-mono font-semibold">${x.kode}</td>
                        <td class="p-2 border-b border-slate-100 font-bold text-teal-700">${x.nama}</td>
                        <td class="p-2 border-b border-slate-100">${x.pemilik}</td>
                        <td class="p-2 border-b border-slate-100 font-mono">${x.hp}</td>
                        <td class="p-2 border-b border-slate-100">${x.bank} / ${x.noRek}</td>
                        <td class="p-2 border-b border-slate-100 text-slate-500">${x.alamatSingkat}</td>
                        <td class="p-2 border-b border-slate-100 text-center font-bold">
                            ${x.kopSurat ? `<a href="${x.kopSurat}" target="_blank" class="text-teal-600 hover:underline"><i class="fa-solid fa-file-image mr-1"></i>Aktif</a>` : '-'}
                        </td>
                        <td class="p-2 border-b border-slate-100 text-center">
                            ${actionsContent}
                        </td>
                    </tr>
                `;
            });
            document.getElementById('table-master-supplier').innerHTML = htmlSup || '<tr><td colspan="9" class="p-4 text-center text-slate-400">Belum ada data.</td></tr>';

            // Render Barang
            let htmlBrg = '';
            appState.barang.forEach((x, index) => {
                const sup = appState.supplier.find(s => s.id === x.supplierId);
                const canEditBrg = perms.masterAllowed && perms.masterAllowed.includes('barang');
                const btnEdit = canEditBrg ? `<button onclick="editMaster('barang', '${x.id}')" class="text-blue-500 hover:text-blue-700 mx-1"><i class="fa-solid fa-pen"></i></button>` : '';
                const btnDel = canDelete ? `<button onclick="deleteItem('barang', '${x.id}')" class="text-rose-500 hover:text-rose-700 mx-1"><i class="fa-solid fa-trash-can"></i></button>` : '';
                const actionsContent = (btnEdit || btnDel) ? `${btnEdit}${btnDel}` : '<span class="text-[10px] text-slate-400 font-mono">-</span>';

                htmlBrg += `
                    <tr class="hover:bg-slate-50">
                        <td class="p-2 border-b border-slate-100 text-center">${index + 1}</td>
                        <td class="p-2 border-b border-slate-100 font-mono font-semibold">${x.kode}</td>
                        <td class="p-2 border-b border-slate-100 text-teal-700 font-semibold">${sup ? sup.nama : '-'}</td>
                        <td class="p-2 border-b border-slate-100 font-bold">${x.nama}</td>
                        <td class="p-2 border-b border-slate-100">${x.satuan}</td>
                        <td class="p-2 border-b border-slate-100 text-right font-mono font-semibold">${formatRupiah(x.harga)}</td>
                        <td class="p-2 border-b border-slate-100 text-center">
                            ${actionsContent}
                        </td>
                    </tr>
                `;
            });
            const tblBrg = document.getElementById('table-master-barang');
            if (tblBrg) tblBrg.innerHTML = htmlBrg || '<tr><td colspan="7" class="p-4 text-center text-slate-400">Belum ada data.</td></tr>';

            // Render Users & Akses
            let htmlUsers = '';
            (appState.users || []).forEach((u, index) => {
                const isAktif = String(u.status || 'aktif').toLowerCase() === 'aktif';
                const statusBadge = isAktif
                    ? '<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">Aktif</span>'
                    : '<span class="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-bold">Nonaktif</span>';
                const has2FA = !!u.totpEnabled;
                const badge2FA = has2FA
                    ? '<span class="px-2 py-0.5 rounded-full bg-teal-100 text-teal-800 text-[10px] font-bold"><i class="fa-solid fa-shield-check mr-0.5"></i>Aktif</span>'
                    : '<span class="px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[10px] font-semibold">Belum Setup</span>';
                const safeUser = String(u.username || '').replace(/'/g, "\\'");
                const btnReset2FA = (perms.canManageUsers && has2FA)
                    ? `<button onclick="confirmReset2FA('${u.id}', '${safeUser}')" class="text-amber-600 hover:text-amber-800 mx-1" title="Reset Google Authenticator (2FA)"><i class="fa-solid fa-shield-halved"></i></button>`
                    : '';
                const btnEditU = perms.canManageUsers
                    ? `<button onclick="editMasterUser('${u.id}')" class="text-blue-500 hover:text-blue-700 mx-1" title="Edit Pengguna"><i class="fa-solid fa-pen"></i></button>`
                    : '';
                const btnDelU = (perms.canManageUsers && (!currentUser || currentUser.id !== u.id))
                    ? `<button onclick="deleteItem('users', '${u.id}')" class="text-rose-500 hover:text-rose-700 mx-1" title="Hapus Pengguna"><i class="fa-solid fa-trash-can"></i></button>`
                    : '';

                htmlUsers += `
                    <tr class="hover:bg-slate-50">
                        <td class="p-2 border-b border-slate-100 text-center">${index + 1}</td>
                        <td class="p-2 border-b border-slate-100 font-mono font-bold text-slate-800">${u.username || '-'}</td>
                        <td class="p-2 border-b border-slate-100 font-mono text-slate-400">••••••••</td>
                        <td class="p-2 border-b border-slate-100 font-semibold">${u.nama || '-'}</td>
                        <td class="p-2 border-b border-slate-100"><span class="px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-bold text-[10px]">${u.role || '-'}</span></td>
                        <td class="p-2 border-b border-slate-100 text-center">${statusBadge}</td>
                        <td class="p-2 border-b border-slate-100 text-center">${badge2FA}</td>
                        <td class="p-2 border-b border-slate-100 text-center">
                            ${btnReset2FA}${btnEditU}${btnDelU}
                        </td>
                    </tr>
                `;
            });
            const tblUsers = document.getElementById('table-master-users');
            if (tblUsers) tblUsers.innerHTML = htmlUsers || '<tr><td colspan="8" class="p-4 text-center text-slate-400">Belum ada data pengguna.</td></tr>';

            // Render Master Tahun Anggaran
            let htmlTahun = '';
            (appState.tahun_anggaran || []).forEach((t, index) => {
                const yrNum = Number(t.tahun);
                const isLocked = String(t.status || '').toLowerCase() === 'terkunci';
                const kegCount = (appState.kegiatanCountByYear && appState.kegiatanCountByYear[yrNum]) ? appState.kegiatanCountByYear[yrNum] : 0;
                const statusBadge = isLocked
                    ? '<span class="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-bold"><i class="fa-solid fa-lock mr-1"></i>Terkunci</span>'
                    : '<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold"><i class="fa-solid fa-lock-open mr-1"></i>Aktif</span>';
                const btnToggleLock = perms.canManageUsers
                    ? `<button onclick="toggleLockTahun('${t.id}')" class="${isLocked ? 'text-emerald-600 hover:text-emerald-800' : 'text-amber-600 hover:text-amber-800'} mx-1" title="${isLocked ? 'Buka Kunci Tahun' : 'Kunci Tahun (Tutup Buku)'}"><i class="fa-solid ${isLocked ? 'fa-lock-open' : 'fa-lock'}"></i></button>`
                    : '';
                const btnEditT = perms.canManageUsers
                    ? `<button onclick="editMasterTahun('${t.id}')" class="text-blue-500 hover:text-blue-700 mx-1" title="Edit Tahun Anggaran"><i class="fa-solid fa-pen"></i></button>`
                    : '';
                const btnDelT = (perms.canManageUsers && kegCount === 0)
                    ? `<button onclick="deleteItem('tahun_anggaran', '${t.id}')" class="text-rose-500 hover:text-rose-700 mx-1" title="Hapus Tahun"><i class="fa-solid fa-trash-can"></i></button>`
                    : '';

                htmlTahun += `
                    <tr class="hover:bg-slate-50">
                        <td class="p-2 border-b border-slate-100 text-center">${index + 1}</td>
                        <td class="p-2 border-b border-slate-100 font-mono font-extrabold text-slate-800">${t.tahun || '-'}</td>
                        <td class="p-2 border-b border-slate-100 font-semibold">${t.keterangan || '-'}</td>
                        <td class="p-2 border-b border-slate-100 text-center font-mono font-bold text-slate-600">${kegCount} Kegiatan</td>
                        <td class="p-2 border-b border-slate-100 text-center">${statusBadge}</td>
                        <td class="p-2 border-b border-slate-100 text-center">
                            ${btnToggleLock}${btnEditT}${btnDelT}
                        </td>
                    </tr>
                `;
            });
            const tblTahun = document.getElementById('table-master-tahun');
            if (tblTahun) tblTahun.innerHTML = htmlTahun || '<tr><td colspan="6" class="p-4 text-center text-slate-400">Belum ada data tahun anggaran.</td></tr>';
        }

        // ==================== MASTER USERS & 2FA ====================
        let pendingReset2FAUserId = '';

        function toggleMasterUserPassword() {
            const inp = document.getElementById('m-users-password');
            const eye = document.getElementById('m-users-eye');
            if (!inp) return;
            const isPass = inp.type === 'password';
            inp.type = isPass ? 'text' : 'password';
            if (eye) eye.className = isPass ? 'fa-solid fa-eye-slash text-xs' : 'fa-solid fa-eye text-xs';
        }

        function editMasterUser(id) {
            const perms = getCurrentUserPermissions();
            if (currentUser && !perms.canManageUsers) {
                showToast('Hanya Admin / Kaur Keuangan yang dapat mengedit pengguna.', 'error');
                return;
            }
            const u = (appState.users || []).find(x => x.id === id);
            if (!u) return;
            document.getElementById('form-title-users').textContent = 'Edit Akun Pengguna';
            document.getElementById('m-users-id').value = u.id;
            document.getElementById('m-users-username').value = u.username || '';
            document.getElementById('m-users-password').value = '';
            document.getElementById('m-users-password').placeholder = 'Kosongkan jika tidak ubah sandi';
            document.getElementById('m-users-nama').value = u.nama || '';
            document.getElementById('m-users-role').value = u.role || 'Operator SPJ Desa';
            document.getElementById('m-users-status').value = u.status || 'aktif';
            openMasterFormModal('users', true);
        }

        function saveMasterUser() {
            const perms = getCurrentUserPermissions();
            if (currentUser && !perms.canManageUsers) {
                showToast('Hanya Admin / Kaur Keuangan yang dapat mengelola akun pengguna.', 'error');
                return;
            }
            const editId = document.getElementById('m-users-id').value;
            const existing = editId ? (appState.users || []).find(u => u.id === editId) : null;
            const username = (document.getElementById('m-users-username').value || '').trim();
            const rawPassword = (document.getElementById('m-users-password').value || '').trim();
            const nama = (document.getElementById('m-users-nama').value || '').trim();
            const role = document.getElementById('m-users-role').value;
            const status = document.getElementById('m-users-status').value || 'aktif';

            if (!username || !nama) {
                showToast('Harap lengkapi Username dan Nama Lengkap!', 'warning');
                return;
            }
            if (!existing && rawPassword.length < 6) {
                showToast('Kata sandi pengguna baru minimal 6 karakter!', 'warning');
                return;
            }

            const payload = {
                id: editId || 'usr-' + Date.now().toString(),
                username: username,
                password: rawPassword || (existing ? existing.password : ''),
                nama: nama,
                role: role,
                status: status
            };
            submitMasterCloud('users', schemas.users, payload);
        }

        function confirmReset2FA(userId, username) {
            pendingReset2FAUserId = userId;
            const el = document.getElementById('reset-2fa-username');
            if (el) el.textContent = username || userId;
            openModal('modal-reset-2fa');
        }

        function proceedReset2FA() {
            if (!pendingReset2FAUserId) return;
            const userRole = currentUser ? (currentUser.role || '') : '';
            closeModal('modal-reset-2fa');
            showLoading(true, 'Mereset Google Authenticator (2FA)...');
            google.script.run
                .withSuccessHandler(function (res) {
                    showLoading(false);
                    if (res && res.success) {
                        showToast(res.message || '2FA berhasil direset.', 'success');
                        refreshCloudData();
                    } else {
                        showToast((res && res.message) ? res.message : 'Gagal mereset 2FA.', 'error');
                    }
                })
                .withFailureHandler(function (err) {
                    showLoading(false);
                    showToast('Gagal reset 2FA: ' + err.toString(), 'error');
                })
                .resetUser2FA(pendingReset2FAUserId, userRole);
        }

        // ==================== MASTER TAHUN ANGGARAN ====================
        function editMasterTahun(id) {
            const perms = getCurrentUserPermissions();
            if (currentUser && !perms.canManageUsers) {
                showToast('Hanya Admin / Kaur Keuangan yang dapat mengelola Master Tahun Anggaran.', 'error');
                return;
            }
            const t = (appState.tahun_anggaran || []).find(x => x.id === id);
            if (!t) return;
            document.getElementById('form-title-tahun').textContent = 'Edit Tahun Anggaran';
            document.getElementById('m-tahun-id').value = t.id;
            document.getElementById('m-tahun-tahun').value = t.tahun || '';
            document.getElementById('m-tahun-keterangan').value = t.keterangan || '';
            document.getElementById('m-tahun-status').value = t.status || 'aktif';
            openMasterFormModal('tahun', true);
        }

        function saveMasterTahun() {
            const perms = getCurrentUserPermissions();
            if (currentUser && !perms.canManageUsers) {
                showToast('Hanya Admin / Kaur Keuangan yang dapat menyimpan Master Tahun Anggaran.', 'error');
                return;
            }
            const editId = document.getElementById('m-tahun-id').value;
            const tahunVal = Number(document.getElementById('m-tahun-tahun').value);
            const ketVal = (document.getElementById('m-tahun-keterangan').value || '').trim();
            const statusVal = document.getElementById('m-tahun-status').value || 'aktif';

            if (!tahunVal || tahunVal < 2000 || tahunVal > 2100) {
                showToast('Masukkan 4 digit Tahun Anggaran yang valid (contoh: 2027).', 'warning');
                return;
            }
            const payload = {
                id: editId || 'thn-' + Date.now().toString(),
                tahun: tahunVal,
                keterangan: ketVal || ('APBDes Tahun Anggaran ' + tahunVal),
                status: statusVal
            };
            submitMasterCloud('tahun_anggaran', schemas.tahun_anggaran, payload);
        }

        function toggleLockTahun(id) {
            const perms = getCurrentUserPermissions();
            if (currentUser && !perms.canManageUsers) {
                showToast('Hanya Admin / Kaur Keuangan yang dapat mengunci/membuka Tahun Anggaran.', 'error');
                return;
            }
            const t = (appState.tahun_anggaran || []).find(x => x.id === id);
            if (!t) return;
            const nextStatus = String(t.status || '').toLowerCase() === 'terkunci' ? 'aktif' : 'terkunci';
            const payload = Object.assign({}, t, { status: nextStatus });
            submitMasterCloud('tahun_anggaran', schemas.tahun_anggaran, payload);
        }


        function toggleStatusPelaksanaanKegiatan(id) {
            if (isActiveYearLocked()) {
                showToast('Tahun Anggaran ' + currentActiveYear + ' sedang DIKUNCI (Mode Arsip).', 'warning');
                return;
            }
            const k = (appState.kegiatan || []).find(item => item.id === id);
            if (!k) return;

            const isCurrentlySkipped = String(k.statusPelaksanaan || '').trim().toLowerCase() === 'tidak dilaksanakan';
            const nextStatus = isCurrentlySkipped ? 'Aktif' : 'Tidak Dilaksanakan';
            const msg = isCurrentlySkipped
                ? `Aktifkan kembali kegiatan "${k.nama}" agar masuk kembali ke pemantauan pelaksanaan?`
                : `Tandai kegiatan "${k.nama}" sebagai TIDAK DILAKSANAKAN?\n\nKegiatan ini akan dikeluarkan dari daftar & tulisan berjalan "Kegiatan Belum Jalan", namun tetap tersimpan di Master Data.`;

            if (!confirm(msg)) return;

            const payload = Object.assign({}, k, { statusPelaksanaan: nextStatus });
            submitMasterCloud('kegiatan', schemas.kegiatan, payload);
        }
