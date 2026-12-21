// netlify/functions/supabase-proxy.js
// Fast Supabase proxy for Readora:
// - Public GET (?public=books|stock|reviews): CDN-cached 30s-60s for 1,000+ concurrent shoppers
// - Authenticated POST: verifies session token via Apps Script (cached 5m) and writes directly to Supabase
// - Per-IP Rate Limiting + Domain-locked CORS
// Set SUPABASE_SERVICE_KEY (and optional SUPABASE_URL, APPS_SCRIPT_URL) in Netlify Environment Variables.

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://bxivghromqjuzrsatisk.supabase.co';
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY || '';
const APPS_SCRIPT_URL =
  process.env.APPS_SCRIPT_URL ||
  'https://script.google.com/macros/s/AKfycbytkKNosSa4ntwBl7RqFn0JtxK4Gy8EkoiWTgaSgjl_OcMoB-25C4qmTsWCbx46oRn-XQ/exec';

const ALLOWED_ORIGINS = new Set([
  'https://readora07-tech.github.io',
  'https://sraha25.github.io',
  'https://readora-onlinebookstore.netlify.app',
  'http://localhost:8888',
  'http://localhost:3000',
  'http://127.0.0.1:5500',
]);

function getCorsHeaders(event) {
  const reqOrigin = String((event && event.headers && (event.headers.origin || event.headers.Origin)) || '').trim();
  const allowOrigin = ALLOWED_ORIGINS.has(reqOrigin) ? reqOrigin : 'https://readora07-tech.github.io';
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    Vary: 'Origin',
  };
}

// In-memory 5-minute session cache per warm Netlify function container
const sessionCache = new Map();

// Per-IP Rate Limiter (1-minute window per warm container)
const rateLimitMap = new Map();

function getClientIp(event) {
  const h = (event && event.headers) || {};
  const ip =
    h['x-nf-client-connection-ip'] ||
    (h['x-forwarded-for'] ? String(h['x-forwarded-for']).split(',')[0] : '') ||
    h['client-ip'] ||
    'unknown';
  return String(ip).trim();
}

function checkRateLimit(key, maxRequests, windowMs = 60 * 1000) {
  const now = Date.now();
  if (rateLimitMap.size > 2000) {
    for (const [k, v] of rateLimitMap.entries()) {
      if (v.resetAt <= now) rateLimitMap.delete(k);
    }
  }
  let entry = rateLimitMap.get(key);
  if (!entry || entry.resetAt <= now) {
    entry = { count: 1, resetAt: now + windowMs };
    rateLimitMap.set(key, entry);
    return { allowed: true, remaining: maxRequests - 1, retryAfter: 60 };
  }
  entry.count += 1;
  const remaining = Math.max(0, maxRequests - entry.count);
  const retryAfter = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
  return { allowed: entry.count <= maxRequests, remaining, retryAfter };
}

function json(statusCode, body, extraHeaders = {}, event = null) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json', ...getCorsHeaders(event), ...extraHeaders },
    body: JSON.stringify(body),
  };
}

function proxyToTitleCase(str) {
  return String(str || '').trim().replace(/\s+/g, ' ').replace(/(^|\s)([a-z])/g, (_, sep, ch) => sep + ch.toUpperCase());
}

async function sbRequest(path, method = 'GET', bodyObj = null, extraHeaders = {}) {
  if (!SUPABASE_SERVICE_KEY) {
    throw new Error('SUPABASE_SERVICE_KEY environment variable is not set on Netlify.');
  }
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: SUPABASE_SERVICE_KEY,
      Authorization: `Bearer ${SUPABASE_SERVICE_KEY}`,
      'Content-Type': 'application/json',
      ...extraHeaders,
    },
    body: bodyObj ? JSON.stringify(bodyObj) : undefined,
  });
  const text = await res.text();
  let parsed = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = text;
  }
  if (!res.ok) {
    throw new Error(`Supabase ${res.status}: ${typeof parsed === 'string' ? parsed : JSON.stringify(parsed)}`);
  }
  return parsed;
}

const inFlightVerifications = new Map();

async function verifySessionToken(token, actionHint) {
  const tok = String(token || '').trim();
  if (!tok) return null;
  const cached = sessionCache.get(tok);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.session;
  }
  if (inFlightVerifications.has(tok)) {
    return inFlightVerifications.get(tok);
  }
  const p = (async () => {
    const preferAdmin = String(actionHint || '').startsWith('admin');
    const tryAdmin = async () => {
      const adminRes = await fetch(APPS_SCRIPT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify({ action: 'adminListCatalogOptions', token: tok }),
      });
      const adminData = await adminRes.json();
      if (adminData && (adminData.success || adminData.ok)) {
        const session = { email: 'admin', isAdmin: true };
        sessionCache.set(tok, { session, expiresAt: Date.now() + 5 * 60 * 1000 });
        return session;
      }
      return null;
    };
    const trySeller = async () => {
      const res = await fetch(APPS_SCRIPT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify({ action: 'getProfile', token: tok }),
      });
      const data = await res.json();
      if (data && (data.ok || data.success) && data.profile && data.profile.email) {
        const session = {
          email: String(data.profile.email).trim().toLowerCase(),
          isAdmin: !!data.profile.isAdmin,
        };
        sessionCache.set(tok, { session, expiresAt: Date.now() + 5 * 60 * 1000 });
        return session;
      }
      return null;
    };
    if (preferAdmin) {
      return (await tryAdmin()) || (await trySeller());
    }
    return (await trySeller()) || (await tryAdmin());
  })();
  inFlightVerifications.set(tok, p);
  try {
    return await p;
  } finally {
    inFlightVerifications.delete(tok);
  }
}

exports.handler = async (event) => {
  const corsHeaders = getCorsHeaders(event);

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: corsHeaders, body: '' };
  }

  try {
    // Per-IP Rate Limit Check
    const clientIp = getClientIp(event);
    const isGet = event.httpMethod === 'GET';
    const maxPerMin = isGet ? 120 : 40;
    const rl = checkRateLimit(`${isGet ? 'GET' : 'POST'}:${clientIp}`, maxPerMin, 60 * 1000);
    if (!rl.allowed) {
      return json(
        429,
        { ok: false, message: 'Too many requests. Please wait a minute and try again.' },
        { 'Retry-After': String(rl.retryAfter), 'X-RateLimit-Remaining': '0' },
        event
      );
    }

    // 1. Public CDN-cached storefront reads (GET ?public=books&limit=40&offset=0)
    if (event.httpMethod === 'GET') {
      const qs = event.queryStringParameters || {};
      const kind = String(qs.public || 'books').toLowerCase();
      const limit = Math.min(100, Math.max(1, parseInt(qs.limit || '40', 10) || 40));
      const offset = Math.max(0, parseInt(qs.offset || '0', 10) || 0);

      let path = `public_books?select=*&order=created_at.desc&limit=${limit}&offset=${offset}`;
      if (kind === 'stock') {
        path = `public_book_stock?select=book_id,stock_qty&limit=${limit}&offset=${offset}`;
      } else if (kind === 'reviews') {
        path = `public_reviews?select=id,timestamp,name,rating,message&order=id.desc&limit=${limit}&offset=${offset}`;
      } else if (kind === 'offers') {
        path = `offers?select=id,title,subtitle,badge_text,coupon_code,theme_color,sort_order,is_active&is_active=eq.true&order=sort_order.asc,id.desc&limit=${limit}&offset=${offset}`;
      } else if (kind === 'ebooks') {
        path = `ebooks?select=id,title,author,language,category,description,price,pages,audience,image_url,is_active,created_at&is_active=eq.true&order=id.desc&limit=${limit}&offset=${offset}`;
      }

      const rows = await sbRequest(path, 'GET');
      return json(
        200,
        { ok: true, rows },
        { 'Cache-Control': 'public, max-age=30, s-maxage=60', 'X-RateLimit-Remaining': String(rl.remaining) },
        event
      );
    }

    if (event.httpMethod !== 'POST') {
      return json(405, { ok: false, message: 'Method not allowed.' }, {}, event);
    }

    const body = JSON.parse(event.body || '{}');
    const action = String(body.action || '').trim();
    const session = await verifySessionToken(body.token, action);
    if (!session) {
      return json(401, { ok: false, code: 'auth', message: 'Session expired. Please log in again.' }, {}, event);
    }

    // 2. Seller actions (scoped strictly to session.email)
    if (action === 'getMyBooks') {
      const rows = await sbRequest(
        `books?select=*&email=eq.${encodeURIComponent(session.email)}&order=id.desc`,
        'GET'
      );
      return json(200, { ok: true, books: rows || [] }, {}, event);
    }

    if (action === 'refillStock') {
      const bookId = String(body.BookId || '').trim();
      const stockQty = Math.max(0, parseInt(body.Stock, 10) || 0);
      if (!bookId) return json(400, { ok: false, message: 'Missing BookId.' }, {}, event);
      const updated = await sbRequest(
        `books?id=eq.${encodeURIComponent(bookId)}&email=eq.${encodeURIComponent(session.email)}`,
        'PATCH',
        { stock_qty: stockQty },
        { Prefer: 'return=representation' }
      );
      return json(200, { ok: true, updated, message: 'Stock updated.' }, {}, event);
    }

    if (action === 'getMyDeletionRequest') {
      const rows = await sbRequest(
        `account_deletion_requests?select=id,email,reason,status,requested_at,resolved_at&email=eq.${encodeURIComponent(session.email)}&status=eq.pending&order=id.desc&limit=1`,
        'GET'
      );
      return json(200, { ok: true, request: (rows && rows[0]) || null }, {}, event);
    }

    if (action === 'requestAccountDeletion') {
      const reason = String(body.reason || '').trim().slice(0, 1000);
      const existing = await sbRequest(
        `account_deletion_requests?select=id,status,requested_at&email=eq.${encodeURIComponent(session.email)}&status=eq.pending&limit=1`,
        'GET'
      );
      if (Array.isArray(existing) && existing.length > 0) {
        return json(200, {
          ok: true,
          alreadyPending: true,
          request: existing[0],
          message: 'Your account deletion request is already pending (processed within 2 working days).'
        }, {}, event);
      }
      let sellerName = String(body.sellerName || '').trim();
      let shopName = String(body.shopName || '').trim();
      let sellerCode = String(body.sellerCode || '').trim();
      try {
        const uRows = await sbRequest(
          `users?select=name,shop_name,seller_code&email=eq.${encodeURIComponent(session.email)}&limit=1`,
          'GET'
        );
        if (Array.isArray(uRows) && uRows[0]) {
          sellerName = sellerName || String(uRows[0].name || '');
          shopName = shopName || String(uRows[0].shop_name || '');
          sellerCode = sellerCode || String(uRows[0].seller_code || '');
        }
      } catch (_) {}
      const inserted = await sbRequest(
        'account_deletion_requests',
        'POST',
        {
          email: session.email,
          seller_name: sellerName,
          shop_name: shopName,
          seller_code: sellerCode,
          reason,
          status: 'pending',
          requested_at: new Date().toISOString()
        },
        { Prefer: 'return=representation' }
      );
      return json(200, {
        ok: true,
        request: (inserted && inserted[0]) || null,
        message: 'Account deletion request submitted. Your account and books will be removed within 2 working days.'
      }, {}, event);
    }

    // 3. Admin actions (require isAdmin)
    if (action.startsWith('admin')) {
      if (!session.isAdmin) {
        return json(403, { ok: false, message: 'Admin access required.' }, {}, event);
      }
      if (action === 'adminListBooks') {
        const q = String(body.query || '').replace(/[(),*]/g, ' ').trim();
        let path =
          'books?select=id,created_at,email,book_title,author,publishers,category,new_price,old_price,condition,status,language,isbn,image,description,shop_name,seller_code,stock_qty&order=id.desc';
        if (q) {
          const enc = encodeURIComponent(`%${q}%`);
          path += `&or=(book_title.ilike.${enc},author.ilike.${enc},publishers.ilike.${enc},email.ilike.${enc},shop_name.ilike.${enc},seller_code.ilike.${enc})`;
        }
        const rows = await sbRequest(path, 'GET');
        return json(200, { success: true, books: rows || [] }, {}, event);
      }
      if (action === 'adminDeleteBook') {
        const id = encodeURIComponent(String(body.id || '').trim());
        await sbRequest(`books?id=eq.${id}`, 'DELETE');
        return json(200, { success: true, message: 'Book deleted.' }, {}, event);
      }

      // Offers CRUD + On/Off Toggle
      if (action === 'adminListOffers') {
        const rows = await sbRequest('offers?select=*&order=sort_order.asc,id.desc', 'GET');
        return json(200, { success: true, offers: rows || [] }, {}, event);
      }
      if (action === 'adminSaveOffer') {
        const title = String(body.title || '').trim();
        if (!title) return json(400, { success: false, message: 'Offer title is required.' }, {}, event);
        const payload = {
          title,
          subtitle: String(body.subtitle || '').trim(),
          badge_text: String(body.badge_text || '').trim(),
          coupon_code: String(body.coupon_code || '').trim().toUpperCase(),
          theme_color: String(body.theme_color || 'emerald').trim() || 'emerald',
          sort_order: Number.isFinite(Number(body.sort_order)) ? parseInt(body.sort_order, 10) : 0,
          is_active: body.is_active !== false,
          updated_at: new Date().toISOString(),
        };
        const id = body.id ? encodeURIComponent(String(body.id).trim()) : '';
        if (id) {
          const rows = await sbRequest(`offers?id=eq.${id}`, 'PATCH', payload, { Prefer: 'return=representation' });
          return json(200, { success: true, offer: (rows && rows[0]) || null, message: 'Offer updated.' }, {}, event);
        } else {
          const rows = await sbRequest('offers', 'POST', payload, { Prefer: 'return=representation' });
          return json(200, { success: true, offer: (rows && rows[0]) || null, message: 'Offer created.' }, {}, event);
        }
      }
      if (action === 'adminToggleOffer') {
        const id = encodeURIComponent(String(body.id || '').trim());
        if (!id) return json(400, { success: false, message: 'Missing offer id.' }, {}, event);
        const isActive = !!body.is_active;
        const rows = await sbRequest(`offers?id=eq.${id}`, 'PATCH', { is_active: isActive, updated_at: new Date().toISOString() }, { Prefer: 'return=representation' });
        return json(200, { success: true, offer: (rows && rows[0]) || null, message: isActive ? 'Offer turned ON.' : 'Offer turned OFF.' }, {}, event);
      }
      if (action === 'adminDeleteOffer') {
        const id = encodeURIComponent(String(body.id || '').trim());
        if (!id) return json(400, { success: false, message: 'Missing offer id.' }, {}, event);
        await sbRequest(`offers?id=eq.${id}`, 'DELETE');
        return json(200, { success: true, message: 'Offer deleted.' }, {}, event);
      }

      // Coupons CRUD + On/Off Toggle (keyed by code, compatible with tables without id column)
      if (action === 'adminListCoupons') {
        const rows = await sbRequest('coupons?select=*&order=code.asc', 'GET');
        return json(200, { success: true, coupons: rows || [] }, {}, event);
      }
      if (action === 'adminSaveCoupon') {
        const code = String(body.code || '').trim().toUpperCase();
        if (!code) return json(400, { success: false, message: 'Coupon code is required.' }, {}, event);
        const discountType = body.discount_type === 'flat' ? 'flat' : 'percent';
        const discountValue = Math.max(0, Number(body.discount_value || 0));
        const minOrder = Math.max(0, Number(body.min_order_amount ?? body.min_order ?? 0));
        const maxDiscount = body.max_discount !== '' && body.max_discount !== null && body.max_discount !== undefined
          ? Math.max(0, Number(body.max_discount))
          : null;
        const expiresAt = body.expires_at ? String(body.expires_at).trim() : null;
        const payload = {
          code,
          description: String(body.description || '').trim(),
          discount_type: discountType,
          discount_value: discountValue,
          min_order_amount: minOrder,
          max_discount: maxDiscount,
          expires_at: expiresAt || null,
          active: body.active !== undefined ? !!body.active : (body.is_active !== false),
          updated_at: new Date().toISOString(),
        };
        const origCode = String(body.orig_code || '').trim().toUpperCase();
        if (origCode) {
          const rows = await sbRequest(`coupons?code=eq.${encodeURIComponent(origCode)}`, 'PATCH', payload, { Prefer: 'return=representation' });
          return json(200, { success: true, coupon: (rows && rows[0]) || null, message: 'Coupon updated.' }, {}, event);
        } else {
          const rows = await sbRequest('coupons', 'POST', payload, { Prefer: 'return=representation' });
          return json(200, { success: true, coupon: (rows && rows[0]) || null, message: 'Coupon created.' }, {}, event);
        }
      }
      if (action === 'adminToggleCoupon') {
        const code = String(body.code || '').trim().toUpperCase();
        if (!code) return json(400, { success: false, message: 'Missing coupon code.' }, {}, event);
        const isActive = body.active !== undefined ? !!body.active : !!body.is_active;
        const rows = await sbRequest(`coupons?code=eq.${encodeURIComponent(code)}`, 'PATCH', { active: isActive, updated_at: new Date().toISOString() }, { Prefer: 'return=representation' });
        return json(200, { success: true, coupon: (rows && rows[0]) || null, message: isActive ? 'Coupon turned ON.' : 'Coupon turned OFF.' }, {}, event);
      }
      if (action === 'adminDeleteCoupon') {
        const code = String(body.code || '').trim().toUpperCase();
        if (!code) return json(400, { success: false, message: 'Missing coupon code.' }, {}, event);
        await sbRequest(`coupons?code=eq.${encodeURIComponent(code)}`, 'DELETE');
        return json(200, { success: true, message: 'Coupon deleted.' }, {}, event);
      }

      // Exercise Copies CRUD + On/Off Toggle
      if (action === 'adminListExerciseCopies') {
        const rows = await sbRequest('exercise_copies?select=*&order=sort_order.asc,id.desc', 'GET');
        return json(200, { success: true, exercise_copies: rows || [] }, {}, event);
      }
      if (action === 'adminSaveExerciseCopy') {
        const title = String(body.title || '').trim();
        if (!title) return json(400, { success: false, message: 'Exercise copy title is required.' }, {}, event);
        const payload = {
          title,
          brand: String(body.brand || '').trim(),
          copy_type: String(body.copy_type || 'Ruled').trim() || 'Ruled',
          pages: Math.max(0, parseInt(body.pages || 0, 10) || 0),
          size: String(body.size || '').trim(),
          binding: String(body.binding || 'Softbound').trim() || 'Softbound',
          mrp: Math.max(0, Number(body.mrp || 0)),
          price: Math.max(0, Number(body.price || 0)),
          stock_qty: Math.max(0, parseInt(body.stock_qty ?? 1, 10) || 0),
          is_active: body.is_active !== false,
          image_url: String(body.image_url || '').trim(),
          description: String(body.description || '').trim(),
          sort_order: Number.isFinite(Number(body.sort_order)) ? parseInt(body.sort_order, 10) : 0,
          updated_at: new Date().toISOString(),
        };
        if (body.id) {
          const rows = await sbRequest(`exercise_copies?id=eq.${encodeURIComponent(body.id)}`, 'PATCH', payload, { Prefer: 'return=representation' });
          return json(200, { success: true, exercise_copy: (rows && rows[0]) || null, message: 'Exercise copy updated.' }, {}, event);
        } else {
          const rows = await sbRequest('exercise_copies', 'POST', payload, { Prefer: 'return=representation' });
          return json(200, { success: true, exercise_copy: (rows && rows[0]) || null, message: 'Exercise copy created.' }, {}, event);
        }
      }
      if (action === 'adminToggleExerciseCopy') {
        if (!body.id) return json(400, { success: false, message: 'Missing exercise copy id.' }, {}, event);
        const isActive = !!body.is_active;
        const rows = await sbRequest(`exercise_copies?id=eq.${encodeURIComponent(body.id)}`, 'PATCH', { is_active: isActive, updated_at: new Date().toISOString() }, { Prefer: 'return=representation' });
        return json(200, { success: true, exercise_copy: (rows && rows[0]) || null, message: isActive ? 'Exercise copy turned ON.' : 'Exercise copy turned OFF.' }, {}, event);
      }
      // Account Deletion Requests CRUD + Full Seller & Books Delete
      if (action === 'adminListDeletionRequests') {
        const reqRows = await sbRequest(
          'account_deletion_requests?select=*&order=requested_at.desc,id.desc&limit=200',
          'GET'
        );
        const list = Array.isArray(reqRows) ? reqRows : [];
        const enriched = [];
        for (const r of list) {
          let bookCount = 0;
          try {
            const em = String(r.email || '').trim().toLowerCase();
            if (em && r.status === 'pending') {
              const bRows = await sbRequest(`books?select=id&email=eq.${encodeURIComponent(em)}`, 'GET');
              bookCount = Array.isArray(bRows) ? bRows.length : 0;
            } else if (r.deleted_books_count) {
              bookCount = Number(r.deleted_books_count) || 0;
            }
          } catch (_) {}
          enriched.push({ ...r, book_count: bookCount });
        }
        return json(200, { success: true, requests: enriched }, {}, event);
      }
      if (action === 'adminDeleteSellerAccount') {
        const requestId = body.id ? encodeURIComponent(String(body.id).trim()) : '';
        const targetEmail = String(body.email || '').trim().toLowerCase();
        if (!targetEmail) {
          return json(400, { success: false, message: 'Missing seller email.' }, {}, event);
        }
        const encEmail = encodeURIComponent(targetEmail);
        // 1. Delete all books added by this seller
        const deletedBooks = await sbRequest(
          `books?email=eq.${encEmail}`,
          'DELETE',
          null,
          { Prefer: 'return=representation' }
        );
        const deletedBooksCount = Array.isArray(deletedBooks) ? deletedBooks.length : 0;
        // 2. Delete seller account from users table
        let deletedUser = false;
        try {
          const delUsers = await sbRequest(
            `users?email=eq.${encEmail}`,
            'DELETE',
            null,
            { Prefer: 'return=representation' }
          );
          deletedUser = Array.isArray(delUsers) && delUsers.length > 0;
        } catch (_) {}
        // 3. Mark deletion request(s) for this seller as deleted
        const patchBody = {
          status: 'deleted',
          deleted_books_count: deletedBooksCount,
          resolved_at: new Date().toISOString()
        };
        if (requestId) {
          await sbRequest(`account_deletion_requests?id=eq.${requestId}`, 'PATCH', patchBody);
        } else {
          await sbRequest(`account_deletion_requests?email=eq.${encEmail}&status=eq.pending`, 'PATCH', patchBody);
        }
        // 4. Trigger automatic confirmation email to seller via Google Apps Script
        let emailSent = false;
        let emailError = '';
        try {
          let sellerName = String(body.sellerName || '').trim();
          let shopName = String(body.shopName || '').trim();
          if (requestId && (!sellerName || !shopName)) {
            const reqInfo = await sbRequest(
              `account_deletion_requests?select=seller_name,shop_name&id=eq.${requestId}&limit=1`,
              'GET'
            );
            if (Array.isArray(reqInfo) && reqInfo[0]) {
              sellerName = sellerName || String(reqInfo[0].seller_name || '');
              shopName = shopName || String(reqInfo[0].shop_name || '');
            }
          }
          const mailRes = await fetch(APPS_SCRIPT_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify({
              action: 'sendAccountDeletedEmail',
              token: body.token,
              email: targetEmail,
              sellerName,
              shopName,
              deletedBooksCount
            }),
          });
          const mailData = await mailRes.json().catch(() => null);
          if (mailData && (mailData.ok || mailData.success)) {
            emailSent = true;
          } else {
            emailError = (mailData && mailData.message) || 'Email handler not deployed yet.';
          }
        } catch (mailErr) {
          emailError = mailErr.message || 'Could not reach email service.';
        }
        return json(200, {
          success: true,
          deletedBooksCount,
          deletedUser,
          emailSent,
          emailError,
          message: emailSent
            ? `Deleted ${deletedBooksCount} book(s), seller account (${targetEmail}), and confirmation email sent.`
            : `Deleted ${deletedBooksCount} book(s) and seller account (${targetEmail}). (Email not sent: ${emailError || 'deploy Apps Script snippet'})`
        }, {}, event);
      }

      // Ebooks CRUD (AI-made ebooks, fixed price Rs. 9, Drive image upload/auto-delete)
      if (action === 'adminListEbooks') {
        const rows = await sbRequest('ebooks?select=*&order=id.desc', 'GET');
        return json(200, { success: true, ebooks: Array.isArray(rows) ? rows : [] }, {}, event);
      }
      if (action === 'adminSaveEbook') {
        const title = proxyToTitleCase(body.title || '');
        if (!title) return json(400, { success: false, message: 'Ebook title is required.' }, {}, event);
        const author = proxyToTitleCase(body.author || '');
        const id = body.id ? encodeURIComponent(String(body.id).trim()) : '';

        let imageUrl = String(body.existing_image_url || '').trim();
        let driveFileId = String(body.existing_drive_file_id || '').trim();
        const oldDriveFileId = driveFileId;

        if (body.imageBase64) {
          const upRes = await fetch(APPS_SCRIPT_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify({
              action: 'uploadEbookImage',
              token: body.token,
              imageBase64: body.imageBase64,
              imageMime: body.imageMime || 'image/webp',
              imageName: body.imageName || ('ebook-' + Date.now() + '.webp')
            })
          });
          const upData = await upRes.json().catch(() => null);
          if (!upData || !(upData.ok || upData.success) || !upData.imageUrl) {
            return json(500, { success: false, message: (upData && upData.message) || 'Drive image upload failed. Make sure uploadEbookImage is deployed in WebApp.gs.' }, {}, event);
          }
          imageUrl = upData.imageUrl;
          driveFileId = upData.fileId || '';
          // If replacing an existing image, remove the old file from Google Drive
          if (id && oldDriveFileId && oldDriveFileId !== driveFileId) {
            fetch(APPS_SCRIPT_URL, {
              method: 'POST',
              headers: { 'Content-Type': 'text/plain' },
              body: JSON.stringify({ action: 'deleteEbookImage', token: body.token, fileId: oldDriveFileId })
            }).catch(() => {});
          }
        } else if (!id && !imageUrl) {
          return json(400, { success: false, message: 'Please upload an ebook cover image.' }, {}, event);
        }

        const payload = {
          title,
          author,
          language: String(body.language || 'English').trim() || 'English',
          category: String(body.category || 'General').trim() || 'General',
          description: String(body.description || '').trim(),
          price: (Number.isFinite(Number(body.price)) && Number(body.price) > 0) ? Number(body.price) : 9,
          pages: (body.pages !== '' && body.pages != null && parseInt(body.pages, 10) > 0) ? parseInt(body.pages, 10) : null,
          audience: String(body.audience || '').trim().toLowerCase() === 'kids' ? 'Kids' : 'Adult',
          image_url: imageUrl,
          drive_file_id: driveFileId,
          is_active: body.is_active !== false,
          updated_at: new Date().toISOString()
        };

        if (id) {
          const rows = await sbRequest(`ebooks?id=eq.${id}`, 'PATCH', payload, { Prefer: 'return=representation' });
          return json(200, { success: true, ebook: (rows && rows[0]) || null, message: 'Ebook updated successfully.' }, {}, event);
        } else {
          const rows = await sbRequest('ebooks', 'POST', payload, { Prefer: 'return=representation' });
          return json(200, { success: true, ebook: (rows && rows[0]) || null, message: 'Ebook added successfully.' }, {}, event);
        }
      }
      if (action === 'adminDeleteEbook') {
        const id = encodeURIComponent(String(body.id || '').trim());
        if (!id) return json(400, { success: false, message: 'Missing ebook id.' }, {}, event);
        let driveFileId = '';
        try {
          const existing = await sbRequest(`ebooks?select=drive_file_id&id=eq.${id}&limit=1`, 'GET');
          if (Array.isArray(existing) && existing[0] && existing[0].drive_file_id) {
            driveFileId = String(existing[0].drive_file_id).trim();
          }
        } catch (_) {}
        await sbRequest(`ebooks?id=eq.${id}`, 'DELETE');
        if (driveFileId) {
          fetch(APPS_SCRIPT_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify({ action: 'deleteEbookImage', token: body.token, fileId: driveFileId })
          }).catch(() => {});
        }
        return json(200, { success: true, message: 'Ebook deleted (including Drive image).' }, {}, event);
      }

      if (action === 'adminDeleteExerciseCopy') {
        if (!body.id) return json(400, { success: false, message: 'Missing exercise copy id.' }, {}, event);
        await sbRequest(`exercise_copies?id=eq.${encodeURIComponent(body.id)}`, 'DELETE');
        return json(200, { success: true, message: 'Exercise copy deleted.' }, {}, event);
      }
    }

    return json(400, { ok: false, message: `Unsupported action: ${action}` }, {}, event);
  } catch (err) {
    return json(500, { ok: false, message: err.message || 'Server error' }, {}, event);
  }
};