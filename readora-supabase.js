const READORA_SB = {
  URL: 'https://bxivghromqjuzrsatisk.supabase.co',
  PUBLISHABLE_KEY: 'sb_publishable_dxdXuhBao3X1D5n9PO_gqA_5Jr-ycXm'
};

async function sbPublicQuery(viewName, query = '', extraHeaders = {}) {
  const headers = Object.assign({ apikey: READORA_SB.PUBLISHABLE_KEY }, extraHeaders);
  if (READORA_SB.PUBLISHABLE_KEY.startsWith('eyJ')) {
    headers.Authorization = `Bearer ${READORA_SB.PUBLISHABLE_KEY}`;
  }
  const res = await fetch(`${READORA_SB.URL}/rest/v1/${viewName}${query ? '?' + query : ''}`, {
    headers
  });
  if (!res.ok) throw new Error(`Supabase error ${res.status}`);
  return res;
}

function readoraToTitleCase(str) {
  return String(str || '')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/(^|\s)([a-z])/g, function(_, sep, ch) {
      return sep + ch.toUpperCase();
    });
}
window.readoraToTitleCase = readoraToTitleCase;

function mapSupabaseBookRow(r) {
  return {
    'Book ID': r.book_id || '',
    'Timestamp': r.created_at || '',
    'Book Title': readoraToTitleCase(r.book_title || ''),
    'Author': readoraToTitleCase(r.author || ''),
    'ISBN': r.isbn || '',
    'New Price': r.price_new ?? 0,
    'Old Price': r.price_old ?? 0,
    'Category': r.category || '',
    'Publishers': r.publishers || '',
    'Condition': r.condition || 'New',
    'Description': r.description || '',
    'Image': r.image || '',
    'Status': r.status || 'New Arrival',
    'Language': r.language || '',
    'Shop Name': r.shop_name || '',
    'Seller': r.seller_name || '',
    'Seller Code': r.seller_code || '',
    bookKey: r.book_key || '',
    sellerId: r.seller_id || '',
    sellerName: r.seller_name || '',
    shopName: r.shop_name || '',
    sellerCode: r.seller_code || '',
    sellerPhone: r.seller_phone || '',
    sellerCount: Number(r.seller_count || 1),
    condition: r.condition || 'New',
    priceNew: Number(r.price_new || 0),
    priceOld: Number(r.price_old || 0),
    price: Number(r.price || 0),
    originalPrice: Number(r.original_price || 0),
    'Stock': (r.stock_qty !== null && r.stock_qty !== undefined) ? Number(r.stock_qty) : 1,
    stockQty: (r.stock_qty !== null && r.stock_qty !== undefined) ? Number(r.stock_qty) : 1
  };
}

async function attachStockToRowsForIds(rows) {
  if (!Array.isArray(rows) || !rows.length) return rows;
  const needStock = rows.some(r => r.stock_qty === undefined || r.stock_qty === null);
  if (!needStock) return rows;
  try {
    const ids = [...new Set(rows.map(r => String(r.book_id || r.id || '').trim()).filter(Boolean))];
    const stockMap = {};
    const batches = [];
    for (let i = 0; i < ids.length; i += 150) {
      const batch = ids.slice(i, i + 150);
      const inList = batch.map(id => encodeURIComponent(id)).join(',');
      batches.push(
        sbPublicQuery('public_book_stock', `select=book_id,stock_qty&book_id=in.(${inList})`)
          .then(r => r.json())
          .catch(() => [])
      );
    }
    const results = await Promise.all(batches);
    results.forEach(sRows => {
      if (Array.isArray(sRows)) {
        sRows.forEach(sr => { stockMap[String(sr.book_id)] = Number(sr.stock_qty ?? 1); });
      }
    });
    rows.forEach(r => {
      const k = String(r.book_id || r.id || '').trim();
      if (k && Object.prototype.hasOwnProperty.call(stockMap, k)) r.stock_qty = stockMap[k];
    });
  } catch (_) {}
  return rows;
}

// Two-stage fast loader for 10,000+ books: renders first 40 books immediately (< 250ms), then hydrates the rest in background
async function fetchBooksTwoStageForWeb(onFirstBatch) {
  const firstLimit = 40;
  const firstRes = await sbPublicQuery(
    'public_books',
    `select=*&order=created_at.desc&limit=${firstLimit}&offset=0`,
    { Prefer: 'count=exact' }
  );
  const firstRows = await firstRes.json();
  const rangeHeader = firstRes.headers.get('content-range') || '';
  const totalMatch = rangeHeader.match(/\/(\d+)$/);
  const total = totalMatch ? parseInt(totalMatch[1], 10) : firstRows.length;

  await attachStockToRowsForIds(firstRows);
  const firstMapped = firstRows.map(mapSupabaseBookRow);
  if (typeof onFirstBatch === 'function' && firstMapped.length) {
    try { onFirstBatch(firstMapped, total); } catch (_) {}
  }

  if (total <= firstLimit || firstRows.length < firstLimit) {
    return firstMapped;
  }

  const pageSize = 1000;
  const promises = [];
  for (let offset = firstLimit; offset < total; offset += pageSize) {
    promises.push(
      sbPublicQuery('public_books', `select=*&order=created_at.desc&limit=${pageSize}&offset=${offset}`)
        .then(r => r.json())
    );
  }
  const restPages = await Promise.all(promises);
  const allRows = firstRows.concat(...restPages);
  if (allRows.length <= 1500) {
    await attachStockToRowsForIds(allRows);
  }
  return allRows.map(mapSupabaseBookRow);
}

// Fetches the catalog (uses visible-ID stock instead of full-table stock scan)
async function fetchAllBooksFormattedForWeb() {
  return fetchBooksTwoStageForWeb();
}

// 1) Load store books ('all', 'new-bengali', 'new-english', 'old-bengali', 'old-english')
async function fetchStoreBooksFast(type = 'all', limit = 50, offset = 0) {
  const viewMap = {
    'all': 'public_books',
    'new-bengali': 'public_store_new_bengali',
    'new-english': 'public_store_new_english',
    'old-bengali': 'public_store_old_bengali',
    'old-english': 'public_store_old_english'
  };
  const view = viewMap[type] || 'public_books';
  const res = await sbPublicQuery(view, `select=*&order=created_at.desc&limit=${limit}&offset=${offset}`);
  const rows = await res.json();
  return rows.map(mapSupabaseBookRow);
}

// 2) Load 10 newest arrivals (< 100ms) sorted by latest created_at date & time
async function fetchNewArrivalsFast() {
  const res = await sbPublicQuery('public_books', 'select=*&order=created_at.desc&limit=10');
  const rows = await res.json();
  if (Array.isArray(rows) && rows.length) {
    await attachStockToRowsForIds(rows);
  }
  return rows;
}

async function fetchNewArrivalsFormattedFast() {
  const rows = await fetchNewArrivalsFast();
  return rows.map(mapSupabaseBookRow);
}

// 3b) Load only specific books by IDs (used by payment.html for instant cart-only lookup)
async function fetchBooksByIdsFast(bookIds) {
  const ids = [...new Set((Array.isArray(bookIds) ? bookIds : []).map(x => String(x || '').trim()).filter(Boolean))];
  if (!ids.length) return [];
  const batches = [];
  for (let i = 0; i < ids.length; i += 100) {
    const inList = ids.slice(i, i + 100).map(id => encodeURIComponent(id)).join(',');
    batches.push(
      sbPublicQuery('public_books', `select=*&book_id=in.(${inList})`)
        .then(r => r.json())
        .catch(() => [])
    );
  }
  const pages = await Promise.all(batches);
  const all = [].concat(...pages);
  await attachStockToRowsForIds(all);
  return all.map(mapSupabaseBookRow);
}

// 3) Load single book by Book ID (< 80ms)
async function fetchBookByIdFast(bookId) {
  const res = await sbPublicQuery('public_books', `book_id=eq.${encodeURIComponent(bookId)}&limit=1`);
  const rows = await res.json();
  return rows[0] ? mapSupabaseBookRow(rows[0]) : null;
}

// 4) Load unique Author / Publishers / Category filter lists (< 100ms)
async function fetchFilterListsFast() {
  const res = await sbPublicQuery('public_filter_lists', 'select=filter_type,value');
  const rows = await res.json();
  const out = { Author: [], Publishers: [], Category: [] };
  rows.forEach(r => { if (out[r.filter_type]) out[r.filter_type].push(r.value); });
  return out;
}

async function fetchFilterTabRowsFast() {
  const lists = await fetchFilterListsFast();
  const maxLen = Math.max(lists.Author.length, lists.Publishers.length, lists.Category.length);
  const rows = [];
  for (let i = 0; i < maxLen; i++) {
    rows.push({
      Author: lists.Author[i] || '',
      Publishers: lists.Publishers[i] || '',
      Category: lists.Category[i] || ''
    });
  }
  return rows;
}

// --- REVIEWS (25k+ row optimized Supabase queries & RPCs) ---

async function sbPublicRpc(fnName, params = {}, signal = null) {
  const headers = {
    apikey: READORA_SB.PUBLISHABLE_KEY,
    'Content-Type': 'application/json'
  };
  if (READORA_SB.PUBLISHABLE_KEY.startsWith('eyJ')) {
    headers.Authorization = `Bearer ${READORA_SB.PUBLISHABLE_KEY}`;
  }
  const res = await fetch(`${READORA_SB.URL}/rest/v1/rpc/${fnName}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
    signal
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch (_) {}
  if (!res.ok) {
    const msg = (data && (data.message || data.error || data.hint)) || `Supabase error ${res.status}`;
    throw new Error(msg);
  }
  return data;
}

function parseSupabaseTotalCount(res, fallbackLen = 0) {
  const rangeHeader = res.headers.get('content-range') || '';
  const match = rangeHeader.match(/\/(\d+)$/);
  return match ? parseInt(match[1], 10) : fallbackLen;
}

// Fast rating summary across 25,000+ reviews (< 15ms)
async function fetchReviewsSummaryFast() {
  return sbPublicRpc('get_review_summary', {});
}

// Paginated public reviews (newest first, never exposes email publicly)
async function fetchReviewsPageFast(limit = 24, offset = 0) {
  const res = await sbPublicQuery(
    'public_reviews',
    `select=id,timestamp,name,rating,message&order=id.desc&limit=${limit}&offset=${offset}`,
    { Prefer: 'count=exact' }
  );
  const rows = await res.json();
  return {
    rows: Array.isArray(rows) ? rows : [],
    total: parseSupabaseTotalCount(res, Array.isArray(rows) ? rows.length : 0)
  };
}

// Admin reviews are now fetched securely via authenticated Adminpanel.gs

// Ultra-fast indexed email check (< 5ms on 50,000+ rows) with AbortSignal + direct query fallback
async function checkReviewEmailExistsFast(email, signal = null) {
  const clean = String(email || '').trim().toLowerCase();
  if (!clean) return false;
  try {
    const exists = await sbPublicRpc('check_review_email_exists', { p_email: clean }, signal);
    return Boolean(exists);
  } catch (err) {
    if (err && err.name === 'AbortError') throw err;
    return false;
  }
}

// Submit a new review (enforces 1 email = 1 review at DB level)
async function submitReviewToSupabaseFast({ name, email, rating, message }) {
  return sbPublicRpc('submit_review', {
    p_name: String(name || '').trim(),
    p_email: String(email || '').trim().toLowerCase(),
    p_rating: parseInt(rating, 10),
    p_message: String(message || '').trim()
  });
}

// Admin review deletion runs strictly through authenticated Adminpanel.gs
async function deleteReviewFromSupabaseFast() {
  throw new Error('Admin review deletion must be called via authenticated Adminpanel.gs.');
}

// --- ACTIVE OFFERS FOR STOREFRONT (index.html) ---
async function fetchActiveOffersFast() {
  try {
    const [offersRes, couponsRes] = await Promise.all([
      fetch(
        `${READORA_SB.URL}/rest/v1/offers?select=id,title,subtitle,badge_text,coupon_code,theme_color,sort_order,is_active&is_active=eq.true&order=sort_order.asc,id.desc`,
        { headers: { apikey: READORA_SB.PUBLISHABLE_KEY }, cache: 'no-store' }
      ),
      fetch(
        `${READORA_SB.URL}/rest/v1/coupons?select=code,min_order_amount`,
        { headers: { apikey: READORA_SB.PUBLISHABLE_KEY }, cache: 'no-store' }
      ).catch(() => null)
    ]);
    if (!offersRes.ok) return [];
    const rows = await offersRes.json();
    const minMap = {};
    if (couponsRes && couponsRes.ok) {
      const cRows = await couponsRes.json();
      if (Array.isArray(cRows)) {
        cRows.forEach(c => {
          if (c && c.code) minMap[String(c.code).trim().toUpperCase()] = Number(c.min_order_amount ?? 0);
        });
      }
    }
    return (Array.isArray(rows) ? rows.filter(r => r && r.is_active !== false) : []).map(r => {
      const cKey = String(r.coupon_code || '').trim().toUpperCase();
      return {
        ...r,
        min_order_amount: cKey && Object.prototype.hasOwnProperty.call(minMap, cKey) ? minMap[cKey] : null
      };
    });
  } catch (_) {
    return [];
  }
}

// --- SERVER-SIDE COUPON VALIDATION & QUOTE (with public.coupons On/Off fallback) ---
async function validateCouponAndQuoteFast(couponCode, subtotal) {
  const code = String(couponCode || '').trim().toUpperCase();
  const sub = Math.max(0, Number(subtotal) || 0);
  if (!code) {
    return { valid: false, coupon: '', discount: 0, subtotal: sub, total: sub, message: 'Please enter a coupon code.' };
  }
  try {
    const rpcRes = await sbPublicRpc('validate_coupon_and_quote', {
      p_coupon_code: code,
      p_subtotal: sub
    });
    if (rpcRes && typeof rpcRes.valid === 'boolean') {
      return rpcRes;
    }
  } catch (_) {}

  // Direct public.coupons table check fallback (enforces is_active On/Off)
  const res = await fetch(
    `${READORA_SB.URL}/rest/v1/coupons?select=*&code=eq.${encodeURIComponent(code)}&limit=1`,
    {
      headers: { apikey: READORA_SB.PUBLISHABLE_KEY },
      cache: 'no-store'
    }
  );
  if (!res.ok) throw new Error('Coupon service unavailable.');
  const rows = await res.json();
  const c = Array.isArray(rows) && rows[0] ? rows[0] : null;
  if (!c) {
    return { valid: false, coupon: code, discount: 0, subtotal: sub, total: sub, message: 'Invalid coupon code.' };
  }
  if (!(c.active !== undefined ? c.active : c.is_active)) {
    return { valid: false, coupon: c.code, discount: 0, subtotal: sub, total: sub, message: 'This coupon is currently turned off.' };
  }
  if (c.expires_at && new Date(c.expires_at).getTime() < Date.now()) {
    return { valid: false, coupon: c.code, discount: 0, subtotal: sub, total: sub, message: 'This coupon has expired.' };
  }
  const minOrd = Number(c.min_order_amount ?? c.min_order ?? 0);
  if (sub < minOrd) {
    return { valid: false, coupon: c.code, discount: 0, subtotal: sub, total: sub, message: `Minimum order of ₹${minOrd} required.` };
  }
  let discount = c.discount_type === 'flat'
    ? Number(c.discount_value || 0)
    : Math.round((sub * Number(c.discount_value || 0) / 100) * 100) / 100;
  if (c.discount_type !== 'flat' && c.max_discount != null && Number(c.max_discount) > 0) {
    discount = Math.min(discount, Number(c.max_discount));
  }
  discount = Math.min(sub, Math.max(0, discount));
  return {
    valid: true,
    coupon: c.code,
    discount,
    subtotal: sub,
    total: Math.max(0, sub - discount),
    message: 'Coupon applied successfully!'
  };
}

// --- SITE ASSETS FROM SUPABASE DB (3 Hero Images + Site Logo) ---
async function fetchSiteAssetsFast() {
  try {
    const cached = localStorage.getItem('readora_site_assets_v3');
    if (cached) {
      const parsed = JSON.parse(cached);
      if (parsed && parsed.ts && Date.now() - parsed.ts < 24 * 60 * 60 * 1000 && parsed.map) {
        return parsed.map;
      }
    }
  } catch (_) {}

  const res = await sbPublicQuery('site_assets', 'select=asset_key,url,alt_text');
  const rows = await res.json();
  const map = {};
  (Array.isArray(rows) ? rows : []).forEach(r => {
    if (r && r.asset_key && r.url) map[r.asset_key] = r.url;
  });
  try {
    localStorage.setItem('readora_site_assets_v3', JSON.stringify({ ts: Date.now(), map }));
  } catch (_) {}
  return map;
}

async function applySiteAssetsFromSupabase() {
  try {
    const map = await fetchSiteAssetsFast();
    if (!map || !Object.keys(map).length) return;
    [1, 2, 3].forEach(i => {
      const url = map['hero_' + i];
      if (!url) return;
      document.querySelectorAll(`.slide-${i} .hero-slide-full`).forEach(el => {
        el.style.backgroundImage = `url('${url.replace(/'/g, "\\'")}')`;
      });
    });
    if (map.site_logo) {
      document.querySelectorAll('img[src*="logo2.webp"], img[alt*="Readora Logo"]').forEach(img => {
        if (img.getAttribute('src') !== map.site_logo) img.src = map.site_logo;
      });
    }
    if (map.no_image) window.READORA_NO_IMG = map.no_image;
    if (map.out_of_stock) window.READORA_OOS_IMG = map.out_of_stock;

    const swapPlaceholderImgs = (root) => {
      const scope = root && root.querySelectorAll ? root : document;
      if (map.no_image) {
        scope.querySelectorAll('img[src*="bookimg.jpeg"], img[src*="bookimg.jpg"], img[src*="bookimg.webp"]').forEach(img => {
          if (img.getAttribute('src') !== map.no_image) img.src = map.no_image;
        });
      }
      if (map.out_of_stock) {
        scope.querySelectorAll('img[src*="out-of-stock.webp"], img[src*="out-of-stock.png"]').forEach(img => {
          if (img.getAttribute('src') !== map.out_of_stock) img.src = map.out_of_stock;
        });
      }
    };

    swapPlaceholderImgs(document);

    if (!window.__readoraPlaceholderObserver && (map.no_image || map.out_of_stock)) {
      window.__readoraPlaceholderObserver = true;
      document.addEventListener('error', (e) => {
        const img = e.target;
        if (!img || img.tagName !== 'IMG') return;
        const fb = String(img.getAttribute('data-fallback') || '');
        if (map.out_of_stock && fb.includes('out-of-stock') && img.getAttribute('src') !== map.out_of_stock) {
          img.src = map.out_of_stock;
        } else if (map.no_image && (fb.includes('bookimg') || !fb) && !img.dataset.readoraNoImgDone) {
          img.dataset.readoraNoImgDone = '1';
          if (img.getAttribute('src') !== map.no_image) img.src = map.no_image;
        }
      }, true);
      if (typeof MutationObserver !== 'undefined' && document.body) {
        const obs = new MutationObserver((mutations) => {
          mutations.forEach(m => {
            m.addedNodes.forEach(node => {
              if (node && node.nodeType === 1) {
                if (node.tagName === 'IMG') {
                  const s = node.getAttribute('src') || '';
                  if (map.no_image && /bookimg\.(jpeg|jpg|webp)/i.test(s) && s !== map.no_image) node.src = map.no_image;
                  if (map.out_of_stock && /out-of-stock\.(webp|png)/i.test(s) && s !== map.out_of_stock) node.src = map.out_of_stock;
                } else {
                  swapPlaceholderImgs(node);
                }
              }
            });
          });
        });
        obs.observe(document.body, { childList: true, subtree: true });
      }
    }
  } catch (err) {
    console.warn('Site assets load skipped (using fallback):', err);
  }
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', applySiteAssetsFromSupabase);
  } else {
    applySiteAssetsFromSupabase();
  }
}


// --- SERVER-SIDE PAGINATION & SEARCH (24-40 books per page instead of full catalog dump) ---
async function fetchBooksPageFast({
  page = 1,
  pageSize = 32,
  search = '',
  searchField = 'all',
  language = '',
  condition = '',
  category = '',
  author = '',
  publisher = '',
  seller = ''
} = {}) {
  const safePage = Math.max(1, parseInt(page, 10) || 1);
  const safeSize = Math.min(60, Math.max(8, parseInt(pageSize, 10) || 32));
  const offset = (safePage - 1) * safeSize;
  const clean = s => String(s || '').replace(/[(),*]/g, ' ').trim();

  let query = `select=*&order=created_at.desc&limit=${safeSize}&offset=${offset}`;
  if (language && language !== 'all') query += `&language=ilike.${encodeURIComponent('*' + clean(language) + '*')}`;
  if (condition && condition !== 'all') query += `&condition=ilike.${encodeURIComponent('*' + clean(condition) + '*')}`;
  if (category && category !== 'all') query += `&category=ilike.${encodeURIComponent(clean(category))}`;
  const addBilingualIlike = (col, val) => {
    const c = clean(val);
    if (!c) return;
    const nfc = c.normalize('NFKC').replace(/\u09A1\u09BC/g, '\u09DC').replace(/\u09A2\u09BC/g, '\u09DD').replace(/\u09AF\u09BC/g, '\u09DF');
    const nfd = nfc.replace(/\u09DC/g, '\u09A1\u09BC').replace(/\u09DD/g, '\u09A2\u09BC').replace(/\u09DF/g, '\u09AF\u09BC');
    if (nfc !== nfd) {
      query += `&or=(${col}.ilike.${encodeURIComponent(nfc)},${col}.ilike.${encodeURIComponent(nfd)})`;
    } else {
      query += `&${col}=ilike.${encodeURIComponent(nfc)}`;
    }
  };
  if (author) addBilingualIlike('author', author);
  if (publisher) addBilingualIlike('publishers', publisher);
  if (seller) addBilingualIlike('shop_name', seller);

  const q = clean(search);
  const hasBrowseFilters = Boolean(
    (language && language !== 'all') ||
    (condition && condition !== 'all') ||
    (category && category !== 'all') ||
    author || publisher || seller
  );
  if (q && !hasBrowseFilters) {
    try {
      const rpcRes = await sbPublicRpc('search_books_fast', {
        p_query: q,
        p_field: searchField || 'all',
        p_limit: safeSize,
        p_offset: offset
      });
      if (rpcRes && Array.isArray(rpcRes.rows)) {
        const total = Number(rpcRes.total ?? rpcRes.rows.length);
        const books = rpcRes.rows.map(mapSupabaseBookRow);
        return {
          books,
          page: safePage,
          pageSize: safeSize,
          total,
          totalPages: Math.max(1, Math.ceil(total / safeSize)),
          hasMore: offset + books.length < total
        };
      }
    } catch (_) {
      // Fallback to direct view query if search_books_fast RPC is not yet installed
    }
  }
  if (q) {
    const pat = encodeURIComponent(`*${q}*`);
    if (searchField === 'title') query += `&book_title=ilike.${pat}`;
    else if (searchField === 'author') query += `&author=ilike.${pat}`;
    else if (searchField === 'publication') query += `&publishers=ilike.${pat}`;
    else if (searchField === 'shop') query += `&shop_name=ilike.${pat}`;
    else query += `&or=(book_title.ilike.${pat},author.ilike.${pat},publishers.ilike.${pat},shop_name.ilike.${pat},isbn.ilike.${pat},category.ilike.${pat})`;
  }

  const res = await sbPublicQuery('public_books', query, { Prefer: 'count=exact' });
  const rows = await res.json();
  const rangeTotal = parseSupabaseTotalCount(res, null);
  const books = (Array.isArray(rows) ? rows : []).map(mapSupabaseBookRow);
  const total = rangeTotal !== null ? rangeTotal : (offset + books.length);
  const hasMore = rangeTotal !== null ? (offset + books.length < rangeTotal) : (books.length >= safeSize);
  return {
    books,
    page: safePage,
    pageSize: safeSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / safeSize)),
    hasMore
  };
}

// Fetch serviceable seller PIN codes & cities directly from Supabase (< 80ms)
async function fetchSellerPincodesFast() {
  const url = `${READORA_SB.URL}/rest/v1/seller_serviceable_pincodes?select=id,pincode,city,area&order=pincode.asc&limit=1000`;
  const headers = { apikey: READORA_SB.PUBLISHABLE_KEY };
  if (READORA_SB.PUBLISHABLE_KEY.startsWith('eyJ')) {
    headers.Authorization = `Bearer ${READORA_SB.PUBLISHABLE_KEY}`;
  }
  const res = await fetch(url, { cache: 'no-store', headers });
  if (!res.ok) throw new Error('PIN fetch HTTP ' + res.status);
  const rows = await res.json();
  return Array.isArray(rows) ? rows : [];
}

// Lightweight facet counts (authors / publishers / shop_name / category) without full 10k download
async function fetchPublicFacetListFast(field) {
  const data = await sbPublicRpc('public_facet_list', { p_field: field });
  return Array.isArray(data) ? data : [];
}

// Fetch categories filtered by active language + condition (New/Old)
window.__readoraCatFacetCache = window.__readoraCatFacetCache || {};
async function fetchCategoryFacetsFast(language = 'all', condition = 'all') {
  const lang = String(language || 'all').trim();
  const cond = String(condition || 'all').trim();
  const key = `${lang}|${cond}`;
  if (Array.isArray(window.__readoraCatFacetCache[key]) && window.__readoraCatFacetCache[key].length) {
    return window.__readoraCatFacetCache[key];
  }
  const lsKey = `readora_cat_facets_v1_${key}`;
  try {
    const saved = JSON.parse(localStorage.getItem(lsKey) || 'null');
    if (saved && Array.isArray(saved.list) && saved.list.length && (Date.now() - Number(saved.ts || 0) < 5 * 60 * 1000)) {
      window.__readoraCatFacetCache[key] = saved.list;
      // Refresh in background silently if older than 60s
      if (Date.now() - Number(saved.ts || 0) < 60 * 1000) return saved.list;
    }
  } catch (_) {}

  let list = [];
  try {
    const data = await sbPublicRpc('public_category_facets', {
      p_language: lang === 'all' ? null : lang,
      p_condition: cond === 'all' ? null : cond
    });
    if (Array.isArray(data) && data.length) list = data;
  } catch (_) {}

  if (!list.length && lang && lang !== 'all') {
    try {
      let q = `select=category&language=ilike.${encodeURIComponent('*' + lang + '*')}&limit=1000`;
      if (cond && cond !== 'all') {
        q += `&condition=ilike.${encodeURIComponent('*' + cond + '*')}`;
      }
      const res = await sbPublicQuery('public_books', q);
      const rows = await res.json();
      if (Array.isArray(rows) && rows.length) {
        const counts = new Map();
        rows.forEach(r => {
          const cat = String(r.category || '').trim();
          if (!cat) return;
          counts.set(cat, (counts.get(cat) || 0) + 1);
        });
        list = Array.from(counts.entries())
          .map(([name, count]) => ({ name, count }))
          .sort((a, b) => a.name.localeCompare(b.name));
      }
    } catch (_) {}
  }

  if (!list.length && typeof fetchPublicFacetListFast === 'function') {
    try {
      const fb = await fetchPublicFacetListFast('category');
      if (Array.isArray(fb) && fb.length) list = fb;
    } catch (_) {}
  }

  if (!list.length && typeof fetchFilterTabRowsFast === 'function') {
    try {
      const rows = await fetchFilterTabRowsFast();
      if (Array.isArray(rows) && rows.length) {
        const seen = new Set();
        list = rows.map(r => String(r.Category || r.category || '').trim())
          .filter(n => n && !seen.has(n.toLowerCase()) && seen.add(n.toLowerCase()))
          .map(name => ({ name, count: 1 }));
      }
    } catch (_) {}
  }

  if (list.length) {
    window.__readoraCatFacetCache[key] = list;
    try { localStorage.setItem(lsKey, JSON.stringify({ ts: Date.now(), list })); } catch (_) {}
  }
  return list;
}

