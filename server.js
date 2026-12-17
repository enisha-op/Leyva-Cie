const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = __dirname;
const PUBLIC = path.join(ROOT, 'public');
// Railway exposes the mounted persistent volume at this path. Keep local
// installations compatible with their existing data/ and public/uploads/.
const STORAGE_DIR = process.env.LEYVA_STORAGE_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH;
if (process.env.NODE_ENV === 'production' && !STORAGE_DIR) {
  throw new Error('Falta el volumen permanente. Conecta un Volume en Railway antes de publicar.');
}
const DATA = STORAGE_DIR ? path.resolve(STORAGE_DIR) : path.join(ROOT, 'data');
const UPLOADS = STORAGE_DIR ? path.join(DATA, 'uploads') : path.join(PUBLIC, 'uploads');
const FILE = path.join(DATA, 'store.json');
const MEDIA_FILE = path.join(PUBLIC, 'assets', 'catalog', 'manifest.json');
const media = fs.existsSync(MEDIA_FILE) ? JSON.parse(fs.readFileSync(MEDIA_FILE, 'utf8')) : [];
const PORT = Number(process.env.PORT || 3000);
fs.mkdirSync(DATA, { recursive: true });
fs.mkdirSync(UPLOADS, { recursive: true });

const id = () => crypto.randomUUID();
const now = () => new Date().toISOString();
function initialState() {
  return { version: 2, admin: null, settings: { whatsapp: '51946241293', announcement: 'POLOS PARA HOMBRE · LEYVA & CIE', instagram: '', heroTitle: 'El carácter se lleva puesto.', heroText: 'Polos de tus marcas favoritas, elegidos para ti.' }, brands: [], products: [], movements: [] };
}
let state = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : initialState();
function save() { const tmp = FILE + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(state, null, 2), { mode: 0o600 }); fs.renameSync(tmp, FILE); }
if (!fs.existsSync(FILE)) save();

const sessions = new Map();
const attempts = new Map();
function send(res, code, data, headers = {}) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers });
  res.end(JSON.stringify(data));
}
function fail(message, status = 400) { const e = new Error(message); e.status = status; throw e; }
function token(req) { return /(?:^|; )leyva_session=([a-f0-9]+)/.exec(req.headers.cookie || '')?.[1]; }
function user(req) { const key = token(req), session = sessions.get(key); if (session && session.expires > Date.now()) return session; if (key) sessions.delete(key); return null; }
function secureCookie(req, value, maxAge) {
  const secure = req.socket.encrypted || req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  return `leyva_session=${value}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${secure}`;
}
function requireAdmin(req) { if (!user(req)) fail('Inicia sesión para continuar.', 401); }
async function body(req, max = 1024 * 1024) {
  let chunks = [], size = 0;
  for await (const chunk of req) { size += chunk.length; if (size > max) fail('El archivo o formulario supera el tamaño permitido.', 413); chunks.push(chunk); }
  return Buffer.concat(chunks);
}
async function json(req) { try { return JSON.parse((await body(req)).toString('utf8')); } catch { fail('JSON inválido.'); } }
const str = (x, n = 150) => String(x ?? '').trim().slice(0, n);
function slug(x) { return str(x, 100).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
function money(x) { const v = Number(x); if (!Number.isFinite(v) || v < 0 || v > 1000000) fail('El precio debe ser un número positivo.'); return Math.round(v * 100) / 100; }
function qty(x) { const v = Number(x); if (!Number.isInteger(v) || v < 0 || v > 1000000) fail('El stock y el mínimo deben ser enteros no negativos.'); return v; }
function image(x) { const s = str(x, 500); if (!s) return ''; if (s.startsWith('/uploads/') && /^\/uploads\/[a-f0-9-]+\.(png|jpg|webp)$/.test(s)) return s; if (/^\/assets\/look-[1-6]\.webp$/.test(s)) return s; if (media.some(m => m.url === s)) return s; fail('Sube una imagen válida.'); }
function syncMediaBrands() {
  let changed = false;
  // Set the requested store number once for existing installations. Later
  // changes made in the admin panel must remain intact across restarts.
  if (!state.whatsappNumberV4) {
    state.settings.whatsapp = '51946241293';
    state.whatsappNumberV4 = true;
    changed = true;
  }
  if (!state.mediaBrandsInitialized) {
    for (const item of media) {
      const existing = state.brands.find(b => b.slug === slug(item.brand));
      if (existing) { if (!existing.image) { existing.image = item.url; changed = true; } continue; }
      state.brands.push({ id: id(), name: item.brand, slug: slug(item.brand), description: '', image: item.url, active: true, demo: false });
      changed = true;
    }
    state.mediaBrandsInitialized = true; changed = true;
  }
  if (!state.brandCoverFixV3) {
    for (const item of media) {
      const brand = state.brands.find(b => b.slug === slug(item.brand));
      if (!brand || brand.image?.startsWith('/uploads/')) continue;
      if (!media.some(photo => photo.brand === item.brand && photo.url === brand.image)) {
        brand.image = item.url; changed = true;
      }
    }
    state.brandCoverFixV3 = true; changed = true;
  }
  if (!state.mediaPolosInitialized) {
    const demoIds = new Set(state.products.filter(p => p.demo).map(p => p.id));
    state.products = state.products.filter(p => !p.demo);
    state.brands = state.brands.filter(b => !b.demo || state.products.some(p => p.brandId === b.id));
    state.movements = state.movements.filter(m => !demoIds.has(m.productId));
    const imported = new Set(state.importedMediaIds || []);
    for (const item of media) {
      if (imported.has(item.id)) continue;
      const brand = state.brands.find(b => b.slug === slug(item.brand));
      if (!brand) continue;
      const siblings = media.filter(m => m.brand === item.brand);
      const number = siblings.findIndex(m => m.id === item.id) + 1;
      const name = item.brand.startsWith('Polo ') ? item.brand : `Polo ${item.brand}${siblings.length > 1 ? ` ${number}` : ''}`;
      const existingProduct = state.products.find(p => p.images.includes(item.url));
      if (existingProduct) {
        const originalName = item.filename.replace(/\.(heic|jpe?g|png|webp)$/i, '');
        if (existingProduct.name.toLowerCase() === originalName.toLowerCase()) { existingProduct.name = name; changed = true; }
        if (existingProduct.category.toLowerCase() === 'polo') { existingProduct.category = 'Polos'; changed = true; }
        if (existingProduct.brandId !== brand.id && existingProduct.images.length === 1) { existingProduct.brandId = brand.id; changed = true; }
      } else {
        state.products.push({ id: id(), sourceMediaId: item.id, brandId: brand.id, name, category: 'Polos', description: '', price: 0, showPrice: false,
          comparePrice: 0, status: 'active', featured: false, demo: false, stockKnown: false, images: [item.url], variants: [], createdAt: now(), updatedAt: now() });
      }
      imported.add(item.id); changed = true;
    }
    if (state.settings.heroText === 'Prendas para hombres que eligen cada detalle.') state.settings.heroText = 'Polos de tus marcas favoritas, elegidos para ti.';
    if (state.settings.announcement === 'MODA MASCULINA · SELECCIÓN CON CARÁCTER') state.settings.announcement = 'POLOS PARA HOMBRE · LEYVA & CIE';
    state.importedMediaIds = [...imported]; state.mediaPolosInitialized = true; state.version = 2; changed = true;
  }
  if (changed) save();
}
syncMediaBrands();
function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) { return { salt, hash: crypto.scryptSync(password, salt, 64).toString('hex') }; }
if (!state.admin && process.env.NODE_ENV === 'production') {
  const username = String(process.env.ADMIN_USER || '').trim();
  const password = String(process.env.ADMIN_PASSWORD || '');
  if (username.length < 3 || username.length > 50 || password.length < 10 || password.length > 200) {
    throw new Error('Configura ADMIN_USER (mínimo 3 caracteres) y ADMIN_PASSWORD (mínimo 10) en las variables privadas de Railway.');
  }
  state.admin = { username, ...hashPassword(password) };
  save();
}
function publicCatalog() {
  const products = state.products.filter(p => p.status === 'active' && p.category.toLowerCase() === 'polos'
    && (media.some(item => p.images.includes(item.url)) || p.images.some(src => src.startsWith('/uploads/')))
    && state.brands.some(b => b.id === p.brandId && b.active));
  return { settings: state.settings, brands: state.brands.filter(b => b.active && products.some(p => p.brandId === b.id)), products, categories: ['Polos'] };
}
function movement(product, variant, delta, reason, note = '') {
  if (delta === 0) return;
  state.movements.unshift({ id: id(), at: now(), productId: product.id, productName: product.name, sku: variant.sku, variantId: variant.id, delta, after: variant.stock, reason: str(reason, 80), note: str(note, 240) });
  state.movements = state.movements.slice(0, 10000);
}
function parseBrand(input, old) {
  const name = str(input.name, 80); if (!name) fail('Indica el nombre de la marca.');
  const normalized = slug(name); if (state.brands.some(b => b.id !== old?.id && b.slug === normalized)) fail('Ya existe una marca con ese nombre.');
  return { id: old?.id || id(), name, slug: normalized, description: str(input.description, 350), image: image(input.image), active: input.active !== false, demo: false };
}
function parseProduct(input, old) {
  if (!state.brands.some(b => b.id === input.brandId)) fail('Elige una marca existente.');
  const name = str(input.name, 120), category = str(input.category, 60);
  if (!name || !category) fail('Completa nombre y categoría.');
  if (!Array.isArray(input.variants) || input.variants.length > 120) fail('Máximo 120 variantes por producto.');
  const variants = input.variants.map(v => ({ id: old?.variants.find(a => a.id === v.id)?.id || id(), sku: str(v.sku, 60).toUpperCase(), color: str(v.color, 50), size: str(v.size, 30).toUpperCase(), stock: qty(v.stock), threshold: qty(v.threshold ?? 3) }));
  if (variants.some(v => !v.sku || !v.color || !v.size)) fail('Cada variante necesita SKU, color y talla.');
  const keys = new Set();
  for (const v of variants) {
    if (keys.has(v.sku) || state.products.some(p => p.id !== old?.id && p.variants.some(a => a.sku === v.sku))) fail(`SKU repetido: ${v.sku}`);
    keys.add(v.sku);
  }
  const images = (Array.isArray(input.images) ? input.images : []).slice(0, 8).map(image).filter(Boolean);
  const status = ['active', 'draft', 'archived'].includes(input.status) ? input.status : 'draft';
  const price = money(input.price || 0), showPrice = input.showPrice !== false;
  if (showPrice && price <= 0) fail('Para mostrar el precio, ingresa un importe mayor que cero.');
  return { id: old?.id || id(), sourceMediaId: old?.sourceMediaId, brandId: input.brandId, name, category,
    description: str(input.description, 1000), price, showPrice, comparePrice: money(input.comparePrice || 0),
    images, status, featured: Boolean(input.featured), demo: false, stockKnown: variants.length > 0, variants,
    createdAt: old?.createdAt || now(), updatedAt: now() };
}
function csvParse(source) {
  const rows = [], row = []; let val = '', quoted = false;
  source = source.replace(/^\uFEFF/, '');
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (quoted) { if (c === '"' && source[i + 1] === '"') { val += '"'; i++; } else if (c === '"') quoted = false; else val += c; }
    else if (c === '"') quoted = true;
    else if (c === ',') { row.push(val); val = ''; }
    else if (c === '\n') { row.push(val.replace(/\r$/, '')); if (row.some(x => x.trim())) rows.push(row.splice(0)); val = ''; }
    else val += c;
  }
  if (quoted) fail('CSV con comillas sin cerrar.');
  row.push(val.replace(/\r$/, '')); if (row.some(x => x.trim())) rows.push(row);
  return rows;
}

async function api(req, res, url) {
  const pathname = url.pathname, method = req.method;
  if (method === 'GET' && pathname === '/api/catalog') return send(res, 200, publicCatalog());
  if (method === 'GET' && pathname === '/api/auth/me') return send(res, 200, { setup: !state.admin, authenticated: !!user(req), username: user(req)?.username || null });
  if (method === 'POST' && pathname === '/api/auth/setup') {
    if (process.env.NODE_ENV === 'production') fail('La cuenta se configura con variables privadas del servidor.', 403);
    if (state.admin) fail('La cuenta ya fue creada.', 403);
    const input = await json(req), username = str(input.username, 50), password = String(input.password || '');
    if (username.length < 3 || password.length < 10) fail('Usuario: al menos 3 caracteres. Contraseña: al menos 10 caracteres.');
    state.admin = { username, ...hashPassword(password) }; save();
    const key = crypto.randomBytes(32).toString('hex'); sessions.set(key, { username, expires: Date.now() + 86400000 });
    return send(res, 200, { ok: true }, { 'Set-Cookie': secureCookie(req, key, 86400) });
  }
  if (method === 'POST' && pathname === '/api/auth/login') {
    const ip = req.socket.remoteAddress || 'unknown', recent = (attempts.get(ip) || []).filter(t => Date.now() - t < 10 * 60 * 1000);
    if (recent.length >= 8) fail('Demasiados intentos. Espera diez minutos.', 429);
    const input = await json(req);
    const candidate = hashPassword(String(input.password || ''), state.admin?.salt || 'unknown').hash;
    const a = Buffer.from(candidate, 'hex'), b = Buffer.from(state.admin?.hash || '0'.repeat(128), 'hex');
    if (!state.admin || str(input.username, 50) !== state.admin.username || !crypto.timingSafeEqual(a, b)) {
      recent.push(Date.now()); attempts.set(ip, recent); fail('Usuario o contraseña incorrectos.', 401);
    }
    attempts.delete(ip); const key = crypto.randomBytes(32).toString('hex'); sessions.set(key, { username: state.admin.username, expires: Date.now() + 86400000 });
    return send(res, 200, { ok: true }, { 'Set-Cookie': secureCookie(req, key, 86400) });
  }
  if (method === 'POST' && pathname === '/api/auth/logout') { sessions.delete(token(req)); return send(res, 200, { ok: true }, { 'Set-Cookie': secureCookie(req, '', 0) }); }
  requireAdmin(req);
  if (method === 'GET' && pathname === '/api/admin/state') return send(res, 200, { settings: state.settings, brands: state.brands, products: state.products, movements: state.movements });
  if (method === 'GET' && pathname === '/api/admin/media') return send(res, 200, { media });
  if (method === 'GET' && pathname === '/api/admin/backup') return send(res, 200, { exportedAt: now(), settings: state.settings, brands: state.brands, products: state.products, movements: state.movements }, { 'Content-Disposition': 'attachment; filename="leyva-backup.json"' });
  if (method === 'POST' && pathname === '/api/admin/brands') { const result = parseBrand(await json(req)); state.brands.push(result); save(); return send(res, 201, result); }
  if (method === 'PUT' && pathname.startsWith('/api/admin/brands/')) {
    const old = state.brands.find(b => b.id === pathname.split('/').pop()); if (!old) fail('Marca no encontrada.', 404);
    Object.assign(old, parseBrand(await json(req), old)); save(); return send(res, 200, old);
  }
  if (method === 'DELETE' && pathname.startsWith('/api/admin/brands/')) {
    const key = pathname.split('/').pop(); if (state.products.some(p => p.brandId === key)) fail('La marca tiene productos. Mueve o elimina sus productos primero.');
    state.brands = state.brands.filter(b => b.id !== key); save(); return send(res, 200, { ok: true });
  }
  if (method === 'POST' && pathname === '/api/admin/products') {
    const product = parseProduct(await json(req)); state.products.push(product);
    for (const v of product.variants) movement(product, v, v.stock, 'Carga inicial'); save(); return send(res, 201, product);
  }
  if (method === 'PUT' && pathname.startsWith('/api/admin/products/')) {
    const old = state.products.find(p => p.id === pathname.split('/').pop()); if (!old) fail('Producto no encontrado.', 404);
    const next = parseProduct(await json(req), old);
    for (const v of next.variants) movement(next, v, v.stock - (old.variants.find(o => o.id === v.id)?.stock || 0), 'Edición del producto');
    Object.assign(old, next); save(); return send(res, 200, old);
  }
  if (method === 'DELETE' && /^\/api\/admin\/products\/[^/]+\/permanent$/.test(pathname)) {
    const key = pathname.split('/')[4], product = state.products.find(p => p.id === key);
    if (!product) fail('Producto no encontrado.', 404);
    if (product.status !== 'archived') fail('Archiva el producto antes de eliminarlo definitivamente.');
    state.products = state.products.filter(p => p.id !== key); save(); return send(res, 200, { ok: true });
  }
  if (method === 'DELETE' && pathname.startsWith('/api/admin/products/')) {
    const product = state.products.find(p => p.id === pathname.split('/').pop()); if (!product) fail('Producto no encontrado.', 404);
    product.status = 'archived'; product.updatedAt = now(); product.demo = false; save(); return send(res, 200, { ok: true });
  }
  if (method === 'POST' && pathname === '/api/admin/stock') {
    const input = await json(req), product = state.products.find(p => p.id === input.productId), variant = product?.variants.find(v => v.id === input.variantId);
    if (!variant) fail('Variante no encontrada.', 404);
    const before = variant.stock; variant.stock = qty(input.stock); product.updatedAt = now(); product.demo = false;
    movement(product, variant, variant.stock - before, str(input.reason, 80) || 'Ajuste manual', input.note); save(); return send(res, 200, { ok: true });
  }
  if (method === 'POST' && pathname === '/api/admin/password') {
    const input = await json(req), current = String(input.current || ''), next = String(input.next || '');
    if (next.length < 10 || next.length > 200) fail('La nueva contraseña debe tener entre 10 y 200 caracteres.');
    const a = Buffer.from(hashPassword(current, state.admin.salt).hash, 'hex');
    const b = Buffer.from(state.admin.hash, 'hex');
    if (!crypto.timingSafeEqual(a, b)) fail('La contraseña actual no coincide.', 403);
    Object.assign(state.admin, hashPassword(next)); save(); sessions.clear();
    return send(res, 200, { ok: true }, { 'Set-Cookie': secureCookie(req, '', 0) });
  }
  if (method === 'PUT' && pathname === '/api/admin/settings') {
    const input = await json(req), whatsapp = str(input.whatsapp, 20).replace(/\D/g, '');
    if (whatsapp && (whatsapp.length < 10 || whatsapp.length > 15)) fail('Ingresa WhatsApp con código de país (10 a 15 dígitos).');
    state.settings = { whatsapp, announcement: str(input.announcement, 140), instagram: str(input.instagram, 120), heroTitle: str(input.heroTitle, 120), heroText: str(input.heroText, 240) }; save(); return send(res, 200, state.settings);
  }
  if (method === 'POST' && pathname === '/api/admin/demo/clear') {
    const demoIds = new Set(state.products.filter(p => p.demo).map(p => p.id)); state.products = state.products.filter(p => !p.demo);
    state.brands = state.brands.filter(b => !b.demo || state.products.some(p => p.brandId === b.id));
    state.movements = state.movements.filter(m => !demoIds.has(m.productId)); save(); return send(res, 200, { ok: true });
  }
  if (method === 'POST' && pathname === '/api/admin/images') {
    const type = String(req.headers['content-type'] || '').split(';')[0];
    const ext = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }[type];
    if (!ext) fail('Usa imágenes JPG, PNG o WebP.');
    const bytes = await body(req, 5 * 1024 * 1024);
    if (bytes.length < 12) fail('Archivo vacío.');
    const signature = ext === 'png' ? bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) : ext === 'jpg' ? bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255 : bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
    if (!signature) fail('La imagen no coincide con su formato.');
    const filename = `${id()}.${ext}`; fs.writeFileSync(path.join(UPLOADS, filename), bytes); return send(res, 201, { url: `/uploads/${filename}` });
  }
  if (method === 'POST' && pathname === '/api/admin/import') {
    const input = await json(req), rows = csvParse(String(input.csv || ''));
    if (rows.length < 2 || rows.length > 1001) fail('El CSV debe tener encabezados y entre 1 y 1000 filas.');
    const required = ['marca','categoria','producto','descripcion','precio','color','talla','sku','stock','minimo','estado'];
    const header = rows.shift().map(x => x.trim().toLowerCase()); if (required.some(x => !header.includes(x))) fail('Faltan columnas de la plantilla CSV.');
    const copy = structuredClone(state), seen = new Set(); let count = 0;
    for (let i = 0; i < rows.length; i++) {
      const o = Object.fromEntries(header.map((h, j) => [h, str(rows[i][j], 1000)]));
      if (!o.marca || !o.producto || !o.sku || !o.color || !o.talla) fail(`Fila ${i + 2}: faltan campos obligatorios.`);
      const sku = o.sku.toUpperCase(); if (seen.has(sku)) fail(`Fila ${i + 2}: SKU repetido en el archivo.`); seen.add(sku);
      const stock = qty(o.stock), threshold = qty(o.minimo), price = money(o.precio);
      if (o.estado && !['active','draft','archived'].includes(o.estado)) fail(`Fila ${i + 2}: estado inválido.`);
      let brand = copy.brands.find(b => b.slug === slug(o.marca));
      if (!brand) { brand = { id: id(), name: o.marca, slug: slug(o.marca), description: '', image: '', active: true, demo: false }; copy.brands.push(brand); }
      let product = copy.products.find(p => p.brandId === brand.id && p.name.toLowerCase() === o.producto.toLowerCase());
      const owner = copy.products.find(p => p.variants.some(v => v.sku === sku));
      if (owner && product && owner.id !== product.id) fail(`Fila ${i + 2}: SKU pertenece a otro producto.`);
      if (owner && !product) fail(`Fila ${i + 2}: SKU pertenece a otro producto.`);
      if (!product) { product = { id: id(), brandId: brand.id, name: o.producto, category: o.categoria || 'Otros', description: o.descripcion, price, showPrice: price > 0, stockKnown: true, comparePrice: 0, images: [], status: o.estado || 'active', featured: false, demo: false, variants: [], createdAt: now(), updatedAt: now() }; copy.products.push(product); }
      const variant = product.variants.find(v => v.sku === sku);
      if (variant) { const delta = stock - variant.stock; variant.stock = stock; variant.threshold = threshold; variant.color = o.color; variant.size = o.talla.toUpperCase(); if (delta) copy.movements.unshift({ id: id(), at: now(), productId: product.id, productName: product.name, sku, variantId: variant.id, delta, after: stock, reason: 'Importación CSV', note: '' }); }
      else { const v = { id: id(), sku, color: o.color, size: o.talla.toUpperCase(), stock, threshold }; product.variants.push(v); if (stock) copy.movements.unshift({ id: id(), at: now(), productId: product.id, productName: product.name, sku, variantId: v.id, delta: stock, after: stock, reason: 'Importación CSV', note: '' }); }
      product.demo = false; product.stockKnown = product.variants.length > 0; product.updatedAt = now(); count++;
    }
    copy.movements = copy.movements.slice(0, 10000); state = copy; save(); return send(res, 200, { imported: count });
  }
  fail('Ruta no encontrada.', 404);
}

const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon' };
function staticFile(req, res, url) {
  let pathname; try { pathname = decodeURIComponent(url.pathname); } catch { fail('Ruta inválida.', 400); }
  if (pathname === '/') pathname = '/index.html';
  const uploadRequest = pathname.startsWith('/uploads/');
  const fileRoot = uploadRequest ? UPLOADS : PUBLIC;
  const target = path.resolve(fileRoot, '.' + (uploadRequest ? pathname.slice('/uploads'.length) : pathname));
  if (!target.startsWith(fileRoot + path.sep) || pathname.split('/').some(x => x.startsWith('.')) || !mime[path.extname(target)]) fail('Archivo no encontrado.', 404);
  fs.stat(target, (error, info) => {
    if (error || !info.isFile()) { res.writeHead(404); res.end('No encontrado'); return; }
    res.writeHead(200, { 'Content-Type': mime[path.extname(target)], 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'", 'Cache-Control': pathname.startsWith('/uploads/') ? 'public, max-age=604800' : 'no-cache' });
    if (req.method === 'HEAD') return res.end(); fs.createReadStream(target).pipe(res);
  });
}
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) await api(req, res, url);
    else if (req.method === 'GET' || req.method === 'HEAD') staticFile(req, res, url);
    else fail('Método no permitido.', 405);
  } catch (err) { if (!res.headersSent) send(res, err.status || 500, { error: err.status ? err.message : 'Ocurrió un error interno.' }); else res.end(); if (!err.status) console.error(err); }
});
if (require.main === module) server.listen(PORT, '0.0.0.0', () => console.log(`Leyva & Cie listo en http://localhost:${server.address().port} (panel: /admin.html)`));
module.exports = { server, csvParse, slug };
