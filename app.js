'use strict';

const { cats, stores, products } = window.SHAARAWI_CATALOG;
const official = 'https://www.shaarawi.store/';
const support = 'https://wa.me/972569704442';
const storageKey = 'shaarawi-cart-v1';
const storePageSize = 8;
const icons = {
  arrow: '<path d="M20 12H4m6-6-6 6 6 6"/>',
  bag: '<path d="M5 8h14l2 13H3L5 8Zm4 2V6a3 3 0 0 1 6 0v4"/>',
  pin: '<path d="M20 10c0 5-8 11-8 11s-8-6-8-11a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  edit: '<path d="M13 5H5v15h15v-8M9 15l4-1L21 6l-3-3-8 8-1 4Z"/>',
  search: '<circle cx="10.8" cy="10.8" r="6.5"/><path d="m16 16 4 4"/>',
  shop: '<path d="M4 11v9h16v-9M3 7l2-4h14l2 4v4H3V7Zm6 13v-5h6v5M3 7h18"/>',
  bike: '<circle cx="5.5" cy="17" r="3.5"/><circle cx="18.5" cy="17" r="3.5"/><path d="m5.5 17 4-8 3 8h-7m7 0 4-10h-3m-6 2h4m5-2 2 10"/>',
  chat: '<path d="M20 11.5a8 8 0 0 1-8 8 8 8 0 0 1-3.5-.8L4 20l1.1-4.3a8 8 0 1 1 14.9-4.2Z"/><path d="M9 12h6"/>'
};

const categoryList = document.querySelector('#category-list');
const search = document.querySelector('#search');
const grid = document.querySelector('#store-grid');
const dialog = document.querySelector('#dialog');
const content = document.querySelector('#dialog-content');
const count = document.querySelector('#cart-count');
const toast = document.querySelector('#toast');
const moreStores = document.querySelector('#more-stores');
const storeById = new Map(stores.map(store => [store.id, store]));
const productById = new Map(products.map(product => [product.id, product]));
const productsByStore = new Map(stores.map(store => [store.id, []]));
const money = new Intl.NumberFormat('en', { maximumFractionDigits: 2 });
const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

const categoryPriority = [6, 7, 14, 11, 57];

let categoryId = null;
let storeLimit = storePageSize;
let dialogTrigger = null;
let savedStoreScroll = 0;
let savedProductId = null;
let toastTimer;

function icon(name) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => entities[character]);
}

function normalize(value) {
  return value.normalize('NFKD').replace(/[\u064b-\u065f\u0670ـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').toLowerCase().trim();
}

function searchTerms(value) {
  return normalize(value).split(/\s+/).filter(Boolean);
}

function matches(value, terms) {
  return terms.every(term => value.includes(term));
}

function price(amount) {
  return `<bdi class="price">₪${money.format(amount)}</bdi>`;
}

function productPrice(product) {
  if (!product.available) return 'غير متوفر في الكتالوج';
  if (product.range) return product.range.map(price).join(' – ');
  return product.base === null ? 'السعر على الموقع الرسمي' : price(product.base);
}

function external(url, label, style = 'outline') {
  return `<a class="button ${style}" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${label} ${icon('arrow')}</a>`;
}

for (const product of products) productsByStore.get(product.store).push(product);
for (const element of document.querySelectorAll('[data-icon]')) element.innerHTML = icon(element.dataset.icon);

const featured = [51, 31, 45, 47, 49, 54, 50, 55];
const orderedStores = [...featured.map(id => storeById.get(id)), ...stores.filter(store => !featured.includes(store.id))];
const productSearch = new Map(products.map(product => [product.id, normalize(`${product.name} ${product.group} ${product.description}`)]));
const storeSearch = new Map(stores.map(store => [store.id, normalize(`${store.name} ${store.category} ${store.description}`)]));

function matchingProducts(store, terms) {
  const menu = productsByStore.get(store.id);
  if (!terms.length || matches(storeSearch.get(store.id), terms)) return menu;
  return menu.filter(product => matches(`${storeSearch.get(store.id)} ${productSearch.get(product.id)}`, terms));
}

function renderStores() {
  const terms = searchTerms(search.value);
  const category = cats.find(item => item.id === categoryId);
  const results = orderedStores.filter(store => {
    if (category && store.category !== category.name) return false;
    return matches(storeSearch.get(store.id), terms) || matchingProducts(store, terms).length > 0;
  });
  document.querySelector('#store-title').textContent = category?.name ?? 'مطاعم ومتاجر الشعراوية';
  document.querySelector('#result-summary').textContent = results.length ? `${results.length} متجر متاح للتصفّح` : 'لا توجد متاجر مطابقة.';
  for (const button of categoryList.querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(Number(button.dataset.id) === categoryId));
  }
  grid.innerHTML = results.slice(0, storeLimit).map(store => {
    const number = matchingProducts(store, terms).length;
    return `<article>
      <button type="button" class="store-card" data-action="store" data-id="${store.id}">
        <span class="store-image">${icon('shop')}<img src="assets/store-${store.id}.webp" ${[46, 49, 51, 56].includes(store.id) ? 'class="fallback-logo"' : ''} alt="" width="320" height="190" loading="lazy"></span>
        <span class="store-info">
          <span class="store-type">${escapeHtml(store.category)}</span>
          <strong class="store-name">${escapeHtml(store.name)}</strong>
          <span class="store-details"><span>${number ? `${number} صنف في الكتالوج` : 'افتح القائمة الرسمية'}</span>${icon('arrow')}</span>
        </span>
      </button>
    </article>`;
  }).join('') || `<div class="empty">${terms.length
    ? '<button class="button outline" type="button" data-action="clear">مسح البحث</button>'
    : external(category?.url ?? official, 'تصفّح على الموقع الرسمي')}</div>`;
  moreStores.hidden = results.length <= storeLimit;
}

categoryList.innerHTML = [...cats].sort((a, b) => {
  const rank = id => categoryPriority.includes(id) ? categoryPriority.indexOf(id) : categoryPriority.length;
  return rank(a.id) - rank(b.id);
}).map(category => `<button class="category" type="button" data-action="category" data-id="${category.id}" aria-pressed="false">
  <span class="category-icon">${category.icon}</span><span>${escapeHtml(category.name)}</span>
</button>`).join('');

function selectCategory(id) {
  categoryId = categoryId === id ? null : id;
  search.value = '';
  storeLimit = storePageSize;
  renderStores();
  document.querySelector('#stores').scrollIntoView();
}

function showDialog(title, body) {
  if (!dialog.open) {
    dialogTrigger = document.activeElement;
    dialog.showModal();
  }
  content.innerHTML = `<h2 id="dialog-title" tabindex="-1">${escapeHtml(title)}</h2>${body}`;
  content.querySelector('h2').focus();
  dialog.scrollTop = 0;
}

dialog.addEventListener('close', () => dialogTrigger?.focus({ preventScroll: true }));
dialog.addEventListener('click', event => {
  if (event.target !== dialog) return;
  const bounds = dialog.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
});

function showStore(id, filter = true) {
  const store = storeById.get(id);
  const terms = filter ? searchTerms(search.value) : [];
  const menu = matchingProducts(store, terms);
  const groups = new Map();
  for (const product of menu) {
    if (!groups.has(product.group)) groups.set(product.group, []);
    groups.get(product.group).push(product);
  }
  const list = [...groups].map(([group, items]) => `<h3 class="menu-group">${escapeHtml(group)}</h3>
    ${items.map(product => `<div class="menu-row"><div><strong>${escapeHtml(product.name)}</strong><small>${productPrice(product)}</small></div>
    <button class="button outline" type="button" data-action="product" data-id="${product.id}" aria-label="تفاصيل ${escapeHtml(product.name)}">التفاصيل</button></div>`).join('')}`).join('');
  showDialog(store.name, `
    <p class="dialog-intro">${escapeHtml(store.description)}</p>
    <div class="dialog-actions">${external(store.url, 'القائمة الرسمية', 'primary')}
    ${terms.length && menu.length < productsByStore.get(id).length ? `<button class="button outline" type="button" data-action="full-menu" data-id="${id}">عرض كل الأصناف</button>` : ''}</div>
    ${list || '<p class="muted">تصفّح الأصناف المتاحة في القائمة الرسمية.</p>'}`);
  content.dataset.filter = String(filter);
}

function selectionFor(product, selections) {
  if (!Array.isArray(selections) || selections.length !== product.options.length) return null;
  const selected = [];
  for (const [index, group] of product.options.entries()) {
    const indexes = selections[index];
    if (!Array.isArray(indexes) || new Set(indexes).size !== indexes.length || indexes.length > group.max || (group.required && !indexes.length)) return null;
    for (const itemIndex of indexes) {
      if (!Number.isInteger(itemIndex) || !group.items[itemIndex]) return null;
      selected.push(group.items[itemIndex]);
    }
  }
  const full = selected.find(item => item.full);
  const base = full?.price ?? product.base;
  return { selected, total: base === null ? null : base + selected.filter(item => !item.full).reduce((sum, item) => sum + item.price, 0) };
}

function readCart() {
  try {
    const entries = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
    if (!Array.isArray(entries)) return [];
    return entries.filter(entry => {
      const product = productById.get(entry?.id);
      return product?.available && Number.isInteger(entry.quantity) && entry.quantity >= 1 && entry.quantity <= 99 && selectionFor(product, entry.selections)?.total != null;
    });
  } catch {
    return [];
  }
}

const cart = readCart();

function updateCart() {
  count.textContent = cart.reduce((sum, entry) => sum + entry.quantity, 0);
  try {
    localStorage.setItem(storageKey, JSON.stringify(cart));
  } catch {
    // The cart remains usable in memory when browser storage is disabled.
  }
}

function showProduct(id) {
  const product = productById.get(id);
  const back = `<button class="button outline" type="button" data-action="back-to-store" data-id="${product.store}">رجوع للقائمة</button>`;
  const header = `<p class="dialog-intro">${productPrice(product)} ${escapeHtml(product.description)}</p>`;
  if (!product.available || (product.base === null && !product.range)) {
    showDialog(product.name, header + `<div class="dialog-actions">${external(product.url, 'عرض الصنف رسميًا', 'primary')}${back}</div>`);
    return;
  }
  const options = product.options.map((group, index) => {
    const single = group.max === 1;
    return `<fieldset class="option-group">
      <legend>${escapeHtml(group.name)} · ${group.required ? 'مطلوب' : 'اختياري'} · حتى ${group.max}</legend>
      ${single && !group.required ? `<label><input type="radio" name="option-${index}" value="" checked> بدون اختيار</label>` : ''}
      ${group.items.map((item, itemIndex) => `<label>
        <input type="${single ? 'radio' : 'checkbox'}" name="option-${index}" value="${itemIndex}" ${single && group.required ? 'required' : ''}>
        ${escapeHtml(item.name)} ${item.full ? price(item.price) : item.price ? `+ ${price(item.price)}` : ''}
      </label>`).join('')}
    </fieldset>`;
  }).join('');
  showDialog(product.name, `${header}
    <form id="product-form" data-id="${product.id}">
      ${options}
      <p id="product-total" role="status"></p>
      <p class="form-error" id="product-error" role="alert" hidden></p>
      <div class="dialog-actions"><button type="submit" class="button primary">أضف للسلة ${icon('bag')}</button>${back}</div>
    </form>`);
  updateProductPrice(content.querySelector('form'));
}

function formChoices(form, product) {
  const data = new FormData(form);
  return product.options.map((_, index) => data.getAll(`option-${index}`).filter(value => value !== '').map(Number));
}

function updateProductPrice(form) {
  const product = productById.get(Number(form.dataset.id));
  const selection = selectionFor(product, formChoices(form, product));
  document.querySelector('#product-total').innerHTML = selection?.total != null ? `سعر الصنف ${price(selection.total)}` : 'أكمل الخيارات لحساب السعر.';
}

function addProduct(form) {
  const product = productById.get(Number(form.dataset.id));
  const selections = formChoices(form, product);
  const selection = selectionFor(product, selections);
  const error = form.querySelector('#product-error');
  if (selection?.total == null) {
    error.textContent = 'راجع الخيارات المطلوبة والحد الأقصى لكل مجموعة.';
    error.hidden = false;
    return;
  }
  const entry = cart.find(item => item.id === product.id && JSON.stringify(item.selections) === JSON.stringify(selections));
  if (entry?.quantity === 99) {
    error.textContent = 'وصلت للحد الأقصى لهذا الصنف في السلة.';
    error.hidden = false;
    return;
  }
  if (entry) entry.quantity += 1;
  else cart.push({ id: product.id, selections, quantity: 1 });
  updateCart();
  showCart();
  toast.textContent = 'انضاف الصنف للسلة';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.textContent = ''; }, 2600);
}

function showCart() {
  let total = 0;
  const rows = cart.map((entry, index) => {
    const product = productById.get(entry.id);
    const selection = selectionFor(product, entry.selections);
    const subtotal = selection.total * entry.quantity;
    total += subtotal;
    return `<div class="cart-row">
      <div><strong>${escapeHtml(product.name)}</strong>
        <small>${escapeHtml([storeById.get(product.store).name, ...selection.selected.map(item => item.name)].join(' · '))}</small>
        <small><a class="text-link" href="${escapeHtml(product.url)}" target="_blank" rel="noopener noreferrer">افتح الصنف للطلب ${icon('arrow')}</a></small>
      </div>
      <div class="quantity">
        <button type="button" data-action="decrease" data-id="${index}" aria-label="${entry.quantity === 1 ? 'حذف الصنف' : 'تقليل الكمية'}">−</button>
        <strong>${entry.quantity}</strong>
        <button type="button" data-action="increase" data-id="${index}" aria-label="زيادة الكمية" ${entry.quantity >= 99 ? 'disabled' : ''}>+</button>
        ${price(subtotal)}
      </div>
    </div>`;
  }).join('');
  showDialog('سلّتك', rows
    ? `<p class="dialog-intro">هذه قائمة محفوظة على جهازك. لإرسال الطلب، افتح الأصناف وأضفها إلى سلة الموقع الرسمي.</p>
      ${rows}<p><strong>المجموع التقريبي ${price(total)}</strong></p>
      <div class="dialog-actions">${external(official, 'انتقل لموقع الطلب الرسمي', 'primary')}</div>`
    : '<p class="dialog-intro">السلة فارغة.</p><button class="button primary" type="button" data-action="close">تابع التسوّق</button>');
}

function changeQuantity(index, delta) {
  const entry = cart[index];
  entry.quantity += delta;
  if (!entry.quantity) cart.splice(index, 1);
  updateCart();
  showCart();
  const next = content.querySelector(`[data-action="${delta < 0 ? 'decrease' : 'increase'}"][data-id="${index}"]`);
  if (next && !next.disabled) next.focus({ preventScroll: true });
}

function showSpecial() {
  showDialog('توصاية خاصة', `
    <p class="dialog-intro">اكتب توصايتك وافتح محادثة مع دعم الشعراوية للاستفسار عن إمكانية تنفيذها.</p>
    <form id="special-form">
      <label class="form-field">شو بدّك؟<textarea rows="3" name="request" maxlength="500" required placeholder="اكتب تفاصيل توصايتك"></textarea></label>
      <button class="button primary" type="submit">افتح واتساب ${icon('arrow')}</button>
    </form>`);
}

function showHelp() {
  showDialog('مساعد المتجر', `
    <p class="dialog-intro">ابحث باسم الصنف أو المتجر في الكتالوج.</p>
    <form id="help-form">
      <label class="form-field">متجر أو صنف<input type="search" name="query" required placeholder="مثلاً مطعم بيسترو أو برغر"></label>
      <div class="dialog-actions"><button class="button primary" type="submit">ابحث ${icon('search')}</button>
      ${external(support, 'تواصل مع الدعم')}</div>
    </form>`);
}

document.addEventListener('click', event => {
  const trigger = event.target.closest('[data-action]');
  if (!trigger) return;
  const id = Number(trigger.dataset.id);
  switch (trigger.dataset.action) {
    case 'category': selectCategory(id); break;
    case 'all':
      categoryId = null;
      search.value = '';
      storeLimit = Infinity;
      renderStores();
      break;
    case 'more': {
      const firstNew = storeLimit;
      storeLimit += storePageSize;
      renderStores();
      grid.querySelectorAll('button')[firstNew]?.focus();
      break;
    }
    case 'clear':
      search.value = '';
      renderStores();
      search.focus();
      break;
    case 'store': showStore(id); break;
    case 'full-menu': showStore(id, false); break;
    case 'product':
      savedStoreScroll = dialog.scrollTop;
      savedProductId = id;
      showProduct(id);
      break;
    case 'back-to-store': {
      showStore(id, content.dataset.filter === 'true');
      content.querySelector(`[data-action="product"][data-id="${savedProductId}"]`)?.focus({ preventScroll: true });
      dialog.scrollTop = savedStoreScroll;
      break;
    }
    case 'cart': showCart(); break;
    case 'increase': changeQuantity(id, 1); break;
    case 'decrease': changeQuantity(id, -1); break;
    case 'special': showSpecial(); break;
    case 'help': showHelp(); break;
    case 'close': dialog.close(); break;
  }
});

search.addEventListener('input', () => {
  storeLimit = storePageSize;
  renderStores();
});

dialog.addEventListener('change', event => {
  const form = event.target.closest('#product-form');
  if (!form) return;
  form.querySelector('#product-error').hidden = true;
  updateProductPrice(form);
});

dialog.addEventListener('submit', event => {
  event.preventDefault();
  const form = event.target;
  if (form.id === 'product-form') {
    addProduct(form);
    return;
  }
  const input = form.querySelector('textarea, input');
  const value = input.value.trim();
  if (!value) {
    input.focus();
    return;
  }
  if (form.id === 'special-form') {
    window.open(`${support}?text=${encodeURIComponent(`مرحبا، بدي أستفسر عن توصاية خاصة: ${value}`)}`, '_blank', 'noopener,noreferrer');
    return;
  }
  categoryId = null;
  storeLimit = storePageSize;
  search.value = value;
  renderStores();
  dialog.close();
  dialogTrigger = search;
  search.focus();
});

updateCart();
renderStores();
