/**
 * AcmoOCR — Zero-Dependency Local Server
 * Runs locally on Node.js without needing any npm install!
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const PORT = process.env.PORT || 5000;

// -------------------------------------------------------------
// EasyOCR Python Worker Manager
// -------------------------------------------------------------
let pythonWorker = null;
let pythonWorkerReady = false;
let pythonWorkerError = null;
const pendingRequests = new Map();
let requestIdCounter = 0;

function getPythonExecutable() {
  if (process.env.PYTHON_PATH && fs.existsSync(process.env.PYTHON_PATH)) {
    return process.env.PYTHON_PATH;
  }
  const candidates = [
    path.join(__dirname, '.venv', 'Scripts', 'python.exe'),
    path.join(__dirname, '.venv', 'bin', 'python'),
    path.join(__dirname, 'venv', 'Scripts', 'python.exe'),
    path.join(__dirname, 'venv', 'bin', 'python'),
    path.join(process.env.LOCALAPPDATA || '', 'AcmoOCR', '.venv', 'Scripts', 'python.exe')
  ];

  for (const cand of candidates) {
    if (cand && fs.existsSync(cand)) {
      return cand;
    }
  }

  return 'python';
}

function startEasyOcrWorker() {
  if (pythonWorker) return;
  const pythonCmd = getPythonExecutable();
  try {
    pythonWorker = spawn(pythonCmd, ['easyocr_worker.py'], {
      cwd: __dirname,
      stdio: ['pipe', 'pipe', 'pipe'],
      env: {
        ...process.env,
        PYTHONIOENCODING: 'utf-8',
        PYTHONUTF8: '1'
      }
    });

    let buffer = '';

    pythonWorker.stdout.on('data', data => {
      buffer += data.toString('utf-8');
      const lines = buffer.split('\n');
      buffer = lines.pop();

      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          const msg = JSON.parse(line);
          if (msg.status === 'ready') {
            pythonWorkerReady = true;
            pythonWorkerError = null;
            console.log(`🔥 EasyOCR engine ready (EasyOCR v${msg.version || '1.7.2'}) [${pythonCmd}]`);
          } else if (msg.status === 'error') {
            pythonWorkerReady = false;
            pythonWorkerError = msg.error;
            console.warn(`⚠️ EasyOCR initialization failed: ${msg.error}`);
          } else if (msg.id && pendingRequests.has(msg.id)) {
            const { resolve, timer } = pendingRequests.get(msg.id);
            clearTimeout(timer);
            pendingRequests.delete(msg.id);
            resolve(msg);
          }
        } catch (e) {
          console.error('[EasyOCR Parse Error]', e.message);
        }
      }
    });

    pythonWorker.stderr.on('data', data => {
      const errStr = data.toString('utf-8');
      if (!errStr.includes('UserWarning') && !errStr.includes('pin_memory')) {
        console.warn('[EasyOCR Python Log]', errStr.trim());
      }
    });

    pythonWorker.on('exit', code => {
      console.warn(`EasyOCR worker exited (exit code ${code})`);
      pythonWorkerReady = false;
      pythonWorker = null;
    });

    pythonWorker.on('error', err => {
      console.warn('Failed to start EasyOCR Python worker:', err.message);
      pythonWorkerReady = false;
      pythonWorkerError = err.message;
      pythonWorker = null;
    });
  } catch (err) {
    console.warn('EasyOCR initialization error:', err.message);
    pythonWorkerError = err.message;
  }
}

function callEasyOcr(payload) {
  return new Promise((resolve, reject) => {
    if (!pythonWorker) {
      startEasyOcrWorker();
    }
    if (pythonWorkerError && !pythonWorkerReady) {
      return reject(new Error(`EasyOCR engine is not ready: ${pythonWorkerError}`));
    }
    const id = 'req_' + (++requestIdCounter) + '_' + Date.now();
    const timer = setTimeout(() => {
      if (pendingRequests.has(id)) {
        pendingRequests.delete(id);
        reject(new Error('EasyOCR processing timed out (60s)'));
      }
    }, 60000);

    pendingRequests.set(id, { resolve, reject, timer });

    try {
      const line = JSON.stringify({ id, action: 'ocr', ...payload }) + '\n';
      pythonWorker.stdin.write(line);
    } catch (err) {
      clearTimeout(timer);
      pendingRequests.delete(id);
      reject(err);
    }
  });
}

process.on('SIGINT', () => {
  if (pythonWorker) {
    try { pythonWorker.kill(); } catch (e) {}
  }
  process.exit(0);
});
process.on('exit', () => {
  if (pythonWorker) {
    try { pythonWorker.kill(); } catch (e) {}
  }
});

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

const BLOCKED_STATIC_FILES = new Set([
  'server.js',
  'easyocr_worker.py',
  '.gitignore',
  'start-acmoocr.bat',
  'build-installer.bat',
  'acmoocr.exe',
  'acmoocr-setup.exe'
]);

const server = http.createServer(async (req, res) => {
  // Enable CORS for all local requests
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, DELETE');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost:5000'}`);
  const pathname = parsedUrl.pathname;

  // 1. EasyOCR Status Endpoint
  if (pathname === '/api/easyocr/status') {
    if (!pythonWorker) {
      startEasyOcrWorker();
    }
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({
      available: pythonWorkerReady,
      ready: pythonWorkerReady,
      error: pythonWorkerError
    }));
    return;
  }

  // 2. EasyOCR Processing Endpoint
  if (pathname === '/api/easyocr' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 50 * 1024 * 1024) {
        res.writeHead(413, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Image size is too large (Max 50MB)' }));
        req.destroy();
      }
    });

    req.on('end', async () => {
      try {
        const payload = JSON.parse(body);
        if (!payload.image) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'No image data provided' }));
          return;
        }

        const result = await callEasyOcr(payload);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(result));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ success: false, error: err.message || 'EasyOCR processing failed' }));
      }
    });
    return;
  }

  // 4. Static File Serving
  if (pathname === '/favicon.ico') {
    const icoPath = path.join(__dirname, 'app.ico');
    if (fs.existsSync(icoPath)) {
      res.writeHead(200, { 'Content-Type': 'image/x-icon', 'Cache-Control': 'no-store' });
      fs.createReadStream(icoPath).pipe(res);
    } else {
      res.writeHead(204);
      res.end();
    }
    return;
  }

  const relPath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const lowerRel = relPath.toLowerCase();
  if (
    relPath.includes('..') ||
    lowerRel.startsWith('.git') ||
    lowerRel.startsWith('.venv') ||
    lowerRel.startsWith('build_installer') ||
    BLOCKED_STATIC_FILES.has(lowerRel)
  ) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('403 Forbidden');
    return;
  }

  let filePath = path.join(__dirname, relPath);
  const ext = path.extname(filePath).toLowerCase();

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found');
      return;
    }

    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': 'no-store, no-cache, must-revalidate'
    });
    fs.createReadStream(filePath).pipe(res);
  });
});

server.on('error', err => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\n⚠️ Port ${PORT} is already in use (EADDRINUSE)!`);
    console.error(`👉 You can open http://localhost:${PORT} directly.`);
    console.error(`Or close the previous terminal/instance and try again.\n`);
    process.exit(1);
  } else {
    console.error('[Server Error]', err);
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`===================================================`);
  console.log(`🚀 AcmoOCR Server started: http://localhost:${PORT}`);
  console.log(`🔥 Initializing EasyOCR deep-learning engine...`);
  console.log(`===================================================`);
  startEasyOcrWorker();
});
