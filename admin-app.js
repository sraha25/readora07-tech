/* admin.html Main Script (Extracted for Browser Caching) */

const scriptURL = 'https://script.google.com/macros/s/AKfycbytkKNosSa4ntwBl7RqFn0JtxK4Gy8EkoiWTgaSgjl_OcMoB-25C4qmTsWCbx46oRn-XQ/exec';
const REVIEW_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbytkKNosSa4ntwBl7RqFn0JtxK4Gy8EkoiWTgaSgjl_OcMoB-25C4qmTsWCbx46oRn-XQ/exec';

const $ = id => document.getElementById(id);
const BN_RE = /[\u0980-\u09FF]/, LAT_RE = /[A-Za-z]/;
let user = null, sellers = [], books = [], pubs = [], cats = [], customOptions = [], authors = [], reviews = [], sellerPins = [];
let offersList = [], couponsList = [];

try { user = JSON.parse(sessionStorage.getItem('readora_user') || 'null'); } catch (e) {}
if (!user || user.role !== 'admin' || !user.token) {
  location.replace('log.html?logged_out=1');
}

async function api(action, payload = {}) {
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const tid = ctrl ? setTimeout(() => ctrl.abort(), 25000) : null;
  try {
    const res = await fetch(scriptURL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ action, token: user.token, ...payload }),
      signal: ctrl ? ctrl.signal : undefined
    });
    const data = await res.json();
    if (data && data.code === 'auth') {
      sessionStorage.removeItem('readora_user');
      location.replace('log.html');
    }
    return data;
  } catch (err) {
    if (err && err.name === 'AbortError') {
      throw new Error('Server took too long to respond (25s timeout). Please check your connection and try again.');
    }
    throw err;
  } finally {
    if (tid) clearTimeout(tid);
  }
}


/* ---------- Search Clear & 10-Min Idle Auto-Logout + Form Draft Cache ---------- */
function syncClearBtn(inputEl) {
  if (!inputEl || !inputEl.parentElement) return;
  const btn = inputEl.parentElement.querySelector('.search-clear-btn');
  if (btn) btn.classList.toggle('visible', inputEl.value.length > 0);
}
function clearAdminSearch(id, cb) {
  const inp = $(id);
  if (!inp) return;
  inp.value = '';
  syncClearBtn(inp);
  inp.focus();
  if (typeof cb === 'function') cb();
}

const ADMIN_IDLE_MS = 10 * 60 * 1000;
const ADMIN_DRAFT_KEY = 'readora_admin_form_draft_v1';
let adminIdleTimer = null;
let adminLastActivity = Date.now();

function saveAdminDrafts() {
  try {
    const draft = {};
    const modal = $('modal');
    if (modal && modal.classList.contains('open')) {
      const fields = {};
      modal.querySelectorAll('input, select, textarea').forEach((el, idx) => {
        const key = el.id || el.name || ('modal_field_' + idx);
        fields[key] = el.type === 'checkbox' ? el.checked : el.value;
      });
      if (Object.keys(fields).length) {
        draft.modalTitle = ($('mTitle') && $('mTitle').textContent) || '';
        draft.fields = fields;
      }
    }
    const orderBox = $('orderVerifyInput');
    if (orderBox && orderBox.value.trim()) draft.orderVerifyInput = orderBox.value;
    if (Object.keys(draft).length) {
      draft.savedAt = Date.now();
      localStorage.setItem(ADMIN_DRAFT_KEY, JSON.stringify(draft));
    }
  } catch (e) {}
}

function restoreAdminDrafts() {
  try {
    const raw = localStorage.getItem(ADMIN_DRAFT_KEY);
    if (!raw) return;
    const draft = JSON.parse(raw);
    if (draft && draft.orderVerifyInput && $('orderVerifyInput')) {
      $('orderVerifyInput').value = draft.orderVerifyInput;
    }
  } catch (e) {}
}

function resetAdminIdleTimer() {
  adminLastActivity = Date.now();
  clearTimeout(adminIdleTimer);
  adminIdleTimer = setTimeout(() => {
    saveAdminDrafts();
    alert('You were logged out after 10 minutes of inactivity. Any unsaved form data has been saved on this device.');
    logout();
  }, ADMIN_IDLE_MS);
}

(function initAdminIdleGuard() {
  ['click', 'keydown', 'input', 'change', 'touchstart', 'scroll', 'mousemove'].forEach(ev => {
    window.addEventListener(ev, () => {
      if (Date.now() - adminLastActivity > 1000) resetAdminIdleTimer();
    }, { passive: true });
  });
  document.addEventListener('input', () => saveAdminDrafts(), true);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && Date.now() - adminLastActivity >= ADMIN_IDLE_MS) {
      saveAdminDrafts();
      alert('Session expired after 10 minutes of inactivity. Any unsaved form data has been saved on this device.');
      logout();
    }
  });
  restoreAdminDrafts();
  resetAdminIdleTimer();
})();

function logout() {
  fetch(scriptURL, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ action: 'logout', token: user.token }) }).catch(() => {});
  sessionStorage.removeItem('readora_user');
  location.replace('log.html');
}

function toggleAdminMobileMenu() {
  const nav = document.querySelector('.nav-cards');
  const btn = document.getElementById('adminMenuToggle');
  const bd = document.getElementById('adminDrawerBackdrop');
  if (!nav || !btn) return;
  const open = nav.classList.toggle('mobile-open');
  if (bd) bd.classList.toggle('open', open);
  btn.classList.toggle('active', open);
  btn.setAttribute('aria-expanded', open ? 'true' : 'false');
}
function closeAdminMobileMenu() {
  const nav = document.querySelector('.nav-cards');
  const btn = document.getElementById('adminMenuToggle');
  const bd = document.getElementById('adminDrawerBackdrop');
  if (nav) nav.classList.remove('mobile-open');
  if (bd) bd.classList.remove('open');
  if (btn) { btn.classList.remove('active'); btn.setAttribute('aria-expanded', 'false'); }
}
document.addEventListener('click', (e) => {
  const nav = document.querySelector('.nav-cards');
  const btn = document.getElementById('adminMenuToggle');
  if (!nav || !btn || !nav.classList.contains('mobile-open')) return;
  if (!nav.contains(e.target) && !btn.contains(e.target)) closeAdminMobileMenu();
});
const ADMIN_TAB_META = {
  sellers: ['Sellers', 'fa-store'],
  books: ['Books', 'fa-book'],
  pubs: ['Publications', 'fa-building'],
  cats: ['Categories', 'fa-layer-group'],
  authors: ['Authors', 'fa-feather'],
  reviews: ['Reviews', 'fa-comments'],
  order: ['Order Verifier', 'fa-receipt'],
  confirmOrder: ['Confirm Order', 'fa-bag-shopping'],
  deliveries: ['Deliveries', 'fa-truck-fast'],
  pins: ['Seller PINs', 'fa-map-pin'],
  map: ['Pickup Map', 'fa-route'],
  offers: ['Offers', 'fa-tags'],
  coupons: ['Coupons', 'fa-ticket'],
  ebooks: ['Ebooks', 'fa-tablet-screen-button'],
  delRequests: ['Deletion Requests', 'fa-user-slash']
};
function showTab(name) {
  closeAdminMobileMenu();
  const titleEl = document.getElementById('adminActiveSectionTitle');
  if (titleEl && ADMIN_TAB_META[name]) {
    const [label, icon] = ADMIN_TAB_META[name];
    titleEl.innerHTML = `<i class="fa-solid ${icon}"></i> <span>${label}</span>`;
  }
  const map = {
    sellers:['tabSellers','paneSellers'],
    books:['tabBooks','paneBooks'],
    pubs:['tabPubs','panePubs'],
    cats:['tabCats','paneCats'],
    authors:['tabAuthors','paneAuthors'],
    reviews:['tabReviews','paneReviews'],
    order:['tabOrder','paneOrder'],
    confirmOrder:['tabConfirmOrder','paneConfirmOrder'],
    deliveries:['tabDeliveries','paneDeliveries'],
    pins:['tabPins','panePins'],
    map:['tabMap','paneMap'],
    offers:['tabOffers','paneOffers'],
    coupons:['tabCoupons','paneCoupons'],
    ebooks:['tabEbooks','paneEbooks'],
    delRequests:['tabDelRequests','paneDelRequests']
  };
  Object.keys(map).forEach(k => {
    $(map[k][0]).classList.toggle('active', k === name);
    $(map[k][1]).classList.toggle('hidden', k !== name);
  });
  if (name === 'sellers' && !sellers.length) loadSellers();
  if (name === 'map') { if (!sellers.length) loadSellers(); setTimeout(initPickupMap, 80); }
  if (name === 'books' && !books.length) loadBooks();
  if (name === 'confirmOrder' || name === 'deliveries') loadConfirmedOrders();
  if (name === 'pubs' && !pubs.length) loadPubs();
  if (name === 'cats' && !cats.length) loadCats();
  if (name === 'authors' && !authors.length) loadAuthors();
  if (name === 'reviews' && !reviews.length) loadReviews();
  if (name === 'pins' && !sellerPins.length) loadPins();
  if (name === 'offers' && !offersList.length) loadOffers();
  if (name === 'coupons' && !couponsList.length) loadCoupons();
  if (name === 'ebooks') loadEbooks();
  if (name === 'delRequests') loadDeletionRequests();
}

function toast(msg, type = 'ok') {
  const t = $('toast');
  t.textContent = msg; t.className = type; t.classList.remove('hidden');
  clearTimeout(toast._tm); toast._tm = setTimeout(() => t.classList.add('hidden'), 3800);
}
function el(tag, cls, txt) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt !== undefined && txt !== null) e.textContent = txt;
  return e;
}
function row(icon, txt) {
  const d = el('div', 'row');
  const i = el('i', 'fa-solid ' + icon);
  d.append(i, ' ', document.createTextNode(txt));
  return d;
}
function openModal(title, bodyEl, btns) {
  $('mTitle').textContent = title;
  $('mBody').innerHTML = ''; $('mBody').appendChild(bodyEl);
  $('mBtns').innerHTML = ''; btns.forEach(b => $('mBtns').appendChild(b));
  $('modalBg').classList.remove('hidden');

  try {
    const raw = localStorage.getItem(ADMIN_DRAFT_KEY);
    if (raw) {
      const draft = JSON.parse(raw);
      if (draft && draft.modalTitle && draft.modalTitle === ($('mTitle') && $('mTitle').textContent) && draft.fields) {
        const modalEl = $('modal');
        modalEl.querySelectorAll('input, select, textarea').forEach((el, idx) => {
          const key = el.id || el.name || ('modal_field_' + idx);
          if (Object.prototype.hasOwnProperty.call(draft.fields, key) && !el.readOnly) {
            if (el.type === 'checkbox') el.checked = !!draft.fields[key];
            else el.value = draft.fields[key];
          }
        });
        toast('Restored unsaved draft for this form.', 'ok');
      }
    }
  } catch (e) {}
}
function closeModal() { $('modalBg').classList.add('hidden'); }
function cancelBtn() { const b = el('button', 'btn btn-ghost', 'Cancel'); b.onclick = closeModal; return b; }

function updateAddPlaceholders() {
  $('newPubName').placeholder = $('newPubLang').value === 'Bengali'
    ? 'বাংলায় প্রকাশকের নাম লিখুন...'
    : 'Enter publication name in English...';
  $('newCatName').placeholder = $('newCatLang').value === 'Bengali'
    ? 'বাংলায় বিভাগের নাম লিখুন...'
    : 'Enter category name in English...';
}

/* ---------------- SHOW FILTERED BOOKS MODAL (Seller / Pub / Cat / Author) ---------------- */
function safeAdminBookQuery(val) {
  const parts = String(val || '').split(/[(),*]+/).map(s => s.trim()).filter(Boolean);
  if (!parts.length) return '';
  parts.sort((a, b) => b.length - a.length);
  return parts[0];
}

async function showFilteredBooksModal(title, filterFn, fetchParams) {
  const loadingWrap = el('div', 'mini-book-list');
  loadingWrap.appendChild(el('div', 'empty', 'Loading books...'));
  openModal(title, loadingWrap, [cancelBtn()]);

  let modalBooks = [];
  try {
    const r = await api('adminListBooks', fetchParams || { query: '' });
    if (!r || !r.success) {
      toast((r && r.message) || 'Could not load books.', 'err');
      $('mBody').innerHTML = '';
      const errWrap = el('div', 'mini-book-list');
      errWrap.appendChild(el('div', 'empty', 'Could not load books.'));
      $('mBody').appendChild(errWrap);
      return;
    }
    modalBooks = r.books || [];
  } catch (_) {
    toast('Network error.', 'err');
    $('mBody').innerHTML = '';
    const errWrap = el('div', 'mini-book-list');
    errWrap.appendChild(el('div', 'empty', 'Network error loading books.'));
    $('mBody').appendChild(errWrap);
    return;
  }

  const renderModalList = () => {
    const matched = modalBooks.filter(filterFn);
    const wrap = el('div', 'mini-book-list');
    if (!matched.length) {
      wrap.appendChild(el('div', 'empty', 'No books found.'));
      return wrap;
    }
    matched.forEach(b => {
      const item = el('div', 'mini-book-row');
      const info = el('div', 'mini-book-info');
      info.append(
        el('b', '', (b.book_title || '(Untitled)') + ' (#' + b.id + ')'),
        el('small', '', (b.author || '—') + ' • ' + (b.publishers || '—') + ' • ' + (b.category || '—') + ' • ' + (b.language || '—')),
        el('small', '', 'New: ₹' + (b.new_price || 0) + ' • Old: ₹' + (b.old_price || 0) + ' (' + (b.condition || 'New') + ')')
      );
      const delBtn = el('button', 'btn btn-danger btn-sm');
      delBtn.innerHTML = '<i class="fa-solid fa-trash"></i> Delete';
      delBtn.onclick = () => {
        if (!confirm('Delete "' + (b.book_title || 'Book #' + b.id) + '"? Its Drive image will also be removed.')) return;
        delBtn.disabled = true;
        delBtn.innerHTML = '<span class="spin"></span>';
        api('adminDeleteBook', { id: b.id }).then(res => {
          toast(res.message || '', res.success ? 'ok' : 'err');
          if (res.success) {
            modalBooks = modalBooks.filter(x => x.id !== b.id);
            books = books.filter(x => x.id !== b.id);
            $('statBooks').textContent = String(books.length);
            syncBookCategoryFilter();
            drawBooks();
            loadSellers();
            loadPubs();
            loadCats();
            loadAuthors();
            $('mBody').innerHTML = '';
            $('mBody').appendChild(renderModalList());
          } else {
            delBtn.disabled = false;
            delBtn.innerHTML = '<i class="fa-solid fa-trash"></i> Delete';
          }
        });
      };
      item.append(info, delBtn);
      wrap.appendChild(item);
    });
    return wrap;
  };
  $('mBody').innerHTML = '';
  $('mBody').appendChild(renderModalList());
}

/* ---------------- SELLERS ---------------- */
function loadSellers() {
  $('listSellers').innerHTML = '<div class="empty">Loading sellers...</div>';
  return api('adminListSellers').then(r => {
    if (!r.success) return toast(r.message || 'Could not load sellers.', 'err');
    sellers = r.sellers || [];
    $('statSellers').textContent = sellers.length;
    drawSellers();
  }).catch(() => toast('Network error.', 'err'));
}

function drawSellers() {
  const q = $('qSellers').value.trim().toLowerCase();
  const list = sellers.filter(s => !q || [s.name, s.email, s.shopName, s.phone, s.city, s.sellerCode].some(v => String(v || '').toLowerCase().includes(q)));
  const box = $('listSellers'); box.innerHTML = '';
  if (!list.length) return box.appendChild(el('div', 'empty', 'No sellers found.'));
  list.forEach(s => {
    const c = el('div', 'card');
    const h = el('h3');
    h.append(el('span', '', s.shopName || s.name || s.email), el('span', 'pill', s.bookCount + ' book(s)'));
    c.append(h,
      row('fa-user', s.name + (s.sellerCode ? ' (' + s.sellerCode + ')' : '')),
      row('fa-envelope', s.email),
      row('fa-phone', s.phone || '—'),
      row('fa-location-dot', [s.address, s.city, s.pincode].filter(Boolean).join(', ') || '—')
    );
    const act = el('div', 'actions');
    const b0 = el('button', 'btn btn-primary', 'Show Books');
    b0.onclick = () => showFilteredBooksModal('Books by ' + (s.shopName || s.name), b => String(b.email || '').trim().toLowerCase() === s.email, { query: s.email });
    const b1 = el('button', 'btn btn-ghost', 'Edit'); b1.onclick = () => editSellerModal(s);
    const b2 = el('button', 'btn btn-danger', 'Delete'); b2.onclick = () => deleteSellerModal(s);
    act.append(b0, b1, b2); c.appendChild(act); box.appendChild(c);
  });
}

function editSellerModal(s) {
  const fields = [['email','Email (read-only)',s.email,true],['name','Seller Name',s.name],['phone','Phone',s.phone],['shopName','Shop Name',s.shopName],['address','Address',s.address],['city','City',s.city],['pincode','PIN Code',s.pincode]];
  const body = el('div');
  fields.forEach(([k, lbl, val, ro]) => {
    const f = el('div', 'field'); f.append(el('label', '', lbl));
    const inp = el('input'); inp.id = 'ms_' + k; inp.value = val || ''; if (ro) inp.readOnly = true;
    f.appendChild(inp); body.appendChild(f);
  });
  const saveBtn = el('button', 'btn btn-primary', 'Save Seller');
  saveBtn.onclick = () => {
    saveBtn.disabled = true; saveBtn.innerHTML = '<span class="spin"></span>Saving...';
    api('adminUpdateSeller', {
      email: s.email, name: $('ms_name').value.trim(), phone: $('ms_phone').value.trim(),
      shopName: $('ms_shopName').value.trim(), address: $('ms_address').value.trim(),
      city: $('ms_city').value.trim(), pincode: $('ms_pincode').value.trim()
    }).then(r => { toast(r.message || '', r.success ? 'ok' : 'err'); if (r.success) { try { localStorage.removeItem(ADMIN_DRAFT_KEY); } catch(e){} closeModal(); loadSellers(); } })
      .finally(() => { saveBtn.disabled = false; saveBtn.textContent = 'Save Seller'; });
  };
  openModal('Edit Seller', body, [cancelBtn(), saveBtn]);
}

function deleteSellerModal(s) {
  const body = el('div');
  const w = el('div', 'warn');
  w.append('Delete ', el('b', '', s.shopName || s.name), ' (' + s.email + ')? This removes the seller account AND all ', el('b', '', String(s.bookCount)), ' of their books from Supabase.');
  const f = el('div', 'field'); f.append(el('label', '', 'Type DELETE to confirm'));
  const inp = el('input'); inp.id = 'm_confirm'; inp.placeholder = 'DELETE'; f.appendChild(inp);
  body.append(w, f);
  const delBtn = el('button', 'btn btn-danger', 'Delete Seller & Books'); delBtn.disabled = true;
  inp.oninput = () => { delBtn.disabled = inp.value.trim().toUpperCase() !== 'DELETE'; };
  delBtn.onclick = () => {
    delBtn.disabled = true; delBtn.innerHTML = '<span class="spin"></span>Deleting...';
    api('adminDeleteSeller', { email: s.email, confirm: 'DELETE' }).then(r => {
      toast(r.message || '', r.success ? 'ok' : 'err');
      if (r.success) { try { localStorage.removeItem(ADMIN_DRAFT_KEY); } catch(e){} closeModal(); loadSellers(); loadBooks(); loadPubs(); loadCats(); loadAuthors(); }
    });
  };
  openModal('Delete Seller', body, [cancelBtn(), delBtn]);
}

/* ---------------- BOOKS (grouped Language-wise & Category-wise) ---------------- */
function syncBookCategoryFilter() {
  const sel = $('filterBookCat');
  if (!sel) return;
  const current = sel.value;
  const uniqueCats = [...new Set([...(Array.isArray(cats) ? cats.map(c => String(c.name || '').trim()) : []), ...books.map(b => String(b.category || '').trim())].filter(Boolean))].sort((a, b) => a.localeCompare(b));
  sel.innerHTML = '<option value="">All Categories</option>';
  uniqueCats.forEach(c => {
    const opt = document.createElement('option');
    opt.value = c; opt.textContent = c;
    sel.appendChild(opt);
  });
  sel.value = uniqueCats.includes(current) ? current : '';
}

let bookPage = 1;
let bookHasMore = false;
let bookTotalCount = null;
let _bookSearchTimer = null;
function debouncedLoadBooks() {
  clearTimeout(_bookSearchTimer);
  _bookSearchTimer = setTimeout(() => loadBooks(1), 350);
}

function loadBooks(page) {
  bookPage = Math.max(1, parseInt(page || 1, 10) || 1);
  const q = ($('qBooks') && $('qBooks').value || '').trim();
  const langFilter = ($('filterBookLang') && $('filterBookLang').value || '').trim();
  const catFilter = ($('filterBookCat') && $('filterBookCat').value || '').trim();
  $('listBooks').innerHTML = '<div class="empty">Loading books...</div>';
  return api('adminListBooks', { query: q, lang: langFilter, category: catFilter, page: bookPage, pageSize: 50 }).then(r => {
    if (!r.success) return toast(r.message || 'Could not load books.', 'err');
    books = r.books || [];
    bookHasMore = !!r.hasMore;
    if (r.total != null) {
      bookTotalCount = Number(r.total);
      $('statBooks').textContent = String(bookTotalCount);
    } else if (bookTotalCount == null && !q && !langFilter && !catFilter) {
      $('statBooks').textContent = String(books.length);
    }
    syncBookCategoryFilter();
    drawBooks();
  }).catch(() => toast('Network error.', 'err'));
}

function drawBooks() {
  const box = $('listBooks'); box.innerHTML = '';
  const q = $('qBooks').value.trim().toLowerCase();
  const langFilter = $('filterBookLang').value;
  const catFilter = $('filterBookCat').value;

  const filtered = books.filter(b => {
    if (langFilter && String(b.language || '').trim() !== langFilter) return false;
    if (catFilter && String(b.category || '').trim() !== catFilter) return false;
    if (q && ![b.book_title, b.author, b.publishers, b.category, b.shop_name, b.email, b.seller_code, String(b.id || '')].some(v => String(v || '').toLowerCase().includes(q))) return false;
    return true;
  });

  if (!filtered.length) return box.appendChild(el('div', 'empty', 'No books found.'));

  const renderGroup = (groupKey, list) => {
    const gh = el('div', 'group-header');
    gh.append(
      el('span', '', groupKey),
      el('span', 'pill', list.length + ' book(s)')
    );
    box.appendChild(gh);
    list.forEach(b => {
      const c = el('div', 'card');
      const h = el('h3'); h.append(el('span', '', b.book_title || '(Untitled)'), el('span', 'pill', '#' + b.id));
      c.append(h,
        row('fa-feather', 'Author: ' + (b.author || '—')),
        row('fa-building', 'Pub: ' + (b.publishers || '—') + ' • ' + (b.category || '—')),
        row('fa-indian-rupee-sign', 'New: ₹' + (b.new_price || 0) + ' • Old: ₹' + (b.old_price || 0) + ' (' + (b.condition || 'New') + ')'),
        row('fa-store', (b.shop_name || '—') + ' • ' + (b.email || ''))
      );
      const act = el('div', 'actions');
      const b1 = el('button', 'btn btn-ghost', 'Edit'); b1.onclick = () => editBookModal(b);
      const b2 = el('button', 'btn btn-danger', 'Delete'); b2.onclick = () => deleteBookModal(b);
      act.append(b1, b2); c.appendChild(act); box.appendChild(c);
    });
  };

  // When searching: if exact title / ID match exists, show ONLY that specific book (across all sellers);
  // otherwise show ranked partial matches (author, publisher, shop, partial title, etc.).
  if (q) {
    const exactMatches = filtered.filter(b => {
      const t = String(b.book_title || '').trim().toLowerCase();
      const bid = String(b.id || '').trim().toLowerCase();
      return t === q || bid === q || ('#' + bid) === q;
    });
    if (exactMatches.length > 0) {
      exactMatches.sort((a, b) => (Number(b.id) || 0) - (Number(a.id) || 0));
      renderGroup('Exact Match for "' + $('qBooks').value.trim() + '"', exactMatches);
    } else {
      const rankOf = b => {
        const t = String(b.book_title || '').trim().toLowerCase();
        if (t.startsWith(q)) return 0;
        if (t.includes(q)) return 1;
        return 2;
      };
      const ranked = [...filtered].sort((a, b) => {
        const ra = rankOf(a), rb = rankOf(b);
        if (ra !== rb) return ra - rb;
        return (Number(b.id) || 0) - (Number(a.id) || 0);
      });
      renderGroup('Search Results for "' + $('qBooks').value.trim() + '"', ranked);
    }
  } else {
    // Default browse view: Group by Language -> Category
    const grouped = {};
    filtered.forEach(b => {
      const lang = String(b.language || 'Other').trim();
      const cat = String(b.category || 'Uncategorized').trim();
      const key = lang + ' — ' + cat;
      if (!grouped[key]) grouped[key] = [];
      grouped[key].push(b);
    });

    Object.keys(grouped).sort((a, b) => a.localeCompare(b)).forEach(groupKey => {
      renderGroup(groupKey, grouped[groupKey]);
    });
  }

  if (bookPage > 1 || bookHasMore) {
    const pager = el('div', 'group-header');
    pager.style.justifyContent = 'center';
    pager.style.gap = '12px';
    const prevBtn = el('button', 'btn btn-ghost', '← Previous');
    prevBtn.disabled = bookPage <= 1;
    prevBtn.onclick = () => { loadBooks(bookPage - 1); window.scrollTo({ top: 0, behavior: 'smooth' }); };
    const info = el('span', 'pill', 'Page ' + bookPage + (bookTotalCount != null ? ' • Total ' + bookTotalCount + ' books' : ''));
    const nextBtn = el('button', 'btn btn-primary', 'Next →');
    nextBtn.disabled = !bookHasMore;
    nextBtn.onclick = () => { loadBooks(bookPage + 1); window.scrollTo({ top: 0, behavior: 'smooth' }); };
    pager.append(prevBtn, info, nextBtn);
    box.appendChild(pager);
  }
}

function editBookModal(b) {
  const fields = [
    ['book_title','Book Title',b.book_title],['author','Author',b.author],['publishers','Publishers',b.publishers],
    ['category','Category',b.category],['isbn','ISBN',b.isbn],['new_price','New Price',b.new_price],['old_price','Old Price',b.old_price],
    ['condition','Condition (New / Old)',b.condition],['status','Status (New Arrival / Best Selling / Both / None)',b.status],
    ['language','Language (English / Bengali)',b.language],['image','Image URL',b.image],['description','Description',b.description]
  ];
  const body = el('div');
  fields.forEach(([k, lbl, val]) => {
    const f = el('div', 'field'); f.append(el('label', '', lbl));
    const inp = k === 'description' ? el('textarea') : el('input');
    inp.id = 'mb_' + k; inp.value = val !== null && val !== undefined ? val : '';
    f.appendChild(inp); body.appendChild(f);
  });
  const saveBtn = el('button', 'btn btn-primary', 'Save Book');
  saveBtn.onclick = () => {
    saveBtn.disabled = true; saveBtn.innerHTML = '<span class="spin"></span>Saving...';
    const p = { id: b.id }; fields.forEach(([k]) => p[k] = $('mb_' + k).value.trim());
    api('adminUpdateBook', p).then(r => { toast(r.message || '', r.success ? 'ok' : 'err'); if (r.success) { try { localStorage.removeItem(ADMIN_DRAFT_KEY); } catch(e){} closeModal(); loadBooks(); } })
      .finally(() => { saveBtn.disabled = false; saveBtn.textContent = 'Save Book'; });
  };
  openModal('Edit Book #' + b.id, body, [cancelBtn(), saveBtn]);
}

function deleteBookModal(b) {
  const body = el('div');
  body.appendChild(el('div', 'warn', 'Delete "' + b.book_title + '" (ID #' + b.id + ')? Its Drive image will also be removed.'));
  const delBtn = el('button', 'btn btn-danger', 'Delete Book');
  delBtn.onclick = () => {
    delBtn.disabled = true; delBtn.innerHTML = '<span class="spin"></span>Deleting...';
    api('adminDeleteBook', { id: b.id }).then(r => {
      toast(r.message || '', r.success ? 'ok' : 'err');
      if (r.success) { closeModal(); loadBooks(); }
    });
  };
  openModal('Delete Book', body, [cancelBtn(), delBtn]);
}

/* ---------------- CUSTOM DROPDOWN OPTIONS (Publication / Category) ---------------- */
async function loadCustomOptions() {
  try {
    const r = await api('adminListCatalogOptions');
    if (r && r.success) {
      customOptions = r.options || [];
      drawCustomOptions('publication', 'customPubsWrap');
      drawCustomOptions('category', 'customCatsWrap');
    }
  } catch (e) {}
}

function drawCustomOptions(type, wrapId) {
  const wrap = $(wrapId);
  if (!wrap) return;
  const items = customOptions.filter(o => o.type === type);
  wrap.innerHTML = '';
  if (!items.length) return;
  wrap.appendChild(el('div', 'section-sub', 'Admin-Added Dropdown Options (' + items.length + ')'));
  const chips = el('div', 'chips-wrap');
  items.forEach(o => {
    const chip = el('div', 'opt-chip');
    const tag = el('span', 'lang-tag', o.language);
    const txt = el('span', '', o.name);
    const del = el('button', '', '×');
    del.title = 'Remove from seller dropdown';
    del.onclick = () => deleteCatalogOption(o.id, o.name);
    chip.append(tag, txt, del);
    chips.appendChild(chip);
  });
  wrap.appendChild(chips);
}

async function addCatalogOption(type) {
  const isPub = type === 'publication';
  const lang = $(isPub ? 'newPubLang' : 'newCatLang').value;
  const inp = $(isPub ? 'newPubName' : 'newCatName');
  const btn = $(isPub ? 'btnAddPub' : 'btnAddCat');
  const name = inp.value.trim();
  if (!name) return toast('Please enter a ' + type + ' name.', 'err');

  // Strict language validation
  if (lang === 'Bengali' && (LAT_RE.test(name) || !BN_RE.test(name))) {
    return toast('Language is Bengali: please write in Bengali only (বাংলায় লিখুন).', 'err');
  }
  if (lang === 'English' && BN_RE.test(name)) {
    return toast('Language is English: please write in English only.', 'err');
  }

  btn.disabled = true;
  try {
    const r = await api('adminAddCatalogOption', { type, language: lang, name });
    toast(r.message || (r.success ? 'Added!' : 'Failed.'), r.success ? 'ok' : 'err');
    if (r.success) {
      inp.value = '';
      await loadCustomOptions();
    }
  } catch (e) {
    toast('Error adding ' + type + '.', 'err');
  } finally {
    btn.disabled = false;
  }
}

async function deleteCatalogOption(id, name) {
  const r = await api('adminDeleteCatalogOption', { id });
  toast(r.message || (r.success ? 'Removed "' + name + '"' : 'Failed.'), r.success ? 'ok' : 'err');
  if (r.success) loadCustomOptions();
}

/* ---------------- PUBLICATIONS ---------------- */
function loadPubs() {
  $('listPubs').innerHTML = '<div class="empty">Loading publications...</div>';
  loadCustomOptions();
  return api('adminListPublications').then(r => {
    if (!r.success) return toast(r.message || 'Error', 'err');
    pubs = r.publications || [];
    $('statPubs').textContent = pubs.length;
    drawPubs();
  });
}

function drawPubs() {
  const q = $('qPubs').value.trim().toLowerCase();
  const list = pubs.filter(p => !q || p.name.toLowerCase().includes(q));
  const box = $('listPubs'); box.innerHTML = '';
  if (!list.length) return box.appendChild(el('div', 'empty', 'No publications found in books.'));
  list.forEach(p => {
    const c = el('div', 'card');
    const h = el('h3'); h.append(el('span', '', p.name), el('span', 'pill', p.count + ' book(s)'));
    c.append(h);
    const act = el('div', 'actions');
    const b0 = el('button', 'btn btn-primary', 'Show Books');
    b0.onclick = () => showFilteredBooksModal('Books by Publication: ' + p.name, b => String(b.publishers || '').trim() === p.name, { query: safeAdminBookQuery(p.name) });
    const b1 = el('button', 'btn btn-ghost', 'Rename');
    b1.onclick = () => renameGroupModal('Publication', p.name, 'adminRenamePublication', () => { loadPubs(); loadBooks(); });
    const b2 = el('button', 'btn btn-danger', 'Delete All');
    b2.onclick = () => deleteGroupModal('Publication', p.name, p.count, 'adminDeletePublication', () => { loadPubs(); loadBooks(); loadSellers(); });
    act.append(b0, b1, b2); c.appendChild(act); box.appendChild(c);
  });
}

/* ---------------- CATEGORIES ---------------- */
function loadCats() {
  $('listCats').innerHTML = '<div class="empty">Loading categories...</div>';
  loadCustomOptions();
  return api('adminListCategories').then(r => {
    if (!r.success) return toast(r.message || 'Error', 'err');
    cats = r.categories || [];
    $('statCats').textContent = cats.length;
    syncBookCategoryFilter();
    drawCats();
  });
}

function drawCats() {
  const q = $('qCats').value.trim().toLowerCase();
  const list = cats.filter(ct => !q || ct.name.toLowerCase().includes(q));
  const box = $('listCats'); box.innerHTML = '';
  if (!list.length) return box.appendChild(el('div', 'empty', 'No categories found in books.'));
  list.forEach(ct => {
    const c = el('div', 'card');
    const h = el('h3'); h.append(el('span', '', ct.name), el('span', 'pill', ct.count + ' book(s)'));
    c.append(h);
    const act = el('div', 'actions');
    const b0 = el('button', 'btn btn-primary', 'Show Books');
    b0.onclick = () => showFilteredBooksModal('Books in Category: ' + ct.name, b => String(b.category || '').trim() === ct.name, { category: ct.name });
    const b1 = el('button', 'btn btn-ghost', 'Rename');
    b1.onclick = () => renameGroupModal('Category', ct.name, 'adminRenameCategory', () => { loadCats(); loadBooks(); });
    const b2 = el('button', 'btn btn-danger', 'Delete All');
    b2.onclick = () => deleteGroupModal('Category', ct.name, ct.count, 'adminDeleteCategory', () => { loadCats(); loadBooks(); loadSellers(); });
    act.append(b0, b1, b2); c.appendChild(act); box.appendChild(c);
  });
}

/* ---------------- AUTHORS ---------------- */
function loadAuthors() {
  $('listAuthors').innerHTML = '<div class="empty">Loading authors...</div>';
  return api('adminListAuthors').then(r => {
    if (!r.success) return toast(r.message || 'Error', 'err');
    authors = r.authors || [];
    $('statAuthors').textContent = authors.length;
    drawAuthors();
  });
}

function drawAuthors() {
  const q = $('qAuthors').value.trim().toLowerCase();
  const list = authors.filter(a => !q || a.name.toLowerCase().includes(q));
  const box = $('listAuthors'); box.innerHTML = '';
  if (!list.length) return box.appendChild(el('div', 'empty', 'No authors found.'));
  list.forEach(a => {
    const c = el('div', 'card');
    const h = el('h3'); h.append(el('span', '', a.name), el('span', 'pill', a.count + ' book(s)'));
    c.append(h);
    const act = el('div', 'actions');
    const b0 = el('button', 'btn btn-primary', 'Show Books');
    b0.onclick = () => showFilteredBooksModal('Books by Author: ' + a.name, b => String(b.author || '').trim() === a.name, { query: safeAdminBookQuery(a.name) });
    const b1 = el('button', 'btn btn-ghost', 'Rename');
    b1.onclick = () => renameGroupModal('Author', a.name, 'adminRenameAuthor', () => { loadAuthors(); loadBooks(); });
    const b2 = el('button', 'btn btn-danger', 'Delete All');
    b2.onclick = () => deleteGroupModal('Author', a.name, a.count, 'adminDeleteAuthor', () => { loadAuthors(); loadBooks(); loadSellers(); });
    act.append(b0, b1, b2); c.appendChild(act); box.appendChild(c);
  });
}

function renameGroupModal(label, oldName, action, onDone) {
  const body = el('div');
  const f = el('div', 'field'); f.append(el('label', '', 'New ' + label + ' Name'));
  const inp = el('input'); inp.value = oldName; f.appendChild(inp); body.appendChild(f);
  const saveBtn = el('button', 'btn btn-primary', 'Rename Everywhere');
  saveBtn.onclick = () => {
    const newName = inp.value.trim();
    if (!newName) return;
    saveBtn.disabled = true; saveBtn.innerHTML = '<span class="spin"></span>Updating...';
    api(action, { oldName, newName }).then(r => { toast(r.message || '', r.success ? 'ok' : 'err'); if (r.success) { closeModal(); onDone(); } });
  };
  openModal('Rename ' + label, body, [cancelBtn(), saveBtn]);
}

function deleteGroupModal(label, name, count, action, onDone) {
  const body = el('div');
  const w = el('div', 'warn');
  w.append('Delete ', el('b', '', name), ' and ALL ', el('b', '', String(count)), ' book(s) under this ' + label.toLowerCase() + '?');
  body.appendChild(w);
  const delBtn = el('button', 'btn btn-danger', 'Delete ' + count + ' Book(s)');
  delBtn.onclick = () => {
    delBtn.disabled = true; delBtn.innerHTML = '<span class="spin"></span>Deleting...';
    api(action, { name }).then(r => { toast(r.message || '', r.success ? 'ok' : 'err'); if (r.success) { closeModal(); onDone(); } });
  };
  openModal('Delete ' + label, body, [cancelBtn(), delBtn]);
}

/* ---------------- REVIEWS (Supabase 25k+ paginated + Admin Delete) ---------------- */
const ADMIN_REVIEWS_PAGE_SIZE = 50;
let adminReviewsOffset = 0;
let adminReviewsTotal = 0;
let adminReviewsHasMore = false;
let adminReviewsSearchTimer = null;
let adminReviewsAbort = null;

function onAdminReviewsSearch() {
  clearTimeout(adminReviewsSearchTimer);
  adminReviewsSearchTimer = setTimeout(() => {
    adminReviewsOffset = 0;
    loadReviews();
  }, 200);
}

function onAdminReviewsFilterChange() {
  adminReviewsOffset = 0;
  loadReviews();
}

function clearAdminReviewFilters() {
  if ($('qReviews')) $('qReviews').value = '';
  if ($('qReviewsRating')) $('qReviewsRating').value = 'all';
  if ($('qReviewsSort')) $('qReviewsSort').value = 'newest';
  adminReviewsOffset = 0;
  loadReviews();
}

function ensureAdminReviewsPager() {
  let pager = $('adminReviewsPager');
  if (!pager) {
    pager = el('div');
    pager.id = 'adminReviewsPager';
    pager.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:12px;margin-top:16px;flex-wrap:wrap;';
    $('listReviews').insertAdjacentElement('afterend', pager);
  }
  return pager;
}

function renderAdminReviewsPager() {
  const pager = ensureAdminReviewsPager();
  pager.innerHTML = '';
  if (!adminReviewsHasMore && adminReviewsOffset === 0) return;

  const start = reviews.length === 0 ? 0 : adminReviewsOffset + 1;
  const end = adminReviewsOffset + reviews.length;
  const label = adminReviewsTotal !== null
    ? `Showing ${start.toLocaleString()}–${end.toLocaleString()} of ${adminReviewsTotal.toLocaleString()} reviews`
    : `Showing ${start.toLocaleString()}–${end.toLocaleString()}${adminReviewsHasMore ? '+' : ''} matching reviews`;
  const info = el('span', '', label);
  info.style.color = '#666';
  info.style.fontSize = '13px';

  const btns = el('div');
  btns.style.cssText = 'display:flex;gap:8px;';
  const prevBtn = el('button', 'btn btn-ghost', 'Previous');
  prevBtn.disabled = adminReviewsOffset <= 0;
  prevBtn.onclick = () => {
    adminReviewsOffset = Math.max(0, adminReviewsOffset - ADMIN_REVIEWS_PAGE_SIZE);
    loadReviews();
  };

  const nextBtn = el('button', 'btn btn-ghost', 'Next');
  nextBtn.disabled = !adminReviewsHasMore;
  nextBtn.onclick = () => {
    adminReviewsOffset += ADMIN_REVIEWS_PAGE_SIZE;
    loadReviews();
  };

  btns.append(prevBtn, nextBtn);
  pager.append(info, btns);
}

async function loadReviews() {
  if (adminReviewsAbort) adminReviewsAbort.abort();
  adminReviewsAbort = new AbortController();
  const signal = adminReviewsAbort.signal;

  $('listReviews').innerHTML = '<div class="empty">Loading reviews from Supabase...</div>';
  try {
    const q = ($('qReviews') ? $('qReviews').value : '').trim();
    const field = 'all';
    const rating = $('qReviewsRating') ? $('qReviewsRating').value : 'all';
    const sort = $('qReviewsSort') ? $('qReviewsSort').value : 'newest';
    const page = await api('adminListReviews', { limit: ADMIN_REVIEWS_PAGE_SIZE, offset: adminReviewsOffset, query: q, field, rating, sort });
    if (!page || !page.success) throw new Error((page && page.message) || 'Failed to load reviews');
    reviews = page.rows || [];
    adminReviewsTotal = page.total;
    adminReviewsHasMore = Boolean(page.hasMore);
    if (!q && rating === 'all' && adminReviewsTotal !== null) {
      $('statReviews').textContent = adminReviewsTotal.toLocaleString();
    }
    drawReviews();
    renderAdminReviewsPager();
  } catch (err) {
    if (err && err.name === 'AbortError') return;
    $('listReviews').innerHTML = '<div class="empty">Could not load reviews from Supabase.</div>';
    toast('Failed to fetch reviews.', 'err');
  }
}

function drawReviews() {
  const box = $('listReviews'); box.innerHTML = '';
  if (!reviews.length) return box.appendChild(el('div', 'empty', 'No reviews found.'));
  reviews.forEach(rv => {
    const c = el('div', 'card');
    const name = rv.name || 'Anonymous';
    const rating = Math.min(5, Math.max(1, parseInt(rv.rating, 10) || 5));
    const msg = rv.message || rv.comment || '';
    const ts = rv.timestamp || rv.time || '';
    const timeStr = ts ? (isNaN(Date.parse(ts)) ? String(ts) : new Date(ts).toLocaleString()) : '—';

    const h = el('h3');
    h.append(el('span', '', name), el('span', 'stars', '★'.repeat(rating) + '☆'.repeat(5 - rating)));
    c.append(h, el('div', 'msg', msg));
    if (rv.email) c.append(row('fa-envelope', rv.email));
    c.append(row('fa-clock', timeStr));

    const act = el('div', 'actions');
    const del = el('button', 'btn btn-danger', 'Delete Review');
    del.onclick = () => deleteReviewModal(rv);
    act.appendChild(del); c.appendChild(act); box.appendChild(c);
  });
}

function deleteReviewModal(rv) {
  const body = el('div');
  body.appendChild(el('div', 'warn', 'Delete review by "' + (rv.name || 'Anonymous') + '" from Supabase?'));
  const delBtn = el('button', 'btn btn-danger', 'Delete Review');
  delBtn.onclick = async () => {
    delBtn.disabled = true; delBtn.innerHTML = '<span class="spin"></span>Deleting...';
    try {
      const delRes = await api('adminDeleteReview', { id: rv.id });
      const ok = Boolean(delRes && delRes.success);
      if (!ok) {
        toast('Review not found in Supabase.', 'err');
      } else {
        reviews = reviews.filter(r => r.id !== rv.id);
        if (typeof adminReviewsTotal === 'number' && adminReviewsTotal > 0) {
          adminReviewsTotal -= 1;
          $('statReviews').textContent = adminReviewsTotal.toLocaleString();
        }
        drawReviews();
        renderAdminReviewsPager();
        toast('Review deleted from database.', 'ok');
        closeModal();
      }
    } catch (e) {
      toast('Could not delete review: ' + (e.message || e), 'err');
    } finally {
      delBtn.disabled = false; delBtn.textContent = 'Delete Review';
    }
  };
  openModal('Delete Review', body, [cancelBtn(), delBtn]);
}

/* ---------------- ORDER MESSAGE VERIFIER ---------------- */
if ($('orderTxtFile')) $('orderTxtFile').addEventListener('change', e => {
  const f = e.target.files[0]; if (!f) return;
  const rd = new FileReader();
  rd.onload = ev => { $('orderMsgInput').value = ev.target.result; };
  rd.readAsText(f);
});

function clearOrderVerifier() {
  if ($('orderMsgInput')) $('orderMsgInput').value = '';
  if ($('orderTxtFile')) $('orderTxtFile').value = '';
  if ($('orderMetaBar')) { $('orderMetaBar').innerHTML = ''; $('orderMetaBar').classList.add('hidden'); }
  if ($('orderResults')) $('orderResults').innerHTML = '';
  if ($('orderSellerWaBar')) { $('orderSellerWaBar').innerHTML = ''; $('orderSellerWaBar').classList.add('hidden'); }
}
if ($('orderMsgInput')) {
  $('orderMsgInput').addEventListener('input', () => {
    if (!$('orderMsgInput').value.trim()) clearOrderVerifier();
  });
}


/* ---------------- SERVICEABLE SELLER PIN CODES ---------------- */
async function loadPins() {
  if ($('listPins')) $('listPins').innerHTML = '<div class="empty">Loading serviceable PIN codes...</div>';
  try {
    const sbUrl = (typeof SUPABASE_URL !== 'undefined' && SUPABASE_URL) || window.SUPABASE_URL || 'https://bxivghromqjuzrsatisk.supabase.co';
    const sbKey = (typeof SUPABASE_ANON_KEY !== 'undefined' && SUPABASE_ANON_KEY) || window.SUPABASE_ANON_KEY || 'sb_publishable_dxdXuhBao3X1D5n9PO_gqA_5Jr-ycXm';
    const res = await fetch(sbUrl + '/rest/v1/seller_serviceable_pincodes?select=id,pincode,city,area&order=pincode.asc&limit=1000', {
      headers: { 'apikey': sbKey },
      cache: 'no-store'
    });
    if (res.ok) {
      const rows = await res.json();
      if (Array.isArray(rows)) {
        sellerPins = rows;
        if ($('statPins')) $('statPins').textContent = sellerPins.length;
        drawPins();
        return;
      }
    }
  } catch (e) {}
  return api('adminListSellerPins').then(r => {
    if (!r.success) return toast(r.message || 'Could not load PIN codes. Run supabase_seller_pincodes.sql first.', 'err');
    sellerPins = r.pins || [];
    if ($('statPins')) $('statPins').textContent = sellerPins.length;
    drawPins();
  });
}

function drawPins() {
  const box = $('listPins'); box.innerHTML = '';
  const q = ($('qPins')?.value || '').trim().toLowerCase();
  const list = sellerPins.filter(p => !q || [p.pincode, p.city, p.area].some(v => String(v || '').toLowerCase().includes(q)));
  if (!list.length) return box.appendChild(el('div', 'empty', 'No PIN codes found.'));
  list.forEach(p => {
    const c = el('div', 'card');
    const h = el('h3');
    h.append(el('span', '', p.pincode), el('span', 'pill', p.city));
    c.append(h);
    if (p.area) c.append(row('fa-location-dot', 'Area: ' + p.area));
    const a = el('div', 'card-actions');
    const b1 = el('button', 'btn btn-ghost', 'Edit'); b1.onclick = () => editPinModal(p);
    const b2 = el('button', 'btn btn-danger', 'Delete'); b2.onclick = () => deletePinModal(p);
    a.append(b1, b2); c.append(a); box.append(c);
  });
}


function clearAdminPinField(id) {
  const inp = $(id);
  if (!inp) return;
  inp.value = '';
  syncClearBtn(inp);
  if (id === 'newPinCode') {
    if ($('newPinCity')) { $('newPinCity').value = ''; syncClearBtn($('newPinCity')); }
    if ($('newPinArea')) { $('newPinArea').value = ''; syncClearBtn($('newPinArea')); }
  }
  inp.focus();
}

async function fetchIndiaPostDetailsAdmin(pin) {
  const clean = String(pin || '').replace(/\D/g, '').trim();
  if (clean.length !== 6) return null;
  try {
    const resp = await fetch('https://api.postalpincode.in/pincode/' + encodeURIComponent(clean));
    const data = await resp.json();
    const entry = Array.isArray(data) ? data[0] : null;
    if (!entry || entry.Status !== 'Success' || !Array.isArray(entry.PostOffice) || !entry.PostOffice.length) return null;
    const list = entry.PostOffice;
    const existing = sellerPins.find(p => String(p.pincode) === clean);
    // Prefer Delivery Sub/Head Post Office (main hub for the PIN, e.g. Sodepur for 700110, Madhyamgram for 700130)
    const deliverySO = list.filter(p => /Head Post Office|Sub Post Office/i.test(p.BranchType || '') && /^Delivery$/i.test(String(p.DeliveryStatus || '').trim()));
    const mainPo = (existing && list.find(p => String(p.Name || '').toLowerCase().includes(existing.city.toLowerCase())))
      || deliverySO[0]
      || list.find(p => /Head Post Office/i.test(p.BranchType || ''))
      || list.find(p => /Sub Post Office/i.test(p.BranchType || ''))
      || list[0];
    const cleanName = String(mainPo.Name || '').replace(/\s*(?:S\.?O\.?|H\.?O\.?|B\.?O\.?|Bazar|Cantonment|R\.?S\.?)\s*$/i, '').trim() || String(mainPo.Name || '').trim();
    const city = (existing && existing.city) || cleanName || mainPo.District || '';
    const subNames = [...new Set(list.map(p => String(p.Name || '').trim()).filter(Boolean))].slice(0, 3).join(' / ');
    const area = [subNames || mainPo.Name, mainPo.District, mainPo.State].filter(Boolean).join(', ');
    return { city, area };
  } catch (e) { return null; }
}

let _adminPinLookupSeq = 0;
async function onAdminNewPinInput(rawVal) {
  const clean = String(rawVal || '').replace(/\D/g, '').trim();
  const cityEl = $('newPinCity'), areaEl = $('newPinArea');
  if (clean.length < 6) {
    _adminPinLookupSeq++;
    if (cityEl) { cityEl.value = ''; syncClearBtn(cityEl); }
    if (areaEl) { areaEl.value = ''; syncClearBtn(areaEl); }
    return;
  }
  const seq = ++_adminPinLookupSeq;
  if (cityEl) cityEl.placeholder = 'Fetching city...';
  if (areaEl) areaEl.placeholder = 'Fetching area...';
  const info = await fetchIndiaPostDetailsAdmin(clean);
  if (seq !== _adminPinLookupSeq) return;
  if (cityEl) cityEl.placeholder = 'City (e.g. Madhyamgram)';
  if (areaEl) areaEl.placeholder = 'Area / Landmark (optional, e.g. Sajirhat)';
  if (info) {
    if (cityEl) { cityEl.value = info.city; syncClearBtn(cityEl); }
    if (areaEl) { areaEl.value = info.area; syncClearBtn(areaEl); }
    toast('Auto-filled City & Area for ' + clean + ' (editable).', 'ok');
  } else {
    if (cityEl) { cityEl.value = ''; syncClearBtn(cityEl); }
    if (areaEl) { areaEl.value = ''; syncClearBtn(areaEl); }
    toast('PIN ' + clean + ' not found in India Post — you can type City & Area manually.', 'err');
  }
}

function addSellerPin() {
  const pincode = ($('newPinCode')?.value || '').trim();
  const city = ($('newPinCity')?.value || '').trim();
  const area = ($('newPinArea')?.value || '').trim();
  if (!/^\d{6}$/.test(pincode)) return toast('Enter a valid 6-digit PIN code.', 'err');
  if (city.length < 2) return toast('Enter a city name.', 'err');
  api('adminAddSellerPin', { pincode, city, area }).then(r => {
    toast(r.message || '', r.success ? 'ok' : 'err');
    if (r.success) {
      $('newPinCode').value = ''; $('newPinCity').value = ''; $('newPinArea').value = ''; syncClearBtn($('newPinCode')); syncClearBtn($('newPinCity')); syncClearBtn($('newPinArea'));
      loadPins();
    }
  });
}

function editPinModal(p) {
  const body = el('div');
  const makeField = (id, lbl, val, maxLen) => {
    const f = el('div', 'field');
    f.append(el('label', '', lbl));
    const inp = el('input');
    inp.id = id;
    inp.value = val || '';
    if (maxLen) { inp.maxLength = maxLen; inp.inputMode = 'numeric'; }
    f.appendChild(inp);
    body.appendChild(f);
    return inp;
  };
  const inpPin = makeField('mp_pin', 'PIN Code (6 digits)', p.pincode, 6);
  const inpCity = makeField('mp_city', 'City', p.city);
  const inpArea = makeField('mp_area', 'Area / Address', p.area || '');

  inpPin.oninput = async () => {
    const clean = inpPin.value.replace(/\D/g, '').trim();
    if (clean.length < 6) {
      inpCity.value = '';
      inpArea.value = '';
      return;
    }
    const info = await fetchIndiaPostDetailsAdmin(clean);
    if (info && inpPin.value.replace(/\D/g, '').trim() === clean) {
      inpCity.value = info.city;
      inpArea.value = info.area;
    }
  };

  const saveBtn = el('button', 'btn btn-primary', 'Save Changes');
  saveBtn.onclick = () => {
    const payload = { id: p.id, pincode: inpPin.value.trim(), city: inpCity.value.trim(), area: inpArea.value.trim() };
    if (!/^\d{6}$/.test(payload.pincode)) return toast('PIN code must be 6 digits.', 'err');
    if (payload.city.length < 2) return toast('City name is required.', 'err');
    saveBtn.disabled = true; saveBtn.innerHTML = '<span class="spin"></span>Saving...';
    api('adminUpdateSellerPin', payload).then(r => {
      toast(r.message || '', r.success ? 'ok' : 'err');
      if (r.success) { closeModal(); loadPins(); }
    }).finally(() => { saveBtn.disabled = false; saveBtn.textContent = 'Save Changes'; });
  };
  openModal('Edit PIN — ' + p.pincode, body, [cancelBtn(), saveBtn]);
}

function deletePinModal(p) {
  const body = el('div');
  const w = el('div', 'warn');
  w.append('Remove PIN ', el('b', '', p.pincode + ' (' + p.city + ')'), ' from serviceable seller areas?');
  body.appendChild(w);
  const delBtn = el('button', 'btn btn-danger', 'Delete PIN');
  delBtn.onclick = () => {
    delBtn.disabled = true; delBtn.innerHTML = '<span class="spin"></span>Deleting...';
    api('adminDeleteSellerPin', { id: p.id }).then(r => {
      toast(r.message || '', r.success ? 'ok' : 'err');
      if (r.success) { closeModal(); loadPins(); }
    }).finally(() => { delBtn.disabled = false; delBtn.textContent = 'Delete PIN'; });
  };
  openModal('Delete Serviceable PIN', body, [cancelBtn(), delBtn]);
}

function parseOrderMsg(raw) {
  const lines = raw.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const parsed = []; let cur = null;
  let subTotalSum = 0, hasSub = false;
  let delFeeSum = 0, hasDel = false;
  let totalBillSum = 0, hasBill = false;
  let discountSum = 0, hasDiscount = false, couponCode = '';
  let deliveryPin = '', pinPlace = '';
  const orderTimes = [];
  let orderCount = 0;
  const numOf = str => parseFloat(String(str || '').replace(/[^\d.]/g, '')) || 0;

  for (const line of lines) {
    if (/^(?:\d+\.\s*)?Book:/i.test(line)) {
      if (cur) parsed.push(cur);
      cur = { title: line.replace(/^(?:\d+\.\s*)?Book:\s*/i, '').trim(), author: '', publisher: '', shopName: '', shopOnly: '', sellerCode: '', qty: 1, msgPrice: 0 };
    } else if (cur && /^Author:/i.test(line)) cur.author = line.replace(/^Author:\s*/i, '').trim();
    else if (cur && /^Publisher:/i.test(line)) cur.publisher = line.replace(/^Publisher:\s*/i, '').trim();
    else if (cur && /^Shop:/i.test(line)) {
      const rawShop = line.replace(/^Shop:\s*/i, '').trim();
      cur.shopName = rawShop;
      const cm = rawShop.match(/\(([^()]+)\)\s*$/);
      cur.sellerCode = cm ? cm[1].trim() : '';
      cur.shopOnly = rawShop.replace(/\s*\([^()]+\)\s*$/, '').trim();
    } else if (cur && /Qty:/i.test(line) && /Price:/i.test(line)) {
      const qm = line.match(/Qty:\s*(\d+)/i), pm = line.match(/Price:\s*(?:INR|₹)?\s*([\d,.]+)/i);
      if (qm) cur.qty = parseInt(qm[1], 10);
      if (pm) cur.msgPrice = parseFloat(pm[1].replace(/,/g, ''));
    } else if (/^Subtotal:/i.test(line)) {
      subTotalSum += numOf(line.replace(/^Subtotal:\s*/i, ''));
      hasSub = true;
      orderCount++;
    } else if (/^Discount\b/i.test(line)) {
      const cm = line.match(/^Discount\s*\(([^)]+)\)/i);
      if (cm) couponCode = cm[1].trim();
      discountSum += numOf(line.replace(/^Discount[^:]*:\s*/i, ''));
      hasDiscount = true;
    } else if (/^Delivery PIN:/i.test(line)) {
      const rest = line.replace(/^Delivery PIN:\s*/i, '').trim();
      const pm = rest.match(/(\d{6})/);
      if (pm) deliveryPin = pm[1];
      const pl = rest.match(/\(([^)]+)\)/);
      if (pl) pinPlace = pl[1].trim();
    } else if (/^Delivery Fee:/i.test(line)) {
      delFeeSum += numOf(line.replace(/^Delivery Fee:\s*/i, ''));
      hasDel = true;
    } else if (/^Total Bill:/i.test(line)) {
      totalBillSum += numOf(line.replace(/^Total Bill:\s*/i, ''));
      hasBill = true;
    } else if (/^Order Time:/i.test(line)) {
      const ot = line.replace(/^Order Time:\s*/i, '').trim();
      if (ot) orderTimes.push(ot);
    }
  }
  if (cur) parsed.push(cur);
  const sum = {
    orderCount: Math.max(orderCount, parsed.length ? 1 : 0),
    subtotal: hasSub ? ('INR ' + subTotalSum.toFixed(2)) : '',
    deliveryFee: hasDel ? ('INR ' + delFeeSum.toFixed(2)) : '',
    totalBill: hasBill ? ('INR ' + totalBillSum.toFixed(2)) : '',
    discount: hasDiscount ? ('INR ' + discountSum.toFixed(2)) : '',
    couponCode,
    deliveryPin,
    pinPlace,
    orderTime: orderTimes.join(' | ')
  };
  return { books: parsed, sum };
}

function normVerify(s) {
  return String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
}

function copyOrderMsg() {
  const txt = $('orderMsgInput') ? $('orderMsgInput').value : '';
  if (!txt.trim()) return toast('Nothing to copy.', 'err');
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(txt).then(
      () => toast('Order message copied!', 'ok'),
      () => {
        $('orderMsgInput').select();
        document.execCommand('copy');
        toast('Order message copied!', 'ok');
      }
    );
  } else {
    $('orderMsgInput').select();
    document.execCommand('copy');
    toast('Order message copied!', 'ok');
  }
}

async function correctOrderMsg() {
  const raw = $('orderMsgInput') ? $('orderMsgInput').value.trim() : '';
  if (!raw) return toast('Paste an order message first.', 'err');
  const { books: parsed, sum: parsedSum } = parseOrderMsg(raw);
  if (!parsed.length) return toast('No "Book: ..." lines found in the message.', 'err');

  const btn = $('btnCorrectOrderMsg');
  if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spin"></span>Correcting...'; }
  try {
    const r = await api('adminVerifyOrderBooks', { books: parsed });
    if (!r || !r.success) return toast((r && r.message) || 'Could not fetch database values.', 'err');
    const matches = r.matches || [];
    const lines = raw.split(/\r?\n/);
    let itemIdx = -1;
    let sectionSub = 0;
    let lastDeliveryFee = 0;
    let lastDiscount = 0;
    let curPin = (parsedSum && parsedSum.deliveryPin) || '';
    let curPinPlace = (parsedSum && parsedSum.pinPlace) || '';

    const out = lines.map(line => {
      const trimmed = line.trim();
      const indentMatch = line.match(/^(\s*)/);
      const indent = indentMatch ? indentMatch[1] : '';

      if (/^(?:\d+\.\s*)?Book:/i.test(trimmed)) {
        itemIdx += 1;
        const m = matches[itemIdx];
        const req = parsed[itemIdx];
        if (m && m.found) {
          const dbPrice = (Number(m.newPrice) > 0 ? Number(m.newPrice) : Number(m.oldPrice)) || 0;
          sectionSub += dbPrice * (req ? req.qty : 1);
          const prefixMatch = trimmed.match(/^(\d+\.\s*)?Book:\s*/i);
          const numPrefix = (prefixMatch && prefixMatch[1]) ? prefixMatch[1] : '';
          return indent + numPrefix + 'Book: ' + (m.bookTitle || req.title);
        }
        if (req) sectionSub += (req.msgPrice || 0);
        return line;
      }

      const m = itemIdx >= 0 ? matches[itemIdx] : null;
      const req = itemIdx >= 0 ? parsed[itemIdx] : null;
      if (m && m.found) {
        if (/^Author:/i.test(trimmed) && m.author) return indent + 'Author: ' + m.author;
        if (/^Publisher:/i.test(trimmed) && m.publishers) return indent + 'Publisher: ' + m.publishers;
        if (/^Shop:/i.test(trimmed) && m.shopName) {
          return indent + 'Shop: ' + m.shopName + (m.sellerCode ? ' (' + m.sellerCode + ')' : '');
        }
        if (/Qty:/i.test(trimmed) && /Price:/i.test(trimmed)) {
          const qty = req ? req.qty : 1;
          const dbPrice = (Number(m.newPrice) > 0 ? Number(m.newPrice) : Number(m.oldPrice)) || 0;
          const expected = dbPrice * qty;
          return indent + 'Qty: ' + qty + ' | Price: INR ' + expected.toFixed(2);
        }
      }

      if (/^Subtotal:/i.test(trimmed)) {
        return indent + 'Subtotal: INR ' + sectionSub.toFixed(2);
      }
      if (/^Discount\b/i.test(trimmed)) {
        lastDiscount = parseFloat(trimmed.replace(/^Discount[^:]*:\s*/i, '').replace(/[^\d.]/g, '')) || 0;
        return line;
      }
      if (/^Delivery PIN:/i.test(trimmed)) {
        const rest = trimmed.replace(/^Delivery PIN:\s*/i, '').trim();
        const pm = rest.match(/(\d{6})/);
        if (pm) curPin = pm[1];
        const pl = rest.match(/\(([^)]+)\)/);
        if (pl) curPinPlace = pl[1].trim();
        return line;
      }
      if (/^Delivery Fee:/i.test(trimmed)) {
        if (curPin && window.ReadoraConfig && typeof ReadoraConfig.computeCourierSlab === 'function') {
          const placeParts = String(curPinPlace || '').split(',').map(s => s.trim()).filter(Boolean);
          const stateHint = placeParts.length ? placeParts[placeParts.length - 1] : '';
          const distHint = placeParts.length >= 2 ? placeParts[placeParts.length - 2] : curPinPlace;
          const slab = ReadoraConfig.computeCourierSlab(curPin, stateHint, distHint, sectionSub);
          lastDeliveryFee = Number(slab.deliveryFee || 0);
        } else if (sectionSub >= 599) {
          lastDeliveryFee = 0;
        } else {
          lastDeliveryFee = parseFloat(trimmed.replace(/^Delivery Fee:\s*/i, '').replace(/[^\d.]/g, '')) || 0;
        }
        return indent + 'Delivery Fee: INR ' + lastDeliveryFee.toFixed(2);
      }
      if (/^Total Bill:/i.test(trimmed)) {
        const total = Math.max(0, sectionSub + lastDeliveryFee - lastDiscount);
        sectionSub = 0;
        lastDeliveryFee = 0;
        lastDiscount = 0;
        return indent + 'Total Bill: INR ' + total.toFixed(2);
      }
      return line;
    });

    $('orderMsgInput').value = out.join('\n');
    toast('Order message corrected with database values!', 'ok');
    verifyOrderMsg();
  } catch (_) {
    toast('Network error while correcting order message.', 'err');
  } finally {
    if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fa-solid fa-wand-magic-sparkles"></i> Correct'; }
  }
}

function parseEbookOrderMsg(raw) {
  const lines = String(raw || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const res = { title: '', author: '', language: '', category: '', price: null, priceRaw: '', audience: '', pages: '' };
  let afterHeader = false;
  for (const line of lines) {
    if (/want to order this ebook/i.test(line)) {
      afterHeader = true;
      continue;
    }
    const mAuthor = line.match(/^author\s*:\s*(.+)$/i);
    if (mAuthor) { res.author = mAuthor[1].trim(); continue; }
    const mLang = line.match(/^language\s*:\s*(.+)$/i);
    if (mLang) { res.language = mLang[1].trim(); continue; }
    const mCat = line.match(/^category\s*:\s*(.+)$/i);
    if (mCat) { res.category = mCat[1].trim(); continue; }
    const mFor = line.match(/^(?:for|section|audience)\s*:\s*(.+)$/i);
    if (mFor) { res.audience = mFor[1].trim(); continue; }
    const mPages = line.match(/^pages?\s*:\s*(.+)$/i);
    if (mPages) { res.pages = mPages[1].trim(); continue; }
    const mPrice = line.match(/^price\s*:\s*(.+)$/i);
    if (mPrice) {
      res.priceRaw = mPrice[1].trim();
      const num = parseFloat(mPrice[1].replace(/[^\d.]/g, ''));
      if (Number.isFinite(num)) res.price = num;
      continue;
    }
    if (!res.title && (afterHeader || !/^hello\b/i.test(line))) {
      res.title = line.replace(/^\*+|\*+$/g, '').trim();
      afterHeader = false;
    }
  }
  return res;
}

async function verifyEbookOrderMsg(raw) {
  const req = parseEbookOrderMsg(raw);
  if (!req.title) {
    return toast('Could not find ebook title in the message.', 'err');
  }
  const btn = $('btnVerifyOrder');
  if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spin"></span>Checking Ebooks DB...'; }
  const box = $('orderResults');
  const waBar = $('orderSellerWaBar');
  if (waBar) { waBar.innerHTML = ''; waBar.classList.add('hidden'); }
  if (box) box.innerHTML = '';

  try {
    const r = await callAdminProxy('adminListEbooks');
    if (!r || !r.success) {
      return toast((r && r.message) || 'Could not fetch ebooks from database.', 'err');
    }
    const list = Array.isArray(r.ebooks) ? r.ebooks : [];
    ebooksList = list;
    if ($('statEbooks')) $('statEbooks').textContent = String(list.length);

    const targetNorm = normVerify(req.title);
    let eb = list.find(x => normVerify(x.title) === targetNorm);
    if (!eb && targetNorm) {
      eb = list.find(x => normVerify(x.title).includes(targetNorm) || targetNorm.includes(normVerify(x.title)));
    }

    const c = el('div', 'card');
    if (!eb) {
      const h = el('h3');
      h.append(el('span', '', req.title + ' (Ebook)'), el('span', 'pill pill-bad', 'NOT FOUND'));
      c.append(
        h,
        row('fa-triangle-exclamation', 'No matching ebook found in the ebooks database.'),
        row('fa-language', 'Message Language: ' + (req.language || '—') + ' • Category: ' + (req.category || '—')),
        row('fa-indian-rupee-sign', 'Message Price: ' + (req.price != null ? '₹' + req.price : (req.priceRaw || '—')))
      );
      if (box) box.append(c);
      return;
    }

    const dbTitle = String(eb.title || '').trim();
    const dbAuthor = String(eb.author || '').trim();
    const dbLang = String(eb.language || 'English').trim();
    const dbCat = String(eb.category || 'General').trim();
    const dbPrice = eb.price != null ? Number(eb.price) : 9;
    const dbAudience = eb.audience === 'Kids' ? 'Kids' : 'Adult';
    const dbPages = eb.pages != null ? Number(eb.pages) : null;
    const dbActive = eb.is_active !== false;

    const mismatches = [];
    if (normVerify(req.title) !== normVerify(dbTitle)) {
      mismatches.push({ label: 'Ebook Title', msg: req.title, db: dbTitle });
    }
    if ((req.author || dbAuthor) && req.author && normVerify(req.author) !== normVerify(dbAuthor)) {
      mismatches.push({ label: 'Author', msg: req.author, db: dbAuthor || '(empty)' });
    }
    if (req.language && normVerify(req.language) !== normVerify(dbLang)) {
      mismatches.push({ label: 'Language', msg: req.language, db: dbLang });
    }
    if (req.category && normVerify(req.category) !== normVerify(dbCat)) {
      mismatches.push({ label: 'Category', msg: req.category, db: dbCat });
    }
    if (req.audience && normVerify(req.audience) !== normVerify(dbAudience)) {
      mismatches.push({ label: 'Section (Adult/Kids)', msg: req.audience, db: dbAudience });
    }
    if (req.pages) {
      const msgPages = parseInt(req.pages, 10);
      if (Number.isFinite(msgPages) && dbPages != null && msgPages !== dbPages) {
        mismatches.push({ label: 'Pages', msg: String(msgPages), db: String(dbPages) });
      }
    }
    if (req.price != null && Math.abs(req.price - dbPrice) >= 0.01) {
      mismatches.push({ label: 'Price', msg: '₹' + req.price, db: '₹' + dbPrice });
    }
    if (!dbActive) {
      mismatches.push({ label: 'Status', msg: 'Requested Active', db: 'Hidden in Admin' });
    }

    const isClean = mismatches.length === 0;
    const h = el('h3');
    h.append(
      el('span', '', dbTitle + ' (Ebook)'),
      el('span', 'pill ' + (isClean ? '' : 'pill-bad'), isClean ? 'ALL MATCH' : (mismatches.length + ' MISMATCH' + (mismatches.length > 1 ? 'ES' : '')))
    );
    c.append(
      h,
      row('fa-database', 'Ebook DB ID #' + eb.id + ' • Status: ' + (dbActive ? 'Active' : 'Hidden') + ' • For: ' + dbAudience + (dbPages ? ' • ' + dbPages + ' pages' : '')),
      row('fa-language', 'Language: ' + dbLang + ' (Msg: ' + (req.language || '—') + ') • Category: ' + dbCat + ' (Msg: ' + (req.category || '—') + ')'),
      row('fa-feather', 'Author: ' + (dbAuthor || '—') + (req.author ? ' (Msg: ' + req.author + ')' : '')),
      row('fa-indian-rupee-sign', 'DB Price: ₹' + dbPrice + ' (Message: ' + (req.price != null ? '₹' + req.price : (req.priceRaw || '—')) + ')')
    );

    if (!isClean) {
      const alertBox = document.createElement('div');
      alertBox.style.cssText = 'margin-top:10px;padding:10px 12px;border-radius:10px;background:#fff1f2;border:1px solid #fecdd3;color:#9f1239;font-size:.86rem;line-height:1.5;';
      const titleEl = document.createElement('div');
      titleEl.style.fontWeight = '700';
      titleEl.textContent = 'Mismatch detected against Ebooks DB:';
      alertBox.appendChild(titleEl);
      mismatches.forEach(mm => {
        const line = document.createElement('div');
        line.textContent = `• ${mm.label}: Message "${mm.msg}" ≠ DB "${mm.db}"`;
        alertBox.appendChild(line);
      });
      c.appendChild(alertBox);
    }

    if (box) box.append(c);
  } catch (err) {
    toast(err.message || 'Network error while verifying ebook.', 'err');
  } finally {
    if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fa-solid fa-check-double"></i> Fetch &amp; Verify from Database'; }
  }
}

function verifyOrderMsg() {
  const raw = $('orderMsgInput').value.trim();
  if (!raw) return toast('Paste an order message or upload a .txt file first.', 'err');
  if (/want to order this ebook/i.test(raw) || (!/^\s*(?:[-•*\d.)]+\s*)?book\s*:/im.test(raw) && /language\s*:/i.test(raw) && /category\s*:/i.test(raw) && /price\s*:/i.test(raw))) {
    return verifyEbookOrderMsg(raw);
  }
  const { books: parsed, sum } = parseOrderMsg(raw);
  if (!parsed.length) return toast('No "Book: ..." lines found in the message.', 'err');

  const btn = $('btnVerifyOrder');
  btn.disabled = true; btn.innerHTML = '<span class="spin"></span>Checking Supabase...';
  api('adminVerifyOrderBooks', { books: parsed }).then(r => {
    if (!r.success) return toast(r.message || 'Verification failed.', 'err');

    let dbSubtotal = 0;
    let allItemsVerified = true;
    const sellerGroups = {};
    const box = $('orderResults'); box.innerHTML = '';
    const waBar = $('orderSellerWaBar');
    if (waBar) { waBar.innerHTML = ''; waBar.classList.add('hidden'); }

    (r.matches || []).forEach((m, idx) => {
      const req = parsed[idx];
      const c = el('div', 'card');
      if (!m || !m.found) {
        allItemsVerified = false;
        const h = el('h3'); h.append(el('span', '', req.title), el('span', 'pill pill-bad', 'NOT FOUND'));
        c.append(h, row('fa-triangle-exclamation', 'No matching book found in Supabase. Message may be edited or book removed.'));
      } else {
        const dbPrice = (Number(m.newPrice) > 0 ? Number(m.newPrice) : Number(m.oldPrice)) || 0;
        const expected = dbPrice * req.qty;
        dbSubtotal += expected;
        const sKey = String(m.sellerEmail || m.shopName || ('seller_' + idx)).trim().toLowerCase();
        c.dataset.sellerKey = sKey;
        if (!sellerGroups[sKey]) {
          sellerGroups[sKey] = {
            shopName: m.shopName || m.seller || 'Seller',
            sellerName: m.seller || '',
            sellerCode: m.sellerCode || '',
            phone: String(m.sellerPhone || '').replace(/\D/g, ''),
            rawPhone: String(m.sellerPhone || '').trim(),
            address: String(m.sellerAddress || '').trim(),
            items: []
          };
        }
        sellerGroups[sKey].items.push({
          title: m.bookTitle,
          author: m.author || '',
          publisher: m.publishers || '',
          condition: m.condition || 'New',
          qty: req.qty,
          unitPrice: dbPrice,
          lineTotal: expected
        });

        // Strict field-by-field verification against DB
        const mismatches = [];
        if (normVerify(req.title) !== normVerify(m.bookTitle)) {
          mismatches.push({ label: 'Book Name', msg: req.title || '—', db: m.bookTitle || '—' });
        }
        if ((req.author || m.author) && normVerify(req.author) !== normVerify(m.author)) {
          mismatches.push({ label: 'Author', msg: req.author || '(missing)', db: m.author || '—' });
        }
        if ((req.publisher || m.publishers) && normVerify(req.publisher) !== normVerify(m.publishers)) {
          mismatches.push({ label: 'Publisher', msg: req.publisher || '(missing)', db: m.publishers || '—' });
        }
        if ((req.shopOnly || m.shopName) && normVerify(req.shopOnly) !== normVerify(m.shopName)) {
          mismatches.push({ label: 'Shop', msg: req.shopOnly || '(missing)', db: m.shopName || '—' });
        }
        if ((req.sellerCode || m.sellerCode) && normVerify(req.sellerCode) !== normVerify(m.sellerCode)) {
          mismatches.push({ label: 'Seller Code', msg: req.sellerCode || '(missing)', db: m.sellerCode || '—' });
        }
        if (Math.abs(expected - req.msgPrice) >= 0.01) {
          mismatches.push({ label: 'Price', msg: '₹' + req.msgPrice, db: '₹' + expected + ' (₹' + dbPrice + ' × ' + req.qty + ')' });
        }

        const isClean = mismatches.length === 0;
        if (!isClean) allItemsVerified = false;

        const h = el('h3');
        h.append(
          el('span', '', m.bookTitle),
          el('span', 'pill ' + (isClean ? '' : 'pill-bad'), isClean ? 'ALL MATCH' : (mismatches.length + ' MISMATCH' + (mismatches.length > 1 ? 'ES' : '')))
        );
        c.append(h,
          row('fa-database', 'DB ID #' + m.bookId + ' (' + (m.sellerCode || '—') + ') • ' + m.condition + ' • ' + m.language),
          row('fa-feather', 'Author: ' + m.author + ' • Pub: ' + (m.publishers || '—')),
          row('fa-store', 'Shop: ' + (m.shopName || '—') + ' • Seller: ' + (m.seller || '—')),
          row('fa-phone', 'Phone: ' + (m.sellerPhone || '—') + ' • ' + m.sellerEmail),
          row('fa-indian-rupee-sign', 'DB Price: ₹' + dbPrice + ' × ' + req.qty + ' = ₹' + expected + ' (Message: ₹' + req.msgPrice + ')')
        );

        if (!isClean) {
          const alertBox = document.createElement('div');
          alertBox.style.cssText = 'margin-top:10px;padding:10px 12px;border-radius:10px;background:#fff1f2;border:1px solid #fecdd3;color:#9f1239;font-size:.86rem;line-height:1.5;';
          const titleEl = document.createElement('div');
          titleEl.style.fontWeight = '700';
          titleEl.textContent = 'Tampered / Mismatched Fields Detected:';
          alertBox.appendChild(titleEl);
          mismatches.forEach(mm => {
            const line = document.createElement('div');
            line.textContent = '• ' + mm.label + ' — Message: "' + mm.msg + '" vs DB: "' + mm.db + '"';
            alertBox.appendChild(line);
          });
          c.appendChild(alertBox);
        }
      }
      box.appendChild(c);
    });

    const msgSubNum = parseFloat(String(sum.subtotal || '').replace(/[^\d.]/g, '')) || 0;
    const msgDelNum = parseFloat(String(sum.deliveryFee || '').replace(/[^\d.]/g, '')) || 0;
    const msgBillNum = parseFloat(String(sum.totalBill || '').replace(/[^\d.]/g, '')) || 0;
    const msgDiscNum = parseFloat(String(sum.discount || '').replace(/[^\d.]/g, '')) || 0;

    let expectedDelFee = null;
    if (sum.deliveryPin && window.ReadoraConfig && typeof ReadoraConfig.computeCourierSlab === 'function') {
      const placeParts = String(sum.pinPlace || '').split(',').map(s => s.trim()).filter(Boolean);
      const stateHint = placeParts.length ? placeParts[placeParts.length - 1] : '';
      const distHint = placeParts.length >= 2 ? placeParts[placeParts.length - 2] : (sum.pinPlace || '');
      const slab = ReadoraConfig.computeCourierSlab(sum.deliveryPin, stateHint, distHint, dbSubtotal);
      expectedDelFee = Number(slab.deliveryFee || 0);
    } else if (dbSubtotal >= 599) {
      expectedDelFee = 0;
    }

    const subOk = !sum.subtotal || Math.abs(msgSubNum - dbSubtotal) < 0.01;
    const delOk = expectedDelFee !== null
      ? Math.abs(msgDelNum - expectedDelFee) < 0.01
      : true;
    const effectiveDel = expectedDelFee !== null ? expectedDelFee : msgDelNum;
    const expectedTotal = Math.max(0, dbSubtotal + effectiveDel - msgDiscNum);
    const billOk = !sum.totalBill || Math.abs(msgBillNum - expectedTotal) < 0.01;
    const overallOk = allItemsVerified && subOk && delOk && billOk;

    if (!subOk || !delOk || !billOk) {
      toast('Delivery fee / Total bill mismatch detected!', 'err');
    }

    const mismatchReasons = [];
    if (!allItemsVerified) mismatchReasons.push('book details');
    if (!subOk) mismatchReasons.push('subtotal');
    if (!delOk) mismatchReasons.push('delivery fee');
    if (!billOk) mismatchReasons.push('total bill');

    const bar = $('orderMetaBar'); bar.innerHTML = ''; bar.classList.remove('hidden');
    [
      ['Item No', parsed.length],
      ['Status', overallOk ? 'VERIFIED' : 'MISMATCH DETECTED'],
      ['Order Time', sum.orderTime || '—']
    ].forEach(([k, v]) => {
      const d = el('div');
      const strong = el('strong', '', String(v));
      if (k === 'Status') strong.style.color = overallOk ? '#15803d' : '#b91c1c';
      d.append(el('span', '', k), strong);
      if (k === 'Status' && !overallOk && mismatchReasons.length) {
        const sub = document.createElement('div');
        sub.style.cssText = 'font-size:11px;font-weight:600;color:#b91c1c;margin-top:2px;line-height:1.2;';
        const txt = mismatchReasons.length === 1
          ? mismatchReasons[0]
          : mismatchReasons.slice(0, -1).join(', ') + ' and ' + mismatchReasons[mismatchReasons.length - 1];
        sub.textContent = '(' + txt + ')';
        d.appendChild(sub);
      }
      bar.appendChild(d);
    });

    // 3-Column Authentication Verification Table (with Book 1, Book 2... buttons when multiple books)
    const perBookRows = (r.matches || []).map((m, idx) => {
      const req = parsed[idx] || {};
      const rows = [];
      if (!m || !m.found) {
        rows.push({ col: 'book_title', dbVal: 'NOT FOUND IN DB', msgVal: req.title || '—', ok: false });
        return { rows, allOk: false };
      }
      const dbPrice = (Number(m.newPrice) > 0 ? Number(m.newPrice) : Number(m.oldPrice)) || 0;
      const expected = dbPrice * (req.qty || 1);
      rows.push({ col: 'book_title', dbVal: m.bookTitle || '—', msgVal: req.title || '—', ok: normVerify(req.title) === normVerify(m.bookTitle) });
      if (req.author || m.author) {
        rows.push({ col: 'author', dbVal: m.author || '—', msgVal: req.author || '(missing)', ok: normVerify(req.author) === normVerify(m.author) });
      }
      if (req.publisher || m.publishers) {
        rows.push({ col: 'publishers', dbVal: m.publishers || '—', msgVal: req.publisher || '(missing)', ok: normVerify(req.publisher) === normVerify(m.publishers) });
      }
      if (req.shopOnly || m.shopName) {
        rows.push({ col: 'shop_name', dbVal: m.shopName || '—', msgVal: req.shopOnly || '(missing)', ok: normVerify(req.shopOnly) === normVerify(m.shopName) });
      }
      if (req.sellerCode || m.sellerCode) {
        rows.push({ col: 'seller_code', dbVal: m.sellerCode || '—', msgVal: req.sellerCode || '(missing)', ok: normVerify(req.sellerCode) === normVerify(m.sellerCode) });
      }
      rows.push({
        col: 'price (qty × rate)',
        dbVal: 'INR ' + expected.toFixed(2) + ' (' + (req.qty || 1) + ' × ' + dbPrice + ')',
        msgVal: 'INR ' + Number(req.msgPrice || 0).toFixed(2),
        ok: Math.abs(expected - (req.msgPrice || 0)) < 0.01
      });
      return { rows, allOk: rows.every(x => x.ok) };
    });

    const billingRows = [
      {
        col: 'subtotal',
        dbVal: 'INR ' + dbSubtotal.toFixed(2),
        msgVal: sum.subtotal || '—',
        ok: Boolean(sum.subtotal) && subOk
      },
      {
        col: 'delivery_fee' + (sum.deliveryPin ? ' (PIN ' + sum.deliveryPin + ')' : ''),
        dbVal: expectedDelFee !== null ? ('INR ' + expectedDelFee.toFixed(2)) : (sum.deliveryFee || '—'),
        msgVal: sum.deliveryFee || '—',
        ok: Boolean(sum.deliveryFee) && delOk
      }
    ];
    if (msgDiscNum > 0) {
      billingRows.push({
        col: 'discount' + (sum.couponCode ? ' (' + sum.couponCode + ')' : ''),
        dbVal: 'INR ' + msgDiscNum.toFixed(2),
        msgVal: sum.discount || ('INR ' + msgDiscNum.toFixed(2)),
        ok: true
      });
    }
    billingRows.push({
      col: 'total_bill',
      dbVal: 'INR ' + expectedTotal.toFixed(2),
      msgVal: sum.totalBill || '—',
      ok: Boolean(sum.totalBill) && billOk
    });

    const tableCard = el('div', 'card');
    tableCard.style.cssText = 'overflow-x:auto;padding:14px;';

    let activeBookIdx = Math.max(0, perBookRows.findIndex(b => !b.allOk));
    const btnBar = document.createElement('div');
    if (perBookRows.length > 1) {
      btnBar.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px;';
      tableCard.appendChild(btnBar);
    }

    const tbl = document.createElement('table');
    tbl.style.cssText = 'width:100%;border-collapse:collapse;font-size:.86rem;';
    const thead = document.createElement('thead');
    const htr = document.createElement('tr');
    htr.style.cssText = 'background:#f8fafc;border-bottom:2px solid #e2e8f0;text-align:left;';
    ['Database Column', 'DB Value', 'Msg Value'].forEach(txt => {
      const th = document.createElement('th');
      th.style.cssText = 'padding:9px 10px;color:#334155;font-weight:700;white-space:nowrap;';
      th.textContent = txt;
      htr.appendChild(th);
    });
    thead.appendChild(htr);
    tbl.appendChild(thead);

    const tbody = document.createElement('tbody');
    tbl.appendChild(tbody);
    tableCard.appendChild(tbl);

    const renderVerifyTable = () => {
      if (perBookRows.length > 1) {
        btnBar.innerHTML = '';
        perBookRows.forEach((bk, idx) => {
          const b = document.createElement('button');
          b.type = 'button';
          const isAct = idx === activeBookIdx;
          b.style.cssText = 'padding:7px 14px;border-radius:999px;font-size:.83rem;font-weight:700;cursor:pointer;transition:all .15s ease;border:2px solid '
            + (bk.allOk ? '#16a34a' : '#dc2626')
            + ';background:' + (isAct ? (bk.allOk ? '#16a34a' : '#dc2626') : (bk.allOk ? '#dcfce7' : '#fee2e2'))
            + ';color:' + (isAct ? '#ffffff' : (bk.allOk ? '#166534' : '#991b1b'))
            + (isAct ? ';box-shadow:0 0 0 3px ' + (bk.allOk ? 'rgba(22,163,74,.25)' : 'rgba(220,38,38,.28)') + ';transform:translateY(-1px)' : '') + ';';
          b.textContent = 'Book ' + (idx + 1) + (bk.allOk ? ' ✓' : ' ✗');
          b.addEventListener('click', () => {
            activeBookIdx = idx;
            renderVerifyTable();
          });
          btnBar.appendChild(b);
        });
      }

      tbody.innerHTML = '';
      const activeBook = perBookRows[activeBookIdx] ? perBookRows[activeBookIdx].rows : [];
      activeBook.concat(billingRows).forEach(vr => {
        const tr = document.createElement('tr');
        tr.style.cssText = 'border-bottom:1px solid #f1f5f9;';

        const tdCol = document.createElement('td');
        tdCol.style.cssText = 'padding:8px 10px;font-weight:600;color:#475569;font-family:monospace;font-size:.82rem;';
        tdCol.textContent = vr.col;

        const tdDb = document.createElement('td');
        tdDb.style.cssText = 'padding:8px 10px;color:#0f172a;font-weight:600;';
        tdDb.textContent = vr.dbVal;

        const tdMsg = document.createElement('td');
        tdMsg.style.cssText = 'padding:8px 10px;font-weight:700;color:' + (vr.ok ? '#15803d' : '#b91c1c') + ';';
        tdMsg.textContent = vr.msgVal;

        tr.append(tdCol, tdDb, tdMsg);
        tbody.appendChild(tr);
      });
    };
    renderVerifyTable();
    box.prepend(tableCard);

    // Add 1-click "Send to Seller on WhatsApp" button directly inside each verified book card
    if (waBar) { waBar.innerHTML = ''; waBar.classList.add('hidden'); }
    const cards = box.querySelectorAll('.card[data-seller-key]');
    cards.forEach(cardEl => {
      const g = sellerGroups[cardEl.dataset.sellerKey];
      if (!g) return;
      let waPhone = g.phone;
      if (waPhone.length === 10) waPhone = '91' + waPhone;
      const sellerTotal = g.items.reduce((s, it) => s + it.lineTotal, 0);
      const lines = [
        'Hello ' + g.shopName + (g.sellerCode ? ' (' + g.sellerCode + ')' : '') + ',',
        'New confirmed order on Readora! Please ready your order for pickup:',
        ''
      ];
      if (g.sellerName) lines.push('Seller Name: ' + g.sellerName);
      if (g.rawPhone) lines.push('Phone: ' + g.rawPhone);
      if (g.address) lines.push('Address: ' + g.address);
      if (g.sellerName || g.rawPhone || g.address) lines.push('');
      g.items.forEach((it, i) => {
        lines.push((i + 1) + '. Book: ' + it.title + ' (' + it.condition + ')');
        if (it.author) lines.push('   Author: ' + it.author);
        if (it.publisher) lines.push('   Publisher: ' + it.publisher);
        lines.push('   Qty: ' + it.qty + ' | Price: INR ' + it.lineTotal.toFixed(2));
      });
      lines.push('');
      lines.push('Your Books Total: INR ' + sellerTotal.toFixed(2));
      if (sum.orderTime) lines.push('Order Time: ' + sum.orderTime);
      lines.push('Please keep the book(s) packed and ready for pickup. Thank you! — Readora');

      const waWrap = document.createElement('div');
      waWrap.style.cssText = 'margin-top:12px;padding-top:10px;border-top:1px solid #eef2f6;';
      const btn = document.createElement('a');
      btn.className = 'btn';
      btn.style.cssText = 'width:100%;justify-content:center;background:#25D366;color:#fff;text-decoration:none;display:inline-flex;align-items:center;gap:8px;padding:9px 14px;border-radius:10px;font-weight:600;font-size:.88rem;';
      btn.classList.add('wa-send-btn');
      btn.style.flex = '1';
      waWrap.className = 'wa-btn-row';
      const tickCircle = el('span', 'wa-btn-tick-circle', '✓');
      tickCircle.title = 'WhatsApp message sent to ' + g.shopName;
      if (waPhone) {
        btn.href = 'https://wa.me/' + waPhone + '?text=' + encodeURIComponent(lines.join('\n'));
        btn.target = '_blank';
        btn.rel = 'noopener noreferrer';
        const bookCountTxt = g.items.length > 1 ? ' (' + g.items.length + ' books)' : '';
        btn.append(el('i', 'fa-brands fa-whatsapp'), document.createTextNode(' Send to ' + g.shopName + ' on WhatsApp' + bookCountTxt));
        btn.addEventListener('click', () => {
          const sKey = cardEl.dataset.sellerKey;
          box.querySelectorAll('.card[data-seller-key]').forEach(cEl => {
            if (cEl.dataset.sellerKey !== sKey) return;
            cEl.classList.add('wa-sent');
            const h3 = cEl.querySelector('h3');
            if (h3 && !h3.querySelector('.wa-sent-tick')) {
              const badge = el('span', 'wa-sent-tick', '✓ Sent');
              h3.appendChild(badge);
            }
            const b = cEl.querySelector('.wa-send-btn');
            if (b) {
              b.innerHTML = '<i class="fa-solid fa-check-double"></i> Sent to ' + mapEscHtml(g.shopName) + ' on WhatsApp' + mapEscHtml(bookCountTxt);
            }
          });
          toast('Marked ' + g.items.length + ' book' + (g.items.length > 1 ? 's' : '') + ' as sent to ' + g.shopName + '.', 'ok');
        });
      } else {
        btn.style.background = '#94a3b8';
        btn.href = 'javascript:void(0)';
        btn.textContent = 'Seller phone missing';
      }
      waWrap.appendChild(btn);
      waWrap.appendChild(tickCircle);
      cardEl.appendChild(waWrap);
    });
  }).finally(() => { btn.disabled = false; btn.innerHTML = '<i class="fa-solid fa-check-double"></i> Fetch & Verify from Database'; });
}

async function loadQRScanCount() {
  const elCount = $('qrScanCount');
  if (elCount) elCount.textContent = '…';
  try {
    const sbUrl = (typeof SUPABASE_URL !== 'undefined' && SUPABASE_URL) || window.SUPABASE_URL || 'https://bxivghromqjuzrsatisk.supabase.co';
    const sbKey = (typeof SUPABASE_ANON_KEY !== 'undefined' && SUPABASE_ANON_KEY) || window.SUPABASE_ANON_KEY || 'sb_publishable_dxdXuhBao3X1D5n9PO_gqA_5Jr-ycXm';
    const res = await fetch(sbUrl + '/rest/v1/rpc/get_qr_scan_count', {
      method: 'POST',
      headers: {
        'apikey': sbKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ p_source: 'qr' })
    });
    const count = await res.json();
    if (elCount) elCount.textContent = (Number(count) || 0).toLocaleString();
  } catch (err) {
    if (elCount) elCount.textContent = '0';
  }
}

// Load all dashboard counts and sections in parallel on startup
Promise.allSettled([
  loadSellers(),
  loadBooks(),
  loadPubs(),
  loadCats(),
  loadAuthors(),
  loadReviews(),
  loadPins(),
  loadQRScanCount(),
  loadOffers(),
  loadCoupons(),
  loadDeletionRequests(),
  loadEbooks()
]);

/* ================= PICKUP ROUTE MAP (START 700127) ================= */
function mapEscHtml(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
const ROUTE_START_PIN = '700127';
const ROUTE_HUB_LINK = 'https://maps.app.goo.gl/QjH3RQfwMvXThrRFA';
const ROUTE_START_HUB = (function() {
  const def = {
    pin: '700127',
    label: 'My Hub',
    link: ROUTE_HUB_LINK,
    lat: 22.7073,
    lng: 88.4636
  };
  try {
    const saved = JSON.parse(localStorage.getItem('readora_custom_hub_v1') || 'null');
    if (saved && typeof saved.lat === 'number' && typeof saved.lng === 'number') {
      return { ...def, lat: saved.lat, lng: saved.lng };
    }
  } catch {}
  return def;
})();

// Built-in coordinates for West Bengal / Kolkata / Madhyamgram corridor PINs (instant lookup)
const WB_PIN_COORDS = {
  '700001':[22.5726,88.3522],'700002':[22.6203,88.3746],'700003':[22.6054,88.3688],
  '700004':[22.6009,88.3733],'700005':[22.5964,88.3665],'700006':[22.5877,88.3679],
  '700007':[22.5821,88.3565],'700008':[22.4955,88.3088],'700009':[22.5784,88.3694],
  '700010':[22.5673,88.3879],'700011':[22.5865,88.3827],'700012':[22.5707,88.3627],
  '700013':[22.5629,88.3547],'700014':[22.5567,88.3696],'700015':[22.5594,88.3849],
  '700016':[22.5519,88.3551],'700028':[22.6247,88.4148],'700030':[22.6177,88.3935],
  '700035':[22.6331,88.3752],'700036':[22.6448,88.3775],'700037':[22.6121,88.3847],
  '700049':[22.6584,88.4152],'700050':[22.6231,88.3765],'700051':[22.6656,88.4193],
  '700054':[22.5806,88.3919],'700055':[22.6056,88.4042],'700056':[22.6626,88.3834],
  '700057':[22.6623,88.3688],'700058':[22.6716,88.3827],'700059':[22.6132,88.4316],
  '700064':[22.5892,88.4096],'700065':[22.6352,88.4163],'700067':[22.5960,88.3887],
  '700073':[22.5754,88.3645],'700074':[22.6285,88.4071],'700079':[22.6416,88.4274],
  '700080':[22.6368,88.4055],'700081':[22.6499,88.4368],'700083':[22.6728,88.3988],
  '700089':[22.6022,88.4119],'700090':[22.6476,88.3879],'700091':[22.5769,88.4267],
  '700097':[22.5777,88.4148],'700098':[22.5675,88.4126],'700101':[22.6003,88.4265],
  '700102':[22.5969,88.4312],'700105':[22.5735,88.4342],'700106':[22.5697,88.4214],
  '700108':[22.6512,88.3746],'700109':[22.6814,88.3804],'700110':[22.6978,88.3897],
  '700111':[22.7072,88.3853],'700112':[22.7145,88.3894],'700113':[22.7031,88.3747],
  '700114':[22.6989,88.3782],'700115':[22.7204,88.3765],'700116':[22.7279,88.3792],
  '700117':[22.7243,88.3712],'700118':[22.7327,88.3896],'700119':[22.7392,88.3755],
  '700120':[22.7642,88.3704],'700121':[22.7521,88.3879],'700122':[22.7712,88.3688],
  '700123':[22.7798,88.3731],'700124':[22.7229,88.4813],'700125':[22.7044,88.4841],
  '700126':[22.7254,88.4638],'700127':[22.7073,88.4636],'700128':[22.6955,88.4502],
  '700129':[22.6917,88.4488],'700130':[22.6928,88.4664],'700131':[22.6717,88.4377],
  '700132':[22.6789,88.4543],'700133':[22.6894,88.4809],'700134':[22.6621,88.4422],
  '700135':[22.5877,88.4775],'700136':[22.6214,88.4519],'700156':[22.5835,88.4694],
  '700157':[22.6177,88.4628],'743222':[22.7664,88.5326],'743223':[22.7429,88.5105],
  '743248':[22.7745,88.5453],'743263':[22.8398,88.6552],'743268':[22.8434,88.6285],
  '743271':[22.8529,88.6691],'743272':[22.8109,88.5877]
};

let _pickupMap = null;
let _pickupLayerGroup = null;
let _pickupStopMarkers = [];
let _pickupStopsData = [];
let _mapSearchMarker = null;
let _myLocWatchId = null;
let _myLocMarker = null;
let _myLocCircle = null;
let _myLocCoords = null;
let _myLiveDirLine = null;
let _routePolyline = null;
let _activeOrigin = null; // Starts as ROUTE_START_HUB; updates to each newly ticked stop (or live GPS)

function initPickupMap() {
  const elMap = $('pickupMapCanvas');
  if (!elMap || typeof L === 'undefined') return;
  if (!_pickupMap) {
    _pickupMap = L.map('pickupMapCanvas', { zoomControl: false, attributionControl: false }).setView([ROUTE_START_HUB.lat, ROUTE_START_HUB.lng], 12);
    const gmapRoad = L.tileLayer('https://mt{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}', {
      subdomains: ['0', '1', '2', '3'],
      maxZoom: 20,
      attribution: '&copy; Google Maps'
    });
    const gmapHybrid = L.tileLayer('https://mt{s}.google.com/vt/lyrs=y&x={x}&y={y}&z={z}', {
      subdomains: ['0', '1', '2', '3'],
      maxZoom: 20,
      attribution: '&copy; Google Maps'
    });
    const gmapSat = L.tileLayer('https://mt{s}.google.com/vt/lyrs=s&x={x}&y={y}&z={z}', {
      subdomains: ['0', '1', '2', '3'],
      maxZoom: 20,
      attribution: '&copy; Google Maps'
    });
    const esriStreet = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 19,
      attribution: 'Tiles &copy; Esri'
    });
    gmapRoad.addTo(_pickupMap);
    L.control.layers({
      'Google Maps': gmapRoad,
      'Google Hybrid': gmapHybrid,
      'Google Satellite': gmapSat,
      'Esri Road': esriStreet
    }, null, { position: 'topright' }).addTo(_pickupMap);
    _pickupLayerGroup = L.layerGroup().addTo(_pickupMap);
    addStartHubMarker();
  }
  setTimeout(() => { if (_pickupMap) _pickupMap.invalidateSize(); }, 120);
}

function makePinIcon(label, mode) {
  // mode: 'hub' | 'pending' (red) | 'done' (green) | 'search'
  let cls = 'route-pin-badge';
  let size = [34, 34];
  let anchor = [17, 34];
  if (mode === 'hub') { cls += ' start-hub'; size = [38, 38]; anchor = [19, 38]; }
  else if (mode === 'done') { cls += ' pin-done'; }
  else if (mode === 'search') { cls += ' search-pin'; size = [36, 36]; anchor = [18, 36]; }
  return L.divIcon({
    className: '',
    html: '<div class="' + cls + '"><span>' + mapEscHtml(String(label)) + '</span></div>',
    iconSize: size,
    iconAnchor: anchor,
    popupAnchor: [0, -34]
  });
}

function setLiveGpsAsHub() {
  if (!navigator.geolocation) return toast('GPS not supported on this browser.', 'err');
  navigator.geolocation.getCurrentPosition(
    pos => {
      ROUTE_START_HUB.lat = pos.coords.latitude;
      ROUTE_START_HUB.lng = pos.coords.longitude;
      try { localStorage.setItem('readora_custom_hub_v1', JSON.stringify({ lat: ROUTE_START_HUB.lat, lng: ROUTE_START_HUB.lng })); } catch {}
      toast('Hub updated to your exact live GPS location!', 'ok');
      if (_pickupStopsData.length) {
        recalcRemainingFromActiveOrigin(false);
      } else if (_pickupLayerGroup) {
        _pickupLayerGroup.clearLayers();
        addStartHubMarker();
        if (_pickupMap) _pickupMap.setView([ROUTE_START_HUB.lat, ROUTE_START_HUB.lng], 15, { animate: true });
      }
    },
    () => toast('Allow location permission to update Hub to your live GPS.', 'err'),
    { enableHighAccuracy: true, timeout: 12000 }
  );
}

function addStartHubMarker() {
  if (!_pickupLayerGroup) return;
  const m = L.marker([ROUTE_START_HUB.lat, ROUTE_START_HUB.lng], { icon: makePinIcon('HUB', 'hub') }).addTo(_pickupLayerGroup);
  m.bindPopup(
    '<div class="map-popup-head"><span class="map-popup-step" style="background:#2563eb">MY HUB</span></div>' +
    '<div class="map-popup-title">Readora Pickup Hub</div>' +
    '<div class="map-popup-row"><i class="fa-solid fa-location-dot"></i><span>' + ROUTE_START_HUB.lat.toFixed(5) + ', ' + ROUTE_START_HUB.lng.toFixed(5) + '</span></div>' +
    '<div class="map-popup-actions">' +
      '<a class="map-popup-btn dir" href="' + mapEscHtml(ROUTE_HUB_LINK) + '" target="_blank" rel="noopener"><i class="fa-solid fa-map-location-dot"></i> Open Hub Link</a>' +
      '<a class="map-popup-btn call" href="javascript:void(0)" onclick="setLiveGpsAsHub()"><i class="fa-solid fa-location-crosshairs"></i> Lock Live GPS as Hub</a>' +
    '</div>'
  );
}

function toggleMapSearchBox() {
  const box = $('mapSearchBox');
  if (!box) return;
  box.classList.toggle('collapsed');
  if (!box.classList.contains('collapsed') && $('mapLiveSearchInput')) {
    $('mapLiveSearchInput').focus();
  }
}

function clearMapSearchPin() {
  if ($('mapLiveSearchInput')) $('mapLiveSearchInput').value = '';
  if ($('btnMapSearchClear')) $('btnMapSearchClear').style.display = 'none';
  if (_mapSearchMarker && _pickupMap) {
    _pickupMap.removeLayer(_mapSearchMarker);
    _mapSearchMarker = null;
  }
}

function extractLatLngFromInput(raw) {
  const s = decodeURIComponent(String(raw || '').trim());
  const patterns = [
    /@(-?\d+\.\d+),\s*(-?\d+\.\d+)/,
    /[?&](?:q|ll|destination|query)=(-?\d+\.\d+),\s*(-?\d+\.\d+)/i,
    /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/,
    /geo:\s*(-?\d+\.\d+),\s*(-?\d+\.\d+)/i,
    /^\s*(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)\s*$/
  ];
  for (const re of patterns) {
    const m = s.match(re);
    if (m) {
      const lat = parseFloat(m[1]), lng = parseFloat(m[2]);
      if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) return { lat, lng };
    }
  }
  return null;
}

function dropSearchMarker(lat, lng, label, originalLink) {
  initPickupMap();
  if (_mapSearchMarker && _pickupMap) _pickupMap.removeLayer(_mapSearchMarker);
  _mapSearchMarker = L.marker([lat, lng], { icon: makePinIcon('★', 'search') }).addTo(_pickupMap);
  const gUrl = originalLink && /^https?:\/\//i.test(originalLink)
    ? originalLink
    : ('https://www.google.com/maps?q=' + lat.toFixed(6) + ',' + lng.toFixed(6));
  _mapSearchMarker.bindPopup(
    '<div class="map-popup-head"><span class="map-popup-step" style="background:#7c3aed">LIVE LOCATION</span></div>' +
    '<div class="map-popup-title">' + mapEscHtml(label || 'Pinned Location') + '</div>' +
    '<div class="map-popup-row"><i class="fa-solid fa-location-crosshairs"></i><span>' + lat.toFixed(6) + ', ' + lng.toFixed(6) + '</span></div>' +
    '<div class="map-popup-actions"><a class="map-popup-btn call" href="' + mapEscHtml(gUrl) + '" target="_blank" rel="noopener"><i class="fa-solid fa-diamond-turn-right"></i> Open in Google Maps</a></div>'
  );
  _pickupMap.setView([lat, lng], 16, { animate: true });
  _mapSearchMarker.openPopup();
}

async function goToMapLiveLocation() {
  const raw = ($('mapLiveSearchInput') ? $('mapLiveSearchInput').value : '').trim();
  if (!raw) return toast('Paste a Google Maps live location link, coordinates, or PIN.', 'err');

  initPickupMap();

  // 1. Direct coordinates from Google Maps URL, geo: URI, or "lat, lng"
  const direct = extractLatLngFromInput(raw);
  if (direct) {
    dropSearchMarker(direct.lat, direct.lng, 'Exact Live Location', raw);
    toast('Moved to exact location.', 'ok');
    return;
  }

  // 2. Short Google Maps link (maps.app.goo.gl / goo.gl/maps) — browser CORS blocks resolving redirects, so open exact Google Maps location directly
  if (/^https?:\/\/(?:maps\.app\.goo\.gl|goo\.gl\/maps|g\.co\/maps)/i.test(raw)) {
    window.open(raw, '_blank', 'noopener');
    toast('Opening exact Google Maps link in a new tab (paste the full URL with coordinates to pin here).', 'ok');
    return;
  }

  // 3. 6-digit PIN code
  const pinOnly = raw.match(/^\d{6}$/);
  if (pinOnly) {
    const pt = await resolvePinCoords(pinOnly[0], '');
    if (pt) {
      dropSearchMarker(pt.lat, pt.lng, 'PIN ' + pinOnly[0], '');
      toast('Moved to PIN ' + pinOnly[0], 'ok');
      return;
    }
  }

  // 4. Address / place text search via Nominatim
  try {
    const res = await fetch('https://nominatim.openstreetmap.org/search?q=' + encodeURIComponent(raw) + '&format=json&limit=1', {
      headers: { 'Accept': 'application/json' }
    });
    const data = await res.json();
    if (Array.isArray(data) && data[0] && data[0].lat && data[0].lon) {
      dropSearchMarker(parseFloat(data[0].lat), parseFloat(data[0].lon), data[0].display_name || raw, '');
      toast('Location found on map.', 'ok');
      return;
    }
  } catch {}

  toast('Could not locate that link or address. Paste a Google Maps link with coordinates or a 6-digit PIN.', 'err');
}

function makeMyLocIcon(headingDeg) {
  const hasHeading = typeof headingDeg === 'number' && !isNaN(headingDeg);
  const arrow = hasHeading
    ? '<div class="my-loc-heading" style="transform:translateX(-50%) rotate(' + headingDeg.toFixed(0) + 'deg)"></div>'
    : '';
  return L.divIcon({
    className: '',
    html: '<div class="my-loc-dot"><div class="my-loc-pulse"></div>' + arrow + '<div class="my-loc-core"></div></div>',
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    popupAnchor: [0, -14]
  });
}

function toggleMyLiveLocation() {
  initPickupMap();
  const btn = $('btnMyLiveLoc');
  const lbl = $('myLiveLocLabel');
  if (!navigator.geolocation) {
    return toast('Live GPS is not supported by this browser.', 'err');
  }

  // If already tracking, stop tracking
  if (_myLocWatchId !== null) {
    navigator.geolocation.clearWatch(_myLocWatchId);
    _myLocWatchId = null;
    if (_myLocMarker && _pickupMap) { _pickupMap.removeLayer(_myLocMarker); _myLocMarker = null; }
    if (_myLocCircle && _pickupMap) { _pickupMap.removeLayer(_myLocCircle); _myLocCircle = null; }
    if (_myLiveDirLine && _pickupMap) { _pickupMap.removeLayer(_myLiveDirLine); _myLiveDirLine = null; }
    _myLocCoords = null;
    if (btn) btn.classList.remove('active');
    if (lbl) lbl.textContent = 'My Location';
    toast('Live location tracking stopped.', 'ok');
    return;
  }

  if (btn) btn.classList.add('active');
  if (lbl) lbl.textContent = 'Locating...';

  let centeredOnce = false;
  _myLocWatchId = navigator.geolocation.watchPosition(
    pos => {
      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;
      const acc = Math.min(pos.coords.accuracy || 30, 300);
      const heading = pos.coords.heading;
      _myLocCoords = { lat, lng, heading };

      if (!_myLocMarker) {
        _myLocMarker = L.marker([lat, lng], { icon: makeMyLocIcon(heading), zIndexOffset: 1000 }).addTo(_pickupMap);
      } else {
        _myLocMarker.setLatLng([lat, lng]);
        _myLocMarker.setIcon(makeMyLocIcon(heading));
      }
      _myLocMarker.bindPopup(
        '<div class="map-popup-head"><span class="map-popup-step" style="background:#2563eb">MY LIVE LOCATION</span></div>' +
        '<div class="map-popup-row"><i class="fa-solid fa-location-crosshairs"></i><span>' + lat.toFixed(6) + ', ' + lng.toFixed(6) + '</span></div>' +
        '<div class="map-popup-row"><i class="fa-solid fa-bullseye"></i><span>Accuracy: ~' + Math.round(pos.coords.accuracy || 0) + ' m</span></div>'
      );

      if (!_myLocCircle) {
        _myLocCircle = L.circle([lat, lng], { radius: acc, color: '#2563eb', fillColor: '#3b82f6', fillOpacity: 0.14, weight: 1.5 }).addTo(_pickupMap);
      } else {
        _myLocCircle.setLatLng([lat, lng]);
        _myLocCircle.setRadius(acc);
      }

      if (lbl) lbl.textContent = 'Live ON';
      if (!centeredOnce) {
        centeredOnce = true;
        _pickupMap.setView([lat, lng], 15, { animate: true });
        toast('Live GPS active! Blue dot shows your real-time location.', 'ok');
      }
    },
    err => {
      if (_myLocWatchId !== null) {
        navigator.geolocation.clearWatch(_myLocWatchId);
        _myLocWatchId = null;
      }
      if (btn) btn.classList.remove('active');
      if (lbl) lbl.textContent = 'My Location';
      const msg = err && err.code === 1
        ? 'Location permission denied. Allow GPS access in your browser.'
        : 'Could not get live GPS location.';
      toast(msg, 'err');
    },
    { enableHighAccuracy: true, maximumAge: 3000, timeout: 15000 }
  );
}

async function navigateToStopFromLive(idx) {
  const st = _pickupStopsData[idx];
  if (!st) return;
  const orig = getOriginForStop(idx);
  await drawShortPathToStop(idx);
  const destStr = st.lat.toFixed(6) + ',' + st.lng.toFixed(6);
  const origStr = orig.lat.toFixed(6) + ',' + orig.lng.toFixed(6);
  const gUrl = 'https://www.google.com/maps/dir/?api=1&travelmode=driving&origin=' +
    encodeURIComponent(origStr) + '&destination=' + encodeURIComponent(destStr);
  window.open(gUrl, '_blank', 'noopener');
}

function haversineKm(aLat, aLng, bLat, bLng) {
  const toRad = d => d * Math.PI / 180;
  const R = 6371;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

function readPinGeoCache() {
  try { return JSON.parse(localStorage.getItem('readora_pin_geo_v1') || '{}'); } catch { return {}; }
}
function savePinGeoCache(cache) {
  try { localStorage.setItem('readora_pin_geo_v1', JSON.stringify(cache)); } catch {}
}

async function resolvePinCoords(pin, city) {
  const cleanPin = String(pin || '').replace(/\D/g, '').slice(0, 6);
  if (cleanPin.length !== 6) return null;
  if (WB_PIN_COORDS[cleanPin]) return { lat: WB_PIN_COORDS[cleanPin][0], lng: WB_PIN_COORDS[cleanPin][1] };
  const cache = readPinGeoCache();
  if (cache[cleanPin]) return cache[cleanPin];

  try {
    const qUrl = 'https://nominatim.openstreetmap.org/search?postalcode=' + encodeURIComponent(cleanPin) + '&country=India&format=json&limit=1';
    const res = await fetch(qUrl, { headers: { 'Accept': 'application/json' } });
    const data = await res.json();
    if (Array.isArray(data) && data[0] && data[0].lat && data[0].lon) {
      const pt = { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon) };
      cache[cleanPin] = pt;
      savePinGeoCache(cache);
      return pt;
    }
  } catch {}

  if (city) {
    try {
      const qUrl2 = 'https://nominatim.openstreetmap.org/search?q=' + encodeURIComponent(city + ', West Bengal, India') + '&format=json&limit=1';
      const res2 = await fetch(qUrl2, { headers: { 'Accept': 'application/json' } });
      const data2 = await res2.json();
      if (Array.isArray(data2) && data2[0] && data2[0].lat && data2[0].lon) {
        const pt2 = { lat: parseFloat(data2[0].lat), lng: parseFloat(data2[0].lon) };
        cache[cleanPin] = pt2;
        savePinGeoCache(cache);
        return pt2;
      }
    } catch {}
  }
  return null;
}

// Fetch real OSRM road duration (sec) & distance (meters) matrix for [origin, ...stops]
async function fetchOsrmCostMatrix(points) {
  if (!points || points.length < 2 || points.length > 25) return null;
  try {
    const coords = points.map(p => p.lng.toFixed(6) + ',' + p.lat.toFixed(6)).join(';');
    const url = 'https://router.project-osrm.org/table/v1/driving/' + coords + '?annotations=duration,distance';
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = await res.json();
    if (data && data.code === 'Ok' && Array.isArray(data.durations) && Array.isArray(data.distances)) {
      return { durations: data.durations, distances: data.distances };
    }
  } catch {}
  return null;
}

// Optimize shortest open path based on LESS TIME + LESS TRAVEL (real OSRM road matrix, haversine fallback)
async function optimizeShortestOpenPath(origin, stops) {
  if (stops.length <= 1) {
    if (stops.length === 1) {
      const m = await fetchOsrmCostMatrix([origin, stops[0]]);
      if (m && m.distances[0][1] != null && m.durations[0][1] != null) {
        stops[0].legKm = m.distances[0][1] / 1000;
        stops[0].legMin = Math.max(1, Math.round(m.durations[0][1] / 60));
      } else {
        stops[0].legKm = haversineKm(origin.lat, origin.lng, stops[0].lat, stops[0].lng);
        stops[0].legMin = Math.max(2, Math.round(stops[0].legKm * 2.8));
      }
    }
    return stops.slice();
  }

  const pts = [origin, ...stops];
  const n = stops.length;
  const mat = await fetchOsrmCostMatrix(pts);

  // Combined cost(a, b) where a,b are indices in pts (0 = origin, 1..n = stops):
  // Balanced score: minutes + km (minimizes both travel time and travel distance)
  const legKm = (a, b) => {
    if (mat && mat.distances[a] && mat.distances[a][b] != null) return mat.distances[a][b] / 1000;
    return haversineKm(pts[a].lat, pts[a].lng, pts[b].lat, pts[b].lng);
  };
  const legMin = (a, b) => {
    if (mat && mat.durations[a] && mat.durations[a][b] != null) return Math.max(1, Math.round(mat.durations[a][b] / 60));
    return Math.max(2, Math.round(legKm(a, b) * 2.8));
  };
  const cost = (a, b) => {
    const km = legKm(a, b);
    const mins = (mat && mat.durations[a] && mat.durations[a][b] != null) ? (mat.durations[a][b] / 60) : (km * 2.8);
    return (mins * 0.55) + (km * 0.45);
  };

  let orderIdx = [];
  if (n <= 10) {
    // Exact Held-Karp DP minimizing combined time + travel distance from origin (index 0)
    const full = (1 << n) - 1;
    const dp = Array.from({ length: 1 << n }, () => new Float64Array(n).fill(Infinity));
    const parent = Array.from({ length: 1 << n }, () => new Int8Array(n).fill(-1));
    for (let i = 0; i < n; i++) dp[1 << i][i] = cost(0, i + 1);
    for (let mask = 1; mask <= full; mask++) {
      for (let u = 0; u < n; u++) {
        const curCost = dp[mask][u];
        if (curCost === Infinity) continue;
        for (let v = 0; v < n; v++) {
          if (mask & (1 << v)) continue;
          const nm = mask | (1 << v);
          const nc = curCost + cost(u + 1, v + 1);
          if (nc < dp[nm][v]) {
            dp[nm][v] = nc;
            parent[nm][v] = u;
          }
        }
      }
    }
    let last = 0, best = Infinity;
    for (let i = 0; i < n; i++) {
      if (dp[full][i] < best) { best = dp[full][i]; last = i; }
    }
    let mask = full, cur = last;
    while (cur !== -1) {
      orderIdx.push(cur);
      const prev = parent[mask][cur];
      mask ^= (1 << cur);
      cur = prev;
    }
    orderIdx.reverse();
  } else {
    // Nearest-Neighbor + 2-Opt refinement on combined time + distance cost
    const remaining = Array.from({ length: n }, (_, i) => i);
    let prevPtIdx = 0;
    while (remaining.length) {
      let bestPos = 0, bestC = Infinity;
      for (let i = 0; i < remaining.length; i++) {
        const c = cost(prevPtIdx, remaining[i] + 1);
        if (c < bestC) { bestC = c; bestPos = i; }
      }
      const chosen = remaining.splice(bestPos, 1)[0];
      orderIdx.push(chosen);
      prevPtIdx = chosen + 1;
    }
    const pathPts = [0, ...orderIdx.map(i => i + 1)];
    const totalCost = arr => {
      let t = 0;
      for (let i = 0; i < arr.length - 1; i++) t += cost(arr[i], arr[i + 1]);
      return t;
    };
    let improved = true, guard = 0;
    while (improved && guard < 120) {
      improved = false; guard++;
      const curBest = totalCost(pathPts);
      for (let i = 1; i < pathPts.length - 1; i++) {
        for (let j = i + 1; j < pathPts.length; j++) {
          const cand = pathPts.slice(0, i).concat(pathPts.slice(i, j + 1).reverse(), pathPts.slice(j + 1));
          if (totalCost(cand) + 1e-6 < curBest) {
            for (let k = 0; k < pathPts.length; k++) pathPts[k] = cand[k];
            improved = true; break;
          }
        }
        if (improved) break;
      }
    }
    orderIdx = pathPts.slice(1).map(pIdx => pIdx - 1);
  }

  // Attach exact road legKm & legMin for each stop in the chosen optimal sequence
  const result = [];
  let prevPt = 0;
  for (const idx of orderIdx) {
    const st = stops[idx];
    const ptIdx = idx + 1;
    st.legKm = legKm(prevPt, ptIdx);
    st.legMin = legMin(prevPt, ptIdx);
    result.push(st);
    prevPt = ptIdx;
  }
  return result;
}

async function fetchOsrmRoadRoute(points) {
  if (points.length < 2) return null;
  try {
    const coords = points.map(p => p.lng.toFixed(6) + ',' + p.lat.toFixed(6)).join(';');
    const altParam = points.length === 2 ? '&alternatives=true' : '';
    const url = 'https://router.project-osrm.org/route/v1/driving/' + coords + '?overview=full&geometries=geojson' + altParam;
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = await res.json();
    if (data && data.code === 'Ok' && Array.isArray(data.routes) && data.routes.length) {
      // Pick the shortest road route balancing less time + less travel distance
      let best = data.routes[0];
      let bestScore = (best.duration / 60) * 0.55 + (best.distance / 1000) * 0.45;
      for (let i = 1; i < data.routes.length; i++) {
        const cand = data.routes[i];
        const sc = (cand.duration / 60) * 0.55 + (cand.distance / 1000) * 0.45;
        if (sc < bestScore) { best = cand; bestScore = sc; }
      }
      return {
        latlngs: best.geometry.coordinates.map(c => [c[1], c[0]]),
        distanceKm: best.distance / 1000,
        durationMin: Math.max(1, Math.round(best.duration / 60))
      };
    }
  } catch {}
  return null;
}

function buildSellerWaUrl(stop) {
  const digits = String(stop.phone || '').replace(/\D/g, '');
  if (!digits) return '';
  const waNum = digits.length === 10 ? '91' + digits : digits;
  const lines = [
    'Hello ' + (stop.shopName || stop.sellerName || 'Seller') + (stop.sellerCode ? ' (' + stop.sellerCode + ')' : '') + ',',
    'Readora pickup rider is coming to collect these books:',
    ''
  ];
  stop.books.forEach((b, i) => {
    lines.push((i + 1) + '. Book: ' + b.title);
    if (b.author) lines.push('   Author: ' + b.author);
    lines.push('   Qty: ' + b.qty + ' | Price: INR ' + b.lineTotal.toFixed(2));
  });
  lines.push('');
  lines.push('Total Price: INR ' + stop.totalPrice.toFixed(2));
  lines.push('Seller: ' + (stop.sellerName || stop.shopName || '—'));
  lines.push('Phone: ' + (stop.phone || '—'));
  lines.push('Address: ' + (stop.address || '—'));
  return 'https://wa.me/' + waNum + '?text=' + encodeURIComponent(lines.join('\n'));
}

function buildStopPopupHtml(st, idx) {
  const stepNum = idx + 1;
  const waUrl = buildSellerWaUrl(st);
  const telHref = st.phone ? ('tel:' + String(st.phone).replace(/[^\d+]/g, '')) : '';
  const booksHtml = st.books.map(b =>
    '<li>' +
      '<b>' + mapEscHtml(b.title) + '</b>' +
      (b.author ? '<div style="font-size:.75rem;color:#475569;">Author: ' + mapEscHtml(b.author) + '</div>' : '') +
      '<div style="font-size:.76rem;color:#0f172a;">Qty: <b>' + b.qty + '</b> &bull; Price: <b>₹' + b.unitPrice.toFixed(2) + '</b>' + (b.qty > 1 ? ' (₹' + b.lineTotal.toFixed(2) + ')' : '') + '</div>' +
    '</li>'
  ).join('');

  return (
    '<div class="map-popup-head">' +
      '<span class="map-popup-step' + (st.completed ? ' done' : '') + '">' + (st.completed ? '✓ Picked Up #' + stepNum : 'Stop #' + stepNum) + '</span>' +
      '<span style="font-size:.76rem;color:#64748b;font-weight:600;">PIN ' + mapEscHtml(st.pin) + ' &bull; ' + st.legKm.toFixed(1) + ' km' + (st.legMin ? ' · ' + st.legMin + ' min' : '') + '</span>' +
    '</div>' +
    '<div class="map-popup-title">' + mapEscHtml(st.shopName) + (st.sellerCode ? ' (' + mapEscHtml(st.sellerCode) + ')' : '') + '</div>' +
    (st.sellerName ? '<div class="map-popup-row"><i class="fa-solid fa-user"></i><span>' + mapEscHtml(st.sellerName) + '</span></div>' : '') +
    '<div class="map-popup-row"><i class="fa-solid fa-phone"></i><span>' + (telHref ? '<a href="' + telHref + '" style="color:#0f766e;font-weight:700;text-decoration:none;">' + mapEscHtml(st.phone) + '</a>' : 'Not available') + '</span></div>' +
    '<div class="map-popup-row"><i class="fa-solid fa-location-dot"></i><span>' + mapEscHtml(st.address) + '</span></div>' +
    '<div class="map-popup-books">' +
      '<b>Books to pick up (' + st.books.reduce((a, b) => a + b.qty, 0) + '):</b>' +
      '<ul>' + booksHtml + '</ul>' +
      '<div class="map-popup-total"><span>Total Price</span><span>₹' + st.totalPrice.toFixed(2) + '</span></div>' +
    '</div>' +
    '<label class="map-popup-complete' + (st.completed ? ' done' : '') + '">' +
      '<input type="checkbox" ' + (st.completed ? 'checked' : '') + ' onchange="toggleStopPickupComplete(' + idx + ', this.checked)">' +
      '<span>' + (st.completed ? 'Pickup Completed' : 'Mark Pickup Complete') + '</span>' +
    '</label>' +
    '<div class="map-popup-actions">' +
      '<a class="map-popup-btn dir" href="javascript:void(0)" onclick="navigateToStopFromLive(' + idx + ')"><i class="fa-solid fa-diamond-turn-right"></i> Directions</a>' +
      (telHref ? '<a class="map-popup-btn call" href="' + telHref + '"><i class="fa-solid fa-phone"></i> Call</a>' : '') +
      (waUrl ? '<a class="map-popup-btn wa" href="' + waUrl + '" target="_blank" rel="noopener"><i class="fa-brands fa-whatsapp"></i> WhatsApp</a>' : '') +
    '</div>'
  );
}

function renderRoutePathBox() {
  const box = $('mapRoutePathBox');
  if (!box) return;
  if (!_pickupStopsData.length) {
    box.innerHTML = '';
    box.classList.add('hidden');
    return;
  }
  let chainHtml =
    '<span class="route-chip hub" onclick="_pickupMap && _pickupMap.setView([ROUTE_START_HUB.lat, ROUTE_START_HUB.lng], 14, {animate:true})">' +
      '<i class="fa-solid fa-house"></i> HUB' +
    '</span>';

  _pickupStopsData.forEach((st, idx) => {
    const num = idx + 1;
    chainHtml += '<span class="route-arrow">&rarr;</span>';
    chainHtml +=
      '<span class="route-chip' + (st.completed ? ' done' : '') + '" onclick="focusPickupStop(' + idx + ')" title="Click to view on map">' +
        '<span>' + (st.completed ? '✓' : num) + '</span> ' +
        mapEscHtml(st.shopName) + ' (' + mapEscHtml(st.pin) + ')' +
      '</span>';
  });

  box.innerHTML =
    '<div class="route-path-head">' +
      '<div class="route-path-title"><i class="fa-solid fa-route" style="color:#2563eb"></i> Shortest Pickup Path</div>' +
      '<button type="button" class="btn btn-ghost" style="padding:5px 11px;font-size:.78rem;" onclick="copyRoutePathText()"><i class="fa-regular fa-copy"></i> Copy Path</button>' +
    '</div>' +
    '<div class="route-path-chain">' + chainHtml + '</div>';
  box.classList.remove('hidden');
}

function getCurrentActiveOrigin() {
  if (_activeOrigin) return _activeOrigin;
  if (_myLocCoords) return { lat: _myLocCoords.lat, lng: _myLocCoords.lng, label: 'My Live Location' };
  return { lat: ROUTE_START_HUB.lat, lng: ROUTE_START_HUB.lng, label: 'My Hub' };
}

function getOriginForStop(idx) {
  // If the immediately previous stop is ticked, route from its visible pin (e.g., Jayanta -> Gyanova, Gyanova -> NP Book store)
  if (idx > 0 && _pickupStopsData[idx - 1] && _pickupStopsData[idx - 1].completed) {
    const prev = _pickupStopsData[idx - 1];
    return {
      lat: prev.markerLat != null ? prev.markerLat : prev.lat,
      lng: prev.markerLng != null ? prev.markerLng : prev.lng,
      label: prev.shopName + ' (' + prev.pin + ')'
    };
  }
  // Otherwise use the latest ticked stop before this stop, else HUB
  for (let i = idx - 1; i >= 0; i--) {
    if (_pickupStopsData[i] && _pickupStopsData[i].completed) {
      const p = _pickupStopsData[i];
      return {
        lat: p.markerLat != null ? p.markerLat : p.lat,
        lng: p.markerLng != null ? p.markerLng : p.lng,
        label: p.shopName + ' (' + p.pin + ')'
      };
    }
  }
  return { lat: ROUTE_START_HUB.lat, lng: ROUTE_START_HUB.lng, label: 'HUB' };
}

async function drawShortPathToStop(idx) {
  const st = _pickupStopsData[idx];
  if (!st || !_pickupMap) return;
  const orig = getOriginForStop(idx);
  const dest = {
    lat: st.markerLat != null ? st.markerLat : st.lat,
    lng: st.markerLng != null ? st.markerLng : st.lng
  };

  // Dim the full background route line so this exact road leg stands out clearly
  if (_routePolyline && _routePolyline.setStyle) {
    _routePolyline.setStyle({ opacity: 0.25, weight: 3 });
  }
  if (_myLiveDirLine && _pickupMap) {
    _pickupMap.removeLayer(_myLiveDirLine);
    _myLiveDirLine = null;
  }

  // Always fetch the real shortest driving road path (even between two stops in the same PIN area)
  const road = await fetchOsrmRoadRoute([orig, dest]);
  if (road && road.latlngs && road.latlngs.length > 1) {
    _myLiveDirLine = L.polyline(road.latlngs, { color: '#ea580c', weight: 6, opacity: 0.96 }).addTo(_pickupMap);
    _pickupMap.fitBounds(_myLiveDirLine.getBounds(), { padding: [55, 55], maxZoom: 16 });
    toast(orig.label + ' → ' + st.shopName + ': ' + road.distanceKm.toFixed(1) + ' km (' + road.durationMin + ' min)', 'ok');
  } else {
    _myLiveDirLine = L.polyline([[orig.lat, orig.lng], [dest.lat, dest.lng]], { color: '#ea580c', weight: 5, opacity: 0.92, dashArray: '8, 6' }).addTo(_pickupMap);
    _pickupMap.fitBounds([[orig.lat, orig.lng], [dest.lat, dest.lng]], { padding: [55, 55], maxZoom: 16 });
  }
}

function focusPickupStop(idx) {
  const st = _pickupStopsData[idx];
  if (!st || !_pickupMap) return;
  $('pickupMapCanvas').scrollIntoView({ behavior: 'smooth', block: 'center' });
  // Show pin + exact leg path on map WITHOUT auto-opening popup (user clicks pin to see details)
  _pickupMap.closePopup();
  drawShortPathToStop(idx);
}

async function recalcRemainingFromActiveOrigin(showToast) {
  if (!_pickupStopsData.length || !_pickupLayerGroup) return;
  const completedStops = _pickupStopsData.filter(s => s.completed);
  const pendingStops = _pickupStopsData.filter(s => !s.completed);
  const orig = getCurrentActiveOrigin();

  // Re-optimize remaining pending stops by LESS TIME + LESS TRAVEL starting from current active origin (Spot 1 -> Spot 2 -> ...)
  const reorderedPending = await optimizeShortestOpenPath(orig, pendingStops);
  const merged = completedStops.concat(reorderedPending);

  // Recompute overlap offsets (preserve exact OSRM road legKm & legMin on pending stops!)
  const pinSeenCount = {};
  merged.forEach((st, i) => {
    const pKey = st.pin || (st.lat.toFixed(4) + ',' + st.lng.toFixed(4));
    const n = pinSeenCount[pKey] || 0;
    pinSeenCount[pKey] = n + 1;
    if (n === 0) {
      st.markerLat = st.lat;
      st.markerLng = st.lng;
    } else {
      const angle = (n * 72) * Math.PI / 180;
      st.markerLat = st.lat + Math.cos(angle) * 0.0045;
      st.markerLng = st.lng + Math.sin(angle) * 0.0045;
    }
  });

  _pickupStopsData = merged;
  _pickupLayerGroup.clearLayers();
  if (_myLiveDirLine && _pickupMap) { _pickupMap.removeLayer(_myLiveDirLine); _myLiveDirLine = null; }
  _pickupStopMarkers = [];
  addStartHubMarker();

  // Move blue live-location dot onto the newly ticked spot if at least 1 stop is completed
  if (completedStops.length && _pickupMap) {
    if (!_myLocMarker) {
      _myLocMarker = L.marker([orig.lat, orig.lng], { icon: makeMyLocIcon(null), zIndexOffset: 1000 }).addTo(_pickupMap);
    } else {
      _myLocMarker.setLatLng([orig.lat, orig.lng]);
    }
    _myLocMarker.bindPopup(
      '<div class="map-popup-head"><span class="map-popup-step" style="background:#2563eb">CURRENT LOCATION</span></div>' +
      '<div class="map-popup-title">' + mapEscHtml(orig.label) + '</div>'
    );
  }

  // Draw road polyline for remaining path from current active origin
  const routePts = pendingStops.length ? [orig, ...reorderedPending] : [ROUTE_START_HUB, ...merged];
  const road = await fetchOsrmRoadRoute(routePts);

  // Update summary bar origin + remaining road distance & time
  const origEl = $('mapCurrentOriginTxt');
  if (origEl) origEl.textContent = orig.label;
  const remDistEl = $('mapShortestDistTxt');
  const remTimeEl = $('mapShortestTimeTxt');
  if (road && remDistEl && remTimeEl) {
    remDistEl.textContent = road.distanceKm.toFixed(1) + ' km (road)';
    remTimeEl.textContent = road.durationMin + ' min';
  }
  if (road && road.latlngs && road.latlngs.length > 1) {
    _routePolyline = L.polyline(road.latlngs, { color: '#2563eb', weight: 5, opacity: 0.85 }).addTo(_pickupLayerGroup);
  } else if (routePts.length > 1) {
    _routePolyline = L.polyline(routePts.map(p => [p.lat, p.lng]), { color: '#2563eb', weight: 4, opacity: 0.85, dashArray: '8, 8' }).addTo(_pickupLayerGroup);
  }

  merged.forEach((st, idx) => {
    const stepNum = idx + 1;
    const marker = L.marker([st.markerLat, st.markerLng], {
      icon: makePinIcon(st.completed ? '✓' : stepNum, st.completed ? 'done' : 'pending')
    }).addTo(_pickupLayerGroup);
    marker.bindPopup(buildStopPopupHtml(st, idx), { maxWidth: 340 });
    _pickupStopMarkers.push(marker);
  });

  renderRoutePathBox();
  renderPickupStopCards();
  updateMapPickedCounter();
  if (showToast && reorderedPending.length) {
    toast('Updated live location to ' + orig.label + ' & recalculated shortest path for remaining ' + reorderedPending.length + ' stop(s).', 'ok');
  }
}

function copyRoutePathText() {
  if (!_pickupStopsData.length) return;
  const txt = 'Shortest Pickup Path:\nHUB -> ' +
    _pickupStopsData.map((s, i) => (i + 1) + '. ' + s.shopName + ' (' + s.pin + ')').join(' -> ');
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(txt).then(() => toast('Shortest path copied!', 'ok')).catch(() => toast('Copy failed.', 'err'));
  } else {
    toast(txt, 'ok');
  }
}

function updateMapPickedCounter() {
  const elDone = $('mapPickedCount');
  if (!elDone) return;
  const doneCount = _pickupStopsData.filter(s => s.completed).length;
  elDone.textContent = doneCount + ' / ' + _pickupStopsData.length;
  elDone.style.color = doneCount === _pickupStopsData.length && _pickupStopsData.length > 0 ? '#16a34a' : '#dc2626';
}

function toggleStopPickupComplete(idx, isDone) {
  const st = _pickupStopsData[idx];
  if (!st) return;
  st.completed = !!isDone;

  if (st.completed) {
    // Update live location to this newly completed spot so the next spot is calculated directly from here!
    _activeOrigin = { lat: st.lat, lng: st.lng, label: 'Spot #' + (idx + 1) + ' — ' + st.shopName };
    _myLocCoords = { lat: st.lat, lng: st.lng, heading: null };
  } else {
    // Revert active origin to last still-completed stop, or Hub if none completed
    const doneStops = _pickupStopsData.filter(s => s.completed);
    if (doneStops.length) {
      const lastDone = doneStops[doneStops.length - 1];
      _activeOrigin = { lat: lastDone.lat, lng: lastDone.lng, label: lastDone.shopName + ' (' + lastDone.pin + ')' };
    } else {
      _activeOrigin = { lat: ROUTE_START_HUB.lat, lng: ROUTE_START_HUB.lng, label: 'My Hub' };
    }
  }
  recalcRemainingFromActiveOrigin(st.completed);
}

function renderPickupStopCards() {
  const stopList = $('mapStopList');
  if (!stopList) return;
  stopList.innerHTML = '';
  _pickupStopsData.forEach((st, idx) => {
    const stepNum = idx + 1;
    const card = el('div', 'card stop-card' + (st.completed ? ' stop-done' : ''));
    card.id = 'mapStopCard_' + idx;
    const h = el('h3');
    const statusPill = el('span', 'pill stop-status-pill', st.completed ? '✓ Picked Up' : ('PIN ' + st.pin));
    if (st.completed) { statusPill.style.background = '#dcfce7'; statusPill.style.color = '#166534'; }
    h.append(el('span', '', 'Stop #' + stepNum + ' — ' + st.shopName), statusPill);
    card.append(
      h,
      row('fa-user', (st.sellerName || '—') + (st.sellerCode ? ' (' + st.sellerCode + ')' : '')),
      row('fa-phone', st.phone || '—'),
      row('fa-location-dot', st.address),
      row('fa-route', 'From previous stop: ' + st.legKm.toFixed(1) + ' km' + (st.legMin ? ' (~' + st.legMin + ' min)' : '')),
      row('fa-book', st.books.map(b => b.title + (b.author ? ' — ' + b.author : '') + ' (Qty: ' + b.qty + ', ₹' + b.lineTotal.toFixed(2) + ')').join(' • ')),
      row('fa-indian-rupee-sign', 'Total Price: ₹' + st.totalPrice.toFixed(2))
    );

    const chkWrap = document.createElement('label');
    chkWrap.style.cssText = 'display:inline-flex;align-items:center;gap:7px;margin-top:8px;font-size:.83rem;font-weight:700;color:#0f172a;cursor:pointer;';
    chkWrap.onclick = e => e.stopPropagation();
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.className = 'stop-card-chk';
    cb.checked = !!st.completed;
    cb.style.cssText = 'width:16px;height:16px;accent-color:#16a34a;cursor:pointer;';
    cb.onchange = () => toggleStopPickupComplete(idx, cb.checked);
    chkWrap.append(cb, document.createTextNode('Pickup Complete'));
    card.appendChild(chkWrap);

    const actRow = el('div');
    actRow.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;';

    const focusBtn = el('button', 'btn btn-primary', 'Show on Map');
    focusBtn.style.cssText = 'padding:7px 12px;font-size:.82rem;';
    focusBtn.onclick = e => { e.stopPropagation(); focusPickupStop(idx); };
    actRow.appendChild(focusBtn);

    const dirBtn = el('button', 'btn btn-ghost', 'Directions');
    dirBtn.style.cssText = 'padding:7px 12px;font-size:.82rem;border-color:#2563eb;color:#1d4ed8;';
    dirBtn.innerHTML = '<i class="fa-solid fa-diamond-turn-right"></i> Directions';
    dirBtn.onclick = e => { e.stopPropagation(); navigateToStopFromLive(idx); };
    actRow.appendChild(dirBtn);

    if (st.phone) {
      const waUrl = buildSellerWaUrl(st);
      const waLink = document.createElement('a');
      waLink.className = 'btn btn-ghost';
      waLink.style.cssText = 'padding:7px 12px;font-size:.82rem;text-decoration:none;border-color:#16a34a;color:#15803d;';
      waLink.href = waUrl;
      waLink.target = '_blank';
      waLink.rel = 'noopener';
      waLink.innerHTML = '<i class="fa-brands fa-whatsapp"></i> WhatsApp';
      waLink.onclick = e => e.stopPropagation();
      actRow.appendChild(waLink);
    }

    card.appendChild(actRow);
    card.onclick = () => focusPickupStop(idx);
    stopList.appendChild(card);
  });
}

function clearPickupMap(clearInput) {
  if (clearInput && $('mapOrderInput')) $('mapOrderInput').value = '';
  if ($('mapMetaBar')) { $('mapMetaBar').innerHTML = ''; $('mapMetaBar').classList.add('hidden'); }
  if ($('mapWarnBox')) { $('mapWarnBox').innerHTML = ''; $('mapWarnBox').classList.add('hidden'); }
  if ($('mapRoutePathBox')) { $('mapRoutePathBox').innerHTML = ''; $('mapRoutePathBox').classList.add('hidden'); }
  if ($('mapStopList')) $('mapStopList').innerHTML = '';
  _pickupStopMarkers = [];
  _pickupStopsData = [];
  _activeOrigin = null;
  if (_myLiveDirLine && _pickupMap) { _pickupMap.removeLayer(_myLiveDirLine); _myLiveDirLine = null; }
  if (_pickupLayerGroup) {
    _pickupLayerGroup.clearLayers();
    addStartHubMarker();
    if (_pickupMap) _pickupMap.setView([ROUTE_START_HUB.lat, ROUTE_START_HUB.lng], 12);
  }
}

async function calculatePickupRoute() {
  const raw = ($('mapOrderInput') ? $('mapOrderInput').value : '').trim();
  if (!raw) return toast('Paste one or more order messages first.', 'err');

  const { books: parsed } = parseOrderMsg(raw);
  if (!parsed.length) return toast('No "Book: ..." lines found in the pasted text.', 'err');

  initPickupMap();
  const btn = $('btnCalcRoute');
  btn.disabled = true;
  btn.innerHTML = '<span class="spin"></span>Matching sellers &amp; computing route...';

  try {
    if (!sellers.length) {
      await loadSellers().catch(() => {});
    }
    const r = await api('adminVerifyOrderBooks', { books: parsed });
    if (!r || !r.success) {
      toast((r && r.message) || 'Could not match books from Supabase.', 'err');
      return;
    }

    const sellerByEmail = {};
    const sellerByCode = {};
    const sellerByShop = {};
    (sellers || []).forEach(s => {
      if (s.email) sellerByEmail[String(s.email).trim().toLowerCase()] = s;
      if (s.sellerCode) sellerByCode[String(s.sellerCode).trim().toLowerCase()] = s;
      if (s.shopName) sellerByShop[String(s.shopName).trim().toLowerCase()] = s;
    });

    const groups = {};
    const unmatchedBooks = [];
    let totalBooksQty = 0;

    (r.matches || []).forEach((m, idx) => {
      const req = parsed[idx];
      if (!m || !m.found) {
        unmatchedBooks.push(req.title);
        return;
      }
      const sEmail = String(m.sellerEmail || '').trim().toLowerCase();
      const sCode = String(m.sellerCode || req.sellerCode || '').trim().toLowerCase();
      const sShop = String(m.shopName || req.shopOnly || '').trim().toLowerCase();
      const rec = sellerByEmail[sEmail] || sellerByCode[sCode] || sellerByShop[sShop] || {};

      const key = sEmail || sCode || sShop || ('seller_' + idx);
      const fullAddr = m.sellerAddress || [rec.address, rec.city, rec.pincode].filter(Boolean).join(', ');
      const pinMatch = String(rec.pincode || '').match(/\b(\d{6})\b/) || String(fullAddr || '').match(/\b(\d{6})\b/);
      const pin = pinMatch ? pinMatch[1] : '';

      if (!groups[key]) {
        groups[key] = {
          key,
          shopName: m.shopName || rec.shopName || 'Unknown Shop',
          sellerName: m.seller || rec.name || '',
          sellerCode: m.sellerCode || rec.sellerCode || '',
          phone: m.sellerPhone || rec.phone || '',
          email: m.sellerEmail || rec.email || '',
          address: fullAddr || 'Address not set',
          city: rec.city || '',
          pin,
          completed: false,
          totalPrice: 0,
          books: []
        };
      }
      const qty = Number(req.qty) || 1;
      const dbUnit = (Number(m.newPrice) > 0 ? Number(m.newPrice) : Number(m.oldPrice)) || 0;
      const unitPrice = dbUnit > 0 ? dbUnit : (Number(req.msgPrice) || 0);
      const lineTotal = unitPrice * qty;
      totalBooksQty += qty;
      groups[key].totalPrice += lineTotal;
      const bTitle = m.bookTitle || req.title;
      const bAuthor = m.author || req.author || '';
      const existingBook = groups[key].books.find(b =>
        b.title.toLowerCase() === bTitle.toLowerCase() &&
        b.author.toLowerCase() === bAuthor.toLowerCase() &&
        Math.abs(b.unitPrice - unitPrice) < 0.01
      );
      if (existingBook) {
        existingBook.qty += qty;
        existingBook.lineTotal += lineTotal;
      } else {
        groups[key].books.push({
          title: bTitle,
          author: bAuthor,
          qty,
          unitPrice,
          lineTotal
        });
      }
    });

    const sellerStopsRaw = Object.values(groups);
    if (!sellerStopsRaw.length) {
      toast('No matching sellers found in Supabase for the pasted books.', 'err');
      return;
    }

    const mappedStops = [];
    const missingPinStops = [];
    for (const st of sellerStopsRaw) {
      const coords = st.pin ? await resolvePinCoords(st.pin, st.city) : null;
      if (coords) {
        mappedStops.push({ ...st, lat: coords.lat, lng: coords.lng });
      } else {
        missingPinStops.push(st);
      }
    }

    const orderedStops = await optimizeShortestOpenPath(ROUTE_START_HUB, mappedStops);

    // Offset overlapping pins slightly for clear clickable icons (keep real lat/lng for routing)
    const pinSeenCount = {};
    orderedStops.forEach((st, i) => {
      const pKey = st.pin || (st.lat.toFixed(4) + ',' + st.lng.toFixed(4));
      const n = pinSeenCount[pKey] || 0;
      pinSeenCount[pKey] = n + 1;
      if (n === 0) {
        st.markerLat = st.lat;
        st.markerLng = st.lng;
      } else {
        const angle = (n * 72) * Math.PI / 180;
        st.markerLat = st.lat + Math.cos(angle) * 0.0045;
        st.markerLng = st.lng + Math.sin(angle) * 0.0045;
      }
      if (typeof st.legKm !== 'number') {
        const prev = i === 0 ? ROUTE_START_HUB : orderedStops[i - 1];
        st.legKm = haversineKm(prev.lat, prev.lng, st.lat, st.lng);
      }
    });

    _pickupLayerGroup.clearLayers();
    _pickupStopMarkers = [];
    _pickupStopsData = orderedStops;
    addStartHubMarker();

    const routePts = [ROUTE_START_HUB, ...orderedStops];
    const straightKm = orderedStops.reduce((acc, s) => acc + s.legKm, 0);

    const road = await fetchOsrmRoadRoute(routePts);
    if (road && road.latlngs && road.latlngs.length > 1) {
      _routePolyline = L.polyline(road.latlngs, { color: '#2563eb', weight: 5, opacity: 0.85 }).addTo(_pickupLayerGroup);
    } else if (routePts.length > 1) {
      _routePolyline = L.polyline(routePts.map(p => [p.lat, p.lng]), { color: '#2563eb', weight: 4, opacity: 0.85, dashArray: '8, 8' }).addTo(_pickupLayerGroup);
    }

    const boundsPts = [[ROUTE_START_HUB.lat, ROUTE_START_HUB.lng]];

    orderedStops.forEach((st, idx) => {
      const stepNum = idx + 1;
      boundsPts.push([st.markerLat, st.markerLng]);
      // Seller stop pins start RED ('pending')
      const marker = L.marker([st.markerLat, st.markerLng], { icon: makePinIcon(stepNum, 'pending') }).addTo(_pickupLayerGroup);
      marker.bindPopup(buildStopPopupHtml(st, idx), { maxWidth: 340 });
      _pickupStopMarkers.push(marker);
    });

    if (boundsPts.length > 1) {
      _pickupMap.fitBounds(boundsPts, { padding: [46, 46], maxZoom: 14 });
    } else {
      _pickupMap.setView([ROUTE_START_HUB.lat, ROUTE_START_HUB.lng], 13);
    }

    _activeOrigin = { lat: ROUTE_START_HUB.lat, lng: ROUTE_START_HUB.lng, label: 'My Hub' };

    const grandTotal = orderedStops.reduce((acc, s) => acc + s.totalPrice, 0);
    const metaBar = $('mapMetaBar');
    const distDisplay = road ? (road.distanceKm.toFixed(1) + ' km (road)') : ('~' + straightKm.toFixed(1) + ' km (direct)');
    const timeDisplay = road ? (road.durationMin + ' min') : ('~' + Math.max(10, Math.round(straightKm * 2.8)) + ' min');
    metaBar.innerHTML =
      '<div><div style="font-size:.75rem;color:var(--muted)">Current Origin</div><b id="mapCurrentOriginTxt">My Hub</b></div>' +
      '<div><div style="font-size:.75rem;color:var(--muted)">Seller Stops</div><b>' + orderedStops.length + '</b></div>' +
      '<div><div style="font-size:.75rem;color:var(--muted)">Picked Up</div><b id="mapPickedCount" style="color:#dc2626">0 / ' + orderedStops.length + '</b></div>' +
      '<div><div style="font-size:.75rem;color:var(--muted)">Total Books</div><b>' + totalBooksQty + '</b></div>' +
      '<div><div style="font-size:.75rem;color:var(--muted)">Total Value</div><b style="color:#0f766e">₹' + grandTotal.toFixed(2) + '</b></div>' +
      '<div><div style="font-size:.75rem;color:var(--muted)">Shortest Path</div><b id="mapShortestDistTxt" style="color:#2563eb">' + distDisplay + '</b></div>' +
      '<div><div style="font-size:.75rem;color:var(--muted)">Est. Drive Time</div><b id="mapShortestTimeTxt">' + timeDisplay + '</b></div>';
    metaBar.classList.remove('hidden');

    const warnParts = [];
    if (unmatchedBooks.length) warnParts.push('<b>Books not matched in Supabase (' + unmatchedBooks.length + '):</b> ' + unmatchedBooks.map(mapEscHtml).join(', '));
    if (missingPinStops.length) warnParts.push('<b>Sellers without a mappable 6-digit PIN (' + missingPinStops.length + '):</b> ' + missingPinStops.map(s => mapEscHtml(s.shopName + ' — ' + s.address)).join('; '));
    const warnBox = $('mapWarnBox');
    if (warnParts.length) {
      warnBox.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> ' + warnParts.join('<br>');
      warnBox.classList.remove('hidden');
    } else {
      warnBox.classList.add('hidden');
    }

    renderRoutePathBox();
    renderPickupStopCards();

    toast('Shortest pickup route calculated (' + orderedStops.length + ' stop' + (orderedStops.length === 1 ? '' : 's') + ').', 'ok');
  } catch (err) {
    console.error(err);
    toast('Failed to calculate pickup route.', 'err');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-route"></i> Calculate Shortest Path';
  }
}


/* ==================== CONFIRM ORDER & STOCK MANAGEMENT ==================== */
let confirmPaymentMode = 'COD';
let confirmPreviewState = null;
let confirmedOrdersCache = [];

function setConfirmPaymentMode(mode) {
  confirmPaymentMode = mode === 'Online' ? 'Online' : 'COD';
  const codBtn = $('payModeCodBtn');
  const onlBtn = $('payModeOnlineBtn');
  if (codBtn) codBtn.className = 'pay-mode-btn' + (confirmPaymentMode === 'COD' ? ' active-cod' : '');
  if (onlBtn) onlBtn.className = 'pay-mode-btn' + (confirmPaymentMode === 'Online' ? ' active-online' : '');
  const badge = $('coPreviewPayBadge');
  if (badge) {
    badge.className = 'pill ' + (confirmPaymentMode === 'Online' ? 'pill-online' : 'pill-cod');
    badge.textContent = 'Payment: ' + confirmPaymentMode;
  }
}

function clearConfirmOrderUI() {
  if ($('confirmOrderInput')) $('confirmOrderInput').value = '';
  if ($('confirmCustomerNote')) $('confirmCustomerNote').value = '';
  confirmPreviewState = null;
  const wrap = $('confirmOrderPreviewWrap');
  if (wrap) { wrap.innerHTML = ''; wrap.classList.add('hidden'); }
}

async function previewConfirmOrder() {
  const raw = ($('confirmOrderInput') ? $('confirmOrderInput').value : '').trim();
  if (!raw) return toast('Paste an order message first.', 'err');
  const refMatch = raw.match(/Order\s*Ref:\s*([A-Z0-9-]{6,32})/i);
  const parsedOrderRef = refMatch ? refMatch[1].toUpperCase() : '';
  const { books: parsed, sum } = parseOrderMsg(raw);
  if (!parsed.length) return toast('No "Book: ..." items found in the message.', 'err');

  const btn = $('btnPreviewConfirmOrder');
  btn.disabled = true;
  btn.innerHTML = '<span class="spin"></span>Matching books &amp; checking stock...';
  try {
    const r = await api('adminVerifyOrderBooks', { books: parsed });
    if (!r || !r.success) {
      toast((r && r.message) || 'Could not match books from database.', 'err');
      return;
    }
    const rows = parsed.map((req, idx) => {
      const m = (r.matches || [])[idx] || { found: false };
      const unitPrice = m.found
        ? ((Number(m.newPrice) > 0 ? Number(m.newPrice) : Number(m.oldPrice)) || 0)
        : (req.qty > 0 ? (req.msgPrice / req.qty) : 0);
      return {
        found: !!m.found,
        bookId: m.found ? Number(m.bookId) : null,
        bookTitle: m.found ? m.bookTitle : req.title,
        author: m.found ? (m.author || '') : (req.author || ''),
        publishers: m.found ? (m.publishers || '') : (req.publisher || ''),
        shopName: m.found ? (m.shopName || '') : (req.shopOnly || req.shopName || ''),
        sellerCode: m.found ? (m.sellerCode || '') : (req.sellerCode || ''),
        sellerEmail: m.found ? (m.sellerEmail || '') : '',
        condition: m.found ? (m.condition || 'New') : 'New',
        stockQty: m.found ? Number(m.stockQty ?? 1) : 0,
        qty: Math.max(1, Number(req.qty) || 1),
        unitPrice: unitPrice,
        lineTotal: unitPrice * Math.max(1, Number(req.qty) || 1),
        include: !!m.found
      };
    });
    const parseNum = s => parseFloat(String(s || '').replace(/[^\d.]/g, '')) || 0;
    confirmPreviewState = {
      rawMessage: raw,
      orderRef: parsedOrderRef,
      orderTime: sum.orderTime || '',
      subtotal: parseNum(sum.subtotal),
      deliveryFee: parseNum(sum.deliveryFee),
      totalBill: parseNum(sum.totalBill),
      rows
    };
    renderConfirmOrderPreview();
  } catch (err) {
    toast('Error parsing order: ' + (err.message || err), 'err');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-magnifying-glass"></i> Parse &amp; Preview Stock';
  }
}

function renderConfirmOrderPreview() {
  const wrap = $('confirmOrderPreviewWrap');
  if (!wrap || !confirmPreviewState) return;
  const st = confirmPreviewState;
  const matchedCount = st.rows.filter(x => x.found && x.include).length;
  const unmatchedCount = st.rows.filter(x => !x.found).length;
  const lowWarnCount = st.rows.filter(x => x.found && x.include && x.qty > x.stockQty).length;

  let html = '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:8px;">'
    + '<strong style="font-size:.98rem;"><i class="fa-solid fa-list-check" style="color:var(--accent)"></i> Order Preview (' + matchedCount + ' matched book' + (matchedCount === 1 ? '' : 's') + ')</strong>'
    + '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">'
    + '<span id="coPreviewPayBadge" class="pill ' + (confirmPaymentMode === 'Online' ? 'pill-online' : 'pill-cod') + '">Payment: ' + confirmPaymentMode + '</span>'
    + (st.orderTime ? '<span class="pill" style="background:#f1f5f9;color:#334155;">' + escHtml(st.orderTime) + '</span>' : '')
    + (st.totalBill > 0 ? '<span class="pill pill-ok">Total: ₹' + st.totalBill.toFixed(2) + '</span>' : '')
    + '</div></div>';

  const oosPreviewItems = st.rows.filter(r => r.found && r.include && Number(r.stockQty) <= 0);
  const shortPreviewItems = st.rows.filter(r => r.found && r.include && Number(r.stockQty) > 0 && Number(r.qty) > Number(r.stockQty));
  if (unmatchedCount > 0) {
    html += '<div style="background:#fef2f2;border:1px solid #fecaca;color:#991b1b;padding:8px 12px;border-radius:10px;font-size:.84rem;margin-bottom:10px;">⚠ ' + unmatchedCount + ' item(s) could not be matched in Supabase and will be skipped.</div>';
  }
  if (oosPreviewItems.length > 0) {
    html += '<div style="background:#fef2f2;border:1.5px solid #f87171;color:#991b1b;padding:10px 12px;border-radius:10px;font-size:.85rem;font-weight:700;margin-bottom:10px;">⛔ No stock available for: ' + oosPreviewItems.map(r => escHtml(r.bookTitle) + ' (Stock: 0, Ordered: ' + r.qty + ')').join(', ') + '. This order cannot be confirmed until stock is refilled.</div>';
  }
  if (shortPreviewItems.length > 0) {
    html += '<div style="background:#fef2f2;border:1.5px solid #f87171;color:#991b1b;padding:10px 12px;border-radius:10px;font-size:.85rem;font-weight:700;margin-bottom:10px;">⛔ Insufficient stock for: ' + shortPreviewItems.map(r => escHtml(r.bookTitle) + ' (Available: ' + r.stockQty + ', Ordered: ' + r.qty + ')').join(', ') + '. Reduce quantity or refill stock first.</div>';
  }

  html += '<div class="co-table-wrap"><table class="co-table"><thead><tr>'
    + '<th>Book &amp; Seller</th><th>Current Stock</th><th>Order Qty</th><th>After Confirm</th><th>Status</th>'
    + '</tr></thead><tbody>';

  st.rows.forEach((r, idx) => {
    const after = r.found ? Math.max(0, r.stockQty - r.qty) : 0;
    const statusPill = !r.found
      ? '<span class="pill pill-bad">Not Found</span>'
      : (r.stockQty <= 0
          ? '<span class="pill pill-bad">Out of Stock (0)</span>'
          : (r.qty > r.stockQty
              ? '<span class="pill pill-bad">Only ' + r.stockQty + ' Available</span>'
              : (after === 0
                  ? '<span class="pill pill-warn">Will be Out of Stock</span>'
                  : '<span class="pill pill-ok">In Stock (' + after + ' left)</span>')));
    html += '<tr>'
      + '<td><strong>' + escHtml(r.bookTitle) + '</strong><br><small style="color:#64748b;">'
      + escHtml(r.shopName || 'Seller') + (r.sellerCode ? ' (' + escHtml(r.sellerCode) + ')' : '')
      + (r.bookId ? ' · ID #' + r.bookId : '') + '</small></td>'
      + '<td>' + (r.found ? ('<strong>' + r.stockQty + '</strong>') : '—') + '</td>'
      + '<td>' + (r.found ? '<input type="number" min="1" class="co-qty-input" value="' + r.qty + '" onchange="updateConfirmRowQty(' + idx + ', this.value)">' : r.qty) + '</td>'
      + '<td>' + (r.found ? ('<strong>' + after + '</strong>') : '—') + '</td>'
      + '<td>' + statusPill + '</td>'
      + '</tr>';
  });

  html += '</tbody></table></div>';
  html += '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;">'
    + '<button class="btn btn-primary" id="btnConfirmOrderFinal" onclick="submitConfirmOrder()" ' + (matchedCount ? '' : 'disabled') + '>'
    + '<i class="fa-solid fa-circle-check"></i> Confirm Order &amp; Deduct Stock (' + confirmPaymentMode + ')'
    + '</button>'
    + '<button class="btn btn-ghost" onclick="clearConfirmOrderUI()">Cancel</button>'
    + '</div>';

  wrap.innerHTML = html;
  wrap.classList.remove('hidden');
}

function updateConfirmRowQty(idx, val) {
  if (!confirmPreviewState || !confirmPreviewState.rows[idx]) return;
  const q = Math.max(1, parseInt(val, 10) || 1);
  confirmPreviewState.rows[idx].qty = q;
  confirmPreviewState.rows[idx].lineTotal = confirmPreviewState.rows[idx].unitPrice * q;
  renderConfirmOrderPreview();
}

async function submitConfirmOrder() {
  if (!confirmPreviewState) return;
  const items = confirmPreviewState.rows.filter(r => r.found && r.include && r.bookId);
  if (!items.length) return toast('No matched books to confirm.', 'err');

  const noStockItems = items.filter(it => Number(it.stockQty) <= 0);
  if (noStockItems.length) {
    return toast('No stock available for: ' + noStockItems.map(it => it.bookTitle).join(', ') + ' (Stock: 0). Cannot confirm order.', 'err');
  }
  const shortStockItems = items.filter(it => Number(it.qty) > Number(it.stockQty));
  if (shortStockItems.length) {
    return toast('Insufficient stock for: ' + shortStockItems.map(it => it.bookTitle + ' (Available: ' + it.stockQty + ', Ordered: ' + it.qty + ')').join(', ') + '.', 'err');
  }

  const btn = $('btnConfirmOrderFinal');
  if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spin"></span>Confirming &amp; updating stock...'; }
  try {
    const r = await api('adminConfirmOrder', {
      paymentMode: confirmPaymentMode,
      orderRef: confirmPreviewState.orderRef || '',
      customerNote: ($('confirmCustomerNote') ? $('confirmCustomerNote').value : '').trim(),
      orderTime: confirmPreviewState.orderTime,
      subtotal: confirmPreviewState.subtotal,
      deliveryFee: confirmPreviewState.deliveryFee,
      totalBill: confirmPreviewState.totalBill,
      rawMessage: confirmPreviewState.rawMessage,
      items: items
    });
    if (!r || !r.success) {
      toast((r && r.message) || 'Could not confirm order.', 'err');
      if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fa-solid fa-circle-check"></i> Confirm Order &amp; Deduct Stock (' + confirmPaymentMode + ')'; }
      return;
    }
    toast(r.message || 'Order confirmed and stock updated!', 'ok');
    const confirmedItems = Array.isArray(r.items) && r.items.length ? r.items : items.map(it => ({
      book_id: Number(it.bookId),
      book_title: it.bookTitle || '',
      seller_code: it.sellerCode || '',
      shop_name: it.shopName || '',
      qty: Number(it.qty) || 1,
      stock_before: Number(it.currentStock ?? 0),
      stock_after: Math.max(0, Number(it.currentStock ?? 0) - (Number(it.qty) || 1))
    }));
    const newOrderObj = {
      id: r.orderId || ('NEW'),
      order_ref: r.orderRef || confirmPreviewState.orderRef || '',
      payment_mode: r.paymentMode || confirmPaymentMode,
      customer_note: ($('confirmCustomerNote') ? $('confirmCustomerNote').value : '').trim(),
      order_time_text: confirmPreviewState.orderTime || '',
      subtotal: confirmPreviewState.subtotal || 0,
      delivery_fee: confirmPreviewState.deliveryFee || 0,
      total_bill: confirmPreviewState.totalBill || 0,
      items: confirmedItems,
      status: 'confirmed',
      created_at: new Date().toISOString()
    };
    confirmedOrdersCache = [newOrderObj, ...confirmedOrdersCache.filter(o => String(o.id) !== String(newOrderObj.id))];
    try { sessionStorage.setItem('readora_admin_orders_cache', JSON.stringify(confirmedOrdersCache.slice(0, 50))); } catch (_) {}
    if ($('statConfirmedOrders')) $('statConfirmedOrders').textContent = String(confirmedOrdersCache.filter(o => o.status === 'confirmed').length);
    drawConfirmedOrders();
    if (Array.isArray(books) && books.length) {
      const stockDelta = new Map(confirmedItems.map(ci => [String(ci.book_id), ci.stock_after]));
      books.forEach(bk => {
        const k = String(bk.bookId || bk.id || '');
        if (stockDelta.has(k) && stockDelta.get(k) != null) bk.stockQty = stockDelta.get(k);
      });
    }
    clearConfirmOrderUI();
    loadConfirmedOrders(true);
  } catch (err) {
    toast('Error confirming order: ' + (err.message || err), 'err');
    if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fa-solid fa-circle-check"></i> Confirm Order &amp; Deduct Stock (' + confirmPaymentMode + ')'; }
  }
}

async function loadConfirmedOrders(silent) {
  const list = $('confirmedOrdersList');
  if (!silent && !confirmedOrdersCache.length) {
    try {
      const cached = JSON.parse(sessionStorage.getItem('readora_admin_orders_cache') || 'null');
      if (Array.isArray(cached) && cached.length) {
        confirmedOrdersCache = cached;
        updateOrderAndDeliveryStats();
        drawConfirmedOrders();
        drawDeliveriesPane();
      }
    } catch (_) {}
  }
  if (!silent && !confirmedOrdersCache.length && list) {
    list.innerHTML = '<p style="color:#64748b;">Loading confirmed orders...</p>';
  }
  try {
    const r = await api('adminListConfirmedOrders');
    if (!r || !r.success) {
      if (!silent && list && !confirmedOrdersCache.length) {
        list.innerHTML = '<p style="color:#b91c1c;">' + escHtml((r && r.message) || 'Could not load confirmed orders. Run supabase_stock_and_orders.sql first.') + '</p>';
      }
      return;
    }
    confirmedOrdersCache = Array.isArray(r.orders) ? r.orders : [];
    try { sessionStorage.setItem('readora_admin_orders_cache', JSON.stringify(confirmedOrdersCache.slice(0, 50))); } catch (_) {}
    updateOrderAndDeliveryStats();
    drawConfirmedOrders();
    drawDeliveriesPane();
  } catch (err) {
    if (!silent && list && !confirmedOrdersCache.length) {
      list.innerHTML = '<p style="color:#b91c1c;">Could not load confirmed orders.</p>';
    }
  }
}

let delivActiveFilter = 'all';
function setDelivFilter(val, btn) {
  delivActiveFilter = val || 'all';
  document.querySelectorAll('[data-deliv-filter]').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  drawDeliveriesPane();
}

function updateOrderAndDeliveryStats() {
  const active = confirmedOrdersCache.filter(o => o.status !== 'cancelled');
  const delivered = active.filter(o => !!o.is_delivered);
  if ($('statConfirmedOrders')) $('statConfirmedOrders').textContent = String(active.length);
  if ($('statDeliveries')) $('statDeliveries').textContent = String(delivered.length);
}

function drawDeliveriesPane() {
  const list = $('deliveriesList');
  if (!list) return;
  const activeAll = confirmedOrdersCache.filter(o => o.status !== 'cancelled');
  const doneAll = activeAll.filter(o => !!o.is_delivered);
  const pendAll = activeAll.filter(o => !o.is_delivered);
  const doneValue = doneAll.reduce((s, o) => s + (Number(o.total_bill) || 0), 0);

  if ($('delivSumTotal')) $('delivSumTotal').textContent = String(activeAll.length);
  if ($('delivSumDone')) $('delivSumDone').textContent = String(doneAll.length);
  if ($('delivSumPending')) $('delivSumPending').textContent = String(pendAll.length);
  if ($('delivSumValue')) $('delivSumValue').textContent = '₹' + doneValue.toFixed(2);

  if (!activeAll.length) {
    list.innerHTML = '<p style="color:#64748b;">No confirmed orders yet.</p>';
    return;
  }

  const q = ($('delivSearchInput') ? $('delivSearchInput').value : '').trim().toLowerCase();
  const shown = activeAll.filter(o => {
    if (delivActiveFilter === 'delivered' && !o.is_delivered) return false;
    if (delivActiveFilter === 'pending' && !!o.is_delivered) return false;
    if (!q) return true;
    const itemText = (Array.isArray(o.items) ? o.items : []).map(it => [it.book_title, it.shop_name, it.seller_code].join(' ')).join(' ');
    const hay = ['order #' + o.id, o.id, o.order_ref, o.payment_mode, o.customer_note, o.order_time_text, itemText].join(' ').toLowerCase();
    return hay.includes(q);
  });

  if (!shown.length) {
    list.innerHTML = '<p style="color:#64748b;">No orders match this delivery filter.</p>';
    return;
  }

  list.innerHTML = '';
  shown.forEach(o => {
    const card = el('div', 'card');
    const isDone = !!o.is_delivered;
    const payClass = o.payment_mode === 'Online' ? 'pill-online' : 'pill-cod';
    const items = Array.isArray(o.items) ? o.items : [];
    const delivTime = o.delivered_at ? new Date(o.delivered_at).toLocaleString() : '';

    let html = '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">'
      + '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">'
      + '<strong style="font-size:.96rem;">Order #' + o.id + '</strong>'
      + (o.order_ref ? '<span class="pill" style="background:#f1f5f9;color:#0f172a;border:1px solid #cbd5e1;">Ref: ' + escHtml(o.order_ref) + '</span>' : '')
      + '<span class="pill ' + payClass + '">' + escHtml(o.payment_mode || 'COD') + '</span>'
      + '<span class="pill ' + (isDone ? 'pill-deliv-yes' : 'pill-deliv-wait') + '">' + (isDone ? 'Delivered' : 'Pending Delivery') + '</span>'
      + '</div>'
      + '<label class="deliv-check-wrap ' + (isDone ? 'is-done' : '') + '">'
      + '<input type="checkbox" ' + (isDone ? 'checked' : '') + ' data-deliv-id="' + o.id + '">'
      + '<span>' + (isDone ? 'Delivery Done' : 'Mark Delivered') + '</span>'
      + '</label>'
      + '</div>'
      + '<div style="font-size:.82rem;color:#64748b;margin-top:6px;">'
      + 'Total: <strong>₹' + Number(o.total_bill || 0).toFixed(2) + '</strong>'
      + (o.order_time_text ? ' · Order Time: ' + escHtml(o.order_time_text) : '')
      + (delivTime ? ' · Delivered: ' + escHtml(delivTime) : '')
      + (o.customer_note ? '<br>Note: ' + escHtml(o.customer_note) : '')
      + '</div>';

    if (items.length) {
      html += '<ul class="co-order-items">';
      items.forEach(it => {
        html += '<li><span><strong>' + escHtml(it.book_title || 'Book') + '</strong> · ' + escHtml(it.shop_name || '') + (it.seller_code ? ' (' + escHtml(it.seller_code) + ')' : '') + '</span>'
          + '<span>Qty: <strong>' + (it.qty || 1) + '</strong></span></li>';
      });
      html += '</ul>';
    }

    card.innerHTML = html;
    const cb = card.querySelector('input[data-deliv-id]');
    if (cb) {
      cb.addEventListener('change', () => toggleOrderDelivery(o.id, cb.checked, cb));
    }
    list.appendChild(card);
  });
}

async function toggleOrderDelivery(orderId, delivered, cbEl) {
  const order = confirmedOrdersCache.find(o => String(o.id) === String(orderId));
  if (!order) return;
  const prevDelivered = !!order.is_delivered;
  const prevAt = order.delivered_at || null;

  // Instant optimistic UI update
  order.is_delivered = !!delivered;
  order.delivered_at = delivered ? new Date().toISOString() : null;
  updateOrderAndDeliveryStats();
  drawDeliveriesPane();
  drawConfirmedOrders();

  try {
    const r = await api('adminToggleOrderDelivery', { orderId: Number(orderId), delivered: !!delivered });
    if (!r || !r.success) {
      throw new Error((r && r.message) || 'Could not update delivery status.');
    }
    order.is_delivered = !!r.isDelivered;
    order.delivered_at = r.deliveredAt || order.delivered_at;
    try { sessionStorage.setItem('readora_admin_orders_cache', JSON.stringify(confirmedOrdersCache.slice(0, 50))); } catch (_) {}
    updateOrderAndDeliveryStats();
    drawDeliveriesPane();
    drawConfirmedOrders();
    toast(r.message || (delivered ? 'Marked as Delivered!' : 'Marked as Pending.'), 'ok');
  } catch (err) {
    // Revert on failure
    order.is_delivered = prevDelivered;
    order.delivered_at = prevAt;
    if (cbEl) cbEl.checked = prevDelivered;
    updateOrderAndDeliveryStats();
    drawDeliveriesPane();
    drawConfirmedOrders();
    toast((err && err.message) || 'Could not save delivery status.', 'err');
  }
}

let coActiveFilter = 'all';
let coDateMode = 'all';
let coLastFiltered = [];

function setCoFilter(val, btn) {
  coActiveFilter = val || 'all';
  document.querySelectorAll('.co-filter-pill').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  drawConfirmedOrders();
}

function setCoDateMode(modeVal, btn) {
  coDateMode = modeVal || 'all';
  document.querySelectorAll('.co-date-pill').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  if ($('coSpecificWrap')) $('coSpecificWrap').classList.toggle('hidden', coDateMode !== 'specific');
  if ($('coRangeWrap')) $('coRangeWrap').classList.toggle('hidden', coDateMode !== 'range');
  const todayStr = new Date().toISOString().slice(0, 10);
  if (coDateMode === 'specific' && $('coSpecificDate') && !$('coSpecificDate').value) $('coSpecificDate').value = todayStr;
  if (coDateMode === 'range') {
    if ($('coRangeTo') && !$('coRangeTo').value) $('coRangeTo').value = todayStr;
    if ($('coRangeFrom') && !$('coRangeFrom').value) {
      const d = new Date(); d.setDate(d.getDate() - 6);
      $('coRangeFrom').value = d.toISOString().slice(0, 10);
    }
  }
  drawConfirmedOrders();
}

function localYmd(dt) {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + d;
}

function orderMatchesDateFilter(o) {
  if (coDateMode === 'all') return true;
  if (!o.created_at) return false;
  const dt = new Date(o.created_at);
  if (isNaN(dt.getTime())) return false;
  const orderDay = localYmd(dt);
  const now = new Date();
  const todayDay = localYmd(now);

  if (coDateMode === 'daily') return orderDay === todayDay;
  if (coDateMode === 'weekly') {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay());
    const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6, 23, 59, 59, 999);
    return dt >= start && dt <= end;
  }
  if (coDateMode === 'monthly') {
    return dt.getFullYear() === now.getFullYear() && dt.getMonth() === now.getMonth();
  }
  if (coDateMode === 'specific') {
    const target = $('coSpecificDate') ? $('coSpecificDate').value : '';
    return !target || orderDay === target;
  }
  if (coDateMode === 'range') {
    const fromV = $('coRangeFrom') ? $('coRangeFrom').value : '';
    const toV = $('coRangeTo') ? $('coRangeTo').value : '';
    if (fromV && orderDay < fromV) return false;
    if (toV && orderDay > toV) return false;
    return true;
  }
  return true;
}

function renderCoSalesGraph(orders) {
  const box = $('coSalesGraph');
  if (!box) return;
  const active = orders.filter(o => o.status !== 'cancelled');
  if (!active.length) {
    box.innerHTML = '<div style="text-align:center;padding:36px 10px;color:#94a3b8;font-size:.85rem;">No sales data for this filter.</div>';
    return;
  }
  // Group by YYYY-MM-DD
  const byDay = {};
  active.forEach(o => {
    const dt = o.created_at ? new Date(o.created_at) : new Date();
    const key = isNaN(dt.getTime()) ? 'Unknown' : localYmd(dt);
    if (!byDay[key]) byDay[key] = { cod: 0, online: 0, count: 0 };
    const amt = Number(o.total_bill) || 0;
    if (String(o.payment_mode || 'COD') === 'Online') byDay[key].online += amt;
    else byDay[key].cod += amt;
    byDay[key].count++;
  });
  const keys = Object.keys(byDay).sort().slice(-12);
  const maxVal = Math.max(10, ...keys.map(k => byDay[k].cod + byDay[k].online));

  const W = 560, H = 200, padL = 46, padR = 14, padT = 18, padB = 34;
  const chartW = W - padL - padR, chartH = H - padT - padB;
  const slotW = chartW / Math.max(1, keys.length);
  const barW = Math.min(34, Math.max(12, slotW * 0.56));

  let svg = `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;font-family:system-ui,sans-serif;">`;
  svg += `<defs>
    <linearGradient id="gCod" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#fbbf24"/><stop offset="100%" stop-color="#d97706"/></linearGradient>
    <linearGradient id="gOnl" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#60a5fa"/><stop offset="100%" stop-color="#2563eb"/></linearGradient>
  </defs>`;
  // Gridlines
  for (let i = 0; i <= 4; i++) {
    const y = padT + (chartH * i) / 4;
    const val = Math.round(maxVal * (1 - i / 4));
    svg += `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#e2e8f0" stroke-dasharray="3,3"/>`;
    svg += `<text x="${padL - 6}" y="${y + 4}" text-anchor="end" font-size="10" fill="#64748b">₹${val}</text>`;
  }
  keys.forEach((k, idx) => {
    const d = byDay[k];
    const total = d.cod + d.online;
    const x = padL + idx * slotW + (slotW - barW) / 2;
    const hTotal = (total / maxVal) * chartH;
    const hCod = (d.cod / maxVal) * chartH;
    const hOnl = (d.online / maxVal) * chartH;
    const yCod = padT + chartH - hCod;
    const yOnl = yCod - hOnl;
    const lbl = k.length === 10 ? (k.slice(8, 10) + '/' + k.slice(5, 7)) : k;

    if (hCod > 0) {
      svg += `<rect x="${x}" y="${yCod}" width="${barW}" height="${hCod}" rx="3" fill="url(#gCod)"><title>${k} · COD: ₹${d.cod.toFixed(2)}</title></rect>`;
    }
    if (hOnl > 0) {
      svg += `<rect x="${x}" y="${yOnl}" width="${barW}" height="${hOnl}" rx="3" fill="url(#gOnl)"><title>${k} · Online: ₹${d.online.toFixed(2)}</title></rect>`;
    }
    svg += `<text x="${x + barW / 2}" y="${Math.max(11, padT + chartH - hTotal - 5)}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#0f172a">₹${Math.round(total)}</text>`;
    svg += `<text x="${x + barW / 2}" y="${H - 12}" text-anchor="middle" font-size="10" fill="#475569">${lbl}</text>`;
  });
  svg += `</svg>`;
  box.innerHTML = svg;
}

const _sellerLookupByBookId = {};
let _sellerLookupInFlight = false;

function _resolveSellerForItem(it) {
  let code = String(it.seller_code || '').trim();
  let shop = String(it.shop_name || '').trim();
  const em = String(it.seller_email || it.email || '').trim().toLowerCase();
  const bid = String(it.book_id || it.bookId || '').trim();

  if (!shop && em && Array.isArray(sellers)) {
    const s = sellers.find(x => String(x.email || '').trim().toLowerCase() === em);
    if (s) {
      shop = String(s.shopName || s.name || '').trim();
      if (!code) code = String(s.seller_code || s.sellerCode || '').trim();
    }
  }
  if (!shop && code && Array.isArray(sellers)) {
    const s = sellers.find(x => String(x.seller_code || x.sellerCode || '').trim() === code);
    if (s) shop = String(s.shopName || s.name || '').trim();
  }
  if (!shop && bid && Array.isArray(books)) {
    const b = books.find(x => String(x.id || x.book_id || '') === bid);
    if (b) {
      shop = String(b.shop_name || '').trim();
      if (!code) code = String(b.seller_code || '').trim();
    }
  }
  if (!shop && bid && _sellerLookupByBookId[bid]) {
    shop = _sellerLookupByBookId[bid].shop || '';
    if (!code) code = _sellerLookupByBookId[bid].code || '';
  }
  return { code, shop: shop || 'Unknown Seller', missingLookup: (!shop && !!bid && !_sellerLookupByBookId[bid]) };
}

function renderCoSellerPayouts(orders) {
  const body = $('coSellerPayoutBody');
  const tag = $('coSellerCountTag');
  if (!body) return;
  const active = orders.filter(o => o.status !== 'cancelled');
  const map = {};
  const missingBookIds = new Set();
  active.forEach(o => {
    const isOnline = String(o.payment_mode || '') === 'Online';
    const items = Array.isArray(o.items) ? o.items : [];
    const seenOrdersForSeller = new Set();
    items.forEach(it => {
      const resolved = _resolveSellerForItem(it);
      if (resolved.missingLookup) missingBookIds.add(String(it.book_id || it.bookId));
      const code = resolved.code;
      const shop = resolved.shop;
      const key = code || shop;
      if (!map[key]) map[key] = { shop, code, orders: 0, qty: 0, cod: 0, online: 0, total: 0 };
      const qty = Math.max(1, Number(it.qty) || 1);
      const lineAmt = Number(it.line_total) || ((Number(it.unit_price) || 0) * qty);
      map[key].qty += qty;
      if (isOnline) map[key].online += lineAmt;
      else map[key].cod += lineAmt;
      map[key].total += lineAmt;
      if (!seenOrdersForSeller.has(key)) {
        map[key].orders++;
        seenOrdersForSeller.add(key);
      }
    });
  });
  if (missingBookIds.size > 0 && !_sellerLookupInFlight && typeof fetchBooksByIdsFast === 'function') {
    _sellerLookupInFlight = true;
    fetchBooksByIdsFast(Array.from(missingBookIds)).then(found => {
      (Array.isArray(found) ? found : []).forEach(b => {
        const k = String(b.book_id || b.id || '');
        if (k) {
          _sellerLookupByBookId[k] = {
            shop: String(b.shop_name || '').trim(),
            code: String(b.seller_code || '').trim()
          };
        }
      });
      missingBookIds.forEach(id => {
        if (!_sellerLookupByBookId[id]) _sellerLookupByBookId[id] = { shop: '', code: '' };
      });
      _sellerLookupInFlight = false;
      renderCoSellerPayouts(orders);
    }).catch(() => { _sellerLookupInFlight = false; });
  }
  const rows = Object.values(map).sort((a, b) => b.total - a.total);
  if (tag) tag.textContent = rows.length ? (rows.length + ' seller(s)') : '';
  if (!rows.length) {
    body.innerHTML = '<div style="text-align:center;padding:30px 10px;color:#94a3b8;font-size:.84rem;">No seller sales in this filter.</div>';
    return;
  }
  const topMax = Math.max(1, rows[0].total);
  let html = '<table class="co-payout-table"><thead><tr><th>Seller</th><th>Qty</th><th>COD</th><th>Online</th><th>Total</th></tr></thead><tbody>';
  rows.forEach(r => {
    const pct = Math.min(100, Math.round((r.total / topMax) * 100));
    html += `<tr>
      <td><strong>${escHtml(r.shop)}</strong>${r.code ? ' <small style="color:#64748b">(' + escHtml(r.code) + ')</small>' : ''}
        <div class="co-payout-bar"><span style="width:${pct}%"></span></div>
      </td>
      <td>${r.qty}</td>
      <td style="color:#b45309;font-weight:600;">₹${r.cod.toFixed(0)}</td>
      <td style="color:#1d4ed8;font-weight:600;">₹${r.online.toFixed(0)}</td>
      <td><strong>₹${r.total.toFixed(0)}</strong></td>
    </tr>`;
  });
  html += '</tbody></table>';
  body.innerHTML = html;
}

function exportConfirmedOrdersCsv() {
  if (!coLastFiltered.length) return toast('No orders in current filter to export.', 'err');
  const escCsv = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  const lines = [['Order #', 'Order Ref', 'Saved Date', 'Order Time', 'Status', 'Delivery Status', 'Delivered At', 'Payment Mode', 'Customer Note', 'Book Title', 'Seller Code', 'Shop Name', 'Qty', 'Unit Price', 'Line Total', 'Order Total Bill'].map(escCsv).join(',')];
  coLastFiltered.forEach(o => {
    const saved = o.created_at ? new Date(o.created_at).toLocaleString('en-IN') : '';
    const items = Array.isArray(o.items) && o.items.length ? o.items : [{}];
    items.forEach(it => {
      const qty = it.qty || '';
      const unit = it.unit_price != null ? Number(it.unit_price).toFixed(2) : '';
      const line = it.line_total != null ? Number(it.line_total).toFixed(2) : '';
      lines.push([
        '#' + o.id,
        o.order_ref || '',
        saved,
        o.order_time_text || '',
        o.status || 'confirmed',
        o.status === 'cancelled' ? 'Cancelled' : (o.is_delivered ? 'Delivered' : 'Pending'),
        o.delivered_at ? new Date(o.delivered_at).toLocaleString('en-IN') : '',
        o.payment_mode || 'COD',
        o.customer_note || '',
        it.book_title || '',
        it.seller_code || '',
        it.shop_name || '',
        qty,
        unit,
        line,
        Number(o.total_bill || 0).toFixed(2)
      ].map(escCsv).join(','));
    });
  });
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'readora-orders-' + coActiveFilter + '-' + coDateMode + '-' + new Date().toISOString().slice(0, 10) + '.csv';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  toast('CSV exported (' + coLastFiltered.length + ' orders)!', 'ok');
}

const WA_NOTIFIED_KEY = 'readora_wa_notified_v1';
function getWaNotifiedMap() {
  try { return JSON.parse(localStorage.getItem(WA_NOTIFIED_KEY) || '{}') || {}; } catch (_) { return {}; }
}
function markWaNotifiedKey(key) {
  if (!key) return;
  try {
    const map = getWaNotifiedMap();
    map[key] = Date.now();
    localStorage.setItem(WA_NOTIFIED_KEY, JSON.stringify(map));
  } catch (_) {}
}

async function notifySellerOutOfStock(bookTitle, sellerCode, shopName, sellerEmail, notifyKey, btnEl) {
  try {
    if (!Array.isArray(sellers) || !sellers.length) {
      const r = await api('adminListSellers');
      if (r && r.success && Array.isArray(r.sellers)) sellers = r.sellers;
    }
    const codeNorm = String(sellerCode || '').trim().toUpperCase();
    const emailNorm = String(sellerEmail || '').trim().toLowerCase();
    const shopNorm = String(shopName || '').trim().toLowerCase();
    const match = (sellers || []).find(s =>
      (codeNorm && String(s.sellerCode || '').trim().toUpperCase() === codeNorm) ||
      (emailNorm && String(s.email || '').trim().toLowerCase() === emailNorm) ||
      (shopNorm && String(s.shopName || '').trim().toLowerCase() === shopNorm)
    );
    const digits = String((match && match.phone) || '').replace(/\D/g, '');
    if (!digits || digits.length < 10) {
      return toast('Seller phone number not found for ' + (shopName || sellerCode || 'this seller') + '.', 'err');
    }
    const waPhone = digits.length === 10 ? ('91' + digits) : digits;
    const msg = `Hello ${shopName || (match && match.name) || 'Seller'},\n\nYour book "${bookTitle}" on Readora is now *Out of Stock* (0 copies left after a confirmed order).\n\nPlease log in to your Readora Seller Panel → *Out of Stock* tab to refill the stock quantity so customers can order it again.\n\n— Readora Admin`;
    window.open('https://wa.me/' + waPhone + '?text=' + encodeURIComponent(msg), '_blank', 'noopener');
    markWaNotifiedKey(notifyKey);
    if (btnEl) {
      btnEl.classList.add('notified');
      btnEl.innerHTML = '<i class="fa-solid fa-check"></i> Notified';
    }
  } catch (err) {
    toast('Could not open WhatsApp: ' + (err.message || err), 'err');
  }
}

function drawConfirmedOrders() {
  const list = $('confirmedOrdersList');
  if (!list) return;

  const q = ($('coSearchInput') ? $('coSearchInput').value : '').trim().toLowerCase();
  const filtered = confirmedOrdersCache.filter(o => {
    const isCancelled = o.status === 'cancelled';
    if (coActiveFilter === 'cancelled' && !isCancelled) return false;
    if (coActiveFilter === 'COD' && (isCancelled || String(o.payment_mode || 'COD') !== 'COD')) return false;
    if (coActiveFilter === 'Online' && (isCancelled || String(o.payment_mode || '') !== 'Online')) return false;
    if (!orderMatchesDateFilter(o)) return false;
    if (!q) return true;
    const itemText = (Array.isArray(o.items) ? o.items : []).map(it =>
      [it.book_title, it.shop_name, it.seller_code, it.book_id].join(' ')
    ).join(' ');
    const hay = ['order #' + o.id, o.id, o.order_ref, o.payment_mode, o.customer_note, o.order_time_text, itemText].join(' ').toLowerCase();
    return hay.includes(q);
  });
  coLastFiltered = filtered;
  renderCoSalesGraph(filtered);
  renderCoSellerPayouts(filtered);

  const statBase = coActiveFilter === 'cancelled'
    ? filtered
    : filtered.filter(o => o.status !== 'cancelled');
  const sumTotal = statBase.reduce((s, o) => s + (Number(o.total_bill) || 0), 0);
  const sumCod = statBase.filter(o => String(o.payment_mode || 'COD') !== 'Online').reduce((s, o) => s + (Number(o.total_bill) || 0), 0);
  const sumOnline = statBase.filter(o => String(o.payment_mode || '') === 'Online').reduce((s, o) => s + (Number(o.total_bill) || 0), 0);

  if ($('coSumCountLabel')) {
    $('coSumCountLabel').textContent = coActiveFilter === 'COD' ? 'COD Orders'
      : (coActiveFilter === 'Online' ? 'Online Orders'
      : (coActiveFilter === 'cancelled' ? 'Cancelled Orders' : 'Confirmed Orders'));
  }
  if ($('coSumTotalLabel')) {
    $('coSumTotalLabel').textContent = coActiveFilter === 'COD' ? 'COD Total Income'
      : (coActiveFilter === 'Online' ? 'Online Total Income'
      : (coActiveFilter === 'cancelled' ? 'Cancelled Amount' : 'Total Sales'));
  }
  if ($('coSumCount')) $('coSumCount').textContent = String(statBase.length);
  if ($('coSumTotal')) $('coSumTotal').textContent = '₹' + sumTotal.toFixed(2);
  if ($('coSumCod')) $('coSumCod').textContent = '₹' + sumCod.toFixed(2);
  if ($('coSumOnline')) $('coSumOnline').textContent = '₹' + sumOnline.toFixed(2);

  if (!confirmedOrdersCache.length) {
    list.innerHTML = '<p style="color:#64748b;">No confirmed orders yet.</p>';
    return;
  }

  if (!filtered.length) {
    list.innerHTML = '<p style="color:#64748b;">No orders match your filter/search.</p>';
    return;
  }

  list.innerHTML = '';
  filtered.forEach(o => {
    const card = el('div', 'card');
    const isCancelled = o.status === 'cancelled';
    const payClass = o.payment_mode === 'Online' ? 'pill-online' : 'pill-cod';
    const stClass = isCancelled ? 'pill-bad' : 'pill-ok';
    const items = Array.isArray(o.items) ? o.items : [];
    const when = o.created_at ? new Date(o.created_at).toLocaleString() : '';

    let inner = '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">'
      + '<strong style="font-size:.96rem;">Order #' + o.id + '</strong>'
      + '<div style="display:flex;gap:6px;flex-wrap:wrap;">'
      + (o.order_ref ? '<span class="pill" style="background:#f1f5f9;color:#0f172a;border:1px solid #cbd5e1;">Ref: ' + escHtml(o.order_ref) + '</span>' : '')
      + '<span class="pill ' + payClass + '">' + escHtml(o.payment_mode || 'COD') + '</span>'
      + '<span class="pill ' + stClass + '">' + (isCancelled ? 'Cancelled (Stock Restored)' : 'Confirmed') + '</span>'
      + (!isCancelled ? ('<span class="pill ' + (o.is_delivered ? 'pill-deliv-yes' : 'pill-deliv-wait') + '">' + (o.is_delivered ? 'Delivered' : 'Pending Delivery') + '</span>') : '')
      + '</div></div>'
      + '<div style="font-size:.82rem;color:#64748b;margin-top:4px;">'
      + 'Total: <strong>₹' + Number(o.total_bill || 0).toFixed(2) + '</strong>'
      + (o.order_time_text ? ' · Order Time: ' + escHtml(o.order_time_text) : '')
      + (when ? ' · Saved: ' + escHtml(when) : '')
      + (o.customer_note ? '<br>Note: ' + escHtml(o.customer_note) : '')
      + '</div>';

    if (items.length) {
      inner += '<ul class="co-order-items">';
      items.forEach(it => {
        const stockMove = (it.stock_before !== null && it.stock_before !== undefined && it.stock_after !== null && it.stock_after !== undefined)
          ? (' (Stock: ' + it.stock_before + ' → ' + it.stock_after + ')')
          : '';
        const hitZero = !isCancelled && it.stock_after !== null && it.stock_after !== undefined && Number(it.stock_after) <= 0;
        const waKey = [o.id, it.book_id || it.book_title || '', it.seller_code || it.shop_name || ''].join('|');
        const alreadyNotified = hitZero && !!getWaNotifiedMap()[waKey];
        const waBtnHtml = hitZero
          ? ' <button type="button" class="btn-wa-notify' + (alreadyNotified ? ' notified' : '') + '" data-wa-key="' + escHtml(waKey) + '" data-wa-title="' + escHtml(it.book_title || 'Book') + '" data-wa-code="' + escHtml(it.seller_code || '') + '" data-wa-shop="' + escHtml(it.shop_name || '') + '" data-wa-email="' + escHtml(it.seller_email || '') + '">' + (alreadyNotified ? '<i class="fa-solid fa-check"></i> Notified' : '<i class="fa-brands fa-whatsapp"></i> Notify Seller') + '</button>'
          : '';
        inner += '<li class="co-item-row">'
          + '<div class="co-item-title"><strong>' + escHtml(it.book_title || 'Book') + '</strong></div>'
          + '<div class="co-item-seller">' + (it.author ? escHtml(it.author) + ' · ' : '') + escHtml(it.shop_name || 'Seller') + (it.seller_code ? ' (' + escHtml(it.seller_code) + ')' : '') + '</div>'
          + '<div class="co-item-qty-bar">'
          +   '<span class="co-item-qty-left">Qty: <strong>' + (it.qty || 1) + '</strong>' + escHtml(stockMove) + '</span>'
          +   (waBtnHtml ? '<span class="co-item-wa-right">' + waBtnHtml + '</span>' : '')
          + '</div>'
          + '</li>';
      });
      inner += '</ul>';
    }

    if (!isCancelled) {
      inner += '<div style="margin-top:12px;">'
        + '<button type="button" class="btn btn-ghost" style="color:#b91c1c;border-color:#fecaca;" onclick="cancelConfirmedOrder(' + o.id + ', this)">'
        + '<i class="fa-solid fa-rotate-left"></i> Cancel / Return &amp; Restore Stock</button></div>';
    }
    card.innerHTML = inner;
    card.querySelectorAll('.btn-wa-notify').forEach(wb => {
      wb.addEventListener('click', () => notifySellerOutOfStock(
        wb.getAttribute('data-wa-title') || '',
        wb.getAttribute('data-wa-code') || '',
        wb.getAttribute('data-wa-shop') || '',
        wb.getAttribute('data-wa-email') || '',
        wb.getAttribute('data-wa-key') || '',
        wb
      ));
    });
    list.appendChild(card);
  });
}

async function cancelConfirmedOrder(orderId, btn) {
  if (!confirm('Cancel Order #' + orderId + ' and restore its book quantities back to stock?')) return;
  if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spin"></span>Restoring stock...'; }
  try {
    const r = await api('adminCancelConfirmedOrder', { id: orderId });
    toast((r && r.message) || (r && r.success ? 'Order cancelled & stock restored!' : 'Cancel failed.'), (r && r.success) ? 'ok' : 'err');
    if (r && r.success) {
      loadConfirmedOrders();
      if (books.length) loadBooks();
    } else if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<i class="fa-solid fa-rotate-left"></i> Cancel / Return &amp; Restore Stock';
    }
  } catch (err) {
    toast('Error cancelling order.', 'err');
    if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fa-solid fa-rotate-left"></i> Cancel / Return &amp; Restore Stock'; }
  }
}

function escHtml(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
setTimeout(() => { if (typeof loadConfirmedOrders === 'function') loadConfirmedOrders(); }, 400);



/* ================= OFFERS & COUPONS MANAGEMENT ================= */

function getSupabaseProxyEndpoint() {
  try {
    if (typeof location !== 'undefined' && ((location.hostname && location.hostname.includes('netlify')) || (location.port === '8888' && (location.hostname === 'localhost' || location.hostname === '127.0.0.1')))) {
      return '/.netlify/functions/supabase-proxy';
    }
  } catch (_) {}
  return 'https://readora-onlinebookstore.netlify.app/.netlify/functions/supabase-proxy';
}

var SB_PROMO_URL = (typeof SUPABASE_URL !== 'undefined' && SUPABASE_URL) || window.SUPABASE_URL || 'https://bxivghromqjuzrsatisk.supabase.co';
var SB_PROMO_KEY = (typeof SUPABASE_ANON_KEY !== 'undefined' && SUPABASE_ANON_KEY) || window.SUPABASE_ANON_KEY || 'sb_publishable_dxdXuhBao3X1D5n9PO_gqA_5Jr-ycXm';

async function sbDirectPromo(action, payload = {}) {
  const req = async (path, method = 'GET', bodyObj = null, extraHeaders = {}) => {
    const sbUrl = SB_PROMO_URL || 'https://bxivghromqjuzrsatisk.supabase.co';
    const sbKey = SB_PROMO_KEY || 'sb_publishable_dxdXuhBao3X1D5n9PO_gqA_5Jr-ycXm';
    const res = await fetch(`${sbUrl}/rest/v1/${path}`, {
      method,
      headers: {
        apikey: sbKey,
        'Content-Type': 'application/json',
        ...extraHeaders
      },
      cache: 'no-store',
      body: bodyObj ? JSON.stringify(bodyObj) : undefined
    });
    const text = await res.text();
    let parsed = null;
    try { parsed = text ? JSON.parse(text) : null; } catch { parsed = text; }
    if (!res.ok) {
      throw new Error((parsed && parsed.message) || `Supabase error ${res.status}`);
    }
    return parsed;
  };

  if (action === 'adminListOffers') {
    const rows = await req('offers?select=*&order=sort_order.asc,id.desc', 'GET');
    return { success: true, offers: Array.isArray(rows) ? rows : [] };
  }
  if (action === 'adminSaveOffer') {
    const title = String(payload.title || '').trim();
    if (!title) return { success: false, message: 'Offer title is required.' };
    const row = {
      title,
      subtitle: String(payload.subtitle || '').trim(),
      badge_text: String(payload.badge_text || '').trim(),
      coupon_code: String(payload.coupon_code || '').trim().toUpperCase(),
      theme_color: String(payload.theme_color || 'emerald').trim() || 'emerald',
      sort_order: Number.isFinite(Number(payload.sort_order)) ? parseInt(payload.sort_order, 10) : 0,
      is_active: payload.is_active !== false,
      updated_at: new Date().toISOString()
    };
    if (payload.id) {
      const rows = await req(`offers?id=eq.${encodeURIComponent(payload.id)}`, 'PATCH', row, { Prefer: 'return=representation' });
      return { success: true, offer: (rows && rows[0]) || null, message: 'Offer updated.' };
    }
    const rows = await req('offers', 'POST', row, { Prefer: 'return=representation' });
    return { success: true, offer: (rows && rows[0]) || null, message: 'Offer created.' };
  }
  if (action === 'adminToggleOffer') {
    const isActive = !!payload.is_active;
    const rows = await req(`offers?id=eq.${encodeURIComponent(payload.id)}`, 'PATCH', { is_active: isActive, updated_at: new Date().toISOString() }, { Prefer: 'return=representation' });
    return { success: true, offer: (rows && rows[0]) || null, message: isActive ? 'Offer turned ON.' : 'Offer turned OFF.' };
  }
  if (action === 'adminDeleteOffer') {
    await req(`offers?id=eq.${encodeURIComponent(payload.id)}`, 'DELETE');
    return { success: true, message: 'Offer deleted.' };
  }

  if (action === 'adminListCoupons') {
    const rows = await req('coupons?select=*&order=code.asc', 'GET');
    return { success: true, coupons: Array.isArray(rows) ? rows : [] };
  }
  if (action === 'adminSaveCoupon') {
    const code = String(payload.code || '').trim().toUpperCase();
    if (!code) return { success: false, message: 'Coupon code is required.' };
    const row = {
      code,
      description: String(payload.description || '').trim(),
      discount_type: payload.discount_type === 'flat' ? 'flat' : 'percent',
      discount_value: Math.max(0, Number(payload.discount_value || 0)),
      min_order_amount: Math.max(0, Number(payload.min_order_amount ?? payload.min_order ?? 0)),
      max_discount: payload.max_discount !== '' && payload.max_discount !== null && payload.max_discount !== undefined ? Math.max(0, Number(payload.max_discount)) : null,
      expires_at: payload.expires_at ? String(payload.expires_at).trim() : null,
      active: payload.active !== undefined ? !!payload.active : (payload.is_active !== false),
      updated_at: new Date().toISOString()
    };
    const origCode = String(payload.orig_code || '').trim().toUpperCase();
    if (origCode) {
      const rows = await req(`coupons?code=eq.${encodeURIComponent(origCode)}`, 'PATCH', row, { Prefer: 'return=representation' });
      return { success: true, coupon: (rows && rows[0]) || null, message: 'Coupon updated.' };
    }
    const rows = await req('coupons', 'POST', row, { Prefer: 'return=representation' });
    return { success: true, coupon: (rows && rows[0]) || null, message: 'Coupon created.' };
  }
  if (action === 'adminToggleCoupon') {
    const code = String(payload.code || '').trim().toUpperCase();
    const isActive = payload.active !== undefined ? !!payload.active : !!payload.is_active;
    const rows = await req(`coupons?code=eq.${encodeURIComponent(code)}`, 'PATCH', { active: isActive, updated_at: new Date().toISOString() }, { Prefer: 'return=representation' });
    return { success: true, coupon: (rows && rows[0]) || null, message: isActive ? 'Coupon turned ON.' : 'Coupon turned OFF.' };
  }
  if (action === 'adminDeleteCoupon') {
    const code = String(payload.code || '').trim().toUpperCase();
    await req(`coupons?code=eq.${encodeURIComponent(code)}`, 'DELETE');
    return { success: true, message: 'Coupon deleted.' };
  }
  throw new Error('Unsupported promo action: ' + action);
}

async function proxyAdmin(action, payload = {}) {
  return sbDirectPromo(action, payload);
}

var OFFER_THEME_COLORS = {
  emerald: { label: 'Emerald', hex: '#10b981' },
  amber: { label: 'Amber', hex: '#f59e0b' },
  blue: { label: 'Blue', hex: '#3b82f6' },
  rose: { label: 'Rose', hex: '#f43f5e' },
  violet: { label: 'Violet', hex: '#8b5cf6' }
};

async function loadOffers() {
  const box = $('listOffers');
  if (box) box.innerHTML = '<div class="empty"><i class="fa-solid fa-spinner fa-spin"></i> Loading offers...</div>';
  const btnIcon = document.querySelector('#paneOffers .toolbar-icon-btn i.fa-rotate');
  if (btnIcon) btnIcon.classList.add('fa-spin');
  try {
    const r = await proxyAdmin('adminListOffers');
    if (!r || !r.success) {
      const msg = (r && r.code === 'auth') ? 'Netlify supabase-proxy.js needs to be deployed (or session expired).' : ((r && r.message) || 'Could not load offers. Run supabase_offers_and_coupons.sql first.'); if (box) box.innerHTML = `<div class="empty">${escHtml(msg)}</div>`;
      return;
    }
    offersList = Array.isArray(r.offers) ? r.offers : [];
    const activeCount = offersList.filter(o => !!o.is_active).length;
    if ($('statOffers')) $('statOffers').textContent = String(offersList.length);
    drawOffers();
  } catch (err) {
    if (box) box.innerHTML = `<div class="empty">${escHtml(err.message || 'Failed to load offers.')}</div>`;
  } finally {
    if (btnIcon) btnIcon.classList.remove('fa-spin');
  }
}

function drawOffers() {
  const box = $('listOffers');
  if (!box) return;
  box.innerHTML = '';
  const q = ($('qOffers')?.value || '').trim().toLowerCase();
  const list = offersList.filter(o => !q || [o.title, o.subtitle, o.badge_text, o.coupon_code].some(v => String(v || '').toLowerCase().includes(q)));
  if (!list.length) {
    box.innerHTML = '<div class="empty">No offers found. Click "+ Add Offer" to create one.</div>';
    return;
  }
  list.forEach(o => {
    const card = el('div', 'card');
    const isOn = !!o.is_active;
    const theme = OFFER_THEME_COLORS[o.theme_color] || OFFER_THEME_COLORS.emerald;

    const head = el('div', 'promo-card-head');
    const left = el('div', '');
    if (o.badge_text) {
      const badge = el('span', 'promo-badge' + (isOn ? '' : ' off'), o.badge_text);
      badge.style.marginBottom = '6px';
      left.appendChild(badge);
    }
    const h3 = el('h3', '', o.title || 'Untitled Offer');
    left.appendChild(h3);

    const toggleWrap = el('div', 'promo-toggle-wrap');
    const stateLbl = el('span', 'promo-state-lbl ' + (isOn ? 'on' : 'off'), isOn ? 'ON' : 'OFF');
    const swLbl = document.createElement('label');
    swLbl.className = 'switch-toggle';
    swLbl.title = isOn ? 'Turn Offer OFF' : 'Turn Offer ON';
    const chk = document.createElement('input');
    chk.type = 'checkbox';
    chk.checked = isOn;
    chk.onchange = () => toggleOfferActive(o.id, chk.checked, chk, stateLbl);
    const slider = el('span', 'switch-slider');
    swLbl.append(chk, slider);
    toggleWrap.append(stateLbl, swLbl);
    head.append(left, toggleWrap);
    card.appendChild(head);

    if (o.subtitle) card.appendChild(row('fa-align-left', o.subtitle));

    const meta = el('div', 'promo-meta-row');
    if (o.coupon_code) {
      const cp = el('span', 'coupon-code-pill');
      cp.innerHTML = `<i class="fa-solid fa-ticket"></i> ${escHtml(o.coupon_code)}`;
      meta.appendChild(cp);
    }
    const th = el('span', 'promo-theme-chip');
    th.innerHTML = `<i class="promo-theme-dot" style="background:${theme.hex}"></i> ${theme.label} &bull; Order: ${Number(o.sort_order || 0)}`;
    meta.appendChild(th);
    card.appendChild(meta);

    const acts = el('div', 'acts');
    const bEdit = el('button', 'btn btn-ghost btn-sm');
    bEdit.innerHTML = '<i class="fa-solid fa-pen"></i> Edit';
    bEdit.onclick = () => openOfferModal(o);
    const bDel = el('button', 'btn btn-danger btn-sm');
    bDel.innerHTML = '<i class="fa-solid fa-trash"></i> Delete';
    bDel.onclick = () => deleteOfferItem(o.id, o.title);
    acts.append(bEdit, bDel);
    card.appendChild(acts);
    box.appendChild(card);
  });
}

async function toggleOfferActive(id, nextState, chkEl, lblEl) {
  if (chkEl) chkEl.disabled = true;
  try {
    const r = await proxyAdmin('adminToggleOffer', { id, is_active: nextState });
    if (!r || !r.success) {
      if (chkEl) chkEl.checked = !nextState;
      toast((r && r.message) || 'Could not update offer status.', 'err');
      return;
    }
    const target = offersList.find(x => String(x.id) === String(id));
    if (target) target.is_active = nextState;
    if (lblEl) {
      lblEl.textContent = nextState ? 'ON' : 'OFF';
      lblEl.className = 'promo-state-lbl ' + (nextState ? 'on' : 'off');
    }
    const activeCount = offersList.filter(o => !!o.is_active).length;
    if ($('statOffers')) $('statOffers').textContent = String(offersList.length);
    toast(r.message || (nextState ? 'Offer turned ON' : 'Offer turned OFF'), 'ok');
    drawOffers();
  } catch (err) {
    if (chkEl) chkEl.checked = !nextState;
    toast(err.message || 'Error toggling offer.', 'err');
  } finally {
    if (chkEl) chkEl.disabled = false;
  }
}

function openOfferModal(offerObj = null) {
  const isEdit = !!(offerObj && offerObj.id);
  const wrap = el('div', 'modal-form-grid');
  wrap.innerHTML = `
    <div>
      <label>Offer Title *</label>
      <input id="mOfferTitle" placeholder="e.g. Festive Book Sale" value="${escHtml(offerObj?.title || '')}">
    </div>
    <div>
      <label>Subtitle / Offer Details</label>
      <textarea id="mOfferSubtitle" rows="2" placeholder="e.g. Flat 15% OFF on orders above ₹499">${escHtml(offerObj?.subtitle || '')}</textarea>
    </div>
    <div class="modal-form-row2">
      <div>
        <label>Badge Text</label>
        <input id="mOfferBadge" placeholder="e.g. LIMITED OFFER" value="${escHtml(offerObj?.badge_text || '')}">
      </div>
      <div>
        <label>Linked Coupon Code (Optional)</label>
        <input id="mOfferCoupon" placeholder="e.g. READORA10" style="text-transform:uppercase;" value="${escHtml(offerObj?.coupon_code || '')}">
      </div>
    </div>
    <div class="modal-form-row2">
      <div>
        <label>Theme Color</label>
        <select id="mOfferTheme">
          <option value="emerald">Emerald</option>
          <option value="amber">Amber</option>
          <option value="blue">Blue</option>
          <option value="rose">Rose</option>
          <option value="violet">Violet</option>
        </select>
      </div>
      <div>
        <label>Sort Order</label>
        <input id="mOfferSort" type="number" value="${Number(offerObj?.sort_order ?? 0)}">
      </div>
    </div>
    <label style="display:flex;align-items:center;gap:8px;cursor:pointer;margin-top:4px;">
      <input type="checkbox" id="mOfferActive" ${offerObj ? (offerObj.is_active ? 'checked' : '') : 'checked'} style="width:auto;">
      <span>Active (Show on Storefront)</span>
    </label>
  `;
  const themeSel = wrap.querySelector('#mOfferTheme');
  if (themeSel && offerObj?.theme_color) themeSel.value = offerObj.theme_color;

  const btnCancel = el('button', 'btn btn-ghost', 'Cancel');
  btnCancel.onclick = closeModal;
  const btnSave = el('button', 'btn btn-primary', isEdit ? 'Save Changes' : 'Create Offer');
  btnSave.onclick = async () => {
    const title = ($('mOfferTitle')?.value || '').trim();
    if (!title) return toast('Please enter an offer title.', 'err');
    btnSave.disabled = true;
    btnSave.textContent = 'Saving...';
    try {
      const r = await proxyAdmin('adminSaveOffer', {
        id: isEdit ? offerObj.id : undefined,
        title,
        subtitle: ($('mOfferSubtitle')?.value || '').trim(),
        badge_text: ($('mOfferBadge')?.value || '').trim(),
        coupon_code: ($('mOfferCoupon')?.value || '').trim().toUpperCase(),
        theme_color: ($('mOfferTheme')?.value || 'emerald'),
        sort_order: parseInt($('mOfferSort')?.value || '0', 10) || 0,
        is_active: !!$('mOfferActive')?.checked
      });
      if (!r || !r.success) {
        toast((r && r.message) || 'Could not save offer.', 'err');
        btnSave.disabled = false;
        btnSave.textContent = isEdit ? 'Save Changes' : 'Create Offer';
        return;
      }
      toast(r.message || 'Offer saved!', 'ok');
      closeModal();
      loadOffers();
    } catch (err) {
      toast(err.message || 'Error saving offer.', 'err');
      btnSave.disabled = false;
      btnSave.textContent = isEdit ? 'Save Changes' : 'Create Offer';
    }
  };
  openModal(isEdit ? 'Edit Offer' : 'Add New Offer', wrap, [btnCancel, btnSave]);
}

async function deleteOfferItem(id, title) {
  if (!confirm(`Delete offer "${title}"?`)) return;
  try {
    const r = await proxyAdmin('adminDeleteOffer', { id });
    if (!r || !r.success) return toast((r && r.message) || 'Could not delete offer.', 'err');
    toast('Offer deleted.', 'ok');
    loadOffers();
  } catch (err) {
    toast(err.message || 'Error deleting offer.', 'err');
  }
}

async function loadCoupons() {
  const box = $('listCoupons');
  if (box) box.innerHTML = '<div class="empty"><i class="fa-solid fa-spinner fa-spin"></i> Loading coupons...</div>';
  const btnIcon = document.querySelector('#paneCoupons .toolbar-icon-btn i.fa-rotate');
  if (btnIcon) btnIcon.classList.add('fa-spin');
  try {
    const r = await proxyAdmin('adminListCoupons');
    if (!r || !r.success) {
      const msg = (r && r.code === 'auth') ? 'Netlify supabase-proxy.js needs to be deployed (or session expired).' : ((r && r.message) || 'Could not load coupons. Run supabase_offers_and_coupons.sql first.'); if (box) box.innerHTML = `<div class="empty">${escHtml(msg)}</div>`;
      return;
    }
    couponsList = Array.isArray(r.coupons) ? r.coupons : [];
    const activeCount = couponsList.filter(c => !!(c.active !== undefined ? c.active : c.is_active)).length;
    if ($('statCoupons')) $('statCoupons').textContent = String(couponsList.length);
    drawCoupons();
  } catch (err) {
    if (box) box.innerHTML = `<div class="empty">${escHtml(err.message || 'Failed to load coupons.')}</div>`;
  } finally {
    if (btnIcon) btnIcon.classList.remove('fa-spin');
  }
}

function drawCoupons() {
  const box = $('listCoupons');
  if (!box) return;
  box.innerHTML = '';
  const q = ($('qCoupons')?.value || '').trim().toLowerCase();
  const list = couponsList.filter(c => !q || [c.code, c.description, c.discount_type].some(v => String(v || '').toLowerCase().includes(q)));
  if (!list.length) {
    box.innerHTML = '<div class="empty">No coupons found. Click "+ Add Coupon" to create one.</div>';
    return;
  }
  list.forEach(c => {
    const card = el('div', 'card');
    const isOn = !!(c.active !== undefined ? c.active : c.is_active);

    const head = el('div', 'promo-card-head');
    const left = el('div', '');
    const codePill = el('div', 'coupon-code-pill');
    codePill.innerHTML = `<i class="fa-solid fa-ticket"></i> ${escHtml(c.code || '')}`;
    left.appendChild(codePill);

    const discLbl = c.discount_type === 'flat'
      ? `₹${Number(c.discount_value || 0)} OFF`
      : `${Number(c.discount_value || 0)}% OFF`;
    const discBadge = el('span', 'promo-badge' + (isOn ? '' : ' off'), discLbl);
    discBadge.style.marginLeft = '8px';
    left.appendChild(discBadge);

    const toggleWrap = el('div', 'promo-toggle-wrap');
    const stateLbl = el('span', 'promo-state-lbl ' + (isOn ? 'on' : 'off'), isOn ? 'ON' : 'OFF');
    const swLbl = document.createElement('label');
    swLbl.className = 'switch-toggle';
    swLbl.title = isOn ? 'Turn Coupon OFF' : 'Turn Coupon ON';
    const chk = document.createElement('input');
    chk.type = 'checkbox';
    chk.checked = isOn;
    chk.onchange = () => toggleCouponActive(c.code, chk.checked, chk, stateLbl);
    const slider = el('span', 'switch-slider');
    swLbl.append(chk, slider);
    toggleWrap.append(stateLbl, swLbl);
    head.append(left, toggleWrap);
    card.appendChild(head);

    if (c.description) card.appendChild(row('fa-align-left', c.description));

    const metaParts = [];
    metaParts.push(`Min Order: ₹${Number(c.min_order_amount ?? c.min_order ?? 0)}`);
    if (c.expires_at) {
      metaParts.push(`Expires: ${String(c.expires_at).slice(0, 10)}`);
    }
    card.appendChild(row('fa-circle-info', metaParts.join(' • ')));

    const acts = el('div', 'acts');
    const bEdit = el('button', 'btn btn-ghost btn-sm');
    bEdit.innerHTML = '<i class="fa-solid fa-pen"></i> Edit';
    bEdit.onclick = () => openCouponModal(c);
    const bDel = el('button', 'btn btn-danger btn-sm');
    bDel.innerHTML = '<i class="fa-solid fa-trash"></i> Delete';
    bDel.onclick = () => deleteCouponItem(c.code);
    acts.append(bEdit, bDel);
    card.appendChild(acts);
    box.appendChild(card);
  });
}

async function toggleCouponActive(code, nextState, chkEl, lblEl) {
  if (chkEl) chkEl.disabled = true;
  try {
    const r = await proxyAdmin('adminToggleCoupon', { code, active: nextState, is_active: nextState });
    if (!r || !r.success) {
      if (chkEl) chkEl.checked = !nextState;
      toast((r && r.message) || 'Could not update coupon status.', 'err');
      return;
    }
    const target = couponsList.find(x => String(x.code).toUpperCase() === String(code).toUpperCase());
    if (target) { target.active = nextState; target.is_active = nextState; }
    if (lblEl) {
      lblEl.textContent = nextState ? 'ON' : 'OFF';
      lblEl.className = 'promo-state-lbl ' + (nextState ? 'on' : 'off');
    }
    const activeCount = couponsList.filter(c => !!(c.active !== undefined ? c.active : c.is_active)).length;
    if ($('statCoupons')) $('statCoupons').textContent = String(couponsList.length);
    toast(r.message || (nextState ? 'Coupon turned ON' : 'Coupon turned OFF'), 'ok');
    drawCoupons();
  } catch (err) {
    if (chkEl) chkEl.checked = !nextState;
    toast(err.message || 'Error toggling coupon.', 'err');
  } finally {
    if (chkEl) chkEl.disabled = false;
  }
}

function openCouponModal(couponObj = null) {
  const isEdit = !!(couponObj && couponObj.code);
  const expDateVal = couponObj?.expires_at ? String(couponObj.expires_at).slice(0, 10) : '';
  const wrap = el('div', 'modal-form-grid');
  wrap.innerHTML = `
    <div class="modal-form-row2">
      <div>
        <label>Coupon Code *</label>
        <input id="mCouponCode" placeholder="e.g. READORA10" style="text-transform:uppercase;font-weight:700;" value="${escHtml(couponObj?.code || '')}">
      </div>
      <div>
        <label>Discount Type</label>
        <select id="mCouponType">
          <option value="percent">Percentage (%)</option>
          <option value="flat">Flat Amount (₹)</option>
        </select>
      </div>
    </div>
    <div class="modal-form-row2">
      <div>
        <label>Discount Value *</label>
        <input id="mCouponVal" type="number" step="0.01" min="0" placeholder="e.g. 10" value="${couponObj ? Number(couponObj.discount_value || 0) : ''}">
      </div>
      <div>
        <label>Minimum Order (₹)</label>
        <input id="mCouponMin" type="number" step="1" min="0" placeholder="0" value="${Number(couponObj?.min_order_amount ?? couponObj?.min_order ?? 0)}">
      </div>
    </div>
    <div>
      <label>Expiry Date (optional)</label>
      <input id="mCouponExp" type="date" value="${escHtml(expDateVal)}">
    </div>
    <div>
      <label>Description</label>
      <input id="mCouponDesc" placeholder="e.g. 10% off on all books" value="${escHtml(couponObj?.description || '')}">
    </div>
    <label style="display:flex;align-items:center;gap:8px;cursor:pointer;margin-top:4px;">
      <input type="checkbox" id="mCouponActive" ${couponObj ? ((couponObj.active !== undefined ? couponObj.active : couponObj.is_active) ? 'checked' : '') : 'checked'} style="width:auto;">
      <span>Active (Can be applied at Checkout)</span>
    </label>
  `;
  const typeSel = wrap.querySelector('#mCouponType');
  if (typeSel && couponObj?.discount_type) typeSel.value = couponObj.discount_type;

  const btnCancel = el('button', 'btn btn-ghost', 'Cancel');
  btnCancel.onclick = closeModal;
  const btnSave = el('button', 'btn btn-primary', isEdit ? 'Save Changes' : 'Create Coupon');
  btnSave.onclick = async () => {
    const code = ($('mCouponCode')?.value || '').trim().toUpperCase();
    if (!code) return toast('Please enter a coupon code.', 'err');
    const expRaw = ($('mCouponExp')?.value || '').trim();
    const expiresAt = expRaw ? `${expRaw}T23:59:59Z` : null;
    btnSave.disabled = true;
    btnSave.textContent = 'Saving...';
    try {
      const r = await proxyAdmin('adminSaveCoupon', {
        orig_code: isEdit ? couponObj.code : undefined,
        code,
        discount_type: $('mCouponType')?.value === 'flat' ? 'flat' : 'percent',
        discount_value: Number($('mCouponVal')?.value || 0),
        min_order_amount: Number($('mCouponMin')?.value || 0),
        max_discount: null,
        expires_at: expiresAt,
        description: ($('mCouponDesc')?.value || '').trim(),
        active: !!$('mCouponActive')?.checked,
        is_active: !!$('mCouponActive')?.checked
      });
      if (!r || !r.success) {
        toast((r && r.message) || 'Could not save coupon.', 'err');
        btnSave.disabled = false;
        btnSave.textContent = isEdit ? 'Save Changes' : 'Create Coupon';
        return;
      }
      toast(r.message || 'Coupon saved!', 'ok');
      closeModal();
      loadCoupons();
    } catch (err) {
      toast(err.message || 'Error saving coupon.', 'err');
      btnSave.disabled = false;
      btnSave.textContent = isEdit ? 'Save Changes' : 'Create Coupon';
    }
  };
  openModal(isEdit ? 'Edit Coupon' : 'Add New Coupon', wrap, [btnCancel, btnSave]);
}

async function deleteCouponItem(code) {
  if (!confirm(`Delete coupon "${code}"?`)) return;
  try {
    const r = await proxyAdmin('adminDeleteCoupon', { code });
    if (!r || !r.success) return toast((r && r.message) || 'Could not delete coupon.', 'err');
    toast('Coupon deleted.', 'ok');
    loadCoupons();
  } catch (err) {
    toast(err.message || 'Error deleting coupon.', 'err');
  }
}

window.addEventListener('DOMContentLoaded', () => { document.querySelectorAll('.search-clear-wrap input').forEach(el => syncClearBtn(el)); });




/* ================= ACCOUNT DELETION REQUESTS ================= */

let deletionRequestsList = [];

function adminToTitleCase(str) {
  return String(str || '')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/(^|\s)([a-z])/g, function(_, sep, ch) {
      return sep + ch.toUpperCase();
    });
}

async function callAdminProxy(action, payload = {}) {
  const res = await fetch(getSupabaseProxyEndpoint(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, token: (typeof user !== 'undefined' && user && user.token) || '', ...payload })
  });
  return res.json();
}

async function loadDeletionRequests() {
  const box = $('listDelRequests');
  if (box) box.innerHTML = '<div class="empty"><i class="fa-solid fa-spinner fa-spin"></i> Loading deletion requests...</div>';
  const btnIcon = document.querySelector('#paneDelRequests .toolbar-icon-btn i.fa-rotate');
  if (btnIcon) btnIcon.classList.add('fa-spin');
  try {
    const r = await callAdminProxy('adminListDeletionRequests');
    if (!r || !r.success) {
      const msg = (r && r.message) || 'Could not load deletion requests. Make sure supabase_account_deletion.sql is run and supabase-proxy.js is deployed.';
      if (box) box.innerHTML = `<div class="empty">${escHtml(msg)}</div>`;
      return;
    }
    deletionRequestsList = Array.isArray(r.requests) ? r.requests : [];
    const pendingCount = deletionRequestsList.filter(x => x.status === 'pending').length;
    if ($('statDelRequests')) $('statDelRequests').textContent = String(pendingCount);
    drawDeletionRequests();
  } catch (e) {
    if (box) box.innerHTML = `<div class="empty">Error: ${escHtml(e.message || 'Network error')}</div>`;
  } finally {
    if (btnIcon) btnIcon.classList.remove('fa-spin');
  }
}

function drawDeletionRequests() {
  const box = $('listDelRequests');
  if (!box) return;
  const q = String(($('qDelRequests') && $('qDelRequests').value) || '').trim().toLowerCase();
  const filtered = deletionRequestsList.filter(r => {
    if (!q) return true;
    return [r.shop_name, r.seller_name, r.email, r.seller_code, r.reason, r.status]
      .some(v => String(v || '').toLowerCase().includes(q));
  });
  if (!filtered.length) {
    box.innerHTML = '<div class="empty">No account deletion requests found.</div>';
    return;
  }
  box.innerHTML = filtered.map(r => {
    const isPending = r.status === 'pending';
    const badgeColor = isPending ? 'background:#fef3c7;color:#92400e;border:1px solid #f59e0b;' : 'background:#dcfce7;color:#166534;border:1px solid #86efac;';
    const badgeLabel = isPending ? 'Pending (2 working days)' : 'Deleted';
    const dt = r.requested_at ? new Date(r.requested_at).toLocaleString() : '—';
    const resolvedDt = r.resolved_at ? new Date(r.resolved_at).toLocaleString() : '';
    const bookInfo = isPending
      ? `${Number(r.book_count || 0)} book(s) will be deleted`
      : `${Number(r.deleted_books_count || 0)} book(s) deleted`;
    const delBtn = isPending
      ? `<button type="button" class="btn btn-danger" style="background:#dc2626;color:#fff;border:none;padding:8px 12px;border-radius:8px;cursor:pointer;display:inline-flex;align-items:center;gap:6px;font-weight:700;" title="Delete seller account & all books" onclick="confirmDeleteSellerAccount(${Number(r.id)}, '${escHtml(String(r.email || '').replace(/'/g, ''))}', ${Number(r.book_count || 0)}, '${escHtml(String(r.shop_name || r.seller_name || '').replace(/'/g, ''))}')"><i class="fa-solid fa-trash"></i> Delete Account & Books</button>`
      : `<span style="font-size:.82rem;color:#166534;font-weight:600;"><i class="fa-solid fa-check-circle"></i> Completed ${resolvedDt ? '(' + escHtml(resolvedDt) + ')' : ''}</span>`;
    return `<div class="card" style="display:flex;flex-direction:column;gap:8px;">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap;">
        <div>
          <strong style="font-size:1rem;">${escHtml(r.shop_name || r.seller_name || 'Seller')}</strong>
          ${r.seller_code ? `<span class="pill" style="margin-left:6px;">${escHtml(r.seller_code)}</span>` : ''}
          <div style="font-size:.85rem;color:#475569;margin-top:2px;"><i class="fa-solid fa-envelope"></i> ${escHtml(r.email || '')}</div>
        </div>
        <span style="padding:4px 10px;border-radius:999px;font-size:.76rem;font-weight:700;${badgeColor}">${badgeLabel}</span>
      </div>
      <div style="font-size:.85rem;color:#334155;background:#f8fafc;padding:8px 10px;border-radius:8px;border:1px solid #e2e8f0;">
        <strong>Reason:</strong> ${escHtml(r.reason || 'No message provided.')}
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;font-size:.8rem;color:#64748b;">
        <span><i class="fa-solid fa-book"></i> ${escHtml(bookInfo)} · Requested: ${escHtml(dt)}</span>
        ${delBtn}
      </div>
    </div>`;
  }).join('');
}

async function confirmDeleteSellerAccount(reqId, email, bookCount, shopName) {
  const label = shopName ? `${shopName} (${email})` : email;
  if (!confirm(`PERMANENT DELETE:\n\nDelete seller "${label}" and ALL ${bookCount} book(s) they added from the database?\n\nThis action cannot be undone.`)) {
    return;
  }
  toast('Deleting seller account and books...', 'ok');
  try {
    const r = await callAdminProxy('adminDeleteSellerAccount', { id: reqId, email, shopName });
    if (r && r.success) {
      toast(r.message || 'Seller account and all books deleted.', 'ok');
      loadDeletionRequests();
      if (typeof loadBooks === 'function') loadBooks();
      if (typeof loadSellers === 'function') loadSellers();
    } else {
      toast((r && r.message) || 'Delete failed.', 'err');
    }
  } catch (e) {
    toast(e.message || 'Network error while deleting account.', 'err');
  }
}


/* ================= EBOOKS MANAGEMENT (FIXED RS. 9, DRIVE IMAGE UPLOAD) ================= */

let ebooksList = [];
let ebSelectedImage = null;

function handleEbookImageSelect(ev) {
  const file = ev && ev.target && ev.target.files && ev.target.files[0];
  if (!file) return;
  const statusEl = $('ebImgStatus');
  if (statusEl) statusEl.textContent = 'Compressing image...';
  const reader = new FileReader();
  reader.onload = function(e) {
    const img = new Image();
    img.onload = function() {
      const maxDim = 800;
      const s = Math.min(1, maxDim / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * s));
      c.height = Math.max(1, Math.round(img.height * s));
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);

      let outMime = 'image/webp';
      let testUrl = c.toDataURL('image/webp', 0.8);
      if (!testUrl || !testUrl.startsWith('data:image/webp')) outMime = 'image/jpeg';
      const outExt = outMime === 'image/webp' ? '.webp' : '.jpg';
      const targetBytes = 90 * 1024;
      let quality = 0.80;
      let dataUrl = c.toDataURL(outMime, quality);
      let headerLen = dataUrl.indexOf(',') + 1;
      let estBytes = Math.round((dataUrl.length - headerLen) * 0.75);
      while (estBytes > targetBytes && quality > 0.42) {
        quality = Math.max(0.42, +(quality - 0.08).toFixed(2));
        dataUrl = c.toDataURL(outMime, quality);
        headerLen = dataUrl.indexOf(',') + 1;
        estBytes = Math.round((dataUrl.length - headerLen) * 0.75);
      }
      const b64 = dataUrl.slice(headerLen);
      const baseName = (file.name || 'ebook').replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_');
      ebSelectedImage = { data: b64, mime: outMime, name: baseName + outExt, dataUrl };
      if ($('ebImgPreview')) $('ebImgPreview').src = dataUrl;
      if ($('ebImgPreviewWrap')) $('ebImgPreviewWrap').classList.remove('hidden');
      if (statusEl) statusEl.textContent = `Ready: ~${Math.round(estBytes / 1024)} KB (from ${Math.round(file.size / 1024)} KB)`;
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

function clearEbookImage() {
  ebSelectedImage = null;
  if ($('ebImageFile')) $('ebImageFile').value = '';
  if ($('ebImgPreview')) $('ebImgPreview').src = '';
  if ($('ebImgPreviewWrap')) $('ebImgPreviewWrap').classList.add('hidden');
  if ($('ebImgStatus')) $('ebImgStatus').textContent = '';
}

function resetEbookForm() {
  if ($('ebId')) $('ebId').value = '';
  if ($('ebExistingImgUrl')) $('ebExistingImgUrl').value = '';
  if ($('ebExistingDriveId')) $('ebExistingDriveId').value = '';
  if ($('ebLang')) $('ebLang').value = 'English';
  if ($('ebCategory')) $('ebCategory').value = '';
  if ($('ebTitle')) $('ebTitle').value = '';
  if ($('ebAuthor')) $('ebAuthor').value = '';
  if ($('ebPrice')) $('ebPrice').value = '';
  if ($('ebPages')) $('ebPages').value = '';
  if ($('ebAudience')) $('ebAudience').value = 'Adult';
  if ($('ebActive')) $('ebActive').value = 'true';
  if ($('ebDesc')) $('ebDesc').value = '';
  clearEbookImage();
  if ($('ebookFormTitle')) $('ebookFormTitle').innerHTML = '<i class="fa-solid fa-plus-circle"></i> Add New Ebook';
  if ($('btnSaveEbook')) $('btnSaveEbook').innerHTML = '<i class="fa-solid fa-floppy-disk"></i> Add Ebook';
  if ($('btnCancelEbookEdit')) $('btnCancelEbookEdit').classList.add('hidden');
}

function editEbook(id) {
  const eb = ebooksList.find(x => String(x.id) === String(id));
  if (!eb) return;
  $('ebId').value = eb.id;
  $('ebExistingImgUrl').value = eb.image_url || '';
  $('ebExistingDriveId').value = eb.drive_file_id || '';
  $('ebLang').value = eb.language || 'English';
  $('ebCategory').value = eb.category || '';
  $('ebTitle').value = eb.title || '';
  if ($('ebAuthor')) $('ebAuthor').value = eb.author || '';
  if ($('ebPrice')) $('ebPrice').value = eb.price != null ? eb.price : '';
  if ($('ebPages')) $('ebPages').value = eb.pages != null ? eb.pages : '';
  if ($('ebAudience')) $('ebAudience').value = eb.audience === 'Kids' ? 'Kids' : 'Adult';
  $('ebActive').value = eb.is_active === false ? 'false' : 'true';
  $('ebDesc').value = eb.description || '';
  ebSelectedImage = null;
  if ($('ebImageFile')) $('ebImageFile').value = '';
  if (eb.image_url || eb.drive_file_id) {
    const imgs = getEbookImgUrls(eb);
    $('ebImgPreview').setAttribute('referrerpolicy', 'no-referrer');
    $('ebImgPreview').onerror = function() {
      if (!this.dataset.triedFb) { this.dataset.triedFb = '1'; this.src = imgs.fallback; }
      else { this.onerror = null; this.src = 'bookimg.jpeg'; }
    };
    delete $('ebImgPreview').dataset.triedFb;
    $('ebImgPreview').src = imgs.primary;
    $('ebImgPreviewWrap').classList.remove('hidden');
    $('ebImgStatus').textContent = 'Current Drive image loaded. Upload a new file to replace it.';
  } else {
    clearEbookImage();
  }
  $('ebookFormTitle').innerHTML = `<i class="fa-solid fa-pen"></i> Edit Ebook #${eb.id}`;
  $('btnSaveEbook').innerHTML = '<i class="fa-solid fa-floppy-disk"></i> Save Changes';
  $('btnCancelEbookEdit').classList.remove('hidden');
  $('ebookAdminForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function submitEbookForm(e) {
  e.preventDefault();
  const id = $('ebId').value.trim();
  const title = adminToTitleCase($('ebTitle').value);
  if (!title) return toast('Ebook title is required.', 'err');
  $('ebTitle').value = title;

  const priceVal = Number($('ebPrice') ? $('ebPrice').value : NaN);
  if (!Number.isFinite(priceVal) || priceVal <= 0) {
    return toast('Please enter a valid price.', 'err');
  }
  const pagesRaw = $('ebPages') ? $('ebPages').value.trim() : '';
  const pagesVal = pagesRaw ? Math.max(1, parseInt(pagesRaw, 10) || 0) : null;
  const audienceVal = ($('ebAudience') && $('ebAudience').value === 'Kids') ? 'Kids' : 'Adult';

  if (!id && !ebSelectedImage) {
    return toast('Please upload a cover image for this ebook.', 'err');
  }
  const btn = $('btnSaveEbook');
  const origHtml = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Saving...';
  try {
    const payload = {
      id: id || undefined,
      title,
      author: ($('ebAuthor') && $('ebAuthor').value.trim()) ? adminToTitleCase($('ebAuthor').value) : '',
      price: priceVal,
      pages: pagesVal,
      audience: audienceVal,
      language: $('ebLang').value,
      category: $('ebCategory').value.trim() || 'General',
      description: $('ebDesc').value.trim(),
      is_active: $('ebActive').value === 'true',
      existing_image_url: $('ebExistingImgUrl').value,
      existing_drive_file_id: $('ebExistingDriveId').value
    };
    if (ebSelectedImage) {
      payload.imageBase64 = ebSelectedImage.data;
      payload.imageMime = ebSelectedImage.mime;
      payload.imageName = ebSelectedImage.name;
    }
    const r = await callAdminProxy('adminSaveEbook', payload);
    if (r && r.success) {
      toast(r.message || 'Ebook saved!', 'ok');
      resetEbookForm();
      loadEbooks();
    } else {
      toast((r && r.message) || 'Could not save ebook.', 'err');
    }
  } catch (err) {
    toast(err.message || 'Error saving ebook.', 'err');
  } finally {
    btn.disabled = false;
    btn.innerHTML = origHtml;
  }
}

async function loadEbooks() {
  const box = $('listEbooks');
  if (box) box.innerHTML = '<div class="empty"><i class="fa-solid fa-spinner fa-spin"></i> Loading ebooks...</div>';
  const btnIcon = document.querySelector('#paneEbooks .toolbar-icon-btn i.fa-rotate');
  if (btnIcon) btnIcon.classList.add('fa-spin');
  try {
    const r = await callAdminProxy('adminListEbooks');
    if (!r || !r.success) {
      const msg = (r && r.message) || 'Could not load ebooks. Run supabase_ebooks.sql and deploy supabase-proxy.js.';
      if (box) box.innerHTML = `<div class="empty">${escHtml(msg)}</div>`;
      return;
    }
    ebooksList = Array.isArray(r.ebooks) ? r.ebooks : [];
    if ($('statEbooks')) $('statEbooks').textContent = String(ebooksList.length);
    drawEbooks();
  } catch (err) {
    if (box) box.innerHTML = `<div class="empty">Error: ${escHtml(err.message || 'Network error')}</div>`;
  } finally {
    if (btnIcon) btnIcon.classList.remove('fa-spin');
  }
}

function getEbookDriveId(eb) {
  if (eb && eb.drive_file_id) return String(eb.drive_file_id).trim();
  const u = String((eb && eb.image_url) || '');
  const m = u.match(/[?&]id=([a-zA-Z0-9_-]+)/) || u.match(/\/d\/([a-zA-Z0-9_-]+)/);
  return m ? m[1] : '';
}

function getEbookImgUrls(eb) {
  const id = getEbookDriveId(eb);
  const raw = String((eb && eb.image_url) || '').trim();
  if (id) {
    return {
      primary: `https://lh3.googleusercontent.com/d/${encodeURIComponent(id)}=w800`,
      fallback: `https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w800`
    };
  }
  return { primary: raw || 'bookimg.jpeg', fallback: 'bookimg.jpeg' };
}

function drawEbooks() {
  const box = $('listEbooks');
  if (!box) return;
  const q = String(($('qEbooks') && $('qEbooks').value) || '').trim().toLowerCase();
  const filtered = ebooksList.filter(eb => {
    if (!q) return true;
    return [eb.title, eb.author, eb.category, eb.language].some(v => String(v || '').toLowerCase().includes(q));
  });
  if (!filtered.length) {
    box.innerHTML = '<div class="empty">No ebooks added yet. Use the form above to add your first ebook.</div>';
    return;
  }
  box.innerHTML = filtered.map(eb => {
    const activeBadge = eb.is_active !== false
      ? '<span style="background:#dcfce7;color:#166534;padding:2px 8px;border-radius:999px;font-size:.74rem;font-weight:700;">Active</span>'
      : '<span style="background:#fee2e2;color:#991b1b;padding:2px 8px;border-radius:999px;font-size:.74rem;font-weight:700;">Hidden</span>';
    const imgs = getEbookImgUrls(eb);
    return `<div class="card" style="display:flex;gap:12px;align-items:flex-start;">
      <img src="${escHtml(imgs.primary)}" data-fb="${escHtml(imgs.fallback)}" referrerpolicy="no-referrer" alt="${escHtml(eb.title || 'Ebook')}" onerror="if(!this.dataset.triedFb){this.dataset.triedFb='1';this.src=this.dataset.fb;}else{this.onerror=null;this.src='bookimg.jpeg';}" style="width:68px;height:92px;object-fit:cover;border-radius:8px;flex-shrink:0;border:1px solid #e2e8f0;">
      <div style="flex:1;min-width:0;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px;flex-wrap:wrap;">
          <strong style="font-size:.98rem;">${escHtml(eb.title || '')}</strong>
          ${activeBadge}
        </div>
        <div style="font-size:.82rem;color:#475569;margin-top:2px;">${eb.author ? escHtml(eb.author) + ' · ' : ''}${escHtml(eb.language || 'English')} · ${escHtml(eb.category || 'General')} · ${escHtml(eb.audience || 'Adult')}${eb.pages ? ' · ' + Number(eb.pages) + ' pages' : ''}</div>
        <div style="font-size:.9rem;font-weight:700;color:#0f766e;margin-top:4px;">₹${eb.price != null ? Number(eb.price) : 9}</div>
        <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;">
          <button type="button" class="btn btn-ghost" onclick="editEbook(${Number(eb.id)})"><i class="fa-solid fa-pen"></i> Edit</button>
          <button type="button" class="btn btn-danger" style="background:#dc2626;color:#fff;border:none;padding:6px 12px;border-radius:8px;cursor:pointer;" onclick="confirmDeleteEbook(${Number(eb.id)}, '${escHtml(String(eb.title || '').replace(/'/g, ''))}')"><i class="fa-solid fa-trash"></i> Delete</button>
        </div>
      </div>
    </div>`;
  }).join('');
}

async function confirmDeleteEbook(id, title) {
  if (!confirm(`Delete ebook "${title}"? Its image will also be removed from Google Drive.`)) return;
  try {
    const r = await callAdminProxy('adminDeleteEbook', { id });
    if (r && r.success) {
      toast(r.message || 'Ebook deleted.', 'ok');
      loadEbooks();
    } else {
      toast((r && r.message) || 'Delete failed.', 'err');
    }
  } catch (err) {
    toast(err.message || 'Network error.', 'err');
  }
}
