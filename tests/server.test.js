'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('node:zlib');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { EventEmitter } = require('node:events');

const { createAppServer, resolveSafeAssetPath, listenWithFallback, getCacheControl } = require('../server');

/**
 * Dispatch a synthetic HTTP request directly into the server's 'request' handler
 * so tests run deterministically without binding OS ports.
 */
function dispatchRequest(server, reqPath, options = {}) {
  const [handler] = server.listeners('request');
  assert.equal(typeof handler, 'function', 'Server must register a request listener');

  const reqHeaders = {};
  for (const [k, v] of Object.entries(options.headers || {})) {
    reqHeaders[k.toLowerCase()] = v;
  }

  return new Promise((resolve, reject) => {
    const req = {
      method: options.method || 'GET',
      url: reqPath,
      headers: reqHeaders,
      socket: { remoteAddress: options.remoteAddress || '127.0.0.1' }
    };

    const chunks = [];
    const resHeaders = {};
    const res = {
      statusCode: 200,
      headersSent: false,
      writeHead(statusCode, headers = {}) {
        this.statusCode = statusCode;
        this.headersSent = true;
        for (const [k, v] of Object.entries(headers)) {
          resHeaders[k.toLowerCase()] = v;
        }
      },
      write(chunk) {
        if (chunk !== undefined && chunk !== null) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        }
      },
      end(chunk) {
        if (chunk !== undefined && chunk !== null) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        }
        resolve({
          status: this.statusCode,
          headers: resHeaders,
          body: Buffer.concat(chunks)
        });
      },
      destroy(err) {
        reject(err || new Error('Response destroyed'));
      }
    };

    Promise.resolve(handler(req, res)).catch(reject);
  });
}

test('serves index.html cleanly with strict security headers and zero inline CSS/JS', async () => {
  const server = createAppServer();
  const res = await dispatchRequest(server, '/');

  assert.equal(res.status, 200);
  assert.match(res.headers['content-type'], /^text\/html; charset=utf-8$/);
  assert.equal(res.headers['x-content-type-options'], 'nosniff');
  assert.equal(res.headers['x-frame-options'], 'DENY');
  assert.equal(res.headers['cross-origin-opener-policy'], 'same-origin');
  assert.equal(res.headers['cache-control'], 'no-cache');
  assert.ok(res.headers.etag);

  const csp = res.headers['content-security-policy'];
  assert.ok(csp.includes("object-src 'none'"));
  assert.ok(csp.includes("frame-ancestors 'none'"));
  assert.ok(csp.includes("img-src 'self' data: blob:"));
  assert.equal(csp.includes('unsafe-inline'), false);

  const html = res.body.toString('utf8');
  assert.equal(/<style[\s>]/i.test(html), false, 'index.html must not contain inline <style>');
  assert.equal(/<script(?![^>]*\bsrc=)[^>]*>/i.test(html), false, 'index.html must not contain inline <script>');
  assert.ok(html.includes('/css/style.css'));
  assert.ok(html.includes('/js/app.js'));
  assert.ok(html.includes('integrity="sha384-'));
  assert.ok(html.includes('crossorigin="anonymous"'));
  assert.ok(html.includes('<main id="stage"'));
  assert.ok(html.includes('class="skip-link"'));
  assert.ok(html.includes('data-src="/assets/couple-portrait.jpg?v=avatar1"'));
  assert.ok(html.includes('role="tabpanel"'));
  assert.ok(html.includes('rel="canonical" href="https://loveuniversebysakib.vercel.app/"'));
  assert.ok(html.includes('property="og:image" content="https://loveuniversebysakib.vercel.app/assets/couple-portrait.jpg"'));
  assert.ok(html.includes('/assets/rose-ref.jpg'));
  assert.ok(html.includes('/assets/brand-logo.png'));
  assert.ok(html.includes('id="info" class="g"'));
  assert.ok(html.includes('id="bar" class="g"'));
  assert.ok(html.includes('id="zoomBox" class="g"'));
  assert.ok(html.includes('id="brand" class="g"'));
  assert.ok(html.includes('id="hint" class="g"'));
  assert.ok(html.includes('id="toolRow" class="bar-row"'));
  assert.ok(html.includes('id="charCnt"'));
  assert.ok(html.includes('id="phraseSlotBadge"'));
  assert.ok(html.includes('id="ilyLabel"'));
  assert.ok(html.includes('id="subStatNum"'));
  assert.ok(html.includes('id="langWord"'));
});

test('serves allowlisted static directories and SEO files with caching', async () => {
  const server = createAppServer();

  for (const [reqPath, expectedMime] of [
    ['/css/style.css', /^text\/css; charset=utf-8$/],
    ['/js/config.js', /^application\/javascript; charset=utf-8$/],
    ['/js/audio.js', /^application\/javascript; charset=utf-8$/],
    ['/js/shaders.js', /^application\/javascript; charset=utf-8$/],
    ['/js/mosaic.js', /^application\/javascript; charset=utf-8$/],
    ['/js/app.js', /^application\/javascript; charset=utf-8$/],
    ['/assets/rose-ref.jpg', /^image\/jpeg$/],
    ['/assets/couple-portrait.jpg?v=avatar1', /^image\/jpeg$/],
    ['/assets/brand-logo.png', /^image\/png$/],
    ['/robots.txt', /^text\/plain; charset=utf-8$/],
    ['/sitemap.xml', /^application\/xml; charset=utf-8$/]
  ]) {
    const res = await dispatchRequest(server, reqPath);
    assert.equal(res.status, 200, `Expected 200 for ${reqPath}`);
    assert.match(res.headers['content-type'], expectedMime);
    assert.ok(res.body.length > 0, `Expected non-empty body for ${reqPath}`);
    if (reqPath.startsWith('/assets/')) {
      assert.equal(res.headers['cache-control'], 'no-cache');
    }
  }
});

test('blocks sensitive root files, backups, private photos, and unknown routes with 404', async () => {
  const server = createAppServer();

  for (const blockedPath of [
    '/server.js',
    '/package.json',
    '/README.md',
    '/.gitignore',
    '/bangladeshi_avatar.jpg',
    '/backup_monolithic_universe.html',
    '/nonexistent-route',
    '/js/does-not-exist.js'
  ]) {
    const res = await dispatchRequest(server, blockedPath);
    assert.equal(res.status, 404, `Expected 404 for ${blockedPath}`);
  }
});

test('rejects path traversal, malformed URI sequences, unsupported methods, and huge URLs', async () => {
  const server = createAppServer();

  assert.equal(resolveSafeAssetPath('/../server.js').status, 404);
  assert.equal(resolveSafeAssetPath('/js/%2e%2e/server.js').status, 404);
  assert.equal(resolveSafeAssetPath('/js\\app.js').status, 400);
  assert.equal(resolveSafeAssetPath('/%E0%A4%A').status, 400);

  const postRes = await dispatchRequest(server, '/', { method: 'POST' });
  assert.equal(postRes.status, 405);
  assert.equal(postRes.headers.allow, 'GET, HEAD');

  const fullRes = await dispatchRequest(server, '/');
  const headRes = await dispatchRequest(server, '/', { method: 'HEAD' });
  assert.equal(headRes.status, 200);
  assert.equal(headRes.body.length, 0);
  assert.equal(headRes.headers['content-length'], String(fullRes.body.length));

  const longUrl = '/' + 'a'.repeat(2100);
  const longRes = await dispatchRequest(server, longUrl);
  assert.equal(longRes.status, 414);
});

test('supports ETag conditional 304 and gzip/brotli compression', async () => {
  const server = createAppServer();

  const gzipRes = await dispatchRequest(server, '/js/app.js', {
    headers: { 'Accept-Encoding': 'gzip' }
  });
  assert.equal(gzipRes.status, 200);
  assert.equal(gzipRes.headers['content-encoding'], 'gzip');
  const decompressedGzip = zlib.gunzipSync(gzipRes.body).toString('utf8');
  assert.ok(decompressedGzip.includes('function startUniverse()'));

  const brRes = await dispatchRequest(server, '/css/style.css', {
    headers: { 'Accept-Encoding': 'br, gzip' }
  });
  assert.equal(brRes.status, 200);
  assert.equal(brRes.headers['content-encoding'], 'br');
  const decompressedBr = zlib.brotliDecompressSync(brRes.body).toString('utf8');
  assert.ok(decompressedBr.includes('#snapModal'));

  const notModified = await dispatchRequest(server, '/js/app.js', {
    headers: { 'If-None-Match': gzipRes.headers.etag }
  });
  assert.equal(notModified.status, 304);
  assert.equal(notModified.body.length, 0);
});

test('enforces sliding-window rate limiting with 429 and Retry-After', async () => {
  const server = createAppServer({ rateLimitWindowMs: 5000, rateLimitMax: 3 });

  assert.equal((await dispatchRequest(server, '/robots.txt')).status, 200);
  assert.equal((await dispatchRequest(server, '/robots.txt')).status, 200);
  assert.equal((await dispatchRequest(server, '/robots.txt')).status, 200);

  const limited = await dispatchRequest(server, '/robots.txt');
  assert.equal(limited.status, 429);
  assert.ok(Number(limited.headers['retry-after']) >= 1);
});

test('frontend modules initialize shared config, audio, shaders, and mosaic cleanly', () => {
  const noop = () => {};
  const ctxProxy = new Proxy(
    {
      measureText: (txt) => ({ width: String(txt).length * 8 }),
      createLinearGradient: () => ({ addColorStop: noop }),
      createRadialGradient: () => ({ addColorStop: noop }),
      createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
      getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) })
    },
    {
      get(target, prop) {
        return prop in target ? target[prop] : noop;
      }
    }
  );

  const stubEl = () => ({
    style: {},
    classList: { toggle: noop, add: noop, remove: noop },
    dataset: {},
    setAttribute: noop,
    addEventListener: noop,
    getContext: () => ctxProxy,
    complete: true,
    naturalWidth: 100,
    naturalHeight: 100
  });

  const windowObj = {
    innerWidth: 1280,
    innerHeight: 800,
    devicePixelRatio: 1,
    addEventListener: noop,
    removeEventListener: noop,
    matchMedia: () => ({ matches: false }),
    navigator: { userAgent: 'Mozilla/5.0' }
  };
  const sandbox = {
    window: windowObj,
    navigator: windowObj.navigator,
    innerWidth: 1280,
    innerHeight: 800,
    performance,
    console,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    document: {
      getElementById: () => stubEl(),
      createElement: () => stubEl(),
      querySelectorAll: () => [],
      body: stubEl(),
      head: stubEl()
    },
    THREE: {
      CanvasTexture: function CanvasTexture() { this.needsUpdate = false; },
      LinearFilter: 1006,
      LinearMipmapLinearFilter: 1008
    }
  };
  sandbox.window.window = sandbox.window;
  vm.createContext(sandbox);

  for (const file of ['config.js', 'audio.js', 'shaders.js', 'mosaic.js']) {
    const src = fs.readFileSync(path.join(__dirname, '..', 'js', file), 'utf8');
    vm.runInContext(src, sandbox, { filename: file });
  }

  assert.equal(vm.runInContext('typeof $', sandbox), 'function');
  assert.equal(typeof sandbox.window.processPortraitSource, 'function');
  assert.equal(typeof sandbox.window.bayerRank2D, 'function');
  assert.equal(typeof sandbox.say, 'function');
  assert.equal(typeof sandbox.toggleRomanticMusic, 'function');
  assert.ok(vm.runInContext('vertexShaderSource', sandbox).includes('gl_Position'));
  assert.ok(vm.runInContext('fragmentShaderSource', sandbox).includes('if (uMosaic > 0.005)'));
  assert.equal(typeof sandbox.window.ensurePortraitModeTextures, 'function');
});

test('listenWithFallback retries busy ports when fallback is enabled and rejects when disabled or exhausted', async () => {
  const createFakeServer = (busyPorts, errorCode = 'EADDRINUSE') => {
    const emitter = new EventEmitter();
    let currentPort = 0;
    emitter.address = () => ({ port: currentPort });
    emitter.listen = (port) => {
      currentPort = port;
      queueMicrotask(() => {
        if (busyPorts.has(port)) {
          const err = new Error(`listen ${errorCode} ${port}`);
          err.code = errorCode;
          emitter.emit('error', err);
        } else {
          emitter.emit('listening');
        }
      });
    };
    return emitter;
  };

  const serverAuto = createFakeServer(new Set([3000, 3001]));
  const boundPort = await listenWithFallback(serverAuto, 3000, '127.0.0.1', true, 5);
  assert.equal(boundPort, 3002);

  const serverExplicit = createFakeServer(new Set([3000]));
  await assert.rejects(
    listenWithFallback(serverExplicit, 3000, '127.0.0.1', false, 5),
    (err) => err.code === 'EADDRINUSE'
  );

  const serverExhausted = createFakeServer(new Set([3000, 3001, 3002]));
  await assert.rejects(
    listenWithFallback(serverExhausted, 3000, '127.0.0.1', true, 2),
    (err) => err.code === 'EADDRINUSE'
  );

  const serverPerm = createFakeServer(new Set([80]), 'EACCES');
  await assert.rejects(
    listenWithFallback(serverPerm, 80, '127.0.0.1', true, 5),
    (err) => err.code === 'EACCES'
  );
});

test('supports versioned immutable JS/CSS caching and TRUST_PROXY forwarding rules', async () => {
  assert.equal(getCacheControl('.js', 'app.js', true), 'public, max-age=31536000, immutable');
  assert.equal(getCacheControl('.css', 'style.css', false), 'no-cache');
  assert.equal(getCacheControl('.jpg', 'couple-portrait.jpg', true), 'no-cache');

  const directServer = createAppServer({ rateLimitWindowMs: 5000, rateLimitMax: 2, trustProxy: false });
  const spoofed1 = await dispatchRequest(directServer, '/robots.txt', {
    headers: { 'X-Forwarded-For': '1.1.1.1', 'X-Forwarded-Proto': 'https' },
    remoteAddress: '10.0.0.5'
  });
  assert.equal(spoofed1.status, 200);
  assert.equal(spoofed1.headers['strict-transport-security'], undefined);
  assert.equal(spoofed1.headers['content-security-policy'].includes('upgrade-insecure-requests'), false);

  await dispatchRequest(directServer, '/robots.txt', {
    headers: { 'X-Forwarded-For': '2.2.2.2' },
    remoteAddress: '10.0.0.5'
  });
  const directLimited = await dispatchRequest(directServer, '/robots.txt', {
    headers: { 'X-Forwarded-For': '3.3.3.3' },
    remoteAddress: '10.0.0.5'
  });
  assert.equal(directLimited.status, 429);

  const proxyServer = createAppServer({ rateLimitWindowMs: 5000, rateLimitMax: 1, trustProxy: true });
  const p1 = await dispatchRequest(proxyServer, '/js/app.js?v=20261127', {
    headers: { 'X-Forwarded-For': '198.51.100.10, 10.0.0.1', 'X-Forwarded-Proto': 'https' },
    remoteAddress: '127.0.0.1'
  });
  assert.equal(p1.status, 200);
  assert.equal(p1.headers['cache-control'], 'public, max-age=31536000, immutable');
  assert.ok(p1.headers['strict-transport-security'].includes('max-age=31536000'));
  assert.ok(p1.headers['content-security-policy'].includes('upgrade-insecure-requests'));
  assert.ok(p1.headers['content-security-policy'].includes("media-src 'self' blob:"));

  const p2SameClient = await dispatchRequest(proxyServer, '/robots.txt', {
    headers: { 'X-Forwarded-For': '198.51.100.10' },
    remoteAddress: '127.0.0.1'
  });
  assert.equal(p2SameClient.status, 429);

  const p3OtherClient = await dispatchRequest(proxyServer, '/robots.txt', {
    headers: { 'X-Forwarded-For': '198.51.100.11' },
    remoteAddress: '127.0.0.1'
  });
  assert.equal(p3OtherClient.status, 200);
});

test('vercel.json defines valid JSON matching core security headers', () => {
  const raw = fs.readFileSync(path.join(__dirname, '..', 'vercel.json'), 'utf8');
  const parsed = JSON.parse(raw);
  assert.ok(Array.isArray(parsed.headers) && parsed.headers.length >= 4);
  const globalHeaders = Object.fromEntries(parsed.headers[0].headers.map(h => [h.key, h.value]));
  assert.equal(globalHeaders['X-Frame-Options'], 'DENY');
  assert.equal(globalHeaders['X-Content-Type-Options'], 'nosniff');
  assert.ok(globalHeaders['Content-Security-Policy'].includes('three.js/r128/three.min.js'));
  assert.ok(globalHeaders['Content-Security-Policy'].includes('mp4-muxer@5.1.3'));
  assert.ok(globalHeaders['Content-Security-Policy'].includes("media-src 'self' blob:"));
});
