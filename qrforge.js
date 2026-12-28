(function () {
  // ── Theme toggle ──
  const html = document.documentElement;
  const toggle = document.querySelector('[data-theme-toggle]');
  let theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  html.setAttribute('data-theme', theme);
  updateToggleIcon();

  toggle.addEventListener('click', () => {
    theme = theme === 'dark' ? 'light' : 'dark';
    html.setAttribute('data-theme', theme);
    updateToggleIcon();
  });

  function updateToggleIcon() {
    toggle.setAttribute('aria-label', 'Switch to ' + (theme === 'dark' ? 'light' : 'dark') + ' mode');
    toggle.innerHTML = theme === 'dark'
      ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/></svg>'
      : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
  }

  // ── State ──
  const activeSwatch = document.querySelector('.color-swatch.active');
  let selectedColor = activeSwatch ? activeSwatch.dataset.color : '#000000';
  let currentQR = null;
  let logoEnabled = false;
  let logoImage = null;
  let logoObjectUrl = '';
  const LOGO_SIZE_RATIO = 0.2;
  const input       = document.getElementById('qr-input');
  const genBtn      = document.getElementById('generate-btn');
  const sizeSelect  = document.getElementById('size-select');
  const outputArea  = document.getElementById('output-area');
  const qrContainer = document.getElementById('qr-container');
  const qrLabel     = document.getElementById('qr-label');
  const dlBtn       = document.getElementById('download-btn');
  const copyBtn     = document.getElementById('copy-btn');
  const logoToggle  = document.getElementById('logo-toggle');
  const logoInput   = document.getElementById('logo-file-input');
  const logoFileName = document.getElementById('logo-file-name');

  // ── Color swatches + custom hex ──
  const swatches      = document.querySelectorAll('.color-swatch');
  const customHex     = document.getElementById('custom-color-input');
  const customPicker  = document.getElementById('custom-color-picker');
  const customPreview = document.getElementById('custom-color-preview');
  const customChip    = document.getElementById('custom-color-chip');

  function applyColor(color, fromHexField) {
    selectedColor = color;
    const lower = color.toLowerCase();
    let matchesPreset = false;
    swatches.forEach(b => {
      const match = b.dataset.color.toLowerCase() === lower;
      b.classList.toggle('active', match);
      if (match) matchesPreset = true;
    });
    customChip.classList.toggle('active', !matchesPreset);
    customPreview.style.background = color;
    customPicker.value = lower;
    customHex.classList.remove('invalid');
    if (!fromHexField) customHex.value = lower;
    if (outputArea.classList.contains('visible')) generateQR();
  }

  swatches.forEach(btn => {
    btn.addEventListener('click', () => applyColor(btn.dataset.color));
  });

  function parseHexColor(value) {
    const m = /^#?([0-9a-fA-F]{6})$/.exec(value.trim());
    return m ? '#' + m[1].toLowerCase() : null;
  }

  customHex.addEventListener('input', () => {
    const color = parseHexColor(customHex.value);
    customHex.classList.toggle('invalid', customHex.value.trim() !== '' && !color);
    if (color) applyColor(color, true);
  });

  function commitCustomHex() {
    const raw = customHex.value.trim();
    const color = parseHexColor(raw);
    if (color) { applyColor(color); customHex.value = color; return; }
    if (raw !== '') showToast('Enter a valid hex colour, e.g. #F5D0C9');
    customHex.value = selectedColor.toLowerCase();
    customHex.classList.remove('invalid');
  }
  customHex.addEventListener('keydown', e => { if (e.key === 'Enter') commitCustomHex(); });
  customHex.addEventListener('blur', commitCustomHex);

  customPicker.addEventListener('input', () => applyColor(customPicker.value));

  applyColor(selectedColor);

  // ── Example chips ──
  document.querySelectorAll('.chip[data-example]').forEach(chip => {
    chip.addEventListener('click', () => {
      input.value = chip.dataset.example;
      input.focus();
      generateQR();
    });
  });

  // ── Generate on Enter ──
  input.addEventListener('keydown', e => { if (e.key === 'Enter') generateQR(); });
  genBtn.addEventListener('click', generateQR);
  sizeSelect.addEventListener('change', () => {
    if (outputArea.classList.contains('visible')) generateQR();
  });

  logoToggle.addEventListener('change', () => {
    logoEnabled = logoToggle.checked;
    logoInput.disabled = !logoEnabled;
    if (!logoEnabled && outputArea.classList.contains('visible')) generateQR();
  });

  logoInput.addEventListener('change', () => {
    const [file] = logoInput.files || [];
    if (!file) {
      clearLogoImage();
      logoFileName.textContent = 'No PNG selected';
      if (outputArea.classList.contains('visible')) generateQR();
      return;
    }

    if (file.type !== 'image/png') {
      logoInput.value = '';
      showToast('Please upload a PNG file for logo embedding.');
      return;
    }

    loadLogoImage(file)
      .then(img => {
        logoImage = img;
        logoFileName.textContent = file.name;
        if (outputArea.classList.contains('visible')) generateQR();
      })
      .catch(() => {
        logoInput.value = '';
        clearLogoImage();
        logoFileName.textContent = 'No PNG selected';
        showToast('Could not read this PNG. Please try another file.');
      });
  });

  // WCAG relative luminance, 0 (black) to 1 (white)
  function relativeLuminance(hex) {
    const lin = v => {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    };
    const r = lin(parseInt(hex.slice(1, 3), 16));
    const g = lin(parseInt(hex.slice(3, 5), 16));
    const b = lin(parseInt(hex.slice(5, 7), 16));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  function generateQR() {
    const text = input.value.trim();
    if (!text) { input.focus(); shakeInput(); return; }

    const size = parseInt(sizeSelect.value, 10);

    // Very light foregrounds need a dark preview background to stay visible
    const previewLight = relativeLuminance(selectedColor) > 0.45 ? '#111111' : '#ffffff';

    qrContainer.innerHTML = '';
    currentQR = null;

    try {
      const tempMount = document.createElement('div');
      currentQR = new QRCode(tempMount, {
        text: text,
        width: size,
        height: size,
        colorDark: selectedColor,
        colorLight: previewLight,
        correctLevel: logoEnabled ? QRCode.CorrectLevel.H : QRCode.CorrectLevel.M,
      });
    } catch (e) {
      showToast('Could not generate QR — text may be too long.');
      return;
    }

    const previewCanvas = createQRCodeCanvas({ backgroundColor: previewLight });
    if (!previewCanvas) {
      showToast('Could not render QR preview.');
      return;
    }
    qrContainer.appendChild(previewCanvas);

    if (logoEnabled && !logoImage) {
      showToast('Logo enabled. Upload a PNG to embed it.');
    }

    const maxLen = 60;
    qrLabel.textContent = text.length > maxLen ? text.slice(0, maxLen) + '…' : text;
    qrLabel.title = text;

    outputArea.classList.add('visible');
    outputArea.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function createQRCodeCanvas(options) {
    if (!currentQR || !currentQR._oQRCode) return null;

    const qrModel = currentQR._oQRCode;
    if (
      typeof qrModel.getModuleCount !== 'function' ||
      typeof qrModel.isDark !== 'function'
    ) {
      return null;
    }

    const size = parseInt(sizeSelect.value, 10);
    const moduleCount = qrModel.getModuleCount();

    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;

    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    if (options && options.backgroundColor) {
      ctx.fillStyle = options.backgroundColor;
      ctx.fillRect(0, 0, size, size);
    } else {
      ctx.clearRect(0, 0, size, size);
    }
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = selectedColor;

    const tileW = size / moduleCount;
    const tileH = size / moduleCount;

    for (let row = 0; row < moduleCount; row++) {
      for (let col = 0; col < moduleCount; col++) {
        if (!qrModel.isDark(row, col)) continue;

        const x = Math.round(col * tileW);
        const y = Math.round(row * tileH);
        const w = Math.ceil((col + 1) * tileW) - Math.floor(col * tileW);
        const h = Math.ceil((row + 1) * tileH) - Math.floor(row * tileH);

        ctx.fillRect(x, y, w, h);
      }
    }

    paintLogo(canvas);

    return canvas;
  }

  function paintLogo(canvas) {
    if (!logoEnabled || !logoImage) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const qrSize = canvas.width;
    const logoSize = Math.max(24, Math.round(qrSize * LOGO_SIZE_RATIO));
    const inset = Math.max(4, Math.round(logoSize * 0.14));
    const plateSize = logoSize + inset * 2;
    const plateX = Math.round((qrSize - plateSize) / 2);
    const plateY = Math.round((qrSize - plateSize) / 2);
    const radius = Math.max(6, Math.round(plateSize * 0.18));

    // Light plate behind the logo improves scanner reliability with transparent logos.
    ctx.save();
    ctx.fillStyle = '#ffffff';
    roundedRect(ctx, plateX, plateY, plateSize, plateSize, radius);
    ctx.fill();
    ctx.restore();

    const x = Math.round((qrSize - logoSize) / 2);
    const y = Math.round((qrSize - logoSize) / 2);

    const sourceW = logoImage.naturalWidth || logoImage.width;
    const sourceH = logoImage.naturalHeight || logoImage.height;
    let drawW = logoSize;
    let drawH = logoSize;

    if (sourceW > 0 && sourceH > 0) {
      const scale = Math.min(logoSize / sourceW, logoSize / sourceH);
      drawW = Math.max(1, Math.round(sourceW * scale));
      drawH = Math.max(1, Math.round(sourceH * scale));
    }

    const drawX = x + Math.round((logoSize - drawW) / 2);
    const drawY = y + Math.round((logoSize - drawH) / 2);

    // Keep QR modules crisp but smooth the raster logo when scaling.
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(logoImage, drawX, drawY, drawW, drawH);
    ctx.restore();
  }

  function roundedRect(ctx, x, y, width, height, radius) {
    const r = Math.min(radius, width / 2, height / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + width - r, y);
    ctx.arcTo(x + width, y, x + width, y + r, r);
    ctx.lineTo(x + width, y + height - r);
    ctx.arcTo(x + width, y + height, x + width - r, y + height, r);
    ctx.lineTo(x + r, y + height);
    ctx.arcTo(x, y + height, x, y + height - r, r);
    ctx.lineTo(x, y + r);
    ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
  }

  function loadLogoImage(file) {
    return new Promise((resolve, reject) => {
      const objectUrl = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        if (logoObjectUrl) URL.revokeObjectURL(logoObjectUrl);
        logoObjectUrl = objectUrl;
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error('Could not load image'));
      };
      img.src = objectUrl;
    });
  }

  function clearLogoImage() {
    logoImage = null;
    if (logoObjectUrl) {
      URL.revokeObjectURL(logoObjectUrl);
      logoObjectUrl = '';
    }
  }

  // ── Download ──
  dlBtn.addEventListener('click', () => {
    if (!currentQR) return;
    const transparentCanvas = createQRCodeCanvas();
    if (!transparentCanvas) return;
    const a = document.createElement('a');
    a.download = 'qrcode.png';
    a.href = transparentCanvas.toDataURL('image/png');
    a.click();
    showToast('QR code downloaded!');
  });

  // ── Copy to clipboard ──
  copyBtn.addEventListener('click', () => {
    if (!currentQR) return;
    const transparentCanvas = createQRCodeCanvas();
    if (!transparentCanvas) { showToast('Copy not supported in this browser.'); return; }
    transparentCanvas.toBlob(blob => {
      if (!blob) { showToast('Could not copy image.'); return; }
      try {
        navigator.clipboard.write([
          new ClipboardItem({ 'image/png': blob })
        ]).then(() => showToast('Copied to clipboard!'))
          .catch(() => showToast('Copy blocked by browser — use Download instead.'));
      } catch (e) {
        showToast('Copy not supported — use Download instead.');
      }
    });
  });

  // ── Toast ──
  const toastEl = document.getElementById('toast');
  let toastTimer;
  function showToast(msg) {
    clearTimeout(toastTimer);
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2800);
  }

  // ── Shake animation for empty input ──
  function shakeInput() {
    input.style.transition = 'transform 0.08s ease';
    input.style.transform = 'translateX(-6px)';
    setTimeout(() => input.style.transform = 'translateX(6px)', 80);
    setTimeout(() => input.style.transform = 'translateX(-4px)', 160);
    setTimeout(() => input.style.transform = 'translateX(0)', 240);
    input.style.borderColor = 'var(--color-error)';
    setTimeout(() => input.style.borderColor = '', 1000);
  }
})();