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
  let selectedColor = '#000000';
  let currentQR = null;
  const input       = document.getElementById('qr-input');
  const genBtn      = document.getElementById('generate-btn');
  const sizeSelect  = document.getElementById('size-select');
  const outputArea  = document.getElementById('output-area');
  const qrContainer = document.getElementById('qr-container');
  const qrLabel     = document.getElementById('qr-label');
  const dlBtn       = document.getElementById('download-btn');
  const copyBtn     = document.getElementById('copy-btn');

  // ── Color swatches ──
  document.querySelectorAll('.color-swatch').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.color-swatch').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      selectedColor = btn.dataset.color;
      if (outputArea.classList.contains('visible')) generateQR();
    });
  });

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

  function generateQR() {
    const text = input.value.trim();
    if (!text) { input.focus(); shakeInput(); return; }

    const size = parseInt(sizeSelect.value, 10);

    qrContainer.innerHTML = '';
    currentQR = null;

    // Use darker background for preview if foreground is white
    const previewLight = selectedColor.toLowerCase() === '#ffffff'
      ? '#111111'
      : '#ffffff';

    try {
      currentQR = new QRCode(qrContainer, {
        text: text,
        width: size,
        height: size,
        colorDark: selectedColor,
        colorLight: previewLight,
        correctLevel: QRCode.CorrectLevel.M,
      });
    } catch (e) {
      showToast('Could not generate QR — text may be too long.');
      return;
    }

    const maxLen = 60;
    qrLabel.textContent = text.length > maxLen ? text.slice(0, maxLen) + '…' : text;
    qrLabel.title = text;

    outputArea.classList.add('visible');
    outputArea.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  // ── Create transparent QR canvas ──
  function createTransparentQRCanvas() {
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

    // Transparent background
    ctx.clearRect(0, 0, size, size);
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

    return canvas;
  }

  // ── Download ──
  dlBtn.addEventListener('click', () => {
    if (!currentQR) return;
    const transparentCanvas = createTransparentQRCanvas();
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
    const transparentCanvas = createTransparentQRCanvas();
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
    clearTimeout(toastimer);
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    toastimer = setTimeout(() => toastEl.classList.remove('show'), 2800);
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