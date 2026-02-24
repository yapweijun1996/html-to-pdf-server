/**
 * html-to-pdf-server/server.js
 * Port: 7100
 *
 * POST /html-to-pdf
 * Body (JSON):
 *   {
 *     html:        "<full html string>",
 *     orientation: "portrait" | "landscape",   (default: "portrait")
 *     filename:    "myfile.pdf",               (default: "document.pdf")
 *     baseUrl:     "http://host/path/"         (optional — resolves relative img/css URLs)
 *   }
 *
 * Response: application/pdf  (raw PDF bytes)
 *
 * GET /test
 *   Returns a simple HTML test page to verify the server is alive.
 */

const http = require('http');
const puppeteer = require('puppeteer');

const PORT = 7100;

// ── Collect raw POST body ────────────────────────────────────────────────────
function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', chunk => chunks.push(chunk));
    req.on('end',  () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

// ── CORS headers (allow any origin for local dev) ───────────────────────────
function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin',  '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

// ── Inject <base href> so Puppeteer resolves relative asset URLs ─────────────
function injectBaseUrl(html, baseUrl) {
  if (!baseUrl) return html;
  // Already has a <base> tag — don't add another
  if (/<base\b/i.test(html)) return html;
  // Insert right after <head> (case-insensitive)
  if (/<head\b/i.test(html)) {
    return html.replace(/<head\b([^>]*)>/i, (m) => `${m}<base href="${baseUrl}">`);
  }
  // Fallback: prepend to whatever we have
  return `<base href="${baseUrl}">` + html;
}

// ── Simple test page ─────────────────────────────────────────────────────────
const TEST_PAGE = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>HTML-to-PDF Server — Test</title>
<style>
  body { font-family: Arial, sans-serif; max-width: 640px; margin: 40px auto; padding: 0 20px; }
  h1   { color: #333; }
  pre  { background: #f5f5f5; padding: 12px; border-radius: 4px; overflow-x: auto; }
  button { padding: 10px 20px; background: #2563eb; color: #fff;
           border: none; border-radius: 4px; cursor: pointer; font-size: 14px; }
  button:hover { background: #1d4ed8; }
  #status { margin-top: 12px; color: #555; }
</style>
</head>
<body>
<h1>HTML-to-PDF Server is running ✓</h1>
<p>Port: <strong>7100</strong></p>

<h2>Quick Test</h2>
<p>Click the button to send a sample HTML document and download the resulting PDF.</p>
<button onclick="testPdf()">Generate Test PDF</button>
<div id="status"></div>

<h2>API</h2>
<pre>POST http://localhost:7100/html-to-pdf
Content-Type: application/json

{
  "html":        "&lt;html&gt;...&lt;/html&gt;",
  "orientation": "portrait",   // or "landscape"
  "filename":    "output.pdf"  // used in Content-Disposition header
}</pre>

<script>
async function testPdf() {
  const status = document.getElementById('status');
  status.textContent = 'Generating PDF…';
  const sampleHtml = \`<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <style>
    body { font-family: Arial, sans-serif; margin: 40px; }
    h1   { color: #2563eb; }
    table { border-collapse: collapse; width: 100%; margin-top: 20px; }
    th, td { border: 1px solid #ccc; padding: 8px 12px; text-align: left; }
    th { background: #f0f4ff; }
  </style>
</head>
<body>
  <h1>Test Invoice</h1>
  <p>Date: \${new Date().toLocaleDateString()}</p>
  <table>
    <tr><th>Item</th><th>Qty</th><th>Price</th></tr>
    <tr><td>Widget A</td><td>2</td><td>$10.00</td></tr>
    <tr><td>Widget B</td><td>5</td><td>$25.00</td></tr>
    <tr><td><strong>Total</strong></td><td></td><td><strong>$35.00</strong></td></tr>
  </table>
</body>
</html>\`;

  try {
    const resp = await fetch('http://localhost:7100/html-to-pdf', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ html: sampleHtml, orientation: 'portrait', filename: 'test.pdf' })
    });
    if (!resp.ok) {
      const err = await resp.text();
      status.textContent = 'Error: ' + err;
      return;
    }
    const blob = await resp.blob();
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href     = url;
    a.download = 'test.pdf';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    status.textContent = 'PDF downloaded successfully!';
  } catch (err) {
    status.textContent = 'Fetch error: ' + err.message;
  }
}
</script>
</body>
</html>`;

// ── Main server ───────────────────────────────────────────────────────────────
const server = http.createServer(async (req, res) => {
  setCors(res);

  // Pre-flight CORS
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  // GET /test  — serve the test page
  if (req.method === 'GET' && req.url === '/test') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(TEST_PAGE);
    return;
  }

  // GET /  — same as /test
  if (req.method === 'GET' && (req.url === '/' || req.url === '')) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(TEST_PAGE);
    return;
  }

  // POST /html-to-pdf
  if (req.method === 'POST' && req.url === '/html-to-pdf') {
    let body;
    try {
      const raw = await readBody(req);
      body = JSON.parse(raw);
    } catch (e) {
      res.writeHead(400, { 'Content-Type': 'text/plain' });
      res.end('Bad Request: body must be valid JSON');
      return;
    }

    const { html, orientation = 'portrait', filename = 'document.pdf', baseUrl = '' } = body;

    if (!html || typeof html !== 'string') {
      res.writeHead(400, { 'Content-Type': 'text/plain' });
      res.end('Bad Request: "html" field is required and must be a string');
      return;
    }

    console.log(`[${new Date().toISOString()}] /html-to-pdf  orientation=${orientation}  filename=${filename}  baseUrl=${baseUrl}  html.length=${html.length}`);

    // Inject <base href> so Puppeteer resolves relative images/CSS/fonts
    const htmlWithBase = injectBaseUrl(html, baseUrl);

    let browser;
    try {
      browser = await puppeteer.launch({
        headless: true,
        args: [
          '--no-sandbox',              // required on Linux (non-root)
          '--disable-setuid-sandbox',  // required on Linux
          '--disable-dev-shm-usage',   // prevents crashes on Linux low-memory / Docker
          '--disable-gpu'              // not needed in headless; avoids GPU issues on servers
        ]
      });

      const page = await browser.newPage();

      // Set content and wait for all network activity + fonts to settle
      await page.setContent(htmlWithBase, { waitUntil: 'networkidle0' });

      const pdfBuffer = await page.pdf({
        format: 'A4',
        landscape: orientation === 'landscape',
        printBackground: true,
        margin: { top: '0mm', right: '0mm', bottom: '0mm', left: '0mm' }
      });

      await browser.close();

      // Safe filename — strip path separators
      const safeFilename = filename.replace(/[/\\]/g, '_');

      res.writeHead(200, {
        'Content-Type':        'application/pdf',
        'Content-Disposition': `attachment; filename="${safeFilename}"`,
        'Content-Length':      pdfBuffer.length
      });
      res.end(pdfBuffer);

      console.log(`[${new Date().toISOString()}] PDF sent  bytes=${pdfBuffer.length}`);
    } catch (err) {
      if (browser) await browser.close().catch(() => {});
      console.error(`[${new Date().toISOString()}] PDF generation error:`, err);
      res.writeHead(500, { 'Content-Type': 'text/plain' });
      res.end('Internal Server Error: ' + err.message);
    }
    return;
  }

  // 404 for everything else
  res.writeHead(404, { 'Content-Type': 'text/plain' });
  res.end('Not Found');
});

server.listen(PORT, () => {
  console.log(`html-to-pdf-server running on http://localhost:${PORT}`);
  console.log(`  Test page : http://localhost:${PORT}/test`);
  console.log(`  Endpoint  : POST http://localhost:${PORT}/html-to-pdf`);
});
