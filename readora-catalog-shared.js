// Shared storefront catalog helpers (eliminates duplicated JS across index, authors, publications, sellers)
(function (global) {
  function escapeHTML(val) {
    if (global.SecurityUtils && typeof global.SecurityUtils.escapeHTML === 'function') {
      return global.SecurityUtils.escapeHTML(String(val ?? ''));
    }
    return String(val ?? '').replace(/[&<>"']/g, ch => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
  }

  function normalizeBookText(val) {
    return String(val || '').replace(/\s+/g, ' ').trim();
  }

  function unifiedNameKey(val) {
    return normalizeBookText(val)
      .toLowerCase()
      .normalize('NFKC')
      .replace(/\u09A1\u09BC/g, '\u09DC')
      .replace(/\u09A2\u09BC/g, '\u09DD')
      .replace(/\u09AF\u09BC/g, '\u09DF');
  }

  function getUnifiedNames(items, field) {
    const map = new Map();
    (items || []).forEach(item => {
      const raw = normalizeBookText(item && item[field]);
      if (!raw) return;
      const key = unifiedNameKey(raw);
      if (!key) return;
      if (!map.has(key)) {
        map.set(key, { key, name: raw, count: Number(item.count || 0) });
      } else if (item.count) {
        map.get(key).count += Number(item.count || 0);
      }
    });
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, ['bn', 'en']));
  }

  function getAddedTime(book) {
    if (!book) return 0;
    const rawDate = book.addedAt || book.date || book.Date || book.timestamp || book.Timestamp || book.createdAt || book['Created At'];
    const parsed = Date.parse(rawDate);
    if (Number.isFinite(parsed)) return parsed;
    if (Number.isFinite(book._rowIndex)) return book._rowIndex;
    const numericId = parseInt(book.id, 10);
    return Number.isFinite(numericId) ? numericId : 0;
  }

  function mergeBooksDedupe(existingArr, incomingArr, normalizeFn) {
    const map = new Map();
    (existingArr || []).forEach((b, idx) => {
      const id = String(b && b.id != null ? b.id : idx);
      map.set(id, b);
    });
    (incomingArr || []).forEach((raw, idx) => {
      const b = typeof normalizeFn === 'function' ? normalizeFn(raw) : raw;
      if (!b || b.id == null) return;
      const id = String(b.id);
      if (!map.has(id)) {
        b._rowIndex = map.size + idx;
        map.set(id, b);
      }
    });
    return Array.from(map.values());
  }

  async function fetchFacetList(rpcField, filterTabKey) {
    // 1. Primary: fast PostgreSQL GROUP BY RPC (< 50ms, ~5-30 KB even at 100k books)
    if (typeof global.fetchPublicFacetListFast === 'function') {
      try {
        const rows = await global.fetchPublicFacetListFast(rpcField);
        if (Array.isArray(rows) && rows.length) {
          const mapped = rows
            .map(r => ({ name: normalizeBookText(r.name), count: Number(r.count || 0) }))
            .filter(r => r.name);
          if (mapped.length) return getUnifiedNames(mapped, 'name');
        }
      } catch (err) {
        console.warn('public_facet_list RPC fallback:', err && err.message ? err.message : err);
      }
    }

    // 2. Lightweight fallback: Supabase Filter tab (never downloads 10,000+ books)
    if (typeof global.fetchFilterTabRowsFast === 'function' && filterTabKey) {
      try {
        const filterRows = await global.fetchFilterTabRowsFast();
        if (Array.isArray(filterRows) && filterRows.length) {
          const items = filterRows
            .map(item => ({ name: normalizeBookText(item[filterTabKey] || item[filterTabKey.toLowerCase()]) }))
            .filter(x => x.name);
          if (items.length) return getUnifiedNames(items, 'name');
        }
      } catch (_) {}
    }

    // 3. Bounded page-1 fallback (max 60 rows)
    if (typeof global.fetchBooksPageFast === 'function') {
      const res = await global.fetchBooksPageFast({ page: 1, pageSize: 60 });
      const fieldMap = { author: 'author', publishers: 'publication', shop_name: 'shopName', category: 'category' };
      const prop = fieldMap[rpcField] || rpcField;
      return getUnifiedNames((res && res.books) || [], prop);
    }
    return [];
  }

  async function loadFacetBooksPage({ filterParam, value, page = 1, pageSize = 32, normalizeFn }) {
    if (typeof global.fetchBooksPageFast !== 'function') {
      return { books: [], page: 1, total: 0, totalPages: 1, hasMore: false };
    }
    const params = { page, pageSize };
    params[filterParam] = value;
    const res = await global.fetchBooksPageFast(params);
    const normalized = (res && Array.isArray(res.books) ? res.books : []).map(b =>
      typeof normalizeFn === 'function' ? normalizeFn(b) : b
    );
    return {
      books: normalized,
      page: res.page || page,
      total: Number(res.total || normalized.length),
      totalPages: Number(res.totalPages || 1),
      hasMore: Boolean(res.hasMore)
    };
  }

  global.ReadoraCatalog = {
    escapeHTML,
    normalizeBookText,
    unifiedNameKey,
    getUnifiedNames,
    getAddedTime,
    mergeBooksDedupe,
    fetchFacetList,
    loadFacetBooksPage
  };
})(window);

// Shared server-paged book loader & renderer for authors.html, publications.html, sellers.html
(function (global) {
  if (!global.ReadoraCatalog) return;

  async function renderServerFacetBooks({
    filterParam,
    value,
    titleText,
    sectionEl,
    containerEl,
    gridEl,
    titleEl,
    createCard,
    normalizeFn,
    onBooksMerged,
    afterRender,
    emptyMessage = 'No books found.',
    skipScroll = false,
    pageSize = 10
  }) {
    if (!sectionEl || (!containerEl && !gridEl)) return;
    const safeTitle = global.ReadoraCatalog.escapeHTML(titleText || value || '');
    let booksGrid = gridEl;
    if (gridEl) {
      if (titleEl) { titleEl.textContent = `Books from ${titleText || value || ''}`; titleEl.style.display = 'block'; }
      gridEl.innerHTML = '<div class="no-books">Loading books...</div>';
    } else {
      containerEl.innerHTML = `<h3 class="author-books-title">${safeTitle}'s Books</h3><div class="books-grid"><div class="no-books">Loading books...</div></div>`;
      booksGrid = containerEl.querySelector('.books-grid');
    }
    sectionEl.style.display = 'block';
    if (!skipScroll) sectionEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    let currentPage = 1;
    let totalCount = 0;
    const pageCache = new Map();
    const pageInFlight = new Map();

    function fetchPageCached(pageNum) {
      if (pageCache.has(pageNum)) return Promise.resolve(pageCache.get(pageNum));
      if (pageInFlight.has(pageNum)) return pageInFlight.get(pageNum);
      const p = global.ReadoraCatalog.loadFacetBooksPage({
        filterParam,
        value,
        page: pageNum,
        pageSize,
        normalizeFn
      }).then(res => {
        pageCache.set(pageNum, res);
        pageInFlight.delete(pageNum);
        return res;
      }).catch(err => {
        pageInFlight.delete(pageNum);
        throw err;
      });
      pageInFlight.set(pageNum, p);
      return p;
    }

    function applyPageData(pageNum, res, append) {
      totalCount = res.total || res.books.length;
      if (typeof onBooksMerged === 'function') {
        onBooksMerged(res.books);
      }
      if (!append) booksGrid.innerHTML = '';

      if (!append && res.books.length === 0) {
        booksGrid.innerHTML = `<div class="no-books">${global.ReadoraCatalog.escapeHTML(emptyMessage)}</div>`;
        return;
      }

      global.currentFilteredBooks = res.books.slice();
      res.books.forEach(book => booksGrid.appendChild(createCard(book)));
      if (typeof afterRender === 'function') afterRender();

      // Proactively prefetch next page in background so swipes are instant
      if (res.hasMore && !pageCache.has(pageNum + 1)) {
        fetchPageCached(pageNum + 1).catch(() => {});
      }

      global.ReadoraPaging = {
        shiftMobilePageForSwipe(direction, currentId) {
          if (global.innerWidth > 768) return '';
          const ids = (global.currentFilteredBooks || []).map(b => String(b.id));
          const idx = ids.indexOf(String(currentId));
          if (idx === -1) return '';
          if (direction > 0 && idx === ids.length - 1 && res.hasMore) {
            const targetPage = currentPage + 1;
            currentPage = targetPage;
            if (pageCache.has(targetPage)) {
              const cachedRes = pageCache.get(targetPage);
              applyPageData(targetPage, cachedRes, false);
              return cachedRes.books.length ? String(cachedRes.books[0].id) : '';
            }
            return loadPage(targetPage, false).then(() => {
              const nextList = global.currentFilteredBooks || [];
              return nextList.length ? String(nextList[0].id) : '';
            });
          }
          if (direction < 0 && idx === 0 && currentPage > 1) {
            const targetPage = Math.max(1, currentPage - 1);
            currentPage = targetPage;
            if (pageCache.has(targetPage)) {
              const cachedRes = pageCache.get(targetPage);
              applyPageData(targetPage, cachedRes, false);
              return cachedRes.books.length ? String(cachedRes.books[cachedRes.books.length - 1].id) : '';
            }
            return loadPage(targetPage, false).then(() => {
              const prevList = global.currentFilteredBooks || [];
              return prevList.length ? String(prevList[prevList.length - 1].id) : '';
            });
          }
          return '';
        }
      };

      // Remove any old Load More / Pagination wrapper
      const host = containerEl || booksGrid.parentElement;
      const oldMore = host ? host.querySelector('.readora-facet-load-more') : null;
      if (oldMore) oldMore.remove();

      if (pageNum > 1 || res.hasMore) {
        const wrap = document.createElement('div');
        wrap.className = 'show-more-wrapper readora-facet-load-more';
        wrap.style.cssText = 'display:flex;justify-content:center;align-items:center;gap:12px;flex-wrap:wrap;margin:22px 0;';

        const btnRow = wrap;

        if (pageNum > 1) {
          const prevBtn = document.createElement('button');
          prevBtn.type = 'button';
          prevBtn.className = 'show-more-btn';
          prevBtn.textContent = 'Previous';
          prevBtn.addEventListener('click', async () => {
            prevBtn.disabled = true;
            prevBtn.textContent = 'Loading...';
            currentPage = Math.max(1, currentPage - 1);
            await loadPage(currentPage, false);
            if (sectionEl && typeof sectionEl.scrollIntoView === 'function') {
              sectionEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
          });
          btnRow.appendChild(prevBtn);
        }

        if (res.hasMore) {
          const nextBtn = document.createElement('button');
          nextBtn.type = 'button';
          nextBtn.className = 'show-more-btn';
          nextBtn.textContent = pageNum === 1 ? 'Show More' : 'Next';
          nextBtn.addEventListener('click', async () => {
            nextBtn.disabled = true;
            nextBtn.textContent = 'Loading...';
            currentPage += 1;
            await loadPage(currentPage, false);
            if (sectionEl && typeof sectionEl.scrollIntoView === 'function') {
              sectionEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
          });
          btnRow.appendChild(nextBtn);
        }

        if (host) host.appendChild(wrap);
      }
    }

    async function loadPage(pageNum, append) {
      try {
        const res = await fetchPageCached(pageNum);
        applyPageData(pageNum, res, append);
      } catch (err) {
        console.error('Server facet books load error:', err);
        if (!append) {
          booksGrid.innerHTML = `<div class="no-books">${global.ReadoraCatalog.escapeHTML(emptyMessage)}</div>`;
        }
      }
    }

    await loadPage(1, false);
  }

  global.ReadoraCatalog.renderServerFacetBooks = renderServerFacetBooks;
})(window);
