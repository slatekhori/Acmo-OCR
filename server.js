/**
 * AcmoOCR — Zero-Dependency Local Server & Ollama Proxy
 * Runs locally on Node.js without needing any npm install!
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const PORT = process.env.PORT || 5000;
const OLLAMA_HOST = process.env.OLLAMA_HOST || '127.0.0.1';
const OLLAMA_PORT = process.env.OLLAMA_PORT || 11434;

// -------------------------------------------------------------
// EasyOCR Python Worker Manager
// -------------------------------------------------------------
let pythonWorker = null;
let pythonWorkerReady = false;
const pendingRequests = new Map();
let requestIdCounter = 0;

function startEasyOcrWorker() {
  if (pythonWorker) return;
  try {
    pythonWorker = spawn('python', ['easyocr_worker.py'], {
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
            console.log(`🔥 EasyOCR ইঞ্জিন সক্রিয় হয়েছে (EasyOCR v${msg.version || '1.7.2'})`);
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
      console.warn(`EasyOCR worker বন্ধ হয়েছে (exit code ${code})`);
      pythonWorkerReady = false;
      pythonWorker = null;
    });

    pythonWorker.on('error', err => {
      console.warn('EasyOCR পাইথন চালু করা যায়নি:', err.message);
      pythonWorkerReady = false;
      pythonWorker = null;
    });
  } catch (err) {
    console.warn('EasyOCR ইনিশিয়ালাইজ ত্রুটি:', err.message);
  }
}

function callEasyOcr(payload) {
  return new Promise((resolve, reject) => {
    if (!pythonWorker) {
      startEasyOcrWorker();
    }
    const id = 'req_' + (++requestIdCounter) + '_' + Date.now();
    const timer = setTimeout(() => {
      if (pendingRequests.has(id)) {
        pendingRequests.delete(id);
        reject(new Error('EasyOCR প্রসেসিং সময় উত্তীর্ণ হয়েছে (Timeout 60s)'));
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

const server = http.createServer((req, res) => {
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

  // 1. Ollama Proxy: forwards /api/ollama/* to http://127.0.0.1:11434/*
  if (pathname.startsWith('/api/ollama/')) {
    const targetPath = pathname.replace('/api/ollama', '');
    const proxyReq = http.request(
      {
        host: OLLAMA_HOST,
        port: OLLAMA_PORT,
        path: targetPath + parsedUrl.search,
        method: req.method,
        headers: {
          ...req.headers,
          host: `${OLLAMA_HOST}:${OLLAMA_PORT}`
        }
      },
      proxyRes => {
        res.writeHead(proxyRes.statusCode, proxyRes.headers);
        proxyRes.pipe(res);
      }
    );

    proxyReq.on('error', err => {
      console.error('[Ollama Proxy Error]', err.message);
      res.writeHead(502, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          error: 'Ollama সার্ভারের সাথে সংযোগ করা সম্ভব হয়নি। Ollama চালু আছে কিনা পরীক্ষা করুন (ollama serve)।',
          details: err.message
        })
      );
    });

    req.pipe(proxyReq);
    return;
  }

  // 2. EasyOCR Status Endpoint
  if (pathname === '/api/easyocr/status') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ available: true, ready: pythonWorkerReady }));
    return;
  }

  // 3. EasyOCR Processing Endpoint
  if (pathname === '/api/easyocr' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 50 * 1024 * 1024) {
        res.writeHead(413, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'ছবির সাইজ অত্যন্ত বড় (Max 50MB)' }));
        req.destroy();
      }
    });

    req.on('end', async () => {
      try {
        const payload = JSON.parse(body);
        if (!payload.image) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'ছবির ডাটা পাওয়া যায়নি' }));
          return;
        }

        const result = await callEasyOcr(payload);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(result));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ success: false, error: err.message || 'EasyOCR প্রসেসিং ব্যর্থ হয়েছে' }));
      }
    });
    return;
  }

  // 4. Static File Serving
  if (pathname === '/favicon.ico') {
    res.writeHead(204);
    res.end();
    return;
  }

  let filePath = path.join(__dirname, pathname === '/' ? 'index.html' : pathname);
  const ext = path.extname(filePath).toLowerCase();

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found');
      return;
    }

    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': contentType });
    fs.createReadStream(filePath).pipe(res);
  });
});

server.on('error', err => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\n⚠️ পোর্ট ${PORT} ইতোমধ্যে অন্য একটি উইন্ডো বা সার্ভারে চালু রয়েছে (EADDRINUSE)!`);
    console.error(`👉 আপনি সরাসরি ব্রাউজারে http://localhost:${PORT} ওপেন করে ব্যবহার করতে পারেন।`);
    console.error(`অথবা আগের ওপেন থাকা টার্মিনাল/কমান্ড প্রম্পটটি বন্ধ করে আবার চালু করুন।\n`);
    process.exit(1);
  } else {
    console.error('[Server Error]', err);
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`===================================================`);
  console.log(`🚀 AcmoOCR সার্ভার চালু হয়েছে: http://localhost:${PORT}`);
  console.log(`🦙 Ollama প্রক্সি সংযোগ: http://localhost:${PORT}/api/ollama -> http://${OLLAMA_HOST}:${OLLAMA_PORT}`);
  console.log(`🔥 EasyOCR ডিপ-লার্নিং ইঞ্জিন প্রস্তুত করা হচ্ছে...`);
  console.log(`===================================================`);
  startEasyOcrWorker();
});
