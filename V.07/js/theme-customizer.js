/**
 * ============================================================================
 * RAVEN GLASS THEME CUSTOMIZER, BACKGROUND ENGINE & SIDEBAR AUTO-ACCORDION
 * Proyek SPJ (SIPAB Desa Cloud v3.3)
 * ============================================================================
 */
(function () {
  const STORAGE_KEY = 'sipab_raven_theme_v1';

  const DEFAULT_STATE = {
    mode: 'dark', // 'dark' | 'light'
    accent: '#f97316',
    bgType: 'preset', // 'preset' | 'color' | 'image'
    bgPreset: 'raven',
    bgColor: '#090d16',
    bgImage: '',
    transparency: 72, // 20 - 95 (% kepekatan kartu kaca)
    blur: 18 // 4 - 32 (px)
  };

  const BG_PRESETS = {
    raven: {
      label: 'Raven Aura',
      preview: 'linear-gradient(135deg, #2a140d 0%, #0d1220 55%, #1d1233 100%)',
      css: (rgb) => `radial-gradient(ellipse 65% 45% at 15% 0%, rgba(${rgb}, 0.24) 0%, transparent 65%), radial-gradient(ellipse 60% 45% at 85% 0%, rgba(139, 92, 246, 0.25) 0%, transparent 65%), linear-gradient(180deg, #0d1220 0%, #070a12 100%)`,
      base: '#090d16'
    },
    midnight: {
      label: 'Midnight Violet',
      preview: 'linear-gradient(135deg, #1e1b4b 0%, #090d16 60%, #312e81 100%)',
      css: () => 'radial-gradient(circle at 20% 10%, rgba(129, 140, 248, 0.28) 0%, transparent 55%), radial-gradient(circle at 80% 90%, rgba(192, 132, 252, 0.2) 0%, transparent 55%), linear-gradient(160deg, #0f1024 0%, #060812 100%)',
      base: '#090b1a'
    },
    ocean: {
      label: 'Deep Ocean',
      preview: 'linear-gradient(135deg, #0c4a6e 0%, #082f49 55%, #041625 100%)',
      css: () => 'radial-gradient(circle at 18% 12%, rgba(56, 189, 248, 0.24) 0%, transparent 52%), radial-gradient(circle at 85% 20%, rgba(20, 184, 166, 0.22) 0%, transparent 50%), linear-gradient(180deg, #082032 0%, #040d16 100%)',
      base: '#05131f'
    },
    emerald: {
      label: 'Emerald Night',
      preview: 'linear-gradient(135deg, #064e3b 0%, #06281e 55%, #04100d 100%)',
      css: () => 'radial-gradient(circle at 15% 10%, rgba(16, 185, 129, 0.24) 0%, transparent 55%), radial-gradient(circle at 82% 85%, rgba(52, 211, 153, 0.16) 0%, transparent 55%), linear-gradient(180deg, #07221b 0%, #030e0b 100%)',
      base: '#04120e'
    },
    sunset: {
      label: 'Amber Ember',
      preview: 'linear-gradient(135deg, #7c2d12 0%, #1c1017 55%, #3b0764 100%)',
      css: () => 'radial-gradient(circle at 20% 0%, rgba(249, 115, 22, 0.3) 0%, transparent 58%), radial-gradient(circle at 85% 15%, rgba(236, 72, 153, 0.22) 0%, transparent 52%), linear-gradient(180deg, #160d14 0%, #09070d 100%)',
      base: '#0d090f'
    },
    frost: {
      label: 'Crystal Light',
      preview: 'linear-gradient(135deg, #e0f2fe 0%, #f8fafc 55%, #ede9fe 100%)',
      css: (rgb) => `radial-gradient(circle at 15% 10%, rgba(${rgb}, 0.16) 0%, transparent 55%), radial-gradient(circle at 85% 10%, rgba(139, 92, 246, 0.16) 0%, transparent 55%), linear-gradient(180deg, #f8fafc 0%, #e2e8f0 100%)`,
      base: '#eef4ff'
    }
  };

  const WALLPAPER_PRESETS = [
    { label: 'Aurora Malam', url: 'https://images.unsplash.com/photo-1531366936337-7c912a4589a7?auto=format&fit=crop&w=1600&q=75' },
    { label: 'Pegunungan Senja', url: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1600&q=75' },
    { label: 'Abstrak Neon', url: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1600&q=75' },
    { label: 'Sawah Desa Pagi', url: 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1600&q=75' }
  ];

  const ACCENT_PRESETS = [
    { name: 'Raven Orange', hex: '#f97316' },
    { name: 'Violet', hex: '#8b5cf6' },
    { name: 'Emerald', hex: '#10b981' },
    { name: 'Sky Blue', hex: '#0ea5e9' },
    { name: 'Rose', hex: '#f43f5e' },
    { name: 'Amber Gold', hex: '#eab308' }
  ];

  let state = loadState();

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return Object.assign({}, DEFAULT_STATE, JSON.parse(raw));
    } catch (_) {}
    return Object.assign({}, DEFAULT_STATE);
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      console.warn('Gagal menyimpan tema (mungkin gambar terlalu besar):', e);
    }
  }

  function hexToRgbStr(hex) {
    const clean = String(hex || '#f97316').replace('#', '');
    if (clean.length !== 6) return '249, 115, 22';
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `${r}, ${g}, ${b}`;
  }

  function applyTheme() {
    const root = document.documentElement;
    const body = document.body;
    if (!body) return;

    body.classList.add('raven-glass-mode');
    body.classList.toggle('raven-light-mode', state.mode === 'light');

    const rgb = hexToRgbStr(state.accent);
    root.style.setProperty('--raven-accent', state.accent);
    root.style.setProperty('--raven-accent-rgb', rgb);

    const alpha = Math.max(0.18, Math.min(0.96, Number(state.transparency || 72) / 100));
    const sidebarAlpha = Math.min(0.96, alpha + 0.1);
    root.style.setProperty('--raven-glass-alpha', alpha.toFixed(2));
    root.style.setProperty('--raven-sidebar-alpha', sidebarAlpha.toFixed(2));
    root.style.setProperty('--raven-blur', `${Number(state.blur || 18)}px`);

    if (state.bgType === 'image' && state.bgImage) {
      body.classList.add('raven-has-bg-image');
      root.style.setProperty('--raven-bg-image', `url("${state.bgImage}")`);
      root.style.setProperty('--raven-bg-dim', state.mode === 'light' ? '0.45' : '0.52');
    } else {
      body.classList.remove('raven-has-bg-image');
      root.style.setProperty('--raven-bg-image', 'none');
      if (state.bgType === 'color' && state.bgColor) {
        root.style.setProperty('--raven-bg-base', state.bgColor);
        root.style.setProperty('--raven-bg-gradient', `radial-gradient(ellipse 65% 45% at 18% 0%, rgba(${rgb}, 0.2) 0%, transparent 65%), linear-gradient(180deg, ${state.bgColor} 0%, ${state.bgColor} 100%)`);
      } else {
        const presetKey = state.mode === 'light' && state.bgPreset === 'raven' ? 'frost' : (state.bgPreset || 'raven');
        const p = BG_PRESETS[presetKey] || BG_PRESETS.raven;
        root.style.setProperty('--raven-bg-base', p.base);
        root.style.setProperty('--raven-bg-gradient', p.css(rgb));
      }
    }

    syncDrawerControls();
  }

  function syncDrawerControls() {
    const valTrans = document.getElementById('raven-val-transparency');
    const rngTrans = document.getElementById('raven-range-transparency');
    if (valTrans) valTrans.textContent = `${state.transparency}%`;
    if (rngTrans) rngTrans.value = state.transparency;

    const valBlur = document.getElementById('raven-val-blur');
    const rngBlur = document.getElementById('raven-range-blur');
    if (valBlur) valBlur.textContent = `${state.blur}px`;
    if (rngBlur) rngBlur.value = state.blur;

    const btnDark = document.getElementById('raven-mode-dark');
    const btnLight = document.getElementById('raven-mode-light');
    if (btnDark && btnLight) {
      btnDark.classList.toggle('ring-2', state.mode === 'dark');
      btnDark.classList.toggle('ring-orange-400', state.mode === 'dark');
      btnLight.classList.toggle('ring-2', state.mode === 'light');
      btnLight.classList.toggle('ring-orange-400', state.mode === 'light');
    }

    document.querySelectorAll('.raven-swatch[data-accent]').forEach(el => {
      el.classList.toggle('active', el.dataset.accent.toLowerCase() === state.accent.toLowerCase());
    });
  }

  function buildDrawerIfNeeded() {
    if (document.getElementById('raven-theme-drawer-backdrop')) return;
    const backdrop = document.createElement('div');
    backdrop.id = 'raven-theme-drawer-backdrop';
    backdrop.onclick = function (e) {
      if (e.target === backdrop) closeThemeDrawer();
    };

    const accentHtml = ACCENT_PRESETS.map(a => `
      <button type="button" class="raven-swatch" data-accent="${a.hex}" title="${a.name}"
        style="background:${a.hex};" onclick="RavenTheme.setAccent('${a.hex}')"></button>
    `).join('');

    const presetHtml = Object.keys(BG_PRESETS).map(k => {
      const p = BG_PRESETS[k];
      return `
        <button type="button" onclick="RavenTheme.setBgPreset('${k}')"
          class="p-2 rounded-xl border border-white/10 hover:border-orange-400/60 transition-all text-left bg-white/5">
          <div class="h-8 w-full rounded-lg mb-1.5 border border-white/10" style="background:${p.preview};"></div>
          <div class="text-[10.5px] font-bold text-slate-200 truncate">${p.label}</div>
        </button>
      `;
    }).join('');

    const wallHtml = WALLPAPER_PRESETS.map(w => `
      <button type="button" onclick="RavenTheme.setBgImage('${w.url}')"
        class="relative h-14 rounded-xl overflow-hidden border border-white/10 hover:border-orange-400 transition-all group">
        <img src="${w.url}" alt="${w.label}" class="w-full h-full object-cover group-hover:scale-105 transition-transform">
        <span class="absolute inset-x-0 bottom-0 bg-black/65 text-[9.5px] font-bold text-white px-1.5 py-0.5 truncate">${w.label}</span>
      </button>
    `).join('');

    backdrop.innerHTML = `
      <div id="raven-theme-drawer">
        <div class="px-5 py-4 border-b border-white/10 flex items-center justify-between">
          <div class="flex items-center gap-2.5">
            <span class="w-8 h-8 rounded-xl flex items-center justify-center text-white" style="background:linear-gradient(135deg,var(--raven-accent),#8b5cf6);">
              <i class="fa-solid fa-wand-magic-sparkles text-xs"></i>
            </span>
            <div>
              <h3 class="text-sm font-extrabold text-white m-0">Kustomisasi Tema Glass</h3>
              <p class="text-[10.5px] text-slate-400 m-0">Latar, Transparansi &amp; Efek Kaca</p>
            </div>
          </div>
          <button type="button" onclick="RavenTheme.close()" class="w-8 h-8 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 flex items-center justify-center">
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>

        <div class="flex-1 overflow-y-auto custom-scrollbar p-5 space-y-5">
          <!-- Mode Permukaan -->
          <div>
            <label class="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-2">Mode Tampilan</label>
            <div class="grid grid-cols-2 gap-2.5">
              <button type="button" id="raven-mode-dark" onclick="RavenTheme.setMode('dark')"
                class="p-2.5 rounded-xl bg-slate-900 border border-white/10 text-xs font-bold text-white flex items-center justify-center gap-2 transition-all">
                <i class="fa-solid fa-moon text-orange-400"></i> Raven Dark
              </button>
              <button type="button" id="raven-mode-light" onclick="RavenTheme.setMode('light')"
                class="p-2.5 rounded-xl bg-white/90 border border-slate-300 text-xs font-bold text-slate-900 flex items-center justify-center gap-2 transition-all">
                <i class="fa-solid fa-sun text-amber-500"></i> Light Glass
              </button>
            </div>
          </div>

          <!-- Pengaturan Transparansi & Blur -->
          <div class="p-3.5 rounded-2xl bg-white/5 border border-white/10 space-y-3.5">
            <div>
              <div class="flex justify-between text-[11px] font-bold mb-1.5">
                <span class="text-slate-200"><i class="fa-solid fa-droplet-slash mr-1 text-orange-400"></i> Kepekatan Kaca</span>
                <span id="raven-val-transparency" class="font-mono text-orange-300">72%</span>
              </div>
              <input id="raven-range-transparency" type="range" min="20" max="95" value="72"
                oninput="RavenTheme.setTransparency(this.value)"
                class="w-full accent-orange-500 cursor-pointer">
              <div class="flex justify-between text-[9.5px] text-slate-400 mt-0.5">
                <span>Lebih Transparan</span>
                <span>Lebih Pekat</span>
              </div>
            </div>

            <div>
              <div class="flex justify-between text-[11px] font-bold mb-1.5">
                <span class="text-slate-200"><i class="fa-solid fa-sparkles mr-1 text-violet-400"></i> Blur Kaca (Frost)</span>
                <span id="raven-val-blur" class="font-mono text-violet-300">18px</span>
              </div>
              <input id="raven-range-blur" type="range" min="4" max="32" value="18"
                oninput="RavenTheme.setBlur(this.value)"
                class="w-full accent-violet-500 cursor-pointer">
            </div>
          </div>

          <!-- Warna Aksen -->
          <div>
            <label class="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-2">Warna Aksen</label>
            <div class="flex items-center flex-wrap gap-2">
              ${accentHtml}
              <label class="raven-swatch flex items-center justify-center bg-white/10 border border-white/20 text-white text-xs" title="Pilih Warna Bebas">
                <i class="fa-solid fa-eye-dropper"></i>
                <input type="color" value="${state.accent}" oninput="RavenTheme.setAccent(this.value)" class="sr-only">
              </label>
            </div>
          </div>

          <!-- Latar Belakang: Warna & Gradien -->
          <div>
            <div class="flex items-center justify-between mb-2">
              <label class="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 m-0">Latar Warna &amp; Gradien</label>
              <label class="text-[10.5px] font-bold text-orange-300 cursor-pointer flex items-center gap-1">
                <i class="fa-solid fa-palette"></i> Warna Solid
                <input type="color" value="${state.bgColor}" oninput="RavenTheme.setBgColor(this.value)" class="sr-only">
              </label>
            </div>
            <div class="grid grid-cols-3 gap-2">
              ${presetHtml}
            </div>
          </div>

          <!-- Latar Belakang: Gambar / Wallpaper -->
          <div>
            <label class="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-2">Latar Gambar (Wallpaper)</label>
            <div class="grid grid-cols-2 gap-2 mb-2.5">
              ${wallHtml}
            </div>
            <div class="flex gap-2">
              <label class="flex-1 py-2 px-3 rounded-xl bg-orange-500/20 hover:bg-orange-500/30 border border-orange-400/30 text-orange-200 text-[11px] font-bold text-center cursor-pointer transition-all">
                <i class="fa-solid fa-upload mr-1"></i> Unggah Gambar
                <input type="file" accept="image/*" class="hidden" onchange="RavenTheme.uploadBgImage(this)">
              </label>
              <button type="button" onclick="RavenTheme.promptBgUrl()"
                class="py-2 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 text-[11px] font-bold transition-all">
                <i class="fa-solid fa-link mr-1"></i> URL
              </button>
            </div>
          </div>
        </div>

        <div class="p-4 border-t border-white/10 flex items-center justify-between gap-2">
          <button type="button" onclick="RavenTheme.reset()" class="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-bold">
            <i class="fa-solid fa-rotate-left mr-1"></i> Reset Default
          </button>
          <button type="button" onclick="RavenTheme.close()" class="px-4 py-2 rounded-xl text-white text-xs font-bold shadow-lg" style="background:var(--raven-accent);">
            Selesai
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(backdrop);
    syncDrawerControls();
  }

  function openThemeDrawer() {
    buildDrawerIfNeeded();
    const bd = document.getElementById('raven-theme-drawer-backdrop');
    if (bd) bd.classList.add('open');
  }

  function closeThemeDrawer() {
    const bd = document.getElementById('raven-theme-drawer-backdrop');
    if (bd) bd.classList.remove('open');
  }

  function uploadBgImage(input) {
    const file = input && input.files && input.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function (ev) {
      const img = new Image();
      img.onload = function () {
        const maxW = 1440;
        let w = img.width, h = img.height;
        if (w > maxW) {
          h = Math.round((h * maxW) / w);
          w = maxW;
        }
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        c.getContext('2d').drawImage(img, 0, 0, w, h);
        state.bgType = 'image';
        state.bgImage = c.toDataURL('image/jpeg', 0.8);
        saveState();
        applyTheme();
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  }

  // ==================== SIDEBAR GROUPED ACCORDION (OTOMATIS MENUTUP) ====================
  function closeAllSidebarGroups(exceptGroupId) {
    document.querySelectorAll('.raven-submenu-wrap').forEach(panel => {
      if (exceptGroupId && panel.id === 'group-panel-' + exceptGroupId) return;
      panel.classList.remove('open');
    });
    document.querySelectorAll('.raven-group-trigger').forEach(btn => {
      if (exceptGroupId && btn.id === 'group-btn-' + exceptGroupId) return;
      btn.classList.remove('is-open');
    });
  }

  function toggleSidebarGroup(groupId) {
    const sidebar = document.getElementById('sidebar');
    if (sidebar && sidebar.classList.contains('sidebar-collapsed')) {
      if (typeof toggleSidebarCollapse === 'function') toggleSidebarCollapse(false);
    }
    const panel = document.getElementById('group-panel-' + groupId);
    const btn = document.getElementById('group-btn-' + groupId);
    if (!panel || !btn) return;
    const willOpen = !panel.classList.contains('open');
    closeAllSidebarGroups(willOpen ? groupId : null);
    panel.classList.toggle('open', willOpen);
    btn.classList.toggle('is-open', willOpen);
  }

  function syncSidebarGroupForTab(tabId) {
    const tabToGroup = {
      'lelang': 'transaksi',
      'spj-barang': 'transaksi',
      'spj-pekerja': 'transaksi',
      'bast': 'dokumen',
      'rekap': 'dokumen',
      'master': 'master'
    };
    const grp = tabToGroup[tabId] || null;
    closeAllSidebarGroups(grp);
    if (grp) {
      const panel = document.getElementById('group-panel-' + grp);
      const btn = document.getElementById('group-btn-' + grp);
      if (panel) panel.classList.add('open');
      if (btn) btn.classList.add('is-open');
    }
  }

  // ==================== QUICK SEARCH MENU (Ctrl+K) ====================
  function openQuickSearch() {
    const query = prompt('Lompat cepat ke menu (ketik: dashboard, lelang, barang, pekerja, bast, master, rekap):');
    if (!query) return;
    const q = query.toLowerCase().trim();
    if (q.includes('dash') || q.includes('ringkas')) return switchTab('dashboard');
    if (q.includes('lelang') || q.includes('tpk')) return switchTab('lelang');
    if (q.includes('barang') || q.includes('pengadaan')) return switchTab('spj-barang');
    if (q.includes('pekerja') || q.includes('upah')) return switchTab('spj-pekerja');
    if (q.includes('bast')) return switchTab('bast');
    if (q.includes('master') || q.includes('kegiatan') || q.includes('pejabat')) return switchTab('master');
    if (q.includes('rekap') || q.includes('ekspor') || q.includes('laporan')) return switchTab('rekap');
  }

  window.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openQuickSearch();
    }
  });

  window.RavenTheme = {
    open: openThemeDrawer,
    close: closeThemeDrawer,
    setMode: function (m) {
      state.mode = m === 'light' ? 'light' : 'dark';
      saveState(); applyTheme();
    },
    setAccent: function (hex) {
      state.accent = hex;
      saveState(); applyTheme();
    },
    setBgPreset: function (key) {
      state.bgType = 'preset';
      state.bgPreset = key;
      if (key === 'frost') state.mode = 'light';
      else if (state.mode === 'light') state.mode = 'dark';
      saveState(); applyTheme();
    },
    setBgColor: function (hex) {
      state.bgType = 'color';
      state.bgColor = hex;
      saveState(); applyTheme();
    },
    setBgImage: function (url) {
      state.bgType = 'image';
      state.bgImage = url;
      saveState(); applyTheme();
    },
    uploadBgImage: uploadBgImage,
    promptBgUrl: function () {
      const url = prompt('Masukkan URL gambar latar belakang (https://...):', state.bgImage || '');
      if (url && url.trim()) {
        this.setBgImage(url.trim());
      }
    },
    setTransparency: function (val) {
      state.transparency = Number(val);
      saveState(); applyTheme();
    },
    setBlur: function (val) {
      state.blur = Number(val);
      saveState(); applyTheme();
    },
    reset: function () {
      state = Object.assign({}, DEFAULT_STATE);
      saveState(); applyTheme();
    },
    toggleSidebarGroup: toggleSidebarGroup,
    closeAllSidebarGroups: closeAllSidebarGroups,
    syncSidebarGroupForTab: syncSidebarGroupForTab,
    openQuickSearch: openQuickSearch
  };

  // Terapkan tema secepat mungkin (sebelum render penuh agar tanpa flash putih)
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', applyTheme);
  } else {
    applyTheme();
  }
})();
