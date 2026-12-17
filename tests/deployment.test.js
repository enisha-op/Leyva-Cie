const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');

test('publicación: volumen, cuenta privada y fotos sobreviven al reinicio', async t => {
  const project = path.join(__dirname, '..');
  const volume = fs.mkdtempSync(path.join(os.tmpdir(), 'leyva-volume-'));
  let child;
  t.after(() => { child?.kill(); fs.rmSync(volume, { recursive: true, force: true }); });
  const env = { ...process.env, NODE_ENV: 'production', RAILWAY_VOLUME_MOUNT_PATH: volume, ADMIN_USER: 'dueña', ADMIN_PASSWORD: 'ClavePrivada123!' };
  const missing = spawnSync(process.execPath, ['server.js'], { cwd: project, env: { ...env, RAILWAY_VOLUME_MOUNT_PATH: '' }, encoding: 'utf8' });
  assert.notEqual(missing.status, 0);
  const credentials = spawnSync(process.execPath, ['server.js'], { cwd: project, env: { ...env, ADMIN_PASSWORD: '' }, encoding: 'utf8' });
  assert.notEqual(credentials.status, 0);

  async function launch() {
    child = spawn(process.execPath, ['server.js'], { cwd: project, env: { ...env, PORT: '0' }, stdio: ['ignore', 'pipe', 'pipe'] });
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(Error('El servidor no inició')), 5000);
      child.stdout.once('data', data => {
        const port = /localhost:(\d+)/.exec(data.toString())?.[1];
        clearTimeout(timeout);
        port ? resolve(port) : reject(Error('No se informó el puerto'));
      });
      child.once('exit', code => { clearTimeout(timeout); reject(Error(`Salida ${code}`)); });
    }).then(port => { child.base = `http://127.0.0.1:${port}`; });
  }
  async function stop() { const previous = child; previous.kill(); await new Promise(resolve => previous.once('exit', resolve)); }
  await launch();
  const base = child.base;
  let r = await fetch(base + '/api/auth/me');
  assert.equal((await r.json()).setup, false);
  r = await fetch(base + '/api/auth/setup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'intruso', password: '1234567890' }) });
  assert.equal(r.status, 403);
  r = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'dueña', password: 'ClavePrivada123!' }) });
  assert.equal(r.status, 200);
  const cookie = r.headers.get('set-cookie').split(';')[0];
  const image = fs.readFileSync(path.join(project, 'public/assets/logo.webp'));
  r = await fetch(base + '/api/admin/images', { method: 'POST', headers: { cookie, 'content-type': 'image/webp' }, body: image });
  assert.equal(r.status, 201);
  const url = (await r.json()).url;
  assert.equal((await fetch(base + url)).status, 200);
  assert.ok(fs.existsSync(path.join(volume, 'uploads', path.basename(url))));
  assert.ok(fs.existsSync(path.join(volume, 'store.json')));
  assert.equal(fs.existsSync(path.join(project, 'data/store.json')), false);
  await stop();
  await launch();
  assert.equal((await fetch(child.base + url)).status, 200);
  r = await fetch(child.base + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'dueña', password: 'ClavePrivada123!' }) });
  assert.equal(r.status, 200);
});
