/* Readora Ebooks Page Logic (exact index.html parity)
 * - Fetches ONLY from the `ebooks` table (supabase-proxy + direct public RLS fallback)
 * - Word-start prefix matching from 1st word to last word on Title & Author
 * - Highlights matched prefix with .sug-match color in suggestions & search result cards
 * - Separate "Matching Ebooks" and "Matching Authors" sections in search results
 * - Ebook-only Recent Search History (localStorage: 'readora_ebook_search_history')
 * - "You May Also Like" section (#search-related-section) below search results
 * - Exact 8 ebooks per page pagination (BOOKS_PER_PAGE = 8) in #see-more-container
 * - Full mobile swipe animation via swipe-handler.js (window.currentFilteredBooks + window.showBookDetails + window.ReadoraPaging)
 * - Dynamic price, Pages, Adult/Kids, Format: Digital Ebook, green WhatsApp button
 */

(function() {
  const SUPABASE_URL = 'https://bxivghromqjuzrsatisk.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_dxdXuhBao3X1D5n9PO_gqA_5Jr-ycXm';
  const PROXY_URL = (typeof location !== 'undefined' && ((location.hostname && location.hostname.includes('netlify')) || (location.port === '8888' && (location.hostname === 'localhost' || location.hostname === '127.0.0.1'))))
    ? '/.netlify/functions/supabase-proxy'
    : 'https://readora-onlinebookstore.netlify.app/.netlify/functions/supabase-proxy';

  const BOOKS_PER_PAGE = 8;
  const HISTORY_KEY = 'readora_ebook_search_history';
  const MAX_HISTORY = 6;

  let allEbooks = [];
  let latestFilteredBooks = [];
  let homePageIndex = 0;
  let activeLang = 'Bengali';
  let activeCategory = 'all';
  let currentShareEbook = null;
  let searchTimer = null;

  function waNumber() {
    return (window.ReadoraConfig && ReadoraConfig.contact && ReadoraConfig.contact.whatsapp && ReadoraConfig.contact.whatsapp.number) || '919330233178';
  }

  function toTitleCase(str) {
    return String(str || '').trim().replace(/\s+/g, ' ').replace(/(^|\s)([a-z])/g, function(_, sep, ch) {
      return sep + ch.toUpperCase();
    });
  }

  function esc(s) {
    if (window.SecurityUtils && typeof SecurityUtils.escapeHTML === 'function') {
      return SecurityUtils.escapeHTML(String(s || ''));
    }
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /* ================= WORD-START PREFIX MATCHING & HIGHLIGHTING (exact index-app.js logic) ================= */
  function findWordStartMatchIndex(source, query) {
    const src = String(source || '');
    const q = String(query || '').trim().toLowerCase();
    if (!src || !q) return { wordRank: -1, index: -1, length: 0 };
    const low = src.toLowerCase();
    const wordRegex = /[^\s]+/g;
    let m;
    let rank = 0;
    while ((m = wordRegex.exec(low)) !== null) {
      if (m[0].startsWith(q) || low.slice(m.index).startsWith(q)) {
        return { wordRank: rank, index: m.index, length: q.length };
      }
      rank += 1;
    }
    return { wordRank: -1, index: -1, length: 0 };
  }

  function highlightWordStart(text, query) {
    const source = String(text || '');
    const q = String(query || '').trim();
    if (!source || !q) return esc(source);
    const match = findWordStartMatchIndex(source, q);
    if (match.index === -1) return esc(source);
    const before = source.slice(0, match.index);
    const hit = source.slice(match.index, match.index + match.length);
    const after = source.slice(match.index + match.length);
    return `${esc(before)}<span class="sug-match">${esc(hit)}</span>${esc(after)}`;
  }

  /* ================= EBOOK-ONLY SEARCH HISTORY ================= */
  function loadHistory() {
    try {
      const raw = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
      return Array.isArray(raw) ? raw : [];
    } catch (_) {
      return [];
    }
  }

  function saveHistoryTerm(term) {
    const clean = String(term || '').trim();
    if (!clean) return;
    try {
      let list = loadHistory().filter(x => x.toLowerCase() !== clean.toLowerCase());
      list.unshift(clean);
      if (list.length > MAX_HISTORY) list = list.slice(0, MAX_HISTORY);
      localStorage.setItem(HISTORY_KEY, JSON.stringify(list));
    } catch (_) {}
  }

  function clearHistory() {
    try { localStorage.removeItem(HISTORY_KEY); } catch (_) {}
  }

  function buildWhatsAppUrl(eb) {
    const title = toTitleCase(eb.title);
    const lang = eb.language || 'English';
    const cat = eb.category || 'General';
    const authorLine = eb.author && String(eb.author).trim() ? `\nAuthor: ${toTitleCase(eb.author)}` : '';
    const msg = `Hello Readora! I want to order this Ebook:\n*${title}*${authorLine}\nLanguage: ${lang}\nCategory: ${cat}\nPrice: ₹${eb.price != null ? Number(eb.price) : 9}`;
    return `https://wa.me/${waNumber()}?text=${encodeURIComponent(msg)}`;
  }

  function getEbookImgUrls(eb) {
    const u = String((eb && eb.image_url) || '');
    const id = (eb && eb.drive_file_id) ? String(eb.drive_file_id).trim() : ((u.match(/[?&]id=([a-zA-Z0-9_-]+)/) || u.match(/\/d\/([a-zA-Z0-9_-]+)/) || [])[1] || '');
    if (id) {
      return {
        primary: `https://lh3.googleusercontent.com/d/${encodeURIComponent(id)}=w800`,
        fallback: `https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w800`
      };
    }
    return { primary: u || 'bookimg.jpeg', fallback: 'bookimg.jpeg' };
  }

  function attachImgFallback(img) {
    if (!img) return;
    img.addEventListener('error', function() {
      if (!this.dataset.triedFb && this.dataset.fb) {
        this.dataset.triedFb = '1';
        this.src = this.dataset.fb;
      } else {
        this.src = this.dataset.fallback || 'bookimg.jpeg';
      }
    });
  }

  function getLangFilteredEbooks() {
    if (activeLang === 'all') return allEbooks;
    return allEbooks.filter(eb => String(eb.language || '').trim().toLowerCase() === activeLang.toLowerCase());
  }

  function getFilteredList() {
    const langRows = getLangFilteredEbooks();
    if (activeCategory === 'all') return langRows;
    return langRows.filter(eb => (String(eb.category || 'General').trim() || 'General') === activeCategory);
  }

  function renderCategories() {
    const nav = document.getElementById('subcategories-nav');
    if (!nav) return;
    const langRows = getLangFilteredEbooks();

    nav.innerHTML = `<button type="button" class="subcategory-btn${activeCategory === 'all' ? ' active' : ''}" data-category="all">All</button>`;

    const seen = new Set();
    const catNames = [];
    langRows.forEach(eb => {
      const cat = String(eb.category || 'General').trim() || 'General';
      if (!seen.has(cat)) {
        seen.add(cat);
        catNames.push(cat);
      }
    });
    catNames.sort((a, b) => a.localeCompare(b));

    catNames.forEach(cat => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'subcategory-btn' + (activeCategory === cat ? ' active' : '');
      btn.dataset.category = cat;
      btn.textContent = cat;
      nav.appendChild(btn);
    });
  }

  function createEbookCard(eb, opts) {
    opts = opts || {};
    const card = document.createElement('div');
    card.className = opts.isRelated ? 'book-card related-book-card' : 'book-card fade-in';

    const titleRaw = toTitleCase(eb.title);
    const authorRaw = eb.author && String(eb.author).trim() ? toTitleCase(eb.author) : '';
    const titleHtml = opts.highlightTitle ? highlightWordStart(titleRaw, opts.query) : esc(titleRaw);
    const authorHtml = authorRaw
      ? (opts.highlightAuthor ? highlightWordStart(authorRaw, opts.query) : esc(authorRaw))
      : '';
    const cat = String(eb.category || 'General').trim() || 'General';
    const lang = String(eb.language || 'English').trim() || 'English';
    const imgs = getEbookImgUrls(eb);
    const desc = eb.description || '';
    const wa = buildWhatsAppUrl(eb);

    card.innerHTML = `
      <div class="book-img">
        <img src="${esc(imgs.primary)}" data-fb="${esc(imgs.fallback)}" referrerpolicy="no-referrer" alt="${esc(titleRaw)}" class="book-card-img" loading="lazy" decoding="async" data-fallback="bookimg.jpeg">
        <div class="book-hover-badge">${esc(cat)}</div>
      </div>
      <div class="book-info">
        <div>
          <h3 class="book-title">${titleHtml}</h3>
          ${authorRaw ? `<p class="book-author">by ${authorHtml}</p>` : ''}
          <div class="book-meta-badges">
            <span class="book-meta-badge ebook-type-badge">Ebook</span>
            <span class="book-meta-badge ebook-lang-badge">${esc(lang)}</span>
            <span class="book-meta-badge">${esc(eb.audience === 'Kids' ? 'Kids' : 'Adult')}</span>
          </div>
          <div class="book-price"><span class="current-price">₹${eb.price != null ? Number(eb.price) : 9}</span></div>
        </div>
        <div class="book-actions">
          <a class="btn-add-cart add-to-cart-btn ebook-wa-btn" data-id="${esc(String(eb.id))}" href="${esc(wa)}" target="_blank" rel="noopener noreferrer" title="Order on WhatsApp" aria-label="Order ${esc(titleRaw)} on WhatsApp">
            <i class="fab fa-whatsapp"></i> WhatsApp
          </a>
        </div>
      </div>
      <div class="book-description-wrapper">
        <p class="book-description">${esc(desc)}</p>
      </div>
    `;

    attachImgFallback(card.querySelector('.book-card-img'));

    card.addEventListener('click', (e) => {
      if (!e.target.closest('.ebook-wa-btn')) {
        window.showBookDetails(eb.id);
      }
    });

    const waBtn = card.querySelector('.ebook-wa-btn');
    if (waBtn) waBtn.addEventListener('click', (e) => e.stopPropagation());

    return card;
  }

  /* ================= 8 BOOKS PER PAGE PAGINATION (exact index-app.js BOOKS_PER_PAGE = 8) ================= */
  function renderPager(total) {
    const box = document.getElementById('see-more-container');
    if (!box) return;
    if (total <= BOOKS_PER_PAGE) {
      box.innerHTML = '';
      return;
    }
    const maxPage = Math.max(0, Math.ceil(total / BOOKS_PER_PAGE) - 1);
    box.innerHTML = `
      <div class="ebook-pager">
        <button type="button" class="ebook-pager-btn" id="ebPrevPage" ${homePageIndex <= 0 ? 'disabled' : ''}>
          <i class="fas fa-chevron-left"></i> Previous
        </button>
        <span class="ebook-pager-info">Page ${homePageIndex + 1} of ${maxPage + 1}</span>
        <button type="button" class="ebook-pager-btn" id="ebNextPage" ${homePageIndex >= maxPage ? 'disabled' : ''}>
          Next <i class="fas fa-chevron-right"></i>
        </button>
      </div>
    `;
    const prev = document.getElementById('ebPrevPage');
    const next = document.getElementById('ebNextPage');
    if (prev) prev.addEventListener('click', () => {
      if (homePageIndex > 0) {
        homePageIndex -= 1;
        renderEbookCards();
        document.getElementById('categories').scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
    if (next) next.addEventListener('click', () => {
      if (homePageIndex < maxPage) {
        homePageIndex += 1;
        renderEbookCards();
        document.getElementById('categories').scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  }

  function renderEbookCards() {
    const grid = document.getElementById('category-books');
    if (!grid) return;

    latestFilteredBooks = getFilteredList();
    const maxPage = Math.max(0, Math.ceil(latestFilteredBooks.length / BOOKS_PER_PAGE) - 1);
    if (homePageIndex > maxPage) homePageIndex = maxPage;

    const pageStart = homePageIndex * BOOKS_PER_PAGE;
    const booksToShow = latestFilteredBooks.slice(pageStart, pageStart + BOOKS_PER_PAGE);

    // Sync active page strictly for swipe-handler.js
    window.currentFilteredBooks = booksToShow.map(eb => ({ ...eb, id: String(eb.id) }));

    if (!booksToShow.length) {
      grid.innerHTML = `<p class="no-books-placeholder">No ${activeLang === 'all' ? '' : esc(activeLang) + ' '}ebooks found in this category yet.</p>`;
      renderPager(0);
      return;
    }

    grid.innerHTML = '';
    booksToShow.forEach(eb => grid.appendChild(createEbookCard(eb)));
    renderPager(latestFilteredBooks.length);
  }

  // Expose pagination hook so swipe-handler.js seamlessly crosses page boundaries on mobile
  window.ReadoraPaging = {
    shiftMobilePageForSwipe: function(direction, currentId) {
      const idx = latestFilteredBooks.findIndex(b => String(b.id) === String(currentId));
      if (idx === -1) return '';
      const targetIdx = idx + direction;
      if (targetIdx < 0 || targetIdx >= latestFilteredBooks.length) return '';
      homePageIndex = Math.floor(targetIdx / BOOKS_PER_PAGE);
      renderEbookCards();
      return String(latestFilteredBooks[targetIdx].id);
    },
    prefetchMobileSwipeIfNeeded: function() {}
  };

  /* ================= YOU MAY ALSO LIKE (exact index.html style) ================= */
  function renderRelatedEbooks(matchedList) {
    const sec = document.getElementById('search-related-section');
    const grid = document.getElementById('search-related-grid');
    if (!sec || !grid) return;

    if (!matchedList || !matchedList.length) {
      sec.style.display = 'none';
      grid.innerHTML = '';
      return;
    }

    const matchedIds = new Set(matchedList.map(eb => String(eb.id)));
    const targetCats = new Set(matchedList.map(eb => String(eb.category || '').trim().toLowerCase()).filter(Boolean));
    const targetLangs = new Set(matchedList.map(eb => String(eb.language || '').trim().toLowerCase()).filter(Boolean));

    const candidates = allEbooks.filter(eb => !matchedIds.has(String(eb.id)));
    const scored = candidates.map(eb => {
      let score = 0;
      if (targetCats.has(String(eb.category || '').trim().toLowerCase())) score += 2;
      if (targetLangs.has(String(eb.language || '').trim().toLowerCase())) score += 1;
      return { eb, score };
    }).filter(x => x.score > 0);

    scored.sort((a, b) => b.score - a.score);
    const picks = scored.slice(0, 8).map(x => x.eb);

    if (!picks.length) {
      sec.style.display = 'none';
      grid.innerHTML = '';
      return;
    }

    grid.innerHTML = '';
    picks.forEach(eb => grid.appendChild(createEbookCard(eb, { isRelated: true })));
    sec.style.display = 'block';
  }

  /* ================= SEARCH BY WORD-START ON TITLE & AUTHOR ================= */
  function findEbookMatches(query) {
    const titleMatches = [];
    const authorMatches = [];
    allEbooks.forEach(eb => {
      const tm = findWordStartMatchIndex(eb.title, query);
      if (tm.wordRank !== -1) {
        titleMatches.push({ eb, rank: tm.wordRank, idx: tm.index });
      }
      if (eb.author && String(eb.author).trim()) {
        const am = findWordStartMatchIndex(eb.author, query);
        if (am.wordRank !== -1) {
          authorMatches.push({ eb, rank: am.wordRank, idx: am.index });
        }
      }
    });
    const byRank = (a, b) => (a.rank - b.rank) || (a.idx - b.idx) || String(a.eb.title || '').localeCompare(String(b.eb.title || ''));
    titleMatches.sort(byRank);
    authorMatches.sort(byRank);
    return { titleMatches, authorMatches };
  }

  function runEbookSearch(queryRaw, options) {
    options = options || {};
    const query = String(queryRaw || '').trim();
    const resultsGrid = document.getElementById('search-results');
    const suggestBox = document.getElementById('search-suggest-box');
    const clearBtn = document.getElementById('clear-search-btn');
    const phOverlay = document.getElementById('search-ph-overlay');

    if (clearBtn) clearBtn.style.display = query ? 'flex' : 'none';
    if (phOverlay) phOverlay.style.opacity = query ? '0' : '';

    if (!resultsGrid) return;
    if (!query) {
      resultsGrid.innerHTML = '';
      renderRelatedEbooks([]);
      if (suggestBox) { suggestBox.innerHTML = ''; setSuggestVisible(false); }
      const pageStart = homePageIndex * BOOKS_PER_PAGE;
      window.currentFilteredBooks = latestFilteredBooks.slice(pageStart, pageStart + BOOKS_PER_PAGE).map(eb => ({ ...eb, id: String(eb.id) }));
      return;
    }

    if (options.saveHistory) saveHistoryTerm(query);

    const { titleMatches, authorMatches } = findEbookMatches(query);
    resultsGrid.innerHTML = '';

    const combinedForSwipe = [];
    const seenIds = new Set();

    if (!titleMatches.length && !authorMatches.length) {
      resultsGrid.innerHTML = `<p class="no-books-placeholder">No ebooks found for "${esc(query)}".</p>`;
      renderRelatedEbooks([]);
      return;
    }

    // Separate section 1: Matching Ebook Titles
    if (titleMatches.length) {
      const hdr = document.createElement('h3');
      hdr.className = 'ebook-search-group';
      hdr.textContent = `Matching Ebooks (${titleMatches.length})`;
      resultsGrid.appendChild(hdr);

      titleMatches.forEach(({ eb }) => {
        resultsGrid.appendChild(createEbookCard(eb, { query, highlightTitle: true }));
        if (!seenIds.has(String(eb.id))) { seenIds.add(String(eb.id)); combinedForSwipe.push(eb); }
      });
    }

    // Separate section 2: Matching Authors
    if (authorMatches.length) {
      const hdr = document.createElement('h3');
      hdr.className = 'ebook-search-group';
      hdr.textContent = `Matching Authors (${authorMatches.length})`;
      resultsGrid.appendChild(hdr);

      authorMatches.forEach(({ eb }) => {
        resultsGrid.appendChild(createEbookCard(eb, { query, highlightAuthor: true }));
        if (!seenIds.has(String(eb.id))) { seenIds.add(String(eb.id)); combinedForSwipe.push(eb); }
      });
    }

    window.currentFilteredBooks = combinedForSwipe.map(eb => ({ ...eb, id: String(eb.id) }));
    renderRelatedEbooks(combinedForSwipe);

    if (options.scroll) {
      resultsGrid.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }

  function setSuggestVisible(show) {
    const sb = document.getElementById('search-suggest-box');
    if (!sb) return;
    if (show) {
      sb.classList.add('active');
      sb.style.display = 'block';
    } else {
      sb.classList.remove('active');
      sb.style.display = 'none';
    }
  }

  function renderHistoryDropdown() {
    const suggestBox = document.getElementById('search-suggest-box');
    if (!suggestBox) return;
    const history = loadHistory();
    if (!history.length) {
      suggestBox.innerHTML = '';
      setSuggestVisible(false);
      return;
    }
    suggestBox.innerHTML = `
      <div class="ebook-history-hdr">
        <span><i class="fas fa-clock-rotate-left"></i> Recent Ebook Searches</span>
        <button type="button" class="ebook-history-clear" id="ebClearHistBtn">Clear</button>
      </div>
      ${history.map(term => `
        <div class="sug-item search-suggest-item" data-history="${esc(term)}">
          <i class="fas fa-history" style="color:#94a3b8;margin-right:8px;font-size:.82rem;"></i>
          <span class="suggest-title">${esc(term)}</span>
        </div>
      `).join('')}
    `;
    setSuggestVisible(true);
  }

  function renderSearchSuggestions(queryRaw) {
    const suggestBox = document.getElementById('search-suggest-box');
    if (!suggestBox) return;
    const query = String(queryRaw || '').trim();
    if (!query) {
      renderHistoryDropdown();
      return;
    }
    const { titleMatches, authorMatches } = findEbookMatches(query);
    const items = [];
    const seen = new Set();

    if (titleMatches.length) {
      items.push('<div class="sug-group-label">Ebooks</div>');
      titleMatches.slice(0, 6).forEach(({ eb }) => {
        if (seen.has('t:' + eb.id)) return;
        seen.add('t:' + eb.id);
        items.push(`
          <div class="sug-item search-suggest-item" data-id="${esc(String(eb.id))}" data-term="${esc(toTitleCase(eb.title))}">
            <span class="suggest-title">${highlightWordStart(toTitleCase(eb.title), query)}</span>
          </div>
        `);
      });
    }

    const seenAuthors = new Set();
    const authorItems = [];
    authorMatches.forEach(({ eb }) => {
      const aName = toTitleCase(eb.author);
      if (!aName || seenAuthors.has(aName.toLowerCase()) || seenAuthors.size >= 5) return;
      seenAuthors.add(aName.toLowerCase());
      authorItems.push(`
        <div class="sug-item search-suggest-item" data-term="${esc(aName)}">
          <span class="suggest-title">${highlightWordStart(aName, query)}</span>
        </div>
      `);
    });
    if (authorItems.length) {
      items.push('<div class="sug-group-label">Authors</div>');
      items.push(...authorItems);
    }

    if (!items.length) {
      suggestBox.innerHTML = '';
      setSuggestVisible(false);
      return;
    }
    suggestBox.innerHTML = items.join('');
    setSuggestVisible(true);
  }

  function setupSearch() {
    const input = document.getElementById('search-input');
    const clearBtn = document.getElementById('clear-search-btn');
    const searchBtn = document.getElementById('search-inline-btn');
    const suggestBox = document.getElementById('search-suggest-box');
    const phOverlay = document.getElementById('search-ph-overlay');
    const phSlot = document.getElementById('search-ph-slot');
    if (!input) return;

    if (phSlot) {
      const words = ['Ebook Title', 'Author Name'];
      let idx = 0;
      phSlot.textContent = words[0];
      setInterval(() => {
        if (input.value || document.activeElement === input) return;
        idx = (idx + 1) % words.length;
        phSlot.textContent = words[idx];
      }, 2400);
    }

    input.addEventListener('focus', () => {
      if (phOverlay) phOverlay.style.opacity = '0';
      if (!input.value.trim()) renderHistoryDropdown();
      else renderSearchSuggestions(input.value);
    });

    input.addEventListener('click', () => {
      if (!input.value.trim()) renderHistoryDropdown();
    });

    input.addEventListener('blur', () => {
      if (phOverlay && !input.value.trim()) phOverlay.style.opacity = '';
      setTimeout(() => { if (suggestBox) setSuggestVisible(false); }, 180);
    });

    input.addEventListener('input', () => {
      const val = input.value;
      if (clearBtn) clearBtn.style.display = val.trim() ? 'flex' : 'none';
      if (phOverlay) phOverlay.style.opacity = val.trim() ? '0' : '';
      if (!val.trim()) {
        runEbookSearch('', { scroll: false, saveHistory: false });
        renderHistoryDropdown();
      } else {
        renderSearchSuggestions(val);
      }
    });

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (suggestBox) setSuggestVisible(false);
        runEbookSearch(input.value, { scroll: true, saveHistory: true });
      }
    });

    if (searchBtn) {
      searchBtn.addEventListener('click', () => {
        if (suggestBox) setSuggestVisible(false);
        runEbookSearch(input.value, { scroll: true, saveHistory: true });
      });
    }

    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        input.value = '';
        clearBtn.style.display = 'none';
        if (phOverlay) phOverlay.style.opacity = '';
        runEbookSearch('', { scroll: false, saveHistory: false });
        renderHistoryDropdown();
        input.focus();
      });
    }

    if (suggestBox) {
      suggestBox.addEventListener('mousedown', (e) => {
        if (e.target.closest('#ebClearHistBtn')) {
          e.preventDefault();
          clearHistory();
          suggestBox.innerHTML = '';
          setSuggestVisible(false);
          return;
        }
        const item = e.target.closest('.search-suggest-item');
        if (!item) return;
        e.preventDefault();
        const histTerm = item.dataset.history;
        const term = item.dataset.term;
        const id = item.dataset.id;
        setSuggestVisible(false);
        if (histTerm) {
          input.value = histTerm;
          runEbookSearch(histTerm, { scroll: true, saveHistory: true });
          return;
        }
        if (term) {
          input.value = term;
          saveHistoryTerm(term);
        }
        if (id) {
          runEbookSearch(term || input.value, { scroll: false, saveHistory: false });
          window.showBookDetails(id);
        } else if (term) {
          runEbookSearch(term, { scroll: true, saveHistory: true });
        }
      });
    }
  }

  window.setEbookLanguage = function(lang) {
    activeLang = (lang === 'English') ? 'English' : 'Bengali';
    activeCategory = 'all';
    homePageIndex = 0;
    document.querySelectorAll('#language-nav .language-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.language === activeLang);
    });
    renderCategories();
    renderEbookCards();
  };

  function setupCategoryDelegation() {
    const nav = document.getElementById('subcategories-nav');
    if (!nav) return;
    nav.addEventListener('click', (e) => {
      const btn = e.target.closest('.subcategory-btn');
      if (!btn) return;
      activeCategory = btn.dataset.category || 'all';
      homePageIndex = 0;
      nav.querySelectorAll('.subcategory-btn').forEach(b => b.classList.toggle('active', b === btn));
      renderEbookCards();
    });
  }

  function openEbookDetails(id) {
    const eb = allEbooks.find(x => String(x.id) === String(id));
    if (!eb) return;
    currentShareEbook = eb;

    const title = toTitleCase(eb.title);
    const authorRaw = eb.author && String(eb.author).trim() ? toTitleCase(eb.author) : '';
    const imgs = getEbookImgUrls(eb);
    const lang = eb.language || 'English';
    const cat = eb.category || 'General';
    const wa = buildWhatsAppUrl(eb);

    const modalWa = document.getElementById('modal-wa-btn');
    if (modalWa) {
      modalWa.href = wa;
      modalWa.dataset.id = String(eb.id);
    }

    const content = document.getElementById('book-details-content');
    if (content) {
      const descHTML = eb.description
        ? `<div style="margin-top: 20px; text-align: left;">
             <h3 style="font-size: 16px; margin-bottom: 10px; color: var(--dark);">Description:</h3>
             <p class="book-details-desc" id="book-desc-text">${esc(eb.description)}</p>
           </div>`
        : '';

      content.innerHTML = `
        <span id="details-add-to-cart-btn" data-id="${esc(String(eb.id))}" style="display:none;" aria-hidden="true"></span>
        <div class="book-details-img">
          <img src="${esc(imgs.primary)}" data-fb="${esc(imgs.fallback)}" referrerpolicy="no-referrer" alt="${esc(title)}" class="book-details-image" loading="lazy" decoding="async" data-fallback="bookimg.jpeg">
        </div>
        <div class="book-details-info">
          <h2 style="margin: 0; text-align: center; margin-bottom: 10px;">${esc(title)}</h2>
          ${authorRaw ? `<p class="book-details-author">by ${esc(authorRaw)}</p>` : ''}
          <div style="margin: 15px 0; padding: 15px; background: #f9f9f9; border-radius: 6px; text-align: left;">
            <p style="font-size: 14px; color: var(--dark); margin-bottom: 8px;"><strong>Format:</strong> Digital Ebook</p>
            <p style="font-size: 14px; color: var(--dark); margin-bottom: 8px;"><strong>Language:</strong> ${esc(lang)}</p>
            <p style="font-size: 14px; color: var(--dark); margin-bottom: 8px;"><strong>Category:</strong> ${esc(cat)}</p>
            <p style="font-size: 14px; color: var(--dark); margin-bottom: 8px;"><strong>For:</strong> ${esc(eb.audience === 'Kids' ? 'Kids' : 'Adult')}</p>
            ${eb.pages ? `<p style="font-size: 14px; color: var(--dark); margin-bottom: 8px;"><strong>Pages:</strong> ${Number(eb.pages)}</p>` : ''}
            <p style="font-size: 14px; margin-bottom: 0; font-weight: 700; color: #047857;"><strong>Availability:</strong> Instant via WhatsApp</p>
          </div>
          <div class="book-details-price"><span class="current-price">₹${eb.price != null ? Number(eb.price) : 9}</span></div>
          ${descHTML}
        </div>
      `;

      attachImgFallback(content.querySelector('.book-details-image'));
    }

    const modal = document.getElementById('book-details-modal');
    if (modal) {
      modal.style.display = 'block';
      document.body.style.overflow = 'hidden';
    }
  }

  window.openEbookDetails = openEbookDetails;
  window.showBookDetails = openEbookDetails;

  function closeEbookModal() {
    const modal = document.getElementById('book-details-modal');
    if (modal) {
      modal.style.display = 'none';
      document.body.style.overflow = '';
    }
  }

  function setupModals() {
    const closeBtn = document.getElementById('close-ebook-modal');
    const modal = document.getElementById('book-details-modal');
    if (closeBtn) closeBtn.addEventListener('click', closeEbookModal);
    window.addEventListener('click', function(e) {
      if (e.target === modal) closeEbookModal();
    });

    const shareBtn = document.getElementById('modal-share-btn');
    const shareModal = document.getElementById('share-modal');
    const closeShare = document.querySelector('.close-share-modal');
    const shareInput = document.getElementById('share-link-input');
    const copyBtn = document.getElementById('btn-copy-link');
    const waShare = document.getElementById('share-whatsapp');
    const igShare = document.getElementById('share-instagram');
    const fbShare = document.getElementById('share-facebook');

    if (shareBtn && shareModal) {
      shareBtn.addEventListener('click', function() {
        const url = window.location.href.split('#')[0] + (currentShareEbook ? '#ebook-' + currentShareEbook.id : '');
        if (shareInput) shareInput.value = url;
        shareModal.style.display = 'flex';
      });
    }
    if (closeShare && shareModal) {
      closeShare.addEventListener('click', function() { shareModal.style.display = 'none'; });
    }
    if (copyBtn && shareInput) {
      copyBtn.addEventListener('click', function() {
        shareInput.select();
        navigator.clipboard && navigator.clipboard.writeText(shareInput.value).catch(() => {});
        const txt = copyBtn.querySelector('.btn-text');
        if (txt) txt.textContent = 'Copied!';
        setTimeout(() => { if (txt) txt.textContent = 'Copy'; }, 1500);
      });
    }
    if (waShare && shareInput) {
      waShare.addEventListener('click', function() {
        const t = currentShareEbook ? toTitleCase(currentShareEbook.title) : 'Readora Ebook';
        const pVal = currentShareEbook && currentShareEbook.price != null ? Number(currentShareEbook.price) : 9;
        window.open(`https://wa.me/?text=${encodeURIComponent(t + ' (₹' + pVal + ') - ' + shareInput.value)}`, '_blank');
      });
    }
    if (igShare && shareInput) {
      igShare.addEventListener('click', function() {
        navigator.clipboard && navigator.clipboard.writeText(shareInput.value).catch(() => {});
        alert('Link copied! Paste it in Instagram to share.');
      });
    }
    if (fbShare && shareInput) {
      fbShare.addEventListener('click', function() {
        window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareInput.value)}`, '_blank');
      });
    }
  }

  async function loadAllEbooks() {
    const nav = document.getElementById('subcategories-nav');
    const grid = document.getElementById('category-books');
    try {
      const res = await fetch(`${PROXY_URL}?public=ebooks&limit=200`);
      if (res.ok) {
        const data = await res.json();
        if (data && Array.isArray(data.rows)) {
          allEbooks = data.rows;
          renderCategories();
          renderEbookCards();
          return;
        }
      }
    } catch (_) {}

    // Direct Supabase public read fallback (RLS allows reading active ebooks only)
    try {
      const r = await fetch(`${SUPABASE_URL}/rest/v1/ebooks?select=id,title,author,language,category,description,price,pages,audience,image_url,drive_file_id,is_active&is_active=eq.true&order=id.desc&limit=200`, {
        headers: { apikey: SUPABASE_KEY }
      });
      if (r.ok) {
        allEbooks = await r.json();
        renderCategories();
        renderEbookCards();
        return;
      }
    } catch (_) {}

    if (nav) nav.innerHTML = '';
    if (grid) grid.innerHTML = '<p class="no-books-placeholder">Could not load ebooks right now. Please try again later.</p>';
  }

  function syncCartBadge() {
    try {
      const badge = document.getElementById('cart-badge');
      if (!badge) return;
      const cart = JSON.parse(localStorage.getItem('readoraCart') || '[]');
      const total = Array.isArray(cart) ? cart.reduce((s, it) => s + (Number(it.quantity) || 1), 0) : 0;
      badge.textContent = String(total);
    } catch (_) {}
  }

  document.addEventListener('DOMContentLoaded', function() {
    setupSearch();
    setupCategoryDelegation();
    setupModals();
    syncCartBadge();
    loadAllEbooks();
  });
})();
