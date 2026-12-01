/* NOIR & CREAM — front-end (vanilla JS SPA, hash routing)
   Specialized in 4 Categories: เสื้อยืด, เสื้อโปโล, เสื้อแขนยาว, กางเกง
   Minimalist Cream · White · Noir Theme
*/
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const app = $('#app');
const state = {
  user: null,
  cart: { items: [], count: 0, subtotal: 0 },
  config: {
    free_shipping_min: 1000,
    shipping_fee: 50,
    pay_methods: ['โอนผ่านธนาคาร', 'PromptPay', 'บัตรเครดิต/เดบิต', 'เก็บเงินปลายทาง'],
    categories: ['เสื้อยืด', 'เสื้อโปโล', 'เสื้อแขนยาว', 'กางเกง'],
    contact: { line: '@noircream', phone: '081-234-5678', email: 'contact@noircream.example' }
  }
};

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n) => '฿' + Number(n || 0).toLocaleString('th-TH', { maximumFractionDigits: 0 });
const dt = (s) => (s ? esc(s.slice(0, 16).replace('T', ' ')) : '-');
const STATUS = { pending: 'รอชำระเงิน', paid: 'ชำระแล้ว', shipped: 'กำลังจัดส่ง', completed: 'สำเร็จ', cancelled: 'ยกเลิก' };
const PAY_STATUS = { pending: 'รอชำระ', paid: 'ชำระแล้ว', cancelled: 'ยกเลิก' };
const SHIP_STATUS = { preparing: 'เตรียมจัดส่ง', shipped: 'ส่งออกแล้ว', delivered: 'ส่งถึงแล้ว' };

const _apiCache = new Map();
const _inflightGet = new Map();
const _CACHEABLE_GET_RE = /^\/api\/(categories|config|products(\/|\?|$))/;

function invalidateApiCache() {
  _apiCache.clear();
  _inflightGet.clear();
}

async function api(method, url, body, opts = {}) {
  const isGet = method === 'GET' && !body;
  const cacheable = isGet && !opts.noCache && _CACHEABLE_GET_RE.test(url);
  if (cacheable) {
    const hit = _apiCache.get(url);
    if (hit && Date.now() - hit.t < 20000) return hit.data;
    if (_inflightGet.has(url)) return _inflightGet.get(url);
  }

  const reqPromise = (async () => {
    const r = await fetch(url, {
      method,
      cache: 'no-store',
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      const e = new Error(j.error || 'เกิดข้อผิดพลาด');
      e.status = r.status;
      throw e;
    }
    if (cacheable) {
      _apiCache.set(url, { data: j, t: Date.now() });
    } else if (!isGet && !url.startsWith('/api/coupon/check')) {
      invalidateApiCache();
    }
    return j;
  })();

  if (cacheable) {
    _inflightGet.set(url, reqPromise);
    try { return await reqPromise; }
    finally { _inflightGet.delete(url); }
  }
  return reqPromise;
}

function prefetchProduct(id) {
  if (!id) return;
  const url = '/api/products/' + id;
  if (_apiCache.has(url) || _inflightGet.has(url)) return;
  api('GET', url).catch(() => {});
}

let toastTimer;
function toast(msg, bad = false) {
  const t = $('#toast');
  if (!t) return;
  t.textContent = msg;
  t.className = 'toast show' + (bad ? ' bad' : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.className = 'toast'), 2800);
}

const go = (h) => { location.hash = h; };
const safe = async (fn) => {
  try { return await fn(); }
  catch (e) {
    if (e.status === 401) { go('#/login'); toast('กรุณาเข้าสู่ระบบก่อน', true); }
    else toast(e.message, true);
  }
};

/* ---------- Size Guides Data (ตารางไซส์ 4 หมวดหมู่) ---------- */
const SIZE_GUIDES = {
  'เสื้อยืด': {
    title: 'ตารางเทียบไซส์เสื้อยืด (T-Shirt Size Guide)',
    desc: 'ทรงเรกูลาร์-คอมฟอร์ท ใส่สบาย ผ้าคอตตอน 100% พรีเมียม (หน่วยวัด: นิ้ว)',
    headers: ['ไซส์', 'รอบอก (นิ้ว)', 'ความยาวเสื้อ (นิ้ว)', 'ไหล่กว้าง (นิ้ว)'],
    rows: [
      ['S', '36 – 38', '26.0', '16.5'],
      ['M', '39 – 40', '27.0', '17.5'],
      ['L', '41 – 43', '28.0', '18.5'],
      ['XL', '44 – 46', '29.0', '19.5'],
      ['2XL', '47 – 49', '30.0', '20.5']
    ]
  },
  'เสื้อโปโล': {
    title: 'ตารางเทียบไซส์เสื้อโปโล (Polo Shirt Size Guide)',
    desc: 'ทรงสมาร์ทแคชชวล คอปกทอแน่น ทรงสวยพอดีตัว (หน่วยวัด: นิ้ว)',
    headers: ['ไซส์', 'รอบอก (นิ้ว)', 'ความยาวเสื้อ (นิ้ว)', 'ไหล่กว้าง (นิ้ว)', 'ความยาวแขน (นิ้ว)'],
    rows: [
      ['S', '36 – 38', '26.5', '16.5', '8.0'],
      ['M', '39 – 41', '27.5', '17.5', '8.5'],
      ['L', '42 – 44', '28.5', '18.5', '9.0'],
      ['XL', '45 – 47', '29.5', '19.5', '9.5'],
      ['2XL', '48 – 50', '30.5', '20.5', '10.0']
    ]
  },
  'เสื้อแขนยาว': {
    title: 'ตารางเทียบไซส์เสื้อแขนยาว (Long Sleeve Size Guide)',
    desc: 'ทรงโอเวอร์ไซส์เล็กน้อย ปลายแขนกระชับ ใส่สบายในห้องแอร์และสภาพอากาศทั่วไป (หน่วยวัด: นิ้ว)',
    headers: ['ไซส์', 'รอบอก (นิ้ว)', 'ความยาวเสื้อ (นิ้ว)', 'ไหล่กว้าง (นิ้ว)', 'ความยาวแขน (นิ้ว)'],
    rows: [
      ['S', '38 – 40', '27.0', '17.0', '23.5'],
      ['M', '40 – 42', '28.0', '18.0', '24.5'],
      ['L', '43 – 45', '29.0', '19.0', '25.5'],
      ['XL', '46 – 48', '30.0', '20.0', '26.5'],
      ['2XL', '49 – 51', '31.0', '21.0', '27.5']
    ]
  },
  'กางเกง': {
    title: 'ตารางเทียบไซส์กางเกง (Pants & Trousers Size Guide)',
    desc: 'ทรงกระบอกตรง/ชิโน เอวระดับมาตรฐาน ผ้ายืดหยุ่นเล็กน้อย (หน่วยวัด: นิ้ว)',
    headers: ['ไซส์ (เอว)', 'รอบสะโพก (นิ้ว)', 'ความยาวกางเกง (นิ้ว)', 'รอบต้นขา (นิ้ว)', 'ปลายขา (นิ้ว)'],
    rows: [
      ['28 / S', '36', '38.0', '21.0', '13.0'],
      ['30 / M', '38', '39.0', '22.0', '14.0'],
      ['32 / L', '40', '40.0', '23.0', '14.5'],
      ['34 / XL', '42', '40.5', '24.0', '15.0'],
      ['36 / 2XL', '44', '41.0', '25.0', '15.5']
    ]
  }
};

/* ---------- Product Illustration (SVG Vector เฉพาะ 4 หมวดหมู่) ---------- */
function art(img, color) {
  if (img && (/^https?:\/\//i.test(img) || /^data:image\//i.test(img))) {
    return `<img src="${esc(img)}" alt="" loading="lazy" decoding="async">`;
  }
  const key = (img || '').replace('shape:', '').toLowerCase();
  const fill = color || '#FAF7F2';
  const dark = ['#1A1A1A', '#141414', '#161616', '#2B3447', '#7A5C45', '#000000'].includes(fill.toUpperCase()) || fill.startsWith('#1') || fill.startsWith('#2');
  const stroke = dark ? '#000000' : '#141414';
  const detailStroke = dark ? '#FFFFFF' : '#141414';
  const detailOpacity = dark ? '0.45' : '0.35';

  if (key === 'polo') {
    return `<svg viewBox="0 0 120 120" aria-hidden="true">
      <path d="M32 18 L44 12 L60 16 L76 12 L88 18 L106 38 L92 48 L84 40 L84 108 L36 108 L36 40 L28 48 L14 38 Z" fill="${esc(fill)}" stroke="${stroke}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>
      <path d="M44 12 L56 26 L60 16 L64 26 L76 12" fill="none" stroke="${detailStroke}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M60 26 L60 52" fill="none" stroke="${detailStroke}" stroke-width="1.5" stroke-linecap="round"/>
      <circle cx="60" cy="34" r="1.3" fill="${detailStroke}"/>
      <circle cx="60" cy="44" r="1.3" fill="${detailStroke}"/>
    </svg>`;
  }
  if (key === 'longsleeve' || key === 'sweater' || key === 'shirt') {
    return `<svg viewBox="0 0 120 120" aria-hidden="true">
      <path d="M32 18 L46 12 Q60 22 74 12 L88 18 L108 82 L94 86 L84 56 L84 108 L36 108 L36 56 L26 86 L12 82 Z" fill="${esc(fill)}" stroke="${stroke}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>
      <path d="M46 12 Q60 22 74 12" fill="none" stroke="${detailStroke}" stroke-width="1.5" stroke-linecap="round"/>
      <path d="M14 78 L26 82 M94 82 L106 78" fill="none" stroke="${detailStroke}" stroke-width="1.4" stroke-opacity="${detailOpacity}"/>
    </svg>`;
  }
  if (key === 'pants') {
    return `<svg viewBox="0 0 120 120" aria-hidden="true">
      <path d="M34 14 L86 14 L90 108 L66 108 L60 46 L54 108 L30 108 Z" fill="${esc(fill)}" stroke="${stroke}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>
      <path d="M34 22 L86 22" fill="none" stroke="${detailStroke}" stroke-width="1.4" stroke-opacity="${detailOpacity}"/>
      <path d="M60 22 L60 42" fill="none" stroke="${detailStroke}" stroke-width="1.4" stroke-opacity="${detailOpacity}"/>
      <path d="M38 28 Q44 34 50 28 M82 28 Q76 34 70 28" fill="none" stroke="${detailStroke}" stroke-width="1.2" stroke-opacity="${detailOpacity}"/>
    </svg>`;
  }
  // Default tee (เสื้อยืด)
  return `<svg viewBox="0 0 120 120" aria-hidden="true">
    <path d="M30 16 L44 10 Q60 22 76 10 L90 16 L108 38 L94 48 L86 40 L86 108 L34 108 L34 40 L26 48 L12 38 Z" fill="${esc(fill)}" stroke="${stroke}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>
    <path d="M44 10 Q60 22 76 10" fill="none" stroke="${detailStroke}" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M15 35 L25 43 M95 43 L105 35" fill="none" stroke="${detailStroke}" stroke-width="1.3" stroke-opacity="${detailOpacity}"/>
  </svg>`;
}

const stars = (r, n) => (n ? `<span class="stars">★ ${r} <span class="muted">(${n})</span></span>` : '<span class="stars muted">ยังไม่มีรีวิว</span>');
const heartSvg = '<svg viewBox="0 0 24 24"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 2.8 5 6.2 5c2 0 3.4 1 4.3 2.4h3C14.4 6 15.8 5 17.8 5c3.4 0 5.3 3.4 3.8 6.8C19.5 16.4 12 21 12 21z"/></svg>';

function card(p) {
  const out = p.stock === 0;
  const price = p.min_price === p.max_price ? money(p.min_price) : `${money(p.min_price)} – ${money(p.max_price)}`;
  const colors = Array.isArray(p.colors) ? p.colors : [];
  const initImg = p.image_url;
  return `<article class="card ${out ? 'is-out' : ''}">
    <button class="heart ${p.wished ? 'on' : ''}" aria-label="เพิ่มในรายการโปรด" aria-pressed="${p.wished ? 'true' : 'false'}" onclick="A.wish(${p.product_id}, this)">${heartSvg}</button>
    <a href="#/product/${p.product_id}" onpointerenter="prefetchProduct(${p.product_id})" onpointerdown="prefetchProduct(${p.product_id})">
      <div class="img">${p.is_featured ? '<span class="tag">แนะนำ</span>' : ''}${out ? '<span class="tag out">สินค้าหมด</span>' : ''}<span class="card-art" style="display:contents">${art(initImg)}</span></div>
      <h3>${esc(p.name)}</h3>
      <div class="cat-name">${esc(p.category)}</div>
      <div class="price">${price}</div>
      ${stars(p.rating, p.review_count)}
    </a>
    ${colors.length > 1 || colors.some((c) => c.image_url) ? `
      <div class="card-swatches" aria-label="เลือกดูสี">
        ${colors.slice(0, 6).map((c, idx) => `<button type="button" class="card-swatch ${idx === 0 ? 'on' : ''}" style="background:${esc(c.color_hex || '#EADFC8')}" title="${esc(c.color)}" aria-label="ดูสี ${esc(c.color)}" data-img="${esc(c.image_url || p.image_url || '')}" data-hex="${esc(c.color_hex || '#FAF7F2')}" onclick="A.previewCardColor(event, this)"></button>`).join('')}
        ${colors.length > 6 ? `<span class="card-swatch-more">+${colors.length - 6}</span>` : ''}
      </div>
    ` : ''}
  </article>`;
}

/* ---------- Chrome (Header, Nav, Topbar) ---------- */
function renderChrome() {
  const top = $('#topbar');
  if (top) {
    top.innerHTML = `<span>ส่งฟรีเมื่อซื้อครบ ${money(state.config.free_shipping_min)} · เปลี่ยนไซส์ได้ภายใน 7 วัน · โค้ด <b>WELCOME10</b> ลด 10%</span>`;
  }
  const u = state.user;
  let h = `<button type="button" class="icon-btn" onclick="A.toggleQuickSearch()" aria-label="ค้นหาสินค้า" title="ค้นหาสินค้า"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg></button>`;
  if (u?.role === 'customer') {
    h += `<a class="icon-btn hide-mobile" href="#/wishlist" aria-label="รายการโปรด">♡ <span class="lbl">โปรด</span></a>
      <a class="icon-btn hide-mobile" href="#/orders">📦 <span class="lbl">คำสั่งซื้อ</span></a>
      <a class="icon-btn" href="#/account" aria-label="บัญชีของฉัน">👤 <span class="lbl">${esc(u.first_name)}</span></a>`;
  } else if (u?.role === 'admin') {
    const shortName = String(u.name || '').trim().split(/\s+/)[0] || u.name;
    h += `<a class="icon-btn" href="#/admin" style="font-weight:500;background:var(--cream-2)">⚙️ <span class="lbl">จัดการร้าน</span></a>
      <a class="icon-btn hide-mobile" href="#/wishlist" aria-label="รายการโปรด" title="รายการโปรด (ทดลองซื้อ)">♡</a>
      <a class="icon-btn hide-mobile" href="#/orders" aria-label="คำสั่งซื้อ" title="คำสั่งซื้อ (โหมดทดลองซื้อ)">📦 <span class="lbl">ออเดอร์</span></a>
      <a class="icon-btn hide-mobile" href="#/account" title="${esc(u.name)}">👤 <span class="lbl">${esc(shortName)}</span></a>`;
  } else {
    h += `<a class="icon-btn" href="#/login">👤 <span class="lbl">เข้าสู่ระบบ</span></a><a class="btn sm hide-mobile" href="#/register">สมัครสมาชิก</a>`;
  }
  h += `<a class="icon-btn" href="#/cart" aria-label="ตะกร้า">🛍️ <span class="lbl">ตะกร้า</span>${state.cart.count ? `<span class="badge">${state.cart.count}</span>` : ''}</a>`;
  if (u) {
    h += `<button class="icon-btn hide-mobile" onclick="A.logout()" title="ออกจากระบบ">ออก</button>`;
  }
  $('#actions').innerHTML = h;

  const mobUser = $('#mobileUserActions');
  if (mobUser) {
    if (u?.role === 'customer') {
      mobUser.innerHTML = `
        <a href="#/account" onclick="A.toggleMobileMenu()">👤 บัญชีของฉัน (${esc(u.first_name)})</a>
        <a href="#/orders" onclick="A.toggleMobileMenu()">📦 คำสั่งซื้อของฉัน</a>
        <a href="#/wishlist" onclick="A.toggleMobileMenu()">♡ รายการโปรด</a>
        <a href="#/cart" onclick="A.toggleMobileMenu()">🛍️ ตะกร้าสินค้า (${state.cart.count} ชิ้น)</a>
        <button class="btn ghost sm block" style="margin-top:8px" onclick="A.toggleMobileMenu(); A.logout()">ออกจากระบบ</button>
      `;
    } else if (u?.role === 'admin') {
      mobUser.innerHTML = `
        <a href="#/admin" onclick="A.toggleMobileMenu()">⚙️ ระบบจัดการร้านค้า (Admin)</a>
        <a href="#/account" onclick="A.toggleMobileMenu()">👤 บัญชีผู้ดูแล (${esc(u.name)})</a>
        <a href="#/orders" onclick="A.toggleMobileMenu()">📦 คำสั่งซื้อ (ทดลองซื้อ)</a>
        <a href="#/wishlist" onclick="A.toggleMobileMenu()">♡ รายการโปรด</a>
        <a href="#/cart" onclick="A.toggleMobileMenu()">🛍️ ตะกร้าสินค้า (${state.cart.count} ชิ้น)</a>
        <button class="btn ghost sm block" style="margin-top:8px" onclick="A.toggleMobileMenu(); A.logout()">ออกจากระบบ</button>
      `;
    } else {
      mobUser.innerHTML = `
        <a href="#/cart" onclick="A.toggleMobileMenu()">🛍️ ตะกร้าสินค้า</a>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px">
          <a class="btn ghost sm" href="#/login" onclick="A.toggleMobileMenu()">เข้าสู่ระบบ</a>
          <a class="btn sm" href="#/register" onclick="A.toggleMobileMenu()">สมัครสมาชิก</a>
        </div>
      `;
    }
  }

  // Active nav highlighting
  const curHash = location.hash || '#/';
  const navLinks = $$('#nav a');
  // First pass: find the most specific match
  let bestMatch = null;
  let bestLen = 0;
  navLinks.forEach((a) => {
    const href = a.getAttribute('href');
    if (href === curHash) {
      // Exact match always wins
      bestMatch = a;
      bestLen = Infinity;
    } else if (href !== '#/' && curHash.startsWith(href.split('?')[0]) && href.length > bestLen && bestLen < Infinity) {
      // Check if the full href (including query) matches
      if (curHash === href || curHash.startsWith(href + '&')) {
        bestMatch = a;
        bestLen = href.length;
      }
    }
  });
  // If navigating to #/shop?category=X, match the specific category link, not the generic #/shop
  if (!bestMatch && curHash.startsWith('#/shop')) {
    const curParams = new URLSearchParams(curHash.split('?')[1] || '');
    const curCat = curParams.get('category') || '';
    navLinks.forEach((a) => {
      const href = a.getAttribute('href');
      if (!href.includes('?')) return;
      const hrefParams = new URLSearchParams(href.split('?')[1] || '');
      const hrefCat = hrefParams.get('category') || '';
      if (curCat && hrefCat === curCat) { bestMatch = a; }
    });
    // If no category selected, match generic "สินค้าทั้งหมด" (#/shop)
    if (!bestMatch && !curCat) {
      navLinks.forEach((a) => {
        if (a.getAttribute('href') === '#/shop') bestMatch = a;
      });
    }
  }
  navLinks.forEach((a) => a.classList.toggle('active', a === bestMatch));
}

let _cartLoadPromise = null;
let _skipNextCartFetch = false;

async function loadCart(force = false) {
  if (!force && _skipNextCartFetch) {
    _skipNextCartFetch = false;
    renderChrome();
    return state.cart;
  }
  if (state.user) {
    if (!_cartLoadPromise || force) {
      _cartLoadPromise = api('GET', '/api/cart').catch(() => state.cart).finally(() => { _cartLoadPromise = null; });
    }
    state.cart = await _cartLoadPromise;
  } else {
    state.cart = { items: [], count: 0, subtotal: 0 };
  }
  renderChrome();
  const badge = $('#actions .badge');
  if (badge && state.cart.count > 0) {
    badge.classList.remove('bump');
    requestAnimationFrame(() => badge.classList.add('bump'));
  }
  return state.cart;
}

/* ---------- Pages ---------- */
const pages = {};

pages.home = async () => {
  const [{ products }, { categories }] = await Promise.all([
    api('GET', '/api/products?featured=1'),
    api('GET', '/api/categories')
  ]);

  const catIcons = {
    'เสื้อยืด': 'shape:tee',
    'เสื้อโปโล': 'shape:polo',
    'เสื้อแขนยาว': 'shape:longsleeve',
    'กางเกง': 'shape:pants'
  };

  app.innerHTML = `
    <section class="hero">
      <div class="hero-text">
        <span class="eyebrow">Collection 2026 · Noir &amp; Cream</span>
        <h1>เสื้อยืด · เสื้อโปโล<br>เสื้อแขนยาว · กางเกง</h1>
        <p>โทนครีม ขาว ดำ เรียบนิ่งเหนือกาลเวลา คัดสรรเฉพาะ 4 ชิ้นหลักที่คุณต้องมี ตัดเย็บประณีต ใส่สบายได้ทุกวัน</p>
        <div style="display:flex;gap:12px;flex-wrap:wrap">
          <a class="btn light" href="#/shop">เลือกชมสินค้า</a>
          <button class="btn ghost" style="color:var(--cream);border-color:var(--cream-3)" onclick="A.openSizeModal('เสื้อยืด')">ตารางเทียบไซส์ 📏</button>
        </div>
      </div>
      <div class="hero-art">${art('shape:polo', '#141414')}</div>
    </section>

    <div class="perks">
      <div class="perk"><div class="perk-icon">🚚</div><b>ส่งฟรีทั่วประเทศ</b><span>เมื่อซื้อครบ ${money(state.config.free_shipping_min)}</span></div>
      <div class="perk"><div class="perk-icon">🔄</div><b>เปลี่ยนไซส์ได้ใน 7 วัน</b><span>หากใส่ไม่พอดี ป้ายครบไม่ตัด</span></div>
      <div class="perk"><div class="perk-icon">💳</div><b>ชำระเงินสะดวก</b><span>PromptPay · โอน · บัตร · COD</span></div>
      <div class="perk"><div class="perk-icon">🧵</div><b>ผ้าพรีเมียมคอตตอน</b><span>เนื้อนุ่ม อยู่ทรง โทนครีม ขาว ดำ</span></div>
    </div>

    <div class="section-head">
      <div>
        <h2>หมวดหมู่สินค้าหลัก</h2>
        <p class="muted" style="margin:4px 0 0">ร้านจำหน่ายเฉพาะ 4 ไอเทมคลาสสิกที่แมตช์เข้ากันได้ทุกลุค</p>
      </div>
    </div>
    <div class="cats">
      ${categories.map((c) => `
        <a class="cat" href="#/shop?category=${encodeURIComponent(c.category)}">
          <div class="cat-preview">${art(catIcons[c.category] || 'shape:tee', '#141414')}</div>
          <b>${esc(c.category)}</b>
          <small>${c.n > 0 ? `${c.n} รายการพร้อมส่ง` : 'เปิดรับสต็อก'}</small>
        </a>
      `).join('')}
    </div>

    <div class="section-head">
      <div>
        <h2>สินค้าแนะนำ (Featured)</h2>
        <p class="muted" style="margin:4px 0 0">ชิ้นยอดนิยมประจำสัปดาห์</p>
      </div>
      <a class="link" href="#/shop">ดูสินค้าทั้งหมด →</a>
    </div>

    ${products.length ? `
      <div class="grid">${products.map(card).join('')}</div>
    ` : `
      <div class="empty">
        <div style="font-size:36px;margin-bottom:8px">🧺</div>
        <h3>ร้านกำลังเตรียมสต็อกสินค้าใหม่</h3>
        <p class="muted">เราจำหน่ายเฉพาะ: <b>เสื้อยืด, เสื้อโปโล, เสื้อแขนยาว และกางเกง</b> โทนครีม ขาว ดำ</p>
        ${state.user?.role === 'admin' ? `
          <div style="margin-top:16px">
            <a class="btn" href="#/admin">+ เพิ่มสินค้าใหม่และสต็อกลงร้าน</a>
          </div>
        ` : `
          <p style="font-size:13.5px;color:var(--ink-3);margin-top:8px">กำลังนำเข้าสินค้าล็อตใหม่ เร็วๆ นี้</p>
        `}
      </div>
    `}

    <section class="panel" style="margin-top:56px;background:var(--cream);border-color:var(--cream-3)">
      <div class="hero-teaser">
        <div>
          <span style="letter-spacing:.2em;text-transform:uppercase;font-size:12px;color:var(--ink-3)">Size &amp; Fit Guide</span>
          <h2 style="margin:8px 0 12px">ไม่แน่ใจเรื่องขนาดไซส์?</h2>
          <p style="margin:0 0 18px;color:var(--ink-2)">เรามีตารางเทียบไซส์มาตรฐานครบทั้ง เสื้อยืด, เสื้อโปโล, เสื้อแขนยาว และกางเกง พร้อมคำแนะนำวิธีวัดขนาดร่างกาย เพื่อให้คุณได้ชิ้นที่ใส่พอดีที่สุด</p>
          <div style="display:flex;gap:10px;flex-wrap:wrap">
            <button class="btn sm" onclick="A.openSizeModal('เสื้อยืด')">ดูตารางไซส์เสื้อยืด</button>
            <button class="btn sm" onclick="A.openSizeModal('เสื้อโปโล')">ดูตารางไซส์โปโล</button>
            <button class="btn sm" onclick="A.openSizeModal('เสื้อแขนยาว')">ดูตารางไซส์แขนยาว</button>
            <button class="btn sm" onclick="A.openSizeModal('กางเกง')">ดูตารางไซส์กางเกง</button>
          </div>
        </div>
        <div style="text-align:center;background:var(--white);padding:24px;border-radius:var(--radius);border:1px solid var(--line)">
          <div style="font-size:32px;margin-bottom:6px">🔄</div>
          <b style="display:block;font-size:16px;margin-bottom:4px">รับประกันเปลี่ยนไซส์ใน 7 วัน</b>
          <p class="muted" style="font-size:13px;margin:0">หากสั่งไปแล้วใส่ไม่พอดี สามารถติดต่อขอเปลี่ยนไซส์ได้ทันที สินค้าต้องอยู่ในสภาพเดิมและยังไม่ผ่านการซัก</p>
        </div>
      </div>
    </section>
  `;
};

pages.shop = async (params) => {
  const q = params.get('q') || '', category = params.get('category') || '', sort = params.get('sort') || '';
  const qs = new URLSearchParams({ q, category, sort }).toString();
  const [{ products }, { categories }] = await Promise.all([
    api('GET', '/api/products?' + qs),
    api('GET', '/api/categories')
  ]);

  const chip = (c, label) => `<a class="chip ${category === c ? 'on' : ''}" href="#/shop?${new URLSearchParams({ q, category: c, sort })}">${esc(label)}</a>`;
  const renderMeta = (list, query) => {
    const hasF = Boolean(query || category || sort);
    return `
      <span>พบสินค้าทั้งหมด <b>${list.length}</b> รายการ${query ? ` สำหรับคำค้น "<b>${esc(query)}</b>"` : ''}</span>
      ${hasF ? `<a class="btn ghost sm" href="#/shop">✕ ล้างตัวกรองทั้งหมด</a>` : ''}
    `;
  };
  const renderResults = (list, query) => list.length ? `
    <div class="grid">${list.map(card).join('')}</div>
  ` : `
    <div class="empty">
      <div style="font-size:36px;margin-bottom:8px">🔍</div>
      <h3>ไม่พบสินค้าที่ตรงกับเงื่อนไข</h3>
      <p class="muted">${query ? `ไม่พบสินค้าที่ตรงกับคำค้นหา "${esc(query)}"` : 'ร้านยังไม่ได้เพิ่มสินค้าในหมวดหมู่นี้ หรือสินค้ากำลังอยู่ระหว่างเตรียมสต็อก'}</p>
      <div style="display:flex;gap:10px;justify-content:center;margin-top:16px;flex-wrap:wrap">
        <a class="btn sm ghost" href="#/shop">ดูสินค้าทั้งหมด</a>
        ${state.user?.role === 'admin' ? `<a class="btn sm" href="#/admin">+ ไปเพิ่มสินค้าในระบบจัดการร้าน</a>` : ''}
      </div>
    </div>
  `;

  app.innerHTML = `
    <div class="crumbs"><a href="#/">หน้าแรก</a> / <a href="#/shop">สินค้าทั้งหมด</a> ${category ? `/ ${esc(category)}` : ''}</div>
    <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:16px;flex-wrap:wrap;gap:12px">
      <div>
        <h2 style="margin:0">${category ? esc(category) : 'สินค้าทั้งหมด'}</h2>
        <span class="muted" style="font-size:13.5px">คอลเลกชันมินิมอล · เสื้อยืด · เสื้อโปโล · เสื้อแขนยาว · กางเกง</span>
      </div>
      <button class="btn ghost sm" onclick="A.openSizeModal('${category || 'เสื้อยืด'}')">📏 ตารางเทียบไซส์</button>
    </div>

    <div class="shop-head">
      <div class="chips">
        ${chip('', 'ทั้งหมด')}
        ${categories.map((c) => chip(c.category, `${c.category}${c.n > 0 ? ` (${c.n})` : ''}`)).join('')}
      </div>
      <form class="tools" onsubmit="return A.search(event)">
        <input id="shopSearchInput" type="search" name="q" value="${esc(q)}" placeholder="ค้นหาสินค้า..." aria-label="ค้นหาสินค้า" oninput="A.liveShopSearch(this)">
        <select name="sort" onchange="this.form.requestSubmit()" aria-label="เรียงลำดับ">
          ${[
            ['', 'เรียงตามปกติ'],
            ['new', 'มาใหม่'],
            ['price_asc', 'ราคา ต่ำ → สูง'],
            ['price_desc', 'ราคา สูง → ต่ำ'],
            ['rating', 'คะแนนรีวิว']
          ].map(([v, l]) => `<option value="${v}" ${v === sort ? 'selected' : ''}>${l}</option>`).join('')}
        </select>
        <input type="hidden" name="category" value="${esc(category)}">
      </form>
    </div>

    <div class="shop-meta-bar" id="shopMetaBar">${renderMeta(products, q)}</div>
    <div id="shopResults">${renderResults(products, q)}</div>
  `;

  let liveTimer = null;
  let liveSeq = 0;
  A.liveShopSearch = (inputEl) => {
    clearTimeout(liveTimer);
    const val = (inputEl?.value || '').trim();
    const form = inputEl?.form;
    const catVal = form?.querySelector('[name="category"]')?.value || '';
    const sortVal = form?.querySelector('[name="sort"]')?.value || '';
    liveTimer = setTimeout(async () => {
      const seq = ++liveSeq;
      const nextQs = new URLSearchParams({ q: val, category: catVal, sort: sortVal }).toString();
      try {
        const res = await api('GET', '/api/products?' + nextQs);
        if (seq !== liveSeq || !$('#shopResults')) return;
        $('#shopMetaBar').innerHTML = renderMeta(res.products, val);
        $('#shopResults').innerHTML = renderResults(res.products, val);
        initScrollReveal();
        try { history.replaceState(null, '', '#/shop?' + nextQs); } catch {}
      } catch {}
    }, 200);
  };
};

pages.product = async (params, id) => {
  const { product: p } = await api('GET', '/api/products/' + id);
  if (!p.variants || !p.variants.length) {
    app.innerHTML = `<div class="empty"><h3>สินค้านี้ยังไม่มีรูปแบบหรือไซส์ที่พร้อมจำหน่าย</h3><a class="btn" href="#/shop">กลับหน้าร้าน</a></div>`;
    return;
  }
  const colors = [...new Map(p.variants.map((v) => [v.color, v.color_hex])).entries()];
  const colorImgMap = new Map();
  for (const pv of p.variants) {
    if (pv.image_url && !colorImgMap.has(pv.color)) colorImgMap.set(pv.color, pv.image_url);
  }
  colors.forEach(([c]) => {
    const u = colorImgMap.get(c);
    if (u && (/^https?:\/\//i.test(u) || /^data:image\//i.test(u))) {
      const pre = new Image();
      pre.src = u;
    }
  });
  const sizes = [...new Set(p.variants.map((v) => v.size))];
  const sel = {
    color: (p.variants.find((v) => v.stock > 0) || p.variants[0]).color,
    size: (p.variants.find((v) => v.stock > 0) || p.variants[0]).size,
    qty: 1
  };
  const find = () => p.variants.find((v) => v.color === sel.color && v.size === sel.size);
  const price = p.min_price === p.max_price ? money(p.min_price) : `${money(p.min_price)} – ${money(p.max_price)}`;
  let lastImgKey = null;

  const draw = (animColor = false) => {
    const v = find();
    const hex = colors.find((c) => c[0] === sel.color)?.[1] || '#FAF7F2';
    const targetImg = v?.image_url || colorImgMap.get(sel.color) || p.image_url;
    const imgKey = `${targetImg || ''}::${hex}`;
    const pdImg = $('#pd-img');
    if (pdImg && lastImgKey !== imgKey) {
      pdImg.innerHTML = art(targetImg, hex);
      lastImgKey = imgKey;
      if (animColor) {
        pdImg.classList.remove('switching');
        void pdImg.offsetWidth;
        pdImg.classList.add('switching');
      }
    }
    const pdPrice = $('#pd-price');
    if (pdPrice) {
      pdPrice.textContent = v ? money(v.price) : price;
      if (animColor) {
        pdPrice.classList.remove('pop');
        void pdPrice.offsetWidth;
        pdPrice.classList.add('pop');
      }
    }
    const cNameEl = $('#pd-colorname');
    if (cNameEl) {
      cNameEl.innerHTML = `<span class="dot" style="background:${esc(hex)}"></span>${esc(sel.color)}`;
    }
    $('#pd-swatches').innerHTML = colors.map(([c, h]) => `
      <button class="swatch ${c === sel.color ? 'on' : ''}" style="background:${esc(h)}" title="${esc(c)}" aria-label="สี ${esc(c)}" onclick="A.pick('color', ${JSON.stringify(c).replace(/"/g, '&quot;')})"></button>
    `).join('');

    $('#pd-sizes').innerHTML = sizes.map((s) => {
      const vv = p.variants.find((x) => x.color === sel.color && x.size === s);
      const dis = !vv || vv.stock === 0;
      return `<button class="size ${s === sel.size ? 'on' : ''}" ${dis ? 'disabled title="หมด"' : ''} onclick="A.pick('size', ${JSON.stringify(s).replace(/"/g, '&quot;')})">${esc(s)}</button>`;
    }).join('');

    if (v) {
      if (v.stock === 0) {
        $('#pd-stock').innerHTML = '<span style="color:var(--danger);font-weight:500">✕ สินค้าหมดชั่วคราว (ลองเลือกสีหรือไซส์อื่น)</span>';
      } else if (v.stock <= 3) {
        $('#pd-stock').innerHTML = `<span style="color:#8A5300;font-weight:500">⚠️ เหลือเพียง ${v.stock} ชิ้นสุดท้าย!</span>`;
      } else {
        $('#pd-stock').innerHTML = `<span style="color:var(--ok)">✓ มีสินค้าพร้อมส่ง (${v.stock} ชิ้น)</span>`;
      }
    } else {
      $('#pd-stock').textContent = 'กรุณาเลือกไซส์และสี';
    }

    const qEl = $('#pd-qty');
    if (qEl) qEl.textContent = sel.qty;
    const subEl = $('#pd-subtotal');
    if (subEl) subEl.textContent = v && sel.qty > 1 ? `รวม ${money(v.price * sel.qty)}` : '';
    const addBtn = $('#pd-add');
    const buyBtn = $('#pd-buy');
    if (addBtn) addBtn.disabled = !v || v.stock === 0;
    if (buyBtn) buyBtn.disabled = !v || v.stock === 0;
  };

  A.pick = (k, val) => {
    const changed = sel[k] !== val;
    sel[k] = val;
    if (k === 'color') {
      const v = find();
      if (!v || v.stock === 0) {
        const firstAvail = p.variants.find((x) => x.color === sel.color && x.stock > 0);
        if (firstAvail) sel.size = firstAvail.size;
      }
    }
    sel.qty = 1;
    draw(changed);
  };

  A.qty = (d) => {
    const v = find();
    const max = v ? v.stock : 1;
    sel.qty = Math.min(max, Math.max(1, sel.qty + d));
    draw(false);
    const qEl = $('#pd-qty');
    if (qEl) {
      qEl.classList.remove('pop');
      void qEl.offsetWidth;
      qEl.classList.add('pop');
    }
  };

  const pushToCart = async () => {
    if (!state.user) { go('#/login'); toast('กรุณาเข้าสู่ระบบก่อนสั่งซื้อสินค้า', true); return false; }
    const v = find();
    if (!v || v.stock === 0) { toast('กรุณาเลือกไซส์ที่มีสินค้าพร้อมส่ง', true); return false; }
    state.cart = await api('POST', '/api/cart', { variant_id: v.variant_id, quantity: sel.qty });
    renderChrome();
    const badge = $('#actions .badge');
    if (badge) {
      badge.classList.remove('bump');
      void badge.offsetWidth;
      badge.classList.add('bump');
    }
    return true;
  };

  A.addToCart = () => safe(async () => {
    if (!(await pushToCart())) return;
    const addBtn = $('#pd-add');
    if (addBtn) spawnParticles(addBtn, ['✦', '🛍️', '•', '✧']);
    flyToCart($('#pd-img'));
    toast(`เพิ่ม "${p.name} (${sel.color}/${sel.size})" ลงในตะกร้าแล้ว`);
  });

  A.buyNow = () => safe(async () => {
    if (!(await pushToCart())) return;
    go('#/checkout');
  });

  app.innerHTML = `
    <div class="crumbs"><a href="#/">หน้าแรก</a> / <a href="#/shop?category=${encodeURIComponent(p.category)}">${esc(p.category)}</a> / ${esc(p.name)}</div>
    <div class="pd">
      <div class="pd-img" id="pd-img"></div>
      <div>
        <a href="#/shop?category=${encodeURIComponent(p.category)}" class="admin-cat-pill" style="text-decoration:none">${esc(p.category)}</a>
        <h1 style="font-size:clamp(28px,3.4vw,40px);margin:8px 0 8px">${esc(p.name)}</h1>
        <a href="#reviews-section" onclick="event.preventDefault();document.getElementById('reviews-section')?.scrollIntoView({behavior:'smooth'})">${stars(p.rating, p.review_count)}</a>
        <div><div class="pd-price" id="pd-price"></div></div>
        <p style="color:var(--ink-2);line-height:1.7">${esc(p.description || 'เสื้อผ้าโทนครีม ขาว ดำ ทรงเรียบ สวมใส่สบาย ออกแบบให้แมตช์ง่ายได้ทุกวัน')}</p>

        <div class="label"><span>สี: <span id="pd-colorname" class="pd-color-pill"></span></span></div>
        <div class="swatches" id="pd-swatches"></div>

        <div class="label">
          <span>ไซส์</span>
          <button class="link" style="font-size:13px" onclick="A.openSizeModal('${esc(p.category)}')">📏 ตารางเทียบไซส์</button>
        </div>
        <div class="sizes" id="pd-sizes"></div>
        <div id="pd-stock" style="font-size:13px;margin-top:8px;color:var(--ink-3)"></div>

        <div class="label"><span>จำนวน</span></div>
        <div style="display:flex;align-items:center;flex-wrap:wrap">
          <div class="qty">
            <button onclick="A.qty(-1)" aria-label="ลด">−</button>
            <span id="pd-qty">1</span>
            <button onclick="A.qty(1)" aria-label="เพิ่ม">+</button>
          </div>
          <span id="pd-subtotal" class="pd-subtotal-note"></span>
        </div>

        <div class="buy-row">
          <button class="btn" id="pd-add" onclick="A.addToCart()">🛍️ เพิ่มลงตะกร้า</button>
          <button class="btn ghost" id="pd-buy" onclick="A.buyNow()">⚡ ซื้อเลย</button>
          <button class="btn ghost wish-btn ${p.wished ? 'on' : ''}" id="pd-wish" style="flex:0 0 auto;min-width:auto" onclick="A.wish(${p.product_id}, this)" aria-pressed="${p.wished ? 'true' : 'false'}" title="${p.wished ? 'นำออกจากรายการโปรด' : 'เพิ่มในรายการโปรด'}">${p.wished ? '♥ ถูกใจแล้ว' : '♡ โปรด'}</button>
        </div>

        <div class="info-list">
          <div>🚚 <b>ส่งฟรี</b> เมื่อซื้อครบ ${money(state.config.free_shipping_min)} (จัดส่งภายใน 1-3 วัน)</div>
          <div>🔄 <b>เปลี่ยนไซส์ได้</b> ภายใน 7 วัน หากใส่ไม่พอดี</div>
          <div>🧵 <b>การดูแลรักษา</b> ซักน้ำเย็น ถนอมผ้า รีดไฟปานกลาง</div>
        </div>
      </div>
    </div>

    <section class="reviews" id="reviews-section">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;flex-wrap:wrap;gap:8px">
        <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">
          <h2 style="margin:0">รีวิวจากลูกค้า (${p.reviews ? p.reviews.length : 0})</h2>
          <span class="muted" style="font-size:13.5px">${stars(p.rating, p.review_count)}</span>
        </div>
        ${p.can_review ? `
          <button type="button" class="btn ghost sm" id="review-toggle-btn-${p.product_id}"
            style="${p.my_review ? '' : 'display:none'}"
            onclick="A.toggleReviewForm(${p.product_id}, true)">
            ${p.my_review ? '✏️ แก้ไขรีวิวของคุณ' : '✍️ เขียนรีวิวสินค้านี้'}
          </button>
        ` : ''}
      </div>
      ${reviewForm(p)}
      ${p.reviews && p.reviews.length ? p.reviews.map((r) => {
        const myCid = state.user?.shop_customer_id || state.user?.id;
        const isMyReview = myCid === r.customer_id;
        const isAdmin = state.user?.role === 'admin';
        return `
        <div class="review" id="review-${r.review_id}">
          <div class="review-top">
            <div class="review-author">
              <b>${esc(r.customer_name || r.name || 'ลูกค้า')}</b>
              ${isMyReview ? '<span class="review-tag">รีวิวของคุณ</span>' : ''}
              <div style="margin-left:4px">${'★'.repeat(r.rating)}<span class="muted">${'★'.repeat(5 - r.rating)}</span></div>
            </div>
            <div class="meta">${dt(r.created_at)}</div>
          </div>
          <div class="review-text">${esc(r.comment) || '<span class="muted">(ไม่มีข้อความรีวิว)</span>'}</div>
          <div class="review-foot">
            <button class="like-btn ${r.liked_by_me ? 'liked' : ''}" onclick="A.likeReview(${r.review_id}, ${p.product_id}, this)" title="กดไลค์รีวิวนี้">
              ${r.liked_by_me ? '❤️' : '🤍'} ถูกใจ (${r.like_count || 0})
            </button>
            <div class="review-actions">
              ${isMyReview ? `
                <button class="btn ghost sm" onclick="A.startEditReview(${p.product_id}, ${r.rating}, ${JSON.stringify(r.comment || '').replace(/"/g, '&quot;')})">✏️ แก้ไข</button>
                <button class="btn danger sm" onclick="A.deleteReview(${r.review_id}, ${p.product_id})">ลบ</button>
              ` : ''}
              ${isAdmin && !isMyReview ? `
                <button class="btn danger sm" onclick="A.deleteReview(${r.review_id}, ${p.product_id})">🗑️ ลบรีวิว (Admin)</button>
              ` : ''}
            </div>
          </div>
        </div>
      `; }).join('') : '<p class="muted">ยังไม่มีรีวิวสำหรับสินค้านี้ สั่งซื้อแล้วมาร่วมแบ่งปันความประทับใจได้เลย</p>'}
    </section>
  `;
  draw();
};

function reviewForm(p) {
  if (!state.user) {
    return '<p class="muted" style="font-size:13.5px">เข้าสู่ระบบเพื่อเขียนรีวิว (เฉพาะผู้ที่เคยสั่งซื้อสินค้านี้)</p>';
  }
  if (!p.can_review) {
    return '<p class="muted" style="font-size:13.5px">รีวิวได้เฉพาะสินค้าที่คุณเคยสั่งซื้อและชำระเงินแล้ว</p>';
  }
  const r = p.my_review || { rating: 5, comment: '' };
  A._rate = r.rating || 5;
  return `
    <form class="panel" id="review-form-${p.product_id}" style="margin:16px 0 16px;${p.my_review ? 'display:none;' : ''}" onsubmit="return A.review(event, ${p.product_id})">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:8px;flex-wrap:wrap">
        <div class="review-form-title">
          <b>${p.my_review ? '✏️ แก้ไขรีวิวของคุณ' : '✍️ เขียนรีวิวสินค้านี้'}</b>
        </div>
        <button type="button" class="btn ghost sm" onclick="A.toggleReviewForm(${p.product_id}, false)" aria-label="ปิดกล่องรีวิว">✕ ปิด</button>
      </div>
      <div class="starpick" id="stars">
        ${[1, 2, 3, 4, 5].map((n) => `
          <button type="button" class="${n <= A._rate ? 'on' : ''}" aria-label="${n} ดาว" onclick="A.rate(${n})">★</button>
        `).join('')}
      </div>
      <div class="field" style="margin-top:10px">
        <textarea name="comment" rows="3" maxlength="1000" placeholder="บอกเล่าประสบการณ์การสวมใส่ เช่น เนื้อผ้า ความพอดีไซส์...">${esc(r.comment)}</textarea>
      </div>
      <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
        <button class="btn sm">${p.my_review ? 'บันทึกการแก้ไขรีวิว' : 'ส่งรีวิว'}</button>
        ${p.my_review ? `<button type="button" class="btn danger sm" onclick="A.deleteReview(${p.my_review.review_id}, ${p.product_id})">ลบรีวิวนี้</button>` : ''}
        <button type="button" class="btn ghost sm" onclick="A.toggleReviewForm(${p.product_id}, false)">ปิด</button>
      </div>
    </form>
  `;
}

/* ---------- Dedicated Size Guide Page ---------- */
pages['size-guide'] = async (params) => {
  const cat = params.get('cat') || 'เสื้อยืด';
  const renderTable = (cName) => {
    const g = SIZE_GUIDES[cName];
    if (!g) return '';
    return `
      <div class="policy-card" id="guide-${esc(cName)}">
        <h3 style="margin-bottom:6px">${esc(g.title)}</h3>
        <p class="muted" style="font-size:13.5px;margin:0 0 14px">${esc(g.desc)}</p>
        <div class="table-wrap">
          <table class="size-table">
            <thead>
              <tr>${g.headers.map((h) => `<th>${esc(h)}</th>`).join('')}</tr>
            </thead>
            <tbody>
              ${g.rows.map((row) => `
                <tr>${row.map((cell) => `<td>${esc(cell)}</td>`).join('')}</tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  };

  app.innerHTML = `
    <div class="crumbs"><a href="#/">หน้าแรก</a> / ตารางเทียบไซส์มาตรฐาน</div>
    <div style="margin-bottom:28px">
      <h2>ตารางเทียบไซส์เสื้อผ้า (Size Guide)</h2>
      <p class="muted" style="margin:4px 0 0">ข้อมูลขนาดและวิธีวัดตัวสำหรับ เสื้อยืด, เสื้อโปโล, เสื้อแขนยาว และกางเกง</p>
    </div>

    <div class="chips" style="margin-bottom:24px">
      ${Object.keys(SIZE_GUIDES).map((k) => `
        <a class="chip ${k === cat ? 'on' : ''}" href="#/size-guide?cat=${encodeURIComponent(k)}">${esc(k)}</a>
      `).join('')}
    </div>

    ${renderTable(cat)}

    <div class="measure-tips">
      <h4>📐 วิธีการวัดขนาดร่างกายที่ถูกต้อง (How to Measure)</h4>
      <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(220px, 1fr));gap:16px;margin-top:12px">
        <div>
          <b>1. รอบอก (Chest):</b>
          <p class="muted" style="margin:4px 0 0">ใช้สายวัดทาบผ่านจุดกึ่งกลางหน้าอกและสะบักหลัง ให้สายวัดขนานกับพื้น แนบพอดีไม่รัดแน่น</p>
        </div>
        <div>
          <b>2. ความยาวเสื้อ (Length):</b>
          <p class="muted" style="margin:4px 0 0">วัดจากจุดรอยต่อคอเสื้อด้านบนสุด ตรงลงมาถึงชายเสื้อด้านล่าง</p>
        </div>
        <div>
          <b>3. รอบเอว (Waist):</b>
          <p class="muted" style="margin:4px 0 0">วัดรอบเอวจริงบริเวณเหนือสะดือประมาณ 1 นิ้ว (จุดที่คอดที่สุดของลำตัว)</p>
        </div>
        <div>
          <b>4. รอบสะโพก (Hips):</b>
          <p class="muted" style="margin:4px 0 0">วัดรอบส่วนที่กว้างที่สุดของสะโพก โดยยืนเท้าชิด</p>
        </div>
      </div>
      <p style="margin:16px 0 0;font-size:13px;color:var(--ink-2)">
        💡 <b>คำแนะนำ:</b> หากขนาดตัวอยู่ก้ำกึ่งระหว่าง 2 ไซส์ สำหรับทรงพอดีตัวแนะนำเลือกไซส์เล็ก สำหรับทรงหลวมใส่สบายหรือทรง Oversize แนะนำเลือกไซส์ใหญ่กว่า
      </p>
    </div>
  `;
};

/* ---------- Store Policies & Help Page ---------- */
pages.help = async () => {
  app.innerHTML = `
    <div class="crumbs"><a href="#/">หน้าแรก</a> / ข้อมูลบริการและนโยบาย</div>
    <h2>นโยบายการบริการ &amp; ช่วยเหลือ (Help &amp; Policies)</h2>
    <p class="muted" style="margin-top:-6px;margin-bottom:28px">ข้อมูลการจัดส่ง การเปลี่ยนสินค้า วิธีการดูแลรักษาผ้า และช่องทางติดต่อ</p>

    <div class="policy-card" id="exchange">
      <h3>🔄 นโยบายการเปลี่ยนไซส์สินค้า (Exchange Policy)</h3>
      <p>ร้าน NOIR &amp; CREAM รับประกันความพึงพอใจ หากคุณสั่งซื้อแล้วใส่ไม่พอดี สามารถขอเปลี่ยนไซส์ได้ภายใต้เงื่อนไขดังนี้:</p>
      <ul style="padding-left:20px;color:var(--ink-2);line-height:1.8">
        <li>แจ้งเปลี่ยนไซส์ได้ภายใน <b>7 วัน</b> นับจากวันที่ได้รับพัสดุ</li>
        <li>สินค้าต้องอยู่ในสภาพสมบูรณ์ <b>ยังไม่ผ่านการซัก</b> และ <b>ป้ายสินค้ายังไม่ถูกตัด</b></li>
        <li>สามารถเปลี่ยนเป็นไซส์อื่นในรุ่นเดิม หรือเปลี่ยนเป็นรุ่นอื่นในมูลค่าเท่ากัน/สูงกว่าได้</li>
        <li>ติดต่อขอเปลี่ยนสินค้าได้สะดวกรวดเร็วทาง LINE OA: <b>@noircream</b></li>
      </ul>
    </div>

    <div class="policy-card" id="shipping">
      <h3>🚚 ข้อมูลการจัดส่งพัสดุ (Shipping &amp; Delivery)</h3>
      <ul style="padding-left:20px;color:var(--ink-2);line-height:1.8">
        <li><b>จัดส่งฟรีทั่วประเทศ</b> เมื่อมียอดสั่งซื้อครบ <b>฿1,000</b> ขึ้นไป (ยอดต่ำกว่า คิดค่าจัดส่งตามจริง ฿50)</li>
        <li>จัดส่งผ่านขนส่งเอกชนมาตรฐาน (Flash Express / Kerry Express / EMS) มีเลขติดตามพัสดุเช็กได้ในระบบ</li>
        <li>ระยะเวลาจัดส่ง: กรุงเทพฯ และปริมณฑล <b>1–2 วันทำการ</b>, ต่างจังหวัด <b>2–3 วันทำการ</b></li>
        <li>รอบจัดส่งทุกวันจันทร์ – เสาร์ (ตัดรอบ 12:00 น.)</li>
      </ul>
    </div>

    <div class="policy-card" id="care">
      <h3>🧵 คำแนะนำการดูแลรักษาเนื้อผ้า (Fabric Care Guide)</h3>
      <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(220px, 1fr));gap:16px;margin-top:12px">
        <div>
          <b>เสื้อยืด &amp; เสื้อแขนยาว Cotton:</b>
          <p class="muted" style="margin:4px 0 0">ซักด้วยน้ำอุณหภูมิปกติ กลับด้านเสื้อก่อนซักและตาก หลีกเลี่ยงการอบผ้าด้วยความร้อนสูงเพื่อป้องกันการหดตัว</p>
        </div>
        <div>
          <b>เสื้อโปโล Pique:</b>
          <p class="muted" style="margin:4px 0 0">จัดทรงคอปกให้ตรงก่อนตาก แขวนด้วยไม้แขวนเสื้อทรงโค้งเพื่อรักษารูปทรงไหล่</p>
        </div>
        <div>
          <b>กางเกง Chino &amp; Denim:</b>
          <p class="muted" style="margin:4px 0 0">กลับด้านซักเพื่อรักษาสีโทนครีมและดำ ตากในที่ร่มมีลมโกรก รีดด้วยไฟปานกลาง</p>
        </div>
      </div>
    </div>

    <div class="policy-card" id="faq">
      <h3>💬 คำถามที่พบบ่อย (FAQ)</h3>
      <details class="faq-item">
        <summary>ร้านจำหน่ายสินค้าประเภทใดบ้าง?</summary>
        <p>เราเน้นคัดสรรเฉพาะ 4 ชิ้นหลักที่ใส่ได้ทุกวัน: <b>เสื้อยืด, เสื้อโปโล, เสื้อแขนยาว และกางเกง</b> โดยคุมโทนสีเฉพาะ ครีม ขาว ดำ เพื่อให้หยิบจับมาแมตช์เข้ากันได้ง่ายที่สุด</p>
      </details>
      <details class="faq-item">
        <summary>มีบริการเก็บเงินปลายทาง (COD) หรือไม่?</summary>
        <p>มีบริการเก็บเงินปลายทาง ลูกค้าสามารถเลือกวิธีชำระเงิน "เก็บเงินปลายทาง" ในหน้าสั่งซื้อได้ทันที</p>
      </details>
      <details class="faq-item">
        <summary>หากต้องการยกเลิกคำสั่งซื้อ ทำได้อย่างไร?</summary>
        <p>หากคำสั่งซื้อยังอยู่ในสถานะ "รอชำระเงิน" คุณสามารถกดยกเลิกในหน้า "คำสั่งซื้อของฉัน" ได้ด้วยตนเองทันที</p>
      </details>
      <details class="faq-item">
        <summary>ติดต่อแอดมินได้อย่างไร?</summary>
        <p>ติดต่อสอบถามหรือแจ้งปัญหาได้ทาง LINE OA: <b>@noircream</b> หรือโทร <b>081-234-5678</b> เวลา 09:00 – 19:00 น.</p>
      </details>
    </div>
  `;
};

/* ---------- Auth & Cart & Checkout Pages ---------- */
const pwField = (id, name, label, attrs = '') => `
  <div class="field">
    ${label ? `<label for="${id}">${label}</label>` : ''}
    <div class="pw-wrap">
      <input id="${id}" name="${name}" type="password" ${attrs}>
      <button type="button" class="pw-toggle" onclick="A.togglePw(this)" aria-label="แสดง/ซ่อนรหัสผ่าน" title="แสดง/ซ่อนรหัสผ่าน">👁️</button>
    </div>
  </div>
`;

pages.login = async () => {
  app.innerHTML = `<div class="auth">
    <div class="auth-head">
      <span class="auth-eyebrow">NOIR &amp; CREAM</span>
      <h2>เข้าสู่ระบบ</h2>
      <p class="muted">กรอกอีเมลและรหัสผ่านเพื่อเข้าใช้งานบัญชีของคุณ</p>
    </div>
    <div class="err" id="err"></div>
    <form onsubmit="return A.login(event)">
      <div class="field"><label for="email">อีเมล</label><input id="email" name="email" type="text" autocomplete="username" required placeholder="name@example.com"></div>
      ${pwField('pw', 'password', 'รหัสผ่าน', 'autocomplete="current-password" required placeholder="••••••••"')}
      <button class="btn block" style="margin-top:20px">เข้าสู่ระบบ</button>
    </form>
    <div class="auth-foot">ยังไม่มีบัญชี? <a class="link" href="#/register">สมัครสมาชิก</a></div>
  </div>`;
};

pages.register = async () => {
  app.innerHTML = `<div class="auth">
    <div class="auth-head">
      <span class="auth-eyebrow">NOIR &amp; CREAM</span>
      <h2>สมัครสมาชิก</h2>
      <p class="muted">สร้างบัญชีสมาชิกเพื่อสั่งซื้อและติดตามสถานะพัสดุ</p>
    </div>
    <div class="err" id="err"></div>
    <form onsubmit="return A.register(event)">
      <div class="row2">
        <div class="field"><label for="fn">ชื่อ</label><input id="fn" name="first_name" autocomplete="given-name" required maxlength="60"></div>
        <div class="field"><label for="ln">นามสกุล</label><input id="ln" name="last_name" autocomplete="family-name" required maxlength="60"></div>
      </div>
      <div class="field"><label for="em">อีเมล</label><input id="em" name="email" type="email" autocomplete="email" required placeholder="name@example.com"></div>
      <div class="field"><label for="ph">เบอร์โทรศัพท์</label><input id="ph" name="phone" type="tel" autocomplete="tel" placeholder="08x-xxx-xxxx"></div>
      <div class="row2">
        ${pwField('p1', 'password', 'รหัสผ่าน (อย่างน้อย 8 ตัว)', 'minlength="8" autocomplete="new-password" required')}
        ${pwField('p2', 'confirm', 'ยืนยันรหัสผ่าน', 'minlength="8" autocomplete="new-password" required')}
      </div>
      <button class="btn block" style="margin-top:20px">สร้างบัญชี</button>
    </form>
    <div class="auth-foot">มีบัญชีแล้ว? <a class="link" href="#/login">เข้าสู่ระบบ</a></div>
  </div>`;
};

const adminTestBanner = () => {
  if (state.user?.role !== 'admin') return '';
  const cid = state.user.shop_customer_id || 1;
  const cname = state.user.shop_customer_name || 'สมชาย ทดสอบ';
  return `
    <div class="panel" style="background:#fcfaf7;border:1px dashed var(--ink-3);padding:12px 16px;margin-bottom:16px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
      <div style="font-size:13.5px">
        🧪 <b>โหมดทดลองซื้อสำหรับแอดมิน</b> · จำลองการสั่งซื้อผ่านบัญชีทดสอบ <b>#${cid} (${esc(cname)})</b>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <a class="btn ghost sm" href="#/shop">🛍️ เลือกสินค้าเพิ่ม</a>
        <button type="button" class="btn sm" onclick="adminTab='orders';location.hash='#/admin'">⚙️ ไปจัดการคำสั่งซื้อ (Admin)</button>
      </div>
    </div>
  `;
};

const checkoutSteps = (activeStep) => `
  <div class="checkout-steps" aria-label="ขั้นตอนการสั่งซื้อ">
    <div class="checkout-step ${activeStep > 1 ? 'done' : (activeStep === 1 ? 'on' : '')}">
      <span class="step-num">${activeStep > 1 ? '✓' : '1'}</span>
      <span>ตรวจสอบตะกร้าสินค้า</span>
    </div>
    <div class="checkout-step ${activeStep > 2 ? 'done' : (activeStep === 2 ? 'on' : '')}">
      <span class="step-num">${activeStep > 2 ? '✓' : '2'}</span>
      <span>ที่อยู่จัดส่ง &amp; ชำระเงิน</span>
    </div>
    <div class="checkout-step ${activeStep === 3 ? 'on' : ''}">
      <span class="step-num">3</span>
      <span>ยืนยันคำสั่งซื้อ</span>
    </div>
  </div>
`;

pages.cart = async () => {
  if (!state.user) return go('#/login');
  await loadCart();
  const c = state.cart;
  if (!c.items.length) {
    app.innerHTML = `
      ${adminTestBanner()}
      <div class="empty">
        <div style="font-size:36px;margin-bottom:8px">🛒</div>
        <h3>ตะกร้าของคุณยังว่างอยู่</h3>
        <p class="muted">เลือกซื้อเสื้อยืด เสื้อโปโล เสื้อแขนยาว หรือกางเกง โทนครีม ขาว ดำ ที่คุณชอบ</p>
        <a class="btn" style="margin-top:14px" href="#/shop">ไปเลือกสินค้า</a>
      </div>
    `;
    return;
  }
  const ship = c.subtotal >= state.config.free_shipping_min ? 0 : state.config.shipping_fee;
  const pct = Math.min(100, (c.subtotal / state.config.free_shipping_min) * 100);
  app.innerHTML = `
    ${adminTestBanner()}
    ${checkoutSteps(1)}
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:16px">
      <h2 style="margin:0">ตะกร้าสินค้า (${c.count} ชิ้น)</h2>
      <a class="link" href="#/shop" style="font-size:13.5px">← เลือกสินค้าเพิ่ม</a>
    </div>
    <div class="two-col">
      <div class="panel">
        ${c.items.map((i) => `
          <div class="line">
            <a class="thumb" href="#/product/${i.product_id}">${art(i.image_url, i.color_hex)}</a>
            <div>
              <a class="name" href="#/product/${i.product_id}">${esc(i.name)}</a>
              <div class="opt" style="margin-top:2px"><span class="dot" style="background:${esc(i.color_hex || '#EADFC8')}"></span>สี${esc(i.color)} · ไซส์ ${esc(i.size)} · ${money(i.price)} / ชิ้น</div>
              <div class="qty" style="margin-top:8px">
                <button onclick="A.setQty(${i.cart_id}, ${i.quantity - 1})" aria-label="ลด">−</button>
                <span>${i.quantity}</span>
                <button onclick="A.setQty(${i.cart_id}, ${i.quantity + 1})" aria-label="เพิ่ม">+</button>
              </div>
            </div>
            <div style="text-align:right">
              <div style="font-weight:500">${money(i.price * i.quantity)}</div>
              <button class="link muted" style="font-size:13px;margin-top:6px" onclick="A.removeItem(${i.cart_id})">ลบออก</button>
            </div>
          </div>
        `).join('')}
      </div>
      <aside class="panel summary">
        <h3>สรุปคำสั่งซื้อ</h3>
        ${ship ? `
          <div class="muted" style="font-size:13px">ซื้อเพิ่มอีก <b>${money(state.config.free_shipping_min - c.subtotal)}</b> เพื่อส่งฟรี!</div>
        ` : `
          <div style="font-size:13px;color:var(--ok);font-weight:500">🎉 คุณได้รับสิทธิ์ส่งฟรีทั่วประเทศ</div>
        `}
        <div class="progress"><i style="width:${pct}%"></i></div>
        <div class="sum-row"><span>ราคาสินค้า</span><span>${money(c.subtotal)}</span></div>
        <div class="sum-row"><span>ค่าจัดส่ง</span><span>${ship ? money(ship) : 'ฟรี'}</span></div>
        <div class="sum-row total"><span>ยอดรวม</span><span>${money(c.subtotal + ship)}</span></div>
        <a class="btn block" style="margin-top:16px" href="#/checkout">ดำเนินการชำระเงิน →</a>
      </aside>
    </div>
  `;
};

pages.checkout = async () => {
  if (!state.user) return go('#/login');
  await loadCart();
  if (!state.cart.items.length) return go('#/cart');
  const { addresses } = await api('GET', '/api/addresses');
  _addrCache = addresses;
  const co = {
    address: (addresses.find((a) => a.is_default) || addresses[0] || {}).address_id,
    method: state.config.pay_methods[0],
    coupon: '',
    discount: 0
  };
  const c = state.cart;
  const ship = c.subtotal >= state.config.free_shipping_min ? 0 : state.config.shipping_fee;

  const sum = () => {
    $('#sum').innerHTML = `
      <div class="sum-row"><span>ราคาสินค้า</span><span>${money(c.subtotal)}</span></div>
      ${co.discount ? `<div class="sum-row" style="color:var(--ok)"><span>ส่วนลด (${esc(co.coupon)})</span><span>−${money(co.discount)}</span></div>` : ''}
      <div class="sum-row"><span>ค่าจัดส่ง</span><span>${ship ? money(ship) : 'ฟรี'}</span></div>
      <div class="sum-row total"><span>ยอดชำระ</span><span>${money(c.subtotal - co.discount + ship)}</span></div>
    `;
  };

  A.coState = co;
  A.pickAddr = (id) => {
    co.address = id;
    document.querySelectorAll('[data-addr]').forEach((e) => e.classList.toggle('on', +e.dataset.addr === id));
  };
  A.pickPay = (m) => {
    co.method = m;
    document.querySelectorAll('[data-pay]').forEach((e) => e.classList.toggle('on', e.dataset.pay === m));
  };
  A.applyCoupon = () => safe(async () => {
    const code = $('#coupon').value.trim();
    if (!code) { co.coupon = ''; co.discount = 0; return sum(); }
    const r = await api('POST', '/api/coupon/check', { code });
    co.coupon = r.code; co.discount = r.discount; sum(); toast(`ใช้โค้ดส่วนลด ${r.code} แล้ว (−${money(r.discount)})`);
  });
  A.useCouponHint = (code) => {
    const el = $('#coupon');
    if (el) {
      el.value = code;
      A.applyCoupon();
    }
  };
  A.placeOrder = () => safe(async () => {
    if (!co.address) return toast('กรุณาเพิ่มและเลือกที่อยู่จัดส่ง', true);
    const r = await api('POST', '/api/orders', { address_id: co.address, method: co.method, coupon_code: co.coupon });
    await loadCart(); toast('สั่งซื้อสำเร็จ'); go('#/orders?new=' + r.order_id);
  });

  app.innerHTML = `
    ${adminTestBanner()}
    ${checkoutSteps(2)}
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:16px">
      <h2 style="margin:0">ที่อยู่จัดส่งและชำระเงิน</h2>
      <a class="link" href="#/cart" style="font-size:13.5px">← กลับไปแก้ไขตะกร้า</a>
    </div>
    <div class="two-col">
      <div>
        <div class="panel">
          <h3>1. เลือกที่อยู่จัดส่ง</h3>
          ${addresses.map((a) => `
            <label class="opt-card ${a.address_id === co.address ? 'on' : ''}" data-addr="${a.address_id}">
              <input type="radio" name="addr" ${a.address_id === co.address ? 'checked' : ''} onchange="A.pickAddr(${a.address_id})">
              <div style="flex:1"><b>${esc(a.recipient)}</b> · ${esc(a.phone)}${a.is_default ? ' <span class="admin-cat-pill" style="margin-left:4px">หลัก</span>' : ''}<br><span class="muted">${esc(fmtAddr(a))}</span></div>
              <button type="button" class="btn ghost sm" style="flex:0 0 auto" onclick="event.preventDefault();event.stopPropagation();A.openEditAddress(${a.address_id})">✏️ แก้ไข</button>
            </label>
          `).join('')}
          ${addresses.length ? '' : '<p class="muted">ยังไม่มีที่อยู่จัดส่ง กรุณาเพิ่มที่อยู่ด้านล่าง</p>'}
          <details ${addresses.length ? '' : 'open'}><summary class="link">+ เพิ่มที่อยู่ใหม่</summary><div style="margin-top:14px">${addressForm('A.addAddress(event, true)')}</div></details>
        </div>

        <div class="panel">
          <h3>2. เลือกวิธีชำระเงิน</h3>
          ${state.config.pay_methods.map((m) => `
            <label class="opt-card ${m === co.method ? 'on' : ''}" data-pay="${esc(m)}">
              <input type="radio" name="pay" ${m === co.method ? 'checked' : ''} onchange="A.pickPay(this.parentElement.dataset.pay)">
              <div><b>${esc(m)}</b></div>
            </label>
          `).join('')}
          <p class="muted" style="font-size:13px;margin:6px 0 0">* จำลองระบบชำระเงิน (ยังไม่มีการตัดเงินจริง)</p>
        </div>
      </div>

      <aside class="panel summary">
        <h3>สรุปคำสั่งซื้อ (${c.count} ชิ้น)</h3>
        ${c.items.map((i) => `
          <div class="sum-row" style="font-size:13.5px">
            <span>${esc(i.name)} <span class="muted">(${esc(i.color)}/${esc(i.size)}) ×${i.quantity}</span></span>
            <span>${money(i.price * i.quantity)}</span>
          </div>
        `).join('')}
        <div class="coupon">
          <input id="coupon" placeholder="กรอกโค้ดส่วนลด" aria-label="โค้ดส่วนลด">
          <button type="button" class="btn ghost sm" onclick="A.applyCoupon()">ใช้โค้ด</button>
        </div>
        <div class="coupon-hints" aria-label="โค้ดแนะนำ">
          <button type="button" class="coupon-hint-btn" onclick="A.useCouponHint('WELCOME10')">🏷️ WELCOME10 ลด 10%</button>
          <button type="button" class="coupon-hint-btn" onclick="A.useCouponHint('SAVE100')">🏷️ SAVE100 ลด ฿100</button>
        </div>
        <div id="sum"></div>
        <button class="btn block" style="margin-top:16px" onclick="A.placeOrder()">✓ ยืนยันคำสั่งซื้อ</button>
      </aside>
    </div>
  `;
  sum();
};

let _addrCache = [];
const fmtAddr = (a) => [a.house_no, a.village, a.road, 'ต.' + a.subdistrict, 'อ./เขต ' + a.district, 'จ.' + a.province, a.postal_code].filter(Boolean).join(' ');
function addressForm(handler, v = {}, btnLabel = 'บันทึกที่อยู่', showCancel = false) {
  const f = (n, l, extra = '') => `<div class="field"><label>${l}</label><input name="${n}" value="${esc(v[n] || '')}" ${extra}></div>`;
  return `<form onsubmit="return ${handler}">
    <div class="row2">${f('recipient', 'ชื่อผู้รับ', 'required')}${f('phone', 'เบอร์โทรศัพท์', 'required type="tel"')}</div>
    <div class="row3">${f('house_no', 'บ้านเลขที่', 'required')}${f('village', 'หมู่บ้าน/หมู่ที่')}${f('road', 'ถนน')}</div>
    <div class="row3">${f('subdistrict', 'ตำบล/แขวง', 'required')}${f('district', 'อำเภอ/เขต', 'required')}${f('province', 'จังหวัด', 'required')}</div>
    <div class="row2">${f('postal_code', 'รหัสไปรษณีย์', 'required inputmode="numeric" maxlength="5" pattern="[0-9]{5}"')}
      <label style="display:flex;gap:8px;align-items:center;margin-top:24px"><input type="checkbox" name="is_default" style="width:auto" ${v.is_default ? 'checked' : ''}> ตั้งเป็นที่อยู่หลัก</label></div>
    <div class="actions" style="justify-content:${showCancel ? 'flex-end' : 'flex-start'};margin-top:6px">
      ${showCancel ? '<button type="button" class="btn ghost sm" onclick="A.closeModal()">ยกเลิก</button>' : ''}
      <button class="btn sm">${esc(btnLabel)}</button>
    </div>
  </form>`;
}

let _customerOrdersCache = [];

pages.orders = async (params) => {
  if (!state.user) return go('#/login');
  const { orders } = await api('GET', '/api/orders');
  _customerOrdersCache = orders || [];
  const fresh = +params.get('new') || 0;
  app.innerHTML = `
    ${adminTestBanner()}
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:16px">
      <h2 style="margin:0">${state.user.role === 'admin' ? 'คำสั่งซื้อ (โหมดทดลองซื้อ)' : 'คำสั่งซื้อของฉัน'}</h2>
      <a class="btn ghost sm" href="#/shop">🛍️ เลือกซื้อสินค้าต่อ</a>
    </div>
    ${fresh ? `${checkoutSteps(3)}<div class="panel" style="background:var(--ink);color:var(--cream);margin-bottom:18px">🎉 ขอบคุณที่สั่งซื้อ! คำสั่งซื้อ <b>#${fresh}</b> ได้รับการบันทึกเรียบร้อยแล้ว</div>` : ''}
    ${orders.length ? orders.map(orderCard).join('') : '<div class="empty"><h3>ยังไม่มีคำสั่งซื้อ</h3><a class="btn" style="margin-top:12px" href="#/shop">เริ่มเลือกชมสินค้า</a></div>'}
  `;
};

function orderItems(o) {
  return o.items.map((i) => `
    <div class="line">
      <a class="thumb" href="#/product/${i.product_id}">${art(i.image_url, i.color_hex)}</a>
      <div>
        <a class="name" href="#/product/${i.product_id}">${esc(i.name)}</a>
        <div class="opt">สี${esc(i.color)} · ไซส์ ${esc(i.size)} × ${i.quantity} ชิ้น</div>
      </div>
      <div style="font-weight:500">${money(i.unit_price * i.quantity)}</div>
    </div>
  `).join('');
}

function shipInfo(o) {
  if (!o.shipment) return '';
  const track = o.shipment.tracking_no || '';
  return `<div class="ship-box">
    <span>🚚 <b>${esc(o.shipment.carrier)}</b> · เลขพัสดุ <b><code>${esc(track)}</code></b> · ${SHIP_STATUS[o.shipment.status] || esc(o.shipment.status)} · ส่งเมื่อ ${dt(o.shipment.shipped_at)}</span>
    ${track ? `<button type="button" class="btn ghost sm" style="padding:4px 10px;font-size:12px" onclick="A.copyText(${JSON.stringify(track).replace(/"/g, '&quot;')}, 'คัดลอกเลขพัสดุแล้ว')">📋 คัดลอกเลขพัสดุ</button>` : ''}
  </div>`;
}

function orderTimeline(o) {
  if (o.status === 'cancelled') return '';
  const cod = o.payment?.method === 'เก็บเงินปลายทาง';
  const stepDone = o.status === 'completed' ? 4 : (o.status === 'shipped' ? 3 : (o.status === 'paid' ? 2 : 1));
  const steps = [
    ['สั่งซื้อแล้ว', stepDone >= 1],
    [cod ? 'รอชำระปลายทาง' : 'ชำระเงินแล้ว', stepDone >= 2 || (cod && stepDone >= 1)],
    ['กำลังจัดส่ง', stepDone >= 3],
    ['ได้รับสินค้า', stepDone >= 4]
  ];
  return `
    <div class="order-timeline" aria-label="สถานะคำสั่งซื้อ">
      ${steps.map(([label, done], idx) => {
        const isActive = !done && idx === stepDone;
        return `<div class="order-tl-step ${done ? 'done' : (isActive ? 'active' : '')}">
          <span class="order-tl-dot">${done ? '✓' : idx + 1}</span>
          <span>${esc(label)}</span>
        </div>`;
      }).join('')}
    </div>
  `;
}

function orderCard(o) {
  const cod = o.payment.method === 'เก็บเงินปลายทาง';
  const canEditAddr = ['pending', 'paid'].includes(o.status);
  return `
    <div class="panel order">
      <div class="order-head">
        <div><b>คำสั่งซื้อ #${o.order_id}</b> <span class="muted">· ${dt(o.order_date)}</span></div>
        <span class="status ${o.status}">${STATUS[o.status]}</span>
      </div>
      ${orderTimeline(o)}
      ${orderItems(o)}
      <div class="muted" style="font-size:13.5px;margin-top:10px">
        <b>จัดส่งถึง:</b> ${esc(o.ship_name)} (${esc(o.ship_phone)}) · ${esc(o.ship_address)}
        ${o.status === 'shipped' ? '<div style="font-size:12px;margin-top:2px">🔒 สินค้ากำลังจัดส่ง หากต้องการแก้ไขปลายทางกรุณาติดต่อแอดมินร้าน</div>' : ''}
      </div>
      <div class="muted" style="font-size:13.5px;margin-top:4px"><b>ชำระเงิน:</b> ${esc(o.payment.method)} (${PAY_STATUS[o.payment.status] || esc(o.payment.status)}${o.payment.paid_at ? ' · ' + dt(o.payment.paid_at) : ''})</div>
      ${shipInfo(o)}
      <div class="order-foot">
        <div>ยอดรวม <b style="font-size:18px">${money(o.total_price)}</b>${o.discount ? ` <span class="muted">(ส่วนลด ${money(o.discount)})</span>` : ''}</div>
        <div class="actions">
          ${o.status === 'pending' && !cod ? `<button class="btn sm" onclick="A.payOrder(${o.order_id})">💳 ชำระเงิน (จำลอง)</button>` : ''}
          ${canEditAddr ? `<button type="button" class="btn ghost sm" onclick="A.openEditOrderAddress(${o.order_id})">✏️ เปลี่ยนที่อยู่จัดส่ง</button>` : ''}
          ${o.status === 'pending' ? `<button class="btn danger sm" onclick="A.cancelOrder(${o.order_id})">ยกเลิก</button>` : ''}
          ${o.status === 'shipped' ? `<button class="btn sm" onclick="A.received(${o.order_id})">✓ ยืนยันได้รับสินค้าแล้ว</button>` : ''}
          ${['paid', 'shipped', 'completed'].includes(o.status) && o.items?.[0] ? `<a class="btn ghost sm" href="#/product/${o.items[0].product_id}">✍️ เขียนรีวิว</a>` : ''}
          ${state.user?.role === 'admin' ? `<button type="button" class="btn ghost sm" onclick="adminTab='orders';location.hash='#/admin'">⚙️ จัดการใน Admin</button>` : ''}
        </div>
      </div>
    </div>
  `;
}

pages.wishlist = async () => {
  if (!state.user) return go('#/login');
  const { products } = await api('GET', '/api/wishlist');
  app.innerHTML = `${adminTestBanner()}<h2>รายการโปรด (${products.length})</h2>${products.length ? `<div class="grid">${products.map(card).join('')}</div>` : '<div class="empty"><h3>ยังไม่มีสินค้าที่ถูกใจ</h3><a class="btn" href="#/shop">ไปเลือกสินค้า</a></div>'}`;
};

pages.account = async () => {
  if (!state.user) return go('#/login');
  const u = state.user;
  const { addresses } = await api('GET', '/api/addresses');
  _addrCache = addresses;
  if (u.role === 'admin') {
    app.innerHTML = `
      <h2>บัญชีผู้ดูแลระบบ <span class="muted" style="font-size:16px;font-weight:400">(#${u.id})</span></h2>
      <div class="panel">
        <p style="margin-top:0">
          <b>${esc(u.name)}</b><br>
          ${esc(u.email)}<br>
          ${esc(u.phone || '')}
        </p>
        <div class="actions">
          <a class="btn sm" href="#/admin">⚙️ ไปหน้าจัดการร้าน</a>
          <a class="btn ghost sm" href="#/shop">🛍️ ทดลองเลือกซื้อสินค้า</a>
          <a class="btn ghost sm" href="#/orders">📦 ดูคำสั่งซื้อที่ทดลองสั่ง</a>
        </div>
      </div>
      <div class="panel">
        <h3>ที่อยู่จัดส่ง (สำหรับโหมดทดลองซื้อ · ลูกค้าทดสอบ #${u.shop_customer_id || 1})</h3>
        ${addresses.map((a) => `
          <div class="opt-card" style="cursor:default">
            <div style="flex:1"><b>${esc(a.recipient)}</b> · ${esc(a.phone)} ${a.is_default ? '<span class="status completed" style="margin-left:6px">ที่อยู่หลัก</span>' : ''}<br><span class="muted">${esc(fmtAddr(a))}</span></div>
            <div class="actions">
              ${a.is_default ? '' : `<button type="button" class="btn ghost sm" onclick="A.defAddr(${a.address_id})">ตั้งเป็นหลัก</button>`}
              <button type="button" class="btn ghost sm" onclick="A.openEditAddress(${a.address_id})">✏️ แก้ไข</button>
              <button type="button" class="btn danger sm" onclick="A.delAddr(${a.address_id})">ลบ</button>
            </div>
          </div>
        `).join('') || '<p class="muted">ยังไม่มีที่อยู่จัดส่ง</p>'}
        <details><summary class="link">+ เพิ่มที่อยู่ใหม่</summary><div style="margin-top:14px">${addressForm('A.addAddress(event, false)')}</div></details>
      </div>
    `;
    return;
  }
  app.innerHTML = `
    <h2>บัญชีของฉัน</h2>
    <div class="panel">
      <h3>ข้อมูลส่วนตัว</h3>
      <form onsubmit="return A.saveProfile(event)">
        <div class="row2">
          <div class="field"><label>ชื่อ</label><input name="first_name" value="${esc(u.first_name)}" required></div>
          <div class="field"><label>นามสกุล</label><input name="last_name" value="${esc(u.last_name)}" required></div>
        </div>
        <div class="row2">
          <div class="field"><label>อีเมล</label><input value="${esc(u.email)}" disabled></div>
          <div class="field"><label>เบอร์โทรศัพท์</label><input name="phone" value="${esc(u.phone || '')}"></div>
        </div>
        <button class="btn sm">บันทึกข้อมูล</button>
      </form>
    </div>
    <div class="panel">
      <h3>ที่อยู่จัดส่ง (${addresses.length})</h3>
      ${addresses.map((a) => `
        <div class="opt-card" style="cursor:default">
          <div style="flex:1"><b>${esc(a.recipient)}</b> · ${esc(a.phone)} ${a.is_default ? '<span class="status completed" style="margin-left:6px">ที่อยู่หลัก</span>' : ''}<br><span class="muted">${esc(fmtAddr(a))}</span></div>
          <div class="actions">
            ${a.is_default ? '' : `<button type="button" class="btn ghost sm" onclick="A.defAddr(${a.address_id})">ตั้งเป็นหลัก</button>`}
            <button type="button" class="btn ghost sm" onclick="A.openEditAddress(${a.address_id})">✏️ แก้ไข</button>
            <button type="button" class="btn danger sm" onclick="A.delAddr(${a.address_id})">ลบ</button>
          </div>
        </div>
      `).join('') || '<p class="muted">ยังไม่มีที่อยู่จัดส่ง</p>'}
      <details><summary class="link">+ เพิ่มที่อยู่ใหม่</summary><div style="margin-top:14px">${addressForm('A.addAddress(event, false)')}</div></details>
    </div>
    <div class="panel">
      <h3>เปลี่ยนรหัสผ่าน</h3>
      <form onsubmit="return A.changePw(event)">
        <div class="row2">
          ${pwField('old_pw', 'old_password', 'รหัสผ่านเดิม', 'autocomplete="current-password" required')}
          ${pwField('new_pw', 'new_password', 'รหัสผ่านใหม่ (8 ตัวขึ้นไป)', 'minlength="8" autocomplete="new-password" required')}
        </div>
        <button class="btn sm">เปลี่ยนรหัสผ่าน</button>
      </form>
    </div>
  `;
};

/* ---------- Admin Panel (พร้อมระบบเพิ่มสินค้าและไซส์แบบด่วน & SQL Server Realtime) ---------- */
let adminTab = 'dash';
let activeSqlTable = 'product';
let lastSqlSnapshot = null;

pages.sql = async () => {
  if (state.user?.role !== 'admin') { go('#/login'); return; }
  adminTab = 'sql';
  go('#/admin');
};

pages.admin = async () => {
  if (state.user?.role !== 'admin') { go('#/login'); return; }
  if (adminTab === 'sql') adminTab = 'dash';
  const tabs = [
    ['dash', '📊 ภาพรวม'],
    ['products', '📦 สินค้า/สต็อก'],
    ['orders', '📑 คำสั่งซื้อ'],
    ['customers', '👥 ลูกค้า'],
    ['suppliers', '🏭 ซัพพลายเออร์/พนักงาน']
  ];
  app.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:16px">
      <h2 style="margin:0">ระบบจัดการร้านค้า (Admin)</h2>
    </div>
    <div id="adminSyncBanner"></div>
    <div class="tabs">${tabs.map(([k, l]) => `<button class="tab ${k === adminTab ? 'on' : ''}" onclick="A.tab('${k}')">${l}</button>`).join('')}</div>
    <div id="tab"></div>
  `;

  A.checkAdminSyncBanner?.();
  await adminTabs[adminTab]();
};

const _adminCache = { products: [], orders: [], customers: [], admins: [], suppliers: [], employees: [], coupons: [], lowStock: [], allowedCategories: [] };
const adminTabs = {};

/* ---------- Frontend Admin DataTable Engine (UI Only — Zero DB Changes) ---------- */
const _dtCollator = typeof Intl !== 'undefined' ? new Intl.Collator('th', { numeric: true, sensitivity: 'base' }) : null;
const _dtState = {
  lowStock: { q: '', filter: '', extra: '', sort: 'stock', dir: 'asc', page: 1, size: 10 },
  coupons: { q: '', filter: '', extra: '', sort: 'code', dir: 'asc', page: 1, size: 10 },
  products: { q: '', filter: '', extra: '', sort: 'id', dir: 'asc', page: 1, size: 10 },
  orders: { q: '', filter: '', extra: '', sort: 'id', dir: 'desc', page: 1, size: 10 },
  customers: { q: '', filter: '', extra: '', sort: 'id', dir: 'asc', page: 1, size: 10 },
  admins: { q: '', filter: '', extra: '', sort: 'id', dir: 'asc', page: 1, size: 10 },
  suppliers: { q: '', filter: '', extra: '', sort: 'id', dir: 'asc', page: 1, size: 10 },
  employees: { q: '', filter: '', extra: '', sort: 'id', dir: 'asc', page: 1, size: 10 }
};
const _dtConfigs = {};

function dtTh(key, col, label) {
  const st = _dtState[key] || {};
  const active = st.sort === col;
  const icon = active ? (st.dir === 'asc' ? '▲' : '▼') : '⇅';
  return `<th class="dt-th ${active ? 'is-sorted' : ''}" onclick="A.dtSort('${key}', '${col}')" role="button" tabindex="0" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();A.dtSort('${key}','${col}')}"><span>${label}</span><span class="dt-sort-ind">${icon}</span></th>`;
}

function dtSortPill(key, col, label) {
  const st = _dtState[key] || {};
  const active = st.sort === col;
  const icon = active ? (st.dir === 'asc' ? ' ▲' : ' ▼') : ' ⇅';
  return `<button type="button" class="dt-sort-pill ${active ? 'is-sorted' : ''}" onclick="A.dtSort('${key}', '${col}')">${label}<span>${icon}</span></button>`;
}

function dtPageList(page, totalPages) {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
  const pages = new Set([1, totalPages, page - 1, page, page + 1]);
  const valid = [...pages].filter((p) => p >= 1 && p <= totalPages).sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i < valid.length; i++) {
    if (i > 0 && valid[i] - valid[i - 1] > 1) out.push('...');
    out.push(valid[i]);
  }
  return out;
}

function dtCompute(key) {
  const st = _dtState[key] || (_dtState[key] = { q: '', filter: '', extra: '', sort: '', dir: 'asc', page: 1, size: 10 });
  const cfg = _dtConfigs[key];
  if (!cfg) return { slice: [], total: 0, filteredTotal: 0, page: 1, totalPages: 1, startIdx: 0, endIdx: 0, st };
  const all = cfg.items() || [];
  const q = (st.q || '').trim().toLowerCase();
  const filtered = all.filter((item) => cfg.match(item, st, q));
  const getter = cfg.sorters?.[st.sort];
  const sorted = getter ? [...filtered].sort((a, b) => {
    const va = getter(a);
    const vb = getter(b);
    let cmp = 0;
    if (typeof va === 'number' && typeof vb === 'number') {
      cmp = va - vb;
    } else {
      const sa = va == null ? '' : String(va);
      const sb = vb == null ? '' : String(vb);
      cmp = _dtCollator ? _dtCollator.compare(sa, sb) : sa.localeCompare(sb);
    }
    return st.dir === 'desc' ? -cmp : cmp;
  }) : filtered;

  const total = all.length;
  const filteredTotal = sorted.length;
  const size = Number(st.size);
  const totalPages = size > 0 ? Math.max(1, Math.ceil(filteredTotal / size)) : 1;
  const page = Math.min(Math.max(1, Number(st.page) || 1), totalPages);
  st.page = page;
  const startIdx = size > 0 ? (page - 1) * size : 0;
  const endIdx = size > 0 ? Math.min(startIdx + size, filteredTotal) : filteredTotal;
  const slice = size > 0 ? sorted.slice(startIdx, endIdx) : sorted;
  return { slice, total, filteredTotal, page, totalPages, startIdx, endIdx, st };
}

function dtToolbar(key, opts = {}) {
  const st = _dtState[key] || { q: '', filter: '', extra: '', size: 10 };
  const sizes = opts.sizes || [10, 20, 50, 0];
  const hasFilter = Boolean((st.q || '').trim() || st.filter || st.extra);
  return `
    <div class="dt-toolbar">
      <div class="dt-toolbar-left">
        <div class="dt-search-wrap">
          <span class="dt-search-icon" aria-hidden="true">🔍</span>
          <input id="dt-search-${key}" class="dt-search" type="search" placeholder="${esc(opts.placeholder || 'ค้นหาข้อมูล...')}" value="${esc(st.q || '')}" oninput="A.dtSearch('${key}', this.value)">
        </div>
        ${opts.filter1 ? `
          <select id="dt-f1-${key}" class="dt-select" aria-label="${esc(opts.filter1.label || 'ตัวกรอง 1')}" onchange="A.dtFilter('${key}', 'filter', this.value)">
            ${opts.filter1.options.map(([v, label]) => `<option value="${esc(v)}" ${String(st.filter) === String(v) ? 'selected' : ''}>${esc(label)}</option>`).join('')}
          </select>
        ` : ''}
        ${opts.filter2 ? `
          <select id="dt-f2-${key}" class="dt-select" aria-label="${esc(opts.filter2.label || 'ตัวกรอง 2')}" onchange="A.dtFilter('${key}', 'extra', this.value)">
            ${opts.filter2.options.map(([v, label]) => `<option value="${esc(v)}" ${String(st.extra) === String(v) ? 'selected' : ''}>${esc(label)}</option>`).join('')}
          </select>
        ` : ''}
        <button type="button" id="dt-reset-${key}" class="btn ghost sm" style="${hasFilter ? '' : 'display:none'}" onclick="A.dtReset('${key}')">✕ ล้างตัวกรอง</button>
      </div>
      <div class="dt-toolbar-right">
        <label class="dt-size-label">
          <span>แสดง</span>
          <select id="dt-size-${key}" class="dt-select" style="min-width:86px" onchange="A.dtSize('${key}', this.value)">
            ${sizes.map((n) => `<option value="${n}" ${Number(st.size) === Number(n) ? 'selected' : ''}>${n === 0 ? 'ทั้งหมด' : `${n} รายการ`}</option>`).join('')}
          </select>
        </label>
        ${opts.extraHtml || ''}
      </div>
    </div>
  `;
}

function dtPager(key, meta) {
  const { total, filteredTotal, page, totalPages, startIdx, endIdx, st } = meta;
  const hasFilter = Boolean((st.q || '').trim() || st.filter || st.extra);
  if (filteredTotal === 0) {
    return `
      <div class="dt-footer">
        <div class="dt-info">แสดง 0 รายการ${total > 0 ? ` (จากทั้งหมด ${total} รายการ)` : ''}</div>
        ${hasFilter ? `<button type="button" class="btn ghost sm" onclick="A.dtReset('${key}')">ล้างคำค้นหา/ตัวกรอง</button>` : ''}
      </div>
    `;
  }
  const pages = dtPageList(page, totalPages);
  return `
    <div class="dt-footer">
      <div class="dt-info">
        แสดง <b>${startIdx + 1}–${endIdx}</b> จาก <b>${filteredTotal}</b> รายการ
        ${filteredTotal !== total ? `<span class="muted">(กรองจากทั้งหมด ${total} รายการ)</span>` : ''}
      </div>
      <div class="dt-pager">
        <button type="button" class="dt-pg-btn" ${page <= 1 ? 'disabled' : `onclick="A.dtPage('${key}', ${page - 1})"`}>‹ ก่อนหน้า</button>
        ${pages.map((p) => (p === '...'
          ? '<span class="dt-pg-dots">…</span>'
          : `<button type="button" class="dt-pg-btn ${p === page ? 'on' : ''}" onclick="A.dtPage('${key}', ${p})">${p}</button>`
        )).join('')}
        <button type="button" class="dt-pg-btn" ${page >= totalPages ? 'disabled' : `onclick="A.dtPage('${key}', ${page + 1})"`}>ถัดไป ›</button>
      </div>
    </div>
  `;
}

function dtRenderBody(key) {
  const cfg = _dtConfigs[key];
  if (!cfg) return '';
  const meta = dtCompute(key);
  const resetBtn = $(`#dt-reset-${key}`);
  if (resetBtn) {
    const hasFilter = Boolean((meta.st.q || '').trim() || meta.st.filter || meta.st.extra);
    resetBtn.style.display = hasFilter ? '' : 'none';
  }
  return cfg.render(meta.slice, meta);
}

adminTabs.dash = async () => {
  const [s, couponRes] = await Promise.all([
    api('GET', '/api/admin/stats'),
    api('GET', '/api/admin/coupons').catch(() => ({ coupons: [] }))
  ]);
  const coupons = couponRes.coupons || [];
  _adminCache.coupons = coupons;
  _adminCache.lowStock = s.low_stock || [];

  _dtConfigs.lowStock = {
    items: () => _adminCache.lowStock,
    match: (v, _st, q) => !q || `${v.name} ${v.color} ${v.size} ${v.stock}`.toLowerCase().includes(q),
    sorters: {
      name: (v) => v.name || '',
      color: (v) => v.color || '',
      size: (v) => v.size || '',
      stock: (v) => Number(v.stock || 0)
    },
    render: (slice, meta) => `
      <div class="table-wrap">
        <table class="dt-table">
          <thead><tr>
            ${dtTh('lowStock', 'name', 'สินค้า')}
            ${dtTh('lowStock', 'color', 'สี')}
            ${dtTh('lowStock', 'size', 'ไซซ์')}
            ${dtTh('lowStock', 'stock', 'คงเหลือ')}
          </tr></thead>
          <tbody>
            ${slice.length
              ? slice.map((v) => `<tr><td>${esc(v.name)}</td><td>${esc(v.color)}</td><td>${esc(v.size)}</td><td><b style="color:var(--danger)">${v.stock}</b></td></tr>`).join('')
              : '<tr><td colspan="4" class="muted" style="text-align:center;padding:18px">ไม่พบรายการที่ตรงกับการค้นหา</td></tr>'}
          </tbody>
        </table>
      </div>
      ${dtPager('lowStock', meta)}
    `
  };

  _dtConfigs.coupons = {
    items: () => _adminCache.coupons,
    match: (c, st, q) => {
      if (st.filter === 'active' && !c.active) return false;
      if (st.filter === 'inactive' && c.active) return false;
      return !q || `${c.code} ${c.type} ${c.value} ${c.min_total || 0}`.toLowerCase().includes(q);
    },
    sorters: {
      code: (c) => c.code || '',
      type: (c) => c.type || '',
      value: (c) => Number(c.value || 0),
      min_total: (c) => Number(c.min_total || 0),
      active: (c) => (c.active ? 1 : 0)
    },
    render: (slice, meta) => `
      <div class="table-wrap">
        <table class="dt-table">
          <thead><tr>
            ${dtTh('coupons', 'code', 'โค้ดส่วนลด')}
            ${dtTh('coupons', 'type', 'ประเภท')}
            ${dtTh('coupons', 'value', 'มูลค่าส่วนลด')}
            ${dtTh('coupons', 'min_total', 'ยอดสั่งซื้อขั้นต่ำ')}
            ${dtTh('coupons', 'active', 'สถานะ')}
            <th>การจัดการ</th>
          </tr></thead>
          <tbody>
            ${slice.length ? slice.map((c) => `
              <tr>
                <td><b><code>${esc(c.code)}</code></b></td>
                <td>${c.type === 'percent' ? 'เปอร์เซ็นต์ (%)' : 'ลดจำนวนเงิน (฿)'}</td>
                <td><b>${c.type === 'percent' ? `${Number(c.value)}%` : money(c.value)}</b></td>
                <td>${Number(c.min_total || 0) > 0 ? money(c.min_total) : 'ไม่มีขั้นต่ำ'}</td>
                <td><span class="status ${c.active ? 'paid' : 'cancelled'}">${c.active ? 'เปิดใช้งาน' : 'ปิดใช้งาน'}</span></td>
                <td class="actions" style="white-space:nowrap">
                  <button type="button" class="btn ghost sm" onclick="A.openEditCoupon(${JSON.stringify(c.code).replace(/"/g, '&quot;')})">✏️ แก้ไข</button>
                  <button type="button" class="btn danger sm" onclick="A.deleteCoupon(${JSON.stringify(c.code).replace(/"/g, '&quot;')})">ลบ</button>
                </td>
              </tr>
            `).join('') : `<tr><td colspan="6" class="muted" style="text-align:center;padding:18px">${meta.total ? 'ไม่พบคูปองที่ตรงกับเงื่อนไข' : 'ยังไม่มีคูปองส่วนลด'}</td></tr>`}
          </tbody>
        </table>
      </div>
      ${meta.total ? dtPager('coupons', meta) : ''}
    `
  };

  $('#tab').innerHTML = `
    <div class="stats">
      <div class="stat clickable" onclick="A.tab('orders')" title="ดูคำสั่งซื้อทั้งหมด"><small>รายได้ (ชำระแล้ว)</small><b data-count="${s.revenue}" data-money="1">${money(s.revenue)}</b></div>
      <div class="stat clickable" onclick="A.tab('orders')" title="จัดการคำสั่งซื้อ"><small>คำสั่งซื้อทั้งหมด</small><b data-count="${s.orders}">${s.orders}</b></div>
      <div class="stat clickable ${s.pending > 0 ? 'is-alert' : ''}" onclick="A.adminFilterOrders('pending')" title="ดูรายการรอดำเนินการ"><small>รอดำเนินการ</small><b data-count="${s.pending}">${s.pending}</b></div>
      <div class="stat clickable" onclick="A.tab('customers')" title="ดูรายชื่อสมาชิก"><small>สมาชิกทั้งหมด</small><b data-count="${s.customers}">${s.customers}</b></div>
      <div class="stat clickable" onclick="A.tab('products')" title="จัดการสินค้าและสต็อก"><small>สินค้าที่วางขาย</small><b data-count="${s.products}">${s.products}</b></div>
    </div>

    <div class="admin-quick-bar">
      <span style="font-size:13.5px;color:var(--ink-2)">⚡ <b>ทางลัดจัดการร้าน</b> — เลือกงานที่ใช้บ่อยได้ทันที</span>
      <div class="actions">
        <button type="button" class="btn sm" onclick="A.openAddProduct()">+ เพิ่มสินค้าใหม่</button>
        <button type="button" class="btn ghost sm" onclick="A.adminFilterOrders('')">📑 จัดการออเดอร์ (${s.orders})</button>
        <button type="button" class="btn ghost sm" onclick="A.tab('customers')">👥 ดูสมาชิก (${s.customers})</button>
      </div>
    </div>

    <div class="panel dt-box" id="dt-box-lowStock">
      <h3>สินค้าใกล้หมด (≤ 3 ชิ้น) <span class="muted" style="font-size:13.5px;font-weight:400">(${_adminCache.lowStock.length} รายการ)</span></h3>
      ${_adminCache.lowStock.length ? `
        ${dtToolbar('lowStock', { placeholder: 'ค้นหาชื่อสินค้า / สี / ไซซ์...' })}
        <div id="dt-body-lowStock">${dtRenderBody('lowStock')}</div>
      ` : '<p class="muted" style="margin:0">✓ สต็อกสินค้าทุกรายการอยู่ในเกณฑ์ปกติ</p>'}
    </div>
    <div class="panel dt-box" id="dt-box-coupons">
      <h3>🎟️ จัดการคูปองส่วนลด <span class="muted" style="font-size:13.5px;font-weight:400">(${coupons.length} รายการ)</span></h3>
      ${coupons.length ? dtToolbar('coupons', {
        placeholder: 'ค้นหารหัสคูปอง / ส่วนลด...',
        filter1: { label: 'สถานะคูปอง', options: [['', 'ทุกสถานะ'], ['active', 'เปิดใช้งาน'], ['inactive', 'ปิดใช้งาน']] }
      }) : ''}
      <div id="dt-body-coupons">${dtRenderBody('coupons')}</div>
      <details class="admin-add-details" ${coupons.length ? '' : 'open'}>
        <summary>+ เพิ่มคูปองส่วนลดใหม่</summary>
        <form class="admin-form-grid" onsubmit="return A.addCoupon(event)">
          <div class="field"><label>รหัสคูปอง *</label><input name="code" placeholder="เช่น SALE20" style="text-transform:uppercase" required></div>
          <div class="field"><label>ประเภท</label><select name="type"><option value="percent">ลดเป็น %</option><option value="fixed">ลดเป็นบาท (฿)</option></select></div>
          <div class="field"><label>มูลค่าส่วนลด *</label><input name="value" type="number" min="1" step="1" placeholder="เช่น 10" required></div>
          <div class="field"><label>ยอดขั้นต่ำ (฿)</label><input name="min_total" type="number" min="0" step="1" value="0"></div>
          <div class="field"><label>สถานะ</label><select name="active"><option value="1">เปิดใช้งาน</option><option value="0">ปิดใช้งาน</option></select></div>
          <button class="btn sm">+ บันทึกคูปอง</button>
        </form>
      </details>
    </div>
  `;
  animateCounters();
};

adminTabs.products = async () => {
  const { products, suppliers, employees = [], allowed_categories } = await api('GET', '/api/admin/products');
  const cats = allowed_categories || ['เสื้อยืด', 'เสื้อโปโล', 'เสื้อแขนยาว', 'กางเกง'];
  _adminCache.products = products;
  _adminCache.suppliers = suppliers;
  _adminCache.employees = employees;
  _adminCache.allowedCategories = cats;

  const supOpts = (cur) => '<option value="">— ไม่ระบุ —</option>' + suppliers.map((s) => `<option value="${s.supplier_id}" ${s.supplier_id === cur ? 'selected' : ''}>#${s.supplier_id} ${esc(s.name)}</option>`).join('');
  const empOpts = (cur) => '<option value="">— ไม่ระบุ —</option>' + employees.map((e) => `<option value="${e.employee_id}" ${e.employee_id === cur ? 'selected' : ''}>#${e.employee_id} ${esc(e.first_name)} ${esc(e.last_name)}${e.position ? ` (${esc(e.position)})` : ''}</option>`).join('');
  const prodMinPrice = (p) => {
    const prices = (p.variants || []).map((v) => Number(v.price)).filter((n) => Number.isFinite(n));
    return prices.length ? Math.min(...prices) : 0;
  };
  const prodPriceText = (p) => {
    const prices = (p.variants || []).map((v) => Number(v.price)).filter((n) => Number.isFinite(n));
    if (!prices.length) return '';
    const minP = Math.min(...prices);
    const maxP = Math.max(...prices);
    return minP === maxP ? money(minP) : `${money(minP)}–${money(maxP)}`;
  };

  _dtConfigs.products = {
    items: () => _adminCache.products,
    match: (p, st, q) => {
      if (st.filter && p.category !== st.filter) return false;
      if (st.extra === 'active' && p.status !== 'active') return false;
      if (st.extra === 'inactive' && p.status !== 'inactive') return false;
      if (st.extra === 'low' && Number(p.stock || 0) > 5) return false;
      if (!q) return true;
      const variantText = (p.variants || []).map((v) => `${v.variant_id} ${v.color} ${v.size} ${v.price}`).join(' ');
      return `${p.product_id} ${p.name} ${p.category} ${p.description || ''} ${p.supplier_name || ''} ${p.employee_name || ''} ${variantText}`
        .toLowerCase()
        .includes(q);
    },
    sorters: {
      id: (p) => Number(p.product_id || 0),
      name: (p) => p.name || '',
      category: (p) => p.category || '',
      stock: (p) => Number(p.stock || 0),
      price: (p) => prodMinPrice(p),
      status: (p) => (p.status === 'active' ? 1 : 2)
    },
    render: (slice, meta) => {
      const catList = _adminCache.allowedCategories;
      return `
        <div class="dt-sort-bar">
          <span class="muted" style="font-size:12.5px">เรียงตาม:</span>
          ${dtSortPill('products', 'id', '#ID')}
          ${dtSortPill('products', 'name', 'ชื่อสินค้า')}
          ${dtSortPill('products', 'category', 'หมวดหมู่')}
          ${dtSortPill('products', 'price', 'ราคา')}
          ${dtSortPill('products', 'stock', 'สต็อกรวม')}
          ${dtSortPill('products', 'status', 'สถานะ')}
        </div>
        ${slice.length ? slice.map((p) => {
          const colorGroups = [...(p.variants || []).reduce((m, v) => {
            const cur = m.get(v.color) || { color: v.color, hex: v.color_hex, count: 0, img: '' };
            cur.count += 1;
            if (!cur.img && v.image_url) cur.img = v.image_url;
            m.set(v.color, cur);
            return m;
          }, new Map()).values()];
          const stk = Number(p.stock || 0);
          const stockClass = stk === 0 ? 'out' : (stk <= 5 ? 'low' : 'ok');
          const stockLabel = stk === 0 ? 'สินค้าหมด' : `สต็อก ${stk} ชิ้น`;
          return `
          <details class="prod" ${A._openProds?.has(p.product_id) ? 'open' : ''} ontoggle="A._openProds=A._openProds||new Set();this.open?A._openProds.add(${p.product_id}):A._openProds.delete(${p.product_id})">
            <summary>
              <div class="admin-prod-row">
                <span class="admin-prod-thumb">${art(p.image_url, colorGroups[0]?.hex || '#FAF7F2')}</span>
                <div style="min-width:0">
                  <div><b>#${p.product_id} ${esc(p.name)}</b></div>
                  <div class="admin-prod-meta">
                    <span class="admin-cat-pill">${esc(p.category)}</span>
                    ${prodPriceText(p) ? `<span><b>${prodPriceText(p)}</b></span>` : ''}
                    <span class="admin-stock-pill ${stockClass}">${stockLabel}</span>
                    ${colorGroups.length ? `<span style="display:inline-flex;align-items:center;gap:3px">${colorGroups.slice(0, 5).map((cg) => `<span class="dot" style="margin:0;background:${esc(cg.hex || '#EADFC8')}" title="${esc(cg.color)}"></span>`).join('')}${colorGroups.length > 5 ? `<span>+${colorGroups.length - 5}</span>` : ''}</span>` : ''}
                    ${p.supplier_name ? `<span>· ${esc(p.supplier_name)}</span>` : ''}
                  </div>
                </div>
              </div>
              <span style="display:inline-flex;align-items:center;gap:8px;flex-shrink:0">
                <button type="button" class="btn ghost sm" style="padding:4px 10px" onclick="event.preventDefault();event.stopPropagation();A.openEditProduct(${p.product_id})" title="แก้ไขชื่อและข้อมูลสินค้า">✏️ แก้ชื่อ</button>
                <span class="status ${p.status === 'active' ? 'paid' : 'cancelled'}" style="white-space:nowrap">${p.status === 'active' ? 'วางขาย' : 'ซ่อน'}</span>
              </span>
            </summary>
            <div class="inner">
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin:12px 0">
                <h4 style="margin:0">รูปแบบ ไซส์ และสต็อก (Product_ID: #${p.product_id})</h4>
                <div class="actions">
                  <button type="button" class="btn ghost sm" onclick="A.openEditProduct(${p.product_id})">✏️ แก้ไขชื่อ / ข้อมูลสินค้า</button>
                  <button type="button" class="btn danger sm" onclick="A.deleteProduct(${p.product_id})">🗑️ ลบสินค้านี้</button>
                </div>
              </div>
              ${p.variants && p.variants.length ? `
                <div class="table-wrap">
                  <table>
                    <tr><th># (Variant_ID)</th><th>สี</th><th>ไซซ์</th><th>รูปสีนี้ (ไม่บังคับ)</th><th>ราคา</th><th>สต็อก</th><th>การจัดการ</th></tr>
                    ${p.variants.map((v) => `
                      <tr>
                        <td><b>#${v.variant_id}</b></td>
                        <td><span class="dot" style="background:${esc(v.color_hex)}"></span>${esc(v.color)}</td>
                        <td><b>${esc(v.size)}</b></td>
                        <td>
                          <div style="display:flex;align-items:center;gap:6px;min-width:190px">
                            <span class="mini-thumb" id="vthumb${v.variant_id}">${art(v.image_url || p.image_url, v.color_hex)}</span>
                            <input class="mini-in" type="text" id="vimg${v.variant_id}" value="${esc(v.image_url || '')}" placeholder="ว่าง = ใช้รูปหลัก" style="flex:1;min-width:130px;width:auto" oninput="A.previewMiniThumb('vthumb${v.variant_id}', this.value || ${JSON.stringify(p.image_url || '').replace(/"/g, '&quot;')}, ${JSON.stringify(v.color_hex || '#FAF7F2').replace(/"/g, '&quot;')})">
                          </div>
                        </td>
                        <td><input class="mini-in" type="number" min="1" id="vp${v.variant_id}" value="${v.price}"></td>
                        <td><input class="mini-in" type="number" min="0" id="vs${v.variant_id}" value="${v.stock}"></td>
                        <td class="actions">
                          <button class="btn ghost sm" onclick="A.saveVariant(${v.variant_id})">บันทึก</button>
                          <button class="btn danger sm" onclick="A.delVariant(${v.variant_id})">ลบ</button>
                        </td>
                      </tr>
                    `).join('')}
                  </table>
                </div>
                <div class="color-photo-box">
                  <b>🎨 กำหนดรูปภาพตามสี (อัปเดตทุกไซซ์ของสีเดียวกันในคลิกเดียว):</b>
                  <div class="muted" style="font-size:12px;margin-top:2px">เมื่อลูกค้ากดเลือกสีในหน้าร้าน รูปเสื้อจะเปลี่ยนตามลิงก์ที่ตั้งไว้ (ถ้าเว้นว่างจะใช้รูปหลักของสินค้า)</div>
                  <div class="color-photo-list">
                    ${colorGroups.map((cg, ci) => `
                      <div class="color-photo-row">
                        <span class="color-photo-name"><span class="dot" style="background:${esc(cg.hex)}"></span>${esc(cg.color)} <span class="muted" style="font-weight:400">(${cg.count} ไซซ์)</span></span>
                        <span class="mini-thumb" id="cp-thumb-${p.product_id}-${ci}">${art(cg.img || p.image_url, cg.hex)}</span>
                        <input class="color-photo-in" id="cp-in-${p.product_id}-${ci}" value="${esc(cg.img || '')}" placeholder="วางลิงก์รูปเสื้อสี ${esc(cg.color)} (https://...)" oninput="A.previewMiniThumb('cp-thumb-${p.product_id}-${ci}', this.value || ${JSON.stringify(p.image_url || '').replace(/"/g, '&quot;')}, ${JSON.stringify(cg.hex || '#FAF7F2').replace(/"/g, '&quot;')})">
                        <button type="button" class="btn sm" onclick="A.saveColorImage(${p.product_id}, ${JSON.stringify(cg.color).replace(/"/g, '&quot;')}, 'cp-in-${p.product_id}-${ci}')">💾 บันทึกรูปสีนี้</button>
                      </div>
                    `).join('')}
                  </div>
                </div>
              ` : '<p class="muted">ยังไม่มีรูปแบบไซส์/สี (กรุณาเพิ่มด้านล่าง)</p>'}

              <!-- Batch Add Sizes for existing product -->
              <div class="batch-box" style="margin:16px 0 12px;background:var(--cream);border:1px solid var(--line);border-radius:var(--radius);padding:16px">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
                  <b>⚡ เพิ่มหลายไซส์พร้อมกัน (Batch Add Sizes):</b>
                  <span class="muted" style="font-size:12.5px">หมวดหมู่: ${esc(p.category)}</span>
                </div>
                <form onsubmit="return A.addBatchVariants(event, ${p.product_id})">
                  <div class="row4">
                    <div class="field"><label>ชื่อสี *</label><input name="color" placeholder="เช่น ดำ, ขาว, ครีม" required></div>
                    <div class="field"><label>โค้ดสี</label><input name="color_hex" type="color" value="#141414" style="padding:2px;height:42px" aria-label="เลือกสี"></div>
                    <div class="field"><label>ราคาต่อชิ้น (฿) *</label><input name="price" type="number" min="1" placeholder="เช่น 390" required></div>
                    <div class="field"><label>สต็อกต่อไซส์ *</label><input name="stock" type="number" min="0" value="10" placeholder="เช่น 10" required></div>
                  </div>
                  <div class="field" style="margin-top:8px">
                    <label>🖼️ ลิงก์รูปภาพของสีนี้ (ไม่บังคับ — ถ้าว่างใช้รูปหลักของสินค้า)</label>
                    <input name="image_url" placeholder="https://... รูปเสื้อสีนี้โดยเฉพาะ (เวลาลูกค้ากดเลือกสี รูปจะเปลี่ยนตาม)">
                  </div>
                  <div class="field" style="margin-top:6px">
                    <label>เลือกไซส์ที่ต้องการเพิ่ม:</label>
                    <div class="size-checks">
                      ${(p.category === 'กางเกง' ? ['28', '30', '32', '34', '36'] : ['S', 'M', 'L', 'XL', '2XL']).map((sz, idx) => `
                        <label class="size-check-label">
                          <input type="checkbox" name="sizes" value="${sz}" ${idx < 4 ? 'checked' : ''}>
                          <span>${sz}</span>
                        </label>
                      `).join('')}
                    </div>
                  </div>
                  <div style="display:flex;gap:10px;align-items:center;margin-top:12px;flex-wrap:wrap">
                    <button class="btn sm" style="background:var(--ink);color:var(--cream)">+ เพิ่มทุกไซส์ที่เลือกพร้อมกัน</button>
                    <button type="button" class="btn ghost sm" onclick="A.toggleFormSizes(this.form, true)">เลือกทั้งหมด</button>
                    <button type="button" class="btn ghost sm" onclick="A.toggleFormSizes(this.form, false)">ยกเลิกทั้งหมด</button>
                  </div>
                </form>
              </div>

              <details style="margin:10px 0 16px">
                <summary class="link muted" style="font-size:13px;cursor:pointer">+ หรือเพิ่มรูปแบบเดี่ยวทีละ 1 ไซส์</summary>
                <form class="inline-form" style="margin-top:10px" onsubmit="return A.addVariant(event, ${p.product_id})">
                  <input name="color" placeholder="สี เช่น ดำ" required>
                  <input name="color_hex" type="color" value="#141414" style="padding:2px;height:42px;max-width:60px" aria-label="สี">
                  <input name="size" placeholder="ไซซ์ เช่น L" required>
                  <input name="price" type="number" min="1" placeholder="ราคา" required>
                  <input name="stock" type="number" min="0" placeholder="สต็อก" required>
                  <input name="image_url" placeholder="ลิงก์รูปสีนี้ (ไม่บังคับ)" style="min-width:170px">
                  <button class="btn sm">+ เพิ่มรูปแบบเดี่ยว</button>
                </form>
              </details>

              <h4 style="margin-top:22px">แก้ไขข้อมูลสินค้า</h4>
              <form onsubmit="return A.saveProduct(event, ${p.product_id})">
                <div class="row2">
                  <div class="field"><label>ชื่อสินค้า</label><input name="name" value="${esc(p.name)}" required></div>
                  <div class="field">
                    <label>หมวดหมู่</label>
                    <select name="category">
                      ${catList.map((c) => `<option value="${c}" ${c === p.category ? 'selected' : ''}>${c}</option>`).join('')}
                    </select>
                  </div>
                </div>
                <div class="field"><label>รายละเอียด</label><textarea name="description" rows="2">${esc(p.description)}</textarea></div>
                <div class="row4">
                  <div class="field"><label>รูปภาพ</label><input name="image_url" value="${esc(p.image_url)}"></div>
                  <div class="field"><label>ซัพพลายเออร์ (จัดหาสินค้า)</label><select name="supplier_id">${supOpts(p.supplier_id)}</select></div>
                  <div class="field"><label>พนักงานผู้ดูแลสินค้า (Employee)</label><select name="employee_id">${empOpts(p.employee_id)}</select></div>
                  <div class="field"><label>สถานะ</label><select name="status"><option value="active">วางขาย</option><option value="inactive" ${p.status === 'inactive' ? 'selected' : ''}>ซ่อน</option></select></div>
                </div>
                <label style="display:flex;gap:8px;align-items:center;margin-bottom:12px"><input type="checkbox" name="is_featured" style="width:auto" ${p.is_featured ? 'checked' : ''}> แสดงเป็นสินค้าแนะนำที่หน้าแรก</label>
                <button class="btn sm">บันทึกการแก้ไข</button>
              </form>
            </div>
          </details>
        `;
        }).join('') : `<div class="dt-empty"><h3>${meta.total ? 'ไม่พบสินค้าที่ตรงกับการค้นหาหรือตัวกรอง' : 'ยังไม่มีสินค้าในสต็อก'}</h3><p class="muted">${meta.total ? 'ลองเปลี่ยนคำค้นหาหรือกดปุ่มล้างตัวกรอง' : 'กดปุ่ม "+ เพิ่มสินค้าใหม่" ด้านบนเพื่อเริ่มลงสินค้าได้เลย'}</p></div>`}
        ${meta.total ? dtPager('products', meta) : ''}
      `;
    }
  };

  $('#tab').innerHTML = `
    <details class="prod" id="addProdDetails" style="margin-bottom:18px" ${products.length === 0 ? 'open' : ''}>
      <summary style="font-size:15.5px;background:var(--cream);font-weight:500">
        <span><b>+ เพิ่มสินค้าใหม่พร้อมไซส์และสต็อก</b> <span class="muted" style="font-size:13px;font-weight:400">(คลิกเพื่อเปิด/ซ่อนฟอร์ม)</span></span>
      </summary>
      <div class="inner" style="padding-top:16px">
        <form onsubmit="return A.saveProductWithVariants(event)">
          <div class="row2">
            <div class="field">
              <label>หมวดหมู่สินค้า *</label>
              <select name="category" id="newProdCat" onchange="A.onCatChange(this.value)">
                ${cats.map((c) => `<option value="${c}">${c}</option>`).join('')}
              </select>
            </div>
            <div class="field"><label>ชื่อสินค้า *</label><input name="name" placeholder="เช่น เสื้อยืด Heavy Cotton" required></div>
          </div>
          <div class="field"><label>รายละเอียดสินค้า</label><textarea name="description" rows="2" placeholder="อธิบายเนื้อผ้า ทรงเสื้อ หรือคุณสมบัติเด่น..."></textarea></div>
          <div class="row4">
            <div class="field">
              <label>รูปภาพหลัก (ลิงก์ URL หรือรูปวาด)</label>
              <input name="image_url" id="newProdImg" value="shape:tee" placeholder="shape:tee หรือ https://...">
            </div>
            <div class="field"><label>ซัพพลายเออร์ (จัดหาสินค้า)</label><select name="supplier_id">${supOpts(null)}</select></div>
            <div class="field"><label>พนักงานผู้ดูแลสินค้า (Employee)</label><select name="employee_id">${empOpts(employees[0]?.employee_id || null)}</select></div>
            <div class="field"><label>สถานะ</label><select name="status"><option value="active">วางขาย</option><option value="inactive">ซ่อน</option></select></div>
          </div>
          <label style="display:flex;gap:8px;align-items:center;margin:8px 0 16px"><input type="checkbox" name="is_featured" style="width:auto" checked> แสดงเป็นสินค้าแนะนำที่หน้าแรก</label>

          <!-- Quick Variant Generator -->
          <div class="batch-box">
            <b>⚡ สร้างรูปแบบ ไซส์ และสต็อกตั้งต้นพร้อมกัน:</b>
            <div class="row3" style="margin-top:10px">
              <div class="field"><label>ชื่อสี</label><input name="batch_color" value="ครีม" placeholder="เช่น ครีม, ดำ, ขาว" required></div>
              <div class="field"><label>โค้ดสี</label><input name="batch_color_hex" type="color" value="#EADFC8" style="padding:2px;height:42px" aria-label="เลือกสี"></div>
              <div class="field"><label>ราคาต่อชิ้น (บาท)</label><input name="batch_price" type="number" min="1" value="390" required></div>
            </div>
            <div class="field" style="margin-top:6px">
              <label>🖼️ ลิงก์รูปภาพของสีนี้ (ไม่บังคับ — ถ้าว่างใช้รูปภาพหลักด้านบน)</label>
              <input name="batch_image_url" placeholder="https://... (ถ้ามีหลายสี ค่อยเพิ่มสีอื่นพร้อมรูปแยกทีหลังได้)">
            </div>
            <div class="field">
              <label>เลือกไซส์และจำนวนสต็อกต่อไซส์:</label>
              <div id="sizeCheckboxes" class="size-checks"></div>
              <div style="display:flex;gap:12px;align-items:center;margin-top:8px">
                <span class="muted" style="font-size:13px">สต็อกเริ่มต้นต่อไซส์:</span>
                <input name="batch_stock" type="number" min="0" value="10" style="width:100px;padding:6px 10px">
                <button type="button" class="btn ghost sm" onclick="A.selectAllSizes(true)">เลือกไซส์ทั้งหมด</button>
              </div>
            </div>
          </div>

          <button class="btn block" style="margin-top:14px">บันทึกและสร้างสินค้าพร้อมสต็อก</button>
        </form>
      </div>
    </details>

    <div class="panel dt-box" id="dt-box-products">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px">
        <h3 style="margin:0">📦 รายการสินค้าในร้าน (${products.length} รายการ)</h3>
        <div class="actions">
          <button type="button" class="btn sm" onclick="A.openAddProduct()">+ เพิ่มสินค้าใหม่</button>
          <button type="button" class="btn ghost sm" onclick="A.tab('products')">🔄 รีเฟรช</button>
        </div>
      </div>
      ${products.length ? dtToolbar('products', {
        placeholder: 'ค้นหา #ID / ชื่อสินค้า / ซัพพลายเออร์ / สี / ไซซ์...',
        filter1: { label: 'หมวดหมู่', options: [['', 'ทุกหมวดหมู่'], ...cats.map((c) => [c, c])] },
        filter2: { label: 'สถานะและสต็อก', options: [['', 'ทุกสถานะ'], ['active', 'วางขาย'], ['inactive', 'ซ่อน'], ['low', 'สต็อกต่ำ (≤ 5 ชิ้น)']] }
      }) : ''}
      <div id="dt-body-products">${dtRenderBody('products')}</div>
    </div>
  `;
  A.onCatChange($('#newProdCat')?.value || 'เสื้อยืด');
};

adminTabs.orders = async () => {
  const { orders } = await api('GET', '/api/admin/orders');
  _adminCache.orders = orders || [];

  const payMethods = [...new Set(_adminCache.orders.map((o) => o.payment?.method).filter(Boolean))];
  const statusRank = { pending: 1, paid: 2, shipped: 3, completed: 4, cancelled: 5 };
  const statusCounts = _adminCache.orders.reduce((acc, o) => {
    acc[o.status] = (acc[o.status] || 0) + 1;
    return acc;
  }, {});

  _dtConfigs.orders = {
    items: () => _adminCache.orders,
    match: (o, st, q) => {
      if (st.filter && o.status !== st.filter) return false;
      if (st.extra && o.payment?.method !== st.extra) return false;
      if (!q) return true;
      const itemText = (o.items || []).map((i) => `${i.name} ${i.color} ${i.size} ${i.product_id}`).join(' ');
      const trackText = o.shipment ? `${o.shipment.carrier || ''} ${o.shipment.tracking_no || ''}` : '';
      return `${o.order_id} ${o.customer_id} ${o.customer} ${o.ship_name} ${o.ship_phone} ${o.ship_address} ${o.payment?.method || ''} ${trackText} ${itemText}`
        .toLowerCase()
        .includes(q);
    },
    sorters: {
      id: (o) => Number(o.order_id || 0),
      date: (o) => Date.parse(o.order_date) || Number(o.order_id || 0),
      customer: (o) => o.customer || '',
      total: (o) => Number(o.total_price || 0),
      status: (o) => statusRank[o.status] || 99
    },
    render: (slice, meta) => {
      const pillStatuses = [
        ['', `ทั้งหมด (${_adminCache.orders.length})`],
        ['pending', `รอดำเนินการ (${statusCounts.pending || 0})`],
        ['paid', `ชำระแล้ว (${statusCounts.paid || 0})`],
        ['shipped', `กำลังจัดส่ง (${statusCounts.shipped || 0})`],
        ['completed', `สำเร็จ (${statusCounts.completed || 0})`],
        ['cancelled', `ยกเลิก (${statusCounts.cancelled || 0})`]
      ];
      return `
      <div class="admin-status-pills">
        ${pillStatuses.map(([val, lbl]) => `
          <button type="button" class="chip ${meta.st.filter === val ? 'on' : ''}" onclick="A.adminFilterOrders('${val}')">${lbl}</button>
        `).join('')}
      </div>
      <div class="dt-sort-bar">
        <span class="muted" style="font-size:12.5px">เรียงตาม:</span>
        ${dtSortPill('orders', 'id', '#Order')}
        ${dtSortPill('orders', 'date', 'วันที่สั่งซื้อ')}
        ${dtSortPill('orders', 'customer', 'ลูกค้า')}
        ${dtSortPill('orders', 'total', 'ยอดรวม')}
        ${dtSortPill('orders', 'status', 'สถานะ')}
      </div>
      ${slice.length ? slice.map((o) => {
        const cod = o.payment.method === 'เก็บเงินปลายทาง';
        const canShip = o.status === 'paid' || (o.status === 'pending' && cod);
        const defaultTrack = A.genTrackingNo('Flash Express', o.order_id);
        return `
          <div class="panel order">
            <div class="order-head">
              <div><b>Order #${o.order_id}</b> · ลูกค้า #${o.customer_id} (${esc(o.customer)}) <span class="muted">· ${dt(o.order_date)}</span></div>
              <span class="status ${o.status}">${STATUS[o.status]}</span>
            </div>
            ${o.items.map((i) => `
              <div style="display:flex;justify-content:space-between;padding:4px 0">
                <span><span class="muted" style="font-size:12px">[Item #${i.order_item_id} · PID #${i.product_id}${i.variant_id ? ` · VID #${i.variant_id}` : ''}]</span> ${esc(i.name)} <span class="muted">(${esc(i.color)}/${esc(i.size)}) ×${i.quantity}</span></span>
                <span><b>${money(i.unit_price * i.quantity)}</b></span>
              </div>
            `).join('')}
            <div class="muted" style="font-size:13.5px;margin-top:8px">
              ส่งถึง: ${esc(o.ship_name)} ${esc(o.ship_phone)} · ${esc(o.ship_address)}<br>
              ชำระ (Payment #${o.payment.payment_id}): ${esc(o.payment.method)} (${PAY_STATUS[o.payment.status] || ''}) · ยอดรวม <b>${money(o.total_price)}</b>
            </div>
            ${shipInfo(o)}
            ${canShip ? `
              <form class="inline-form" onsubmit="return A.ship(event, ${o.order_id})">
                <input name="carrier" id="ship-carrier-${o.order_id}" list="carrier-presets" value="Flash Express" placeholder="ขนส่ง เช่น Flash Express, Kerry" required>
                <input name="tracking_no" id="ship-track-${o.order_id}" value="${esc(defaultTrack)}" placeholder="เลขพัสดุ (ระบบสุ่มให้ หรือพิมพ์แก้เองได้)">
                <button type="button" class="btn ghost sm" style="flex:0 0 auto" onclick="A.fillTracking(${o.order_id})">🎲 สุ่มใหม่</button>
                <button class="btn sm" style="flex:0 0 auto">🚚 บันทึกการจัดส่ง</button>
              </form>
            ` : ''}
            ${o.status === 'shipped' && o.shipment ? `
              <form id="edit-ship-form-${o.order_id}" class="inline-form" style="display:none" onsubmit="return A.updateShipment(event, ${o.order_id})">
                <input name="carrier" id="edit-carrier-${o.order_id}" list="carrier-presets" value="${esc(o.shipment.carrier || 'Flash Express')}" placeholder="ผู้ให้บริการขนส่ง" required>
                <input name="tracking_no" id="edit-track-${o.order_id}" value="${esc(o.shipment.tracking_no || '')}" placeholder="หมายเลขพัสดุ" required>
                <button type="button" class="btn ghost sm" style="flex:0 0 auto" onclick="A.fillTracking(${o.order_id}, true)">🎲 สุ่มใหม่</button>
                <button class="btn sm" style="flex:0 0 auto">บันทึกการแก้ไข</button>
              </form>
            ` : ''}
            <div class="actions" style="margin-top:10px">
              ${o.status === 'shipped' ? `<button class="btn sm" onclick="A.adminComplete(${o.order_id})">✓ ยืนยันส่งถึงแล้ว</button>` : ''}
              ${o.status === 'shipped' && o.shipment ? `<button class="btn ghost sm" onclick="A.toggleEditShip(${o.order_id})">✏️ แก้เลขพัสดุ</button>` : ''}
              ${['pending', 'paid', 'shipped'].includes(o.status) ? `<button type="button" class="btn ghost sm" onclick="A.openAdminEditOrderAddress(${o.order_id})">✏️ แก้ที่อยู่จัดส่ง</button>` : ''}
              ${['pending', 'paid'].includes(o.status) ? `<button class="btn danger sm" onclick="A.adminCancel(${o.order_id})">ยกเลิกออเดอร์</button>` : ''}
            </div>
          </div>
        `;
      }).join('') : `<div class="dt-empty"><h3>${meta.total ? 'ไม่พบคำสั่งซื้อที่ตรงกับการค้นหาหรือตัวกรอง' : 'ยังไม่มีคำสั่งซื้อ'}</h3></div>`}
      ${meta.total ? dtPager('orders', meta) : ''}
    `;
    }
  };

  $('#tab').innerHTML = `
    <datalist id="carrier-presets">
      <option value="Flash Express">
      <option value="Kerry Express">
      <option value="J&T Express">
      <option value="ไปรษณีย์ไทย (EMS)">
    </datalist>
    <div class="panel dt-box" id="dt-box-orders">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px">
        <h3 style="margin:0">📑 คำสั่งซื้อทั้งหมด (${_adminCache.orders.length} รายการ)</h3>
        <button type="button" class="btn ghost sm" onclick="A.tab('orders')">🔄 รีเฟรชออเดอร์</button>
      </div>
      ${_adminCache.orders.length ? dtToolbar('orders', {
        placeholder: 'ค้นหา #Order / ลูกค้า / เบอร์ / เลขพัสดุ / สินค้า...',
        filter1: {
          label: 'สถานะออเดอร์',
          options: [['', 'ทุกสถานะ'], ['pending', 'รอดำเนินการ'], ['paid', 'ชำระเงินแล้ว'], ['shipped', 'จัดส่งแล้ว'], ['completed', 'สำเร็จ'], ['cancelled', 'ยกเลิก']]
        },
        filter2: payMethods.length ? {
          label: 'ช่องทางชำระเงิน',
          options: [['', 'ทุกวิธีชำระเงิน'], ...payMethods.map((m) => [m, m])]
        } : null
      }) : ''}
      <div id="dt-body-orders">${dtRenderBody('orders')}</div>
    </div>
  `;
};

adminTabs.customers = async () => {
  const { customers = [], admins = [] } = await api('GET', '/api/admin/customers');
  _adminCache.customers = customers;
  _adminCache.admins = admins;

  _dtConfigs.customers = {
    items: () => _adminCache.customers,
    match: (c, st, q) => {
      if (st.filter === 'has_orders' && Number(c.orders || 0) <= 0) return false;
      if (st.filter === 'no_orders' && Number(c.orders || 0) > 0) return false;
      return !q || `${c.customer_id} ${c.first_name} ${c.last_name} ${c.email} ${c.phone || ''} ${c.address || ''} ${c.admin_name || ''}`
        .toLowerCase()
        .includes(q);
    },
    sorters: {
      id: (c) => Number(c.customer_id || 0),
      name: (c) => `${c.first_name || ''} ${c.last_name || ''}`.trim(),
      email: (c) => c.email || '',
      phone: (c) => c.phone || '',
      address: (c) => c.address || '',
      admin: (c) => c.admin_name || '',
      created_at: (c) => Date.parse(c.created_at) || 0,
      orders: (c) => Number(c.orders || 0),
      spent: (c) => Number(c.spent || 0)
    },
    render: (slice, meta) => `
      <div class="table-wrap">
        <table class="dt-table">
          <thead><tr>
            ${dtTh('customers', 'id', '#ID')}
            ${dtTh('customers', 'name', 'ชื่อ')}
            ${dtTh('customers', 'email', 'อีเมล')}
            ${dtTh('customers', 'phone', 'โทร')}
            ${dtTh('customers', 'address', 'ที่อยู่')}
            ${dtTh('customers', 'admin', 'แอดมิน (FK)')}
            ${dtTh('customers', 'created_at', 'สมัครเมื่อ')}
            ${dtTh('customers', 'orders', 'ออเดอร์')}
            ${dtTh('customers', 'spent', 'ยอดซื้อ')}
            <th>การจัดการ</th>
          </tr></thead>
          <tbody>
            ${slice.length
              ? slice.map((c) => `<tr><td><b>#${c.customer_id}</b></td><td>${esc(c.first_name)} ${esc(c.last_name)}</td><td style="font-size:12.5px">${esc(c.email)}</td><td style="white-space:nowrap">${esc(c.phone || '-')}</td><td><div class="dt-clamp" title="${esc(c.address || '-')}">${esc(c.address || '-')}</div></td><td>${c.admin_id ? `#${c.admin_id} ` : ''}${esc(c.admin_name || '-')}</td><td style="white-space:nowrap;font-size:12.5px">${dt(c.created_at)}</td><td>${c.orders}</td><td><b>${money(c.spent)}</b></td><td class="actions" style="white-space:nowrap;flex-wrap:nowrap"><button type="button" class="btn ghost sm" onclick="A.openEditCustomer(${c.customer_id})">✏️ แก้ไข</button><button type="button" class="btn danger sm" onclick="A.deleteCustomer(${c.customer_id}, ${JSON.stringify(`${c.first_name} ${c.last_name}`).replace(/"/g, '&quot;')})">ลบ</button></td></tr>`).join('')
              : '<tr><td colspan="10" class="muted" style="text-align:center;padding:20px">ไม่พบข้อมูลลูกค้า</td></tr>'}
          </tbody>
        </table>
      </div>
      ${dtPager('customers', meta)}
    `
  };

  $('#tab').innerHTML = `
    <div class="panel dt-box" id="dt-box-customers">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px">
        <h3 style="margin:0">👥 รายชื่อลูกค้าทั้งหมด (${customers.length} บัญชี)</h3>
        <button type="button" class="btn ghost sm" onclick="A.tab('customers')">🔄 รีเฟรชรายชื่อ</button>
      </div>
      ${dtToolbar('customers', {
        placeholder: 'ค้นหา #ID / ชื่อ / อีเมล / เบอร์ / ที่อยู่...',
        filter1: { label: 'ประวัติสั่งซื้อ', options: [['', 'ลูกค้าทั้งหมด'], ['has_orders', 'เคยสั่งซื้อแล้ว'], ['no_orders', 'ยังไม่เคยสั่งซื้อ']] }
      })}
      <div id="dt-body-customers">${dtRenderBody('customers')}</div>
    </div>
  `;
};

adminTabs.suppliers = async () => {
  const { admins = [], suppliers = [], employees = [] } = await api('GET', '/api/admin/suppliers');
  _adminCache.admins = admins;
  _adminCache.suppliers = suppliers;
  _adminCache.employees = employees;

  _dtConfigs.admins = {
    items: () => _adminCache.admins,
    match: (a, _st, q) => !q || `${a.admin_id} ${a.name} ${a.email} ${a.phone || ''}`.toLowerCase().includes(q),
    sorters: {
      id: (a) => Number(a.admin_id || 0),
      name: (a) => a.name || '',
      email: (a) => a.email || '',
      phone: (a) => a.phone || ''
    },
    render: (slice, meta) => {
      const curAdminId = state.user?.admin_id || state.user?.id;
      return `
        <div class="table-wrap">
          <table class="dt-table">
            <thead><tr>
              ${dtTh('admins', 'id', '# (Admin_ID)')}
              ${dtTh('admins', 'name', 'ชื่อ-นามสกุล')}
              ${dtTh('admins', 'email', 'อีเมล')}
              ${dtTh('admins', 'phone', 'เบอร์โทรศัพท์')}
              <th>การจัดการ</th>
            </tr></thead>
            <tbody>
              ${slice.length ? slice.map((a) => `
                <tr>
                  <td><b>#${a.admin_id}</b></td>
                  <td><b>${esc(a.name)}</b></td>
                  <td>${esc(a.email)}</td>
                  <td>${esc(a.phone || '-')}</td>
                  <td class="actions" style="white-space:nowrap">
                    <button type="button" class="btn ghost sm" onclick="A.openEditAdmin(${a.admin_id})">✏️ แก้ไข</button>
                    ${a.admin_id === curAdminId
                      ? '<button type="button" class="btn ghost sm" disabled title="ไม่สามารถลบบัญชีที่กำลังล็อกอิน">กำลังใช้งาน</button>'
                      : `<button type="button" class="btn danger sm" onclick="A.deleteAdmin(${a.admin_id}, ${JSON.stringify(a.name).replace(/"/g, '&quot;')})">ลบ</button>`}
                  </td>
                </tr>
              `).join('') : '<tr><td colspan="5" class="muted" style="text-align:center;padding:18px">ไม่พบข้อมูลผู้ดูแลระบบ</td></tr>'}
            </tbody>
          </table>
        </div>
        ${dtPager('admins', meta)}
      `;
    }
  };

  _dtConfigs.suppliers = {
    items: () => _adminCache.suppliers,
    match: (s, _st, q) => !q || `${s.supplier_id} ${s.name} ${s.contact_name || ''} ${s.phone || ''} ${s.email || ''} ${s.address || ''} ${s.employee_name || ''} ${s.admin_name || ''}`.toLowerCase().includes(q),
    sorters: {
      id: (s) => Number(s.supplier_id || 0),
      name: (s) => s.name || '',
      contact_name: (s) => s.contact_name || '',
      phone: (s) => s.phone || '',
      email: (s) => s.email || '',
      employee: (s) => s.employee_name || '',
      admin: (s) => s.admin_name || ''
    },
    render: (slice, meta) => `
      <div class="table-wrap">
        <table class="dt-table">
          <thead><tr>
            ${dtTh('suppliers', 'id', '# (Supplier_ID)')}
            ${dtTh('suppliers', 'name', 'ชื่อ')}
            ${dtTh('suppliers', 'contact_name', 'ผู้ติดต่อ')}
            ${dtTh('suppliers', 'phone', 'โทร')}
            ${dtTh('suppliers', 'email', 'อีเมล')}
            <th>ที่อยู่</th>
            ${dtTh('suppliers', 'employee', 'พนักงานดูแล (FK)')}
            ${dtTh('suppliers', 'admin', 'แอดมิน (FK)')}
            <th>การจัดการ</th>
          </tr></thead>
          <tbody>
            ${slice.length ? slice.map((s) => `
              <tr>
                <td><b>#${s.supplier_id}</b></td>
                <td>${esc(s.name)}</td>
                <td>${esc(s.contact_name || '-')}</td>
                <td style="white-space:nowrap">${esc(s.phone || '-')}</td>
                <td style="font-size:12.5px">${esc(s.email || '-')}</td>
                <td><div class="dt-clamp" title="${esc(s.address || '-')}">${esc(s.address || '-')}</div></td>
                <td>${s.employee_id ? `#${s.employee_id} ` : ''}${esc(s.employee_name || '-')}</td>
                <td>${s.admin_id ? `#${s.admin_id} ` : ''}${esc(s.admin_name || '-')}</td>
                <td class="actions" style="white-space:nowrap;flex-wrap:nowrap">
                  <button type="button" class="btn ghost sm" onclick="A.openEditSupplier(${s.supplier_id})">✏️ แก้ไข</button>
                  <button type="button" class="btn danger sm" onclick="A.deleteSupplier(${s.supplier_id}, ${JSON.stringify(s.name).replace(/"/g, '&quot;')})">ลบ</button>
                </td>
              </tr>
            `).join('') : `<tr><td colspan="9" class="muted" style="text-align:center;padding:18px">${meta.total ? 'ไม่พบข้อมูลซัพพลายเออร์ที่ค้นหา' : 'ยังไม่มีข้อมูลซัพพลายเออร์'}</td></tr>`}
          </tbody>
        </table>
      </div>
      ${meta.total ? dtPager('suppliers', meta) : ''}
    `
  };

  _dtConfigs.employees = {
    items: () => _adminCache.employees,
    match: (e, _st, q) => !q || `${e.employee_id} ${e.first_name} ${e.last_name} ${e.position || ''} ${e.email || ''} ${e.phone || ''} ${e.address || ''}`.toLowerCase().includes(q),
    sorters: {
      id: (e) => Number(e.employee_id || 0),
      name: (e) => `${e.first_name || ''} ${e.last_name || ''}`.trim(),
      position: (e) => e.position || '',
      email: (e) => e.email || '',
      phone: (e) => e.phone || ''
    },
    render: (slice, meta) => `
      <div class="table-wrap">
        <table class="dt-table">
          <thead><tr>
            ${dtTh('employees', 'id', '# (Employee_ID)')}
            ${dtTh('employees', 'name', 'ชื่อ')}
            ${dtTh('employees', 'position', 'ตำแหน่ง')}
            ${dtTh('employees', 'email', 'อีเมล')}
            ${dtTh('employees', 'phone', 'โทร')}
            <th>ที่อยู่</th>
            <th>การจัดการ</th>
          </tr></thead>
          <tbody>
            ${slice.length ? slice.map((e) => `
              <tr>
                <td><b>#${e.employee_id}</b></td>
                <td>${esc(e.first_name)} ${esc(e.last_name)}</td>
                <td>${esc(e.position || '-')}</td>
                <td style="font-size:12.5px">${esc(e.email || '-')}</td>
                <td style="white-space:nowrap">${esc(e.phone || '-')}</td>
                <td><div class="dt-clamp" title="${esc(e.address || '-')}">${esc(e.address || '-')}</div></td>
                <td class="actions" style="white-space:nowrap;flex-wrap:nowrap">
                  <button type="button" class="btn ghost sm" onclick="A.openEditEmployee(${e.employee_id})">✏️ แก้ไข</button>
                  <button type="button" class="btn danger sm" onclick="A.deleteEmployee(${e.employee_id}, ${JSON.stringify(`${e.first_name} ${e.last_name}`).replace(/"/g, '&quot;')})">ลบ</button>
                </td>
              </tr>
            `).join('') : `<tr><td colspan="7" class="muted" style="text-align:center;padding:18px">${meta.total ? 'ไม่พบข้อมูลพนักงานที่ค้นหา' : 'ยังไม่มีข้อมูลพนักงาน'}</td></tr>`}
          </tbody>
        </table>
      </div>
      ${meta.total ? dtPager('employees', meta) : ''}
    `
  };

  $('#tab').innerHTML = `
    <div class="panel dt-box" id="dt-box-admins">
      <h3>ผู้ดูแลระบบ (Admin) <span class="muted" style="font-size:13.5px;font-weight:400">(${admins.length} บัญชี)</span></h3>
      ${dtToolbar('admins', { placeholder: 'ค้นหาชื่อ / อีเมล / เบอร์แอดมิน...' })}
      <div id="dt-body-admins">${dtRenderBody('admins')}</div>
      <details class="admin-add-details">
        <summary>+ เพิ่มผู้ดูแลระบบ (Admin)</summary>
        <form class="admin-form-grid" onsubmit="return A.addAdmin(event)">
          <div class="field"><label>ชื่อผู้ดูแลระบบ *</label><input name="name" placeholder="เช่น Admin 2" required></div>
          <div class="field"><label>อีเมล *</label><input name="email" type="email" placeholder="admin@noircream.com" required></div>
          <div class="field"><label>เบอร์โทร</label><input name="phone" placeholder="08x-xxx-xxxx"></div>
          <div class="field"><label>รหัสผ่าน (8+ ตัว) *</label><div class="pw-wrap"><input name="password" type="password" minlength="8" placeholder="อย่างน้อย 8 ตัวอักษร" required><button type="button" class="pw-toggle" onclick="A.togglePw(this)" aria-label="แสดงหรือซ่อนรหัสผ่าน">👁️</button></div></div>
          <div style="grid-column:1/-1;display:flex;justify-content:flex-end"><button class="btn sm">+ บันทึกแอดมิน</button></div>
        </form>
      </details>
    </div>
    <div class="panel dt-box" id="dt-box-suppliers">
      <h3>ซัพพลายเออร์ <span class="muted" style="font-size:13.5px;font-weight:400">(${suppliers.length} รายการ)</span></h3>
      ${suppliers.length ? dtToolbar('suppliers', { placeholder: 'ค้นหาชื่อซัพพลายเออร์ / ผู้ติดต่อ / พนักงานดูแล...' }) : ''}
      <div id="dt-body-suppliers">${dtRenderBody('suppliers')}</div>
      <details class="admin-add-details">
        <summary>+ เพิ่มซัพพลายเออร์</summary>
        <form class="admin-form-grid" onsubmit="return A.addSupplier(event)">
          <div class="field"><label>ชื่อซัพพลายเออร์ *</label><input name="name" placeholder="ชื่อบริษัท / ร้านค้า" required></div>
          <div class="field"><label>ผู้ติดต่อ</label><input name="contact_name" placeholder="ชื่อผู้ติดต่อ"></div>
          <div class="field"><label>เบอร์โทร</label><input name="phone" placeholder="02-xxx-xxxx"></div>
          <div class="field"><label>อีเมล</label><input name="email" type="email" placeholder="contact@supplier.com"></div>
          <div class="field"><label>พนักงานดูแล</label><select name="employee_id"><option value="">เลือกพนักงานดูแล</option>${employees.map((e) => `<option value="${e.employee_id}">#${e.employee_id} ${esc(e.first_name)} ${esc(e.last_name)}</option>`).join('')}</select></div>
          <div class="field" style="grid-column:1/-1"><label>ที่อยู่</label><input name="address" placeholder="ที่อยู่ซัพพลายเออร์"></div>
          <div style="grid-column:1/-1;display:flex;justify-content:flex-end"><button class="btn sm">+ บันทึกซัพพลายเออร์</button></div>
        </form>
      </details>
    </div>
    <div class="panel dt-box" id="dt-box-employees">
      <h3>พนักงาน <span class="muted" style="font-size:13.5px;font-weight:400">(${employees.length} คน)</span></h3>
      ${employees.length ? dtToolbar('employees', { placeholder: 'ค้นหาชื่อ / ตำแหน่ง / อีเมล / เบอร์...' }) : ''}
      <div id="dt-body-employees">${dtRenderBody('employees')}</div>
      <details class="admin-add-details">
        <summary>+ เพิ่มพนักงาน</summary>
        <form class="admin-form-grid" onsubmit="return A.addEmployee(event)">
          <div class="field"><label>ชื่อ *</label><input name="first_name" placeholder="ชื่อจริง" required></div>
          <div class="field"><label>นามสกุล *</label><input name="last_name" placeholder="นามสกุล" required></div>
          <div class="field"><label>ตำแหน่ง</label><input name="position" placeholder="เช่น Merchandiser"></div>
          <div class="field"><label>อีเมล</label><input name="email" type="email" placeholder="staff@noircream.com"></div>
          <div class="field"><label>เบอร์โทร</label><input name="phone" placeholder="08x-xxx-xxxx"></div>
          <div class="field"><label>ที่อยู่</label><input name="address" placeholder="ที่อยู่พนักงาน"></div>
          <div style="grid-column:1/-1;display:flex;justify-content:flex-end"><button class="btn sm">+ บันทึกพนักงาน</button></div>
        </form>
      </details>
    </div>
  `;
};

const SQL_TABLE_META = [
  ['product', 'dbo.product', 'สินค้า'],
  ['product_variant', 'dbo.product_variant', 'ไซส์/สี/สต็อก'],
  ['order', 'dbo.[order]', 'คำสั่งซื้อ'],
  ['order_item', 'dbo.order_item', 'รายการสั่งซื้อ'],
  ['payment', 'dbo.payment', 'การชำระเงิน'],
  ['shipment', 'dbo.shipment', 'การจัดส่งพัสดุ'],
  ['customer', 'dbo.customer', 'ลูกค้า'],
  ['address', 'dbo.address', 'ที่อยู่ลูกค้า'],
  ['admin', 'dbo.admin', 'ผู้ดูแลระบบ'],
  ['employee', 'dbo.employee', 'พนักงาน'],
  ['supplier', 'dbo.supplier', 'ซัพพลายเออร์'],
  ['coupon', 'dbo.coupon', 'คูปองส่วนลด'],
  ['cart_item', 'dbo.cart_item', 'ตะกร้าสินค้า'],
  ['review', 'dbo.review', 'รีวิวสินค้า'],
  ['wishlist', 'dbo.wishlist', 'รายการโปรด'],
  ['review_like', 'dbo.review_like', 'ถูกใจรีวิว'],
  ['VIEW:Orders', 'dbo.Orders (VIEW)', 'View: Orders'],
  ['VIEW:Order_Detail', 'dbo.Order_Detail (VIEW)', 'View: Order_Detail']
];

function renderSqlGridHtml(rows, title = '') {
  if (!rows || !rows.length) {
    return `<div class="muted" style="padding:20px;text-align:center;background:var(--cream);border-radius:var(--radius)">ไม่มีข้อมูลในตาราง ${esc(title)} (0 แถว)</div>`;
  }
  const cols = Object.keys(rows[0]);
  return `
    <div class="table-wrap sql-grid-wrap">
      <table class="sql-data-table">
        <thead>
          <tr>
            <th>#</th>
            ${cols.map((c) => `<th>${esc(c)}</th>`).join('')}
          </tr>
        </thead>
        <tbody>
          ${rows.map((r, idx) => `
            <tr>
              <td class="muted">${idx + 1}</td>
              ${cols.map((c) => {
                const v = r[c];
                if (v === null || v === undefined) return '<td class="sql-null">NULL</td>';
                if (c === 'password_hash') return `<td><code style="font-size:11px">${esc(String(v).slice(0, 18))}…</code></td>`;
                if (c === 'image_url' && String(v).length > 36) return `<td title="${esc(String(v))}"><code style="font-size:11px">${esc(String(v).slice(0, 36))}…</code></td>`;
                return `<td>${esc(String(v))}</td>`;
              }).join('')}
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

function updateLiveSqlExplorerDom(snap) {
  if (!snap) return;
  lastSqlSnapshot = snap;
  const pillBox = $('#sqlTablePills');
  const gridBox = $('#sqlTableGrid');
  const metaTitle = $('#sqlActiveTableTitle');
  const chkEl = $('#sqlLiveChecksum');
  const timeEl = $('#sqlLiveTime');

  if (chkEl) chkEl.textContent = snap.checksum || '-';
  if (timeEl) timeEl.textContent = dt(snap.timestamp);

  if (pillBox) {
    pillBox.innerHTML = SQL_TABLE_META.map(([key, sqlName, thLabel]) => {
      const isView = key.startsWith('VIEW:');
      const vName = isView ? key.slice(5) : key;
      const count = isView ? (snap.views?.[vName]?.length || 0) : (snap.counts?.[key] || 0);
      return `
        <button type="button" class="sql-obj-btn ${activeSqlTable === key ? 'on' : ''}" onclick="A.selectSqlTable('${key}')">
          <span><b>${esc(sqlName)}</b> <small class="muted">(${esc(thLabel)})</small></span>
          <span class="sql-count-badge">${count}</span>
        </button>
      `;
    }).join('');
  }

  if (gridBox) {
    const isView = activeSqlTable.startsWith('VIEW:');
    const vName = isView ? activeSqlTable.slice(5) : activeSqlTable;
    const rows = isView ? (snap.views?.[vName] || []) : (snap.tables?.[activeSqlTable] || []);
    const found = SQL_TABLE_META.find((m) => m[0] === activeSqlTable);
    const label = found ? `${found[1]} — ${found[2]}` : activeSqlTable;
    if (metaTitle) metaTitle.innerHTML = `ตารางปัจจุบัน: <b>${esc(label)}</b> <span class="muted">(${rows.length} แถว)</span>`;
    gridBox.innerHTML = renderSqlGridHtml(rows, label);
  }
}

adminTabs.sql = async () => {
  const { status, snapshot } = await api('GET', '/api/sql/status');
  lastSqlSnapshot = snapshot;
  const presets = [
    ['ดูสินค้าทั้งหมด', 'SELECT * FROM dbo.product;'],
    ['ดูไซส์และสต็อก', 'SELECT * FROM dbo.product_variant;'],
    ['ดูคำสั่งซื้อล่าสุด', 'SELECT * FROM dbo.[order] ORDER BY order_id DESC;'],
    ['ดูรายการในคำสั่งซื้อ', 'SELECT * FROM dbo.order_item;'],
    ['ดูการชำระเงิน', 'SELECT * FROM dbo.payment;'],
    ['ดูการจัดส่งพัสดุ', 'SELECT * FROM dbo.shipment;'],
    ['ดูแอดมินทั้ง 5 บัญชี', 'SELECT admin_id, name, email, phone FROM dbo.admin;'],
    ['ดูลูกค้าทั้งหมด', 'SELECT customer_id, first_name, last_name, email, phone, address, admin_id FROM dbo.customer;'],
    ['ดู View: Orders', 'SELECT * FROM dbo.Orders;'],
    ['ดู View: Order_Detail', 'SELECT * FROM dbo.Order_Detail;']
  ];

  $('#tab').innerHTML = `
    <div class="panel sql-studio-banner">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:14px">
        <div>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
            <span class="sql-status-badge on"><span class="sql-pulse-dot"></span> LIVE REALTIME SYNC</span>
            <h3 style="margin:0">Microsoft SQL Server Management Studio (SSMS) — Realtime Connector</h3>
          </div>
          <p class="muted" style="margin:6px 0 0;font-size:13.5px">
            Instance: <b><code>${esc(snapshot.instance || '.\\SQLEXPRESS01')}</code></b> ·
            Database: <b><code>[${esc(snapshot.database || 'NoirCreamShop')}]</code></b> ·
            Checksum: <code id="sqlLiveChecksum">${esc(snapshot.checksum)}</code> ·
            อัปเดตล่าสุด: <span id="sqlLiveTime">${dt(snapshot.timestamp)}</span>
          </p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn sm" onclick="A.copyPowerShellRealtime()">⚡ คัดลอกคำสั่งเชื่อม .\\SQLEXPRESS01 อัตโนมัติ</button>
          <button type="button" class="btn ghost sm" onclick="A.copySqlScript()">📋 คัดลอกโค้ด SQL ทั้งหมด</button>
          <button type="button" class="btn ghost sm" onclick="A.downloadSqlScript()">⬇️ ดาวน์โหลดไฟล์ .sql</button>
        </div>
      </div>

      <div class="sql-connect-guide">
        <div style="margin-bottom:8px">
          <b>🚀 วิธีเชื่อมต่อเข้าโปรแกรม SSMS (<code>.\\SQLEXPRESS01</code>) ในเครื่องคอมพิวเตอร์แบบ Realtime ทันที:</b>
        </div>
        <div class="sql-guide-steps">
          <div class="sql-step">
            <b>วิธีที่ 1: เชื่อมต่อแบบ 2-Way Realtime อัตโนมัติ (แนะนำ)</b>
            <p class="muted" style="margin:4px 0 8px;font-size:12.5px">
              กดปุ่ม <b>"⚡ คัดลอกคำสั่งเชื่อม .\\SQLEXPRESS01 อัตโนมัติ"</b> ด้านบน แล้วนำไปวาง (Paste) ในโปรแกรม <b>Windows PowerShell</b> บนเครื่องของคุณ (หรือดับเบิลคลิกไฟล์ <code>Connect_SSMS_Realtime.bat</code> ในโฟลเดอร์โปรเจกต์) ระบบจะสร้างฐานข้อมูล <code>NoirCreamShop</code> พร้อมตารางทั้ง 16 ตารางเข้าสู่ <code>.\\SQLEXPRESS01</code> ทันที และซิงค์ข้อมูล Realtime ตลอดเวลา!
            </p>
          </div>
          <div class="sql-step">
            <b>วิธีที่ 2: รันในหน้าต่าง New Query ของ SSMS</b>
            <p class="muted" style="margin:4px 0 8px;font-size:12.5px">
              ในโปรแกรม SSMS ของคุณ กดปุ่ม <b>New Query</b> ด้านบน -> กดปุ่ม <b>"📋 คัดลอกโค้ด SQL ทั้งหมด"</b> จากหน้านี้ไปวาง -> กด <b>Execute (F5)</b> จากนั้นคลิกขวาที่โฟลเดอร์ <b>Databases -> Refresh</b> จะพบฐานข้อมูล <code>NoirCreamShop</code> ทันที
            </p>
          </div>
        </div>
      </div>
    </div>

    <!-- Interactive SQL Query Console -->
    <div class="panel">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px">
        <h3 style="margin:0">💻 New Query — รันคำสั่ง SQL แบบ Realtime (รองรับ T-SQL / SSMS)</h3>
        <span class="muted" style="font-size:12.5px">เมื่อรัน INSERT / UPDATE / DELETE ข้อมูลจะอัปเดตทั้งหน้าเว็บและไฟล์ SQL Server ทันที</span>
      </div>
      <div class="chips" style="margin-bottom:10px">
        ${presets.map(([label, sql]) => `
          <button type="button" class="chip" onclick="A.setSqlQuery(${JSON.stringify(sql).replace(/"/g, '&quot;')})">${esc(label)}</button>
        `).join('')}
      </div>
      <form onsubmit="return A.runSqlQuery(event)">
        <textarea id="sqlQueryInput" class="sql-editor" rows="3" placeholder="SELECT * FROM dbo.product;">SELECT * FROM dbo.[order] ORDER BY order_id DESC;</textarea>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px;flex-wrap:wrap;gap:10px">
          <button class="btn sm">▶ Execute (รันคำสั่ง SQL)</button>
          <span id="sqlQueryMeta" class="muted" style="font-size:13px">พร้อมทำงาน</span>
        </div>
      </form>
      <div id="sqlQueryResult" style="margin-top:14px"></div>
    </div>

    <!-- Live Object Explorer & Table Data Grid -->
    <div class="panel">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px">
        <h3 style="margin:0">📂 Object Explorer — ตารางฐานข้อมูล <code>[NoirCreamShop]</code> แบบ Realtime (16 ตาราง + 2 Views)</h3>
        <button type="button" class="btn ghost sm" onclick="A.refreshSqlSnapshot()">🔄 รีเฟรชข้อมูลทันที</button>
      </div>
      <div class="sql-explorer-layout">
        <div id="sqlTablePills" class="sql-obj-list"></div>
        <div class="sql-obj-content">
          <div id="sqlActiveTableTitle" style="margin-bottom:10px;font-size:14px"></div>
          <div id="sqlTableGrid"></div>
        </div>
      </div>
    </div>
  `;

  updateLiveSqlExplorerDom(snapshot);
};

/* ---------- Actions & Handlers ---------- */
const formData = (e) => { e.preventDefault(); return Object.fromEntries(new FormData(e.target).entries()); };
const showErr = (m) => { const el = $('#err'); if (el) { el.textContent = m; el.className = 'err show'; } else toast(m, true); };
const refresh = () => route();

const A = window.A = {
  toggleQuickSearch(force) {
    const bar = $('#quickSearchBar');
    const inp = $('#quickSearchInput');
    if (!bar) return;
    const open = typeof force === 'boolean' ? force : !bar.classList.contains('open');
    bar.classList.toggle('open', open);
    bar.setAttribute('aria-hidden', open ? 'false' : 'true');
    if (open && inp) {
      const qs = location.hash.split('?')[1];
      const q = new URLSearchParams(qs || '').get('q');
      if (q && !inp.value) inp.value = q;
      setTimeout(() => {
        inp.focus();
        inp.select();
      }, 30);
    }
  },
  quickSearchSubmit(e) {
    e.preventDefault();
    const q = ($('#quickSearchInput')?.value || '').trim();
    this.toggleQuickSearch(false);
    go(q ? '#/shop?' + new URLSearchParams({ q }).toString() : '#/shop');
    return false;
  },
  togglePw(btn) {
    const inp = btn?.closest('.pw-wrap')?.querySelector('input');
    if (!inp) return;
    const show = inp.type === 'password';
    inp.type = show ? 'text' : 'password';
    btn.textContent = show ? '🙈' : '👁️';
    btn.setAttribute('aria-pressed', show ? 'true' : 'false');
  },
  async copyText(text, msg = 'คัดลอกแล้ว') {
    const val = String(text ?? '');
    if (!val) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(val);
        toast(msg);
        return;
      }
    } catch {}
    try {
      const ta = document.createElement('textarea');
      ta.value = val;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;top:-9999px;opacity:0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      toast(msg);
    } catch {
      toast('ไม่สามารถคัดลอกอัตโนมัติได้', 'err');
    }
  },
  async openAddProduct() {
    const onAdmin = location.hash === '#/admin' || location.hash.startsWith('#/admin?');
    if (!onAdmin) {
      adminTab = 'products';
      go('#/admin');
    } else if (adminTab !== 'products' || !$('#addProdDetails')) {
      adminTab = 'products';
      await route();
    }
    let tries = 0;
    const tryOpen = () => {
      const el = $('#addProdDetails');
      if (el) {
        el.open = true;
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        el.querySelector('input[name="name"]')?.focus();
      } else if (++tries < 30) {
        setTimeout(tryOpen, 50);
      }
    };
    tryOpen();
  },
  async adminFilterOrders(statusVal = '') {
    if (!_dtState.orders) _dtState.orders = { q: '', filter: '', filter2: '', sortKey: '', sortDir: 'asc', page: 1, pageSize: 10 };
    _dtState.orders.filter = statusVal || '';
    _dtState.orders.page = 1;
    const onAdmin = location.hash === '#/admin' || location.hash.startsWith('#/admin?');
    if (onAdmin && adminTab === 'orders' && $('#dt-body-orders')) {
      const f1 = $('#dt-f1-orders');
      if (f1) f1.value = _dtState.orders.filter;
      this.dtRender('orders');
      document.querySelectorAll('.admin-status-pills button').forEach((b) => {
        const oc = b.getAttribute('onclick') || '';
        const active = statusVal ? oc.includes(`'${statusVal}'`) : (oc.includes("('')") || oc.includes('()'));
        b.classList.toggle('on', active);
      });
      $('#dt-box-orders')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    adminTab = 'orders';
    if (!onAdmin) {
      go('#/admin');
    } else {
      await route();
      $('#dt-box-orders')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  },
  toggleMobileMenu() {
    const d = $('#mobileMenu'), b = $('#menuBackdrop');
    if (d && b) {
      d.classList.toggle('open');
      b.classList.toggle('open');
    }
  },

  openSizeModal(cat) {
    const c = cat || 'เสื้อยืด';
    const g = SIZE_GUIDES[c] || SIZE_GUIDES['เสื้อยืด'];
    const mb = $('#modalBox');
    if (!mb) return;
    mb.innerHTML = `
      <button class="modal-close" onclick="A.closeModal()" aria-label="ปิด">✕</button>
      <h3 style="margin:0 0 6px">${esc(g.title)}</h3>
      <p class="muted" style="margin:0 0 16px;font-size:13.5px">${esc(g.desc)}</p>
      <div class="chips" style="margin-bottom:16px">
        ${Object.keys(SIZE_GUIDES).map((k) => `
          <button type="button" class="chip ${k === c ? 'on' : ''}" onclick="A.openSizeModal('${k}')">${esc(k)}</button>
        `).join('')}
      </div>
      <div class="table-wrap">
        <table class="size-table">
          <thead>
            <tr>${g.headers.map((h) => `<th>${esc(h)}</th>`).join('')}</tr>
          </thead>
          <tbody>
            ${g.rows.map((row) => `
              <tr>${row.map((cell) => `<td>${esc(cell)}</td>`).join('')}</tr>
            `).join('')}
          </tbody>
        </table>
      </div>
      <div class="measure-tips" style="margin-top:14px">
        <b>💡 คำแนะนำ:</b> หากไม่แน่ใจ แนะนำให้วัดเทียบกับเสื้อผ้าตัวเดิมที่ใส่พอดีที่สุด
      </div>
    `;
    $('#modal').classList.add('open');
  },

  closeModal() {
    $('#modal')?.classList.remove('open');
  },

  onCatChange(cat) {
    const imgIn = $('#newProdImg');
    const shapeMap = {
      'เสื้อยืด': 'shape:tee',
      'เสื้อโปโล': 'shape:polo',
      'เสื้อแขนยาว': 'shape:longsleeve',
      'กางเกง': 'shape:pants'
    };
    if (imgIn && (!imgIn.value || imgIn.value.startsWith('shape:'))) {
      imgIn.value = shapeMap[cat] || 'shape:tee';
    }

    // Update size checkboxes based on category
    const checks = $('#sizeCheckboxes');
    if (checks) {
      const isPants = cat === 'กางเกง';
      const sizeList = isPants ? ['28', '30', '32', '34', '36'] : ['S', 'M', 'L', 'XL', '2XL'];
      checks.innerHTML = sizeList.map((s, idx) => `
        <label class="size-check-label">
          <input type="checkbox" name="sizes" value="${s}" ${idx < 4 ? 'checked' : ''}>
          <span>${s}</span>
        </label>
      `).join('');
    }
  },

  selectAllSizes(val) {
    $$('#sizeCheckboxes input[type="checkbox"]').forEach((cb) => (cb.checked = val));
  },

  search(e) {
    const d = formData(e);
    go('#/shop?' + new URLSearchParams(d));
    return false;
  },

  async login(e) {
    const d = formData(e);
    try {
      const r = await api('POST', '/api/login', d);
      state.user = r.user;
      if (r.user?.role === 'admin') initRealtimeSqlStream();
      else closeRealtimeSqlStream();
      await loadCart();
      toast('ยินดีต้อนรับ ' + (r.user.first_name || r.user.name));
      go(r.user.role === 'admin' ? '#/admin' : '#/');
    } catch (x) {
      showErr(x.message);
    }
    return false;
  },

  async register(e) {
    const d = formData(e);
    if (d.password !== d.confirm) {
      showErr('รหัสผ่านและการยืนยันรหัสผ่านไม่ตรงกัน');
      return false;
    }
    try {
      const r = await api('POST', '/api/register', d);
      state.user = r.user;
      await loadCart();
      toast('สมัครสมาชิกสำเร็จ ยินดีต้อนรับสู่ NOIR & CREAM');
      go('#/');
    } catch (x) {
      showErr(x.message);
    }
    return false;
  },

  async logout() {
    await api('POST', '/api/logout');
    state.user = null;
    closeRealtimeSqlStream();
    await loadCart();
    toast('ออกจากระบบเรียบร้อย');
    go('#/');
  },

  wish(id, btn) {
    if (!state.user) {
      go('#/login');
      return toast('กรุณาเข้าสู่ระบบเพื่อบันทึกรายการโปรด', true);
    }
    const applyState = (el, active) => {
      if (!el) return;
      el.classList.toggle('on', active);
      el.setAttribute('aria-pressed', active ? 'true' : 'false');
      if (el.classList.contains('wish-btn')) {
        el.textContent = active ? '♥ ถูกใจแล้ว' : '♡ โปรด';
        el.title = active ? 'นำออกจากรายการโปรด' : 'เพิ่มในรายการโปรด';
      }
    };
    const prevWished = btn ? btn.classList.contains('on') : false;
    const optimisticWished = !prevWished;
    if (btn) {
      applyState(btn, optimisticWished);
      if (optimisticWished) spawnParticles(btn, ['♥', '♡', '✦']);
    }
    api('POST', '/api/wishlist/' + id).then((r) => {
      if (btn) applyState(btn, r.wished);
      toast(r.wished ? 'เพิ่มในรายการโปรดแล้ว' : 'นำออกจากรายการโปรดแล้ว');
      if (location.hash.startsWith('#/wishlist')) refresh();
    }).catch((e) => {
      if (btn) applyState(btn, prevWished);
      if (e.status === 401) {
        go('#/login');
        toast('กรุณาเข้าสู่ระบบเพื่อบันทึกรายการโปรด', true);
      } else {
        toast(e.message || 'อัปเดตรายการโปรดไม่สำเร็จ', true);
      }
    });
  },

  rate(n) {
    A._rate = n;
    document.querySelectorAll('#stars button').forEach((b, i) => b.classList.toggle('on', i < n));
  },

  review(e, pid) {
    const d = formData(e);
    safe(async () => {
      await api('POST', `/api/products/${pid}/reviews`, { rating: A._rate, comment: d.comment });
      toast('บันทึกรีวิวของคุณเรียบร้อยแล้ว');
      refresh();
    });
    return false;
  },

  likeReview(rid, pid, btn) {
    safe(async () => {
      if (!state.user) {
        go('#/login');
        return toast('กรุณาเข้าสู่ระบบก่อนกดถูกใจรีวิว', true);
      }
      if (btn) spawnParticles(btn, ['❤️', '✦', '♥']);
      const r = await api('POST', `/api/reviews/${rid}/like`);
      toast(r.liked ? '❤️ กดถูกใจรีวิวแล้ว' : 'ยกเลิกการถูกใจแล้ว');
      refresh();
    });
  },

  deleteReview(rid, pid) {
    if (confirm('คุณต้องการลบรีวิวนี้หรือไม่?')) {
      safe(async () => {
        await api('DELETE', `/api/reviews/${rid}`);
        toast('ลบรีวิวเรียบร้อยแล้ว');
        refresh();
      });
    }
  },

  toggleReviewForm(pid, show) {
    const form = $('#review-form-' + pid);
    const btn = $('#review-toggle-btn-' + pid);
    const open = typeof show === 'boolean' ? show : (form?.style.display === 'none');
    if (form) form.style.display = open ? 'block' : 'none';
    if (btn) btn.style.display = open ? 'none' : '';
    if (open && form) {
      form.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const ta = form.querySelector('textarea[name="comment"]');
      if (ta) ta.focus();
    }
  },

  startEditReview(pid, rating, comment) {
    A.toggleReviewForm(pid, true);
    const form = $('#review-form-' + pid);
    if (form) {
      const textarea = form.querySelector('textarea[name="comment"]');
      if (textarea) {
        textarea.value = comment || '';
        textarea.focus();
      }
      A.rate(rating || 5);
      const title = form.querySelector('.review-form-title');
      if (title) title.innerHTML = '<b>✏️ กำลังแก้ไขรีวิวของคุณ (สามารถเปลี่ยนคะแนนหรือข้อความได้)</b>';
      toast('คุณกำลังแก้ไขรีวิว');
    }
  },

  setQty(id, q) {
    safe(async () => {
      if (q < 1) return A.removeItem(id);
      state.cart = await api('PUT', '/api/cart/' + id, { quantity: q });
      _skipNextCartFetch = true;
      _keepScrollOnce = true;
      refresh();
    });
  },

  removeItem(id) {
    safe(async () => {
      state.cart = await api('DELETE', '/api/cart/' + id);
      _skipNextCartFetch = true;
      _keepScrollOnce = true;
      refresh();
    });
  },

  addAddress(e) {
    const d = formData(e);
    d.is_default = !!d.is_default;
    safe(async () => {
      await api('POST', '/api/addresses', d);
      toast('บันทึกที่อยู่จัดส่งแล้ว');
      refresh();
    });
    return false;
  },

  openEditAddress(id) {
    const a = _addrCache.find((x) => x.address_id === id);
    const mb = $('#modalBox');
    if (!a || !mb) return;
    mb.innerHTML = `
      <button type="button" class="modal-close" onclick="A.closeModal()" aria-label="ปิด">✕</button>
      <h3 style="margin:0 0 14px">✏️ แก้ไขที่อยู่จัดส่ง #${a.address_id}</h3>
      ${addressForm(`A.saveAddressEdit(event, ${a.address_id})`, a, '💾 บันทึกการแก้ไข', true)}
    `;
    $('#modal').classList.add('open');
  },

  saveAddressEdit(e, id) {
    const d = formData(e);
    d.is_default = !!d.is_default;
    safe(async () => {
      await api('PUT', `/api/addresses/${id}`, d);
      try {
        const me = await api('GET', '/api/me');
        if (me.user) state.user = me.user;
      } catch {}
      A.closeModal();
      toast('อัปเดตที่อยู่จัดส่งเรียบร้อยแล้ว');
      refresh();
    });
    return false;
  },

  defAddr(id) { safe(async () => { await api('PUT', `/api/addresses/${id}/default`); refresh(); }); },
  delAddr(id) { if (confirm('ต้องการลบที่อยู่นี้หรือไม่?')) safe(async () => { await api('DELETE', '/api/addresses/' + id); refresh(); }); },
  saveProfile(e) { const d = formData(e); safe(async () => { const r = await api('PUT', '/api/me', d); state.user = r.user; renderChrome(); toast('บันทึกข้อมูลส่วนตัวเรียบร้อย'); }); return false; },
  changePw(e) { const d = formData(e); const f = e.target; safe(async () => { await api('PUT', '/api/me/password', d); f.reset(); toast('เปลี่ยนรหัสผ่านเรียบร้อย'); }); return false; },
  payOrder(id) { safe(async () => { await api('POST', `/api/orders/${id}/pay`); toast('ชำระเงินเรียบร้อยแล้ว (จำลอง)'); refresh(); }); },
  cancelOrder(id) { if (confirm('ยืนยันยกเลิกคำสั่งซื้อนี้?')) safe(async () => { await api('POST', `/api/orders/${id}/cancel`); toast('ยกเลิกคำสั่งซื้อแล้ว'); refresh(); }); },
  received(id) { safe(async () => { await api('POST', `/api/orders/${id}/received`); toast('ขอบคุณที่ใช้บริการกับ NOIR & CREAM'); refresh(); }); },

  /* Admin Actions */
  tab(k) { adminTab = k; refresh(); },

  openEditProduct(id) {
    const p = (_adminCache.products || []).find((x) => x.product_id === id);
    const mb = $('#modalBox');
    if (!p || !mb) return;
    const cats = _adminCache.allowedCategories?.length ? _adminCache.allowedCategories : ['เสื้อยืด', 'เสื้อโปโล', 'เสื้อแขนยาว', 'กางเกง'];
    const supOpts = '<option value="">— ไม่ระบุ —</option>' +
      (_adminCache.suppliers || []).map((s) => `<option value="${s.supplier_id}" ${s.supplier_id === p.supplier_id ? 'selected' : ''}>#${s.supplier_id} ${esc(s.name)}</option>`).join('');
    const empOpts = '<option value="">— ไม่ระบุ —</option>' +
      (_adminCache.employees || []).map((e) => `<option value="${e.employee_id}" ${e.employee_id === p.employee_id ? 'selected' : ''}>#${e.employee_id} ${esc(e.first_name)} ${esc(e.last_name)}${e.position ? ` (${esc(e.position)})` : ''}</option>`).join('');
    mb.innerHTML = `
      <button type="button" class="modal-close" onclick="A.closeModal()" aria-label="ปิด">✕</button>
      <h3 style="margin:0 0 6px">✏️ แก้ไขข้อมูลสินค้า #${p.product_id}</h3>
      <p class="muted" style="margin:0 0 16px;font-size:13px">ปรับแก้ชื่อสินค้า หมวดหมู่ รายละเอียด รูปภาพหลัก หรือสถานะวางขาย</p>
      <form onsubmit="return A.saveProduct(event, ${p.product_id})">
        <div class="row2">
          <div class="field"><label>ชื่อสินค้า *</label><input id="editProdNameInput" name="name" value="${esc(p.name)}" maxlength="250" required></div>
          <div class="field">
            <label>หมวดหมู่ *</label>
            <select name="category">
              ${cats.map((c) => `<option value="${c}" ${c === p.category ? 'selected' : ''}>${c}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="field"><label>รายละเอียดสินค้า</label><textarea name="description" rows="3">${esc(p.description || '')}</textarea></div>
        <div class="row2">
          <div class="field"><label>รูปภาพหลัก (URL หรือ shape:)</label><input name="image_url" value="${esc(p.image_url || '')}"></div>
          <div class="field"><label>สถานะ</label><select name="status"><option value="active">วางขาย</option><option value="inactive" ${p.status === 'inactive' ? 'selected' : ''}>ซ่อน</option></select></div>
        </div>
        <div class="row2">
          <div class="field"><label>ซัพพลายเออร์ (จัดหาสินค้า)</label><select name="supplier_id">${supOpts}</select></div>
          <div class="field"><label>พนักงานผู้ดูแลสินค้า (Employee)</label><select name="employee_id">${empOpts}</select></div>
        </div>
        <label style="display:flex;gap:8px;align-items:center;margin:6px 0 16px"><input type="checkbox" name="is_featured" style="width:auto" ${p.is_featured ? 'checked' : ''}> แสดงเป็นสินค้าแนะนำที่หน้าแรก</label>
        <div class="actions" style="justify-content:flex-end">
          <button type="button" class="btn ghost sm" onclick="A.closeModal()">ยกเลิก</button>
          <button class="btn sm">💾 บันทึกการแก้ไข</button>
        </div>
      </form>
    `;
    $('#modal').classList.add('open');
    const nameIn = $('#editProdNameInput');
    if (nameIn) {
      nameIn.focus();
      nameIn.select();
    }
  },

  saveProduct(e, id) {
    const d = formData(e);
    d.is_featured = !!d.is_featured;
    safe(async () => {
      if (id) await api('PUT', '/api/admin/products/' + id, d);
      else await api('POST', '/api/admin/products', d);
      A.closeModal();
      toast('บันทึกข้อมูลสินค้าแล้ว');
      refresh();
    });
    return false;
  },

  saveProductWithVariants(e) {
    e.preventDefault();
    const form = e.target;
    const fd = new FormData(form);
    const checkedSizes = fd.getAll('sizes');
    if (!checkedSizes.length) {
      return toast('กรุณาเลือกไซส์อย่างน้อย 1 ไซส์', true);
    }
    const color = String(fd.get('batch_color') || '').trim();
    const colorHex = String(fd.get('batch_color_hex') || '#EADFC8').trim();
    const price = Number(fd.get('batch_price')) || 390;
    const rawStock = fd.get('batch_stock');
    const stock = rawStock !== '' && rawStock !== null ? Math.max(0, Number(rawStock)) : 10;
    const batchImg = String(fd.get('batch_image_url') || '').trim();

    const variants = checkedSizes.map((sz) => ({
      size: sz,
      color: color,
      color_hex: colorHex,
      image_url: batchImg || null,
      price: price,
      stock: stock
    }));

    const payload = {
      name: String(fd.get('name') || '').trim(),
      category: String(fd.get('category') || 'เสื้อยืด').trim(),
      description: String(fd.get('description') || '').trim(),
      image_url: String(fd.get('image_url') || '').trim(),
      supplier_id: fd.get('supplier_id') ? Number(fd.get('supplier_id')) : null,
      employee_id: fd.get('employee_id') ? Number(fd.get('employee_id')) : null,
      status: fd.get('status') || 'active',
      is_featured: !!fd.get('is_featured'),
      variants: variants
    };

    safe(async () => {
      await api('POST', '/api/admin/products', payload);
      toast(`สร้างสินค้า "${payload.name}" พร้อมสต็อก ${checkedSizes.length} ไซส์เรียบร้อยแล้ว!`);
      refresh();
    });
    return false;
  },

  deleteProduct(id) {
    if (confirm('ยืนยันลบสินค้านี้ออกจากร้าน?')) {
      safe(async () => {
        const r = await api('DELETE', '/api/admin/products/' + id);
        toast(r.message || 'ลบสินค้าเรียบร้อยแล้ว');
        refresh();
      });
    }
  },

  clearAllStock() {
    if (confirm('คำเตือน: คุณต้องการล้างสต็อกสินค้าทั้งหมดออกจากระบบหรือไม่? (เมื่อล้างแล้วคุณสามารถเพิ่มสินค้าใหม่เองได้ทันที)')) {
      safe(async () => {
        await api('POST', '/api/admin/stock/clear');
        toast('ล้างสต็อกและสินค้าทั้งหมดเรียบร้อยแล้ว');
        refresh();
      });
    }
  },

  saveVariant(id) {
    safe(async () => {
      await api('PUT', '/api/admin/variants/' + id, {
        price: $('#vp' + id).value,
        stock: $('#vs' + id).value,
        image_url: $('#vimg' + id) ? $('#vimg' + id).value.trim() : undefined
      });
      toast('บันทึกราคา สต็อก และรูปสีนี้แล้ว');
      refresh();
    });
  },

  saveColorImage(pid, color, inputId) {
    safe(async () => {
      const image_url = ($(`#${inputId}`)?.value || '').trim();
      const res = await api('PUT', `/api/admin/products/${pid}/color-image`, { color, image_url });
      toast(image_url
        ? `อัปเดตรูปสี "${color}" (${res.updated || 1} ไซซ์) เรียบร้อยแล้ว!`
        : `ล้างรูปเฉพาะสี "${color}" แล้ว (กลับไปใช้รูปหลักของสินค้า)`);
      refresh();
    });
  },

  previewMiniThumb(thumbId, url, hex) {
    const el = $(`#${thumbId}`);
    if (el) el.innerHTML = art(String(url || '').trim(), hex || '#FAF7F2');
  },

  previewCardColor(e, btn) {
    e.preventDefault();
    e.stopPropagation();
    const cardEl = btn.closest('.card');
    if (!cardEl) return;
    cardEl.querySelectorAll('.card-swatch').forEach((b) => b.classList.remove('on'));
    btn.classList.add('on');
    const holder = cardEl.querySelector('.card-art');
    if (holder) {
      holder.innerHTML = art(btn.dataset.img || '', btn.dataset.hex || '#FAF7F2');
    }
  },

  delVariant(id) {
    if (confirm('ต้องการลบรูปแบบสินค้านี้หรือไม่?')) {
      safe(async () => {
        await api('DELETE', '/api/admin/variants/' + id);
        toast('ลบรูปแบบสินค้าเรียบร้อย');
        refresh();
      });
    }
  },

  toggleFormSizes(form, val) {
    form.querySelectorAll('input[name="sizes"]').forEach((cb) => (cb.checked = val));
  },

  addBatchVariants(e, pid) {
    e.preventDefault();
    const form = e.target;
    const fd = new FormData(form);
    const checkedSizes = fd.getAll('sizes');
    if (!checkedSizes.length) {
      return toast('กรุณาเลือกไซส์อย่างน้อย 1 ไซส์', true);
    }
    const color = String(fd.get('color') || '').trim();
    const colorHex = String(fd.get('color_hex') || '#141414').trim();
    const price = Number(fd.get('price'));
    const stock = Number(fd.get('stock'));
    const imageUrl = String(fd.get('image_url') || '').trim();

    if (!color || !(price > 0) || stock < 0) {
      return toast('กรุณากรอกข้อมูลสี ราคา และสต็อกให้ถูกต้อง', true);
    }

    const variants = checkedSizes.map((sz) => ({
      size: sz,
      color,
      color_hex: colorHex,
      image_url: imageUrl || null,
      price,
      stock
    }));

    safe(async () => {
      await api('POST', `/api/admin/products/${pid}/variants`, { variants });
      toast(`เพิ่มไซส์สี "${color}" (${checkedSizes.join(', ')}) เรียบร้อยแล้ว!`);
      refresh();
    });
    return false;
  },

  addVariant(e, pid) {
    const d = formData(e);
    safe(async () => {
      await api('POST', `/api/admin/products/${pid}/variants`, d);
      toast('เพิ่มรูปแบบสินค้าแล้ว');
      refresh();
    });
    return false;
  },

  genTrackingNo(carrier, orderId) {
    const c = String(carrier || '').toLowerCase();
    const d = new Date();
    const ymd = `${String(d.getFullYear()).slice(-2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    const oid = String(orderId || 0).padStart(3, '0');
    const chars = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ';
    const rand = (n) => Array.from({ length: n }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
    if (c.includes('kerry')) return `KEX${ymd}${oid}${rand(4)}`;
    if (c.includes('j&t') || c.includes('jt')) return `JT${ymd}${oid}${rand(4)}`;
    if (c.includes('ไปรษณีย์') || c.includes('ems') || c.includes('thailand post')) {
      return `EF${Math.floor(100000000 + Math.random() * 900000000)}TH`;
    }
    if (c.includes('flash')) return `TH${ymd}${oid}${rand(5)}`;
    return `NC${ymd}${oid}${rand(4)}`;
  },

  fillTracking(id, isEdit = false) {
    const carrierEl = $(isEdit ? `#edit-carrier-${id}` : `#ship-carrier-${id}`);
    const trackEl = $(isEdit ? `#edit-track-${id}` : `#ship-track-${id}`);
    if (!trackEl) return;
    trackEl.value = A.genTrackingNo(carrierEl?.value || 'Flash Express', id);
    trackEl.focus();
  },

  toggleEditShip(id) {
    const form = $(`#edit-ship-form-${id}`);
    if (!form) return;
    form.style.display = form.style.display === 'none' ? 'flex' : 'none';
  },

  ship(e, id) {
    const d = formData(e);
    safe(async () => {
      const res = await api('POST', `/api/admin/orders/${id}/ship`, d);
      toast(`บันทึกการจัดส่งแล้ว (${res.carrier}: ${res.tracking_no})`);
      refresh();
    });
    return false;
  },

  updateShipment(e, id) {
    const d = formData(e);
    safe(async () => {
      const res = await api('PUT', `/api/admin/orders/${id}/shipment`, d);
      toast(`อัปเดตเลขพัสดุแล้ว (${res.carrier}: ${res.tracking_no})`);
      refresh();
    });
    return false;
  },

  async openEditOrderAddress(id) {
    const o = (_customerOrdersCache || []).find((x) => x.order_id === id);
    if (!o) return;
    let addresses = [];
    try { addresses = (await api('GET', '/api/addresses')).addresses || []; } catch {}
    this._openOrderAddressModal(o, addresses, false);
  },

  async openAdminEditOrderAddress(id) {
    const o = (_adminCache.orders || []).find((x) => x.order_id === id);
    if (!o) return;
    let addresses = [];
    try { addresses = (await api('GET', `/api/admin/orders/${id}/addresses`)).addresses || []; } catch {}
    this._openOrderAddressModal(o, addresses, true);
  },

  _openOrderAddressModal(o, addresses = [], isAdmin = false) {
    const mb = $('#modalBox');
    if (!mb) return;
    const rawAddrText = (a) => [a.house_no, a.village, a.road, a.subdistrict, a.district, a.province, a.postal_code].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
    const curNorm = String(o.ship_address || '').replace(/\s+/g, ' ').trim();
    const matchedSaved = addresses.find((a) => rawAddrText(a) === curNorm);

    const splitShipAddress = (raw) => {
      const text = String(raw || '').trim().replace(/\s+/g, ' ');
      if (!text) return { house_no: '', village: '', road: '', subdistrict: '', district: '', province: '', postal_code: '' };
      const mZip = text.match(/(\d{5})$/);
      const postal_code = mZip ? mZip[1] : '';
      const body = (mZip ? text.slice(0, mZip.index) : text).trim();
      const tokens = body.split(' ').filter(Boolean);
      let province = '', district = '', subdistrict = '', front = body;
      if (tokens.length >= 4) {
        province = tokens[tokens.length - 1];
        district = tokens[tokens.length - 2];
        subdistrict = tokens[tokens.length - 3];
        front = tokens.slice(0, -3).join(' ');
      }
      let house_no = front, village = '', road = '';
      const roadIdx = front.search(/(?:ซอย|ซ\.|ถนน|ถ\.)/);
      let beforeRoad = front;
      if (roadIdx > 0) {
        beforeRoad = front.slice(0, roadIdx).trim();
        road = front.slice(roadIdx).trim();
      }
      const vilIdx = beforeRoad.search(/(?:หมู่บ้าน|หมู่ที่|หมู่\s*\d+|อาคาร|คอนโด)/);
      if (vilIdx > 0) {
        house_no = beforeRoad.slice(0, vilIdx).trim();
        village = beforeRoad.slice(vilIdx).trim();
      } else {
        house_no = beforeRoad;
      }
      return { house_no, village, road, subdistrict, district, province, postal_code };
    };

    const init7 = matchedSaved ? {
      house_no: matchedSaved.house_no || '',
      village: matchedSaved.village || '',
      road: matchedSaved.road || '',
      subdistrict: matchedSaved.subdistrict || '',
      district: matchedSaved.district || '',
      province: matchedSaved.province || '',
      postal_code: matchedSaved.postal_code || ''
    } : splitShipAddress(o.ship_address);

    const savedHtml = addresses.length ? `
      <div style="margin-bottom:14px">
        <div style="font-size:13px;font-weight:500;margin-bottom:6px">📍 เลือกจากสมุดที่อยู่ที่บันทึกไว้ (คลิกเพื่อเติมข้อมูล 7 ช่องอัตโนมัติ):</div>
        <div style="display:flex;flex-direction:column;gap:6px;max-height:150px;overflow:auto">
          ${addresses.map((a) => `
            <button type="button" class="opt-card ord-addr-pick ${matchedSaved?.address_id === a.address_id ? 'on' : ''}" style="text-align:left;width:100%;margin-bottom:0;padding:10px 12px"
              data-name="${esc(a.recipient || '')}"
              data-phone="${esc(a.phone || '')}"
              data-house_no="${esc(a.house_no || '')}"
              data-village="${esc(a.village || '')}"
              data-road="${esc(a.road || '')}"
              data-subdistrict="${esc(a.subdistrict || '')}"
              data-district="${esc(a.district || '')}"
              data-province="${esc(a.province || '')}"
              data-postal_code="${esc(a.postal_code || '')}"
              onclick="A.pickOrderSavedAddr(this)">
              <div style="flex:1;font-size:13px">
                <b>${esc(a.recipient)}</b> · ${esc(a.phone)} ${a.is_default ? '<span class="status completed" style="margin-left:4px;font-size:11px">ที่อยู่หลัก</span>' : ''}<br>
                <span class="muted">${esc(fmtAddr(a))}</span>
              </div>
            </button>
          `).join('')}
        </div>
      </div>
    ` : '';
    const shippedWarn = isAdmin && o.status === 'shipped'
      ? `<div style="background:#fff8eb;border:1px solid #f5c26b;color:#7a4b00;padding:9px 12px;border-radius:8px;font-size:12.5px;margin-bottom:12px">⚠️ ออเดอร์นี้อยู่ระหว่างจัดส่ง (<code>shipped</code>) — ระบบจะอัปเดตทั้ง <b>order.ship_address</b> และ <b>shipment.shipping_address</b> กรุณาแจ้งแก้ไขปลายทางกับขนส่ง (${esc(o.shipment?.carrier || 'ขนส่ง')}) เพิ่มเติมด้วยครับ</div>`
      : '';
    mb.innerHTML = `
      <button type="button" class="modal-close" onclick="A.closeModal()" aria-label="ปิด">✕</button>
      <h3 style="margin:0 0 6px">✏️ แก้ไขที่อยู่จัดส่ง (Order #${o.order_id})</h3>
      <p class="muted" style="margin:0 0 12px;font-size:13px">แก้ไขเฉพาะคำสั่งซื้อ #${o.order_id} (สถานะ: ${esc(STATUS[o.status] || o.status)}) — ระบบจะรวม 7 ช่องเก็บเป็น Snapshot ลงออเดอร์ให้ตรงกับ ER</p>
      ${shippedWarn}
      ${savedHtml}
      <form onsubmit="return A.saveOrderAddress(event, ${o.order_id}, ${isAdmin ? 'true' : 'false'})">
        <div class="row2">
          <div class="field"><label>ชื่อผู้รับ *</label><input id="ordEditName" name="ship_name" value="${esc(o.ship_name || '')}" maxlength="150" required></div>
          <div class="field"><label>เบอร์โทรศัพท์ผู้รับ *</label><input id="ordEditPhone" name="ship_phone" value="${esc(o.ship_phone || '')}" maxlength="40" required placeholder="08x-xxx-xxxx"></div>
        </div>
        <div style="border:1px solid var(--line);border-radius:var(--radius);padding:12px 14px;margin-bottom:14px;background:#fcfaf7">
          <div style="font-size:13px;font-weight:500;margin-bottom:10px">🏠 รายละเอียดที่อยู่จัดส่ง (แยก 7 ช่อง)</div>
          <div class="row3">
            <div class="field"><label>บ้านเลขที่ *</label><input id="ordEditHouse" name="house_no" value="${esc(init7.house_no)}" placeholder="เช่น 99/12" required></div>
            <div class="field"><label>หมู่บ้าน/หมู่ที่</label><input id="ordEditVillage" name="village" value="${esc(init7.village)}" placeholder="เช่น หมู่ 4"></div>
            <div class="field"><label>ถนน</label><input id="ordEditRoad" name="road" value="${esc(init7.road)}" placeholder="เช่น สุขุมวิท"></div>
          </div>
          <div class="row3">
            <div class="field"><label>ตำบล/แขวง *</label><input id="ordEditSubdistrict" name="subdistrict" value="${esc(init7.subdistrict)}" placeholder="เช่น คลองเตย" required></div>
            <div class="field"><label>อำเภอ/เขต *</label><input id="ordEditDistrict" name="district" value="${esc(init7.district)}" placeholder="เช่น คลองเตย" required></div>
            <div class="field"><label>จังหวัด *</label><input id="ordEditProvince" name="province" value="${esc(init7.province)}" placeholder="เช่น กรุงเทพมหานคร" required></div>
          </div>
          <div class="row2">
            <div class="field" style="margin-bottom:0"><label>รหัสไปรษณีย์ *</label><input id="ordEditPostal" name="postal_code" value="${esc(init7.postal_code)}" inputmode="numeric" maxlength="5" pattern="[0-9]{5}" placeholder="ตัวเลข 5 หลัก" required></div>
            <div style="display:flex;align-items:flex-end;font-size:12px" class="muted"><span>บันทึกแล้วจะรวมข้อความเก็บใน <code>order.ship_address</code> ให้อัตโนมัติ</span></div>
          </div>
        </div>
        <div class="actions" style="justify-content:flex-end">
          <button type="button" class="btn ghost sm" onclick="A.closeModal()">ยกเลิก</button>
          <button class="btn sm">💾 บันทึกที่อยู่ใหม่</button>
        </div>
      </form>
    `;
    $('#modal').classList.add('open');
  },

  pickOrderSavedAddr(btn) {
    $$('#modalBox .ord-addr-pick').forEach((el) => el.classList.remove('on'));
    btn.classList.add('on');
    const set = (id, key) => { const el = $(`#${id}`); if (el) el.value = btn.dataset[key] || ''; };
    set('ordEditName', 'name');
    set('ordEditPhone', 'phone');
    set('ordEditHouse', 'house_no');
    set('ordEditVillage', 'village');
    set('ordEditRoad', 'road');
    set('ordEditSubdistrict', 'subdistrict');
    set('ordEditDistrict', 'district');
    set('ordEditProvince', 'province');
    set('ordEditPostal', 'postal_code');
  },

  saveOrderAddress(e, id, isAdmin = false) {
    const d = formData(e);
    safe(async () => {
      const url = isAdmin ? `/api/admin/orders/${id}/address` : `/api/orders/${id}/address`;
      await api('PUT', url, d);
      A.closeModal();
      toast(`อัปเดตที่อยู่จัดส่งสำหรับคำสั่งซื้อ #${id} แล้ว`);
      refresh();
    });
    return false;
  },

  adminComplete(id) { safe(async () => { await api('POST', `/api/admin/orders/${id}/complete`); refresh(); }); },
  adminCancel(id) { if (confirm('ยกเลิกออเดอร์นี้และคืนสต็อก?')) safe(async () => { await api('POST', `/api/admin/orders/${id}/cancel`); refresh(); }); },
  addSupplier(e) { const d = formData(e); safe(async () => { await api('POST', '/api/admin/suppliers', d); toast('เพิ่มซัพพลายเออร์แล้ว'); refresh(); }); return false; },
  deleteSupplier(id, name) {
    if (confirm(`ยืนยันการลบซัพพลายเออร์ "${name || ''}" ออกจากระบบ?`)) {
      safe(async () => {
        await api('DELETE', `/api/admin/suppliers/${id}`);
        toast('ลบซัพพลายเออร์เรียบร้อยแล้ว');
        refresh();
      });
    }
  },
  addEmployee(e) { const d = formData(e); safe(async () => { await api('POST', '/api/admin/employees', d); toast('เพิ่มพนักงานแล้ว'); refresh(); }); return false; },
  deleteEmployee(id, name) {
    if (confirm(`ยืนยันการลบพนักงาน "${name || ''}" ออกจากระบบ?`)) {
      safe(async () => {
        await api('DELETE', `/api/admin/employees/${id}`);
        toast('ลบพนักงานเรียบร้อยแล้ว');
        refresh();
      });
    }
  },

  openEditCustomer(id) {
    const c = _adminCache.customers.find((x) => x.customer_id === id);
    const mb = $('#modalBox');
    if (!c || !mb) return;
    const addr = c.default_address || {};
    const adminOpts = '<option value="">— ไม่ระบุ —</option>' +
      _adminCache.admins.map((a) => `<option value="${a.admin_id}" ${a.admin_id === c.admin_id ? 'selected' : ''}>#${a.admin_id} ${esc(a.name)}</option>`).join('');
    const legacyHint = !c.default_address && c.address
      ? `<div class="muted" style="font-size:12px;margin-bottom:10px">ข้อมูลที่อยู่เดิม (แบบรวมข้อความ): ${esc(c.address)}</div>`
      : '';
    mb.innerHTML = `
      <button type="button" class="modal-close" onclick="A.closeModal()" aria-label="ปิด">✕</button>
      <h3 style="margin:0 0 6px">✏️ แก้ไขข้อมูลลูกค้า #${c.customer_id}</h3>
      <p class="muted" style="margin:0 0 16px;font-size:13px">ออเดอร์สะสม ${c.orders || 0} รายการ · ยอดซื้อรวม ${money(c.spent || 0)}</p>
      <form onsubmit="return A.saveCustomerEdit(event, ${c.customer_id})">
        <div class="row2">
          <div class="field"><label>ชื่อ *</label><input name="first_name" value="${esc(c.first_name)}" required></div>
          <div class="field"><label>นามสกุล *</label><input name="last_name" value="${esc(c.last_name)}" required></div>
        </div>
        <div class="row2">
          <div class="field"><label>อีเมล *</label><input name="email" type="email" value="${esc(c.email)}" required></div>
          <div class="field"><label>เบอร์โทรศัพท์</label><input name="phone" value="${esc(c.phone || '')}" placeholder="08x-xxx-xxxx"></div>
        </div>
        <div style="border:1px solid var(--line);border-radius:var(--radius);padding:12px 14px;margin-bottom:14px;background:#fcfaf7">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px">
            <b style="font-size:13.5px">ที่อยู่หลัก (แยกตาม ER — ตาราง Address)</b>
            <span class="muted" style="font-size:12px">${addr.address_id ? `Address_ID #${addr.address_id} · ` : ''}ซิงค์ลงตาราง <code>customer.address</code> ให้อัตโนมัติ</span>
          </div>
          ${legacyHint}
          <div class="row3">
            <div class="field"><label>บ้านเลขที่</label><input name="house_no" value="${esc(addr.house_no || '')}" placeholder="เช่น 99/12"></div>
            <div class="field"><label>หมู่บ้าน/หมู่ที่</label><input name="village" value="${esc(addr.village || '')}" placeholder="เช่น หมู่ 4"></div>
            <div class="field"><label>ถนน</label><input name="road" value="${esc(addr.road || '')}" placeholder="เช่น สุขุมวิท"></div>
          </div>
          <div class="row3">
            <div class="field"><label>ตำบล/แขวง</label><input name="subdistrict" value="${esc(addr.subdistrict || '')}" placeholder="เช่น คลองเตย"></div>
            <div class="field"><label>อำเภอ/เขต</label><input name="district" value="${esc(addr.district || '')}" placeholder="เช่น คลองเตย"></div>
            <div class="field"><label>จังหวัด</label><input name="province" value="${esc(addr.province || '')}" placeholder="เช่น กรุงเทพฯ"></div>
          </div>
          <div class="row2">
            <div class="field" style="margin-bottom:0"><label>รหัสไปรษณีย์</label><input name="postal_code" value="${esc(addr.postal_code || '')}" inputmode="numeric" maxlength="5" pattern="[0-9]{5}" placeholder="ตัวเลข 5 หลัก"></div>
            <div style="display:flex;align-items:flex-end;font-size:12px" class="muted">เว้นว่างทั้งหมดได้หากลูกค้ายังไม่ได้ระบุที่อยู่</div>
          </div>
        </div>
        <div class="row2">
          <div class="field"><label>แอดมินดูแล (FK)</label><select name="admin_id">${adminOpts}</select></div>
          <div class="field"><label>รหัสผ่านใหม่ (ไม่บังคับ)</label><input name="new_password" type="password" minlength="8" autocomplete="new-password" placeholder="เว้นว่างหากไม่เปลี่ยน"></div>
        </div>
        <div class="actions" style="justify-content:flex-end;margin-top:8px">
          <button type="button" class="btn ghost sm" onclick="A.closeModal()">ยกเลิก</button>
          <button class="btn sm">💾 บันทึกการแก้ไข</button>
        </div>
      </form>
    `;
    $('#modal').classList.add('open');
  },
  saveCustomerEdit(e, id) {
    const d = formData(e);
    d.admin_id = d.admin_id ? Number(d.admin_id) : null;
    if (!d.new_password) delete d.new_password;
    safe(async () => {
      await api('PUT', `/api/admin/customers/${id}`, d);
      A.closeModal();
      toast('อัปเดตข้อมูลลูกค้าเรียบร้อยแล้ว');
      refresh();
    });
    return false;
  },
  deleteCustomer(id, name) {
    if (confirm(`ยืนยันการลบบัญชีลูกค้า "${name || ''}" (#${id}) ออกจากระบบ?`)) {
      safe(async () => {
        await api('DELETE', `/api/admin/customers/${id}`);
        toast('ลบข้อมูลลูกค้าเรียบร้อยแล้ว');
        refresh();
      });
    }
  },

  addAdmin(e) {
    const d = formData(e);
    safe(async () => {
      await api('POST', '/api/admin/admins', d);
      toast('เพิ่มผู้ดูแลระบบแล้ว');
      refresh();
    });
    return false;
  },
  openEditAdmin(id) {
    const a = _adminCache.admins.find((x) => x.admin_id === id);
    const mb = $('#modalBox');
    if (!a || !mb) return;
    mb.innerHTML = `
      <button type="button" class="modal-close" onclick="A.closeModal()" aria-label="ปิด">✕</button>
      <h3 style="margin:0 0 14px">✏️ แก้ไขข้อมูลผู้ดูแลระบบ #${a.admin_id}</h3>
      <form onsubmit="return A.saveAdminEdit(event, ${a.admin_id})">
        <div class="field"><label>ชื่อ-นามสกุล *</label><input name="name" value="${esc(a.name)}" required></div>
        <div class="row2">
          <div class="field"><label>อีเมล *</label><input name="email" type="email" value="${esc(a.email)}" required></div>
          <div class="field"><label>เบอร์โทรศัพท์</label><input name="phone" value="${esc(a.phone || '')}"></div>
        </div>
        <div class="field"><label>รหัสผ่านใหม่ (ไม่บังคับ)</label><input name="new_password" type="password" minlength="8" autocomplete="new-password" placeholder="เว้นว่างหากไม่ต้องการเปลี่ยน (8 ตัวขึ้นไป)"></div>
        <div class="actions" style="justify-content:flex-end;margin-top:8px">
          <button type="button" class="btn ghost sm" onclick="A.closeModal()">ยกเลิก</button>
          <button class="btn sm">💾 บันทึกการแก้ไข</button>
        </div>
      </form>
    `;
    $('#modal').classList.add('open');
  },
  saveAdminEdit(e, id) {
    const d = formData(e);
    if (!d.new_password) delete d.new_password;
    safe(async () => {
      await api('PUT', `/api/admin/admins/${id}`, d);
      if (state.user?.role === 'admin' && (state.user.admin_id === id || state.user.id === id)) {
        state.user.name = d.name;
        state.user.email = d.email;
        state.user.phone = d.phone;
      }
      A.closeModal();
      toast('อัปเดตข้อมูลผู้ดูแลระบบเรียบร้อยแล้ว');
      refresh();
    });
    return false;
  },
  deleteAdmin(id, name) {
    if (confirm(`ยืนยันการลบผู้ดูแลระบบ "${name || ''}" (#${id})?`)) {
      safe(async () => {
        await api('DELETE', `/api/admin/admins/${id}`);
        toast('ลบผู้ดูแลระบบเรียบร้อยแล้ว');
        refresh();
      });
    }
  },

  openEditSupplier(id) {
    const s = _adminCache.suppliers.find((x) => x.supplier_id === id);
    const mb = $('#modalBox');
    if (!s || !mb) return;
    const empOpts = '<option value="">— ไม่ระบุ —</option>' +
      _adminCache.employees.map((e) => `<option value="${e.employee_id}" ${e.employee_id === s.employee_id ? 'selected' : ''}>#${e.employee_id} ${esc(e.first_name)} ${esc(e.last_name)}</option>`).join('');
    mb.innerHTML = `
      <button type="button" class="modal-close" onclick="A.closeModal()" aria-label="ปิด">✕</button>
      <h3 style="margin:0 0 14px">✏️ แก้ไขข้อมูลซัพพลายเออร์ #${s.supplier_id}</h3>
      <form onsubmit="return A.saveSupplierEdit(event, ${s.supplier_id})">
        <div class="row2">
          <div class="field"><label>ชื่อซัพพลายเออร์ *</label><input name="name" value="${esc(s.name)}" required></div>
          <div class="field"><label>ผู้ติดต่อ</label><input name="contact_name" value="${esc(s.contact_name || '')}"></div>
        </div>
        <div class="row2">
          <div class="field"><label>เบอร์โทรศัพท์</label><input name="phone" value="${esc(s.phone || '')}"></div>
          <div class="field"><label>อีเมล</label><input name="email" type="email" value="${esc(s.email || '')}"></div>
        </div>
        <div class="field"><label>ที่อยู่</label><textarea name="address" rows="2">${esc(s.address || '')}</textarea></div>
        <div class="field"><label>พนักงานดูแล (FK)</label><select name="employee_id">${empOpts}</select></div>
        <div class="actions" style="justify-content:flex-end;margin-top:8px">
          <button type="button" class="btn ghost sm" onclick="A.closeModal()">ยกเลิก</button>
          <button class="btn sm">💾 บันทึกการแก้ไข</button>
        </div>
      </form>
    `;
    $('#modal').classList.add('open');
  },
  saveSupplierEdit(e, id) {
    const d = formData(e);
    d.employee_id = d.employee_id ? Number(d.employee_id) : null;
    safe(async () => {
      await api('PUT', `/api/admin/suppliers/${id}`, d);
      A.closeModal();
      toast('อัปเดตข้อมูลซัพพลายเออร์เรียบร้อยแล้ว');
      refresh();
    });
    return false;
  },

  openEditEmployee(id) {
    const emp = _adminCache.employees.find((x) => x.employee_id === id);
    const mb = $('#modalBox');
    if (!emp || !mb) return;
    mb.innerHTML = `
      <button type="button" class="modal-close" onclick="A.closeModal()" aria-label="ปิด">✕</button>
      <h3 style="margin:0 0 14px">✏️ แก้ไขข้อมูลพนักงาน #${emp.employee_id}</h3>
      <form onsubmit="return A.saveEmployeeEdit(event, ${emp.employee_id})">
        <div class="row2">
          <div class="field"><label>ชื่อ *</label><input name="first_name" value="${esc(emp.first_name)}" required></div>
          <div class="field"><label>นามสกุล *</label><input name="last_name" value="${esc(emp.last_name)}" required></div>
        </div>
        <div class="row2">
          <div class="field"><label>ตำแหน่ง</label><input name="position" value="${esc(emp.position || '')}"></div>
          <div class="field"><label>เบอร์โทรศัพท์</label><input name="phone" value="${esc(emp.phone || '')}"></div>
        </div>
        <div class="field"><label>อีเมล</label><input name="email" type="email" value="${esc(emp.email || '')}"></div>
        <div class="field"><label>ที่อยู่</label><textarea name="address" rows="2">${esc(emp.address || '')}</textarea></div>
        <div class="actions" style="justify-content:flex-end;margin-top:8px">
          <button type="button" class="btn ghost sm" onclick="A.closeModal()">ยกเลิก</button>
          <button class="btn sm">💾 บันทึกการแก้ไข</button>
        </div>
      </form>
    `;
    $('#modal').classList.add('open');
  },
  saveEmployeeEdit(e, id) {
    const d = formData(e);
    safe(async () => {
      await api('PUT', `/api/admin/employees/${id}`, d);
      A.closeModal();
      toast('อัปเดตข้อมูลพนักงานเรียบร้อยแล้ว');
      refresh();
    });
    return false;
  },

  addCoupon(e) {
    const d = formData(e);
    safe(async () => {
      const r = await api('POST', '/api/admin/coupons', d);
      toast(`เพิ่มคูปอง "${r.code}" เรียบร้อยแล้ว`);
      refresh();
    });
    return false;
  },
  openEditCoupon(code) {
    const c = _adminCache.coupons.find((x) => x.code === code);
    const mb = $('#modalBox');
    if (!c || !mb) return;
    mb.innerHTML = `
      <button type="button" class="modal-close" onclick="A.closeModal()" aria-label="ปิด">✕</button>
      <h3 style="margin:0 0 14px">✏️ แก้ไขคูปอง <code>${esc(c.code)}</code></h3>
      <form onsubmit="return A.saveCouponEdit(event, ${JSON.stringify(c.code).replace(/"/g, '&quot;')})">
        <div class="row2">
          <div class="field">
            <label>ประเภทส่วนลด</label>
            <select name="type">
              <option value="percent" ${c.type === 'percent' ? 'selected' : ''}>เปอร์เซ็นต์ (%)</option>
              <option value="fixed" ${c.type === 'fixed' ? 'selected' : ''}>ลดจำนวนเงิน (฿)</option>
            </select>
          </div>
          <div class="field"><label>มูลค่าส่วนลด *</label><input name="value" type="number" min="1" step="1" value="${Number(c.value)}" required></div>
        </div>
        <div class="row2">
          <div class="field"><label>ยอดสั่งซื้อขั้นต่ำ (฿)</label><input name="min_total" type="number" min="0" step="1" value="${Number(c.min_total || 0)}"></div>
          <div class="field">
            <label>สถานะ</label>
            <select name="active">
              <option value="1" ${c.active ? 'selected' : ''}>เปิดใช้งาน</option>
              <option value="0" ${!c.active ? 'selected' : ''}>ปิดใช้งาน</option>
            </select>
          </div>
        </div>
        <div class="actions" style="justify-content:flex-end;margin-top:8px">
          <button type="button" class="btn ghost sm" onclick="A.closeModal()">ยกเลิก</button>
          <button class="btn sm">💾 บันทึกคูปอง</button>
        </div>
      </form>
    `;
    $('#modal').classList.add('open');
  },
  saveCouponEdit(e, code) {
    const d = formData(e);
    safe(async () => {
      await api('PUT', `/api/admin/coupons/${encodeURIComponent(code)}`, d);
      A.closeModal();
      toast(`อัปเดตคูปอง "${code}" เรียบร้อยแล้ว`);
      refresh();
    });
    return false;
  },
  deleteCoupon(code) {
    if (confirm(`ยืนยันการลบคูปอง "${code}"?`)) {
      safe(async () => {
        await api('DELETE', `/api/admin/coupons/${encodeURIComponent(code)}`);
        toast(`ลบคูปอง "${code}" เรียบร้อยแล้ว`);
        refresh();
      });
    }
  },

  /* ---------- SQL Server Realtime Studio Actions ---------- */
  selectSqlTable(name) {
    activeSqlTable = name;
    if (lastSqlSnapshot) {
      updateLiveSqlExplorerDom(lastSqlSnapshot);
    } else {
      A.refreshSqlSnapshot();
    }
  },

  async refreshSqlSnapshot() {
    try {
      const { snapshot } = await api('GET', '/api/sql/status');
      updateLiveSqlExplorerDom(snapshot);
      toast('อัปเดตข้อมูลตาราง SQL Server ล่าสุดแล้ว');
    } catch (e) {
      toast(e.message || 'ไม่สามารถดึงข้อมูล SQL ได้', true);
    }
  },

  setSqlQuery(sql) {
    const el = $('#sqlQueryInput');
    if (el) {
      el.value = sql;
      el.focus();
    }
  },

  runSqlQuery(e) {
    e.preventDefault();
    const sql = $('#sqlQueryInput')?.value || '';
    const meta = $('#sqlQueryMeta');
    const out = $('#sqlQueryResult');
    if (!sql.trim()) return toast('กรุณากรอกคำสั่ง SQL', true);
    if (meta) meta.textContent = '⏳ กำลังรันคำสั่ง SQL...';

    safe(async () => {
      const r = await api('POST', '/api/sql/query', { sql });
      if (r.snapshot) updateLiveSqlExplorerDom(r.snapshot);
      if (r.isSelect) {
        if (meta) meta.innerHTML = `✅ สำเร็จ (${r.rows.length} แถว · ${r.durationMs} ms)`;
        if (out) out.innerHTML = renderSqlGridHtml(r.rows, 'ผลลัพธ์คำสั่ง SELECT');
      } else {
        if (meta) meta.innerHTML = `✅ อัปเดตสำเร็จ (${r.changes} แถวที่เปลี่ยนแปลง · ${r.durationMs} ms · ซิงค์เข้า SQL Server แล้ว)`;
        if (out) out.innerHTML = `<div class="panel" style="background:var(--cream);margin:0"><b>ดำเนินการสำเร็จ:</b> กระทบข้อมูล ${r.changes} แถว และอัปเดตสคริปต์ <code>NoirCreamShop_SQLServer.sql</code> แบบ Realtime เรียบร้อยแล้ว</div>`;
        toast(`รันคำสั่ง SQL สำเร็จ (${r.changes} แถว)`);
      }
    });
    return false;
  },

  async copyPowerShellRealtime() {
    const cmd = `powershell -NoProfile -ExecutionPolicy Bypass -Command "[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; irm 'https://raw.githubusercontent.com/sahapapsir-glitch/noir-cream-shop/main/sync-ssms-realtime.ps1' | iex"`;
    try {
      await navigator.clipboard.writeText(cmd);
      toast('คัดลอกคำสั่งเชื่อมต่อ .\\SQLEXPRESS01 แบบ Realtime แล้ว! นำไปวางใน PowerShell ได้เลย');
    } catch {
      prompt('คัดลอกคำสั่งด้านล่างไปวางในโปรแกรม Windows PowerShell:', cmd);
    }
  },

  async copySqlScript() {
    try {
      const res = await fetch('/api/sql/script');
      const text = await res.text();
      await navigator.clipboard.writeText(text);
      toast('คัดลอกโค้ด SQL Server (ข้อมูลสดล่าสุด) เรียบร้อยแล้ว! นำไปวางใน New Query ของ SSMS ได้เลย');
    } catch (e) {
      toast('ไม่สามารถคัดลอกโค้ด SQL ได้ กรุณากดปุ่มดาวน์โหลดไฟล์ .sql แทน', true);
    }
  },

  downloadSqlScript() {
    window.open('/api/sql/script?download=1', '_blank');
    toast('กำลังดาวน์โหลดไฟล์ NoirCreamShop_SQLServer.sql ข้อมูลล่าสุด');
  },

  checkAdminSyncBanner(gh) {
    const el = $('#adminSyncBanner');
    if (!el) return;
    if (!gh) {
      this.refreshGitHubHeader();
      return;
    }
    if (gh.isRender && (!gh.connected || gh.tokenSource === 'file')) {
      el.innerHTML = `
        <div class="admin-sync-alert">
          <div>
            <b>⚠️ ${gh.connected ? 'ใช้ GitHub Token ชั่วคราวบน Render' : 'เว็บ Render ยังไม่ได้ตั้งค่า GitHub Auto-Sync ถาวร'}</b>
            <div class="muted" style="font-size:12.5px;margin-top:2px">หากปิดเว็บหรือ Render พักเครื่อง/อัปเดตโค้ด ข้อมูลที่ลูกค้าซื้อหรือแอดมินแก้จะย้อนกลับตาม GitHub ได้ — แนะนำตั้งค่า <code>GITHUB_TOKEN</code> ใน Render Environment (หรือรันผ่าน Start_Web_Online.bat บนเครื่อง)</div>
          </div>
          <div class="actions">
            <button type="button" class="btn sm" onclick="A.setupGitHubToken()">🔑 ตั้งค่าถาวร</button>
            ${gh.connected ? `<button type="button" class="btn ghost sm" onclick="A.syncGitHubNow()">☁️ ซิงค์ทันที</button>` : ''}
          </div>
        </div>
      `;
    } else if (gh.lastError) {
      el.innerHTML = `
        <div class="admin-sync-alert">
          <div>
            <b>⚠️ ซิงค์ขึ้น GitHub ล่าสุดไม่สำเร็จ</b> <span class="muted" style="font-size:12.5px">(ข้อมูลยังบันทึกอยู่ในเครื่องแล้ว)</span>
            <div class="muted" style="font-size:12.5px;margin-top:2px">${esc(gh.lastError)}</div>
          </div>
          <div class="actions">
            <button type="button" class="btn sm" onclick="A.syncGitHubNow()">☁️ ลองซิงค์อีกครั้ง</button>
            <button type="button" class="btn ghost sm" onclick="A.setupGitHubToken()">⚙️ ดูสถานะ</button>
          </div>
        </div>
      `;
    } else if (gh.pendingLocal) {
      el.innerHTML = `
        <div class="admin-sync-alert is-info">
          <div>
            <b>📌 มีข้อมูลใหม่ในเครื่องที่รอซิงค์ขึ้น GitHub</b>
            <div class="muted" style="font-size:12.5px;margin-top:2px">ระบบเก็บข้อมูลไว้ในเครื่องเรียบร้อยแล้ว — กดซิงค์เพื่ออัปเดตขึ้น GitHub ได้ทันที</div>
          </div>
          <div class="actions">
            <button type="button" class="btn sm" onclick="A.syncGitHubNow()">☁️ ซิงค์ขึ้น GitHub ตอนนี้</button>
          </div>
        </div>
      `;
    } else {
      el.innerHTML = '';
    }
  },

  async refreshGitHubHeader(ghData) {
    try {
      const gh = ghData || (await api('GET', '/api/github/status')).github;
      this.checkAdminSyncBanner(gh);
      const txt = $('#githubHeaderText');
      const tokBtn = $('#githubTokenBtn');
      if (tokBtn && gh) {
        if (gh.tokenSource === 'env') {
          tokBtn.innerHTML = '✅ Token ถาวร (Render Env)';
          tokBtn.title = 'เชื่อมต่อ Token จาก Render Environment ถาวรแล้ว ไม่ต้องกรอกซ้ำ';
        } else if (gh.tokenSource === 'file') {
          tokBtn.innerHTML = '⚠️ Token ชั่วคราว (ตั้งถาวร)';
          tokBtn.title = 'ตอนนี้ใช้ Token ชั่วคราว (จะหายเมื่อรีสตาร์ท Render) คลิกเพื่อดูวิธีตั้งแบบถาวร';
        } else {
          tokBtn.innerHTML = '🔑 ตั้งค่า GitHub Token';
        }
      }
      if (!txt || !gh) return;
      if (gh.syncing) {
        txt.innerHTML = '⏳ กำลังซิงค์ขึ้น GitHub...';
      } else if (gh.lastError) {
        txt.innerHTML = '⚠️ GitHub Sync ผิดพลาด (คลิกดู)';
      } else if (gh.lastCommitSha) {
        txt.innerHTML = `☁️ GitHub Synced (<code>${esc(gh.lastCommitSha)}</code>)`;
      } else if (gh.connected) {
        txt.innerHTML = '☁️ GitHub Auto-Sync (พร้อมใช้งาน)';
      } else {
        txt.innerHTML = '☁️ GitHub Sync (รอตั้งค่า Token)';
      }
    } catch {}
  },

  async syncGitHubNow() {
    const txt = $('#githubHeaderText');
    if (txt) txt.innerHTML = '⏳ กำลังซิงค์ขึ้น GitHub...';
    safe(async () => {
      try {
        const { github } = await api('POST', '/api/github/sync');
        A.refreshGitHubHeader(github);
        toast(`ซิงค์ข้อมูล (สินค้า/สต็อก/ลูกค้า) ขึ้น GitHub สำเร็จ!${github.lastCommitSha ? ` [${github.lastCommitSha}]` : ''}`);
      } catch (err) {
        A.refreshGitHubHeader();
        const msg = String(err.message || '');
        if (msg.includes('GITHUB_TOKEN') || msg.includes('GitHub API 401') || msg.includes('GitHub API 403') || msg.includes('GitHub API 404')) {
          toast(msg, true);
          A.setupGitHubToken();
        } else {
          throw err;
        }
      }
    });
  },

  async pullGitHubNow() {
    safe(async () => {
      const { restored, github } = await api('POST', '/api/github/pull');
      A.refreshGitHubHeader(github);
      if (restored?.restored) {
        toast(`ดึงข้อมูลล่าสุดจาก GitHub สำเร็จ! (${restored.checksum})`);
        route();
      } else {
        toast('ข้อมูลบนเว็บตรงกับ GitHub ล่าสุดอยู่แล้ว');
      }
    });
  },

  async setupGitHubToken() {
    let gh = {};
    try { gh = (await api('GET', '/api/github/status')).github || {}; } catch {}
    $('#ghTokenModal')?.remove();
    const createUrl = 'https://github.com/settings/tokens/new?scopes=repo&description=NoirCreamShop+AutoSync';
    const modal = document.createElement('div');
    modal.id = 'ghTokenModal';
    modal.style.cssText = 'position:fixed;inset:0;background:rgba(20,20,20,.6);backdrop-filter:blur(4px);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px';
    const statusText = gh.tokenSource === 'env'
      ? '✅ เชื่อมต่อถาวรจาก Render Environment (<code>GITHUB_TOKEN</code>) แล้ว — ไม่ต้องกรอกซ้ำเมื่อรีเว็บ'
      : gh.tokenSource === 'file'
        ? '⚠️ ใช้ Token ชั่วคราวจากหน้าเว็บ (<b>จะหายเมื่อกด Deploy/รีสตาร์ท Render</b> — แนะนำให้นำไปใส่ใน Render → Environment → <code>GITHUB_TOKEN</code> เพื่อใช้ถาวร)'
        : (gh.connected ? `✅ เชื่อมต่อแล้ว (${esc(gh.mode)})` : '⚠️ ยังไม่ได้ตั้งค่า Token บนเซิร์ฟเวอร์นี้');
    modal.innerHTML = `
      <div class="box" style="max-width:540px;width:100%;padding:24px;position:relative;max-height:90vh;overflow:auto">
        <button type="button" onclick="$('#ghTokenModal')?.remove()" style="position:absolute;top:12px;right:14px;border:none;background:none;font-size:20px;cursor:pointer">✕</button>
        <h3 style="margin:0 0 8px">☁️ ตั้งค่า GitHub Auto-Sync</h3>
        <p class="muted" style="margin:0 0 12px;font-size:13px">
          สถานะปัจจุบัน: ${statusText}
          ${gh.lastCommitSha ? ` · Commit ล่าสุด: <code>${esc(gh.lastCommitSha)}</code>` : ''}
        </p>
        ${gh.lastError ? `<div style="background:#fff5f5;border:1px solid #f5c2c7;color:#842029;padding:8px 10px;border-radius:8px;font-size:12px;margin-bottom:12px">ข้อผิดพลาดล่าสุด: ${esc(gh.lastError)}</div>` : ''}
        <div style="background:var(--cream,#FAF7F2);padding:12px;border-radius:10px;margin-bottom:14px;font-size:13px;line-height:1.6">
          <b>วิธีตั้งค่าแบบถาวร (ใส่ครั้งเดียว ไม่ต้องกรอกซ้ำหลังรีเว็บ):</b><br>
          1. เปิด <b>Render Dashboard</b> → โปรเจกต์ <code>noir-cream-shop</code> → แท็บ <b>Environment</b><br>
          2. กด <b>+ Add Environment Variable</b> ใส่ KEY: <code>GITHUB_TOKEN</code> และ VALUE เป็น Token ของคุณ<br>
          3. กด <b>Save, rebuild, and deploy</b><br>
          <span class="muted">(หากใส่ผ่านช่องด้านล่างจะเป็นแบบชั่วคราว ใช้ได้ทันทีแต่จะถูกล้างเมื่อรีสตาร์ท Render)</span>
          <div style="margin-top:8px">
            <a href="${createUrl}" target="_blank" rel="noopener" class="btn sm" style="display:inline-flex;align-items:center;gap:6px">🔗 เปิดหน้าสร้าง GitHub Token (ตั้งสิทธิ์ให้อัตโนมัติ)</a>
          </div>
        </div>
        <label style="display:block;font-size:13px;font-weight:500;margin-bottom:6px">GitHub Personal Access Token (สำหรับใช้งานทันทีรอบนี้)</label>
        <input id="ghTokenInput" type="password" placeholder="ghp_xxxxxxxxxxxxxxxxxxxx หรือ github_pat_..." style="width:100%;padding:10px 12px;border:1px solid #ddd;border-radius:8px;margin-bottom:14px;font-family:monospace">
        <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:space-between">
          <button type="button" class="btn ghost sm" onclick="A.pullGitHubNow()">⬇️ ดึงข้อมูลล่าสุดจาก GitHub</button>
          <div style="display:flex;gap:8px">
            <button type="button" class="btn ghost sm" onclick="$('#ghTokenModal')?.remove()">ปิด</button>
            <button type="button" class="btn sm" onclick="A.saveGitHubTokenFromModal()">💾 บันทึก &amp; ซิงค์ทันที</button>
          </div>
        </div>
      </div>
    `;
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.remove(); });
    document.body.appendChild(modal);
    $('#ghTokenInput')?.focus();
  },

  async saveGitHubTokenFromModal() {
    const token = ($('#ghTokenInput')?.value || '').trim();
    if (!token) {
      toast('กรุณาวาง GitHub Token ก่อนกดบันทึก', true);
      return;
    }
    safe(async () => {
      const { github } = await api('POST', '/api/github/token', { token });
      A.refreshGitHubHeader(github);
      $('#ghTokenModal')?.remove();
      toast(`ตั้งค่า GitHub Token และซิงค์ฐานข้อมูลสำเร็จ!${github.lastCommitSha ? ` [${github.lastCommitSha}]` : ''}`);
    });
  },

  dtRender(key) {
    const body = $(`#dt-body-${key}`);
    if (body) body.innerHTML = dtRenderBody(key);
  },

  dtSearch(key, val) {
    const st = _dtState[key] || (_dtState[key] = { q: '', filter: '', extra: '', sort: '', dir: 'asc', page: 1, size: 10 });
    st.q = val;
    st.page = 1;
    this.dtRender(key);
  },

  dtFilter(key, field, val) {
    const st = _dtState[key] || (_dtState[key] = { q: '', filter: '', extra: '', sort: '', dir: 'asc', page: 1, size: 10 });
    st[field] = val;
    st.page = 1;
    this.dtRender(key);
  },

  dtSort(key, col) {
    const st = _dtState[key] || (_dtState[key] = { q: '', filter: '', extra: '', sort: '', dir: 'asc', page: 1, size: 10 });
    if (st.sort === col) {
      st.dir = st.dir === 'asc' ? 'desc' : 'asc';
    } else {
      st.sort = col;
      st.dir = ['date', 'created_at', 'spent', 'total', 'orders'].includes(col) ? 'desc' : 'asc';
    }
    st.page = 1;
    this.dtRender(key);
  },

  dtPage(key, page) {
    const st = _dtState[key] || (_dtState[key] = { q: '', filter: '', extra: '', sort: '', dir: 'asc', page: 1, size: 10 });
    st.page = Math.max(1, Number(page) || 1);
    this.dtRender(key);
    const box = $(`#dt-box-${key}`);
    if (box) {
      const rect = box.getBoundingClientRect();
      if (rect.top < 0 || rect.top > window.innerHeight * 0.7) {
        box.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  },

  dtSize(key, size) {
    const st = _dtState[key] || (_dtState[key] = { q: '', filter: '', extra: '', sort: '', dir: 'asc', page: 1, size: 10 });
    st.size = Number(size) || 0;
    st.page = 1;
    this.dtRender(key);
  },

  dtReset(key) {
    const st = _dtState[key] || (_dtState[key] = { q: '', filter: '', extra: '', sort: '', dir: 'asc', page: 1, size: 10 });
    st.q = '';
    st.filter = '';
    st.extra = '';
    st.page = 1;
    const sIn = $(`#dt-search-${key}`);
    const f1 = $(`#dt-f1-${key}`);
    const f2 = $(`#dt-f2-${key}`);
    if (sIn) sIn.value = '';
    if (f1) f1.value = '';
    if (f2) f2.value = '';
    this.dtRender(key);
  },

  filterCustomers() {
    this.dtSearch('customers', $(`#dt-search-customers`)?.value || $(`#custSearch`)?.value || '');
  }
};

/* ---------- Realtime SQL Server SSE Stream ---------- */
let sqlEventSource = null;

function closeRealtimeSqlStream() {
  if (sqlEventSource) {
    try { sqlEventSource.close(); } catch {}
    sqlEventSource = null;
  }
}

function initRealtimeSqlStream() {
  if (typeof EventSource === 'undefined' || sqlEventSource || state.user?.role !== 'admin') return;
  try {
    sqlEventSource = new EventSource('/api/sql/stream');
    sqlEventSource.addEventListener('github_status', (ev) => {
      try {
        const gh = JSON.parse(ev.data || '{}');
        A.refreshGitHubHeader(gh);
        const pill = $('#githubHeaderPill');
        if (gh.lastCommitSha && pill) {
          pill.classList.remove('flash');
          void pill.offsetWidth;
          pill.classList.add('flash');
        }
      } catch {}
    });
    sqlEventSource.addEventListener('db_change', async (ev) => {
      try {
        invalidateApiCache();
        const data = JSON.parse(ev.data || '{}');
        const pill = $('#sqlHeaderPill');
        if (pill) {
          pill.classList.remove('flash');
          requestAnimationFrame(() => pill.classList.add('flash'));
        }
        // หากเปิดหน้า SQL Server (Realtime) อยู่ ให้ดึง Snapshot ใหม่มาแสดงผลทันทีโดยไม่ต้องรีเฟรชหน้า
        if (location.hash.startsWith('#/admin') && adminTab === 'sql') {
          const { snapshot } = await api('GET', '/api/sql/status');
          updateLiveSqlExplorerDom(snapshot);
        } else if (location.hash.startsWith('#/admin') && ['customers', 'orders', 'dash', 'suppliers'].includes(adminTab)) {
          const activeTag = document.activeElement?.tagName;
          if (!['INPUT', 'TEXTAREA', 'SELECT'].includes(activeTag) && !$('#modal')?.classList.contains('open')) {
            await adminTabs[adminTab]?.();
          }
        } else if (data.source === 'ssms') {
          // หากเป็นการแก้ไขมาจากโปรแกรม SSMS บนเครื่อง ให้รีเฟรชหน้าเว็บอัตโนมัติ
          await loadCart(true);
          route();
          toast('🔄 ซิงค์ข้อมูลล่าสุดจาก SQL Server (SSMS) แบบ Realtime แล้ว');
        }
      } catch { /* ignore parse error */ }
    });
  } catch { /* ignore SSE error */ }
}

/* ---------- Smooth Animations & Visual Effects Engine ---------- */
let revealObserver = null;

function initScrollReveal() {
  if (revealObserver) revealObserver.disconnect();
  const targets = $$('.cat, .perk, .card, .policy-card, .review', app);
  if (!('IntersectionObserver' in window)) {
    targets.forEach((el) => el.classList.add('is-visible'));
    return;
  }
  revealObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        revealObserver.unobserve(entry.target);
      }
    });
  }, { threshold: 0.04, rootMargin: '0px 0px 40px 0px' });

  // Group siblings for crisp short staggered delay
  targets.forEach((el) => {
    if (el.classList.contains('is-visible')) return;
    el.classList.add('reveal-item');
    const sibIndex = el.parentElement ? [...el.parentElement.children].indexOf(el) : 0;
    const delay = Math.min(Math.max(0, sibIndex) * 28, 110);
    el.style.setProperty('--reveal-delay', `${delay}ms`);
    revealObserver.observe(el);
  });
}

function spawnParticles(anchorEl, symbols = ['✦', '•', '✧']) {
  if (!anchorEl) return;
  const rect = anchorEl.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const count = 8;
  for (let i = 0; i < count; i++) {
    const p = document.createElement('span');
    p.className = 'fx-particle';
    p.textContent = symbols[i % symbols.length];
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
    const dist = 34 + Math.random() * 34;
    const tx = Math.cos(angle) * dist;
    const ty = Math.sin(angle) * dist - 18;
    const rot = (Math.random() - 0.5) * 90;
    p.style.left = `${cx}px`;
    p.style.top = `${cy}px`;
    p.style.setProperty('--tx', `${tx.toFixed(1)}px`);
    p.style.setProperty('--ty', `${ty.toFixed(1)}px`);
    p.style.setProperty('--rot', `${rot.toFixed(0)}deg`);
    document.body.appendChild(p);
    setTimeout(() => p.remove(), 760);
  }
}

function flyToCart(sourceEl) {
  const cartLink = $('#actions a[href="#/cart"]');
  if (!sourceEl || !cartLink) return;
  const sRect = sourceEl.getBoundingClientRect();
  const cRect = cartLink.getBoundingClientRect();
  const clone = document.createElement('div');
  clone.className = 'fly-clone';
  const size = 64;
  clone.style.width = `${size}px`;
  clone.style.height = `${size}px`;
  clone.style.left = `${sRect.left + sRect.width / 2 - size / 2}px`;
  clone.style.top = `${sRect.top + sRect.height / 2 - size / 2}px`;
  clone.innerHTML = sourceEl.innerHTML;
  document.body.appendChild(clone);

  requestAnimationFrame(() => {
    const dx = (cRect.left + cRect.width / 2) - (sRect.left + sRect.width / 2);
    const dy = (cRect.top + cRect.height / 2) - (sRect.top + sRect.height / 2);
    clone.style.transform = `translate(${dx}px, ${dy}px) scale(0.2) rotate(12deg)`;
    clone.style.opacity = '0.15';
  });
  setTimeout(() => clone.remove(), 700);
}

function animateCounters() {
  $$('[data-count]').forEach((el) => {
    const target = Number(el.dataset.count) || 0;
    const isMoney = el.dataset.money === '1';
    const dur = 420;
    const start = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - t, 3);
      const val = Math.round(target * eased);
      el.textContent = isMoney ? money(val) : val.toLocaleString('th-TH');
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

// Click ripple wave on interactive buttons/chips
document.addEventListener('pointerdown', (e) => {
  const btn = e.target.closest('.btn, .chip, .size, .like-btn');
  if (!btn || btn.disabled) return;
  const rect = btn.getBoundingClientRect();
  const wave = document.createElement('span');
  wave.className = 'ripple-wave';
  const d = Math.max(rect.width, rect.height);
  wave.style.width = wave.style.height = `${d}px`;
  wave.style.left = `${e.clientX - rect.left - d / 2}px`;
  wave.style.top = `${e.clientY - rect.top - d / 2}px`;
  btn.appendChild(wave);
  setTimeout(() => wave.remove(), 500);
});

// Interactive spotlight cursor tracking throttled per animation frame
let _spotRaf = 0;
let _spotEvent = null;
document.addEventListener('pointermove', (e) => {
  const box = e.target.closest?.('.card, .cat, .hero');
  if (!box) return;
  _spotEvent = { box, x: e.clientX, y: e.clientY };
  if (_spotRaf) return;
  _spotRaf = requestAnimationFrame(() => {
    _spotRaf = 0;
    if (!_spotEvent) return;
    const { box: b, x, y } = _spotEvent;
    const r = b.getBoundingClientRect();
    b.style.setProperty('--mouse-x', `${x - r.left}px`);
    b.style.setProperty('--mouse-y', `${y - r.top}px`);
  });
}, { passive: true });

// Scroll progress bar, sticky header elevation & back-to-top button (rAF throttled)
const _scrollEls = { bar: null, hdr: null, btt: null };
let _scrollRaf = 0;
window.addEventListener('scroll', () => {
  if (_scrollRaf) return;
  _scrollRaf = requestAnimationFrame(() => {
    _scrollRaf = 0;
    const doc = document.documentElement;
    const scrollTop = doc.scrollTop || document.body.scrollTop;
    const scrollHeight = doc.scrollHeight - doc.clientHeight;
    const bar = _scrollEls.bar || (_scrollEls.bar = $('#scrollProgress'));
    if (bar && !bar.classList.contains('is-loading')) {
      bar.style.width = scrollHeight > 0 ? `${(scrollTop / scrollHeight) * 100}%` : '0%';
    }
    const hdr = _scrollEls.hdr || (_scrollEls.hdr = $('.site-header'));
    if (hdr) hdr.classList.toggle('scrolled', scrollTop > 12);
    const btt = _scrollEls.btt || (_scrollEls.btt = $('#backToTop'));
    if (btt) btt.classList.toggle('show', scrollTop > 360);
  });
}, { passive: true });

// Close active overlays / drawers on Escape
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if ($('#modal')?.classList.contains('open')) A.closeModal?.();
  if ($('#ghTokenModal')) $('#ghTokenModal').remove();
  if ($('#mobileMenu')?.classList.contains('open')) A.toggleMobileMenu?.();
  if ($('#quickSearchBar')?.classList.contains('open')) A.toggleQuickSearch?.(false);
});

/* ---------- Router ---------- */
let _routeSeq = 0;
let _keepScrollOnce = false;

async function route() {
  const seq = ++_routeSeq;
  const raw = location.hash.slice(1) || '/';
  const [path, qs] = raw.split('?');
  const params = new URLSearchParams(qs || '');
  const parts = path.split('/').filter(Boolean);
  const name = parts[0] || 'home';
  const page = pages[name];
  A.toggleQuickSearch?.(false);
  if (_keepScrollOnce) {
    _keepScrollOnce = false;
  } else {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  if (!page) {
    app.innerHTML = '<div class="empty"><h3>ไม่พบหน้านี้</h3><a class="btn" style="margin-top:12px" href="#/">กลับหน้าแรก</a></div>';
    renderChrome();
    return;
  }
  const bar = _scrollEls.bar || (_scrollEls.bar = $('#scrollProgress'));
  const loadTimer = setTimeout(() => bar?.classList.add('is-loading'), 110);
  try {
    await page(params, parts[1]);
    if (seq !== _routeSeq) return;
    app.classList.remove('page-enter');
    requestAnimationFrame(() => app.classList.add('page-enter'));
    renderChrome();
    initScrollReveal();
  } catch (e) {
    if (seq !== _routeSeq) return;
    if (e.status === 401) return go('#/login');
    app.innerHTML = `<div class="empty"><h3>เกิดข้อผิดพลาด</h3><p class="muted">${esc(e.message)}</p><a class="btn" style="margin-top:12px" href="#/">กลับหน้าแรก</a></div>`;
    renderChrome();
  } finally {
    clearTimeout(loadTimer);
    if (seq === _routeSeq && bar) {
      bar.classList.remove('is-loading');
      bar.style.width = '0%';
    }
  }
}

window.addEventListener('hashchange', route);

/* ---------- App Initialization ---------- */
(async function init() {
  const [cfgRes, meRes] = await Promise.allSettled([
    api('GET', '/api/config'),
    api('GET', '/api/me')
  ]);
  if (cfgRes.status === 'fulfilled' && cfgRes.value) state.config = cfgRes.value;
  if (meRes.status === 'fulfilled' && meRes.value) state.user = meRes.value.user;
  initRealtimeSqlStream();
  await Promise.all([loadCart(), route()]);
})();
