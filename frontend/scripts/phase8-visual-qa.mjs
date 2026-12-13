/**
 * Isolated Headless Chrome CDP Visual & Responsive QA Runner (Phase 8.4, OD-57).
 * Uses a dedicated temporary --user-data-dir and remote-debugging-port=9333
 * without touching any existing user Chrome profile or processes.
 */

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CHROME_PATH =
  process.env.CHROME_BIN || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const BASE_URL = process.env.QA_BASE_URL || 'http://127.0.0.1:4200';
const CDP_PORT = Number(process.env.QA_CDP_PORT || 9333);

const ROUTES = ['/', '/jobs', '/employers', '/gov', '/about', '/contact', '/auth/login', '/auth/register'];
const VIEWPORTS = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'mobile', width: 390, height: 844 }
];

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitForCdp(port) {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      if (res.ok) {
        const list = await res.json();
        const page = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
        if (page) return page.webSocketDebuggerUrl;
      }
    } catch {
      // retry
    }
    await sleep(250);
  }
  throw new Error('Timed out waiting for isolated Chrome CDP endpoint');
}

function createCdpClient(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let nextId = 1;
  const pending = new Map();
  const exceptions = [];

  ws.addEventListener('message', (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    } else if (msg.method === 'Runtime.exceptionThrown') {
      exceptions.push(msg.params?.exceptionDetails?.text || 'Uncaught exception');
    }
  });

  const ready = new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });

  function send(method, params = {}) {
    const id = nextId++;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
  }

  return { ready, send, exceptions, close: () => ws.close() };
}

async function main() {
  if (!fs.existsSync(CHROME_PATH)) {
    throw new Error(`Chrome binary not found at ${CHROME_PATH}`);
  }

  const tempProfile = fs.mkdtempSync(path.join(os.tmpdir(), 'gljobfinder-qa-'));
  const chrome = spawn(
    CHROME_PATH,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      `--remote-debugging-port=${CDP_PORT}`,
      `--user-data-dir=${tempProfile}`,
      'about:blank'
    ],
    { stdio: 'ignore' }
  );

  let client;
  try {
    const wsUrl = await waitForCdp(CDP_PORT);
    client = createCdpClient(wsUrl);
    await client.ready;
    await client.send('Page.enable');
    await client.send('Runtime.enable');

    const results = [];
    for (const route of ROUTES) {
      const url = `${BASE_URL}${route}`;
      await client.send('Page.navigate', { url });
      await sleep(1200);

      for (const vp of VIEWPORTS) {
        await client.send('Emulation.setDeviceMetricsOverride', {
          width: vp.width,
          height: vp.height,
          deviceScaleFactor: 1,
          mobile: vp.width < 768
        });
        await sleep(300);

        const evalRes = await client.send('Runtime.evaluate', {
          expression: `(() => ({
            title: document.title,
            scrollWidth: document.documentElement.scrollWidth,
            innerWidth: window.innerWidth,
            overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
            hasMainContent: (document.body.innerText || '').trim().length > 20
          }))()`,
          returnByValue: true
        });
        const metrics = evalRes?.result?.value;
        results.push({ route, viewport: vp.name, ...metrics });
      }
    }

    const failures = results.filter((r) => !r.hasMainContent || r.overflow);
    console.log(JSON.stringify({ checked: results.length, failures, exceptions: client.exceptions }, null, 2));
    if (failures.length > 0 || client.exceptions.length > 0) {
      process.exitCode = 1;
    }
  } finally {
    client?.close();
    chrome.kill('SIGTERM');
    await sleep(500);
    fs.rmSync(tempProfile, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
