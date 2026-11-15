'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const fsp = fs.promises;

const DEFAULT_PORT = Number(process.env.PORT) || 3000;
const DEFAULT_HOST = process.env.HOST || '0.0.0.0';
const ROOT_DIR = path.resolve(__dirname);
const MAX_URL_LENGTH = 2048;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8'
};

const COMPRESSIBLE_EXTS = new Set(['.html', '.css', '.js', '.json', '.svg', '.txt', '.xml']);
const PUBLIC_ROOT_FILES = new Set(['index.html', 'robots.txt', 'sitemap.xml']);
const PUBLIC_DIRS = ['css', 'js', 'assets'];

const CSP_DIRECTIVES = [
  "default-src 'self'",
  "script-src 'self' https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js https://cdn.jsdelivr.net/npm/mp4-muxer@5.1.3/build/mp4-muxer.min.js",
  "style-src 'self' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: blob:",
  "connect-src 'self'",
  "media-src 'self'",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
  "form-action 'self'"
].join('; ');

const BASE_SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'X-Permitted-Cross-Domain-Policies': 'none',
  'Content-Security-Policy': CSP_DIRECTIVES
};

/**
 * Resolve an incoming URL path to a safe allowlisted file inside ROOT_DIR.
 * @param {string} rawUrlPath
 * @returns {{ status: number, filePath?: string }}
 */
function resolveSafeAssetPath(rawUrlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(rawUrlPath);
  } catch (_) {
    return { status: 400 };
  }

  if (decoded.includes('\0') || decoded.includes('\\')) {
    return { status: 400 };
  }

  const trimmed = decoded.replace(/^\/+/, '');
  const relPath = trimmed === '' ? 'index.html' : trimmed;
  const segments = relPath.split('/');
  if (segments.some(seg => seg === '' || seg === '.' || seg === '..')) {
    return { status: 404 };
  }

  const isAllowed =
    (segments.length === 1 && PUBLIC_ROOT_FILES.has(segments[0])) ||
    (segments.length >= 2 && PUBLIC_DIRS.includes(segments[0]));

  if (!isAllowed) {
    return { status: 404 };
  }

  const resolved = path.resolve(ROOT_DIR, relPath);
  if (resolved !== ROOT_DIR && !resolved.startsWith(ROOT_DIR + path.sep)) {
    return { status: 404 };
  }

  return { status: 200, filePath: resolved };
}

/**
 * Determine Cache-Control policy by asset type.
 * @param {string} ext
 * @param {string} baseName
 * @returns {string}
 */
function getCacheControl(ext, baseName) {
  if (ext === '.html' || ext === '.js' || ext === '.css' || ext === '.jpg' || ext === '.jpeg' || ext === '.png' || ext === '.webp') {
    return 'no-cache';
  }
  if (baseName === 'robots.txt' || baseName === 'sitemap.xml') return 'public, max-age=86400';
  return 'public, max-age=3600';
}

/**
 * Pick best supported content encoding (br or gzip) from Accept-Encoding header.
 * @param {string} acceptEncoding
 * @returns {'br' | 'gzip' | null}
 */
function pickEncoding(acceptEncoding) {
  if (!acceptEncoding || typeof acceptEncoding !== 'string') return null;
  const lower = acceptEncoding.toLowerCase();
  if (/\bbr\b/.test(lower)) return 'br';
  if (/\bgzip\b/.test(lower)) return 'gzip';
  return null;
}

/**
 * Send a compact plain-text error response with security headers.
 * @param {http.ServerResponse} res
 * @param {number} statusCode
 * @param {string} message
 * @param {Record<string, string>} [extraHeaders]
 */
function sendError(res, statusCode, message, extraHeaders = {}) {
  const headers = Object.assign(
    {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store'
    },
    BASE_SECURITY_HEADERS,
    extraHeaders
  );
  res.writeHead(statusCode, headers);
  res.end(message);
}

/**
 * Create a sliding-window in-memory rate limiter per client IP.
 * @param {{ windowMs?: number, maxRequests?: number, maxBuckets?: number }} opts
 */
function createRateLimiter(opts = {}) {
  const windowMs = opts.windowMs || 60000;
  const maxRequests = opts.maxRequests || 300;
  const maxBuckets = opts.maxBuckets || 2000;
  const buckets = new Map();

  return function checkRateLimit(ip) {
    const now = Date.now();
    let timestamps = buckets.get(ip);
    if (!timestamps) {
      if (buckets.size >= maxBuckets) {
        const oldestKey = buckets.keys().next().value;
        buckets.delete(oldestKey);
      }
      timestamps = [];
      buckets.set(ip, timestamps);
    }

    const cutoff = now - windowMs;
    while (timestamps.length && timestamps[0] <= cutoff) {
      timestamps.shift();
    }

    if (timestamps.length >= maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((timestamps[0] + windowMs - now) / 1000));
      return { allowed: false, retryAfterSec };
    }

    timestamps.push(now);
    return { allowed: true, retryAfterSec: 0 };
  };
}

/**
 * Compress buffer asynchronously when beneficial.
 * @param {Buffer} data
 * @param {'br' | 'gzip'} encoding
 * @returns {Promise<Buffer>}
 */
function compressBuffer(data, encoding) {
  return new Promise((resolve, reject) => {
    const fn = encoding === 'br' ? zlib.brotliCompress : zlib.gzip;
    fn(data, (err, result) => (err ? reject(err) : resolve(result)));
  });
}

/**
 * Build an HTTP server instance configured for Love Universe static delivery.
 * @param {{ rootDir?: string, rateLimitWindowMs?: number, rateLimitMax?: number }} [options]
 * @returns {http.Server}
 */
function createAppServer(options = {}) {
  const checkLimit = createRateLimiter({
    windowMs: options.rateLimitWindowMs || 60000,
    maxRequests: options.rateLimitMax || 300
  });

  const server = http.createServer(async (req, res) => {
    try {
      const method = req.method || 'GET';
      if (method !== 'GET' && method !== 'HEAD') {
        sendError(res, 405, '405 Method Not Allowed', { Allow: 'GET, HEAD' });
        return;
      }

      const rawReqUrl = req.url || '/';
      if (rawReqUrl.length > MAX_URL_LENGTH) {
        sendError(res, 414, '414 URI Too Long');
        return;
      }

      const clientIp = req.socket && req.socket.remoteAddress ? req.socket.remoteAddress : 'unknown';
      const limitState = checkLimit(clientIp);
      if (!limitState.allowed) {
        sendError(res, 429, '429 Too Many Requests', {
          'Retry-After': String(limitState.retryAfterSec)
        });
        return;
      }

      const qIdx = rawReqUrl.indexOf('?');
      const rawPath = qIdx === -1 ? rawReqUrl : rawReqUrl.slice(0, qIdx);
      const resolution = resolveSafeAssetPath(rawPath);
      if (resolution.status !== 200) {
        sendError(res, resolution.status, resolution.status === 400 ? '400 Bad Request' : '404 Not Found');
        return;
      }

      const filePath = resolution.filePath;
      let stats;
      try {
        stats = await fsp.stat(filePath);
      } catch (err) {
        if (err && (err.code === 'ENOENT' || err.code === 'ENOTDIR')) {
          sendError(res, 404, '404 Not Found');
          return;
        }
        throw err;
      }

      if (!stats.isFile()) {
        sendError(res, 404, '404 Not Found');
        return;
      }

      const ext = path.extname(filePath).toLowerCase();
      const baseName = path.basename(filePath);
      const etag = `W/"${stats.size}-${Math.floor(stats.mtimeMs)}"`;
      const headers = Object.assign({}, BASE_SECURITY_HEADERS, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Cache-Control': getCacheControl(ext, baseName),
        'ETag': etag,
        'Vary': 'Accept-Encoding'
      });

      if (req.headers['x-forwarded-proto'] === 'https') {
        headers['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains';
      }

      const ifNoneMatch = req.headers['if-none-match'];
      if (ifNoneMatch && ifNoneMatch === etag) {
        res.writeHead(304, headers);
        res.end();
        return;
      }

      if (method === 'HEAD') {
        headers['Content-Length'] = String(stats.size);
        res.writeHead(200, headers);
        res.end();
        return;
      }

      const data = await fsp.readFile(filePath);
      const encoding = COMPRESSIBLE_EXTS.has(ext) && data.length >= 256
        ? pickEncoding(req.headers['accept-encoding'])
        : null;

      if (encoding) {
        const compressed = await compressBuffer(data, encoding);
        headers['Content-Encoding'] = encoding;
        headers['Content-Length'] = String(compressed.length);
        res.writeHead(200, headers);
        res.end(compressed);
        return;
      }

      headers['Content-Length'] = String(data.length);
      res.writeHead(200, headers);
      res.end(data);
    } catch (err) {
      console.error('[server error]', err);
      if (!res.headersSent) {
        sendError(res, 500, '500 Internal Server Error');
      } else {
        res.destroy();
      }
    }
  });

  server.requestTimeout = 10000;
  server.headersTimeout = 10000;
  server.keepAliveTimeout = 5000;
  return server;
}

/**
 * Listen on preferredPort and fall back sequentially up to maxOffset if EADDRINUSE occurs.
 * @param {http.Server} server
 * @param {number} preferredPort
 * @param {string} host
 * @param {boolean} allowFallback
 * @param {number} [maxOffset=20]
 * @returns {Promise<number>} Resolved bound port
 */
function listenWithFallback(server, preferredPort, host, allowFallback, maxOffset = 20) {
  return new Promise((resolve, reject) => {
    let offset = 0;

    function tryBind() {
      const candidatePort = preferredPort + offset;
      const onError = (err) => {
        server.removeListener('listening', onListening);
        if (err && err.code === 'EADDRINUSE' && allowFallback && offset < maxOffset) {
          offset += 1;
          tryBind();
          return;
        }
        reject(err);
      };
      const onListening = () => {
        server.removeListener('error', onError);
        const addr = server.address();
        resolve(addr && typeof addr === 'object' ? addr.port : candidatePort);
      };

      server.once('error', onError);
      server.once('listening', onListening);
      server.listen(candidatePort, host);
    }

    tryBind();
  });
}

if (require.main === module) {
  const server = createAppServer();
  const hasExplicitPort = Boolean(process.env.PORT);

  listenWithFallback(server, DEFAULT_PORT, DEFAULT_HOST, !hasExplicitPort)
    .then((boundPort) => {
      const displayHost = DEFAULT_HOST === '0.0.0.0' ? 'localhost' : DEFAULT_HOST;
      console.log('');
      console.log('====================================================');
      console.log("  Sakib's Creation - Love Universe Server");
      if (boundPort !== DEFAULT_PORT) {
        console.log(`  Port ${DEFAULT_PORT} was busy; switched to port ${boundPort}`);
      }
      console.log(`  URL: http://${displayHost}:${boundPort}`);
      console.log('====================================================');
      console.log('');
    })
    .catch((err) => {
      if (err && err.code === 'EADDRINUSE') {
        console.error(`Port ${DEFAULT_PORT} is already in use. Try setting PORT, e.g. $env:PORT=3050; npm start`);
      } else if (err && err.code === 'EACCES') {
        console.error(`Permission denied binding port ${DEFAULT_PORT}. Try an unprivileged port above 1024.`);
      } else {
        console.error('Failed to start server:', err);
      }
      process.exit(1);
    });

  let shuttingDown = false;
  function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`\nReceived ${signal}. Closing server cleanly...`);
    if (typeof server.closeIdleConnections === 'function') {
      server.closeIdleConnections();
    }
    server.close((err) => {
      if (err) {
        console.error('Error closing HTTP server:', err);
        process.exit(1);
      }
      process.exit(0);
    });
  }

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

module.exports = {
  createAppServer,
  resolveSafeAssetPath,
  listenWithFallback
};
