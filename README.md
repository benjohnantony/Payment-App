# Scan & Voice Pay — Minimal Mobile Prototype

> **Disclaimer:** UI prototype only. **No real Google Pay integration, no UPI connection, and no real payments occur.**

## Screens

1. **Page 1 — Live Camera QR Scanner**
   - Automatically opens the rear camera and scans real QR codes (including standard `upi://pay?...` merchant QRs) using `BarcodeDetector` with a local `jsQR` fallback.
   - Includes a **Tap for Demo QR** fallback button when camera access is unavailable or on desktop.

2. **Page 2 — Google Pay-style Input + Extra Mic**
   - Clean merchant header, centered amount (`₹`) field, pill `"Add a note"` field, and a prominent **Mic** button.
   - Uses Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`) where supported, or falls back to a simulated listening animation.
   - Includes quick demo voice chips for `"Pay 100 rupees for biscuits"` and `"pay 10 for biscut and 30 for milk"`.

## Local Tests

```powershell
node --test parser.test.mjs
```
