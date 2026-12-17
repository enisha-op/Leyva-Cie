const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');

function freePort() { return new Promise(resolve => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p=s.address().port; s.close(()=>resolve(p)); }); }); }
function ready(child) { return new Promise((resolve,reject)=>{ const timer=setTimeout(()=>reject(Error('Server start timeout')),5000);child.stdout.once('data',()=>{clearTimeout(timer);resolve();});child.once('exit',code=>{clearTimeout(timer);reject(Error(`Server exited ${code}`));}); }); }
test('catálogo, autenticación, fotos, variantes, inventario y persistencia', async t => {
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'leyva-test-'));
  fs.cpSync(path.join(__dirname,'..','public'),path.join(temp,'public'),{recursive:true});
  fs.copyFileSync(path.join(__dirname,'..','server.js'),path.join(temp,'server.js'));
  const port=await freePort(), base=`http://127.0.0.1:${port}`;
  let child;
  async function launch(){child=spawn(process.execPath,['server.js'],{cwd:temp,env:{...process.env,PORT:String(port)},stdio:['ignore','pipe','pipe']});await ready(child);}
  t.after(()=>{child?.kill();fs.rmSync(temp,{recursive:true,force:true});});
  await launch();
  const home=await fetch(base+'/');assert.equal(home.status,200);
  const homepage=await home.text();assert.match(homepage,/Leyva & Cie/);
  assert.match(homepage,/Selección de polos Armani Exchange, Guess y Nautica/);
  const hero=await fetch(base+'/assets/catalog/31.webp');assert.equal(hero.status,200);assert.equal(hero.headers.get('content-type'),'image/webp');
  let cookie='';
  async function call(route,method='GET',body,extra={}){const response=await fetch(base+route,{method,headers:{...(body && !(body instanceof Buffer)?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{}),...extra},body:body instanceof Buffer?body:body?JSON.stringify(body):undefined});const data=await response.json().catch(()=>({}));return {status:response.status,data,headers:response.headers};}
  let r=await call('/api/catalog');assert.equal(r.data.products.length,27);assert.equal(r.data.brands.length,10);
  assert.equal(r.data.settings.whatsapp,'51946241293');
  assert.ok(r.data.products.every(p=>p.category==='Polos' && p.showPrice===false && p.stockKnown===false && !p.variants.length));
  assert.deepEqual(r.data.products.filter(p=>r.data.brands.find(b=>b.id===p.brandId)?.name==='Nautica').map(p=>p.name),['Polo Nautica 1','Polo Nautica 2']);
  assert.equal((await call('/api/admin/state')).status,401);
  assert.equal((await call('/api/admin/media')).status,401);
  r=await call('/api/auth/setup','POST',{username:'propietaria',password:'UnaClaveSegura123!'});assert.equal(r.status,200);cookie=r.headers.get('set-cookie').split(';')[0];
  assert.equal((await call('/api/auth/setup','POST',{username:'otro',password:'1234567890'})).status,403);
  const brand=await call('/api/admin/brands','POST',{name:'Colección Norte',description:'Nueva línea',active:true,image:''});assert.equal(brand.status,201);
  const bytes=fs.readFileSync(path.join(temp,'public','assets','logo.webp'));
  const image=await call('/api/admin/images','POST',bytes,{'Content-Type':'image/webp'});assert.equal(image.status,201);assert.match(image.data.url,/^\/uploads\//);
  const body={brandId:brand.data.id,name:'Polo de prueba',category:'Polos',description:'Modelo nuevo',price:145,comparePrice:179,images:[image.data.url],status:'active',featured:true,variants:[{sku:'TEST-M-AZ',size:'M',color:'Azul',stock:8,threshold:2},{sku:'TEST-XL-AZ',size:'XL',color:'Azul',stock:0,threshold:3}]};
  const product=await call('/api/admin/products','POST',body);assert.equal(product.status,201);
  assert.equal((await call('/api/admin/products','POST',body)).status,400);
  r=await call('/api/catalog');assert.equal(r.data.products.length,28);assert.equal(r.data.products.find(p=>p.id===product.data.id).images[0],image.data.url);
  const photos=await call('/api/admin/media');assert.equal(photos.status,200);assert.equal(photos.data.media.length,27);
  assert.equal((await fetch(base+photos.data.media[0].url)).status,200);
  const nautica=r.data.products.find(p=>p.name==='Polo Nautica 1');
  const updated=await call('/api/admin/products/'+nautica.id,'PUT',{...nautica,price:120,showPrice:true});
  assert.equal(updated.status,200);assert.equal(updated.data.showPrice,true);assert.equal(updated.data.stockKnown,false);
  r=await call('/api/catalog');assert.equal(r.data.products.find(p=>p.id===nautica.id).price,120);
  assert.equal((await call('/api/admin/products/'+nautica.id,'PUT',{...updated.data,showPrice:false})).status,200);
  r=await call('/api/admin/stock','POST',{productId:product.data.id,variantId:product.data.variants[0].id,stock:2,reason:'Venta confirmada',note:'Venta 01'});assert.equal(r.status,200);
  r=await call('/api/admin/state');assert.equal(r.data.products.find(p=>p.id===product.data.id).variants[0].stock,2);assert.equal(r.data.movements[0].delta,-6);
  r=await call('/api/admin/settings','PUT',{whatsapp:'51999999999',instagram:'',announcement:'Nueva temporada',heroTitle:'Estilo propio',heroText:'Prendas para él'});assert.equal(r.status,200);
  r=await call('/api/catalog');assert.equal(r.data.settings.whatsapp,'51999999999');
  const csv='marca,categoria,producto,descripcion,precio,color,talla,sku,stock,minimo,estado\nColección Norte,Polos,Polo de prueba,Modelo nuevo,145,Azul,M,TEST-M-AZ,5,2,active';
  r=await call('/api/admin/import','POST',{csv});assert.equal(r.status,200);assert.equal(r.data.imported,1);
  r=await call('/api/admin/state');assert.equal(r.data.products.find(p=>p.id===product.data.id).variants[0].stock,5);
  assert.equal(r.data.settings.whatsapp,'51999999999');
  child.kill();await new Promise(resolve=>child.once('exit',resolve));cookie='';await launch();
  assert.equal((await call('/api/admin/state')).status,401);
  r=await call('/api/auth/login','POST',{username:'propietaria',password:'UnaClaveSegura123!'});assert.equal(r.status,200);cookie=r.headers.get('set-cookie').split(';')[0];
  r=await call('/api/admin/state');assert.equal(r.data.products.find(p=>p.id===product.data.id).variants[0].stock,5);
  r=await call('/api/admin/products/'+product.data.id,'DELETE');assert.equal(r.status,200);
  r=await call('/api/catalog');assert.equal(r.data.products.length,27);
  r=await call('/api/admin/brands/'+brand.data.id,'DELETE');assert.equal(r.status,400);
  r=await call('/api/admin/products/'+product.data.id+'/permanent','DELETE');assert.equal(r.status,200);
  r=await call('/api/admin/brands/'+brand.data.id,'DELETE');assert.equal(r.status,200);
  r=await call('/api/admin/password','POST',{current:'UnaClaveSegura123!',next:'OtraClaveSegura456!'});assert.equal(r.status,200);
  assert.equal((await call('/api/admin/state')).status,401);
  r=await call('/api/auth/login','POST',{username:'propietaria',password:'OtraClaveSegura456!'});assert.equal(r.status,200);
});

test('actualiza una tienda existente sin borrar cuenta, stock ni fotos propias', async t => {
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'leyva-upgrade-'));
  fs.cpSync(path.join(__dirname,'..','public'),path.join(temp,'public'),{recursive:true});
  fs.copyFileSync(path.join(__dirname,'..','server.js'),path.join(temp,'server.js'));
  fs.mkdirSync(path.join(temp,'data'));
  const salt='1234567890abcdef', hash=crypto.scryptSync('ClaveExistente123!',salt,64).toString('hex');
  const state={version:1,admin:{username:'dueña',salt,hash},settings:{whatsapp:'51988888888',announcement:'Mi tienda',heroTitle:'Mi portada',heroText:'Mi descripción',instagram:''},
    brands:[{id:'demo-brand',name:'Leyva Selection',slug:'leyva-selection',image:'/assets/look-1.webp',active:true,demo:true},{id:'nautica',name:'Nautica',slug:'nautica',image:'/assets/look-1.webp',active:true,demo:false}],
    products:[{id:'demo-product',brandId:'demo-brand',name:'Polo de muestra',category:'Polos',images:['/assets/look-1.webp'],status:'active',demo:true,price:90,variants:[],createdAt:'2026-01-01',updatedAt:'2026-01-01'},
      {id:'real-product',brandId:'nautica',name:'Polo Nautica 1',category:'Polos',images:['/assets/catalog/29.webp'],status:'active',demo:false,price:95,variants:[{id:'variant',sku:'NAU-1-M',color:'Azul',size:'M',stock:4,threshold:2}],createdAt:'2026-01-01',updatedAt:'2026-01-01'}],movements:[]};
  fs.writeFileSync(path.join(temp,'data','store.json'),JSON.stringify(state));
  const port=await freePort(),base=`http://127.0.0.1:${port}`;
  let child=spawn(process.execPath,['server.js'],{cwd:temp,env:{...process.env,PORT:String(port)},stdio:['ignore','pipe','pipe']});
  t.after(()=>{child?.kill();fs.rmSync(temp,{recursive:true,force:true});});
  await ready(child);
  let catalog=await (await fetch(base+'/api/catalog')).json();
  assert.equal(catalog.products.length,27);
  assert.ok(!catalog.products.some(p=>p.id==='demo-product'));
  assert.equal(catalog.products.filter(p=>p.images.includes('/assets/catalog/29.webp')).length,1);
  assert.equal(catalog.brands.find(b=>b.name==='Nautica').image,'/assets/catalog/29.webp');
  const original=catalog.products.find(p=>p.id==='real-product');
  assert.equal(original.variants[0].stock,4);assert.equal(original.price,95);
  assert.equal(catalog.settings.whatsapp,'51946241293');
  const login=await fetch(base+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'dueña',password:'ClaveExistente123!'})});
  assert.equal(login.status,200);
  child.kill();await new Promise(resolve=>child.once('exit',resolve));
  child=spawn(process.execPath,['server.js'],{cwd:temp,env:{...process.env,PORT:String(port)},stdio:['ignore','pipe','pipe']});await ready(child);
  catalog=await (await fetch(base+'/api/catalog')).json();assert.equal(catalog.products.length,27);
  assert.equal(catalog.settings.whatsapp,'51946241293');
});
