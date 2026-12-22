import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export async function withSmokeDirectory(prefix, run) {
  const dir = await fs.mkdtemp(join(tmpdir(), prefix));
  let passed = false;
  try {
    await run(dir);
    passed = true;
  } finally {
    // A Chromium helper can still write profile files after the parent closes.
    try {
      await fs.rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    } catch (error) {
      if (passed) throw error;
      console.error('Smoke directory cleanup also failed:', error);
    }
  }
}

export async function runSmokeBrowser(server, args, path = '/') {
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const url = 'http://127.0.0.1:' + server.address().port + path;
    const browser = spawn(process.env.CHROME || 'chromium', [
      '--headless', '--disable-background-networking', '--no-first-run', ...args, url,
    ], { stdio: 'ignore' });
    // once also catches spawn errors. Keep a fulfilled promise for cleanup
    // so termination cannot replace an earlier assertion or timeout failure.
    const terminated = once(browser, 'close').then(
      ([code, signal]) => new Error(`Chromium exited before reporting a result (${signal ?? 'code ' + code})`),
      error => error,
    );
    const waiting = new AbortController();
    try {
      const signal = AbortSignal.any([waiting.signal, AbortSignal.timeout(30000)]);
      const outcome = await Promise.race([once(server, 'result', { signal }), terminated]);
      if (outcome instanceof Error) throw outcome;
      assert.equal(outcome[0], 'PASS');
    } finally {
      waiting.abort();
      let forceStop;
      if (browser.pid && browser.exitCode === null && browser.signalCode === null) {
        browser.kill();
        forceStop = setTimeout(() => browser.kill('SIGKILL'), 2000);
      }
      await terminated;
      clearTimeout(forceStop);
    }
  } finally {
    server.close();
    server.closeAllConnections();
  }
}
