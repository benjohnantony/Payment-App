# Scan & Voice Pay — Free Mobile Web Prototype

> **Disclaimer:** UI prototype only. **No real Google Pay integration, no UPI connection, and no real payments occur.**

## Features

1. **Screen 1 — Google Pay-inspired QR Scanner**
   - 4-color viewfinder brackets, animated scan laser (respecting `prefers-reduced-motion`), torch simulation, and optional local camera preview.
   - Tap the QR target, **Simulate QR Scan**, or any sample merchant preset to trigger scan confirmation and smoothly transition to Screen 2.

2. **Screen 2 — Payment Page with Voice Auto-Fill**
   - Displays scanned **Merchant Name** + demo handle, **Amount** field (`₹`), **Description** field, and a prominent **Mic** button.
   - Uses the browser's **Web Speech API** (`SpeechRecognition` / `webkitSpeechRecognition`) when available, and seamlessly falls back to a **simulated listening animation** with live word-by-word transcript streaming.
   - Built-in one-tap demo chips for:
     - `Pay 100 rupees for biscuits` → Amount: `100`, Description: `Biscuits`
     - `pay 10 for biscut and 30 for milk` → Amount: `40`, Description: `Biscut (₹10), Milk (₹30)`
   - Includes a custom phrase tester and a simulated receipt modal dialog.

## Running Locally

Because ES modules (`<script type="module">`) require HTTP(S) rather than `file://`, serve the folder with any free local static server (Node or Python):

```powershell
npx serve .
# or
python -m http.server 8080
```

Then open `http://localhost:8080` in Chrome, Edge, or any mobile browser.

## Running Parser Tests

```powershell
node --test parser.test.mjs
```
