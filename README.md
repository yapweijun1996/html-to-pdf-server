# html-to-pdf-server

Node.js HTTP server — converts HTML to PDF using **Puppeteer (Chromium)**.
Runs on **port 7100**. Works on Windows, Linux, and macOS.

---

## Quick Start

```bash
cd html-to-pdf-server
npm install
node server.js
```

Open **http://localhost:7100/test** to verify the server is running and test PDF generation.

---

## API

### `POST /html-to-pdf`

**Request** (JSON body):

| Field | Type | Required | Default | Description |
|---|---|---|---|---|
| `html` | string | ✅ | — | Full HTML string to convert |
| `orientation` | string | | `"portrait"` | `"portrait"` or `"landscape"` |
| `filename` | string | | `"document.pdf"` | PDF filename for download |
| `baseUrl` | string | | `""` | Base URL to resolve relative image/CSS paths |

**Response:** `application/pdf` (raw PDF bytes)

**Example (curl):**
```bash
curl -X POST http://localhost:7100/html-to-pdf \
  -H "Content-Type: application/json" \
  -d '{"html":"<html><body><h1>Hello</h1></body></html>","orientation":"portrait","filename":"test.pdf"}' \
  -o test.pdf
```

---

## Platform Setup

### Windows

No extra steps needed. Puppeteer downloads Chromium automatically via `npm install`.

```bash
npm install
node server.js
```

**Run as background service (optional):**
```bash
npm install -g pm2
pm2 start server.js --name html-to-pdf
pm2 startup
pm2 save
```

---

### Linux (Ubuntu / Debian)

Install Chromium system dependencies **before** `npm install`:

```bash
sudo apt update && sudo apt install -y \
  ca-certificates fonts-liberation \
  libappindicator3-1 libasound2 libatk-bridge2.0-0 \
  libatk1.0-0 libc6 libcairo2 libcups2 libdbus-1-3 \
  libexpat1 libfontconfig1 libgbm1 libgcc1 \
  libglib2.0-0 libgtk-3-0 libnspr4 libnss3 \
  libpango-1.0-0 libpangocairo-1.0-0 libstdc++6 \
  libx11-6 libx11-xcb1 libxcb1 libxcomposite1 \
  libxcursor1 libxdamage1 libxext6 libxfixes3 \
  libxi6 libxrandr2 libxrender1 libxss1 libxtst6 \
  lsb-release wget xdg-utils
```

Then:
```bash
npm install
node server.js
```

**Run as background service:**
```bash
npm install -g pm2
pm2 start server.js --name html-to-pdf
pm2 startup        # follow the printed command to enable auto-start
pm2 save
```

---

### macOS

No extra steps needed. Puppeteer downloads Chromium automatically via `npm install`.

```bash
npm install
node server.js
```

**Run as background service (optional):**
```bash
npm install -g pm2
pm2 start server.js --name html-to-pdf
pm2 startup
pm2 save
```

---

## Public Access (Cloudflare Tunnel) ← Preferred

When the Node.js server needs to be reachable from external users,
use **Cloudflare Tunnel** to expose `localhost:7100` — free, no port-forwarding needed.

```bash
# Install cloudflared (Windows)
winget install Cloudflare.cloudflared

# Install cloudflared (Linux)
curl -L https://pkg.cloudflare.com/cloudflare-main.gpg | sudo tee /usr/share/keyrings/cloudflare-archive-keyring.gpg >/dev/null
echo "deb [signed-by=/usr/share/keyrings/cloudflare-archive-keyring.gpg] https://pkg.cloudflare.com/cloudflared $(lsb_release -cs) main" | sudo tee /etc/apt/sources.list.d/cloudflared.list
sudo apt update && sudo apt install cloudflared

# Start a tunnel (gives you a free HTTPS public URL)
cloudflared tunnel --url http://localhost:7100
```

Output example:
```
https://abc-def-xyz.trycloudflare.com  ──► localhost:7100
```

Then update the fetch URL in `inc_print_features_nodejs_pdf.cfm`:
```javascript
// Change:  'http://localhost:7100/html-to-pdf'
// To:      'https://abc-def-xyz.trycloudflare.com/html-to-pdf'
```

> **Note:** The random URL changes on every restart.
> For a **fixed subdomain** (e.g. `mypdf.mycompany.com`), register a free Cloudflare account
> and use a named tunnel — still free.

---

## Integration with Globe3 ColdFusion

The browser-side code in `inc_print_features_nodejs_pdf.cfm`:

1. Clones the current page DOM
2. Converts images to base64 (so Puppeteer doesn't need to re-fetch from CF server)
3. Removes `<script>` tags and UI elements (loader overlay, button bar)
4. POSTs the clean HTML to `http://localhost:7100/html-to-pdf`
5. Downloads the returned PDF blob

**Controlled by:** `vle_temp_exp_to_pdf_nodejs_yn = "y"` in the CFM view file.

---

## Files

| File | Description |
|---|---|
| `server.js` | Main server — HTTP listener + Puppeteer PDF logic |
| `package.json` | npm config, Puppeteer dependency |
| `README.md` | This file |

---

## Troubleshooting

| Problem | Solution |
|---|---|
| `EADDRINUSE: port 7100` | Another process is using port 7100. Kill it or change `PORT` in `server.js` |
| Chromium won't launch on Linux | Run the `apt install` command above to install dependencies |
| Images missing in PDF | Images are converted to base64 in the browser — check browser console for canvas errors |
| `Cannot reach PDF server` alert | Make sure `node server.js` is running and accessible on port 7100 |
| PDF generation timeout | Large pages may take >30s — the browser `fetch()` will wait; no action needed |
