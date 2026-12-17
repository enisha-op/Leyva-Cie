const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const currency = (n) => new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN', maximumFractionDigits: 2 }).format(n);
const fallback = '/assets/placeholder.svg';
let catalog = { brands: [], products: [], settings: {} };
const brandName = (id) => catalog.brands.find(b => b.id === id)?.name || 'Leyva & Cie';
const total = (p) => p.variants.reduce((n, v) => n + v.stock, 0);
function whatsapp(message) { return catalog.settings.whatsapp ? `https://wa.me/${catalog.settings.whatsapp}?text=${encodeURIComponent(message)}` : ''; }
function contactLink(product, variant) {
  const msg = `Hola, vi ${product.name} en el catálogo de Leyva & Cie y quisiera consultar ${product.showPrice === false ? 'el precio y la disponibilidad' : 'la disponibilidad'}${variant ? ` de la talla ${variant.size}, color ${variant.color} (SKU ${variant.sku})` : ''}.`;
  const url = whatsapp(msg);
  return url ? `<a class="button button-navy contact-action" href="${url}" target="_blank" rel="noopener noreferrer">CONSULTAR POR WHATSAPP ↗</a>` : `<span class="contact-disabled">Contacto por WhatsApp disponible próximamente</span>`;
}
function renderBrands() {
  $('#brandGrid').innerHTML = catalog.brands.length ? catalog.brands.map((b, i) => `<button class="brand-card" data-brand="${esc(b.id)}"><img loading="lazy" src="${esc(b.image || fallback)}" alt="${esc(b.name)}"><span class="brand-overlay"></span><span class="brand-card-content"><span class="brand-kicker">COLECCIÓN 0${i + 1}</span><strong>${esc(b.name)}</strong><span>${esc(b.description || 'Descubre la colección')}</span><span class="brand-circle">↗</span></span></button>`).join('') : '<div class="brand-empty">Pronto encontrarás nuestras marcas aquí.</div>';
  $('#brandFilter').innerHTML = '<option value="">Todas las marcas</option>' + catalog.brands.map(b => `<option value="${esc(b.id)}">${esc(b.name)}</option>`).join('');
}
function renderFilters() {
  const categories = [...new Set(catalog.products.map(p => p.category))].sort();
  const sizes = [...new Set(catalog.products.flatMap(p => p.variants.map(v => v.size)))].sort((a,b)=>['XS','S','M','L','XL','XXL'].indexOf(a)-['XS','S','M','L','XL','XXL'].indexOf(b));
  $('#categoryFilter').innerHTML = '<option value="">Todas las categorías</option>' + categories.map(c => `<option>${esc(c)}</option>`).join('');
  $('#sizeFilter').innerHTML = '<option value="">Todas las tallas</option>' + sizes.map(s => `<option>${esc(s)}</option>`).join('');
}
function renderProducts() {
  const search = $('#search').value.trim().toLowerCase(), brand = $('#brandFilter').value, category = $('#categoryFilter').value, size = $('#sizeFilter').value, available = $('#availableOnly').checked;
  let list = catalog.products.filter(p => (!brand || p.brandId === brand) && (!category || p.category === category) && (!size || p.variants.some(v => v.size === size && (!available || v.stock > 0))) && (!available || total(p) > 0) && (!search || `${p.name} ${brandName(p.brandId)} ${p.category} ${p.variants.map(v=>v.color).join(' ')}`.toLowerCase().includes(search)));
  const sort = $('#sort').value;
  if (sort === 'priceAsc') list.sort((a,b)=>Number(a.showPrice===false)-Number(b.showPrice===false)||a.price-b.price);
  else if (sort === 'priceDesc') list.sort((a,b)=>Number(a.showPrice===false)-Number(b.showPrice===false)||b.price-a.price);
  else if (sort === 'newest') list.sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
  else list.sort((a,b)=>Number(b.featured)-Number(a.featured) || b.createdAt.localeCompare(a.createdAt));
  $('#resultsLabel').textContent = `${list.length} ${list.length === 1 ? 'prenda encontrada' : 'prendas encontradas'}`;
  $('#catalogCount').textContent = `${catalog.products.length} prendas, muchas formas de expresarte.`;
  $('#emptyResult').classList.toggle('hidden', list.length > 0);
  $('#productGrid').innerHTML = list.map(p => `<article class="product-card"><button class="product-photo" data-open="${esc(p.id)}" aria-label="Ver ${esc(p.name)}"><img loading="lazy" src="${esc(p.images[0] || fallback)}" alt="${esc(p.name)}"><span class="product-photo-tag">${p.stockKnown===false||!p.variants.length?'DISPONIBILIDAD A CONSULTAR':total(p) ? (p.featured ? 'DESTACADO' : 'NUEVA SELECCIÓN') : 'AGOTADO'}</span><span class="photo-arrow">↗</span></button><div class="product-meta"><span>${esc(brandName(p.brandId))}</span><span>${esc(p.category)}</span></div><button data-open="${esc(p.id)}" class="product-name">${esc(p.name)}</button><div class="product-bottom"><div><strong>${p.showPrice===false?'Consultar precio':currency(p.price)}</strong>${p.showPrice!==false&&p.comparePrice>p.price?`<del>${currency(p.comparePrice)}</del>`:''}</div><button data-open="${esc(p.id)}" aria-label="Ver detalle de ${esc(p.name)}">↗</button></div></article>`).join('');
}
function openProduct(id) {
  const p = catalog.products.find(x => x.id === id); if (!p) return;
  const images = p.images.length ? p.images : [fallback];
  const unknown = p.stockKnown===false || p.variants.length===0;
  $('#dialogContent').innerHTML = `<div class="dialog-layout"><div class="dialog-gallery"><img id="dialogMainImage" src="${esc(images[0])}" alt="${esc(p.name)}"><div class="thumbs">${images.map((src,i)=>`<button class="thumb ${i===0?'selected':''}" data-img="${esc(src)}" aria-label="Ver foto ${i+1}"><img src="${esc(src)}" alt=""></button>`).join('')}</div></div><div class="dialog-info"><p class="eyebrow">${esc(brandName(p.brandId))} / ${esc(p.category)}</p><h2>${esc(p.name)}</h2><div class="detail-price">${p.showPrice===false?'Consultar precio':currency(p.price)} ${p.showPrice!==false&&p.comparePrice>p.price?`<del>${currency(p.comparePrice)}</del>`:''}</div><p class="detail-description">${esc(p.description || 'Consulta todos los detalles de esta prenda.')}</p>${unknown?'<div class="detail-stock">Disponibilidad y tallas por confirmar</div>':`<label for="detailVariant" class="filter-label">ELIGE COLOR Y TALLA</label><select class="field" id="detailVariant">${p.variants.map(v=>`<option value="${esc(v.id)}" ${v.stock === 0 ? 'disabled':''}>${esc(v.color)} · ${esc(v.size)} ${v.stock ? `(${v.stock} disponibles)` : '(agotado)'}</option>`).join('')}</select><div class="detail-stock" id="detailStock"></div>`}<div id="detailContact"></div><p class="dialog-note">La consulta por WhatsApp no reserva la prenda. Confirmaremos la disponibilidad contigo.</p></div></div>`;
  function selection() { if(unknown){$('#detailContact').innerHTML=contactLink(p,null);return;} const v = p.variants.find(x=>x.id===$('#detailVariant').value); $('#detailStock').innerHTML = v ? `<span class="stock-dot"></span>${v.stock ? `${v.stock} disponibles` : 'Agotado'}` : 'No disponible'; $('#detailContact').innerHTML = total(p) ? contactLink(p,v) : '<span class="contact-disabled">Prenda agotada por ahora</span>'; }
  if(!unknown)$('#detailVariant').addEventListener('change', selection); selection(); $('#productDialog').showModal();
}
function clearFilters() { $('#search').value=''; $('#brandFilter').value=''; $('#categoryFilter').value=''; $('#sizeFilter').value=''; $('#availableOnly').checked=false; renderProducts(); }
async function init() {
  try { const response = await fetch('/api/catalog'); if (!response.ok) throw Error(); catalog = await response.json(); }
  catch { $('#resultsLabel').textContent='No se pudo cargar el catálogo. Actualiza la página.'; return; }
  $('#year').textContent=new Date().getFullYear();
  $('#announcement').textContent=catalog.settings.announcement || 'LEYVA & CIE · ESTILO MASCULINO';
  const title=(catalog.settings.heroTitle || 'El carácter se lleva puesto.').trim().split(/\s+/);
  const headline=$('#heroTitle'); headline.replaceChildren(document.createTextNode(title.slice(0,2).join(' ')));
  if(title.length>2){const accent=document.createElement('em');accent.textContent=title.slice(2).join(' ');headline.append(document.createElement('br'),accent);}
  $('#heroText').textContent=catalog.settings.heroText || 'Prendas para hombres que eligen cada detalle.';
  const wa = whatsapp('Hola, vi el catálogo de Leyva & Cie y quisiera consultar por un polo.');
  if (wa) {
    $('#footerWhatsapp').href=wa;
    $('#footerWhatsapp').target='_blank';
    $('#footerWhatsapp').rel='noopener noreferrer';
    $('#floatingWhatsapp').href=wa;
    $('#floatingWhatsapp').classList.remove('hidden');
  }
  const ig = catalog.settings.instagram; if (ig && /^https:\/\/(www\.)?instagram\.com\//i.test(ig)) { $('#footerInstagram').href=ig; $('#footerInstagram').classList.remove('hidden'); }
  renderBrands(); renderFilters(); renderProducts();
}
document.addEventListener('click', e => {
  const brand=e.target.closest('[data-brand]'); if (brand) { $('#brandFilter').value=brand.dataset.brand; renderProducts(); document.querySelector('#catalogo').scrollIntoView({behavior:'smooth'}); }
  const product=e.target.closest('[data-open]'); if (product) openProduct(product.dataset.open);
  const thumb=e.target.closest('[data-img]'); if (thumb) { $('#dialogMainImage').src=thumb.dataset.img; document.querySelectorAll('.thumb').forEach(t=>t.classList.toggle('selected',t===thumb)); }
});
['search','brandFilter','categoryFilter','sizeFilter','availableOnly','sort'].forEach(id=>$('#'+id).addEventListener(id==='search'?'input':'change',renderProducts));
$('#clearFilters').onclick=$('#emptyClear').onclick=clearFilters;
$('#closeDialog').onclick=()=>$('#productDialog').close();
$('#productDialog').addEventListener('click',e=>{if(e.target===$('#productDialog')) $('#productDialog').close();});
$('#mobileMenu').onclick=()=>$('#mobileNav').classList.toggle('hidden');
$('#mobileNav').onclick=()=>$('#mobileNav').classList.add('hidden');
init();

document.addEventListener('error', e => { if (e.target instanceof HTMLImageElement && e.target.src !== new URL(fallback, location.href).href) e.target.src=fallback; }, true);
