        // =====================================================================
        // =====================================================================
        function populatePekerjaProyekOptions() {
            const select = document.getElementById('spj-pekerja-proyek');
            if (!select) return;
            select.innerHTML = '<option value="">-- Pilih Proyek / Kegiatan --</option>';

            const activeKegList = (typeof getActiveKegiatanList === 'function') ? getActiveKegiatanList() : (appState.kegiatan || []);
            const activeKegNames = new Set(activeKegList.map(k => k.nama));
            const completedProcurementNames = [...new Set(appState.procurements.map(p => p.kegiatan))].filter(nm => activeKegNames.has(nm));

            // 1. Group proyek yang sudah terealisasi pengadaan materialnya (Rekomendasi)
            if (completedProcurementNames.length > 0) {
                const optGroupReady = document.createElement('optgroup');
                optGroupReady.label = 'Proyek Terbelanja Material (Direkomendasikan)';
                completedProcurementNames.forEach(proj => {
                    const opt = document.createElement('option');
                    opt.value = proj;
                    opt.textContent = proj + ' ✓';
                    optGroupReady.appendChild(opt);
                });
                select.appendChild(optGroupReady);
            }

            // 2. Group proyek master lainnya yang belum memiliki realisasi belanja material (Alternatif)
            const otherKegiatan = activeKegList.filter(k => !completedProcurementNames.includes(k.nama));
            if (otherKegiatan.length > 0) {
                const optGroupOther = document.createElement('optgroup');
                optGroupOther.label = 'Semua Kegiatan Master';
                otherKegiatan.forEach(k => {
                    const opt = document.createElement('option');
                    opt.value = k.nama;
                    opt.textContent = k.nama;
                    optGroupOther.appendChild(opt);
                });
                select.appendChild(optGroupOther);
            }

            if (completedProcurementNames.length === 0 && otherKegiatan.length === 0) {
                select.innerHTML = '<option value="">[Wajib Setup Master Kegiatan dahulu!]</option>';
            }
        }

        function generateNoSpjPekerja() {
            let dateVal = (document.getElementById('spj-pekerja-tgl-bayar') && document.getElementById('spj-pekerja-tgl-bayar').value)
                || (document.getElementById('spj-pekerja-tgl-mulai') && document.getElementById('spj-pekerja-tgl-mulai').value) || '';
            let year = dateVal ? new Date(dateVal).getFullYear() : (currentActiveYear || new Date().getFullYear());
            let num = getDocSequenceForYear(appState.workers, ['tglBayar', 'tglMulai'], year);
            let padNum = String(num).padStart(3, '0');
            return `027/${padNum}/429.523.01/${year}`;
        }

        function openSpjPekerjaModal() {
            const perms = getCurrentUserPermissions();
            if (currentUser && !perms.canCreateSpjPekerja) {
                showToast(`Peran ${perms.label} tidak memiliki hak untuk merekam SPJ Upah Pekerja.`, 'error');
                return;
            }

            document.getElementById('spj-pekerja-edit-id').value = '';

            // 1. Inisialisasi Aliran Tanggal
            const today = new Date().toISOString().substring(0, 10);
            document.getElementById('spj-pekerja-tgl-mulai').value = today;
            document.getElementById('spj-pekerja-tgl-bayar').value = today;

            // 2. Generate Nomor Otomatis
            document.getElementById('spj-pekerja-no').value = generateNoSpjPekerja();

            // Bind perubahan nomor ke tanggal bayar
            document.getElementById('spj-pekerja-tgl-bayar').onchange = function () {
                document.getElementById('spj-pekerja-no').value = generateNoSpjPekerja();
            };

            // 3. Populasi Dropdown Proyek Terbelanja (Pilar 1)
            populatePekerjaProyekOptions();

            const warningContainer = document.getElementById('spj-pekerja-budget-warning-container');
            if (warningContainer) warningContainer.classList.add('hidden');

            // 4. Reset Registrasi Pekerja State (Pilar 2)
            activeWorkersList = [];
            cancelEditWorker();

            // 5. Reset Lembar Kehadiran (Pilar 3)
            document.getElementById('spj-pekerja-siklus').value = "1";

            // 6. Reset Pajak & Rekap (Pilar 4)
            document.getElementById('spj-pekerja-pajak-persen').value = "0";

            renderRegistrationTable();
            onSiklusChange();
            openModal('modal-spj-pekerja');
        }

        function onRoleChange() {
            const roleSelect = document.getElementById('add-worker-role');
            const customInput = document.getElementById('add-worker-role-custom');
            if (roleSelect.value === 'Lainnya') {
                customInput.disabled = false;
                customInput.classList.remove('bg-slate-100');
                customInput.focus();
            } else {
                customInput.disabled = true;
                customInput.value = '';
                customInput.classList.add('bg-slate-100');
            }
        }

        function registerWorker() {
            const editId = document.getElementById('edit-worker-id') ? document.getElementById('edit-worker-id').value : '';
            const name = document.getElementById('add-worker-name').value.trim();
            const gender = document.getElementById('add-worker-gender').value;
            const roleSelect = document.getElementById('add-worker-role').value;
            const customRole = document.getElementById('add-worker-role-custom').value.trim();
            const vulnerability = document.getElementById('add-worker-vulnerability').value;

            if (!name) {
                showToast('Nama lengkap pekerja wajib diisi!', 'error');
                return;
            }

            let finalRole = roleSelect;
            if (roleSelect === 'Lainnya') {
                if (!customRole) {
                    showToast('Silakan sebutkan peran jabatan manual Anda!', 'error');
                    return;
                }
                finalRole = customRole;
            }

            // Mode UPDATE PEKERJA
            if (editId) {
                const worker = activeWorkersList.find(w => w.id === editId);
                if (worker) {
                    // Update role & penyesuaian tarif harian jika masih default
                    if (worker.role !== finalRole) {
                        if (worker.role.toLowerCase() === 'tukang' && worker.harian === 150000 && finalRole.toLowerCase() !== 'tukang') {
                            worker.harian = 120000;
                        } else if (worker.role.toLowerCase() !== 'tukang' && worker.harian === 120000 && finalRole.toLowerCase() === 'tukang') {
                            worker.harian = 150000;
                        }
                    }
                    worker.nama = name;
                    worker.gender = gender;
                    worker.role = finalRole;
                    worker.vulnerability = vulnerability;

                    cancelEditWorker();
                    showToast(`Data pekerja ${name} berhasil diperbarui.`);
                    renderRegistrationTable();
                    renderAbsensiTable();
                    renderRekapitulasiTable();
                    return;
                }
            }

            // Mode TAMBAH PEKERJA BARU
            // Default upah standar harian: Tukang (150rb), Pekerja/Lainnya (120rb)
            let defaultHarian = (finalRole.toLowerCase() === 'tukang') ? 150000 : 120000;

            const cycles = parseInt(document.getElementById('spj-pekerja-siklus').value) || 1;
            const totalDays = cycles * 7;
            let presenceArray = Array(totalDays).fill(1); // Default hadir penuh (1 OH)

            activeWorkersList.push({
                id: 'w-' + Date.now() + '-' + activeWorkersList.length,
                nama: name,
                gender: gender,
                role: finalRole,
                vulnerability: vulnerability,
                harian: defaultHarian,
                kehadiran: presenceArray
            });

            // Reset field
            document.getElementById('add-worker-name').value = '';
            document.getElementById('add-worker-role-custom').value = '';
            if (roleSelect === 'Lainnya') {
                document.getElementById('add-worker-role').value = 'Tukang';
                onRoleChange();
            }

            showToast(`Pekerja ${name} berhasil terdaftar.`);
            renderRegistrationTable();
            renderAbsensiTable();
            renderRekapitulasiTable();
        }

        function editRegisteredWorker(id) {
            const worker = activeWorkersList.find(w => w.id === id);
            if (!worker) return;

            const editIdInput = document.getElementById('edit-worker-id');
            if (editIdInput) editIdInput.value = worker.id;

            document.getElementById('add-worker-name').value = worker.nama || '';
            document.getElementById('add-worker-gender').value = worker.gender || 'Laki-laki';

            const roleSelect = document.getElementById('add-worker-role');
            const customInput = document.getElementById('add-worker-role-custom');
            if (worker.role === 'Tukang' || worker.role === 'Pekerja') {
                roleSelect.value = worker.role;
                customInput.disabled = true;
                customInput.value = '';
                customInput.classList.add('bg-slate-100');
            } else {
                roleSelect.value = 'Lainnya';
                customInput.disabled = false;
                customInput.value = worker.role;
                customInput.classList.remove('bg-slate-100');
            }

            document.getElementById('add-worker-vulnerability').value = worker.vulnerability || 'Umum';

            // Ubah tampilan tombol & card form
            const btn = document.getElementById('btn-register-worker');
            const icon = document.getElementById('icon-register-worker');
            const text = document.getElementById('text-register-worker');
            const cancelBtn = document.getElementById('btn-cancel-edit-worker');
            const indicator = document.getElementById('badge-edit-worker-indicator');
            const card = document.getElementById('worker-form-card');

            if (btn) {
                btn.className = "w-full py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded flex items-center justify-center gap-1 shadow-sm transition-all text-xs";
            }
            if (icon) icon.className = "fa-solid fa-user-pen";
            if (text) text.textContent = "Simpan";
            if (cancelBtn) cancelBtn.classList.remove('hidden');
            if (indicator) indicator.classList.remove('hidden');
            if (card) {
                card.classList.remove('bg-slate-50', 'border-slate-200');
                card.classList.add('bg-amber-50/50', 'border-amber-300', 'ring-1', 'ring-amber-300');
            }

            renderRegistrationTable();

            // Fokus ke input nama
            const nameInput = document.getElementById('add-worker-name');
            if (nameInput) {
                nameInput.focus();
                nameInput.select();
            }
        }

        function cancelEditWorker() {
            const editIdInput = document.getElementById('edit-worker-id');
            if (editIdInput) editIdInput.value = '';

            document.getElementById('add-worker-name').value = '';
            document.getElementById('add-worker-gender').value = 'Laki-laki';
            document.getElementById('add-worker-role').value = 'Tukang';
            document.getElementById('add-worker-role-custom').value = '';
            document.getElementById('add-worker-role-custom').disabled = true;
            document.getElementById('add-worker-role-custom').classList.add('bg-slate-100');
            document.getElementById('add-worker-vulnerability').value = 'Umum';

            const btn = document.getElementById('btn-register-worker');
            const icon = document.getElementById('icon-register-worker');
            const text = document.getElementById('text-register-worker');
            const cancelBtn = document.getElementById('btn-cancel-edit-worker');
            const indicator = document.getElementById('badge-edit-worker-indicator');
            const card = document.getElementById('worker-form-card');

            if (btn) {
                btn.className = "w-full py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded flex items-center justify-center gap-1 shadow-sm transition-all text-xs";
            }
            if (icon) icon.className = "fa-solid fa-user-plus";
            if (text) text.textContent = "Tambah";
            if (cancelBtn) cancelBtn.classList.add('hidden');
            if (indicator) indicator.classList.add('hidden');
            if (card) {
                card.classList.add('bg-slate-50', 'border-slate-200');
                card.classList.remove('bg-amber-50/50', 'border-amber-300', 'ring-1', 'ring-amber-300');
            }

            renderRegistrationTable();
        }

        function removeRegisteredWorker(id) {
            const editIdInput = document.getElementById('edit-worker-id');
            if (editIdInput && editIdInput.value === id) {
                cancelEditWorker();
            }
            activeWorkersList = activeWorkersList.filter(w => w.id !== id);
            renderRegistrationTable();
            renderAbsensiTable();
            renderRekapitulasiTable();
        }

        function renderRegistrationTable() {
            const tbody = document.getElementById('worker-registration-tbody');
            tbody.innerHTML = '';
            if (activeWorkersList.length === 0) {
                tbody.innerHTML = `<tr><td colspan="6" class="p-4 text-center text-slate-400 italic font-medium">Belum ada pekerja terdaftar. Silakan tambahkan melalui form di atas.</td></tr>`;
                return;
            }

            const currentEditId = document.getElementById('edit-worker-id') ? document.getElementById('edit-worker-id').value : '';

            activeWorkersList.forEach((w, index) => {
                let badgeClass = w.vulnerability === 'Umum' ? 'bg-slate-100 text-slate-700' :
                    (w.vulnerability === 'RTM' || w.vulnerability === 'Miskin Ekstrem') ? 'bg-rose-100 text-rose-800 font-bold' :
                        'bg-amber-100 text-amber-800';

                const isEditing = (currentEditId === w.id);
                const rowClass = isEditing
                    ? 'bg-amber-50/80 font-semibold ring-1 ring-amber-400 text-xs'
                    : 'hover:bg-slate-50 transition-colors text-xs';

                tbody.innerHTML += `
                    <tr class="${rowClass}">
                        <td class="p-2.5 text-center font-bold text-slate-400 font-mono">${index + 1}</td>
                        <td class="p-2.5 font-bold text-slate-800 flex items-center gap-1.5">
                            ${isEditing ? '<i class="fa-solid fa-pen text-amber-600 text-[10px]"></i>' : ''}
                            <span>${w.nama}</span>
                        </td>
                        <td class="p-2.5 text-slate-600">${w.gender}</td>
                        <td class="p-2.5"><span class="px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-bold text-[10px]">${w.role}</span></td>
                        <td class="p-2.5"><span class="px-2 py-0.5 rounded text-[10px] ${badgeClass}">${w.vulnerability}</span></td>
                        <td class="p-2.5 text-center">
                            <div class="flex items-center justify-center gap-1">
                                <button type="button" onclick="editRegisteredWorker('${w.id}')" class="text-blue-600 hover:text-blue-800 hover:bg-blue-50 p-1 rounded transition-colors" title="Edit Data Pekerja">
                                    <i class="fa-solid fa-pen-to-square"></i>
                                </button>
                                <button type="button" onclick="removeRegisteredWorker('${w.id}')" class="text-rose-500 hover:text-rose-700 hover:bg-rose-50 p-1 rounded transition-colors" title="Hapus Pekerja">
                                    <i class="fa-solid fa-trash-can"></i>
                                </button>
                            </div>
                        </td>
                    </tr>
                `;
            });
        }

        function onSiklusChange() {
            const cycles = parseInt(document.getElementById('spj-pekerja-siklus').value) || 1;
            const totalDays = cycles * 7;

            // Sesuaikan kapasitas array kehadiran di masing-masing pekerja
            activeWorkersList.forEach(w => {
                if (!Array.isArray(w.kehadiran)) w.kehadiran = [];
                if (w.kehadiran.length < totalDays) {
                    while (w.kehadiran.length < totalDays) w.kehadiran.push(1);
                } else if (w.kehadiran.length > totalDays) {
                    w.kehadiran = w.kehadiran.slice(0, totalDays);
                }
            });

            renderAbsensiHeader();
            renderAbsensiTable();
            renderRekapitulasiTable();
        }

        function renderAbsensiHeader() {
            const tr = document.getElementById('absensi-header-tr');
            const cycles = parseInt(document.getElementById('spj-pekerja-siklus').value) || 1;
            const totalDays = cycles * 7;
            const tglMulaiVal = document.getElementById('spj-pekerja-tgl-mulai').value;
            const daysName = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
            const monthsName = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agt", "Sep", "Okt", "Nov", "Des"];

            let html = `
                <th class="p-2.5 w-12 text-center border-r border-slate-200">No</th>
                <th class="p-2.5 w-48 border-r border-slate-200">Nama Pekerja</th>
                <th class="p-2.5 w-24 border-r border-slate-200">Jabatan</th>
            `;

            let startDate = tglMulaiVal ? new Date(tglMulaiVal) : null;

            for (let d = 1; d <= totalDays; d++) {
                let dateLabel = `H${d}`;
                let dateSub = '';
                if (startDate && !isNaN(startDate.getTime())) {
                    const curr = new Date(startDate);
                    curr.setDate(startDate.getDate() + (d - 1));
                    const dayName = daysName[curr.getDay()];
                    const dateNum = String(curr.getDate()).padStart(2, '0');
                    const monthLabel = monthsName[curr.getMonth()];
                    dateLabel = dayName;
                    dateSub = `<span class="block text-[8px] text-slate-400 font-normal mt-0.5">${dateNum} ${monthLabel}</span>`;
                }
                html += `
                    <th class="p-1 text-center font-mono w-10 border-r border-slate-200 bg-amber-50/40 text-[9px] leading-tight font-bold">
                        ${dateLabel}
                        ${dateSub}
                    </th>`;
            }
            html += `<th class="p-2.5 w-20 text-center bg-slate-200/60">Hadir</th>`;
            tr.innerHTML = html;
        }

        function renderAbsensiTable() {
            const tbody = document.getElementById('absensi-tbody');
            tbody.innerHTML = '';

            if (activeWorkersList.length === 0) {
                tbody.innerHTML = `<tr><td class="p-4 text-center text-slate-400 italic font-medium" colspan="100">Daftar absensi kosong. Mohon daftarkan pekerja pada Pilar Kedua terlebih dahulu.</td></tr>`;
                return;
            }

            const cycles = parseInt(document.getElementById('spj-pekerja-siklus').value) || 1;
            const totalDays = cycles * 7;

            activeWorkersList.forEach((w, index) => {
                let daysButtonsHtml = '';
                let totalHadir = 0;

                for (let d = 0; d < totalDays; d++) {
                    const val = getAttendanceValue(w.kehadiran ? w.kehadiran[d] : 0);
                    totalHadir += val;

                    let btnClass = 'bg-slate-100 hover:bg-slate-200 text-slate-400 border-slate-200';
                    let btnLabel = '-';
                    let btnTitle = 'Absen (0 OH) — Klik untuk Hadir Penuh (1 OH)';
                    if (val >= 1) {
                        btnClass = 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700 shadow-2xs';
                        btnLabel = '1';
                        btnTitle = 'Hadir Penuh (1 OH) — Klik untuk Setengah Hari (0,5 OH)';
                    } else if (val > 0) {
                        btnClass = 'bg-amber-500 hover:bg-amber-600 text-white border-amber-600 shadow-2xs';
                        btnLabel = '½';
                        btnTitle = 'Setengah Hari (0,5 OH) — Klik untuk Absen (0 OH)';
                    }

                    daysButtonsHtml += `
                        <td class="p-1 text-center border-r border-slate-100">
                            <button type="button" onclick="togglePresence('${w.id}', ${d})" title="${btnTitle}"
                                class="w-7 h-6 rounded border text-[10px] font-mono font-extrabold transition-all cursor-pointer select-none ${btnClass}">
                                ${btnLabel}
                            </button>
                        </td>
                    `;
                }

                totalHadir = Math.round(totalHadir * 100) / 100;

                tbody.innerHTML += `
                    <tr class="hover:bg-slate-50 transition-colors text-xs">
                        <td class="p-2.5 text-center font-bold text-slate-400 font-mono border-r border-slate-100">${index + 1}</td>
                        <td class="p-2.5 font-bold text-slate-800 border-r border-slate-100 truncate">${w.nama}</td>
                        <td class="p-2.5 text-slate-500 border-r border-slate-100">${w.role}</td>
                        ${daysButtonsHtml}
                        <td class="p-2.5 text-center font-bold text-slate-800 bg-slate-50 font-mono" id="presence-count-${w.id}">${formatHokDisplay(totalHadir)} Hari</td>
                    </tr>
                `;
            });
        }

        function togglePresence(workerId, dayIndex) {
            const worker = activeWorkersList.find(w => w.id === workerId);
            if (worker) {
                if (!Array.isArray(worker.kehadiran)) worker.kehadiran = [];
                const cur = getAttendanceValue(worker.kehadiran[dayIndex]);
                // Siklus 3-status: 1 (Penuh) -> 0.5 (Setengah Hari) -> 0 (Absen) -> 1 (Penuh)
                const nextVal = cur >= 1 ? 0.5 : (cur > 0 ? 0 : 1);
                worker.kehadiran[dayIndex] = nextVal;

                renderAbsensiTable();
                renderRekapitulasiTable();
            }
        }

        function setAllAttendance(valOrBool) {
            const numericVal = valOrBool === true ? 1 : (valOrBool === false ? 0 : getAttendanceValue(valOrBool));
            activeWorkersList.forEach(w => {
                if (!Array.isArray(w.kehadiran)) w.kehadiran = [];
                w.kehadiran = w.kehadiran.map(() => numericVal);
            });
            renderAbsensiTable();
            renderRekapitulasiTable();
        }

        function renderRekapitulasiTable() {
            const tbody = document.getElementById('rekapitulasi-tbody');
            tbody.innerHTML = '';

            if (activeWorkersList.length === 0) {
                tbody.innerHTML = `<tr><td colspan="8" class="p-4 text-center text-slate-400 italic font-medium">Rekapitulasi kosong. Tambahkan pekerja & isi data absensi.</td></tr>`;
                recalcAllSalaryCalculations();
                return;
            }

            activeWorkersList.forEach((w, index) => {
                const totalHadir = sumWorkerAttendance(w.kehadiran, w.hadir);
                const harian = Number(w.harian) || 0;
                const subtotal = Math.round(totalHadir * harian);

                tbody.innerHTML += `
                    <tr class="hover:bg-slate-50 transition-colors text-xs">
                        <td class="p-2.5 text-center font-bold text-slate-400 font-mono">${index + 1}</td>
                        <td class="p-2.5 font-bold text-slate-800">${w.nama}</td>
                        <td class="p-2.5 text-slate-600">${w.role}</td>
                        <td class="p-2.5 text-center text-slate-500">${w.gender}</td>
                        <td class="p-2.5 text-center font-mono font-bold text-amber-800 bg-amber-50/40">${formatHokDisplay(totalHadir)} Hari</td>
                        <td class="p-2.5 text-right">
                            <input type="number" value="${harian}" min="0" step="5000"
                                oninput="updateWorkerDailyRate('${w.id}', this.value)"
                                class="w-28 border border-slate-300 rounded p-1 text-right font-mono font-semibold text-slate-800 bg-white">
                        </td>
                        <td class="p-2.5 text-right font-mono font-bold text-slate-800" id="rekap-subtotal-${w.id}">${formatRupiah(subtotal)}</td>
                        <td class="p-2.5 text-center text-[10px] text-slate-400 font-signature">Tanda Terima</td>
                    </tr>
                `;
            });

            recalcAllSalaryCalculations();
        }

        function updateWorkerDailyRate(workerId, newRate) {
            const worker = activeWorkersList.find(w => w.id === workerId);
            if (!worker) return;
            worker.harian = Number(newRate) || 0;
            const totalHadir = sumWorkerAttendance(worker.kehadiran, worker.hadir);
            const subEl = document.getElementById(`rekap-subtotal-${workerId}`);
            if (subEl) subEl.textContent = formatRupiah(Math.round(totalHadir * worker.harian));
            recalcAllSalaryCalculations();
        }

        function recalcAllSalaryCalculations() {
            let totalKotor = 0;
            activeWorkersList.forEach(w => {
                const totalHadir = sumWorkerAttendance(w.kehadiran, w.hadir);
                totalKotor += Math.round(totalHadir * (Number(w.harian) || 0));
            });

            const pajakPersen = Number(document.getElementById('spj-pekerja-pajak-persen')?.value) || 0;
            const pajakNilai = (totalKotor * pajakPersen) / 100;
            const totalBersih = totalKotor - pajakNilai;

            const kotorEl = document.getElementById('summary-total-kotor');
            const pajakEl = document.getElementById('summary-total-pajak');
            const bersihEl = document.getElementById('summary-total-bersih');
            if (kotorEl) kotorEl.textContent = formatRupiah(totalKotor);
            if (pajakEl) pajakEl.textContent = formatRupiah(pajakNilai);
            if (bersihEl) bersihEl.textContent = formatRupiah(totalBersih);

            // Evaluasi live terhadap Pagu Upah/Tenaga & Total Pagu Kegiatan
            const projName = document.getElementById('spj-pekerja-proyek')?.value || '';
            const editId = document.getElementById('spj-pekerja-edit-id')?.value || '';
            const matchKeg = (appState.kegiatan || []).find(k => k.nama === projName);
            const submitBtn = document.getElementById('btn-submit-spj-pekerja');
            let overHok = false;
            let overTotal = false;

            if (matchKeg) {
                const usage = getKegiatanBudgetUsage(matchKeg.id, {
                    excludeWorkerId: editId,
                    pendingPekerja: totalKotor
                });
                overHok = !!usage.overHok;
                overTotal = usage.pagu > 0 && usage.remaining < 0;
                const warningEl = document.getElementById('spj-pekerja-budget-warning');
                const warningContainer = document.getElementById('spj-pekerja-budget-warning-container');
                showBudgetWarningWidget(warningEl, usage, 'pekerja');
                if (warningContainer) warningContainer.classList.remove('hidden');
            }

            if (submitBtn) {
                if (overHok || overTotal) {
                    submitBtn.disabled = true;
                    submitBtn.className = "px-5 py-2 font-bold text-white bg-rose-400 cursor-not-allowed rounded text-xs shadow-sm flex items-center gap-1.5 transition-all";
                    submitBtn.innerHTML = `<i class="fa-solid fa-ban"></i> ${overHok ? 'Melebihi Pagu Upah/Tenaga' : 'Melebihi Pagu Kegiatan'}`;
                } else {
                    submitBtn.disabled = false;
                    submitBtn.className = "px-5 py-2 font-bold text-slate-900 bg-lte-yellow hover:bg-yellow-500 rounded text-xs shadow-sm flex items-center gap-1.5 transition-all";
                    submitBtn.innerHTML = `<i class="fa-solid fa-cloud-arrow-up"></i> Simpan & Sahkan Daftar Upah`;
                }
            }
        }

        function saveRichWorkerSpj() {
            const editId = document.getElementById('spj-pekerja-edit-id').value;
            const perms = getCurrentUserPermissions();
            if (currentUser && ((editId && !perms.canEditSpjPekerja) || (!editId && !perms.canCreateSpjPekerja))) {
                showToast(`Peran ${perms.label} tidak memiliki hak untuk menyimpan daftar upah pekerja.`, 'error');
                return;
            }

            const no = document.getElementById('spj-pekerja-no').value.trim();
            const proyek = document.getElementById('spj-pekerja-proyek').value;
            const tglMulai = document.getElementById('spj-pekerja-tgl-mulai').value;
            const tglBayar = document.getElementById('spj-pekerja-tgl-bayar').value;
            const siklus = parseInt(document.getElementById('spj-pekerja-siklus').value) || 1;

            if (!no || !proyek || !tglMulai || !tglBayar) {
                showToast('Mohon lengkapi Nomor Surat, Kegiatan Fisik, Tanggal Mulai, dan Tanggal Bayar!', 'error');
                return;
            }
            if (activeWorkersList.length === 0) {
                showToast('Mohon daftarkan minimal 1 pekerja pada Pilar Kedua!', 'error');
                return;
            }

            const existing = editId ? appState.workers.find(x => x.id === editId) : null;
            const qty = activeWorkersList.length;
            let totalKotor = 0;
            activeWorkersList.forEach(w => {
                const totalHadir = sumWorkerAttendance(w.kehadiran, w.hadir);
                totalKotor += Math.round(totalHadir * (Number(w.harian) || 0));
            });

            const pajakPersen = Number(document.getElementById('spj-pekerja-pajak-persen').value) || 0;
            const pajakNilai = (totalKotor * pajakPersen) / 100;
            const totalBersih = totalKotor - pajakNilai;

            // Dapatkan PKA Pelaksana Penanggung Jawab Proyek dari master data
            const matchKeg = appState.kegiatan.find(k => k.nama === proyek);
            if (matchKeg && typeof isKegiatanTidakDilaksanakan === 'function' && isKegiatanTidakDilaksanakan(matchKeg)) {
                showToast(`Gagal: Kegiatan "${matchKeg.nama}" berstatus TIDAK DILAKSANAKAN sehingga tidak dapat dibuatkan SPJ Upah Pekerja!`, 'error');
                return;
            }
            if (matchKeg) {
                // Proteksi keras anti Over-Budget Pagu Upah/Tenaga & Total Pagu Kegiatan
                const budgetCheck = getKegiatanBudgetUsage(matchKeg.id, {
                    excludeWorkerId: editId,
                    pendingPekerja: totalKotor
                });
                if (budgetCheck.overHok) {
                    const sisaHok = Math.max(0, budgetCheck.paguHok - budgetCheck.spentPekerjaExisting);
                    showToast(`Gagal simpan! Total upah kotor (${formatRupiah(totalKotor)}) melebihi sisa Pagu Upah/Tenaga (${formatRupiah(sisaHok)}) sebesar ${formatRupiah(Math.abs(budgetCheck.remainingHok))}.`, 'error');
                    return;
                }
                if (budgetCheck.pagu > 0 && budgetCheck.remaining < 0) {
                    const sisaTot = Math.max(0, budgetCheck.pagu - (budgetCheck.spentBarangExisting + budgetCheck.spentPekerjaExisting));
                    showToast(`Gagal simpan! Total upah melebihi sisa Total Pagu Kegiatan (${formatRupiah(sisaTot)}) sebesar ${formatRupiah(Math.abs(budgetCheck.remaining))}.`, 'error');
                    return;
                }
            }
            let namaPelaksana = 'Budi Santoso, S.Sos'; // fallback
            if (matchKeg) {
                const matchPel = appState.pelaksana.find(p => p.id === matchKeg.pelaksanaId);
                if (matchPel) namaPelaksana = matchPel.nama;
            }

            // Rata-rata tarif harian
            let rataRataTarif = activeWorkersList.reduce((sum, w) => sum + w.harian, 0) / qty;

            const payload = {
                id: editId || 'work-' + Date.now().toString(),
                no: no,
                proyek: proyek,
                nama: namaPelaksana,
                qty: qty,
                tarif: Math.round(rataRataTarif),
                hari: siklus * 7,
                kotor: totalKotor,
                pajakPersen: pajakPersen,
                pajakNilai: pajakNilai,
                net: totalBersih,
                tglMulai: tglMulai,
                tglBayar: tglBayar,
                siklus: siklus,
                details: JSON.stringify(activeWorkersList),
                pdfUrl: existing ? existing.pdfUrl : ''
            };

            const userRole = currentUser ? (currentUser.role || '') : '';
            showLoading(true, 'Menyimpan Daftar Upah Swakelola ke Google Sheets...');
            google.script.run
                .withSuccessHandler(function (res) {
                    if (res && res.success === false) {
                        showLoading(false);
                        showToast(res.message || 'Gagal menyimpan daftar upah.', 'error');
                        return;
                    }
                    refreshCloudData();
                    closeModal('modal-spj-pekerja');
                    showToast('Dokumen SPJ Upah Pekerja berhasil diamankan.');
                })
                .withFailureHandler(function (err) {
                    showLoading(false);
                    showToast('Gagal simpan upah: ' + err.toString(), 'error');
                })
                .saveItem('workers', schemas.workers, payload, userRole);
        }

        function renderSpjPekerja() {
            const body = document.getElementById('table-spj-pekerja-body');
            if (!body) return;
            body.innerHTML = '';

            const perms = getCurrentUserPermissions();
            const canDelete = perms.canDelete;
            const canEditSpjPekerja = perms.canEditSpjPekerja;

            const selectedKeg = (document.getElementById('filter-spj-pekerja-kegiatan')?.value || '').trim();
            const searchKeyword = (document.getElementById('search-spj-pekerja')?.value || '').trim().toLowerCase();
            const btnClear = document.getElementById('btn-clear-spj-pekerja');
            if (btnClear) {
                btnClear.classList.toggle('hidden', !searchKeyword && !selectedKeg);
            }

            const total = (appState.workers || []).length;
            if (total === 0) {
                body.innerHTML = `<tr><td colspan="9" class="p-4 text-center text-slate-400">Belum ada daftar SPJ upah pekerja swakelola tercatat.</td></tr>`;
                const badge = document.getElementById('badge-count-spj-pekerja');
                if (badge) badge.textContent = '0 data';
                return;
            }

            const filtered = appState.workers.filter((item) => {
                const proyekName = item.proyek || item.kegiatan || '-';
                if (selectedKeg && proyekName !== selectedKeg) {
                    return false;
                }
                if (searchKeyword) {
                    let workersStr = '';
                    if (Array.isArray(item.details)) {
                        workersStr = item.details.map(w => w.nama || '').join(' ');
                    } else if (typeof item.details === 'string') {
                        workersStr = item.details;
                    }

                    const searchBlob = [
                        item.no,
                        proyekName,
                        item.nama, // PKA Pelaksana
                        workersStr
                    ].filter(Boolean).join(' ').toLowerCase();

                    if (!searchBlob.includes(searchKeyword)) {
                        return false;
                    }
                }
                return true;
            });

            const badge = document.getElementById('badge-count-spj-pekerja');
            if (badge) {
                badge.textContent = `${filtered.length} dari ${total} data`;
            }

            if (filtered.length === 0) {
                body.innerHTML = `
                    <tr>
                        <td colspan="9" class="p-8 text-center bg-slate-50/50">
                            <div class="flex flex-col items-center justify-center text-slate-400">
                                <i class="fa-solid fa-filter-circle-xmark text-3xl mb-2 text-slate-300"></i>
                                <p class="text-xs font-semibold text-slate-600">Tidak ada daftar upah kerja yang sesuai dengan filter / kata kunci.</p>
                                <p class="text-[11px] text-slate-400 mt-0.5">Coba ubah opsi kegiatan atau bersihkan kata kunci pencarian.</p>
                                <button type="button" onclick="clearFilterSpjPekerja()" class="mt-2.5 px-3 py-1 bg-amber-50 hover:bg-amber-100 text-amber-700 rounded border border-amber-200 text-xs font-bold transition-all">
                                    <i class="fa-solid fa-rotate-left mr-1"></i> Reset Filter
                                </button>
                            </div>
                        </td>
                    </tr>
                `;
                return;
            }

            filtered.forEach((item, idx) => {
                const proyekName = item.proyek || item.kegiatan || '-';
                const pelaksanaName = item.nama || '-';

                let qtyVal = item.qty || 0;
                if (!qtyVal && item.details) {
                    try {
                        const parsed = typeof item.details === 'string' ? JSON.parse(item.details) : item.details;
                        qtyVal = Array.isArray(parsed) ? parsed.length : 0;
                    } catch (e) {
                        qtyVal = 0;
                    }
                }

                const siklusVal = item.siklus || item.cycles || 1;
                const hariVal = item.hari || (siklusVal * 7);
                const kotorVal = item.kotor || item.totalUpah || 0;
                const netVal = item.net || item.totalUpah || 0;
                const pajakPersenVal = item.pajakPersen || 0;
                const pajakNilaiVal = item.pajakNilai || 0;

                const btnEdit = canEditSpjPekerja ? `<button onclick="editSpjPekerja('${item.id}')" class="p-1 text-blue-500 hover:text-blue-800 hover:bg-blue-50 rounded" title="Edit"><i class="fa-solid fa-pen"></i></button>` : '';
                const btnDel = canDelete ? `<button onclick="deleteItem('workers', '${item.id}', 'spj-pekerja')" class="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded" title="Hapus"><i class="fa-solid fa-trash-can"></i></button>` : '';
                const btnDraft = perms.canCreatePdf ? `<button onclick="openDraftDocWorkflow('spj_pekerja', '${item.id}')" class="p-1 text-blue-600 hover:text-blue-900 hover:bg-blue-50 rounded" title="Atur Draf di Google Docs dulu sebelum jadi PDF"><i class="fa-solid fa-file-pen text-sm"></i></button>` : '';
                const btnPdf = perms.canCreatePdf ? `<button onclick="printCloudPDF('spj_pekerja', '${item.id}')" class="p-1 text-rose-600 hover:text-rose-900 hover:bg-slate-100 rounded" title="Cetak PDF Langsung"><i class="fa-solid fa-file-pdf text-sm"></i></button>` : '';

                body.innerHTML += `
                    <tr class="hover:bg-slate-50 transition-colors">
                        <td class="p-3 text-center font-mono font-bold text-slate-400">${idx + 1}</td>
                        <td class="p-3">
                            <span class="block font-bold text-slate-800 font-mono text-[11px]">${item.no || '-'}</span>
                            <span class="text-[10px] text-slate-400 block mt-0.5">Bayar: ${formatDateIndonesia(item.tglBayar)}</span>
                        </td>
                        <td class="p-3">
                            <span class="font-bold text-slate-800 block">${proyekName}</span>
                            <span class="text-[10px] text-amber-700 font-semibold block mt-0.5"><i class="fa-solid fa-user-check mr-1"></i>${pelaksanaName}</span>
                        </td>
                        <td class="p-3">
                            <span class="font-semibold text-slate-700 block">${siklusVal} Siklus (${qtyVal} Orang)</span>
                            <span class="text-[10px] text-slate-400 block">Mulai: ${formatDateIndonesia(item.tglMulai)}</span>
                        </td>
                        <td class="p-3 font-mono font-bold text-slate-700">${hariVal} Hari</td>
                        <td class="p-3 text-right font-mono text-slate-700">${formatRupiah(kotorVal)}</td>
                        <td class="p-3 text-right font-mono text-rose-600">${formatRupiah(pajakNilaiVal)} <span class="text-[9px] text-slate-400">(${pajakPersenVal}%)</span></td>
                        <td class="p-3 text-right font-mono font-extrabold text-emerald-700">${formatRupiah(netVal)}</td>
                        <td class="p-3 text-center">
                            <div class="flex items-center justify-center gap-1">
                                <button onclick="viewPDF('spj_pekerja', '${item.id}')" class="p-1 text-indigo-600 hover:text-indigo-950 hover:bg-slate-100 rounded" title="Lihat Pratinjau"><i class="fa-solid fa-eye text-sm"></i></button>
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

        function editSpjPekerja(id, skipPdfWarning) {
            const perms = getCurrentUserPermissions();
            if (currentUser && !perms.canEditSpjPekerja) {
                showToast(`Peran ${perms.label} tidak memiliki hak untuk mengedit daftar upah pekerja.`, 'error');
                return;
            }

            const item = appState.workers.find(x => x.id === id);
            if (!item) return;

            if (!skipPdfWarning && item.pdfUrl && String(item.pdfUrl).trim() !== '') {
                confirmPdfProtectedAction('edit', item, () => editSpjPekerja(id, true));
                return;
            }

            document.getElementById('spj-pekerja-edit-id').value = item.id;
            document.getElementById('spj-pekerja-no').value = item.no || '';

            // Populate pilihan proyek dari kegiatan yang ada
            const procKegNames = [...new Set(appState.procurements.map(p => p.kegiatan).filter(Boolean))];
            const proyekName = item.proyek || item.kegiatan || '';
            if (proyekName && !procKegNames.includes(proyekName)) {
                procKegNames.push(proyekName);
            }
            const kegList = appState.kegiatan.filter(k => procKegNames.includes(k.nama));
            if (proyekName && !kegList.some(k => k.nama === proyekName)) {
                kegList.push({ id: proyekName, nama: proyekName });
            }
            populateSelectOptions('spj-pekerja-proyek', kegList.length > 0 ? kegList : appState.kegiatan, 'nama', 'nama', '-- Pilih Kegiatan Fisik --');
            document.getElementById('spj-pekerja-proyek').value = proyekName;

            document.getElementById('spj-pekerja-tgl-mulai').value = item.tglMulai || '';
            document.getElementById('spj-pekerja-tgl-bayar').value = item.tglBayar || '';
            document.getElementById('spj-pekerja-siklus').value = item.siklus || item.cycles || 1;
            document.getElementById('spj-pekerja-pajak-persen').value = item.pajakPersen || 0;

            let parsedDetails = item.details;
            if (typeof parsedDetails === 'string') {
                try { parsedDetails = JSON.parse(parsedDetails); } catch (e) { parsedDetails = []; }
            }
            activeWorkersList = Array.isArray(parsedDetails) ? JSON.parse(JSON.stringify(parsedDetails)) : [];

            if (typeof cancelEditWorker === 'function') cancelEditWorker();
            renderRegistrationTable();
            renderAbsensiHeader();
            renderAbsensiTable();
            renderRekapitulasiTable();
            onSpjPekerjaProyekChange();

            openModal('modal-spj-pekerja');
        }

        // ==================== WORKFLOW ATUR DRAF GOOGLE DOCS SEBELUM PDF FINAL ====================
        window._activeDraftWorkflow = null;

        function openDraftDocWorkflow(type, id) {
            const perms = getCurrentUserPermissions();
            if (currentUser && !perms.canCreatePdf) {
                showToast(`Peran ${perms.label} tidak memiliki hak membuat dokumen PDF.`, 'error');
                return;
            }
            if (isActiveYearLocked()) {
                showToast('Tahun Anggaran ' + currentActiveYear + ' sedang DIKUNCI (Mode Arsip).', 'warning');
                return;
            }

            let label = id;
            if (type === 'spj_pekerja') {
                const it = (appState.workers || []).find(w => w.id === id);
                if (it) label = `SPJ Pekerja • ${it.no || '-'} — ${it.proyek || it.kegiatan || ''}`;
            } else if (type === 'lelang') {
                const it = (appState.auctions || []).find(a => a.id === id);
                if (it) label = `Lelang TPK • ${it.no || '-'} — ${it.nama || ''}`;
            } else if (type === 'spj_barang') {
                const it = (appState.procurements || []).find(p => p.id === id);
                if (it) label = `SPJ Pengadaan • ${it.no || '-'} — ${it.kegiatan || ''}`;
            } else if (type === 'bast') {
                const it = (appState.basts || []).find(b => b.id === id);
                if (it) label = `BAST Resmi • ${it.no || '-'} — ${it.kegiatan || ''}`;
            }
            const userRole = currentUser ? (currentUser.role || '') : '';

            showLoading(true, 'Menyiapkan Draf Google Docs...');
            google.script.run
                .withSuccessHandler(function (res) {
                    showLoading(false);
                    if (res && res.success && res.draftId && res.draftUrl) {
                        window._activeDraftWorkflow = {
                            type: type,
                            id: id,
                            draftId: res.draftId,
                            draftUrl: res.draftUrl,
                            label: label
                        };
                        const subEl = document.getElementById('draft-wf-subtitle');
                        if (subEl) subEl.textContent = label;
                        openModal('modal-draft-pdf-workflow');
                        window.open(res.draftUrl, '_blank', 'noopener,noreferrer');
                        showToast('Draf Google Docs berhasil dibuat! Silakan atur halamannya lalu klik Jadikan PDF Final.', 'success');
                    } else {
                        showToast((res && res.message) || 'Gagal membuat draf Google Docs.', 'error');
                    }
                })
                .withFailureHandler(function (err) {
                    showLoading(false);
                    showToast('Error membuat draf Google Docs: ' + err.toString(), 'error');
                })
                .createDraftDoc(type, id, userRole);
        }

        function reopenActiveDraftDoc() {
            const wf = window._activeDraftWorkflow;
            if (!wf || !wf.draftUrl) return;
            window.open(wf.draftUrl, '_blank', 'noopener,noreferrer');
        }

        function finalizeActiveDraftToPdf() {
            const wf = window._activeDraftWorkflow;
            if (!wf || !wf.draftId) {
                closeModal('modal-draft-pdf-workflow');
                return;
            }
            const userRole = currentUser ? (currentUser.role || '') : '';
            showLoading(true, 'Mengonversi Draf Google Docs ke PDF Final...');
            google.script.run
                .withSuccessHandler(function (res) {
                    showLoading(false);
                    if (res && res.success && res.pdfUrl) {
                        window._activeDraftWorkflow = null;
                        closeModal('modal-draft-pdf-workflow');
                        showToast('PDF Final berhasil dibuat dari draf yang sudah Anda atur!', 'success');
                        openPdfInNewTab(res.pdfUrl);
                        refreshCloudData();
                    } else {
                        showToast((res && res.message) || 'Gagal mengonversi draf ke PDF.', 'error');
                    }
                })
                .withFailureHandler(function (err) {
                    showLoading(false);
                    showToast('Gagal finalisasi PDF: ' + err.toString(), 'error');
                })
                .finalizeDraftToPdf(wf.type, wf.id, wf.draftId, userRole);
        }

        function cancelActiveDraftDoc() {
            const wf = window._activeDraftWorkflow;
            if (!wf || !wf.draftId) {
                closeModal('modal-draft-pdf-workflow');
                return;
            }
            const draftIdToTrash = wf.draftId;
            window._activeDraftWorkflow = null;
            closeModal('modal-draft-pdf-workflow');
            google.script.run
                .withSuccessHandler(function () {
                    showToast('Draf sementara dibatalkan dan dihapus ke Sampah Drive.', 'info');
                })
                .withFailureHandler(function () {})
                .discardDraftDoc(draftIdToTrash);
        }
