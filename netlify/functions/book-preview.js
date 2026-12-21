// Netlify Function: Dynamic Open Graph / Twitter / SEO Meta Tags for book.html?id=...
const fs = require('fs');
const path = require('path');

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://bxivghromqjuzrsatisk.supabase.co';
const SUPABASE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_dxdXuhBao3X1D5n9PO_gqA_5Jr-ycXm';
const SITE_URL = (process.env.URL || 'https://readora-onlinebookstore.netlify.app').replace(/\/+$/, '');

function escHtml(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function loadBookHtmlTemplate() {
  const candidates = [
    path.join(process.cwd(), 'book.html'),
    path.join(__dirname, '..', '..', 'book.html'),
    path.join(__dirname, 'book.html')
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return fs.readFileSync(p, 'utf8');
  }
  return null;
}

exports.handler = async function (event) {
  const template = loadBookHtmlTemplate();
  if (!template) return { statusCode: 404, body: 'book.html template not found' };

  const qs = event.queryStringParameters || {};
  const rawId = String(qs.id || qs.book_id || '').trim();
  if (!rawId) {
    return {
      statusCode: 200,
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=120' },
      body: template
    };
  }

  try {
    const apiUrl = `${SUPABASE_URL}/rest/v1/public_books?book_id=eq.${encodeURIComponent(rawId)}&select=book_id,book_title,author,publishers,category,language,condition,new_price,old_price,image,shop_name&limit=1`;
    const resp = await fetch(apiUrl, { headers: { apikey: SUPABASE_KEY, Accept: 'application/json' } });
    if (!resp.ok) return { statusCode: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' }, body: template };

    const rows = await resp.json();
    const book = Array.isArray(rows) && rows.length ? rows[0] : null;
    if (!book) return { statusCode: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' }, body: template };

    const title = String(book.book_title || 'Book Details').trim();
    const author = String(book.author || '').trim();
    const price = Number(book.new_price || 0);
    const cond = String(book.condition || 'New').trim();
    const pub = String(book.publishers || '').trim();
    const pageTitle = `${title}${author ? ' by ' + author : ''} — ₹${price} | Readora`;
    const desc = `Buy ${title}${author ? ' by ' + author : ''} (${cond}${pub ? ', ' + pub : ''}) for ₹${price} on Readora. Free delivery on ₹599+.`;

    let img = String(book.image || '').trim();
    if (!img || !/^https?:\/\//i.test(img)) img = `${SITE_URL}/${(img || 'logo2.webp').replace(/^\/+/, '')}`;
    const canonical = `${SITE_URL}/book.html?id=${encodeURIComponent(rawId)}`;

    const jsonLd = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'Book',
      name: title,
      author: author ? { '@type': 'Person', name: author } : undefined,
      publisher: pub ? { '@type': 'Organization', name: pub } : undefined,
      image: img,
      url: canonical,
      offers: {
        '@type': 'Offer',
        priceCurrency: 'INR',
        price: price,
        availability: 'https://schema.org/InStock',
        url: canonical
      }
    }).replace(/<\/script/gi, '<\\/script');

    let out = template;
    out = out.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escHtml(pageTitle)}</title>`);
    out = out.replace(/<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i, `<meta name="description" content="${escHtml(desc)}">`);
    out = out.replace(/<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:title" content="${escHtml(pageTitle)}">`);
    out = out.replace(/<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:description" content="${escHtml(desc)}">`);
    out = out.replace(/<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:image" content="${escHtml(img)}">`);

    const extraMeta = [
      `<meta property="og:url" content="${escHtml(canonical)}">`,
      `<meta name="twitter:card" content="summary_large_image">`,
      `<meta name="twitter:title" content="${escHtml(pageTitle)}">`,
      `<meta name="twitter:description" content="${escHtml(desc)}">`,
      `<meta name="twitter:image" content="${escHtml(img)}">`,
      `<link rel="canonical" href="${escHtml(canonical)}">`,
      `<script type="application/ld+json">${jsonLd}</script>`
    ].join('\n');

    out = out.replace('</head>', extraMeta + '\n</head>');

    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'public, max-age=300, stale-while-revalidate=600'
      },
      body: out
    };
  } catch (err) {
    return { statusCode: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' }, body: template };
  }
};
