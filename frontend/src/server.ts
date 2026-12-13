import { APP_BASE_HREF } from '@angular/common';
import { CommonEngine, isMainModule } from '@angular/ssr/node';
import express from 'express';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import bootstrap from './main.server';

const serverDistFolder = dirname(fileURLToPath(import.meta.url));
const browserDistFolder = resolve(serverDistFolder, '../browser');
const indexHtml = join(serverDistFolder, 'index.server.html');

const allowedHosts = (process.env['ALLOWED_HOSTS'] || 'localhost,127.0.0.1')
  .split(',')
  .map((h) => h.trim())
  .filter(Boolean);

const app = express();
const commonEngine = new CommonEngine({ allowedHosts });

/**
 * Example Express Rest API endpoints can be defined here.
 * Uncomment and define endpoints as necessary.
 *
 * Example:
 * ```ts
 * app.get('/api/**', (req, res) => {
 *   // Handle API request
 * });
 * ```
 */

/**
 * Prevent `/api/**` from ever falling through to Angular SSR `commonEngine.render`,
 * avoiding recursive SSR self-requests when running standalone.
 */
app.all('/api/**', async (req, res) => {
  const upstream = (process.env['BACKEND_API_ORIGIN'] || '').replace(/\/+$/, '');
  if (!upstream) {
    res.status(503).json({
      success: false,
      error: { code: 'API_UPSTREAM_UNCONFIGURED', message: 'Backend API upstream is not configured' }
    });
    return;
  }

  try {
    const targetUrl = `${upstream}${req.originalUrl}`;
    const headers = { ...req.headers };
    delete headers['host'];
    const upstreamRes = await fetch(targetUrl, {
      method: req.method,
      headers: headers as Record<string, string>,
      signal: AbortSignal.timeout(8000)
    });
    res.status(upstreamRes.status);
    upstreamRes.headers.forEach((value, key) => {
      if (key.toLowerCase() !== 'transfer-encoding') {
        res.setHeader(key, value);
      }
    });
    const buf = Buffer.from(await upstreamRes.arrayBuffer());
    res.send(buf);
  } catch {
    res.status(502).json({
      success: false,
      error: { code: 'API_UPSTREAM_ERROR', message: 'Backend API upstream unreachable' }
    });
  }
});

/**
 * Serve static files from /browser
 */
app.get(
  '**',
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: 'index.html'
  }),
);

const NOINDEX_PATH_REGEX =
  /^\/(admin|dashboard|employer|freelancer|client|auth|notifications|portal-unavailable|search)(\/|$)/;

/**
 * Handle all other requests by rendering the Angular application.
 */
app.get('**', (req, res, next) => {
  const { protocol, originalUrl, baseUrl, headers } = req;

  if (NOINDEX_PATH_REGEX.test(originalUrl)) {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Cache-Control', 'no-store');
  }

  commonEngine
    .render({
      bootstrap,
      documentFilePath: indexHtml,
      url: `${protocol}://${headers.host}${originalUrl}`,
      publicPath: browserDistFolder,
      providers: [{ provide: APP_BASE_HREF, useValue: baseUrl }],
    })
    .then((html) => res.send(html))
    .catch((err) => next(err));
});

/**
 * Start the server if this module is the main entry point.
 * The server listens on the port defined by the `PORT` environment variable, or defaults to 4000.
 */
if (isMainModule(import.meta.url)) {
  const port = process.env['PORT'] || 4000;
  app.listen(port, () => {
    console.log(`Node Express server listening on http://localhost:${port}`);
  });
}

export default app;
