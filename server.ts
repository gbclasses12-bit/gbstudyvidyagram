import express from 'express';
import type { Request, Response } from 'express';
import { Readable } from 'node:stream';

const PORT = Number(process.env.PORT || 3000);
const UPSTREAM_HOSTNAME = 'ais-pre-typsois2mvs2souezxyogn-49225910278.asia-east1.run.app';
const UPSTREAM_ORIGIN = `https://${UPSTREAM_HOSTNAME}`;
const ICON_PAGE_URL = 'https://ibb.co/0R7qc34v';
const ICON_DIRECT_URL = 'https://i.ibb.co/Q3g9fGSt/1791541921524.png';
const BRAND_NAME = 'GB STUDY';
const TELEGRAM_URL = 'https://t.me/GBFreestudy';

const UPSTREAM_AUTH_COOKIES =
  '__SECURE-aistudio_auth_flow_may_set_cookies=true; __SECURE-aistudio_auth_token=one_token_to_rule_them_all';

interface CachedIcon {
  buffer: Buffer;
  contentType: string;
  fetchedAt: number;
}

let cachedIcon: CachedIcon | null = null;
let iconFetchPromise: Promise<CachedIcon | null> | null = null;

async function resolveIconDirectUrl(): Promise<string> {
  try {
    const res = await fetch(ICON_PAGE_URL, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) {
      const html = await res.text();
      const ogMatch = html.match(/<meta\s+property=["']og:image["']\s+content=["']([^"']+)["']/i);
      if (ogMatch && ogMatch[1]) {
        return ogMatch[1];
      }
    }
  } catch {
    // Fallback to verified direct image URL
  }
  return ICON_DIRECT_URL;
}

async function getBrandIcon(): Promise<CachedIcon | null> {
  const oneHourMs = 60 * 60 * 1000;
  if (cachedIcon && Date.now() - cachedIcon.fetchedAt < oneHourMs) {
    return cachedIcon;
  }
  if (iconFetchPromise) {
    return iconFetchPromise;
  }

  iconFetchPromise = (async () => {
    const candidates = [ICON_DIRECT_URL];
    for (let attempt = 0; attempt < 2; attempt++) {
      const url = attempt === 0 ? candidates[0] : await resolveIconDirectUrl();
      try {
        const res = await fetch(url, {
          headers: { 'User-Agent': 'Mozilla/5.0' },
          signal: AbortSignal.timeout(15000),
        });
        if (res.ok) {
          const arrayBuffer = await res.arrayBuffer();
          const buffer = Buffer.from(arrayBuffer);
          const contentType = res.headers.get('content-type') || 'image/png';
          if (buffer.length > 0) {
            cachedIcon = { buffer, contentType, fetchedAt: Date.now() };
            return cachedIcon;
          }
        }
      } catch {
        // Try next candidate
      }
    }
    return cachedIcon;
  })();

  try {
    return await iconFetchPromise;
  } finally {
    iconFetchPromise = null;
  }
}

const ASSET_CACHE_TAG = 'gb4';

function rewriteHtml(html: string): string {
  return html
    .replace(/<script\s+src=["']\/_aistudio-iframe\.js[^"']*["']><\/script>/gi, '')
    .replace(/<link\s+rel=["']icon["'][^>]*>/gi, '<link rel="icon" href="/logo.png" type="image/png" />')
    .replace(/(\/assets\/[a-zA-Z0-9_.-]+\.(?:js|css))(?!\?)/g, `$1?v=${ASSET_CACHE_TAG}`)
    .replace(/https:\/\/t\.me\/spidystudyofficial/gi, TELEGRAM_URL)
    .replace(/Vidyagram\s*-\s*/gi, `${BRAND_NAME} - `)
    .replace(/Vidyagram,/gi, `${BRAND_NAME},`)
    .replace(/(content=["'])Vidyagram(["'])/gi, `$1${BRAND_NAME}$2`)
    .replace(/<title>[^<]*<\/title>/i, `<title>${BRAND_NAME}</title>`)
    .replace(/Spidy\s*study/gi, BRAND_NAME);
}

function rewriteJs(js: string): string {
  return js
    .replace(
      /rg\(typeof window<"u"&&window\.location&&window\.location\.hostname\|\|"local"\)/g,
      `rg("${UPSTREAM_HOSTNAME}")`
    )
    .replace(/(\.\/(?:app|core)-[a-zA-Z0-9_-]+\.js)(?!\?)/g, `$1?v=${ASSET_CACHE_TAG}`)
    .replace(/(assets\/(?:app|core)-[a-zA-Z0-9_-]+\.js)(?!\?)/g, `$1?v=${ASSET_CACHE_TAG}`)
    .replaceAll('https://t.me/spidystudyofficial', TELEGRAM_URL)
    .replaceAll('Spidy Study Security Shield', `${BRAND_NAME} Security Shield`)
    .replaceAll('Join Spidy Study Official Telegram', `Join ${BRAND_NAME} Official Telegram`)
    .replaceAll('Powered by Spidy study', `Powered by ${BRAND_NAME}`)
    .replaceAll('Spidy study · ', `${BRAND_NAME} · `)
    .replaceAll('"Spidy study"', `"${BRAND_NAME}"`)
    .replaceAll('title:"Vidyagram"', `title:"${BRAND_NAME}"`)
    .replaceAll('alt:"Vidyagram"', `alt:"${BRAND_NAME}"`)
    .replaceAll('Sign in to Vidyagram', `Sign in to ${BRAND_NAME}`)
    .replaceAll('Sign in with your Vidyagram credentials', `Sign in with your ${BRAND_NAME} credentials`)
    .replaceAll('Vidyagram Class Notes', `${BRAND_NAME} Class Notes`)
    .replaceAll('Vidyagram_Notes', 'GB_STUDY_Notes');
}

function buildCookieHeader(incomingCookieHeader: string | undefined): string {
  if (!incomingCookieHeader) {
    return UPSTREAM_AUTH_COOKIES;
  }
  const filteredParts = incomingCookieHeader
    .split(';')
    .map((part) => part.trim())
    .filter(
      (part) =>
        part.length > 0 &&
        !part.startsWith('__SECURE-aistudio_auth_') &&
        !part.startsWith('GAESA=')
    );
  return [UPSTREAM_AUTH_COOKIES, ...filteredParts].join('; ');
}

function rewriteSetCookie(cookieHeader: string): string {
  let rewritten = cookieHeader.replace(/;\s*Domain=[^;]+/gi, '');
  if (!/;\s*SameSite=/i.test(rewritten)) {
    rewritten += '; SameSite=None';
  }
  if (!/;\s*Secure/i.test(rewritten)) {
    rewritten += '; Secure';
  }
  if (!/;\s*Partitioned/i.test(rewritten)) {
    rewritten += '; Partitioned';
  }
  return rewritten;
}

const HOP_BY_HOP_REQUEST_HEADERS = new Set([
  'host',
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailers',
  'transfer-encoding',
  'upgrade',
  'content-length',
  'accept-encoding',
  'cookie',
  'origin',
  'referer',
  'x-forwarded-host',
  'x-forwarded-proto',
  'x-forwarded-port',
  'forwarded',
]);

const SKIP_RESPONSE_HEADERS = new Set([
  'content-encoding',
  'transfer-encoding',
  'connection',
  'keep-alive',
  'set-cookie',
  'x-frame-options',
  'content-security-policy',
  'content-security-policy-report-only',
  'cross-origin-embedder-policy',
  'cross-origin-resource-policy',
  'cross-origin-opener-policy',
]);

async function handleIconRequest(_req: Request, res: Response): Promise<void> {
  const icon = await getBrandIcon();
  if (!icon) {
    res.redirect(302, ICON_DIRECT_URL);
    return;
  }
  res.status(200);
  res.setHeader('Content-Type', icon.contentType);
  res.setHeader('Content-Length', String(icon.buffer.length));
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.send(icon.buffer);
}

const app = express();
app.disable('x-powered-by');
app.use(express.raw({ type: '*/*', limit: '50mb' }));

app.get(['/logo.jpeg', '/logo.png', '/favicon.ico', '/gb-icon.png'], (req, res) => {
  void handleIconRequest(req, res);
});

app.all('*', async (req: Request, res: Response) => {
  const targetUrl = `${UPSTREAM_ORIGIN}${req.originalUrl}`;
  const abortController = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) {
      abortController.abort();
    }
  });

  try {
    const outgoingHeaders = new Headers();
    for (const [key, value] of Object.entries(req.headers)) {
      const lower = key.toLowerCase();
      if (HOP_BY_HOP_REQUEST_HEADERS.has(lower) || value === undefined) {
        continue;
      }
      if (Array.isArray(value)) {
        for (const item of value) {
          outgoingHeaders.append(key, item);
        }
      } else {
        outgoingHeaders.set(key, value);
      }
    }

    outgoingHeaders.set('Accept-Encoding', 'identity');
    outgoingHeaders.set('Cookie', buildCookieHeader(req.headers.cookie));

    if (req.headers.origin || req.method !== 'GET') {
      outgoingHeaders.set('Origin', UPSTREAM_ORIGIN);
    }

    const incomingReferer = req.headers.referer;
    if (incomingReferer) {
      try {
        const parsedRef = new URL(incomingReferer);
        outgoingHeaders.set('Referer', `${UPSTREAM_ORIGIN}${parsedRef.pathname}${parsedRef.search}`);
      } catch {
        outgoingHeaders.set('Referer', `${UPSTREAM_ORIGIN}/`);
      }
    } else if (
      req.originalUrl.startsWith('/stream/') ||
      req.originalUrl.startsWith('/api/')
    ) {
      outgoingHeaders.set('Referer', `${UPSTREAM_ORIGIN}/`);
    }

    const hasBody =
      req.method !== 'GET' &&
      req.method !== 'HEAD' &&
      Buffer.isBuffer(req.body) &&
      req.body.length > 0;

    const upstreamRes = await fetch(targetUrl, {
      method: req.method,
      headers: outgoingHeaders,
      body: hasBody ? new Uint8Array(req.body) : undefined,
      redirect: 'manual',
      signal: abortController.signal,
    });

    const contentType = (upstreamRes.headers.get('content-type') || '').toLowerCase();
    const isHtml = contentType.includes('text/html');
    const isJs =
      contentType.includes('javascript') ||
      contentType.includes('ecmascript') ||
      req.path.endsWith('.js') ||
      req.path.endsWith('.mjs');
    const isJson = contentType.includes('application/json');
    const shouldRewriteText =
      upstreamRes.status >= 200 &&
      upstreamRes.status < 300 &&
      (isHtml || isJs || isJson);

    res.status(upstreamRes.status);

    upstreamRes.headers.forEach((val, key) => {
      const lower = key.toLowerCase();
      if (SKIP_RESPONSE_HEADERS.has(lower)) {
        return;
      }
      if (shouldRewriteText && (lower === 'content-length' || lower === 'cache-control' || lower === 'etag' || lower === 'last-modified' || lower === 'expires')) {
        return;
      }
      if (lower === 'access-control-allow-origin' && val === UPSTREAM_ORIGIN && req.headers.origin) {
        res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        return;
      }
      if (lower === 'location') {
        if (val.startsWith(UPSTREAM_ORIGIN)) {
          const rewrittenLoc = val.slice(UPSTREAM_ORIGIN.length) || '/';
          res.setHeader('Location', rewrittenLoc);
          return;
        }
      }
      res.setHeader(key, val);
    });

    if (shouldRewriteText && (isHtml || isJs)) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
    }

    const setCookies =
      typeof upstreamRes.headers.getSetCookie === 'function'
        ? upstreamRes.headers.getSetCookie()
        : [];
    const rewrittenCookies = setCookies
      .filter((c) => !c.startsWith('GAESA=') && !c.startsWith('__SECURE-aistudio_auth_'))
      .map(rewriteSetCookie);
    if (rewrittenCookies.length > 0) {
      res.setHeader('Set-Cookie', rewrittenCookies);
    }

    if (upstreamRes.status === 204 || upstreamRes.status === 304 || req.method === 'HEAD') {
      res.end();
      return;
    }

    if (shouldRewriteText) {
      const rawText = await upstreamRes.text();
      let rewritten = rawText;
      if (isHtml) {
        rewritten = rewriteHtml(rawText);
      } else if (isJs) {
        rewritten = rewriteJs(rawText);
      } else if (isJson && rawText.includes('t.me/spidystudyofficial')) {
        rewritten = rawText.replaceAll('https://t.me/spidystudyofficial', TELEGRAM_URL);
      }
      const buf = Buffer.from(rewritten, 'utf8');
      res.setHeader('Content-Length', String(buf.length));
      res.send(buf);
      return;
    }

    if (upstreamRes.body) {
      const nodeStream = Readable.fromWeb(upstreamRes.body as unknown as import('node:stream/web').ReadableStream);
      nodeStream.on('error', () => {
        if (!res.headersSent) {
          res.status(502).end();
        } else {
          res.end();
        }
      });
      nodeStream.pipe(res);
    } else {
      res.end();
    }
  } catch (err: unknown) {
    if (err instanceof Error && err.name === 'AbortError') {
      return;
    }
    if (!res.headersSent) {
      res.status(502).json({ error: 'Upstream proxy error' });
    } else {
      res.end();
    }
  }
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`GB STUDY proxy listening on http://0.0.0.0:${PORT}`);
  void getBrandIcon();
});
