import path from 'node:path';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { openSync, closeSync } from 'node:fs';
const root = path.resolve(import.meta.dir, '..');

const runtime = path.join(root, '.runtime');
await mkdir(runtime, { recursive: true });
const pidFile = path.join(runtime, 'server.pid');
let pid: number | undefined;
try { pid = Number(await readFile(pidFile, 'utf8')); process.kill(pid, 0); } catch { pid = undefined; }
if (process.argv[2] === 'stop') {
  if (pid) { process.kill(-pid, 'SIGTERM'); console.log(`Stopped Curation (${pid}).`); }
  else console.log('Curation is not running.');
  await rm(pidFile, { force: true });
} else if (pid) {
  console.log(`Curation is already running (${pid}) at http://localhost:3009`);
} else {
  // Check before starting a detached process.
  const probe = Bun.serve({ hostname: '127.0.0.1', port: 3009, fetch: () => new Response('') });
  probe.stop(true);
  const log = openSync(path.join(runtime, 'server.log'), 'a');
  const child = spawn(process.execPath, [path.join(root, 'node_modules/astro/astro.js'), 'preview', '--host', '127.0.0.1', '--port', '3009'], { cwd: root, detached: true, stdio: ['ignore', log, log] });
  child.unref(); closeSync(log);
  await writeFile(pidFile, String(child.pid));
  let healthy = false;
  for (let attempt = 0; attempt < 30; attempt++) {
    await Bun.sleep(300);
    try { const response = await fetch('http://127.0.0.1:3009'); if (response.ok) { healthy = true; break; } } catch {}
  }
  if (!healthy) throw new Error('Server did not start. Inspect .runtime/server.log.');
  console.log(`Curation is running in the background (${child.pid}) at http://localhost:3009`);
}
