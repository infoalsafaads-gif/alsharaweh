'use strict';

const { date, cats, stores, products } = window.SHAARAWI_CATALOG;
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
const menuView = document.querySelector('#menu-view');
const homeView = document.querySelector('#home-view');
const menuSearch = document.querySelector('#menu-search');
const menuGroups = document.querySelector('#menu-groups');
const menuProducts = document.querySelector('#menu-products');
const globalProducts = document.querySelector('#global-products');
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
let activeStore = null;
let activeGroup = '';
let toastTimer;
let assistantSession = null;
let assistantAttempt = 0;
let answerTimeout;
let pendingQuestion = '';

function icon(name) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => entities[character]);
}

function normalize(value) {
  return value.normalize('NFKD').replace(/[\u064b-\u065f\u0670ـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').toLowerCase().trim();
}

function searchTerms(value) {
  return normalize(value).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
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
  const foundProducts = terms.length ? results.flatMap(store => matchingProducts(store, terms)) : [];
  globalProducts.hidden = !terms.length;
  document.querySelector('#global-product-list').innerHTML = terms.length ? productRows(foundProducts, true) : '';
  grid.innerHTML = results.slice(0, storeLimit).map(store => {
    const number = matchingProducts(store, terms).length;
    return `<article>
      <a class="store-card" href="#store-${store.id}">
        <span class="store-image">${icon('shop')}<img src="assets/store-${store.id}.webp" ${[46, 49, 51, 56].includes(store.id) ? 'class="fallback-logo"' : ''} alt="" width="320" height="190" loading="lazy"></span>
        <span class="store-info">
          <span class="store-type">${escapeHtml(store.category)}</span>
          <strong class="store-name">${escapeHtml(store.name)}</strong>
          <span class="store-details"><span>${number ? `${number} صنف في الكتالوج` : 'افتح القائمة الرسمية'}</span>${icon('arrow')}</span>
        </span>
      </a>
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

dialog.addEventListener('close', () => {
  stopAssistant();
  dialogTrigger?.focus({ preventScroll: true });
});
dialog.addEventListener('click', event => {
  if (event.target !== dialog) return;
  const bounds = dialog.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
});

function productRows(list, includeStore = false) {
  return list.map(product => `<div class="menu-row">
    <div><strong>${escapeHtml(product.name)}</strong><small>${includeStore ? escapeHtml(storeById.get(product.store).name) + ' · ' : ''}${productPrice(product)}</small></div>
    <button class="button outline" type="button" data-action="product" data-id="${product.id}" aria-label="تفاصيل ${escapeHtml(product.name)}">التفاصيل</button>
  </div>`).join('') || '<p class="empty">لا توجد أصناف مطابقة في الكتالوج.</p>';
}

function renderMenu() {
  if (!activeStore) return;
  const terms = searchTerms(menuSearch.value);
  const items = productsByStore.get(activeStore.id).filter(product =>
    (!activeGroup || product.group === activeGroup) && matches(productSearch.get(product.id), terms));
  document.querySelector('#menu-count').textContent = `${items.length} صنف`;
  for (const button of menuGroups.querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button.dataset.group === activeGroup));
  }
  menuProducts.innerHTML = productRows(items);
}

function renderRoute() {
  const hash = window.location.hash;
  const route = /^#store-(\d+)$/.exec(hash);
  const store = route && storeById.get(Number(route[1]));
  homeView.hidden = Boolean(store);
  menuView.hidden = !store;
  activeStore = store || null;
  if (!store) {
    document.title = 'الشعراوية | مطاعم ومتاجر قريبة منك';
    if (/^#[a-z-]+$/.test(hash)) document.getElementById(hash.slice(1))?.scrollIntoView();
    return;
  }

  document.title = `${store.name} | الشعراوية`;
  document.querySelector('#menu-hero').innerHTML = `
    <div class="menu-copy">
      <p class="store-type">${escapeHtml(store.category)}</p>
      <h1 id="menu-title" tabindex="-1">${escapeHtml(store.name)}</h1>
      <p class="muted">${escapeHtml(store.description)}</p>
      ${external(store.url, 'القائمة الرسمية', 'primary')}
    </div>
    <img src="assets/store-${store.id}.webp" alt="" width="640" height="360">
  `;
  const groups = ['', ...new Set(productsByStore.get(store.id).map(product => product.group))];
  menuGroups.innerHTML = groups.length > 1 ? groups.map(group =>
    `<button class="button outline" type="button" data-action="menu-group" data-group="${escapeHtml(group)}">${escapeHtml(group || 'الكل')}</button>`).join('') : '';
  activeGroup = '';
  menuSearch.value = '';
  renderMenu();
  document.querySelector('#menu-title').focus({ preventScroll: true });
  window.scrollTo({ top: 0, behavior: 'instant' });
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
  const full = selected.filter(item => item.full);
  if (full.length > 1) return null;
  const base = full[0]?.price ?? product.base;
  return { selected, total: base === null ? null : base + selected.filter(item => !item.full).reduce((sum, item) => sum + item.price, 0) };
}

function readCart() {
  try {
    const current = localStorage.getItem(storageKey);
    const entries = current === null ? migrateCart() : JSON.parse(current);
    if (!Array.isArray(entries)) return [];
    return entries.filter(entry => {
      const product = productById.get(entry?.id);
      return product?.available && Number.isInteger(entry.quantity) && entry.quantity >= 1 && selectionFor(product, entry.selections)?.total != null;
    });
  } catch {
    return [];
  }
}

function migrateCart() {
  const old = JSON.parse(localStorage.getItem('shaara-demo-cart-v3') ?? '[]');
  if (!Array.isArray(old)) return [];
  return old.flatMap(entry => {
    const product = productById.get(entry?.id);
    if (!product || !Array.isArray(entry.options)) return [];
    const selections = product.options.map(group => group.items.flatMap((item, index) =>
      entry.options.includes(`${group.name}: ${item.name}`) ? [index] : []));
    const quantity = Number(entry.qty);
    return [{ id: product.id, selections, quantity }];
  });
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
  const back = '<button class="button outline" type="button" data-action="close">رجوع للقائمة</button>';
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
      <label class="form-field product-quantity">الكمية <input name="quantity" type="number" min="1" max="99" value="1" required></label>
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
  const quantity = form.elements.quantity.valueAsNumber;
  document.querySelector('#product-total').innerHTML = selection?.total != null && quantity > 0
    ? `مجموع الصنف ${price(selection.total * quantity)}` : 'أكمل الخيارات لحساب السعر.';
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
  const quantity = form.elements.quantity.valueAsNumber;
  if ((entry?.quantity ?? 0) + quantity > 99) {
    error.textContent = 'وصلت للحد الأقصى لهذا الصنف في السلة.';
    error.hidden = false;
    return;
  }
  if (entry) entry.quantity += quantity;
  else cart.push({ id: product.id, selections, quantity });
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
      <div class="dialog-actions"><button class="button primary" type="submit">افتح واتساب ${icon('arrow')}</button>
      ${external('https://shaarawi.store/special_order.php', 'التوصاية على الموقع الرسمي')}</div>
    </form>`);
}

function showHelp() {
  showDialog('مساعد المتجر', `
    <p class="dialog-intro">اسأل عن صنف أو متجر. بيانات الكتالوج بتاريخ ${escapeHtml(date)}.</p>
    <p class="muted" id="assistant-status" role="status">البحث المحلي في الكتالوج</p>
    <div id="assistant-log" class="assistant-log" role="log" aria-label="المحادثة"></div>
    <form id="help-form">
      <label class="form-field">متجر أو صنف<input type="search" name="query" required placeholder="مثلاً كم سعر تاكو بيسترو؟"></label>
      <div class="dialog-actions"><button class="button primary" type="submit">اسأل ${icon('search')}</button>
      <button class="button outline" type="submit" name="browse">اعرض نتائج البحث</button>
      ${external(support, 'تواصل مع الدعم')}</div>
    </form>
    <details class="assistant-settings">
      <summary>المساعد الذكي</summary>
      <p class="muted">عند التفعيل، تُرسل رسائلك إلى ElevenLabs وقد تُحفظ لمدة 7 أيام. تجنّب كتابة البيانات الشخصية.</p>
      <button class="button outline" type="button" data-action="connect">تفعيل المساعد الذكي</button>
    </details>`);
}

function assistantMatches(query) {
  const ignored = new Set(['كم', 'شو', 'سعر', 'اسعار', 'عندكم', 'بدي', 'من', 'في', 'عن', 'هل', 'عند', 'ايش', 'ممكن', 'مطعم', 'متجر', 'مع', 'اللي', 'يوجد', 'فيه', 'شيكل', 'اريد', 'سعره', 'وين', 'منيو', 'قائمه']);
  const words = searchTerms(query);
  const terms = words.filter(word => !ignored.has(word));
  const tokens = terms.length ? terms : words;
  return {
    stores: stores.filter(store => matches(storeSearch.get(store.id), tokens)).slice(0, 6),
    products: products.filter(product => matches(`${productSearch.get(product.id)} ${storeSearch.get(product.store)}`, tokens)).slice(0, 12)
  };
}

function assistantMessage(text, user = false) {
  const log = document.querySelector('#assistant-log');
  if (!log) return;
  const message = document.createElement('p');
  message.className = user ? 'assistant-message user-message' : 'assistant-message';
  message.textContent = text;
  log.append(message);
  log.scrollTop = log.scrollHeight;
}

function localAnswer(query) {
  const { stores: matches, products: items } = assistantMatches(query);
  if (items.length) {
    return items.slice(0, 5).map(item => {
      const amount = item.range ? item.range.map(value => `₪${money.format(value)}`).join(' – ') : item.base === null ? 'السعر على الموقع الرسمي' : `₪${money.format(item.base)}`;
      return `${item.name} · ${storeById.get(item.store).name} · ${item.available ? amount : 'غير متوفر في الكتالوج'}`;
    }).join('\n');
  }
  if (matches.length) return matches.map(store => `${store.name} · ${store.description}`).join('\n');
  if (/(توصيل|دلفري|رسوم|واتساب|دعم|تواصل)/.test(normalize(query))) return 'تواصل مع دعم الشعراوية على واتساب 972569704442+ للاستفسار عن التوصيل.';
  return 'ما لقيت صنف مطابق. جرّب اسم الصنف أو المتجر.';
}

function setAssistantStatus(text) {
  const status = document.querySelector('#assistant-status');
  if (status) status.textContent = text;
}

function stopAssistant() {
  assistantAttempt += 1;
  clearTimeout(answerTimeout);
  pendingQuestion = '';
  const session = assistantSession;
  assistantSession = null;
  if (session) void session.endSession().catch(() => {});
}

async function connectAssistant(button) {
  if (assistantSession || button.disabled) return;
  const attempt = ++assistantAttempt;
  button.disabled = true;
  setAssistantStatus('جاري الاتصال بالمساعد الذكي...');
  try {
    const { Conversation } = await import('https://esm.sh/@elevenlabs/client');
    if (attempt !== assistantAttempt) return;
    const session = await Conversation.startSession({
      agentId: 'agent_7801m97z7z4df1mbrryn2r6mekew',
      textOnly: true,
      connectionType: 'websocket',
      clientTools: {
        search_catalog: async ({ query }) => {
          const { stores: matches, products: items } = assistantMatches(String(query ?? ''));
          return {
            date,
            stores: matches.map(store => ({ id: store.id, name: store.name, count: store.count, description: store.description })),
            products: items.map(item => ({
              id: item.id, name: item.name, store: storeById.get(item.store).name, store_id: item.store,
              base_price: item.base, price_range: item.range, available: item.available,
              options: item.options.map(group => ({ name: group.name, required: group.required, max: group.max, choices: group.items }))
            }))
          };
        },
        get_product: async ({ product_id }) => productById.get(Number(product_id)) ?? { error: 'not found' },
        get_store: async ({ store_id }) => {
          const store = storeById.get(Number(store_id));
          if (!store) return { error: 'not found' };
          const menu = productsByStore.get(store.id).map(({ id, name, base, range, available }) => ({ id, name, base, range, available }));
          return { ...store, menu };
        }
      },
      onMessage: message => {
        if (attempt !== assistantAttempt || message.source !== 'ai' || !message.message) return;
        clearTimeout(answerTimeout);
        pendingQuestion = '';
        assistantMessage(message.message);
      },
      onDisconnect: () => {
        if (attempt !== assistantAttempt) return;
        const question = pendingQuestion;
        assistantAttempt += 1;
        assistantSession = null;
        pendingQuestion = '';
        clearTimeout(answerTimeout);
        button.disabled = false;
        setAssistantStatus('البحث المحلي في الكتالوج');
        if (question) assistantMessage(localAnswer(question));
      }
    });
    if (attempt !== assistantAttempt) {
      await session.endSession();
      return;
    }
    assistantSession = session;
    setAssistantStatus('متصل بالمساعد الذكي');
  } catch {
    if (attempt !== assistantAttempt) return;
    button.disabled = false;
    setAssistantStatus('تعذر الاتصال. البحث المحلي متاح.');
  }
}

function askAssistant(input, question) {
  if (pendingQuestion) return;
  assistantMessage(question, true);
  input.value = '';
  if (assistantSession) {
    try {
      pendingQuestion = question;
      assistantSession.sendUserMessage(question);
      answerTimeout = setTimeout(() => {
        stopAssistant();
        const connect = content.querySelector('[data-action="connect"]');
        if (connect) connect.disabled = false;
        setAssistantStatus('انتهت مهلة الاتصال. البحث المحلي متاح.');
        assistantMessage(localAnswer(question));
      }, 15000);
      return;
    } catch {
      stopAssistant();
      const connect = content.querySelector('[data-action="connect"]');
      if (connect) connect.disabled = false;
      setAssistantStatus('تعذر الاتصال. البحث المحلي متاح.');
    }
  }
  assistantMessage(localAnswer(question));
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
      grid.querySelectorAll('.store-card')[firstNew]?.focus();
      break;
    }
    case 'clear':
      search.value = '';
      renderStores();
      search.focus();
      break;
    case 'menu-group':
      activeGroup = trigger.dataset.group;
      renderMenu();
      break;
    case 'product': showProduct(id); break;
    case 'cart': showCart(); break;
    case 'increase': changeQuantity(id, 1); break;
    case 'decrease': changeQuantity(id, -1); break;
    case 'special': showSpecial(); break;
    case 'help': showHelp(); break;
    case 'connect': void connectAssistant(trigger); break;
    case 'close': dialog.close(); break;
  }
});

window.addEventListener('hashchange', renderRoute);
menuSearch.addEventListener('input', renderMenu);
dialog.addEventListener('input', event => {
  if (event.target.name === 'quantity') updateProductPrice(event.target.form);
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
  if (event.submitter?.name !== 'browse') {
    askAssistant(input, value);
    return;
  }
  categoryId = null;
  storeLimit = storePageSize;
  search.value = value;
  renderStores();
  if (activeStore) {
    window.location.hash = '#stores';
    renderRoute();
  }
  dialog.close();
  dialogTrigger = search;
  search.focus();
});

updateCart();
renderStores();
renderRoute();
