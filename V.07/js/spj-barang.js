        function generateNoSpjBarang() {
            let dateVal = (document.getElementById('spj-barang-tgl-cair') && document.getElementById('spj-barang-tgl-cair').value)
                || (document.getElementById('spj-barang-tgl-pesan') && document.getElementById('spj-barang-tgl-pesan').value) || '';
            let year = dateVal ? new Date(dateVal).getFullYear() : (currentActiveYear || new Date().getFullYear());
            let num = getDocSequenceForYear(appState.procurements, ['tglCair', 'tglPesan', 'tanggal'], year);
            let padNum = String(num).padStart(3, '0');
            return `027/${padNum}/429.523.01/${year}`;
        }

        function openSpjBarangModal() {
            const perms = getCurrentUserPermissions();
            if (currentUser && !perms.canCreateSpjBarang) {
                showToast(`Peran ${perms.label} tidak memiliki hak untuk merekam SPJ Pengadaan Barang.`, 'error');
                return;
            }

            document.getElementById('spj-barang-edit-id').value = '';
            document.getElementById('spj-metode-pengadaan').value = 'langsung';
            document.getElementById('spj-metode-pengadaan').disabled = false;

            const titleEl = document.getElementById('modal-spj-barang-title');
            if (titleEl) {
                titleEl.innerHTML = `<i class="fa-solid fa-boxes-packing"></i> Input SPJ Belanja Pengadaan Barang Baru`;
            }
            const submitBtn = document.getElementById('btn-submit-spj-barang');
            if (submitBtn) {
                submitBtn.textContent = 'Simpan SPJ Barang';
                submitBtn.disabled = false;
                submitBtn.className = "px-5 py-2 font-bold text-white bg-lte-green hover:bg-green-600 rounded text-xs shadow-sm";
            }

            populateSelectOptions('spj-barang-kegiatan', (typeof getActiveKegiatanList === 'function' ? getActiveKegiatanList() : appState.kegiatan), 'id', 'nama', '-- Pilih Kegiatan --');
            populateSelectOptions('spj-barang-penyedia', appState.supplier, 'id', 'nama', '-- Pilih Supplier --');
            populateSelectOptions('spj-rujukan-lelang', appState.auctions, 'id', 'no', '-- Pilih Nomor Surat Lelang --');

            document.getElementById('container-pilih-lelang').classList.add('hidden');
            document.getElementById('spj-regulasi-warning').classList.add('hidden');
            document.getElementById('spj-barang-penyedia').disabled = false;
            document.getElementById('spj-barang-kegiatan').disabled = false;
            document.getElementById('spj-barang-pelaksana').value = '';
            document.getElementById('btn-add-spj-item').classList.remove('hidden');

            const warningContainer = document.getElementById('spj-barang-budget-warning-container');
            if (warningContainer) warningContainer.classList.add('hidden');

            const today = new Date().toISOString().split('T')[0];
            document.getElementById('spj-barang-tgl-pesan').value = today;
            document.getElementById('spj-barang-tgl-periksa').value = today;
            document.getElementById('spj-barang-jam-periksa').value = '10:00';
            document.getElementById('spj-barang-tgl-terima').value = today;
            document.getElementById('spj-barang-tgl-mohon').value = today;
            document.getElementById('spj-barang-tgl-laporan').value = today;
            document.getElementById('spj-barang-tgl-cair').value = today;
            document.getElementById('spj-barang-no').value = generateNoSpjBarang();

            document.getElementById('spj-items-tbody').innerHTML = '';
            addSpjItemRow();
            recalcAllSpjTotals();
            openModal('modal-spj-barang');
        }

        function onSpjMetodeChange() {
            const metode = document.getElementById('spj-metode-pengadaan').value;
            const containerLelang = document.getElementById('container-pilih-lelang');
            if (metode === 'lelang') {
                populateSelectOptions('spj-rujukan-lelang', appState.auctions, 'id', 'no', '-- Pilih Nomor Surat Lelang --');
                containerLelang.classList.remove('hidden');
            } else {
                containerLelang.classList.add('hidden');
                document.getElementById('spj-rujukan-lelang').value = '';
                document.getElementById('spj-barang-penyedia').disabled = false;
                document.getElementById('spj-barang-kegiatan').disabled = false;
                document.getElementById('btn-add-spj-item').classList.remove('hidden');
            }
            recalcAllSpjTotals();
        }

        function onSpjRujukanLelangChange() {
            const lelangId = document.getElementById('spj-rujukan-lelang').value;
            const lelang = (appState.auctions || []).find(a => a.id === lelangId);
            if (!lelang) return;

            const matchKeg = (appState.kegiatan || []).find(k => k.nama === lelang.nama);
            if (matchKeg) {
                document.getElementById('spj-barang-kegiatan').value = matchKeg.id;
                onSpjKegiatanChange();
            }

            const matchSup = (appState.supplier || []).find(s => s.nama === lelang.pemenang);
            if (matchSup) {
                document.getElementById('spj-barang-penyedia').value = matchSup.id;
            }

            let itemsList = lelang.items;
            if (typeof itemsList === 'string') {
                try { itemsList = JSON.parse(itemsList); } catch (e) { itemsList = []; }
            }
            let suppliersList = lelang.suppliers;
            if (typeof suppliersList === 'string') {
                try { suppliersList = JSON.parse(suppliersList); } catch (e) { suppliersList = []; }
            }
            const winnerSup = Array.isArray(suppliersList) ? suppliersList.find(s => s.nama === lelang.pemenang) : null;

            const tbody = document.getElementById('spj-items-tbody');
            tbody.innerHTML = '';
            if (Array.isArray(itemsList) && itemsList.length > 0) {
                itemsList.forEach((it, idx) => {
                    const bidPrice = (winnerSup && winnerSup.bids && winnerSup.bids[idx] !== undefined)
                        ? Number(winnerSup.bids[idx])
                        : (Number(it.harga) || 0);
                    addSpjItemRow(it.barangId || '', it.qty || 1, bidPrice, it.satuan || 'Unit', it.nama || '');
                });
            } else {
                addSpjItemRow();
            }
            recalcAllSpjTotals();
        }

        function onSpjSupplierChange() {
            const supId = document.getElementById('spj-barang-penyedia').value;
            const filteredBarang = (appState.barang || []).filter(b => !supId || String(b.supplierId) === String(supId));
            document.querySelectorAll('#spj-items-tbody select.spj-item-input-name').forEach(sel => {
                const prevVal = sel.value;
                sel.innerHTML = '<option value="">-- Pilih Barang --</option>';
                filteredBarang.forEach(b => {
                    sel.innerHTML += `<option value="${b.id}" data-satuan="${b.satuan || 'Unit'}" data-harga="${b.harga || 0}">[${b.kode || 'BRG'}] ${b.nama}</option>`;
                });
                if (prevVal && Array.from(sel.options).some(o => o.value === prevVal)) {
                    sel.value = prevVal;
                }
            });
            recalcAllSpjTotals();
        }

        function onSpjKegiatanChange() {
            const kegId = document.getElementById('spj-barang-kegiatan').value;
            const matchKeg = (appState.kegiatan || []).find(k => k.id === kegId || k.nama === kegId);
            const pelInput = document.getElementById('spj-barang-pelaksana');
            const warningContainer = document.getElementById('spj-barang-budget-warning-container');
            const warningEl = document.getElementById('spj-barang-budget-warning');

            if (matchKeg) {
                const matchPel = (appState.pelaksana || []).find(p => p.id === matchKeg.pelaksanaId);
                if (pelInput) pelInput.value = matchPel ? `${matchPel.nama} (${matchPel.jabatan || 'PKA'})` : '-';
                recalcAllSpjTotals();
                if (warningContainer) warningContainer.classList.remove('hidden');
            } else {
                if (pelInput) pelInput.value = '';
                if (warningContainer) warningContainer.classList.add('hidden');
                recalcAllSpjTotals();
            }
        }

        function addSpjItemRow(prefillBarangId = '', prefillQty = 1, prefillHarga = '', prefillSatuan = '', prefillNama = '') {
            const tbody = document.getElementById('spj-items-tbody');
            if (!tbody) return;

            const supId = document.getElementById('spj-barang-penyedia')?.value || '';
            const allBarang = appState.barang || [];
            const filteredBarang = supId ? allBarang.filter(b => String(b.supplierId) === String(supId)) : allBarang;
            const sourceList = filteredBarang.length > 0 ? filteredBarang : allBarang;

            let matched = sourceList.find(b => String(b.id) === String(prefillBarangId));
            if (!matched && prefillNama) {
                matched = allBarang.find(b => b.nama && b.nama.toLowerCase() === String(prefillNama).toLowerCase());
            }

            const rowIndex = tbody.children.length + 1;
            const tr = document.createElement('tr');
            tr.className = 'border-b border-slate-100';

            let optionsHtml = '<option value="">-- Pilih Barang --</option>';
            sourceList.forEach(b => {
                const selected = matched && String(b.id) === String(matched.id) ? 'selected' : '';
                optionsHtml += `<option value="${b.id}" data-satuan="${b.satuan || 'Unit'}" data-harga="${b.harga || 0}" ${selected}>[${b.kode || 'BRG'}] ${b.nama}</option>`;
            });
            if (prefillNama && (!matched || !sourceList.some(b => String(b.id) === String(matched.id)))) {
                const fallbackId = prefillBarangId || ('custom-' + Date.now() + '-' + rowIndex);
                optionsHtml += `<option value="${fallbackId}" data-satuan="${prefillSatuan || 'Unit'}" data-harga="${prefillHarga || 0}" selected>${prefillNama}</option>`;
            }

            const qtyVal = Number(prefillQty) > 0 ? Number(prefillQty) : 1;
            const satVal = prefillSatuan || (matched ? matched.satuan : 'Unit');
            const hargaVal = prefillHarga !== '' && prefillHarga !== undefined ? Number(prefillHarga) : (matched ? Number(matched.harga) : 0);
            const subTotal = qtyVal * hargaVal;

            tr.innerHTML = `
                <td class="p-2 text-center font-bold text-slate-400 spj-row-num">${rowIndex}</td>
                <td class="p-2">
                    <select onchange="onSpjItemSelectChange(this)" class="spj-item-input-name w-full border border-slate-300 rounded p-1 text-xs bg-white font-semibold">
                        ${optionsHtml}
                    </select>
                </td>
                <td class="p-2">
                    <input type="number" min="1" step="any" value="${qtyVal}" oninput="recalcAllSpjTotals()"
                        class="spj-item-input-qty w-full border border-slate-300 rounded p-1 text-xs text-center font-bold bg-white">
                </td>
                <td class="p-2">
                    <input type="text" value="${satVal}"
                        class="spj-item-input-satuan w-full border border-slate-300 rounded p-1 text-xs text-center bg-slate-50">
                </td>
                <td class="p-2">
                    <input type="number" min="0" value="${hargaVal}" oninput="recalcAllSpjTotals()"
                        class="spj-item-input-harga w-full border border-slate-300 rounded p-1 text-xs text-right font-mono bg-white">
                </td>
                <td class="p-2 text-right font-mono font-bold text-slate-700 spj-row-subtotal">${formatRupiah(subTotal)}</td>
                <td class="p-2 text-center">
                    <button type="button" onclick="removeSpjItemRow(this)" class="text-rose-500 hover:text-rose-700 p-1 rounded hover:bg-rose-50" title="Hapus Baris">
                        <i class="fa-solid fa-trash-can"></i>
                    </button>
                </td>
            `;
            tbody.appendChild(tr);
            recalcAllSpjTotals();
        }

        function onSpjItemSelectChange(selectEl) {
            const tr = selectEl.closest('tr');
            if (!tr) return;
            const opt = selectEl.options[selectEl.selectedIndex];
            if (opt && opt.value) {
                const sat = opt.getAttribute('data-satuan');
                const hrg = opt.getAttribute('data-harga');
                const satInput = tr.querySelector('.spj-item-input-satuan');
                const hrgInput = tr.querySelector('.spj-item-input-harga');
                if (satInput && sat) satInput.value = sat;
                if (hrgInput && hrg !== null) hrgInput.value = Number(hrg) || 0;
            }
            recalcAllSpjTotals();
        }

        function removeSpjItemRow(btnEl) {
            const tbody = document.getElementById('spj-items-tbody');
            if (!tbody) return;
            const tr = btnEl.closest('tr');
            if (tr && tbody.children.length > 1) {
                tr.remove();
                Array.from(tbody.children).forEach((row, i) => {
                    const numCell = row.querySelector('.spj-row-num');
                    if (numCell) numCell.textContent = i + 1;
                });
                recalcAllSpjTotals();
            } else {
                showToast('Minimal harus ada 1 baris barang.', 'warning');
            }
        }

        function recalcAllSpjTotals() {
            const rows = document.querySelectorAll('#spj-items-tbody tr');
            let grandTotal = 0;

            rows.forEach(row => {
                const qty = Number(row.querySelector('.spj-item-input-qty')?.value) || 0;
                const harga = Number(row.querySelector('.spj-item-input-harga')?.value) || 0;
                const sub = qty * harga;
                grandTotal += sub;
                const subEl = row.querySelector('.spj-row-subtotal');
                if (subEl) subEl.textContent = formatRupiah(sub);
            });

            const totalEl = document.getElementById('spj-modal-total');
            if (totalEl) totalEl.textContent = formatRupiah(grandTotal);

            const metode = document.getElementById('spj-metode-pengadaan')?.value || 'langsung';
            const warningBanner = document.getElementById('spj-regulasi-warning');
            const warningTotalLabel = document.getElementById('warning-total-label');
            const submitBtn = document.getElementById('btn-submit-spj-barang');
            const editId = document.getElementById('spj-barang-edit-id')?.value || '';
            const isEditing = !!editId;

            // Evaluasi live terhadap Pagu Material/Bahan Baku & Total Pagu Kegiatan
            const kegVal = document.getElementById('spj-barang-kegiatan')?.value || '';
            const matchKeg = (appState.kegiatan || []).find(k => k.id === kegVal || k.nama === kegVal);
            let overMaterial = false;
            let overTotal = false;
            if (matchKeg) {
                const usage = getKegiatanBudgetUsage(matchKeg.id, {
                    excludeProcurementId: editId,
                    pendingBarang: grandTotal
                });
                overMaterial = !!usage.overMaterial;
                overTotal = usage.pagu > 0 && usage.remaining < 0;
                const warningEl = document.getElementById('spj-barang-budget-warning');
                const warningContainer = document.getElementById('spj-barang-budget-warning-container');
                showBudgetWarningWidget(warningEl, usage, 'barang');
                if (warningContainer) warningContainer.classList.remove('hidden');
            }

            if (metode === 'langsung' && grandTotal > 10000000) {
                if (warningTotalLabel) warningTotalLabel.textContent = formatRupiah(grandTotal);
                if (warningBanner) warningBanner.classList.remove('hidden');
                if (submitBtn) {
                    submitBtn.disabled = true;
                    submitBtn.className = "px-5 py-2 font-bold text-white bg-slate-400 cursor-not-allowed rounded text-xs shadow-sm";
                    submitBtn.textContent = "Melebihi Batas Rp 10 Juta";
                }
            } else if (overMaterial || overTotal) {
                if (warningBanner) warningBanner.classList.add('hidden');
                if (submitBtn) {
                    submitBtn.disabled = true;
                    submitBtn.className = "px-5 py-2 font-bold text-white bg-rose-400 cursor-not-allowed rounded text-xs shadow-sm";
                    submitBtn.textContent = overMaterial ? "Melebihi Pagu Material" : "Melebihi Pagu Kegiatan";
                }
            } else {
                if (warningBanner) warningBanner.classList.add('hidden');
                if (submitBtn) {
                    submitBtn.disabled = false;
                    submitBtn.className = "px-5 py-2 font-bold text-white bg-lte-green hover:bg-green-600 rounded text-xs shadow-sm";
                    submitBtn.textContent = isEditing ? "Perbarui SPJ Barang" : "Simpan SPJ Barang";
                }
            }
        }

        function submitSpjBarang(e) {
            e.preventDefault();
            const editId = document.getElementById('spj-barang-edit-id').value;
            const perms = getCurrentUserPermissions();
            if (currentUser && ((editId && !perms.canEditSpjBarang) || (!editId && !perms.canCreateSpjBarang))) {
                showToast(`Peran ${perms.label} hanya memiliki hak melihat data dan tidak dapat menyimpan SPJ Barang.`, 'error');
                return;
            }
            const existing = appState.procurements.find(p => p.id === editId);

            const kegId = document.getElementById('spj-barang-kegiatan').value;
            let matchKeg = appState.kegiatan.find(k => k.id === kegId || k.nama === kegId);
            if (!matchKeg) { showToast('Silakan pilih Kegiatan!', 'error'); return; }
            if (typeof isKegiatanTidakDilaksanakan === 'function' && isKegiatanTidakDilaksanakan(matchKeg)) {
                showToast(`Gagal: Kegiatan "${matchKeg.nama}" berstatus TIDAK DILAKSANAKAN sehingga tidak dapat dibuatkan SPJ Pengadaan!`, 'error');
                return;
            }

            const supId = document.getElementById('spj-barang-penyedia').value;
            let matchSup = appState.supplier.find(s => s.id === supId || s.nama === supId);
            if (!matchSup) { showToast('Silakan pilih Supplier!', 'error'); return; }

            const itemRows = document.querySelectorAll('#spj-items-tbody tr');
            if (itemRows.length === 0) {
                showToast('Daftar barang SPJ tidak boleh kosong!', 'error');
                return;
            }

            let items = [];
            let itemsValid = true;
            let totalAll = 0;

            itemRows.forEach(row => {
                const selectElem = row.querySelector('.spj-item-input-name');
                let barangId = selectElem ? selectElem.value : '';
                const qtyInput = row.querySelector('.spj-item-input-qty');
                const qty = qtyInput ? Number(qtyInput.value) : 0;

                let namaBarang = '';
                const textNameInput = row.querySelector('input[type="text"]:not(.spj-item-input-satuan)');
                if (textNameInput && textNameInput.value) {
                    namaBarang = textNameInput.value.trim();
                } else if (selectElem && selectElem.tagName === 'SELECT' && selectElem.selectedIndex >= 0) {
                    const opt = selectElem.options[selectElem.selectedIndex];
                    namaBarang = opt ? opt.text.replace(/^\[.*?\]\s*/, '').trim() : '';
                }

                let matchedBarang = appState.barang.find(b => String(b.id) === String(barangId) || (namaBarang && b.nama.toLowerCase() === namaBarang.toLowerCase()));
                if (matchedBarang) {
                    if (!barangId) barangId = matchedBarang.id;
                    if (!namaBarang) namaBarang = matchedBarang.nama;
                }

                if (!namaBarang) namaBarang = 'Barang';
                if (!barangId) barangId = 'brg-' + Date.now();

                const satElem = row.querySelector('.spj-item-input-satuan');
                let satuanBarang = satElem ? satElem.value.trim() : (matchedBarang ? matchedBarang.satuan : 'Unit');

                const hgElem = row.querySelector('.spj-item-input-harga');
                let hargaBarang = hgElem ? Number(hgElem.value) : (matchedBarang ? Number(matchedBarang.harga) : 0);

                if (!namaBarang || qty <= 0) {
                    itemsValid = false;
                } else {
                    const itemTotal = qty * hargaBarang;
                    totalAll += itemTotal;
                    items.push({
                        barangId: barangId,
                        nama: namaBarang,
                        qty: qty,
                        satuan: satuanBarang,
                        harga: hargaBarang,
                        total: itemTotal
                    });
                }
            });

            if (!itemsValid) {
                showToast('Mohon lengkapi seluruh isian barang belanja (kuantitas harus > 0)!', 'error');
                return;
            }

            // Proteksi keras anti Over-Budget Pagu Material & Total Pagu Kegiatan
            const budgetCheck = getKegiatanBudgetUsage(matchKeg.id, {
                excludeProcurementId: editId,
                pendingBarang: totalAll
            });
            if (budgetCheck.overMaterial) {
                const sisaMat = Math.max(0, budgetCheck.paguMaterial - budgetCheck.spentBarangExisting);
                showToast(`Gagal simpan! Total belanja (${formatRupiah(totalAll)}) melebihi sisa Pagu Material/Bahan Baku (${formatRupiah(sisaMat)}) sebesar ${formatRupiah(Math.abs(budgetCheck.remainingMaterial))}.`, 'error');
                return;
            }
            if (budgetCheck.pagu > 0 && budgetCheck.remaining < 0) {
                const sisaTot = Math.max(0, budgetCheck.pagu - (budgetCheck.spentBarangExisting + budgetCheck.spentPekerjaExisting));
                showToast(`Gagal simpan! Total belanja melebihi sisa Total Pagu Kegiatan (${formatRupiah(sisaTot)}) sebesar ${formatRupiah(Math.abs(budgetCheck.remaining))}.`, 'error');
                return;
            }

            const payload = {
                id: editId || 'spj-' + Date.now().toString(),
                no: document.getElementById('spj-barang-no').value,
                kegiatanId: matchKeg.id,
                kegiatan: matchKeg.nama,
                penyediaId: matchSup.id,
                penyedia: matchSup.nama,
                items: items,
                total: totalAll,
                tglPesan: document.getElementById('spj-barang-tgl-pesan').value,
                tglBAPeriksa: document.getElementById('spj-barang-tgl-periksa').value,
                jamPeriksa: document.getElementById('spj-barang-jam-periksa').value,
                tglBATerima: document.getElementById('spj-barang-tgl-terima').value,
                tglMohon: document.getElementById('spj-barang-tgl-mohon').value,
                tglLaporan: document.getElementById('spj-barang-tgl-laporan').value,
                tglCair: document.getElementById('spj-barang-tgl-cair').value,
                tanggal: document.getElementById('spj-barang-tgl-cair').value,
                pdfUrl: existing ? existing.pdfUrl : ''
            };

            const userRole = currentUser ? (currentUser.role || '') : '';
            showLoading(true, editId ? 'Memperbarui dokumen SPJ ke Google Sheets...' : 'Menyimpan dokumen SPJ ke Google Sheets...');
            google.script.run
                .withSuccessHandler(function () {
                    refreshCloudData();
                    closeModal('modal-spj-barang');
                    showToast(editId ? 'Dokumen SPJ Pengadaan berhasil diperbarui!' : 'Dokumen SPJ Pengadaan berhasil disimpan!', 'success');
                })
                .withFailureHandler(function (err) {
                    showLoading(false);
                    showToast('Gagal menyimpan SPJ: ' + err.toString(), 'error');
                })
                .saveItem('procurements', schemas.procurements, payload, userRole);
        }

        function editSpjBarang(id, skipPdfWarning) {
            const perms = getCurrentUserPermissions();
            if (currentUser && !perms.canEditSpjBarang) {
                showToast(`Peran ${perms.label} tidak memiliki hak untuk mengedit SPJ Pengadaan Barang.`, 'error');
                return;
            }

            const item = appState.procurements.find(x => x.id === id);
            if (!item) {
                showToast('Data rekaman SPJ tidak ditemukan!', 'error');
                return;
            }

            if (!skipPdfWarning && item.pdfUrl && String(item.pdfUrl).trim() !== '') {
                confirmPdfProtectedAction('edit', item, () => editSpjBarang(id, true));
                return;
            }

            document.getElementById('spj-barang-edit-id').value = item.id;
            document.getElementById('spj-barang-no').value = item.no || '';

            // Perbarui header modal & teks tombol
            const titleEl = document.getElementById('modal-spj-barang-title');
            if (titleEl) {
                titleEl.innerHTML = `<i class="fa-solid fa-pen-to-square"></i> Edit SPJ Pengadaan Barang: <span class="font-mono text-amber-200">${item.no}</span>`;
            }
            const submitBtn = document.getElementById('btn-submit-spj-barang');
            if (submitBtn) {
                submitBtn.textContent = 'Perbarui SPJ Barang';
                submitBtn.disabled = false;
                submitBtn.className = "px-5 py-2 font-bold text-white bg-lte-green hover:bg-green-600 rounded text-xs shadow-sm";
            }

            // 1. Populasi seluruh select options
            populateSelectOptions('spj-barang-kegiatan', (typeof getActiveKegiatanList === 'function' ? getActiveKegiatanList() : appState.kegiatan), 'id', 'nama', '-- Pilih Kegiatan --');
            populateSelectOptions('spj-barang-penyedia', appState.supplier, 'id', 'nama', '-- Pilih Supplier --');
            populateSelectOptions('spj-rujukan-lelang', appState.auctions, 'id', 'no', '-- Pilih Nomor Surat Lelang --');

            // 2. Set nilai Kegiatan
            let targetKegId = item.kegiatanId;
            if (!targetKegId || !appState.kegiatan.find(k => k.id === targetKegId)) {
                const matchK = appState.kegiatan.find(k => k.nama === item.kegiatan);
                if (matchK) targetKegId = matchK.id;
            }
            document.getElementById('spj-barang-kegiatan').value = targetKegId || '';
            onSpjKegiatanChange();

            // 3. Set nilai Supplier / Penyedia
            let targetSupId = item.penyediaId;
            if (!targetSupId || !appState.supplier.find(s => s.id === targetSupId)) {
                const matchS = appState.supplier.find(s => s.nama === item.penyedia);
                if (matchS) targetSupId = matchS.id;
            }
            document.getElementById('spj-barang-penyedia').value = targetSupId || '';

            // 4. Deteksi metode pengadaan (apakah ada lelang yang cocok)
            const rujukanLelang = appState.auctions.find(a => (a.nama === item.kegiatan && a.pemenang === item.penyedia) || (item.no && a.no === item.no));
            const containerLelang = document.getElementById('container-pilih-lelang');

            if (rujukanLelang) {
                document.getElementById('spj-metode-pengadaan').value = 'lelang';
                containerLelang.classList.remove('hidden');
                document.getElementById('spj-rujukan-lelang').value = rujukanLelang.id;
            } else {
                document.getElementById('spj-metode-pengadaan').value = 'langsung';
                containerLelang.classList.add('hidden');
            }

            // Pastikan kontrol input tetap aktif saat mengedit
            document.getElementById('spj-metode-pengadaan').disabled = false;
            document.getElementById('spj-barang-penyedia').disabled = false;
            document.getElementById('spj-barang-kegiatan').disabled = false;
            document.getElementById('btn-add-spj-item').classList.remove('hidden');

            // 5. Muat daftar item barang
            const tbody = document.getElementById('spj-items-tbody');
            tbody.innerHTML = '';

            let parsedItems = item.items;
            if (typeof parsedItems === 'string') {
                try { parsedItems = JSON.parse(parsedItems); } catch (e) { parsedItems = []; }
            }
            if (!Array.isArray(parsedItems)) parsedItems = [];

            if (parsedItems.length > 0) {
                parsedItems.forEach(it => {
                    addSpjItemRow(it.barangId, it.qty, it.harga, it.satuan, it.nama);
                });
            } else {
                addSpjItemRow();
            }

            // 6. Muat aliran 6 tanggal administrasi & jam
            const defaultDate = item.tanggal || new Date().toISOString().substring(0, 10);
            document.getElementById('spj-barang-tgl-pesan').value = item.tglPesan || defaultDate;
            document.getElementById('spj-barang-tgl-periksa').value = item.tglBAPeriksa || defaultDate;
            document.getElementById('spj-barang-jam-periksa').value = item.jamPeriksa || "10:00";
            document.getElementById('spj-barang-tgl-terima').value = item.tglBATerima || defaultDate;
            document.getElementById('spj-barang-tgl-mohon').value = item.tglMohon || defaultDate;
            document.getElementById('spj-barang-tgl-laporan').value = item.tglLaporan || defaultDate;
            document.getElementById('spj-barang-tgl-cair').value = item.tglCair || defaultDate;

            recalcAllSpjTotals();
            openModal('modal-spj-barang');
        }

        function renderSpjBarang() {
            const body = document.getElementById('table-spj-barang-body');
            if (!body) return;
            body.innerHTML = '';

            const perms = getCurrentUserPermissions();
            const canDelete = perms.canDelete;
            const canEditSpjBarang = perms.canEditSpjBarang;

            const selectedKeg = (document.getElementById('filter-spj-barang-kegiatan')?.value || '').trim();
            const searchKeyword = (document.getElementById('search-spj-barang')?.value || '').trim().toLowerCase();
            const btnClear = document.getElementById('btn-clear-spj-barang');
            if (btnClear) {
                btnClear.classList.toggle('hidden', !searchKeyword && !selectedKeg);
            }

            const total = (appState.procurements || []).length;
            if (total === 0) {
                body.innerHTML = `<tr><td colspan="7" class="p-4 text-center text-slate-400">Belum ada berkas SPJ pengadaan barang tercatat.</td></tr>`;
                const badge = document.getElementById('badge-count-spj-barang');
                if (badge) badge.textContent = '0 data';
                return;
            }

            const filtered = appState.procurements.filter((item) => {
                if (selectedKeg) {
                    const matchKeg = appState.kegiatan.find(k => k.id === item.kegiatanId);
                    const kegName = item.kegiatan || (matchKeg ? matchKeg.nama : '');
                    if (kegName !== selectedKeg && item.kegiatanId !== selectedKeg) {
                        return false;
                    }
                }
                if (searchKeyword) {
                    let itemsStr = '';
                    if (Array.isArray(item.items)) {
                        itemsStr = item.items.map(it => it.nama || '').join(' ');
                    } else if (typeof item.items === 'string') {
                        itemsStr = item.items;
                    }

                    const searchBlob = [
                        item.no,
                        item.kegiatan,
                        item.penyedia,
                        item.deskripsi,
                        item.nama,
                        itemsStr
                    ].filter(Boolean).join(' ').toLowerCase();

                    if (!searchBlob.includes(searchKeyword)) {
                        return false;
                    }
                }
                return true;
            });

            const badge = document.getElementById('badge-count-spj-barang');
            if (badge) {
                badge.textContent = `${filtered.length} dari ${total} data`;
            }

            if (filtered.length === 0) {
                body.innerHTML = `
                    <tr>
                        <td colspan="7" class="p-8 text-center bg-slate-50/50">
                            <div class="flex flex-col items-center justify-center text-slate-400">
                                <i class="fa-solid fa-filter-circle-xmark text-3xl mb-2 text-slate-300"></i>
                                <p class="text-xs font-semibold text-slate-600">Tidak ada SPJ belanja yang sesuai dengan filter / kata kunci.</p>
                                <p class="text-[11px] text-slate-400 mt-0.5">Coba ubah opsi kegiatan atau bersihkan kata kunci pencarian.</p>
                                <button type="button" onclick="clearFilterSpjBarang()" class="mt-2.5 px-3 py-1 bg-green-50 hover:bg-green-100 text-lte-green rounded border border-green-200 text-xs font-bold transition-all">
                                    <i class="fa-solid fa-rotate-left mr-1"></i> Reset Filter
                                </button>
                            </div>
                        </td>
                    </tr>
                `;
                return;
            }

            filtered.forEach((item, idx) => {
                if (typeof item.items === 'string') { try { item.items = JSON.parse(item.items); } catch (e) { item.items = []; } }
                if (!Array.isArray(item.items)) item.items = [];
                let itemsCount = item.items.length > 0 ? item.items.length : 1;
                let firstItemName = item.items.length > 0 && item.items[0] ? item.items[0].nama : (item.nama || '-');
                let displayItemsText = firstItemName + (itemsCount > 1 ? ` (+${itemsCount - 1} item lainnya)` : '');

                const btnEdit = canEditSpjBarang ? `<button onclick="editSpjBarang('${item.id}')" class="p-1 text-blue-500 hover:text-blue-800 hover:bg-blue-50 rounded" title="Edit"><i class="fa-solid fa-pen"></i></button>` : '';
                const btnDel = canDelete ? `<button onclick="deleteItem('procurements', '${item.id}', 'spj-barang')" class="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded" title="Hapus"><i class="fa-solid fa-trash-can"></i></button>` : '';
                const btnDraft = perms.canCreatePdf ? `<button onclick="openDraftDocWorkflow('spj_barang', '${item.id}')" class="p-1 text-blue-600 hover:text-blue-900 hover:bg-blue-50 rounded" title="Atur Draf di Google Docs dulu sebelum jadi PDF"><i class="fa-solid fa-file-pen text-sm"></i></button>` : '';
                const btnPdf = perms.canCreatePdf ? `<button onclick="printCloudPDF('spj_barang', '${item.id}')" class="p-1 text-rose-600 hover:text-rose-900 hover:bg-slate-100 rounded" title="Cetak PDF Langsung"><i class="fa-solid fa-file-pdf text-sm"></i></button>` : '';

                body.innerHTML += `
                    <tr class="hover:bg-slate-50 transition-colors">
                        <td class="p-3 text-center font-mono font-bold text-slate-400">${idx + 1}</td>
                        <td class="p-3 font-semibold text-slate-900 font-mono text-[11px]">${item.no}</td>
                        <td class="p-3 text-[11px]">
                            <span class="block font-bold text-emerald-700">Pencairan: ${formatDateIndonesia(item.tglCair || item.tanggal)}</span>
                            <span class="text-[10px] text-slate-400 block mt-0.5">Pesan: ${formatDateIndonesia(item.tglPesan || item.tanggal)}</span>
                        </td>
                        <td class="p-3">
                            <span class="font-bold text-slate-800 block">${item.kegiatan || '-'}</span>
                            <span class="text-[11px] text-slate-500 block mt-0.5">${displayItemsText}</span>
                        </td>
                        <td class="p-3 text-lte-green font-semibold">${item.penyedia}</td>
                        <td class="p-3 font-bold text-slate-800 font-mono">${formatRupiah(item.total)}</td>
                        <td class="p-3 text-center">
                            <div class="flex items-center justify-center gap-1">
                                <button onclick="viewPDF('spj_barang', '${item.id}')" class="p-1 text-indigo-600 hover:text-indigo-950 hover:bg-slate-100 rounded" title="Lihat Pratinjau"><i class="fa-solid fa-eye text-sm"></i></button>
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
