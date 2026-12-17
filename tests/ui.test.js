const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('los formularios de marcas y productos se abren sin errores y el precio se controla en productos', () => {
  const elements = new Map();
  function element(selector) {
    if (!elements.has(selector)) elements.set(selector, {
      innerHTML: '', textContent: '', value: '', dataset: {},
      classList: { add() {}, remove() {}, toggle() {} },
      addEventListener() {}, showModal() {}, close() {}
    });
    return elements.get(selector);
  }
  const context = vm.createContext({
    document: { querySelector: element, querySelectorAll: () => [], addEventListener() {} },
    fetch: async () => ({ ok: true, json: async () => ({ authenticated: false, setup: true }) }),
    Intl, Date, setTimeout, clearTimeout, console, location: { reload() {} }
  });
  const code = fs.readFileSync(path.join(__dirname, '..', 'public', 'admin.js'), 'utf8');
  vm.runInContext(code, context);
  vm.runInContext("db.brands=[{id:'brand',name:'Nautica',image:'/assets/catalog/29.webp',active:true}];brandEditor('brand')", context);
  assert.match(element('#editorContent').innerHTML, /name="description"/);
  assert.doesNotMatch(element('#editorContent').innerHTML, /name="showPrice"/);
  vm.runInContext("db.products=[{id:'product',brandId:'brand',name:'Polo Nautica 1',category:'Polos',price:0,showPrice:false,stockKnown:false,images:['/assets/catalog/29.webp'],variants:[]}];productEditor('product')", context);
  assert.match(element('#editorContent').innerHTML, /name="showPrice"/);
  assert.match(element('#editorContent').innerHTML, /Consultar precio/);
});
