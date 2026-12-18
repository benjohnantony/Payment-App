import { parseVoicePaymentText } from './parser.js?v=4';

const DEFAULT_MERCHANT = {
  name: 'SHARMA KIRANA STORE',
  handle: 'sharma.kirana@demo',
  initials: 'SK',
};

const DEMO_PHRASES = [
  'Pay 100 rupees for biscuits',
  'pay 10 for biscut and 30 for milk',
];

const SpeechRecognitionCtor =
  window.SpeechRecognition || window.webkitSpeechRecognition || null;

const state = {
  currentScreen: 'scanner',
  merchant: { ...DEFAULT_MERCHANT },
  cameraStream: null,
  torchOn: false,
  scanActive: false,
  scanRafId: null,
  lastScanTime: 0,
  barcodeDetector: null,
  recognition: null,
  isListening: false,
  simTimerIds: [],
  demoCycleIndex: 0,
};

// DOM references
const screenScanner = document.getElementById('screen-scanner');
const screenPayment = document.getElementById('screen-payment');
const scannerHeading = document.getElementById('scanner-heading');
const paymentHeading = document.getElementById('payment-heading');
const liveAnnouncer = document.getElementById('live-announcer');

const cameraFeed = document.getElementById('camera-feed');
const qrCanvas = document.getElementById('qr-canvas');
const qrCtx = qrCanvas.getContext('2d', { willReadFrequently: true });
const galleryQrInput = document.getElementById('gallery-qr-input');
const scanBox = document.getElementById('scan-box');
const scannerStatus = document.getElementById('scanner-status');

const scannerCloseBtn = document.getElementById('scanner-close-btn');
const torchBtn = document.getElementById('torch-btn');
const demoQrIconBtn = document.getElementById('demo-qr-icon-btn');
const openAboutBtn = document.getElementById('open-about-btn');
const uploadGalleryBtn = document.getElementById('upload-gallery-btn');
const retryCameraBtn = document.getElementById('retry-camera-btn');
const bottomDemoSheetBtn = document.getElementById('bottom-demo-sheet-btn');

const backToScannerBtn = document.getElementById('back-to-scanner-btn');
const paymentInfoBtn = document.getElementById('payment-info-btn');
const paymentMenuBtn = document.getElementById('payment-menu-btn');
const merchantAvatar = document.getElementById('merchant-avatar');
const merchantNameDisplay = document.getElementById('merchant-name-display');
const merchantHandleDisplay = document.getElementById('merchant-handle-display');

const paymentForm = document.getElementById('payment-form');
const amountInput = document.getElementById('amount-input');
const amountRow = amountInput.closest('.gpay-amount-row');
const descriptionInput = document.getElementById('description-input');
const paySubmitBtn = document.getElementById('pay-submit-btn');

const micPulseWrap = document.getElementById('mic-pulse-wrap');
const micBtn = document.getElementById('mic-btn');
const listeningWaves = document.getElementById('listening-waves');
const micStatusText = document.getElementById('mic-status-text');
const transcriptPill = document.getElementById('transcript-pill');
const demoVoiceChips = document.querySelectorAll('.voice-chip');

const receiptDialog = document.getElementById('receipt-dialog');
const receiptMerchant = document.getElementById('receipt-merchant');
const receiptAmount = document.getElementById('receipt-amount');
const receiptDescription = document.getElementById('receipt-description');
const aboutDialog = document.getElementById('about-dialog');

function announce(message) {
  liveAnnouncer.textContent = '';
  window.setTimeout(() => {
    liveAnnouncer.textContent = message;
  }, 40);
}

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function setScannerStatus(message) {
  if (!message) {
    scannerStatus.hidden = true;
    scannerStatus.textContent = '';
  } else {
    scannerStatus.hidden = false;
    scannerStatus.textContent = message;
  }
}

/* ==========================================================================
   Navigation (Directional View Transitions with Fallback)
   ========================================================================== */

function navigateToScreen(targetScreen, direction) {
  if (state.currentScreen === targetScreen) return;

  const updateDOM = () => {
    const showPayment = targetScreen === 'payment';
    screenScanner.hidden = showPayment;
    screenPayment.hidden = !showPayment;
    state.currentScreen = targetScreen;

    if (showPayment) {
      stopScannerCamera();
      paymentHeading.focus({ preventScroll: true });
    } else {
      stopAllListening();
      scannerHeading.focus({ preventScroll: true });
      startScannerCamera();
    }
  };

  if (!document.startViewTransition || prefersReducedMotion()) {
    updateDOM();
    return;
  }

  try {
    document.startViewTransition({
      update: updateDOM,
      types: [direction],
    });
  } catch {
    document.startViewTransition(updateDOM);
  }
}

/* ==========================================================================
   Page 1: Live Camera QR Scanner & Gallery QR Upload
   ========================================================================== */

function getInitials(name) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'QR';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

function parseScannedQrPayload(rawValue) {
  const text = String(rawValue || '').trim();
  if (!text) return { ...DEFAULT_MERCHANT };

  if (/^upi:\/\/pay/i.test(text)) {
    try {
      const url = new URL(text);
      const pn = url.searchParams.get('pn')?.trim();
      const pa = url.searchParams.get('pa')?.trim();
      const am = url.searchParams.get('am')?.trim();
      const tn = url.searchParams.get('tn')?.trim();
      const name = (pn || (pa ? pa.split('@')[0] : 'UPI MERCHANT')).toUpperCase();
      return {
        name,
        handle: pa || 'scanned-upi@demo',
        initials: getInitials(name),
        presetAmount: am || '',
        presetNote: tn || '',
      };
    } catch {
      // Fallback below
    }
  }

  if (/^https?:\/\//i.test(text)) {
    try {
      const url = new URL(text);
      const host = url.hostname.replace(/^www\./, '').toUpperCase();
      return {
        name: host,
        handle: text.length > 42 ? `${text.slice(0, 39)}…` : text,
        initials: getInitials(host),
      };
    } catch {
      // Fallback below
    }
  }

  const firstLine = text.split(/\r?\n/)[0].slice(0, 40).toUpperCase();
  return {
    name: firstLine || 'SCANNED QR',
    handle: 'Scanned QR (Demo)',
    initials: getInitials(firstLine),
  };
}

function applyMerchantAndNavigate(merchant) {
  state.merchant = { ...merchant };
  merchantAvatar.textContent = merchant.initials;
  merchantNameDisplay.textContent = merchant.name;
  merchantHandleDisplay.textContent = merchant.handle;

  if (merchant.presetAmount) {
    amountInput.value = merchant.presetAmount;
    resizeAmountInput();
  }
  if (merchant.presetNote) {
    descriptionInput.value = merchant.presetNote;
    resizeNoteInput();
  }
  updatePayButtonLabel();

  scanBox.classList.add('is-scanned');
  setScannerStatus(`Scanned ${merchant.name}`);
  announce(`Scanned QR code for ${merchant.name}`);

  const delay = prefersReducedMotion() ? 100 : 280;
  window.setTimeout(() => {
    scanBox.classList.remove('is-scanned');
    setScannerStatus('');
    navigateToScreen('payment', 'forward');
  }, delay);
}

function stopScannerCamera() {
  state.scanActive = false;
  if (state.scanRafId) {
    window.cancelAnimationFrame(state.scanRafId);
    state.scanRafId = null;
  }
  if (state.cameraStream) {
    for (const track of state.cameraStream.getTracks()) {
      track.stop();
    }
    state.cameraStream = null;
  }
  cameraFeed.srcObject = null;
  state.torchOn = false;
  torchBtn.setAttribute('aria-pressed', 'false');
}

async function detectQrFrame() {
  if (!state.scanActive || cameraFeed.readyState < 2) return null;

  if (state.barcodeDetector) {
    try {
      const codes = await state.barcodeDetector.detect(cameraFeed);
      if (codes.length > 0 && codes[0].rawValue) {
        return codes[0].rawValue;
      }
    } catch {
      state.barcodeDetector = null;
    }
  }

  if (typeof window.jsQR === 'function' && cameraFeed.videoWidth > 0) {
    const targetWidth = Math.min(480, cameraFeed.videoWidth);
    const scale = targetWidth / cameraFeed.videoWidth;
    const targetHeight = Math.round(cameraFeed.videoHeight * scale);
    if (qrCanvas.width !== targetWidth || qrCanvas.height !== targetHeight) {
      qrCanvas.width = targetWidth;
      qrCanvas.height = targetHeight;
    }
    qrCtx.drawImage(cameraFeed, 0, 0, targetWidth, targetHeight);
    const imgData = qrCtx.getImageData(0, 0, targetWidth, targetHeight);
    const result = window.jsQR(imgData.data, targetWidth, targetHeight, {
      inversionAttempts: 'dontInvert',
    });
    if (result?.data) {
      return result.data;
    }
  }

  return null;
}

function scheduleScanLoop() {
  const tick = async (timestamp) => {
    if (!state.scanActive) return;

    if (timestamp - state.lastScanTime >= 120) {
      state.lastScanTime = timestamp;
      const qrText = await detectQrFrame();
      if (qrText && state.scanActive) {
        state.scanActive = false;
        applyMerchantAndNavigate(parseScannedQrPayload(qrText));
        return;
      }
    }

    state.scanRafId = window.requestAnimationFrame(tick);
  };

  state.scanRafId = window.requestAnimationFrame(tick);
}

async function startScannerCamera() {
  if (state.currentScreen !== 'scanner') return;

  if (!navigator.mediaDevices?.getUserMedia) {
    setScannerStatus('Camera unavailable — tap bottom sheet for Demo QR');
    retryCameraBtn.hidden = true;
    return;
  }

  setScannerStatus('');
  retryCameraBtn.hidden = true;

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: 'environment' },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
      audio: false,
    });

    if (state.currentScreen !== 'scanner') {
      for (const track of stream.getTracks()) track.stop();
      return;
    }

    state.cameraStream = stream;
    cameraFeed.srcObject = stream;
    await cameraFeed.play().catch(() => {});

    if ('BarcodeDetector' in window && !state.barcodeDetector) {
      try {
        state.barcodeDetector = new window.BarcodeDetector({ formats: ['qr_code'] });
      } catch {
        state.barcodeDetector = null;
      }
    }

    state.scanActive = true;
    scheduleScanLoop();
  } catch {
    setScannerStatus('Allow camera to scan, or tap bottom sheet for Demo QR');
    retryCameraBtn.hidden = false;
  }
}

torchBtn.addEventListener('click', async () => {
  const track = state.cameraStream?.getVideoTracks()?.[0];
  const caps = track?.getCapabilities?.();
  if (!track || !caps?.torch) {
    setScannerStatus('Flashlight unavailable on this browser');
    window.setTimeout(() => setScannerStatus(''), 2000);
    return;
  }
  const next = !state.torchOn;
  try {
    await track.applyConstraints({ advanced: [{ torch: next }] });
    state.torchOn = next;
    torchBtn.setAttribute('aria-pressed', String(next));
  } catch {
    setScannerStatus('Flashlight unavailable');
  }
});

uploadGalleryBtn.addEventListener('click', () => {
  galleryQrInput.click();
});

galleryQrInput.addEventListener('change', async () => {
  const file = galleryQrInput.files?.[0];
  galleryQrInput.value = '';
  if (!file) return;

  const img = new Image();
  const objectUrl = URL.createObjectURL(file);
  img.onload = async () => {
    try {
      const maxDim = 960;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      qrCanvas.width = w;
      qrCanvas.height = h;
      qrCtx.drawImage(img, 0, 0, w, h);

      let found = null;
      if (state.barcodeDetector) {
        try {
          const codes = await state.barcodeDetector.detect(qrCanvas);
          if (codes.length > 0 && codes[0].rawValue) found = codes[0].rawValue;
        } catch {
          // fallback to jsQR
        }
      }
      if (!found && typeof window.jsQR === 'function') {
        const imgData = qrCtx.getImageData(0, 0, w, h);
        const res = window.jsQR(imgData.data, w, h);
        if (res?.data) found = res.data;
      }

      if (found) {
        applyMerchantAndNavigate(parseScannedQrPayload(found));
      } else {
        setScannerStatus('No QR code found in image');
        window.setTimeout(() => setScannerStatus(''), 2500);
      }
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  };
  img.onerror = () => {
    URL.revokeObjectURL(objectUrl);
    setScannerStatus('Could not read selected image');
  };
  img.src = objectUrl;
});

retryCameraBtn.addEventListener('click', startScannerCamera);

[scannerCloseBtn, demoQrIconBtn, bottomDemoSheetBtn].forEach((btn) => {
  btn.addEventListener('click', () => {
    applyMerchantAndNavigate(DEFAULT_MERCHANT);
  });
});

openAboutBtn.addEventListener('click', () => aboutDialog.showModal());
paymentInfoBtn.addEventListener('click', () => aboutDialog.showModal());

backToScannerBtn.addEventListener('click', () => {
  navigateToScreen('scanner', 'backward');
});

paymentMenuBtn.addEventListener('click', () => {
  amountInput.value = '';
  descriptionInput.value = '';
  transcriptPill.hidden = true;
  resizeAmountInput();
  resizeNoteInput();
  updatePayButtonLabel();
  micStatusText.textContent = 'Tap mic to speak';
});

/* ==========================================================================
   Page 2: Google Pay Dark Input Layout + Validation
   ========================================================================== */

const supportsUserInvalid = CSS.supports('selector(:user-invalid)');
const dirtyControls = new WeakMap();
const flaggedControls = new WeakSet();

function linkError(el, shown) {
  const errorId = el.dataset.error;
  if (!errorId) return;
  const ids = (el.getAttribute('aria-describedby') || '')
    .split(/\s+/)
    .filter((id) => id && id !== errorId);
  if (shown) ids.push(errorId);
  if (ids.length) el.setAttribute('aria-describedby', ids.join(' '));
  else el.removeAttribute('aria-describedby');
}

function validateAmountField() {
  const raw = amountInput.value.trim();
  if (!raw) {
    amountInput.setCustomValidity('Please enter an amount.');
    return;
  }
  const num = Number.parseFloat(raw);
  if (!/^\d+(\.\d{1,2})?$/.test(raw) || !Number.isFinite(num) || num <= 0) {
    amountInput.setCustomValidity('Enter a valid positive amount.');
  } else {
    amountInput.setCustomValidity('');
  }
}

function syncFieldAria(el) {
  if (!el.matches?.('input')) return;
  if (el === amountInput) validateAmountField();

  const isInvalid = supportsUserInvalid
    ? el.matches(':user-invalid')
    : dirtyControls.get(el)?.hasBlurred && !el.validity.valid;

  if (isInvalid) {
    el.setAttribute('aria-invalid', 'true');
    if (!supportsUserInvalid) el.classList.add('user-invalid-fallback');
    linkError(el, true);
    flaggedControls.add(el);
  } else if (flaggedControls.has(el) || el.getAttribute('aria-invalid') !== 'true') {
    el.setAttribute('aria-invalid', 'false');
    if (!supportsUserInvalid) el.classList.remove('user-invalid-fallback');
    linkError(el, false);
    flaggedControls.delete(el);
  }
}

function resizeAmountInput() {
  const len = amountInput.value.length;
  amountInput.style.width = `${Math.max(1.8, len + 0.5)}ch`;
}

function resizeNoteInput() {
  const len = descriptionInput.value.length;
  if (len === 0) {
    descriptionInput.style.width = '112px';
  } else {
    descriptionInput.style.width = `min(290px, ${Math.max(12, len + 5)}ch)`;
  }
}

function updatePayButtonLabel() {
  validateAmountField();
  const val = amountInput.value.trim();
  paySubmitBtn.setAttribute(
    'aria-label',
    val && amountInput.validity.valid
      ? `Proceed with demo payment of ${val} rupees`
      : 'Proceed with demo payment'
  );
}

amountInput.setAttribute('aria-invalid', 'false');

amountInput.addEventListener('input', () => {
  const st = dirtyControls.get(amountInput) || { hasInteracted: false, hasBlurred: false };
  st.hasInteracted = true;
  dirtyControls.set(amountInput, st);
  resizeAmountInput();
  syncFieldAria(amountInput);
  updatePayButtonLabel();
});

amountInput.addEventListener('blur', () => {
  const st = dirtyControls.get(amountInput) || { hasInteracted: false, hasBlurred: false };
  st.hasBlurred = true;
  dirtyControls.set(amountInput, st);
  syncFieldAria(amountInput);
});

descriptionInput.addEventListener('input', resizeNoteInput);

/* ==========================================================================
   Page 2: Extra Mic Button (Web Speech API + Simulated Listening Fallback)
   ========================================================================== */

function clearSimTimers() {
  while (state.simTimerIds.length > 0) {
    window.clearTimeout(state.simTimerIds.pop());
  }
}

function setListeningVisual(active, statusMessage) {
  state.isListening = active;
  micBtn.setAttribute('aria-pressed', String(active));
  micPulseWrap.classList.toggle('is-listening', active);
  listeningWaves.hidden = !active;
  if (statusMessage) {
    micStatusText.textContent = statusMessage;
  }
}

function stopAllListening() {
  clearSimTimers();
  if (state.recognition) {
    try {
      state.recognition.abort();
    } catch {
      // Ignore abort errors
    }
    state.recognition = null;
  }
  setListeningVisual(false, 'Tap mic to speak');
}

function flashAutofilledFields() {
  amountRow.classList.add('is-autofilled');
  descriptionInput.classList.add('is-autofilled');
  const id = window.setTimeout(() => {
    amountRow.classList.remove('is-autofilled');
    descriptionInput.classList.remove('is-autofilled');
  }, 950);
  state.simTimerIds.push(id);
}

function applyParsedVoiceResult(rawPhrase) {
  const parsed = parseVoicePaymentText(rawPhrase);
  transcriptPill.hidden = false;
  transcriptPill.textContent = `“${rawPhrase}”`;

  if (parsed.formattedAmount) {
    amountInput.value = parsed.formattedAmount;
    resizeAmountInput();
    const st = dirtyControls.get(amountInput) || { hasInteracted: true, hasBlurred: true };
    st.hasInteracted = true;
    st.hasBlurred = true;
    dirtyControls.set(amountInput, st);
    syncFieldAria(amountInput);
    updatePayButtonLabel();
  }

  if (parsed.description) {
    descriptionInput.value = parsed.description;
    resizeNoteInput();
  }

  if (parsed.formattedAmount) {
    flashAutofilledFields();
    micStatusText.textContent = 'Auto-filled from voice';
    announce(
      `Auto-filled ${parsed.formattedAmount} rupees ${parsed.description ? `for ${parsed.description}` : ''}`
    );
  } else {
    micStatusText.textContent = 'Could not detect amount — try again';
  }
}

function runSimulatedListening(phrase) {
  stopAllListening();
  const targetPhrase =
    phrase || DEMO_PHRASES[state.demoCycleIndex++ % DEMO_PHRASES.length];

  setListeningVisual(true, 'Listening (simulated)…');
  transcriptPill.hidden = false;
  transcriptPill.textContent = '…';

  const words = targetPhrase.split(/\s+/);
  const stepMs = prefersReducedMotion() ? 45 : 150;

  words.forEach((_, idx) => {
    const id = window.setTimeout(() => {
      transcriptPill.textContent = `“${words.slice(0, idx + 1).join(' ')}”`;
    }, stepMs * (idx + 1));
    state.simTimerIds.push(id);
  });

  const doneId = window.setTimeout(() => {
    setListeningVisual(false);
    applyParsedVoiceResult(targetPhrase);
  }, stepMs * (words.length + 1) + 120);
  state.simTimerIds.push(doneId);
}

function startLiveSpeechRecognition() {
  if (!SpeechRecognitionCtor) {
    runSimulatedListening();
    return;
  }

  stopAllListening();
  const recognition = new SpeechRecognitionCtor();
  recognition.lang = 'en-IN';
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;
  state.recognition = recognition;

  let finalTranscript = '';

  setListeningVisual(true, 'Listening… speak now');
  transcriptPill.hidden = false;
  transcriptPill.textContent = 'Listening…';

  recognition.onresult = (event) => {
    let interim = '';
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const res = event.results[i];
      if (res.isFinal) finalTranscript += `${res[0].transcript} `;
      else interim += res[0].transcript;
    }
    const text = (finalTranscript || interim).trim();
    if (text) transcriptPill.textContent = `“${text}”`;
  };

  recognition.onerror = () => {
    state.recognition = null;
    runSimulatedListening();
  };

  recognition.onend = () => {
    state.recognition = null;
    if (!state.isListening) return;
    setListeningVisual(false);
    const spoken = finalTranscript.trim();
    if (spoken) applyParsedVoiceResult(spoken);
    else runSimulatedListening();
  };

  try {
    recognition.start();
  } catch {
    runSimulatedListening();
  }
}

micBtn.addEventListener('click', () => {
  if (state.isListening) {
    stopAllListening();
    return;
  }
  if (SpeechRecognitionCtor) startLiveSpeechRecognition();
  else runSimulatedListening();
});

demoVoiceChips.forEach((chip) => {
  chip.addEventListener('click', () => {
    const phrase = chip.dataset.phrase;
    if (phrase) runSimulatedListening(phrase);
  });
});

/* ==========================================================================
   Submit & Native Modal Receipt
   ========================================================================== */

paymentForm.addEventListener('submit', (e) => {
  e.preventDefault();
  validateAmountField();

  if (!paymentForm.checkValidity()) {
    const st = dirtyControls.get(amountInput) || { hasInteracted: true, hasBlurred: true };
    st.hasInteracted = true;
    st.hasBlurred = true;
    dirtyControls.set(amountInput, st);
    syncFieldAria(amountInput);
    amountInput.focus();
    return;
  }

  receiptMerchant.textContent = merchantNameDisplay.textContent;
  receiptAmount.textContent = `₹${amountInput.value.trim()}`;
  receiptDescription.textContent = descriptionInput.value.trim() || '—';
  receiptDialog.showModal();
});

receiptDialog.addEventListener('close', () => {
  const action = receiptDialog.returnValue;
  receiptDialog.returnValue = '';
  if (action === 'rescan') {
    amountInput.value = '';
    descriptionInput.value = '';
    transcriptPill.hidden = true;
    resizeAmountInput();
    resizeNoteInput();
    updatePayButtonLabel();
    navigateToScreen('scanner', 'backward');
  }
});

if (!('closedBy' in HTMLDialogElement.prototype)) {
  const isOutside = (e, dialog) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', (e) => {
      pressedOutside = isOutside(e, dialog);
    });
    dialog.addEventListener('pointerup', (e) => {
      if (pressedOutside && isOutside(e, dialog)) dialog.close();
    });
  }
}

resizeAmountInput();
resizeNoteInput();
updatePayButtonLabel();
startScannerCamera();
