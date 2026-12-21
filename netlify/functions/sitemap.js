const SB_URL = 'https://bxivghromqjuzrsatisk.supabase.co';
const SB_KEY = 'sb_publishable_dxdXuhBao3X1D5n9PO_gqA_5Jr-ycXm';
const SITE_URL = 'https://readora-onlinebookstore.netlify.app';

const STATIC_URLS = [
  { loc: `${SITE_URL}/`, priority: '1.0' },
  { loc: `${SITE_URL}/newarrival.html`, priority: '0.9' },
  { loc: `${SITE_URL}/authors.html`, priority: '0.8' },
  { loc: `${SITE_URL}/publications.html`, priority: '0.8' },
  { loc: `${SITE_URL}/sellers.html`, priority: '0.8' },
  { loc: `${SITE_URL}/Review.html`, priority: '0.7' },
  { loc: `${SITE_URL}/about.html`, priority: '0.6' }
];

function xmlEscape(str) {
  return String(str || '').replace(/[<>&'"]/g, c => ({
    '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;'
  }[c]));
}

exports.handler = async function () {
  const urls = [...STATIC_URLS];
  const pageSize = 1000;
  let offset = 0;

  try {
    while (offset < 45000) {
      const endpoint = `${SB_URL}/rest/v1/public_books?select=book_id,created_at&order=book_id.asc&limit=${pageSize}&offset=${offset}`;
      const headers = { apikey: SB_KEY };
      if (SB_KEY.startsWith('eyJ')) headers.Authorization = `Bearer ${SB_KEY}`;
      const res = await fetch(endpoint, { headers });
      if (!res.ok) break;
      const rows = await res.json();
      if (!Array.isArray(rows) || rows.length === 0) break;

      for (const r of rows) {
        if (!r || r.book_id == null) continue;
        const lastmod = r.created_at ? String(r.created_at).slice(0, 10) : '';
        urls.push({
          loc: `${SITE_URL}/book.html?id=${encodeURIComponent(String(r.book_id))}`,
          lastmod,
          priority: '0.7'
        });
      }
      if (rows.length < pageSize) break;
      offset += pageSize;
    }
  } catch (err) {
    console.error('Dynamic sitemap error:', err);
  }

  const body = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls.map(u => {
      const lm = u.lastmod ? `<lastmod>${xmlEscape(u.lastmod)}</lastmod>` : '';
      return `  <url><loc>${xmlEscape(u.loc)}</loc>${lm}<priority>${u.priority}</priority></url>`;
    }),
    '</urlset>'
  ].join('\n');

  return {
    statusCode: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=21600'
    },
    body
  };
};
