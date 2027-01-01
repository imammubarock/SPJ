/**
 * Liquid Glass Theme & Background Customizer — SIPAB SPJ Desa (V.07)
 * Terinspirasi Proyek Keuangan:
 *  - Mode Terang (Crystal Light Glass) & Mode Gelap (Liquid Dark Glass / Raven)
 *  - Background Preset Gradien (6 Preset), Warna Bebas (Polos / Gradien 2 Warna),
 *    atau Upload Gambar Kustom (otomatis kompresi + kontrol Redup & Blur)
 *  - Warna Aksen Utama Bebas + Slider Transparansi Kaca Real-Time
 */
(function () {
  'use strict';

  var STORAGE_KEY = 'SPJ_LIQUID_THEME_V7';

  var ACCENT_PRESETS = [
    { name: 'Mint', hex: '#10b981' },
    { name: 'Biru', hex: '#2563eb' },
    { name: 'Indigo', hex: '#4f46e5' },
    { name: 'Ungu', hex: '#7c3aed' },
    { name: 'Rose', hex: '#e11d48' },
    { name: 'Emas', hex: '#d97706' }
  ];

  var BG_PRESETS = [
    {
      id: 'silver',
      name: 'Silver Mist',
      light: 'linear-gradient(135deg, #cfd8e3 0%, #b4c3d4 48%, #93a7be 100%)',
      dark: 'linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #0b1120 100%)'
    },
    {
      id: 'raven',
      name: 'Raven Glow',
      light: 'linear-gradient(135deg, #dbeafe 0%, #e0e7ff 48%, #fae8ff 100%)',
      dark: 'radial-gradient(circle at 75% 12%, rgba(139, 92, 246, 0.34) 0%, transparent 45%), radial-gradient(circle at 15% 22%, rgba(234, 88, 12, 0.24) 0%, transparent 40%), linear-gradient(145deg, #090c14 0%, #111827 55%, #070a12 100%)'
    },
    {
      id: 'mint',
      name: 'Mint Frost',
      light: 'linear-gradient(135deg, #c6f3e4 0%, #d9f2f7 48%, #c9dff8 100%)',
      dark: 'linear-gradient(135deg, #062823 0%, #0f293a 52%, #09131f 100%)'
    },
    {
      id: 'aurora',
      name: 'Aurora',
      light: 'linear-gradient(135deg, #d8cbff 0%, #bddcff 50%, #f5cce5 100%)',
      dark: 'linear-gradient(135deg, #1d1536 0%, #132544 50%, #2a142d 100%)'
    },
    {
      id: 'ocean',
      name: 'Ocean',
      light: 'linear-gradient(135deg, #9cc8f7 0%, #b5e7f5 50%, #c8d7fa 100%)',
      dark: 'linear-gradient(135deg, #0a1f3d 0%, #0d324d 50%, #0d1633 100%)'
    },
    {
      id: 'sunset',
      name: 'Sunset',
      light: 'linear-gradient(135deg, #fbd0d8 0%, #fde0bf 50%, #dfc9fb 100%)',
      dark: 'linear-gradient(135deg, #331421 0%, #2f1e15 50%, #221536 100%)'
    }
  ];

  var DEFAULT_THEME = {
    darkMode: false,
    accentHex: '#10b981',
    glassOpacity: 56,
    bgType: 'preset',   // 'preset' | 'color' | 'image'
    bgPreset: 'silver',
    bgColor1: '#b8c7d9',
    bgColor2: '#8ea3bc',
    bgSolidOnly: false,
    bgImage: '',
    bgDim: 18,
    bgBlur: 0
  };

  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return Object.assign({}, DEFAULT_THEME);
      return Object.assign({}, DEFAULT_THEME, JSON.parse(raw) || {});
    } catch (_) {
      return Object.assign({}, DEFAULT_THEME);
    }
  }

  var state = loadState();

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {
      if (typeof window.showToast === 'function') {
        window.showToast('Gambar latar terlalu besar untuk cache browser, coba gambar lebih kecil.', 'warning');
      }
    }
  }

  function hexToRgba(hex, alpha) {
    var c = String(hex || '#2563eb').replace('#', '');
    if (c.length !== 6) return 'rgba(37, 99, 235, ' + alpha + ')';
    var r = parseInt(c.substring(0, 2), 16);
    var g = parseInt(c.substring(2, 4), 16);
    var b = parseInt(c.substring(4, 6), 16);
    return 'rgba(' + r + ', ' + g + ', ' + b + ', ' + alpha + ')';
  }

  function applyTheme(t) {
    var root = document.documentElement;
    var safeAccent = /^#[0-9a-fA-F]{6}$/.test(t.accentHex) ? t.accentHex : '#2563eb';
    var opPct = Math.max(28, Math.min(94, Number(t.glassOpacity) || 62));
    var alpha = (opPct / 100).toFixed(2);
    var cardAlpha = Math.min(0.95, opPct / 100 + 0.08).toFixed(2);
    var blurPx = Math.round(12 + ((94 - opPct) / 66) * 14);
    var isDark = Boolean(t.darkMode);

    root.setAttribute('data-dark', isDark ? 'true' : 'false');
    root.setAttribute('data-bg-type', t.bgType || 'preset');

    root.style.setProperty('--accent', safeAccent);
    root.style.setProperty('--accent-soft', hexToRgba(safeAccent, isDark ? 0.24 : 0.15));
    root.style.setProperty('--accent-glow', hexToRgba(safeAccent, isDark ? 0.42 : 0.34));
    root.style.setProperty('--accent-border', hexToRgba(safeAccent, isDark ? 0.45 : 0.32));
    root.style.setProperty('--glass-alpha', alpha);
    root.style.setProperty('--glass-card-alpha', cardAlpha);
    root.style.setProperty('--glass-blur', blurPx + 'px');

    var bgLayer = '';
    var overlay = 'none';
    var bgBlur = '0px';

    if (t.bgType === 'image' && t.bgImage) {
      var safeUrl = String(t.bgImage).replace(/"/g, '\\"');
      bgLayer = 'url("' + safeUrl + '")';
      var dimPct = Math.max(0, Math.min(75, Number(t.bgDim) || 0));
      var dimAlpha = (dimPct / 100).toFixed(2);
      var ov = isDark
        ? 'rgba(8, 13, 24, ' + Math.min(0.85, Number(dimAlpha) + 0.2).toFixed(2) + ')'
        : 'rgba(15, 23, 42, ' + dimAlpha + ')';
      overlay = 'linear-gradient(' + ov + ', ' + ov + ')';
      bgBlur = Math.max(0, Math.min(18, Number(t.bgBlur) || 0)) + 'px';
    } else if (t.bgType === 'color') {
      var c1 = /^#[0-9a-fA-F]{6}$/.test(t.bgColor1) ? t.bgColor1 : '#b8c7d9';
      var c2 = /^#[0-9a-fA-F]{6}$/.test(t.bgColor2) ? t.bgColor2 : '#8ea3bc';
      bgLayer = t.bgSolidOnly
        ? 'linear-gradient(' + c1 + ', ' + c1 + ')'
        : 'linear-gradient(135deg, ' + c1 + ' 0%, ' + c2 + ' 100%)';
      if (isDark) {
        overlay = 'linear-gradient(rgba(7, 11, 20, 0.45), rgba(7, 11, 20, 0.45))';
      }
    } else {
      var preset = BG_PRESETS.find(function (p) { return p.id === t.bgPreset; }) || BG_PRESETS[0];
      bgLayer = isDark ? preset.dark : preset.light;
    }

    root.style.setProperty('--app-bg-layer', bgLayer);
    root.style.setProperty('--app-bg-overlay', overlay);
    root.style.setProperty('--app-bg-blur', bgBlur);

    // Sinkronkan ikon & label tombol quick dark mode di navbar
    var darkIcon = document.getElementById('icon-quick-dark');
    if (darkIcon) {
      darkIcon.textContent = isDark ? '☀️' : '🌙';
    }
    var darkLbl = document.getElementById('label-quick-dark');
    if (darkLbl) {
      darkLbl.textContent = isDark ? 'Light' : 'Dark';
    }
  }

  function compressBgFile(file, cb) {
    var reader = new FileReader();
    reader.onload = function (ev) {
      var img = new Image();
      img.onload = function () {
        var maxSide = 1440;
        var w = img.width;
        var h = img.height;
        if (w > maxSide || h > maxSide) {
          if (w >= h) { h = Math.round((h * maxSide) / w); w = maxSide; }
          else { w = Math.round((w * maxSide) / h); h = maxSide; }
        }
        var c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        var ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        cb(c.toDataURL('image/jpeg', 0.8));
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  }

  function renderPanel(panel) {
    var isDark = Boolean(state.darkMode);
    var swatchesHtml = ACCENT_PRESETS.map(function (a) {
      var act = state.accentHex.toLowerCase() === a.hex.toLowerCase() ? 'active' : '';
      return '<button type="button" class="tc-swatch ' + act + '" style="background:' + a.hex + ';" title="' + a.name + '" data-accent="' + a.hex + '"></button>';
    }).join('');

    var presetsHtml = BG_PRESETS.map(function (p) {
      var act = (state.bgType === 'preset' && state.bgPreset === p.id) ? 'active' : '';
      var previewBg = isDark ? p.dark : p.light;
      return '<button type="button" class="tc-bg-preset ' + act + '" style="background:' + previewBg + ';" data-preset="' + p.id + '"><span>' + p.name + '</span></button>';
    }).join('');

    var bgSectionHtml = '';
    if (state.bgType === 'preset') {
      bgSectionHtml = '<div class="grid grid-cols-3 gap-2">' + presetsHtml + '</div>';
    } else if (state.bgType === 'color') {
      bgSectionHtml = ''
        + '<div class="space-y-2.5">'
        + '  <label class="flex items-center gap-2 text-[11px] font-semibold cursor-pointer">'
        + '    <input type="checkbox" id="tcSolidToggle" ' + (state.bgSolidOnly ? 'checked' : '') + '>'
        + '    <span>1 Warna Polos (matikan gradien)</span>'
        + '  </label>'
        + '  <div class="grid grid-cols-2 gap-2">'
        + '    <label class="text-[10.5px] font-bold flex flex-col gap-1">Warna 1'
        + '      <input type="color" id="tcBgColor1" value="' + state.bgColor1 + '" class="w-full h-9 rounded-lg border cursor-pointer">'
        + '    </label>'
        + '    <label class="text-[10.5px] font-bold flex flex-col gap-1 ' + (state.bgSolidOnly ? 'opacity-40 pointer-events-none' : '') + '">Warna 2'
        + '      <input type="color" id="tcBgColor2" value="' + state.bgColor2 + '" class="w-full h-9 rounded-lg border cursor-pointer">'
        + '    </label>'
        + '  </div>'
        + '</div>';
    } else {
      bgSectionHtml = ''
        + '<div class="space-y-2.5">'
        + '  <input type="file" id="tcBgFile" accept="image/*" class="hidden">'
        + '  <div class="flex items-center gap-2">'
        + '    <button type="button" id="tcUploadBtn" class="flex-1 py-2 px-3 rounded-xl text-xs font-bold text-white cursor-pointer" style="background:var(--accent);"><i class="fa-solid fa-image mr-1"></i> Pilih Gambar Latar</button>'
        + (state.bgImage ? '<button type="button" id="tcClearImgBtn" class="py-2 px-2.5 rounded-xl text-xs font-bold bg-rose-500/15 text-rose-500 border border-rose-400/30 cursor-pointer"><i class="fa-solid fa-trash"></i></button>' : '')
        + '  </div>'
        + '  <div class="space-y-1">'
        + '    <div class="flex justify-between text-[10.5px] font-bold"><span>Redup Latar (Dim)</span><span id="tcDimVal">' + state.bgDim + '%</span></div>'
        + '    <input type="range" id="tcBgDim" min="0" max="75" value="' + state.bgDim + '" class="w-full accent-blue-600">'
        + '  </div>'
        + '  <div class="space-y-1">'
        + '    <div class="flex justify-between text-[10.5px] font-bold"><span>Blur Latar</span><span id="tcBlurVal">' + state.bgBlur + 'px</span></div>'
        + '    <input type="range" id="tcBgBlur" min="0" max="16" value="' + state.bgBlur + '" class="w-full accent-blue-600">'
        + '  </div>'
        + '</div>';
    }

    panel.innerHTML = ''
      + '<div class="flex items-center justify-between pb-3 mb-3 border-b" style="border-color:var(--glass-border-subtle);">'
      + '  <div>'
      + '    <h4 class="text-xs font-extrabold uppercase tracking-wider m-0">Kustomisasi Tema Glass</h4>'
      + '    <p class="text-[10.5px] opacity-75 m-0">Atur mode, transparansi, warna & gambar latar</p>'
      + '  </div>'
      + '  <button type="button" id="tcCloseBtn" class="w-7 h-7 rounded-lg flex items-center justify-center bg-slate-500/15 cursor-pointer border-0"><i class="fa-solid fa-times text-xs"></i></button>'
      + '</div>'
      + '<div class="space-y-4">'
      + '  <div class="flex items-center justify-between p-2.5 rounded-xl border" style="border-color:var(--glass-border-subtle);background:rgba(var(--glass-surface-rgb),0.35);">'
      + '    <span class="text-xs font-bold"><i class="fa-solid ' + (isDark ? 'fa-moon text-indigo-400' : 'fa-sun text-amber-500') + ' mr-1.5"></i>Mode ' + (isDark ? 'Gelap (Raven Glass)' : 'Terang (Crystal)') + '</span>'
      + '    <button type="button" id="tcToggleDark" class="px-3 py-1 rounded-lg text-[11px] font-bold text-white cursor-pointer border-0" style="background:var(--accent);">Ganti</button>'
      + '  </div>'
      + '  <div class="space-y-1.5">'
      + '    <div class="flex justify-between text-[11px] font-bold"><span>Transparansi Kaca</span><span id="tcAlphaVal">' + state.glassOpacity + '%</span></div>'
      + '    <input type="range" id="tcGlassAlpha" min="28" max="94" value="' + state.glassOpacity + '" class="w-full">'
      + '    <div class="flex justify-between text-[9.5px] opacity-70"><span>Lebih Bening</span><span>Lebih Pekat</span></div>'
      + '  </div>'
      + '  <div class="space-y-2">'
      + '    <div class="text-[11px] font-bold">Warna Aksen Utama</div>'
      + '    <div class="flex items-center gap-2 flex-wrap">' + swatchesHtml + '<input type="color" id="tcAccentPicker" value="' + state.accentHex + '" title="Pilih warna bebas" class="w-7 h-7 rounded-full border cursor-pointer p-0 overflow-hidden"></div>'
      + '  </div>'
      + '  <div class="space-y-2.5">'
      + '    <div class="text-[11px] font-bold">Latar Belakang Aplikasi</div>'
      + '    <div class="flex gap-1 p-1 rounded-xl border" style="border-color:var(--glass-border-subtle);background:rgba(var(--glass-surface-rgb),0.3);">'
      + '      <button type="button" class="tc-tab-btn ' + (state.bgType === 'preset' ? 'active' : '') + '" data-bgtype="preset">Preset</button>'
      + '      <button type="button" class="tc-tab-btn ' + (state.bgType === 'color' ? 'active' : '') + '" data-bgtype="color">Warna</button>'
      + '      <button type="button" class="tc-tab-btn ' + (state.bgType === 'image' ? 'active' : '') + '" data-bgtype="image">Gambar</button>'
      + '    </div>'
      + bgSectionHtml
      + '  </div>'
      + '  <div class="pt-3 border-t flex items-center justify-between gap-2" style="border-color:var(--glass-border-subtle);">'
      + '    <button type="button" id="tcResetBtn" class="px-3 py-1.5 rounded-xl text-[11px] font-bold bg-slate-500/15 cursor-pointer border-0">Reset</button>'
      + '    <button type="button" id="tcDoneBtn" class="px-4 py-1.5 rounded-xl text-[11px] font-bold text-white cursor-pointer border-0" style="background:var(--accent);"><i class="fa-solid fa-check mr-1"></i>Selesai</button>'
      + '  </div>'
      + '</div>';

    // Bind events
    panel.querySelector('#tcCloseBtn').onclick = function () { panel.classList.add('hidden'); };
    panel.querySelector('#tcDoneBtn').onclick = function () {
      saveState();
      panel.classList.add('hidden');
      if (typeof window.showToast === 'function') window.showToast('Tema Glass berhasil disimpan!', 'success');
    };
    panel.querySelector('#tcResetBtn').onclick = function () {
      state = Object.assign({}, DEFAULT_THEME);
      applyTheme(state);
      saveState();
      renderPanel(panel);
    };
    panel.querySelector('#tcToggleDark').onclick = function () {
      state.darkMode = !state.darkMode;
      applyTheme(state);
      saveState();
      renderPanel(panel);
    };

    var alphaInp = panel.querySelector('#tcGlassAlpha');
    alphaInp.oninput = function () {
      state.glassOpacity = Number(this.value);
      var lbl = panel.querySelector('#tcAlphaVal');
      if (lbl) lbl.textContent = state.glassOpacity + '%';
      applyTheme(state);
      saveState();
    };

    panel.querySelectorAll('[data-accent]').forEach(function (btn) {
      btn.onclick = function () {
        state.accentHex = btn.getAttribute('data-accent');
        applyTheme(state);
        saveState();
        renderPanel(panel);
      };
    });
    panel.querySelector('#tcAccentPicker').oninput = function () {
      state.accentHex = this.value;
      applyTheme(state);
      saveState();
    };

    panel.querySelectorAll('[data-bgtype]').forEach(function (btn) {
      btn.onclick = function () {
        state.bgType = btn.getAttribute('data-bgtype');
        applyTheme(state);
        saveState();
        renderPanel(panel);
      };
    });

    panel.querySelectorAll('[data-preset]').forEach(function (btn) {
      btn.onclick = function () {
        state.bgType = 'preset';
        state.bgPreset = btn.getAttribute('data-preset');
        applyTheme(state);
        saveState();
        renderPanel(panel);
      };
    });

    var solidCb = panel.querySelector('#tcSolidToggle');
    if (solidCb) {
      solidCb.onchange = function () {
        state.bgSolidOnly = this.checked;
        applyTheme(state);
        saveState();
        renderPanel(panel);
      };
    }
    var c1 = panel.querySelector('#tcBgColor1');
    if (c1) c1.oninput = function () { state.bgColor1 = this.value; applyTheme(state); saveState(); };
    var c2 = panel.querySelector('#tcBgColor2');
    if (c2) c2.oninput = function () { state.bgColor2 = this.value; applyTheme(state); saveState(); };

    var upBtn = panel.querySelector('#tcUploadBtn');
    var fileInp = panel.querySelector('#tcBgFile');
    if (upBtn && fileInp) {
      upBtn.onclick = function () { fileInp.click(); };
      fileInp.onchange = function () {
        var f = this.files && this.files[0];
        if (!f) return;
        compressBgFile(f, function (dataUrl) {
          state.bgType = 'image';
          state.bgImage = dataUrl;
          applyTheme(state);
          saveState();
          renderPanel(panel);
        });
      };
    }
    var clrBtn = panel.querySelector('#tcClearImgBtn');
    if (clrBtn) {
      clrBtn.onclick = function () {
        state.bgImage = '';
        state.bgType = 'preset';
        applyTheme(state);
        saveState();
        renderPanel(panel);
      };
    }
    var dimInp = panel.querySelector('#tcBgDim');
    if (dimInp) {
      dimInp.oninput = function () {
        state.bgDim = Number(this.value);
        var v = panel.querySelector('#tcDimVal');
        if (v) v.textContent = state.bgDim + '%';
        applyTheme(state);
        saveState();
      };
    }
    var blurInp = panel.querySelector('#tcBgBlur');
    if (blurInp) {
      blurInp.oninput = function () {
        state.bgBlur = Number(this.value);
        var v = panel.querySelector('#tcBlurVal');
        if (v) v.textContent = state.bgBlur + 'px';
        applyTheme(state);
        saveState();
      };
    }
  }

  function ensurePanel() {
    var panel = document.getElementById('spjThemePanel');
    if (!panel) {
      panel = document.createElement('div');
      panel.id = 'spjThemePanel';
      panel.className = 'hidden custom-scrollbar';
      document.body.appendChild(panel);
    }
    return panel;
  }

  window.toggleSpjThemePanel = function () {
    var panel = ensurePanel();
    if (panel.classList.contains('hidden')) {
      renderPanel(panel);
      panel.classList.remove('hidden');
    } else {
      panel.classList.add('hidden');
    }
  };

  window.toggleSpjDarkMode = function () {
    state.darkMode = !state.darkMode;
    applyTheme(state);
    saveState();
    var panel = document.getElementById('spjThemePanel');
    if (panel && !panel.classList.contains('hidden')) renderPanel(panel);
  };

  // Tutup panel saat klik di luar
  document.addEventListener('click', function (e) {
    var panel = document.getElementById('spjThemePanel');
    if (!panel || panel.classList.contains('hidden')) return;
    if (panel.contains(e.target)) return;
    if (e.target.closest && (e.target.closest('#btn-open-theme') || e.target.closest('#btn-quick-dark'))) return;
    panel.classList.add('hidden');
  });

  // Terapkan tema segera agar tidak ada kedipan (FOUC)
  applyTheme(state);
  document.addEventListener('DOMContentLoaded', function () {
    applyTheme(state);
  });
})();
