import { parseVoicePaymentText } from './parser.js';

const DEFAULT_MERCHANT = {
  name: 'Sharma Kirana & General Store',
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

const torchBtn = document.getElementById('torch-btn');
const cameraToggleBtn = document.getElementById('camera-toggle-btn');
const cameraBtnLabel = document.getElementById('camera-btn-label');
const cameraFeed = document.getElementById('camera-feed');
const cameraStatus = document.getElementById('camera-status');
const qrScanTarget = document.getElementById('qr-scan-target');
const primaryScanBtn = document.getElementById('primary-scan-btn');
const merchantPresetBtns = document.querySelectorAll('.merchant-preset-btn');

const backToScannerBtn = document.getElementById('back-to-scanner-btn');
const merchantAvatar = document.getElementById('merchant-avatar');
const merchantNameInput = document.getElementById('merchant-name');
const merchantHandleEl = document.getElementById('merchant-handle');

const paymentForm = document.getElementById('payment-form');
const amountFieldGroup = document.getElementById('amount-field-group');
const descriptionFieldGroup = document.getElementById('description-field-group');
const amountInput = document.getElementById('amount-input');
const descriptionInput = document.getElementById('description-input');
const parsedBreakdown = document.getElementById('parsed-breakdown');
const parsedItemsList = document.getElementById('parsed-items-list');
const paySubmitBtn = document.getElementById('pay-submit-btn');

const speechCapabilityBadge = document.getElementById('speech-capability-badge');
const simulateToggleBtn = document.getElementById('simulate-toggle-btn');
const micPulseContainer = document.getElementById('mic-pulse-container');
const micBtn = document.getElementById('mic-btn');
const listeningWaves = document.getElementById('listening-waves');
const micStatusText = document.getElementById('mic-status-text');
const transcriptBox = document.getElementById('transcript-box');
const transcriptTag = document.getElementById('transcript-tag');
const transcriptText = document.getElementById('transcript-text');
const demoPhraseChips = document.querySelectorAll('.demo-phrase-chip');
const customPhraseInput = document.getElementById('custom-phrase-input');
const parseCustomBtn = document.getElementById('parse-custom-btn');

const receiptDialog = document.getElementById('receipt-dialog');
const receiptMerchant = document.getElementById('receipt-merchant');
const receiptAmount = document.getElementById('receipt-amount');
const receiptDescription = document.getElementById('receipt-description');
const aboutDialog = document.getElementById('about-dialog');
const openAboutBtn = document.getElementById('open-about-btn');

function announce(message) {
  liveAnnouncer.textContent = '';
  window.setTimeout(() => {
    liveAnnouncer.textContent = message;
  }, 40);
}

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/* ==========================================================================
   Directional View Transition Navigation
   ========================================================================== */

function navigateToScreen(targetScreen, direction) {
  if (state.currentScreen === targetScreen) return;

  const updateDOM = () => {
    const showPayment = targetScreen === 'payment';
    screenScanner.hidden = showPayment;
    screenPayment.hidden = !showPayment;
    state.currentScreen = targetScreen;

    if (showPayment) {
      paymentHeading.focus({ preventScroll: true });
    } else {
      stopAllListening();
      scannerHeading.focus({ preventScroll: true });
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
    // Fallback for browsers with startViewTransition(cb) but without types option
    document.startViewTransition(updateDOM);
  }
}

/* ==========================================================================
   Screen 1: QR Scanner & Optional Local Camera
   ========================================================================== */

function applyMerchant(merchant) {
  state.merchant = { ...merchant };
  merchantAvatar.textContent = merchant.initials;
  merchantNameInput.value = merchant.name;
  merchantHandleEl.textContent = merchant.handle;
}

function stopCamera() {
  if (!state.cameraStream) return;
  for (const track of state.cameraStream.getTracks()) {
    track.stop();
  }
  state.cameraStream = null;
  cameraFeed.srcObject = null;
  cameraFeed.hidden = true;
  cameraToggleBtn.setAttribute('aria-pressed', 'false');
  cameraBtnLabel.textContent = 'Camera';
}

async function toggleCamera() {
  if (state.cameraStream) {
    stopCamera();
    cameraStatus.textContent = 'Camera preview stopped.';
    return;
  }

  if (!navigator.mediaDevices?.getUserMedia) {
    cameraStatus.textContent = 'Live camera API unavailable in this browser. Tap the QR to simulate scanning.';
    return;
  }

  try {
    cameraStatus.textContent = 'Requesting camera permission…';
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'environment' },
      audio: false,
    });
    state.cameraStream = stream;
    cameraFeed.srcObject = stream;
    cameraFeed.hidden = false;
    cameraToggleBtn.setAttribute('aria-pressed', 'true');
    cameraBtnLabel.textContent = 'Stop Cam';
    cameraStatus.textContent = 'Camera active (demo preview). Tap the viewfinder to simulate a QR scan.';
  } catch {
    cameraStatus.textContent = 'Camera permission denied or unavailable. Tap the QR code to simulate scanning.';
  }
}

function triggerQrScan(merchant = state.merchant) {
  applyMerchant(merchant);
  qrScanTarget.classList.add('is-scanned');
  announce(`Scanned QR code for ${merchant.name}. Opening payment screen.`);

  const delay = prefersReducedMotion() ? 100 : 340;
  window.setTimeout(() => {
    stopCamera();
    qrScanTarget.classList.remove('is-scanned');
    navigateToScreen('payment', 'forward');
  }, delay);
}

torchBtn.addEventListener('click', () => {
  const next = torchBtn.getAttribute('aria-pressed') !== 'true';
  torchBtn.setAttribute('aria-pressed', String(next));
  screenScanner.classList.toggle('torch-on', next);
  announce(next ? 'Torch simulation on' : 'Torch simulation off');
});

cameraToggleBtn.addEventListener('click', toggleCamera);

qrScanTarget.addEventListener('click', () => triggerQrScan(DEFAULT_MERCHANT));
primaryScanBtn.addEventListener('click', () => triggerQrScan(DEFAULT_MERCHANT));

merchantPresetBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    triggerQrScan({
      name: btn.dataset.merchantName || DEFAULT_MERCHANT.name,
      handle: btn.dataset.merchantHandle || DEFAULT_MERCHANT.handle,
      initials: btn.dataset.merchantInitials || DEFAULT_MERCHANT.initials,
    });
  });
});

backToScannerBtn.addEventListener('click', () => {
  navigateToScreen('scanner', 'backward');
});

/* ==========================================================================
   Screen 2: Form Validation (:user-invalid + ARIA Sync) & Pay CTA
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
    amountInput.setCustomValidity('Please enter an amount greater than 0.');
    return;
  }
  const num = Number.parseFloat(raw);
  if (!/^\d+(\.\d{1,2})?$/.test(raw) || !Number.isFinite(num) || num <= 0) {
    amountInput.setCustomValidity('Enter a valid positive amount (e.g. 100 or 40).');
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
    if (!supportsUserInvalid) {
      el.classList.add('user-invalid-fallback');
      el.classList.remove('user-valid-fallback');
    }
    linkError(el, true);
    flaggedControls.add(el);
  } else if (flaggedControls.has(el) || el.getAttribute('aria-invalid') !== 'true') {
    el.setAttribute('aria-invalid', 'false');
    if (!supportsUserInvalid) {
      el.classList.remove('user-invalid-fallback');
      if (dirtyControls.get(el)?.hasBlurred && el.validity.valid) {
        el.classList.add('user-valid-fallback');
      }
    }
    linkError(el, false);
    flaggedControls.delete(el);
  }
}

function updatePayButtonLabel() {
  validateAmountField();
  const val = amountInput.value.trim();
  if (val && amountInput.validity.valid) {
    paySubmitBtn.textContent = `Simulate Pay ₹${val}`;
  } else {
    paySubmitBtn.textContent = 'Simulate Demo Payment';
  }
}

amountInput.setAttribute('aria-invalid', 'false');

amountInput.addEventListener('input', () => {
  const stateObj = dirtyControls.get(amountInput) || { hasInteracted: false, hasBlurred: false };
  stateObj.hasInteracted = true;
  dirtyControls.set(amountInput, stateObj);
  syncFieldAria(amountInput);
  updatePayButtonLabel();
});

amountInput.addEventListener('blur', () => {
  const stateObj = dirtyControls.get(amountInput) || { hasInteracted: false, hasBlurred: false };
  stateObj.hasBlurred = true;
  dirtyControls.set(amountInput, stateObj);
  syncFieldAria(amountInput);
});

/* ==========================================================================
   Screen 2: Voice Recognition + Simulated Listening Animation & Auto-Fill
   ========================================================================== */

function clearSimTimers() {
  while (state.simTimerIds.length > 0) {
    window.clearTimeout(state.simTimerIds.pop());
  }
}

function setListeningVisual(active, statusMessage) {
  state.isListening = active;
  micBtn.setAttribute('aria-pressed', String(active));
  micPulseContainer.classList.toggle('is-listening', active);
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
      // Ignore abort errors when recognition already ended
    }
    state.recognition = null;
  }
  setListeningVisual(false, 'Tap the mic and say e.g. “Pay 100 rupees for biscuits”');
}

function flashAutofilledFields() {
  amountFieldGroup.classList.add('is-autofilled');
  descriptionFieldGroup.classList.add('is-autofilled');
  const id = window.setTimeout(() => {
    amountFieldGroup.classList.remove('is-autofilled');
    descriptionFieldGroup.classList.remove('is-autofilled');
  }, 1100);
  state.simTimerIds.push(id);
}

function applyParsedVoiceResult(rawPhrase, sourceLabel = 'Heard') {
  const parsed = parseVoicePaymentText(rawPhrase);
  transcriptBox.hidden = false;
  transcriptTag.textContent = sourceLabel;
  transcriptText.textContent = `“${rawPhrase}”`;

  if (parsed.formattedAmount) {
    amountInput.value = parsed.formattedAmount;
    const st = dirtyControls.get(amountInput) || { hasInteracted: true, hasBlurred: true };
    st.hasInteracted = true;
    st.hasBlurred = true;
    dirtyControls.set(amountInput, st);
    syncFieldAria(amountInput);
    updatePayButtonLabel();
  }

  if (parsed.description) {
    descriptionInput.value = parsed.description;
  }

  if (parsed.items.length > 1) {
    parsedItemsList.innerHTML = '';
    for (const item of parsed.items) {
      const li = document.createElement('li');
      li.textContent = `${item.label}: ₹${item.amount}`;
      parsedItemsList.appendChild(li);
    }
    parsedBreakdown.hidden = false;
  } else {
    parsedBreakdown.hidden = true;
    parsedItemsList.innerHTML = '';
  }

  if (parsed.formattedAmount) {
    flashAutofilledFields();
    const descMsg = parsed.description ? ` for ${parsed.description}` : '';
    micStatusText.textContent = `Auto-filled ₹${parsed.formattedAmount}${descMsg}`;
    announce(`Auto-filled amount ${parsed.formattedAmount} rupees${descMsg}.`);
  } else {
    micStatusText.textContent = 'Could not detect an amount. Try saying “Pay 100 rupees for biscuits”.';
    announce('Could not detect an amount from that phrase.');
  }
}

function runSimulatedListening(phrase) {
  stopAllListening();
  const targetPhrase =
    phrase || DEMO_PHRASES[state.demoCycleIndex++ % DEMO_PHRASES.length];

  setListeningVisual(true, 'Listening (simulated)… speak or watch live parse');
  transcriptBox.hidden = false;
  transcriptTag.textContent = 'Simulated';
  transcriptText.textContent = '…';
  announce('Simulated listening started.');

  const words = targetPhrase.split(/\s+/);
  const stepMs = prefersReducedMotion() ? 45 : 160;

  words.forEach((_, idx) => {
    const tId = window.setTimeout(() => {
      transcriptText.textContent = `“${words.slice(0, idx + 1).join(' ')}”`;
    }, stepMs * (idx + 1));
    state.simTimerIds.push(tId);
  });

  const finishId = window.setTimeout(() => {
    setListeningVisual(false);
    applyParsedVoiceResult(targetPhrase, 'Simulated');
  }, stepMs * (words.length + 1) + 120);
  state.simTimerIds.push(finishId);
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

  setListeningVisual(true, 'Listening… say “Pay 100 rupees for biscuits”');
  transcriptBox.hidden = false;
  transcriptTag.textContent = 'Listening';
  transcriptText.textContent = 'Waiting for speech…';

  recognition.onresult = (event) => {
    let interim = '';
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const result = event.results[i];
      if (result.isFinal) {
        finalTranscript += `${result[0].transcript} `;
      } else {
        interim += result[0].transcript;
      }
    }
    const current = (finalTranscript || interim).trim();
    if (current) {
      transcriptText.textContent = `“${current}”`;
    }
  };

  recognition.onerror = () => {
    state.recognition = null;
    // Seamless fallback to simulated listening animation when mic is unavailable/blocked
    runSimulatedListening();
  };

  recognition.onend = () => {
    state.recognition = null;
    if (!state.isListening) return;
    setListeningVisual(false);
    const spoken = finalTranscript.trim();
    if (spoken) {
      applyParsedVoiceResult(spoken, 'Heard');
    } else {
      // If user ended without audio detected, run a helpful simulated demo
      runSimulatedListening();
    }
  };

  try {
    recognition.start();
  } catch {
    runSimulatedListening();
  }
}

function initSpeechCapabilityUI() {
  if (SpeechRecognitionCtor) {
    speechCapabilityBadge.textContent = 'Speech recognition ready • Falls back to simulation';
    simulateToggleBtn.hidden = false;
  } else {
    speechCapabilityBadge.textContent = 'Speech API unavailable here • Simulated listening ready';
    simulateToggleBtn.hidden = true;
  }
}

micBtn.addEventListener('click', () => {
  if (state.isListening) {
    stopAllListening();
    return;
  }
  if (SpeechRecognitionCtor) {
    startLiveSpeechRecognition();
  } else {
    runSimulatedListening();
  }
});

simulateToggleBtn.addEventListener('click', () => {
  runSimulatedListening();
});

demoPhraseChips.forEach((chip) => {
  chip.addEventListener('click', () => {
    const phrase = chip.dataset.phrase;
    if (phrase) runSimulatedListening(phrase);
  });
});

parseCustomBtn.addEventListener('click', () => {
  const phrase = customPhraseInput.value.trim();
  if (!phrase) {
    customPhraseInput.focus();
    return;
  }
  runSimulatedListening(phrase);
});

customPhraseInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.isComposing) {
    e.preventDefault();
    parseCustomBtn.click();
  }
});

/* ==========================================================================
   Form Submission & Native <dialog> Modals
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

  receiptMerchant.textContent = merchantNameInput.value;
  receiptAmount.textContent = `₹${amountInput.value.trim()}`;
  receiptDescription.textContent = descriptionInput.value.trim() || 'No description added';
  receiptDialog.showModal();
});

receiptDialog.addEventListener('close', () => {
  const action = receiptDialog.returnValue;
  receiptDialog.returnValue = '';
  if (action === 'rescan') {
    amountInput.value = '';
    descriptionInput.value = '';
    parsedBreakdown.hidden = true;
    transcriptBox.hidden = true;
    updatePayButtonLabel();
    navigateToScreen('scanner', 'backward');
  }
});

openAboutBtn.addEventListener('click', () => {
  aboutDialog.showModal();
});

// Fallback for browsers without <dialog closedby="any">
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

initSpeechCapabilityUI();
updatePayButtonLabel();
