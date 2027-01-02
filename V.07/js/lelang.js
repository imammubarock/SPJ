        // ==================== PENOMORAN DOKUMEN & LELANG TPK ====================
        function getDocSequenceForYear(list, dateFields, year) {
            const targetYear = Number(year) || currentActiveYear || new Date().getFullYear();
            let maxSeq = 0;
            let countInYear = 0;
            (list || []).forEach(item => {
                let itemYear = null;
                for (let i = 0; i < (dateFields || []).length; i++) {
                    const dv = item[dateFields[i]];
                    if (dv) {
                        const m = String(dv).match(/^(\d{4})/);
                        if (m) { itemYear = Number(m[1]); break; }
                        const d = new Date(dv);
                        if (!isNaN(d.getTime())) { itemYear = d.getFullYear(); break; }
                    }
                }
                if (!itemYear && item.no) {
                    const ym = String(item.no).match(/\/(\d{4})$/);
                    if (ym) itemYear = Number(ym[1]);
                }
                if (itemYear === targetYear) {
                    countInYear++;
                    const noStr = String(item.no || item.noBa || '');
                    const sm = noStr.match(/\/(\d{1,4})\//);
                    if (sm) {
                        const n = parseInt(sm[1], 10);
                        if (!isNaN(n) && n > maxSeq) maxSeq = n;
                    }
                }
            });
            return Math.max(maxSeq, countInYear) + 1;
        }

        function generateNoSppLelang() {
            const dateVal = document.getElementById('lelang-tanggal')?.value || '';
            const year = dateVal ? new Date(dateVal).getFullYear() : (currentActiveYear || new Date().getFullYear());
            const num = getDocSequenceForYear(appState.auctions, ['tanggal', 'tglSah'], year);
            return `027/${String(num).padStart(3, '0')}/429.523.01/${year}`;
        }

        function generateNoBahpLelang() {
            const dateVal = document.getElementById('lelang-tgl-sah')?.value || document.getElementById('lelang-tanggal')?.value || '';
            const year = dateVal ? new Date(dateVal).getFullYear() : (currentActiveYear || new Date().getFullYear());
            const num = getDocSequenceForYear(appState.auctions, ['tglSah', 'tanggal'], year);
            return `027/${String(num).padStart(3, '0')}/BAHP-TPK/${year}`;
        }

        function initiateNewLelang() {
            const perms = getCurrentUserPermissions();
            if (currentUser && !perms.canCreateLelang) {
                showToast(`Peran ${perms.label} tidak memiliki hak membuat paket lelang baru.`, 'error');
                return;
            }
            if (isActiveYearLocked()) {
                showToast('Tahun Anggaran ' + currentActiveYear + ' sedang DIKUNCI (Arsip). Tidak dapat menambah lelang.', 'warning');
                return;
            }

            document.getElementById('lelang-edit-id').value = '';
            const today = new Date().toISOString().substring(0, 10);
            const tglEl = document.getElementById('lelang-tanggal');
            const deadlineEl = document.getElementById('lelang-deadline');
            if (tglEl) {
                tglEl.value = today;
                tglEl.onchange = function () {
                    if (!document.getElementById('lelang-edit-id').value) {
                        document.getElementById('lelang-no').value = generateNoSppLelang();
                    }
                };
            }
            if (deadlineEl) {
                const dl = new Date();
                dl.setDate(dl.getDate() + 3);
                deadlineEl.value = dl.toISOString().substring(0, 10);
            }
            document.getElementById('lelang-no').value = generateNoSppLelang();
            populateSelectOptions('lelang-nama', (typeof getActiveKegiatanList === 'function' ? getActiveKegiatanList() : (appState.kegiatan || [])), 'nama', 'nama', '-- Pilih Nama Kegiatan --');
            populateSelectOptions('lelang-tpk', appState.tpk || [], 'nama', 'nama', '-- Pilih Struktur TPK --');
            document.getElementById('lelang-info-pagu').value = '';

            const warningContainer = document.getElementById('lelang-budget-warning-container');
            if (warningContainer) warningContainer.classList.add('hidden');

            const valueWarning = document.getElementById('lelang-value-warning');
            if (valueWarning) valueWarning.classList.add('hidden');

            document.getElementById('supplier-container').innerHTML = '';
            addLelangSupplierRow(appState.supplier[0]?.nama || '');
            addLelangSupplierRow(appState.supplier[1]?.nama || '');

            document.getElementById('lelang-items-tbody').innerHTML = '';
            addLelangItemRow();

            goToStep1();
            openModal('modal-lelang');
        }

        function autoFillLelangKegiatan() {
            const val = document.getElementById('lelang-nama').value;
            const match = appState.kegiatan.find(x => x.nama === val);
            const warningContainer = document.getElementById('lelang-budget-warning-container');
            const warningEl = document.getElementById('lelang-budget-warning');
            if (match) {
                document.getElementById('lelang-info-pagu').value = `${match.tahun} - ${match.sumber}`;

                // Show budget warning (fokus Material / Bahan Baku)
                const usage = getKegiatanBudgetUsage(match.id);
                showBudgetWarningWidget(warningEl, usage, 'barang');
                if (warningContainer) warningContainer.classList.remove('hidden');
            } else {
                document.getElementById('lelang-info-pagu').value = '';
                if (warningContainer) warningContainer.classList.add('hidden');
            }
        }

        function _toDateInputVal(raw) {
            if (!raw) return '';
            const s = String(raw).trim();
            if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
            const m = s.match(/^(\d{4}-\d{2}-\d{2})/);
            if (m) return m[1];
            const d = new Date(s);
            if (!isNaN(d.getTime())) {
                const y = d.getFullYear();
                const mo = String(d.getMonth() + 1).padStart(2, '0');
                const da = String(d.getDate()).padStart(2, '0');
                return `${y}-${mo}-${da}`;
            }
            return '';
        }

        function addLelangSupplierRow(selectedVal = '') {
            const container = document.getElementById('supplier-container');
            const rowId = `supplier_row_${Date.now()}_${container.children.length}`;
            const selNorm = String(selectedVal || '').trim().toLowerCase();

            let optionsHtml = '';
            let matchedAny = false;
            (appState.supplier || []).forEach(s => {
                const isMatch = selNorm && (
                    String(s.nama || '').trim().toLowerCase() === selNorm ||
                    String(s.id || '').trim().toLowerCase() === selNorm
                );
                if (isMatch) matchedAny = true;
                optionsHtml += `<option value="${s.nama}" ${isMatch ? 'selected' : ''}>${s.nama}</option>`;
            });
            if (selectedVal && !matchedAny) {
                optionsHtml = `<option value="${selectedVal}" selected>${selectedVal}</option>` + optionsHtml;
            }

            const div = document.createElement('div');
            div.id = rowId;
            div.className = "flex items-center gap-2 bg-white p-2 rounded border border-slate-200 shadow-sm";
            div.innerHTML = `
                <select class="lelang-supplier-name-input flex-grow border border-slate-300 rounded p-1 text-xs font-bold text-slate-700 bg-white">
                    ${optionsHtml}
                </select>
                <button type="button" onclick="removeLelangSupplierRow('${rowId}')" class="text-rose-500 hover:bg-rose-50 p-1 rounded"><i class="fa-solid fa-trash-can"></i></button>
            `;
            container.appendChild(div);
        }

        function removeLelangSupplierRow(rowId) {
            const row = document.getElementById(rowId);
            if (row) row.remove();
        }

        function addLelangItemRow(selectedBarangId = '', fallbackItem = null) {
            const tbody = document.getElementById('lelang-items-tbody');
            const rowId = `lelang_row_${Date.now()}_${tbody.children.length}`;

            let optionsHtml = `<option value="">-- Pilih Barang --</option>`;
            let matchedAny = false;
            (appState.barang || []).forEach(b => {
                const sup = (appState.supplier || []).find(s => s.id === b.supplierId);
                const isSelected = selectedBarangId && String(b.id) === String(selectedBarangId);
                if (isSelected) matchedAny = true;
                optionsHtml += `<option value="${b.id}" ${isSelected ? 'selected' : ''}>[${sup ? sup.alamatSingkat : 'Toko'}] ${b.nama}</option>`;
            });

            if (!matchedAny && fallbackItem && fallbackItem.nama) {
                const customVal = '__custom__:' + fallbackItem.nama;
                optionsHtml += `<option value="${customVal}" selected>${fallbackItem.nama}</option>`;
            }

            const initQty = (fallbackItem && Number(fallbackItem.qty) > 0) ? Number(fallbackItem.qty) : 1;
            const initSatuan = (fallbackItem && fallbackItem.satuan) ? fallbackItem.satuan : '';

            const tr = document.createElement('tr');
            tr.id = rowId;
            tr.className = "border-b border-lte-border hover:bg-slate-50 transition-colors";
            tr.innerHTML = `
                <td class="p-2 text-center font-bold text-slate-400 font-mono lelang-item-index-number"></td>
                <td class="p-2">
                    <select class="item-input-name w-full border border-slate-300 rounded p-1 text-xs font-semibold bg-white" required onchange="onLelangItemSelectChange('${rowId}')">
                        ${optionsHtml}
                    </select>
                </td>
                <td class="p-2">
                    <input type="number" class="item-input-qty w-full border border-slate-300 rounded p-1 text-xs text-center font-bold text-slate-800 bg-white" min="1" required value="${initQty}" oninput="recalcLelangItemRow('${rowId}')">
                </td>
                <td class="p-2">
                    <input type="text" class="item-input-satuan w-full bg-slate-50 border border-slate-300 rounded p-1 text-xs text-center font-semibold" value="${initSatuan}" readonly placeholder="Satuan">
                </td>
                <td class="p-2 text-center">
                    <button type="button" onclick="removeLelangItemRow('${rowId}')" class="text-rose-500 hover:bg-rose-50 p-1 rounded"><i class="fa-solid fa-trash-can"></i></button>
                </td>
            `;
            tbody.appendChild(tr);

            if (matchedAny && selectedBarangId) {
                onLelangItemSelectChange(rowId);
            } else {
                recalcAllLelangTotals();
            }
        }

        function onLelangItemSelectChange(rowId) {
            const row = document.getElementById(rowId);
            if (!row) return;
            const barangId = row.querySelector('.item-input-name').value;
            const match = appState.barang.find(b => b.id === barangId);
            if (match) {
                row.querySelector('.item-input-satuan').value = match.satuan;
            } else {
                row.querySelector('.item-input-satuan').value = '';
            }
            recalcLelangItemRow(rowId);
        }

        function removeLelangItemRow(rowId) {
            const row = document.getElementById(rowId);
            if (row) {
                row.remove();
                recalcAllLelangTotals();
            }
        }

        function recalcLelangItemRow(rowId) {
            recalcAllLelangTotals();
        }

        function recalcAllLelangTotals() {
            const tbody = document.getElementById('lelang-items-tbody');
            let rows = tbody.querySelectorAll('tr');
            rows.forEach((row, index) => {
                const numDisplay = row.querySelector('.lelang-item-index-number');
                if (numDisplay) numDisplay.textContent = index + 1;
            });
        }

        function goToStep1() {
            document.getElementById('lelang-step-1').classList.remove('hidden');
            document.getElementById('lelang-step-2').classList.add('hidden');
            document.getElementById('lelang-step-3').classList.add('hidden');
            document.getElementById('ind-step1').className = "spj-step-active flex items-center gap-1.5 spj-text-theme font-bold";
            document.getElementById('ind-step2').className = "flex items-center gap-1.5 text-slate-400";
            document.getElementById('ind-step3').className = "flex items-center gap-1.5 text-slate-400";
        }

        function goToStep2() {
            const reqInputs = document.querySelectorAll('#lelang-step-1 [required]');
            let isValid = true;
            reqInputs.forEach(input => {
                if (!input.value.trim()) {
                    input.classList.add('border-rose-500');
                    isValid = false;
                } else {
                    input.classList.remove('border-rose-500');
                }
            });

            if (!isValid) {
                showToast('Mohon lengkapi seluruh field dan data barang yang diperlukan.', 'error');
                return;
            }

            currentLelangItems = [];
            const itemRows = document.querySelectorAll('#lelang-items-tbody tr');
            if (itemRows.length === 0) {
                showToast('Daftar kebutuhan barang lelang tidak boleh kosong.', 'error');
                return;
            }

            let itemsValid = true;
            itemRows.forEach((row, index) => {
                const barangId = row.querySelector('.item-input-name').value;
                const qty = Number(row.querySelector('.item-input-qty').value);
                const isCustom = String(barangId || '').startsWith('__custom__:');
                const match = !isCustom ? (appState.barang || []).find(b => String(b.id) === String(barangId)) : null;

                if (!barangId) itemsValid = false;

                currentLelangItems.push({
                    index: index,
                    barangId: match ? match.id : '',
                    nama: isCustom ? String(barangId).slice('__custom__:'.length) : (match ? match.nama : 'Barang'),
                    qty: qty,
                    satuan: row.querySelector('.item-input-satuan').value
                });
            });

            if (!itemsValid) { showToast('Silakan pilih barang pada daftar terlebih dahulu!', 'error'); return; }

            currentLelangSuppliers = [];
            const supplierInputs = document.querySelectorAll('.lelang-supplier-name-input');
            let suppliersValid = true;
            supplierInputs.forEach(input => {
                if (!input.value) suppliersValid = false;
                currentLelangSuppliers.push({
                    nama: input.value.trim(),
                    bids: {},
                    pengiriman: 5,
                    tanggalPenawaran: document.getElementById('lelang-tanggal').value,
                    totalBid: 0
                });
            });

            if (!suppliersValid) { showToast('Mohon pilih supplier kompetitor terlebih dahulu!', 'error'); return; }

            const grid = document.getElementById('negosiasi-suppliers-grid');
            grid.innerHTML = '';

            const editId = document.getElementById('lelang-edit-id').value;
            let existingAuction = editId ? appState.auctions.find(a => a.id === editId) : null;
            let existingSuppliersArr = [];
            if (existingAuction && existingAuction.suppliers) {
                if (typeof existingAuction.suppliers === 'string') {
                    try { existingSuppliersArr = JSON.parse(existingAuction.suppliers); } catch (e) { existingSuppliersArr = []; }
                } else if (Array.isArray(existingAuction.suppliers)) {
                    existingSuppliersArr = existingAuction.suppliers;
                }
            }

            currentLelangSuppliers.forEach((sup, supIdx) => {
                let itemsListHtml = '';
                let existingSupplier = existingSuppliersArr.find(s => String(s.nama || '').trim().toLowerCase() === String(sup.nama || '').trim().toLowerCase()) || null;

                currentLelangItems.forEach(item => {
                    const matchedBarang = appState.barang.find(b => b.nama === item.nama);
                    const defaultPrice = matchedBarang ? matchedBarang.harga : 0;
                    let priceVal = existingSupplier && existingSupplier.bids && existingSupplier.bids[item.index] !== undefined
                        ? existingSupplier.bids[item.index]
                        : defaultPrice;

                    itemsListHtml += `
                        <div class="flex items-center justify-between gap-2 bg-white p-2 rounded border border-slate-100">
                            <div class="truncate pr-1">
                                <p class="font-bold text-slate-800 text-[11px] truncate">${item.nama}</p>
                                <p class="text-[9px] text-slate-400">Kebutuhan: ${item.qty} ${item.satuan}</p>
                            </div>
                            <div class="flex items-center gap-1.5 shrink-0">
                                <span class="text-[10px] text-slate-400 font-bold">Rp</span>
                                <input type="number" 
                                       class="bid-price-input-${supIdx} w-24 border border-slate-300 rounded p-1 text-xs text-right font-mono font-bold text-slate-800 bg-white" 
                                       data-item-idx="${item.index}" 
                                       data-qty="${item.qty}"
                                       oninput="calculateSupplierTotalBid(${supIdx})"
                                       value="${priceVal}" 
                                       min="0">
                            </div>
                        </div>
                    `;
                });

                let deliveryVal = existingSupplier && existingSupplier.pengiriman ? existingSupplier.pengiriman : (3 + (supIdx * 2));
                let bidDateVal = _toDateInputVal(existingSupplier && existingSupplier.tanggalPenawaran ? existingSupplier.tanggalPenawaran : document.getElementById('lelang-tanggal').value);

                grid.innerHTML += `
                    <div class="bg-slate-50 border border-slate-200 rounded p-4 flex flex-col space-y-3">
                        <div class="flex items-center justify-between border-b border-slate-200 pb-2">
                            <span class="font-extrabold text-xs text-slate-700 uppercase"><i class="fa-solid fa-store text-lte-blue mr-1"></i> ${sup.nama}</span>
                            <span class="text-[10px] bg-blue-100 text-blue-700 font-bold px-2 py-0.5 rounded-full">Kompetitor ${supIdx + 1}</span>
                        </div>
                        <div class="space-y-1.5">
                            <p class="text-[10px] font-bold text-slate-400 uppercase tracking-wide">Penawaran Harga per Barang</p>
                            ${itemsListHtml}
                        </div>
                        <div class="grid grid-cols-2 gap-3 pt-2 border-t border-slate-200">
                            <div>
                                <label class="block text-[9px] font-bold text-slate-500 uppercase mb-1">Tanggal Penawaran</label>
                                <input type="date" 
                                       id="bid-date-${supIdx}" 
                                       class="w-full border border-slate-300 rounded p-1.5 text-[11px] font-semibold text-slate-800 bg-white" 
                                       value="${bidDateVal}">
                            </div>
                            <div>
                                <label class="block text-[9px] font-bold text-slate-500 uppercase mb-1">Estimasi Pengiriman (Hari)</label>
                                <input type="number" 
                                       id="bid-delivery-${supIdx}" 
                                       class="w-full border border-slate-300 rounded p-1.5 text-[11px] font-semibold text-slate-800 bg-white" 
                                       value="${deliveryVal}" 
                                       min="1">
                            </div>
                        </div>
                        <div class="pt-2 border-t border-slate-200 flex items-center justify-between">
                            <span class="text-[10px] font-bold text-slate-500 uppercase">Total Penawaran</span>
                            <span id="bid-total-display-${supIdx}" class="text-sm font-black font-mono text-emerald-700">Rp 0</span>
                        </div>
                    </div>
                `;
            });

            currentLelangSuppliers.forEach((_, supIdx) => calculateSupplierTotalBid(supIdx));

            document.getElementById('lelang-step-1').classList.add('hidden');
            document.getElementById('lelang-step-2').classList.remove('hidden');
            document.getElementById('lelang-step-3').classList.add('hidden');
            document.getElementById('ind-step1').className = "flex items-center gap-1.5 text-slate-400";
            document.getElementById('ind-step2').className = "spj-step-active flex items-center gap-1.5 spj-text-theme font-bold";
            document.getElementById('ind-step3').className = "flex items-center gap-1.5 text-slate-400";
        }

        function calculateSupplierTotalBid(supIdx) {
            const inputs = document.querySelectorAll(`.bid-price-input-${supIdx}`);
            let total = 0;
            inputs.forEach(input => {
                const price = Number(input.value) || 0;
                const qty = Number(input.dataset.qty) || 1;
                total += price * qty;
            });
            const el = document.getElementById(`bid-total-display-${supIdx}`);
            if (el) el.textContent = formatRupiah(total);
        }

        function goToStep3() {
            document.getElementById('summary-lelang-no').innerHTML = `<i class="fa-solid fa-envelope-open text-slate-500 text-sm"></i> ${document.getElementById('lelang-no').value}`;

            let editId = document.getElementById('lelang-edit-id').value;
            let bahpNo = "";
            if (editId) {
                let existing = appState.auctions.find(a => a.id === editId);
                bahpNo = existing && existing.noBa ? existing.noBa : generateNoBahpLelang();
                if (existing && existing.tglSah) {
                    document.getElementById('lelang-tgl-sah').value = existing.tglSah;
                }
            } else {
                bahpNo = generateNoBahpLelang();
                let datePenawaran = new Date(document.getElementById('lelang-tanggal').value);
                let defaultSah = new Date(datePenawaran);
                defaultSah.setDate(datePenawaran.getDate() + 4);
                document.getElementById('lelang-tgl-sah').value = defaultSah.toISOString().substring(0, 10);
            }

            document.getElementById('summary-lelang-bahp').innerHTML = `<i class="fa-solid fa-file-signature text-teal-600 text-sm"></i> ${bahpNo}`;

            currentLelangSuppliers.forEach((sup, supIdx) => {
                const inputs = document.querySelectorAll(`.bid-price-input-${supIdx}`);
                let total = 0;
                inputs.forEach(input => {
                    const itemIdx = input.dataset.itemIdx;
                    const itemPrice = Number(input.value) || 0;
                    const qty = Number(input.dataset.qty) || 1;

                    sup.bids[itemIdx] = itemPrice;
                    total += (itemPrice * qty);
                });
                sup.totalBid = total;
                sup.pengiriman = Number(document.getElementById(`bid-delivery-${supIdx}`).value) || 1;
                sup.tanggalPenawaran = document.getElementById(`bid-date-${supIdx}`).value;
            });

            let comparisonList = [...currentLelangSuppliers];
            comparisonList.sort((a, b) => {
                if (a.totalBid !== b.totalBid) return a.totalBid - b.totalBid;
                return a.pengiriman - b.pengiriman;
            });

            let winningSupplier = comparisonList[0];

            // VALIDATION: Auction value must not exceed the activity budget (pagu)
            const lelangNama = document.getElementById('lelang-nama').value;
            const matchKeg = appState.kegiatan.find(k => k.nama === lelangNama);
            if (matchKeg && typeof isKegiatanTidakDilaksanakan === 'function' && isKegiatanTidakDilaksanakan(matchKeg)) {
                showToast(`Gagal: Kegiatan "${matchKeg.nama}" berstatus TIDAK DILAKSANAKAN sehingga tidak dapat dibuatkan Lelang!`, 'error');
                return;
            }
            if (matchKeg) {
                const paguMat = Number(matchKeg.paguMaterial) || 0;
                if (paguMat > 0 && winningSupplier.totalBid > paguMat) {
                    showToast(`Gagal: Nilai lelang pemenang (${formatRupiah(winningSupplier.totalBid)}) melebihi Pagu Material/Bahan Baku (${formatRupiah(paguMat)})!`, 'error');
                    return;
                }
                if (winningSupplier.totalBid > Number(matchKeg.pagu)) {
                    showToast(`Gagal: Nilai lelang pemenang (${formatRupiah(winningSupplier.totalBid)}) melebihi Pagu Anggaran Kegiatan (${formatRupiah(matchKeg.pagu)})!`, 'error');
                    return;
                }
            }
            let rationalizationText = "";

            let tiedPriceSuppliers = currentLelangSuppliers.filter(s => s.totalBid === winningSupplier.totalBid);
            if (tiedPriceSuppliers.length > 1) {
                rationalizationText = `Sistem SIPAB menganalisis terdapat <strong>${tiedPriceSuppliers.length} supplier</strong> yang mengajukan harga penawaran terendah yang sama, yaitu <strong>${formatRupiah(winningSupplier.totalBid)}</strong>. Berdasarkan aturan, TPK mengesahkan <strong>${winningSupplier.nama}</strong> sebagai pemenang karena memiliki durasi pengiriman tercepat, yaitu <strong>${winningSupplier.pengiriman} hari</strong>.`;
            } else {
                rationalizationText = `Berdasarkan evaluasi TPK Desa, pemenang pertama disahkan kepada rekanan <strong>${winningSupplier.nama}</strong> dengan harga penawaran terendah senilai <strong>${formatRupiah(winningSupplier.totalBid)}</strong> dan estimasi pengiriman <strong>${winningSupplier.pengiriman} hari</strong>.`;
            }

            document.getElementById('winner-rationalization-text').innerHTML = rationalizationText;

            wizardResult = {
                pemenang: winningSupplier.nama,
                kontrak: winningSupplier.totalBid,
                pengirimanPemenang: winningSupplier.pengiriman
            };

            // Warning for auction value < 10 million
            const warningContainer = document.getElementById('lelang-value-warning');
            const warningDisplay = document.getElementById('lelang-warning-value-display');
            if (winningSupplier.totalBid < 10000000) {
                if (warningDisplay) warningDisplay.textContent = formatRupiah(winningSupplier.totalBid);
                if (warningContainer) warningContainer.classList.remove('hidden');
                showToast('Peringatan: Nilai lelang kurang dari Rp 10.000.000!', 'warning');
            } else {
                if (warningContainer) warningContainer.classList.add('hidden');
            }

            const matrixBody = document.getElementById('comparison-table-body');
            matrixBody.innerHTML = '';
            comparisonList.forEach((sup, idx) => {
                let isWinner = sup.nama === winningSupplier.nama;
                matrixBody.innerHTML += `
                    <tr class="${isWinner ? 'bg-emerald-50 font-bold' : ''} hover:bg-slate-50 transition-colors text-xs">
                        <td class="p-3">
                            <span class="text-xs text-slate-800 flex flex-col">
                                <span class="flex items-center gap-1.5">
                                    ${isWinner ? '<i class="fa-solid fa-trophy text-yellow-500 animate-bounce"></i>' : '<span class="w-2.5 h-2.5 rounded-full bg-slate-300 inline-block"></span>'}
                                    ${sup.nama}
                                </span>
                                <span class="text-[9px] text-slate-400 pl-4">Tanggal: ${formatDateIndonesia(sup.tanggalPenawaran)}</span>
                            </span>
                        </td>
                        <td class="p-3 text-right font-mono text-xs text-slate-700">${formatRupiah(sup.totalBid)}</td>
                        <td class="p-3 text-center text-slate-600">${sup.pengiriman} Hari</td>
                        <td class="p-3 text-center">
                            ${isWinner
                        ? '<span class="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[9px] font-bold">DISAHKAN TPK</span>'
                        : '<span class="px-2 py-0.5 rounded bg-slate-100 text-slate-500 text-[9px] font-semibold">TIDAK TERPILIH</span>'}
                        </td>
                    </tr>
                `;
            });

            document.getElementById('lelang-step-1').classList.add('hidden');
            document.getElementById('lelang-step-2').classList.add('hidden');
            document.getElementById('lelang-step-3').classList.remove('hidden');
            document.getElementById('ind-step1').className = "flex items-center gap-1.5 text-slate-400";
            document.getElementById('ind-step2').className = "flex items-center gap-1.5 text-slate-400";
            document.getElementById('ind-step3').className = "spj-step-active flex items-center gap-1.5 spj-text-theme font-bold";
        }

        function finalizeLelang() {
            const editId = document.getElementById('lelang-edit-id').value;
            const perms = getCurrentUserPermissions();
            if (currentUser && ((editId && !perms.canEditLelang) || (!editId && !perms.canCreateLelang))) {
                showToast(`Peran ${perms.label} hanya memiliki hak melihat data dan tidak dapat menyimpan paket lelang.`, 'error');
                return;
            }
            const existing = appState.auctions.find(a => a.id === editId);

            // Validation: Lelang value must not exceed the activity budget (pagu)
            const lelangNama = document.getElementById('lelang-nama').value;
            const matchKeg = appState.kegiatan.find(k => k.nama === lelangNama);
            if (matchKeg && typeof isKegiatanTidakDilaksanakan === 'function' && isKegiatanTidakDilaksanakan(matchKeg)) {
                showToast(`Gagal: Kegiatan "${matchKeg.nama}" berstatus TIDAK DILAKSANAKAN sehingga tidak dapat disimpan sebagai Lelang!`, 'error');
                return;
            }
            if (matchKeg) {
                const paguMat = Number(matchKeg.paguMaterial) || 0;
                if (paguMat > 0 && wizardResult.kontrak > paguMat) {
                    showToast(`Gagal: Nilai lelang pemenang (${formatRupiah(wizardResult.kontrak)}) melebihi Pagu Material/Bahan Baku (${formatRupiah(paguMat)})!`, 'error');
                    return;
                }
                if (wizardResult.kontrak > Number(matchKeg.pagu)) {
                    showToast(`Gagal: Nilai lelang pemenang (${formatRupiah(wizardResult.kontrak)}) melebihi Pagu Anggaran Kegiatan (${formatRupiah(matchKeg.pagu)})!`, 'error');
                    return;
                }
            }

            let bahpNo = "";
            if (editId) {
                let existing = appState.auctions.find(a => a.id === editId);
                bahpNo = existing && existing.noBa ? existing.noBa : generateNoBahpLelang();
            } else {
                bahpNo = generateNoBahpLelang();
            }

            const payload = {
                id: editId || 'lel-' + Date.now().toString(),
                no: document.getElementById('lelang-no').value,
                noBa: bahpNo,
                tanggal: document.getElementById('lelang-tanggal').value,
                tglDeadline: document.getElementById('lelang-deadline').value,
                tglSah: document.getElementById('lelang-tgl-sah').value,
                nama: document.getElementById('lelang-nama').value,
                tpk: document.getElementById('lelang-tpk').value,
                infoPagu: document.getElementById('lelang-info-pagu').value,
                items: currentLelangItems,
                suppliers: currentLelangSuppliers,
                pemenang: wizardResult.pemenang,
                kontrak: wizardResult.kontrak,
                pengirimanPemenang: wizardResult.pengirimanPemenang,
                pdfUrl: existing ? existing.pdfUrl : ''
            };

            const userRole = currentUser ? (currentUser.role || '') : '';
            showLoading(true, 'Menyimpan Paket Lelang ke Google Sheets...');
            google.script.run
                .withSuccessHandler(function () {
                    refreshCloudData();
                    closeModal('modal-lelang');
                })
                .withFailureHandler(function (err) {
                    showLoading(false);
                    showToast('Gagal simpan lelang: ' + err.toString(), 'error');
                })
                .saveItem('auctions', schemas.auctions, payload, userRole);
        }

        function updateFilterKegiatanOptions() {
            const filterIds = [
                'filter-lelang-kegiatan',
                'filter-spj-barang-kegiatan',
                'filter-spj-pekerja-kegiatan',
                'filter-bast-kegiatan'
            ];

            // Kumpulkan semua nama kegiatan unik dari master dan data transaksi
            const kegSet = new Set();
            (appState.kegiatan || []).forEach(k => {
                if (k && k.nama && k.nama.trim()) kegSet.add(k.nama.trim());
            });
            (appState.auctions || []).forEach(a => {
                if (a && a.nama && a.nama.trim()) kegSet.add(a.nama.trim());
            });
            (appState.procurements || []).forEach(p => {
                if (p && p.kegiatan && p.kegiatan.trim()) kegSet.add(p.kegiatan.trim());
            });
            (appState.workers || []).forEach(w => {
                const name = w.proyek || w.kegiatan;
                if (name && name.trim()) kegSet.add(name.trim());
            });
            (appState.basts || []).forEach(b => {
                if (b && b.kegiatan && b.kegiatan.trim()) kegSet.add(b.kegiatan.trim());
            });

            const sortedKegiatan = Array.from(kegSet).sort((a, b) => a.localeCompare(b));

            filterIds.forEach(id => {
                const select = document.getElementById(id);
                if (!select) return;
                const currentVal = select.value;
                select.innerHTML = '<option value="">-- Semua Kegiatan --</option>';
                sortedKegiatan.forEach(name => {
                    const opt = document.createElement('option');
                    opt.value = name;
                    opt.textContent = name;
                    select.appendChild(opt);
                });
                if (currentVal && sortedKegiatan.includes(currentVal)) {
                    select.value = currentVal;
                }
            });
            updateRekapKegiatanOptions(currentActiveYear);
        }

        function updateRekapKegiatanOptions(targetYear) {
            const kegSelect = document.getElementById('rekap-kegiatan');
            if (!kegSelect) return;
            const yr = targetYear || currentActiveYear || new Date().getFullYear();
            const currentVal = kegSelect.value;

            kegSelect.innerHTML = `<option value="">-- Semua Kegiatan (${yr}) --</option>`;
            const kegsInYear = (appState.kegiatan || []).filter(k => !k.tahun || String(k.tahun) === String(yr));
            kegsInYear.forEach(k => {
                const opt = document.createElement('option');
                opt.value = k.nama;
                opt.textContent = `${k.kode ? k.kode + ' - ' : ''}${k.nama}`;
                kegSelect.appendChild(opt);
            });

            if (currentVal && kegsInYear.some(k => k.nama === currentVal)) {
                kegSelect.value = currentVal;
            }
        }

        function clearFilterLelang() {
            const sel = document.getElementById('filter-lelang-kegiatan');
            const inp = document.getElementById('search-lelang');
            if (sel) sel.value = '';
            if (inp) inp.value = '';
            renderLelang();
        }

        function clearFilterSpjBarang() {
            const sel = document.getElementById('filter-spj-barang-kegiatan');
            const inp = document.getElementById('search-spj-barang');
            if (sel) sel.value = '';
            if (inp) inp.value = '';
            renderSpjBarang();
        }

        function clearFilterSpjPekerja() {
            const sel = document.getElementById('filter-spj-pekerja-kegiatan');
            const inp = document.getElementById('search-spj-pekerja');
            if (sel) sel.value = '';
            if (inp) inp.value = '';
            renderSpjPekerja();
        }

        function clearFilterBast() {
            const sel = document.getElementById('filter-bast-kegiatan');
            const inp = document.getElementById('search-bast');
            if (sel) sel.value = '';
            if (inp) inp.value = '';
            renderBast();
        }

        function renderLelang() {
            const body = document.getElementById('table-lelang-body');
            if (!body) return;
            body.innerHTML = '';

            const perms = getCurrentUserPermissions();
            const canDelete = perms.canDelete;
            const canEditLelang = perms.canEditLelang;

            const selectedKeg = (document.getElementById('filter-lelang-kegiatan')?.value || '').trim();
            const searchKeyword = (document.getElementById('search-lelang')?.value || '').trim().toLowerCase();
            const btnClear = document.getElementById('btn-clear-lelang');
            if (btnClear) {
                btnClear.classList.toggle('hidden', !searchKeyword && !selectedKeg);
            }

            const total = (appState.auctions || []).length;
            if (total === 0) {
                body.innerHTML = `<tr><td colspan="7" class="p-4 text-center text-slate-400">Belum ada paket lelang TPK yang tercatat.</td></tr>`;
                const badge = document.getElementById('badge-count-lelang');
                if (badge) badge.textContent = '0 data';
                return;
            }

            const filtered = appState.auctions.filter((item) => {
                if (selectedKeg && item.nama !== selectedKeg) {
                    return false;
                }
                if (searchKeyword) {
                    let itemsStr = '';
                    if (Array.isArray(item.items)) {
                        itemsStr = item.items.map(it => it.nama || '').join(' ');
                    } else if (typeof item.items === 'string') {
                        itemsStr = item.items;
                    }

                    let supsStr = '';
                    if (Array.isArray(item.suppliers)) {
                        supsStr = item.suppliers.map(s => s.nama || '').join(' ');
                    } else if (typeof item.suppliers === 'string') {
                        supsStr = item.suppliers;
                    }

                    const searchBlob = [
                        item.no,
                        item.noBa,
                        item.nama,
                        item.tpk,
                        item.pemenang,
                        item.infoPagu,
                        itemsStr,
                        supsStr
                    ].filter(Boolean).join(' ').toLowerCase();

                    if (!searchBlob.includes(searchKeyword)) {
                        return false;
                    }
                }
                return true;
            });

            const badge = document.getElementById('badge-count-lelang');
            if (badge) {
                badge.textContent = `${filtered.length} dari ${total} data`;
            }

            if (filtered.length === 0) {
                body.innerHTML = `
                    <tr>
                        <td colspan="7" class="p-8 text-center bg-slate-50/50">
                            <div class="flex flex-col items-center justify-center text-slate-400">
                                <i class="fa-solid fa-filter-circle-xmark text-3xl mb-2 text-slate-300"></i>
                                <p class="text-xs font-semibold text-slate-600">Tidak ada paket lelang yang sesuai dengan filter / kata kunci.</p>
                                <p class="text-[11px] text-slate-400 mt-0.5">Coba ubah opsi kegiatan atau bersihkan kata kunci pencarian.</p>
                                <button type="button" onclick="clearFilterLelang()" class="mt-2.5 px-3 py-1 bg-blue-50 hover:bg-blue-100 text-lte-blue rounded border border-blue-200 text-xs font-bold transition-all">
                                    <i class="fa-solid fa-rotate-left mr-1"></i> Reset Filter
                                </button>
                            </div>
                        </td>
                    </tr>
                `;
                return;
            }

            filtered.forEach((item, idx) => {
                // Pastikan suppliers & items sudah berupa array, bukan string JSON
                if (typeof item.suppliers === 'string') { try { item.suppliers = JSON.parse(item.suppliers); } catch (e) { item.suppliers = []; } }
                if (typeof item.items === 'string') { try { item.items = JSON.parse(item.items); } catch (e) { item.items = []; } }
                if (!Array.isArray(item.suppliers)) item.suppliers = [];
                if (!Array.isArray(item.items)) item.items = [];

                let listSeps = item.suppliers.length > 0 ? item.suppliers.map((s, i) => `<span class="block text-[11px] text-slate-500 font-medium">${i + 1}. ${s.nama} (${s.pengiriman} Hari)</span>`).join('') : '-';
                let listBrgs = item.items.length > 0 ? item.items.map(it => `<span class="block text-[11px] text-slate-600 font-semibold">• ${it.nama} (Qty: ${it.qty} ${it.satuan})</span>`).join('') : '-';

                const btnEdit = canEditLelang ? `<button onclick="editLelang('${item.id}')" class="p-1 text-blue-500 hover:text-blue-800 hover:bg-blue-50 rounded" title="Edit"><i class="fa-solid fa-pen"></i></button>` : '';
                const btnDel = canDelete ? `<button onclick="deleteItem('auctions', '${item.id}', 'lelang')" class="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded" title="Hapus"><i class="fa-solid fa-trash-can"></i></button>` : '';
                const btnDraft = perms.canCreatePdf ? `<button onclick="openDraftDocWorkflow('lelang', '${item.id}')" class="p-1 text-blue-600 hover:text-blue-900 hover:bg-blue-50 rounded" title="Atur Draf di Google Docs dulu sebelum jadi PDF"><i class="fa-solid fa-file-pen text-sm"></i></button>` : '';
                const btnPdf = perms.canCreatePdf ? `<button onclick="printCloudPDF('lelang', '${item.id}')" class="p-1 text-rose-600 hover:text-rose-900 hover:bg-slate-100 rounded" title="Cetak PDF Langsung"><i class="fa-solid fa-file-pdf text-sm"></i></button>` : '';

                body.innerHTML += `
                    <tr class="hover:bg-slate-50 transition-colors">
                        <td class="p-3 text-center font-mono font-bold text-slate-400">${idx + 1}</td>
                        <td class="p-3">
                            <span class="block font-bold text-lte-blue font-mono text-[11px]">SPP: ${item.no}</span>
                            <span class="block font-bold text-teal-800 font-mono text-[10px] mt-0.5">BAHP: ${item.noBa || '-'}</span>
                            <span class="text-[10px] text-slate-400 block mt-1">Undangan: ${formatDateIndonesia(item.tanggal)}</span>
                        </td>
                        <td class="p-3">
                            <span class="font-extrabold text-slate-800 block">${item.nama}</span>
                            <span class="text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded font-bold mt-1 inline-block"><i class="fa-solid fa-people-group mr-1"></i>${item.tpk}</span>
                        </td>
                        <td class="p-3">
                            <div class="space-y-0.5 mb-1">${listBrgs}</div>
                            <span class="text-[10px] text-slate-400 font-semibold uppercase block">HPS: ${item.infoPagu}</span>
                        </td>
                        <td class="p-3"><div class="space-y-1">${listSeps}</div></td>
                        <td class="p-3">
                            <span class="text-xs text-emerald-700 font-black flex items-center gap-1 uppercase"><i class="fa-solid fa-circle-check text-emerald-500"></i> ${item.pemenang}</span>
                            <span class="text-xs font-extrabold text-slate-700 font-mono block mt-1">${formatRupiah(item.kontrak)}</span>
                            <span class="text-[10px] text-teal-600 font-semibold block mt-0.5">Sah: ${formatDateIndonesia(item.tglSah || item.tanggal)}</span>
                        </td>
                        <td class="p-3 text-center">
                            <div class="flex items-center justify-center gap-1">
                                <button onclick="viewPDF('lelang', '${item.id}')" class="p-1 text-indigo-600 hover:text-indigo-950 hover:bg-slate-100 rounded" title="Lihat Pratinjau"><i class="fa-solid fa-eye text-sm"></i></button>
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

        function editLelang(id, skipPdfWarning) {
            const perms = getCurrentUserPermissions();
            if (currentUser && !perms.canEditLelang) {
                showToast(`Peran ${perms.label} tidak memiliki hak untuk mengedit paket lelang.`, 'error');
                return;
            }

            const item = appState.auctions.find(x => x.id === id);
            if (!item) return;

            if (!skipPdfWarning && item.pdfUrl && String(item.pdfUrl).trim() !== '') {
                confirmPdfProtectedAction('edit', item, () => editLelang(id, true));
                return;
            }

            goToStep1();

            document.getElementById('lelang-edit-id').value = item.id;
            document.getElementById('lelang-tanggal').value = _toDateInputVal(item.tanggal);
            document.getElementById('lelang-deadline').value = _toDateInputVal(item.tglDeadline);
            document.getElementById('lelang-tgl-sah').value = _toDateInputVal(item.tglSah);

            const tpkEl = document.getElementById('lelang-tpk');
            populateSelectOptions('lelang-tpk', appState.tpk || [], 'nama', 'nama', '-- Pilih Struktur TPK --');
            if (tpkEl && item.tpk) {
                if (!Array.from(tpkEl.options).some(o => o.value === item.tpk)) {
                    tpkEl.innerHTML += `<option value="${item.tpk}">${item.tpk}</option>`;
                }
                tpkEl.value = item.tpk;
            }

            const namaEl = document.getElementById('lelang-nama');
            populateSelectOptions('lelang-nama', appState.kegiatan || [], 'nama', 'nama', '-- Pilih Nama Kegiatan --');
            if (namaEl && item.nama) {
                if (!Array.from(namaEl.options).some(o => o.value === item.nama)) {
                    namaEl.innerHTML += `<option value="${item.nama}">${item.nama}</option>`;
                }
                namaEl.value = item.nama;
            }

            autoFillLelangKegiatan();
            if (item.infoPagu && !document.getElementById('lelang-info-pagu').value) {
                document.getElementById('lelang-info-pagu').value = item.infoPagu;
            }
            document.getElementById('lelang-no').value = item.no || '';

            const supContainer = document.getElementById('supplier-container');
            supContainer.innerHTML = '';
            if (typeof item.suppliers === 'string') { try { item.suppliers = JSON.parse(item.suppliers); } catch (e) { item.suppliers = []; } }
            if (typeof item.items === 'string') { try { item.items = JSON.parse(item.items); } catch (e) { item.items = []; } }
            if (!Array.isArray(item.suppliers)) item.suppliers = [];
            if (!Array.isArray(item.items)) item.items = [];

            if (item.suppliers.length > 0) {
                item.suppliers.forEach(s => {
                    const matchedSup = (appState.supplier || []).find(ms =>
                        (s.nama && ms.nama && ms.nama.trim().toLowerCase() === String(s.nama).trim().toLowerCase()) ||
                        (s.id && String(ms.id) === String(s.id))
                    );
                    addLelangSupplierRow(matchedSup ? matchedSup.nama : (s.nama || ''));
                });
            } else {
                addLelangSupplierRow(appState.supplier[0]?.nama || '');
                addLelangSupplierRow(appState.supplier[1]?.nama || '');
            }

            const itemTbody = document.getElementById('lelang-items-tbody');
            itemTbody.innerHTML = '';
            if (item.items.length > 0) {
                item.items.forEach(it => {
                    const matchedBarang = (appState.barang || []).find(b =>
                        (it.barangId && String(b.id) === String(it.barangId)) ||
                        (it.nama && b.nama && b.nama.trim().toLowerCase() === String(it.nama).trim().toLowerCase())
                    );
                    addLelangItemRow(matchedBarang ? matchedBarang.id : '', it);
                    const lastRow = itemTbody.lastElementChild;
                    if (lastRow) {
                        const qtyEl = lastRow.querySelector('.item-input-qty');
                        if (qtyEl && it.qty !== undefined) qtyEl.value = it.qty;
                        const satEl = lastRow.querySelector('.item-input-satuan');
                        if (satEl && !satEl.value && it.satuan) satEl.value = it.satuan;
                        if (typeof recalcLelangItemRow === 'function') recalcLelangItemRow(lastRow.id);
                    }
                });
            } else {
                addLelangItemRow(appState.barang[0]?.id || '');
                addLelangItemRow(appState.barang[1]?.id || '');
            }

            openModal('modal-lelang');
        }
