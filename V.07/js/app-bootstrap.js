/**
 * SIPAB Desa - Modular Partial Loader & Application Bootstrap
 * Memuat seluruh partial HTML tab & modal secara paralel sebelum inisialisasi aplikasi.
 */
(function () {
    const ASSET_VERSION = '3.5.0';

    const TAB_PARTIALS = [
        './tabs/tab-dashboard.html',
        './tabs/tab-rekap.html',
        './tabs/tab-bundel.html',
        './tabs/tab-master.html',
        './tabs/tab-lelang.html',
        './tabs/tab-spj-barang.html',
        './tabs/tab-spj-pekerja.html',
        './tabs/tab-bast.html'
    ];

    const MODAL_PARTIALS = [
        './tabs/modals-core.html',
        './tabs/modals-transaksi.html'
    ];

    async function fetchPartialHtml(url) {
        const resp = await fetch(`${url}?v=${ASSET_VERSION}`, { cache: 'no-cache' });
        if (!resp.ok) {
            throw new Error(`Gagal memuat ${url} (HTTP ${resp.status})`);
        }
        return await resp.text();
    }

    async function loadAllPartials() {
        const tabsMount = document.getElementById('tabs-mount-point');
        const modalsMount = document.getElementById('modals-mount-point');

        const [tabHtmlList, modalHtmlList] = await Promise.all([
            Promise.all(TAB_PARTIALS.map(fetchPartialHtml)),
            Promise.all(MODAL_PARTIALS.map(fetchPartialHtml))
        ]);

        if (tabsMount) {
            tabsMount.innerHTML = tabHtmlList.join('\n');
        }
        if (modalsMount) {
            modalsMount.innerHTML = modalHtmlList.join('\n');
        }
    }

    function bootApplication() {
        if (typeof initSpjThemeCustomizer === 'function') initSpjThemeCustomizer();
        if (typeof initConfirmModalBindings === 'function') initConfirmModalBindings();
        if (typeof initGlobalCountUpHooks === 'function') initGlobalCountUpHooks();

        if (typeof showLoading === 'function') showLoading(false);
        if (typeof populateLoginYears === 'function') populateLoginYears();
        if (typeof loadLoginAvailableYears === 'function') loadLoginAvailableYears();

        const isAuth = (typeof checkAuthSession === 'function') ? checkAuthSession() : false;
        if (isAuth) {
            if (typeof playSidebarStaggerEntrance === 'function') playSidebarStaggerEntrance();
            if (typeof refreshCloudData === 'function') refreshCloudData(currentActiveYear);
        }

        // Set default dates for Rekap berdasarkan tahun aktif yang dipilih saat login
        const activeYr = (typeof currentActiveYear !== 'undefined' && currentActiveYear) ? currentActiveYear : new Date().getFullYear();
        const rekapStart = document.getElementById('rekap-start-date');
        const rekapEnd = document.getElementById('rekap-end-date');
        if (rekapStart) rekapStart.value = `${activeYr}-01-01`;
        if (rekapEnd) rekapEnd.value = `${activeYr}-12-31`;

        setInterval(() => {
            const now = new Date();
            const clock = document.getElementById('currentTime');
            if (clock) {
                clock.innerHTML = `<i class="fa-regular fa-clock mr-1 spj-text-theme"></i> ${now.toLocaleDateString('id-ID')} - ${now.toLocaleTimeString('id-ID')} WIB`;
            }
        }, 1000);
    }

    window.addEventListener('DOMContentLoaded', async function () {
        try {
            await loadAllPartials();
            bootApplication();
        } catch (err) {
            console.error('[SIPAB Bootstrap Error]', err);
            if (typeof showLoading === 'function') showLoading(false);
            const errBox = document.getElementById('login-error-box');
            const errText = document.getElementById('login-error-text');
            const isFileProto = window.location.protocol === 'file:';
            const msg = isFileProto
                ? 'Aplikasi modular membutuhkan HTTP/HTTPS (Cloudflare Pages / spj.tegalsari.id / Live Server), tidak dapat dibuka langsung lewat file://.'
                : ('Gagal memuat modul tampilan aplikasi: ' + (err && err.message ? err.message : String(err)));
            if (errBox && errText) {
                errText.textContent = msg;
                errBox.style.display = 'flex';
            }
        }
    });
})();