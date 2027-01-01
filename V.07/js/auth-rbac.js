        // ==================== AUTHENTICATION & SESSION STATE ====================
        let currentUser = null;
        let currentActiveYear = Number(sessionStorage.getItem('sipab_tahun') || localStorage.getItem('sipab_tahun') || new Date().getFullYear());

        let knownAvailableYears = [];

        function loadLoginAvailableYears() {
            if (typeof google === 'undefined' || !google.script || !google.script.run) {
                populateLoginYears(knownAvailableYears);
                return;
            }
            google.script.run
                .withSuccessHandler(function (years) {
                    if (Array.isArray(years) && years.length > 0) {
                        knownAvailableYears = years.map(Number).filter(y => y >= 2000 && y <= 2100);
                        populateLoginYears(knownAvailableYears);
                    }
                })
                .withFailureHandler(function () {
                    populateLoginYears(knownAvailableYears);
                })
                .getAvailableYears();
        }

        function populateLoginYears(yearsList) {
            const select = document.getElementById('login-tahun');
            if (!select) return;
            const set = new Set();
            const source = (Array.isArray(yearsList) && yearsList.length > 0)
                ? yearsList
                : (knownAvailableYears.length > 0 ? knownAvailableYears : [currentActiveYear || new Date().getFullYear()]);

            source.forEach(y => {
                const numY = Number(y);
                if (numY >= 2000 && numY <= 2100) set.add(numY);
            });
            if (set.size === 0) {
                set.add(new Date().getFullYear());
            }

            const sorted = Array.from(set).sort((a, b) => a - b);
            knownAvailableYears = sorted.slice();
            const curVal = sorted.includes(Number(currentActiveYear)) ? Number(currentActiveYear) : sorted[sorted.length - 1];

            select.innerHTML = '';
            sorted.forEach(yr => {
                const opt = document.createElement('option');
                opt.value = yr;
                opt.textContent = 'Tahun Anggaran ' + yr;
                if (Number(yr) === Number(curVal)) opt.selected = true;
                select.appendChild(opt);
            });
        }

        function updateActiveYearUI(year) {
            const yr = Number(year) || currentActiveYear || new Date().getFullYear();
            currentActiveYear = yr;

            // 1. Sidebar badge
            const sbYear = document.getElementById('sidebar-active-tahun');
            if (sbYear) sbYear.textContent = yr;

            // 2. Header dropdown
            const headerSelect = document.getElementById('header-active-tahun');
            if (headerSelect) {
                if (!Array.from(headerSelect.options).some(o => Number(o.value) === yr)) {
                    const opt = document.createElement('option');
                    opt.value = yr;
                    opt.textContent = 'TA ' + yr;
                    headerSelect.appendChild(opt);
                }
                headerSelect.value = yr;
            }

            // 3. Dashboard banner
            const dashYear = document.getElementById('dash-banner-tahun');
            if (dashYear) dashYear.textContent = yr;

            // 4. Default input master kegiatan
            const mKegTahun = document.getElementById('m-kegiatan-tahun');
            if (mKegTahun) mKegTahun.value = yr;
        }

        function populateYearDropdowns(yearsList) {
            populateLoginYears(yearsList);
            const headerSelect = document.getElementById('header-active-tahun');
            if (headerSelect) {
                const set = new Set();
                if (Array.isArray(yearsList)) {
                    yearsList.forEach(y => {
                        const numY = Number(y);
                        if (numY >= 2000 && numY <= 2100) set.add(numY);
                    });
                }
                if (currentActiveYear >= 2000 && currentActiveYear <= 2100) {
                    set.add(Number(currentActiveYear));
                }
                if (set.size === 0) set.add(new Date().getFullYear());

                const sorted = Array.from(set).sort((a, b) => a - b);
                const lockedSet = new Set((appState && Array.isArray(appState.lockedYears) ? appState.lockedYears : []).map(Number));
                headerSelect.innerHTML = '';
                sorted.forEach(yr => {
                    const opt = document.createElement('option');
                    opt.value = yr;
                    opt.textContent = lockedSet.has(yr) ? ('TA ' + yr + ' (Terkunci)') : ('TA ' + yr);
                    if (Number(yr) === Number(currentActiveYear)) opt.selected = true;
                    headerSelect.appendChild(opt);
                });
            }
        }

        function changeActiveYear(newYear) {
            const yr = Number(newYear);
            if (!yr || yr === currentActiveYear) return;
            currentActiveYear = yr;
            sessionStorage.setItem('sipab_tahun', currentActiveYear);
            localStorage.setItem('sipab_tahun', currentActiveYear);
            if (currentUser) {
                currentUser.activeYear = currentActiveYear;
                const remember = localStorage.getItem('sipab_user') !== null;
                if (remember) {
                    localStorage.setItem('sipab_user', JSON.stringify(currentUser));
                } else {
                    sessionStorage.setItem('sipab_user', JSON.stringify(currentUser));
                }
            }
            updateActiveYearUI(currentActiveYear);
            showToast(`Beralih ke Tahun Anggaran ${currentActiveYear}`, 'info');
            try {
                const roleStr = currentUser ? (currentUser.role || '') : '';
                google.script.run
                    .withSuccessHandler(function () {})
                    .withFailureHandler(function () {})
                    .setActiveYear(currentActiveYear, roleStr);
            } catch (e) {}
            refreshCloudData(currentActiveYear);
        }

        function toggleLoginPassword() {
            const passInput = document.getElementById('login-password');
            const eyeIcon = document.getElementById('login-eye-icon');
            if (!passInput || !eyeIcon) return;
            if (passInput.type === 'password') {
                passInput.type = 'text';
                eyeIcon.className = 'fa-solid fa-eye-slash text-xs text-teal-400';
            } else {
                passInput.type = 'password';
                eyeIcon.className = 'fa-solid fa-eye text-xs text-slate-400';
            }
        }

        function showLoginError(msg) {
            const box = document.getElementById('login-error-box');
            const text = document.getElementById('login-error-text');
            if (box && text) {
                text.textContent = msg;
                box.classList.remove('hidden');
                box.style.display = 'flex';
            }
        }

        function hideLoginError() {
            const box = document.getElementById('login-error-box');
            if (box) {
                box.classList.add('hidden');
                box.style.display = 'none';
            }
        }

        function setLoginLoading(isLoading) {
            const btn = document.getElementById('btn-login');
            const spinner = document.getElementById('login-btn-spinner');
            const icon = document.getElementById('login-btn-icon');
            const text = document.getElementById('login-btn-text');
            if (!btn) return;
            btn.disabled = isLoading;
            if (isLoading) {
                if (spinner) { spinner.classList.remove('hidden'); spinner.style.display = 'inline-block'; }
                if (icon) { icon.classList.add('hidden'); icon.style.display = 'none'; }
                if (text) text.textContent = 'Memverifikasi...';
                btn.classList.add('opacity-80', 'cursor-not-allowed');
            } else {
                if (spinner) { spinner.classList.add('hidden'); spinner.style.display = 'none'; }
                if (icon) { icon.classList.remove('hidden'); icon.style.display = 'inline-block'; }
                if (text) text.textContent = 'MASUK';
                btn.classList.remove('opacity-80', 'cursor-not-allowed');
            }
        }

        let pending2FAState = null;

        function set2FALoading(isLoading) {
            const btn = document.getElementById('btn-verify-2fa');
            const spinner = document.getElementById('tfa-btn-spinner');
            const icon = document.getElementById('tfa-btn-icon');
            const text = document.getElementById('tfa-btn-text');
            if (!btn) return;
            btn.disabled = isLoading;
            if (isLoading) {
                if (spinner) spinner.style.display = 'inline-block';
                if (icon) icon.style.display = 'none';
                if (text) text.textContent = 'Memverifikasi Kode...';
                btn.style.opacity = '0.8';
                btn.style.cursor = 'not-allowed';
            } else {
                if (spinner) spinner.style.display = 'none';
                if (icon) icon.style.display = 'inline-block';
                if (text) text.textContent = 'VERIFIKASI & MASUK';
                btn.style.opacity = '1';
                btn.style.cursor = 'pointer';
            }
        }

        function show2FAStep(res, remember) {
            pending2FAState = {
                pendingToken: res.pendingToken,
                remember: !!remember,
                secretKey: res.secretKey || ''
            };

            const formLogin = document.getElementById('form-login');
            const form2fa = document.getElementById('form-2fa');
            const setupSection = document.getElementById('tfa-setup-section');
            const qrContainer = document.getElementById('tfa-qrcode');
            const secretEl = document.getElementById('tfa-secret-display');
            const userLabel = document.getElementById('tfa-user-label');
            const otpInput = document.getElementById('login-totp-code');

            hideLoginError();
            set2FALoading(false);

            if (formLogin) formLogin.style.display = 'none';
            if (form2fa) form2fa.style.display = 'flex';
            if (userLabel) userLabel.textContent = `${res.nama || res.username} (@${res.username})`;
            if (otpInput) otpInput.value = '';

            if (res.needSetup2FA && res.otpauthUrl) {
                if (setupSection) setupSection.style.display = 'flex';
                if (qrContainer) {
                    qrContainer.innerHTML = '';
                    if (typeof QRCode !== 'undefined') {
                        new QRCode(qrContainer, {
                            text: res.otpauthUrl,
                            width: 170,
                            height: 170,
                            colorDark: '#0f172a',
                            colorLight: '#ffffff',
                            correctLevel: QRCode.CorrectLevel.M
                        });
                    } else {
                        qrContainer.innerHTML = `<p style="font-size:0.72rem;color:#64748b;padding:8px;">QR Code tidak dapat dimuat. Gunakan kunci manual di bawah.</p>`;
                    }
                }
                if (secretEl) {
                    const formatted = (res.secretKey || '').replace(/(.{4})/g, '$1 ').trim();
                    secretEl.textContent = formatted;
                }
            } else {
                if (setupSection) setupSection.style.display = 'none';
                if (qrContainer) qrContainer.innerHTML = '';
            }

            if (otpInput) setTimeout(() => otpInput.focus(), 100);
        }

        function cancel2FA() {
            pending2FAState = null;
            const formLogin = document.getElementById('form-login');
            const form2fa = document.getElementById('form-2fa');
            const qrContainer = document.getElementById('tfa-qrcode');
            const otpInput = document.getElementById('login-totp-code');
            if (form2fa) form2fa.style.display = 'none';
            if (formLogin) formLogin.style.display = 'flex';
            if (qrContainer) qrContainer.innerHTML = '';
            if (otpInput) otpInput.value = '';
            hideLoginError();
            setLoginLoading(false);
        }

        function copy2FASecret() {
            if (!pending2FAState || !pending2FAState.secretKey) return;
            const raw = pending2FAState.secretKey;
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(raw).then(() => {
                    showToast('Kunci rahasia 2FA berhasil disalin!', 'success');
                }).catch(() => {
                    showToast('Salin manual kunci: ' + raw, 'info');
                });
            } else {
                showToast('Salin manual kunci: ' + raw, 'info');
            }
        }

        function completeLoginSuccess(user, remember) {
            currentUser = user;
            currentUser.activeYear = currentActiveYear;
            if (remember) {
                localStorage.setItem('sipab_user', JSON.stringify(currentUser));
                sessionStorage.removeItem('sipab_user');
            } else {
                sessionStorage.setItem('sipab_user', JSON.stringify(currentUser));
                localStorage.removeItem('sipab_user');
            }
            document.documentElement.classList.add('has-saved-session');
            cancel2FA();
            showLoginScreen(false);
            updateActiveYearUI(currentActiveYear);
            applyAuthenticatedUser(currentUser);
            if (typeof playSidebarStaggerEntrance === 'function') playSidebarStaggerEntrance();
            showToast(`Selamat datang, ${currentUser.nama}! Tahun Anggaran: ${currentActiveYear}`, 'success');
            refreshCloudData(currentActiveYear);
        }

        function showLoginScreen(show) {
            const screen = document.getElementById('login-screen');
            if (!screen) return;
            showLoading(false);
            if (show) {
                document.documentElement.classList.add('has-saved-session');
            cancel2FA();
                screen.classList.remove('hidden');
                hideLoginError();
                setLoginLoading(false);
                populateLoginYears();
                loadLoginAvailableYears();
                const userInput = document.getElementById('login-username');
                if (userInput) userInput.focus();
            } else {
                screen.classList.add('hidden');
            }
        }

        // ==================== ROLE-BASED ACCESS CONTROL (RBAC) ====================
        function getUserRoleKey(roleStr) {
            if (!roleStr) return 'operator';
            const r = String(roleStr).toLowerCase();
            if (r.includes('admin') || r.includes('kaur')) return 'admin';
            if (r.includes('kepala') || r.includes('kades')) return 'kades';
            if (r.includes('kasi') || r.includes('pelaksana') || r.includes('pka')) return 'kasi';
            if (r.includes('tpk')) return 'tpk';
            return 'operator';
        }

        const ROLE_PERMISSIONS = {
            admin: {
                label: 'Admin / Kaur Keuangan',
                description: 'Akses Penuh (Full Administrator) - Kelola seluruh modul, rekam data, edit, hapus, dan manajemen pengguna.',
                badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
                tabs: ['dashboard', 'lelang', 'spj-barang', 'spj-pekerja', 'bast', 'master', 'rekap'],
                canCreateLelang: true,
                canEditLelang: true,
                canCreateSpjBarang: true,
                canEditSpjBarang: true,
                canCreateSpjPekerja: true,
                canEditSpjPekerja: true,
                canCreateBast: true,
                canEditBast: true,
                canDelete: true,
                canManageUsers: true,
                canCreatePdf: true,
                masterAllowed: ['kegiatan', 'pejabat', 'pelaksana', 'tpk', 'supplier', 'barang', 'users', 'tahun_anggaran']
            },
            kades: {
                label: 'Kepala Desa',
                description: 'Monitoring & Pengawasan (Read-Only) - Hak melihat seluruh data dan tinjau dokumen terbit (tidak dapat merekam/mengubah data dan tidak dapat membuat PDF).',
                badgeClass: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
                tabs: ['dashboard', 'lelang', 'spj-barang', 'spj-pekerja', 'bast', 'master', 'rekap'],
                canCreateLelang: false,
                canEditLelang: false,
                canCreateSpjBarang: false,
                canEditSpjBarang: false,
                canCreateSpjPekerja: false,
                canEditSpjPekerja: false,
                canCreateBast: false,
                canEditBast: false,
                canDelete: false,
                canManageUsers: false,
                canCreatePdf: false,
                masterAllowed: []
            },
            kasi: {
                label: 'Kasi Kesejahteraan / Pelaksana',
                description: 'Pelaksana Kegiatan Anggaran (PKA) - Hak kelola SPJ Barang, SPJ Pekerja, BAST, dan Master Kegiatan/Pelaksana.',
                badgeClass: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30',
                tabs: ['dashboard', 'lelang', 'spj-barang', 'spj-pekerja', 'bast', 'master', 'rekap'],
                canCreateLelang: false,
                canEditLelang: false,
                canCreateSpjBarang: true,
                canEditSpjBarang: true,
                canCreateSpjPekerja: true,
                canEditSpjPekerja: true,
                canCreateBast: true,
                canEditBast: true,
                canDelete: false,
                canManageUsers: false,
                canCreatePdf: true,
                masterAllowed: ['kegiatan', 'pelaksana', 'barang']
            },
            tpk: {
                label: 'Ketua TPK',
                description: 'Tim Pengelola Kegiatan - Hak kelola Pengadaan Lelang (TPK), BAST, dan Master TPK/Supplier/Barang.',
                badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
                tabs: ['dashboard', 'lelang', 'spj-barang', 'bast', 'master', 'rekap'],
                canCreateLelang: true,
                canEditLelang: true,
                canCreateSpjBarang: false,
                canEditSpjBarang: false,
                canCreateSpjPekerja: false,
                canEditSpjPekerja: false,
                canCreateBast: true,
                canEditBast: true,
                canDelete: false,
                canManageUsers: false,
                canCreatePdf: true,
                masterAllowed: ['tpk', 'supplier', 'barang']
            },
            operator: {
                label: 'Operator SPJ Desa',
                description: 'Operator Operasional - Hak input & edit seluruh transaksi dan master data (tanpa izin hapus dan kelola user).',
                badgeClass: 'bg-teal-500/20 text-teal-300 border-teal-500/30',
                tabs: ['dashboard', 'lelang', 'spj-barang', 'spj-pekerja', 'bast', 'master', 'rekap'],
                canCreateLelang: true,
                canEditLelang: true,
                canCreateSpjBarang: true,
                canEditSpjBarang: true,
                canCreateSpjPekerja: true,
                canEditSpjPekerja: true,
                canCreateBast: true,
                canEditBast: true,
                canDelete: false,
                canManageUsers: false,
                canCreatePdf: true,
                masterAllowed: ['kegiatan', 'barang', 'supplier', 'tpk', 'pelaksana']
            }
        };

        function isActiveYearLocked() {
            if (!appState) return false;
            const yr = Number(currentActiveYear);
            if (!yr) return false;
            if (Array.isArray(appState.lockedYears) && appState.lockedYears.map(Number).includes(yr)) {
                return true;
            }
            if (Array.isArray(appState.tahun_anggaran)) {
                const match = appState.tahun_anggaran.find(t => Number(t.tahun) === yr);
                if (match && String(match.status || '').toLowerCase() === 'terkunci') return true;
            }
            return false;
        }

        function getCurrentUserPermissions() {
            const roleKey = getUserRoleKey(currentUser ? currentUser.role : '');
            const base = ROLE_PERMISSIONS[roleKey] || ROLE_PERMISSIONS.operator;
            if (!isActiveYearLocked()) {
                return base;
            }
            // Saat Tahun Anggaran DIKUNCI: nonaktifkan semua aksi Tambah, Edit, Hapus, & Buat PDF (hanya View yang aktif)
            // Hak canManageUsers tetap dipertahankan khusus Admin agar bisa membuka kunci di Master Tahun Anggaran
            return Object.assign({}, base, {
                isYearLocked: true,
                canCreateLelang: false,
                canEditLelang: false,
                canCreateSpjBarang: false,
                canEditSpjBarang: false,
                canCreateSpjPekerja: false,
                canEditSpjPekerja: false,
                canCreateBast: false,
                canEditBast: false,
                canDelete: false,
                canCreatePdf: false,
                masterAllowed: []
            });
        }

        function applyRolePermissions() {
            if (!currentUser) return;
            const perms = getCurrentUserPermissions();
            const yearLocked = isActiveYearLocked();

            // 1. Perbarui Banner Role Pengguna (+ Banner Peringatan Kunci Tahun jika tahun aktif dikunci)
            const banner = document.getElementById('user-role-banner');
            if (banner) {
                banner.classList.remove('hidden');
                const unlockBtnHtml = perms.canManageUsers
                    ? '<button type="button" onclick="openMasterFromSidebar(\'tahun\')" class="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 rounded-lg text-[11px] font-extrabold shadow-sm flex items-center gap-1.5 shrink-0 transition-all"><i class="fa-solid fa-lock-open"></i> Kelola / Buka Kunci</button>'
                    : '';
                const lockBannerHtml = yearLocked
                    ? '<div class="mt-2.5 p-3 bg-gradient-to-r from-amber-500/95 via-amber-600/95 to-rose-600/95 border border-amber-300/60 rounded-lg text-white text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-md">' +
                    '<div class="flex items-center gap-2.5">' +
                    '<div class="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center text-sm shrink-0"><i class="fa-solid fa-lock"></i></div>' +
                    '<div><p class="font-extrabold text-xs tracking-wide uppercase">Tahun Anggaran ' + currentActiveYear + ' Sedang Dikunci (Mode Arsip / Read-Only)</p>' +
                    '<p class="text-[11px] text-amber-50 mt-0.5">Seluruh tombol Tambah, Edit, Hapus, dan Buat PDF dinonaktifkan. Anda hanya dapat melihat (View) data dan pratinjau dokumen.</p></div>' +
                    '</div>' + unlockBtnHtml + '</div>'
                    : '';

                const jamNow = new Date().getHours();
                let sapaanWaktu = 'Selamat Malam';
                let sapaanIcon = 'fa-moon text-indigo-500';
                if (jamNow >= 4 && jamNow < 11) {
                    sapaanWaktu = 'Selamat Pagi';
                    sapaanIcon = 'fa-sun text-amber-500';
                } else if (jamNow >= 11 && jamNow < 15) {
                    sapaanWaktu = 'Selamat Siang';
                    sapaanIcon = 'fa-sun text-orange-500';
                } else if (jamNow >= 15 && jamNow < 18) {
                    sapaanWaktu = 'Selamat Sore';
                    sapaanIcon = 'fa-cloud-sun text-amber-500';
                }

                banner.innerHTML = `
                    <div class="px-4 py-3 bg-white border border-slate-200 border-l-4 border-l-[#2c5bf2] rounded text-xs flex items-center justify-between gap-3 shadow-sm">
                        <div class="flex items-center gap-2.5 min-w-0">
                            <span class="w-8 h-8 rounded-full bg-[#edf2ff] flex items-center justify-center text-sm shrink-0">
                                <i class="fa-solid ${sapaanIcon}"></i>
                            </span>
                            <div class="min-w-0">
                                <h2 class="text-sm font-bold text-slate-800 m-0 truncate">${sapaanWaktu}, <span class="text-[#2c5bf2]">${currentUser.nama || currentUser.username}</span></h2>
                            </div>
                        </div>
                        <span class="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500 shrink-0">
                            <i class="fa-regular fa-calendar text-[#2c5bf2]"></i>
                            <span>${new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span>
                        </span>
                    </div>
                    ${lockBannerHtml}
                `;
            }

            // Jika tahun terkunci, tutup form master yang mungkin sedang terbuka (kecuali Master Tahun)
            if (yearLocked) {
                ['kegiatan', 'pejabat', 'pelaksana', 'tpk', 'supplier', 'barang'].forEach(function (t) {
                    const fc = document.getElementById('form-container-' + t);
                    if (fc) fc.classList.add('hidden');
                });
            }

            // 2. Tampilkan/Sembunyikan Menu Tab di Sidebar
            const allTabs = ['dashboard', 'lelang', 'spj-barang', 'spj-pekerja', 'bast', 'master', 'rekap'];
            allTabs.forEach(t => {
                const btn = document.getElementById(`btn-${t}`);
                if (btn) {
                    const isAllowed = perms.tabs.includes(t);
                    btn.classList.toggle('hidden', !isAllowed);
                }
            });

            // Jika tab aktif saat ini tidak diizinkan, pindahkan otomatis ke dashboard
            const currentActiveTab = document.querySelector('.tab-content:not(.hidden)');
            if (currentActiveTab) {
                const curTabId = currentActiveTab.id.replace('tab-', '');
                if (!perms.tabs.includes(curTabId)) {
                    switchTab('dashboard');
                }
            }

            // 3. Tombol Tambah Modul Utama
            const btnTambahLelang = document.getElementById('btn-tambah-lelang');
            if (btnTambahLelang) btnTambahLelang.classList.toggle('hidden', !perms.canCreateLelang);

            const btnTambahSpjBarang = document.getElementById('btn-tambah-spj-barang');
            if (btnTambahSpjBarang) btnTambahSpjBarang.classList.toggle('hidden', !perms.canCreateSpjBarang);

            const btnTambahSpjPekerja = document.getElementById('btn-tambah-spj-pekerja');
            if (btnTambahSpjPekerja) btnTambahSpjPekerja.classList.toggle('hidden', !perms.canCreateSpjPekerja);

            const btnTambahBast = document.getElementById('btn-tambah-bast');
            if (btnTambahBast) btnTambahBast.classList.toggle('hidden', !perms.canCreateBast);

            // 4. Master Data: Tombol Tambah di masing-masing subpanel
            const masterTypes = ['kegiatan', 'pejabat', 'pelaksana', 'tpk', 'supplier', 'barang', 'users', 'tahun'];
            masterTypes.forEach(type => {
                const btn = document.querySelector(`button[onclick*="toggleMasterForm('${type}')"]`);
                if (btn) {
                    const canAdd = (type === 'users' || type === 'tahun') ? perms.canManageUsers : (perms.masterAllowed && perms.masterAllowed.includes(type));
                    btn.classList.toggle('hidden', !canAdd);
                }
            });

            const btnImportKegSs = document.getElementById('btn-import-kegiatan-ss');
            if (btnImportKegSs) {
                const canAddKeg = !!(perms.masterAllowed && perms.masterAllowed.includes('kegiatan') && !yearLocked);
                btnImportKegSs.classList.toggle('hidden', !canAddKeg);
            }

            // 5. Master Data: Tab Pengguna & Akses + Tahun Anggaran (Khusus Admin)
            const subbtnUsers = document.getElementById('subbtn-users');
            if (subbtnUsers) {
                subbtnUsers.classList.toggle('hidden', !perms.canManageUsers);
            }
            const sideSubUsers = document.getElementById('side-sub-users');
            if (sideSubUsers) {
                sideSubUsers.classList.toggle('hidden', !perms.canManageUsers);
            }
            const subbtnTahun = document.getElementById('subbtn-tahun');
            if (subbtnTahun) {
                subbtnTahun.classList.toggle('hidden', !perms.canManageUsers);
            }
            const sideSubTahun = document.getElementById('side-sub-tahun');
            if (sideSubTahun) {
                sideSubTahun.classList.toggle('hidden', !perms.canManageUsers);
            }
            if (!perms.canManageUsers) {
                const activeSubAdmin = document.querySelector('#subpanel-users:not(.hidden), #subpanel-tahun:not(.hidden)');
                if (activeSubAdmin) {
                    switchMasterSubTab('kegiatan');
                }
            }

            // 6. Tombol Ekspor PDF di Tab Rekapitulasi
            const btnExportRekapPdf = document.getElementById('btn-export-rekap-pdf');
            if (btnExportRekapPdf) {
                btnExportRekapPdf.classList.toggle('hidden', !perms.canCreatePdf);
            }
        }

        function applyAuthenticatedUser(user) {
            if (!user) return;
            const nameEl = document.getElementById('sidebar-user-name');
            const roleEl = document.getElementById('sidebar-user-role');
            const avatarEl = document.getElementById('sidebar-user-avatar');
            const navNameEl = document.getElementById('nav-user-name');

            const displayName = user.nama || user.username || 'Administrator';
            const displayRole = user.role || 'Admin / Kaur Desa';

            if (nameEl) nameEl.textContent = displayName;
            if (roleEl) roleEl.textContent = displayRole;
            if (navNameEl) navNameEl.textContent = displayName.split(' ')[0] || displayName;

            if (avatarEl) {
                const words = displayName.trim().split(/\s+/);
                let initials = words[0] ? words[0].charAt(0).toUpperCase() : 'A';
                if (words.length > 1) initials += words[1].charAt(0).toUpperCase();
                avatarEl.textContent = initials.substring(0, 2);
            }

            // Terapkan izin RBAC
            applyRolePermissions();
        }

        function checkAuthSession() {
            const saved = sessionStorage.getItem('sipab_user') || localStorage.getItem('sipab_user');
            const savedTahun = sessionStorage.getItem('sipab_tahun') || localStorage.getItem('sipab_tahun');
            if (savedTahun) {
                currentActiveYear = Number(savedTahun);
            }
            if (saved) {
                try {
                    currentUser = JSON.parse(saved);
                    if (currentUser && currentUser.username) {
                        if (currentUser.activeYear) currentActiveYear = Number(currentUser.activeYear);
                        updateActiveYearUI(currentActiveYear);
                        applyAuthenticatedUser(currentUser);
                        showLoginScreen(false);
                        return true;
                    }
                } catch (e) {
                    currentUser = null;
                }
            }
            populateLoginYears();
            showLoginScreen(true);
            return false;
        }

        function handleLogin(e) {
            if (e) e.preventDefault();
            const u = document.getElementById('login-username').value.trim();
            const p = document.getElementById('login-password').value.trim();
            const thn = Number(document.getElementById('login-tahun')?.value) || new Date().getFullYear();
            const remember = document.getElementById('login-remember')?.checked;

            if (!u || !p) {
                showLoginError('Harap masukkan username dan kata sandi!');
                return;
            }

            currentActiveYear = thn;
            sessionStorage.setItem('sipab_tahun', currentActiveYear);
            localStorage.setItem('sipab_tahun', currentActiveYear);

            setLoginLoading(true);
            hideLoginError();

            google.script.run
                .withSuccessHandler(function (res) {
                    setLoginLoading(false);
                    if (res && res.success && res.require2FA) {
                        show2FAStep(res, remember);
                    } else if (res && res.success && res.user) {
                        completeLoginSuccess(res.user, remember);
                    } else {
                        showLoginError(res ? res.message : 'Kombinasi akun tidak sesuai.');
                    }
                })
                .withFailureHandler(function (err) {
                    setLoginLoading(false);
                    showLoginError('Gagal menghubungkan ke cloud: ' + err.toString());
                })
                .loginUser(u, p, currentActiveYear);
        }

        function handleVerify2FA(e) {
            if (e) e.preventDefault();
            if (!pending2FAState || !pending2FAState.pendingToken) {
                document.documentElement.classList.add('has-saved-session');
            cancel2FA();
                showLoginError('Sesi verifikasi tidak ditemukan. Silakan login kembali.');
                return;
            }
            const code = (document.getElementById('login-totp-code')?.value || '').trim();
            if (!/^\d{6}$/.test(code)) {
                showLoginError('Masukkan 6 digit kode angka dari Google Authenticator.');
                return;
            }

            set2FALoading(true);
            hideLoginError();

            google.script.run
                .withSuccessHandler(function (res) {
                    set2FALoading(false);
                    if (res && res.success && res.user) {
                        completeLoginSuccess(res.user, pending2FAState.remember);
                    } else {
                        if (res && res.expired) {
                            document.documentElement.classList.add('has-saved-session');
            cancel2FA();
                        }
                        showLoginError(res ? res.message : 'Kode Google Authenticator tidak valid.');
                        const otpInput = document.getElementById('login-totp-code');
                        if (otpInput) { otpInput.value = ''; otpInput.focus(); }
                    }
                })
                .withFailureHandler(function (err) {
                    set2FALoading(false);
                    showLoginError('Gagal memverifikasi kode 2FA: ' + err.toString());
                })
                .verifyLoginTOTP(pending2FAState.pendingToken, code);
        }

        function confirmLogout() {
            openModal('modal-logout');
        }

        function proceedLogout() {
            closeModal('modal-logout');
            sessionStorage.removeItem('sipab_user');
            localStorage.removeItem('sipab_user');
            document.documentElement.classList.remove('has-saved-session');
            currentUser = null;
            populateLoginYears();
            showLoginScreen(true);
            showToast('Anda telah keluar dari aplikasi SIPAB Desa.', 'info');
        }

        // State global aplikasi