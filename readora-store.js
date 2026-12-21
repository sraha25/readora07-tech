/**
 * Readora Shared Store Helpers (cached across all pages)
 * Centralizes HTML escaping, shareable book.html links, and price formatting.
 */
(function () {
  'use strict';
  const ReadoraStore = {
    escapeHTML(str) {
      if (window.SecurityUtils && typeof SecurityUtils.escapeHTML === 'function') {
        return SecurityUtils.escapeHTML(String(str ?? ''));
      }
      return String(str ?? '').replace(/[&<>"']/g, c => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
      }[c]));
    },
    getBookPageUrl(bookId) {
      return 'book.html?id=' + encodeURIComponent(String(bookId || ''));
    },
    formatINR(amount) {
      const n = Number(amount) || 0;
      return '₹' + n.toFixed(n % 1 === 0 ? 0 : 2);
    },
    getFreeDeliveryThreshold() {
      return (window.ReadoraConfig && ReadoraConfig.app && ReadoraConfig.app.freeDeliveryThreshold) || 599;
    }
  };
  window.ReadoraStore = ReadoraStore;
})();


/* ---------- Global Out-of-Stock Red Badge (Visible-IDs Batched for 10,000+ Books) ---------- */
(function () {
  'use strict';
  const SB_URL = 'https://bxivghromqjuzrsatisk.supabase.co';
  const SB_KEY = 'sb_publishable_dxdXuhBao3X1D5n9PO_gqA_5Jr-ycXm';
  const stockMap = {};
  const inFlight = new Set();
  window.ReadoraStockMap = stockMap;

  function injectOosStyles() {
    if (document.getElementById('readora-global-oos-css')) return;
    const style = document.createElement('style');
    style.id = 'readora-global-oos-css';
    style.textContent = `
      .book-card.is-oos .book-img img,
      .book-card.is-oos .book-card-img,
      .book-details-img.is-oos img,
      .book-cover-oos-wrap.is-oos .book-cover {
        opacity: 0.62 !important;
        filter: grayscale(35%) !important;
      }
      .book-img,
      .book-details-img,
      .book-cover-oos-wrap {
        position: relative !important;
        overflow: hidden !important;
      }
      .readora-oos-badge {
        position: absolute;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%) rotate(-5deg);
        background: #dc2626;
        color: #ffffff;
        font-size: 8.5px;
        font-weight: 800;
        letter-spacing: 0.02em;
        text-transform: uppercase;
        padding: 4px 7px;
        border-radius: 5px;
        border: 1.5px solid #ffffff;
        box-shadow: 0 4px 14px rgba(185, 28, 28, 0.55);
        white-space: nowrap;
        max-width: calc(100% - 8px);
        box-sizing: border-box;
        text-align: center;
        z-index: 8;
        pointer-events: none;
        line-height: 1.1;
      }
      .related-book-card .readora-oos-badge {
        font-size: 7.5px !important;
        padding: 3px 5px !important;
        letter-spacing: 0.01em !important;
        max-width: 90% !important;
        transform: translate(-50%, -50%) rotate(-4deg) !important;
      }
      .book-details-img .readora-oos-badge {
        font-size: 11px !important;
        padding: 5px 10px !important;
      }
      .readora-oos-pill {
        display: inline-block;
        background: #dc2626;
        color: #ffffff;
        font-size: 10px;
        font-weight: 800;
        letter-spacing: .04em;
        text-transform: uppercase;
        padding: 3px 7px;
        border-radius: 4px;
        margin-left: 6px;
        vertical-align: middle;
        white-space: nowrap;
      }
      .btn-add-cart.oos-disabled,
      .add-to-cart-btn.oos-disabled,
      .modal-add-icon.oos-disabled,
      .panel-cart.oos-disabled,
      #add-to-cart-btn.oos-disabled {
        background: #cbd5e1 !important;
        color: #475569 !important;
        border-color: #cbd5e1 !important;
        cursor: not-allowed !important;
        opacity: 0.9 !important;
        pointer-events: none !important;
      }

      .readora-low-stock-note {
        display: block;
        width: 100%;
        text-align: center;
        margin-top: 6px;
        font-size: 0.78rem;
        font-weight: 700;
        color: #b45309;
        background: #fef3c7;
        border: 1px solid #fde68a;
        padding: 3px 8px;
        border-radius: 6px;
        box-sizing: border-box;
      }
      .sp-row.sp-row-oos {
        opacity: 0.65;
        background: #fef2f2 !important;
      }
      .sp-row.sp-row-oos .sp-price {
        text-decoration: line-through;
        opacity: 0.7;
      }
      .sp-seller .readora-oos-pill {
        display: block;
        width: fit-content;
        margin: 4px 0 0 0;
      }
      @media (max-width: 768px) {
        #seller-panel {
          width: min(94vw, 420px) !important;
          max-height: 86vh !important;
          padding: 18px 14px !important;
          border-radius: 16px !important;
        }
        #seller-panel .sp-title { font-size: 1.05rem !important; line-height: 1.3 !important; padding-right: 34px !important; }
        #seller-panel .sp-row { padding: 10px 8px !important; gap: 8px !important; flex-wrap: wrap !important; }
        #seller-panel .sp-seller { font-size: 0.9rem !important; flex: 1 1 48% !important; min-width: 120px !important; }
        #seller-panel .sp-price { font-size: 0.9rem !important; }
        #seller-panel .panel-cart { width: 34px !important; height: 34px !important; flex-shrink: 0 !important; }
        .readora-oos-badge { font-size: 7.5px !important; padding: 3px 5px !important; letter-spacing: 0.01em !important; max-width: 90% !important; }
        .modal-content { width: 95vw !important; max-width: 95vw !important; padding: 18px 14px !important; }
        .book-details { grid-template-columns: 1fr !important; gap: 18px !important; }
        .book-details-img { width: 100% !important; max-width: 240px !important; height: 320px !important; margin: 0 auto !important; }
        .book-details-info h2 { font-size: 1.25rem !important; }
        .book-details-price { font-size: 1.45rem !important; justify-content: center !important; }
        .author-card, .publication-box { padding: 14px 12px !important; font-size: 0.92rem !important; }
      }
    `;
    document.head.appendChild(style);
  }

  function collectVisibleBookIds() {
    const ids = new Set();
    document.querySelectorAll('.book-card .add-to-cart-btn[data-id], .book-card button[data-id]').forEach(btn => {
      const id = String(btn.getAttribute('data-id') || '').trim();
      if (id) ids.add(id);
    });
    const modalContent = document.getElementById('book-details-content');
    if (modalContent) {
      modalContent.querySelectorAll('.panel-cart[data-id], .modal-add-icon[data-id], .add-to-cart-btn[data-id]').forEach(btn => {
        const id = String(btn.getAttribute('data-id') || '').trim();
        if (id) ids.add(id);
      });
    }
    const sellerPanel = document.getElementById('seller-panel');
    if (sellerPanel) {
      sellerPanel.querySelectorAll('.panel-cart[data-id]').forEach(btn => {
        const id = String(btn.getAttribute('data-id') || '').trim();
        if (id) ids.add(id);
      });
    }
    if (document.querySelector('.book-card-wrap')) {
      const pageBookId = new URLSearchParams(location.search).get('id') || '';
      if (pageBookId.trim()) ids.add(pageBookId.trim());
    }
    return Array.from(ids);
  }

  async function fetchStockForVisibleIds(ids) {
    const missing = ids.filter(id =>
      !Object.prototype.hasOwnProperty.call(stockMap, id) && !inFlight.has(id)
    );
    if (!missing.length) return stockMap;

    missing.forEach(id => inFlight.add(id));
    try {
      const CHUNK = 150;
      for (let i = 0; i < missing.length; i += CHUNK) {
        const batch = missing.slice(i, i + CHUNK);
        const inList = batch.map(id => encodeURIComponent(id)).join(',');
        const url = `${SB_URL}/rest/v1/public_book_stock?select=book_id,stock_qty&book_id=in.(${inList})`;
        const res = await fetch(url, {
          headers: { apikey: SB_KEY },
          cache: 'no-store'
        });
        if (!res.ok) continue;
        const rows = await res.json();
        const seen = new Set();
        if (Array.isArray(rows)) {
          rows.forEach(r => {
            const k = String(r.book_id);
            stockMap[k] = Math.max(0, Math.floor(Number(r.stock_qty ?? 1)));
            seen.add(k);
          });
        }
        batch.forEach(id => {
          if (!seen.has(id) && !Object.prototype.hasOwnProperty.call(stockMap, id)) {
            stockMap[id] = 1;
          }
        });
      }
      applyGlobalOosBadges();
    } catch (_) {
      // ignore transient network errors
    } finally {
      missing.forEach(id => inFlight.delete(id));
    }
    return stockMap;
  }

  function loadGlobalStockMap() {
    const visible = collectVisibleBookIds();
    return visible.length ? fetchStockForVisibleIds(visible) : Promise.resolve(stockMap);
  }

  function setCoverBadge(container, isOos) {
    if (!container) return;
    let badge = container.querySelector('.readora-oos-badge');
    if (isOos && !badge) {
      badge = document.createElement('div');
      badge.className = 'readora-oos-badge';
      badge.textContent = 'OUT OF STOCK';
      container.appendChild(badge);
    } else if (!isOos && badge) {
      badge.remove();
    }
  }

  function applyGlobalOosBadges() {
    injectOosStyles();

    const visibleIds = collectVisibleBookIds();
    const missing = visibleIds.filter(id =>
      !Object.prototype.hasOwnProperty.call(stockMap, id) && !inFlight.has(id)
    );
    if (missing.length) {
      fetchStockForVisibleIds(missing);
    }

    // 1. All book grid cards (index, authors, publications, newarrival, sellers)
    document.querySelectorAll('.book-card').forEach(card => {
      const btn = card.querySelector('.add-to-cart-btn[data-id], button[data-id]');
      const id = btn ? String(btn.getAttribute('data-id') || '').trim() : '';
      if (!id || !Object.prototype.hasOwnProperty.call(stockMap, id)) return;
      const isOos = stockMap[id] <= 0;
      card.classList.toggle('is-oos', isOos);
      setCoverBadge(card.querySelector('.book-img'), isOos);
      const qty = Number(stockMap[id]);
      const lowNote = card.querySelector('.readora-low-stock-note');
      if (btn) {
        if (isOos) {
          btn.classList.add('oos-disabled');
          btn.classList.remove('added');
          btn.disabled = true;
          btn.textContent = 'Out of Stock';
          if (lowNote) lowNote.remove();
        } else {
          if (btn.classList.contains('oos-disabled')) {
            btn.classList.remove('oos-disabled');
            btn.disabled = false;
            btn.textContent = 'Add to cart';
          }
          if (lowNote) lowNote.remove();
        }
      }
    });

    // 2. Book Details modal seller rows & cover (authors, publications, newarrival, sellers, index)
    const modalContent = document.getElementById('book-details-content');
    if (modalContent) {
      const offerBtns = modalContent.querySelectorAll('.panel-cart[data-id], .modal-add-icon[data-id]');
      let checkedOffers = 0;
      let oosOffers = 0;
      offerBtns.forEach(btn => {
        const id = String(btn.getAttribute('data-id') || '').trim();
        if (!id || !Object.prototype.hasOwnProperty.call(stockMap, id)) return;
        checkedOffers++;
        const isOos = stockMap[id] <= 0;
        if (isOos) {
          oosOffers++;
          btn.classList.add('oos-disabled');
          btn.disabled = true;
          btn.setAttribute('aria-label', 'Out of stock');
          if (!btn.parentElement || !btn.parentElement.querySelector('.readora-oos-pill')) {
            const pill = document.createElement('span');
            pill.className = 'readora-oos-pill';
            pill.textContent = 'Out of Stock';
            btn.insertAdjacentElement('beforebegin', pill);
          }
        }
      });
      const modalAddBtn = modalContent.querySelector('.add-to-cart-btn[data-id]');
      const modalMainId = modalAddBtn ? String(modalAddBtn.getAttribute('data-id') || '').trim() : '';
      if (modalMainId && Object.prototype.hasOwnProperty.call(stockMap, modalMainId)) {
        const mainQty = Number(stockMap[modalMainId]);
        const mainOos = mainQty <= 0;
        const availEl = document.getElementById('modal-availability-text');
        if (availEl) {
          availEl.style.color = mainOos ? '#b91c1c' : (mainQty <= 2 ? '#b45309' : '#047857');
          availEl.innerHTML = '<strong>Availability:</strong> ' + (mainOos ? 'Out of Stock' : (mainQty <= 2 ? ('Only ' + mainQty + ' left') : 'In Stock'));
        }
        if (modalAddBtn) {
          if (mainOos) {
            modalAddBtn.classList.add('oos-disabled');
            modalAddBtn.classList.remove('added');
            modalAddBtn.disabled = true;
            modalAddBtn.textContent = 'Out of Stock';
          } else if (modalAddBtn.classList.contains('oos-disabled')) {
            modalAddBtn.classList.remove('oos-disabled');
            modalAddBtn.disabled = false;
            modalAddBtn.textContent = 'Add to cart';
          }
        }
        const detailImg = modalContent.querySelector('.book-details-img');
        if (detailImg) {
          detailImg.classList.toggle('is-oos', mainOos);
          setCoverBadge(detailImg, mainOos);
        }
      } else if (checkedOffers > 0) {
        const detailImg = modalContent.querySelector('.book-details-img');
        if (detailImg) {
          const allOos = (oosOffers === checkedOffers);
          detailImg.classList.toggle('is-oos', allOos);
          setCoverBadge(detailImg, allOos);
        }
      }
    }

    // 2b. Multi-seller "Available from X shops" popup (#seller-panel)
    const sellerPanelEl = document.getElementById('seller-panel');
    if (sellerPanelEl) {
      sellerPanelEl.querySelectorAll('.sp-row').forEach(row => {
        const btn = row.querySelector('.panel-cart[data-id]');
        const id = btn ? String(btn.getAttribute('data-id') || '').trim() : '';
        if (!id || !Object.prototype.hasOwnProperty.call(stockMap, id)) return;
        const isOos = stockMap[id] <= 0;
        row.classList.toggle('sp-row-oos', isOos);
        if (isOos) {
          btn.classList.add('oos-disabled');
          btn.classList.remove('added');
          btn.disabled = true;
          btn.innerHTML = '<i class="fas fa-ban"></i>';
          btn.setAttribute('aria-label', 'Out of stock');
          btn.setAttribute('title', 'Out of Stock');
          const sellerEl = row.querySelector('.sp-seller');
          if (sellerEl && !sellerEl.querySelector('.readora-oos-pill')) {
            const pill = document.createElement('span');
            pill.className = 'readora-oos-pill';
            pill.textContent = 'Out of Stock';
            sellerEl.appendChild(pill);
          }
        } else if (btn.classList.contains('oos-disabled')) {
          btn.classList.remove('oos-disabled');
          btn.disabled = false;
          btn.setAttribute('aria-label', 'Add to cart');
          btn.removeAttribute('title');
          const oldPill = row.querySelector('.readora-oos-pill');
          if (oldPill) oldPill.remove();
        }
      });
    }

    // 3. Standalone shareable book page (book.html?id=...)
    const bookWrap = document.querySelector('.book-card-wrap');
    if (bookWrap) {
      const pageBookId = (new URLSearchParams(location.search).get('id') || '').trim();
      if (pageBookId && Object.prototype.hasOwnProperty.call(stockMap, pageBookId)) {
        const isOos = stockMap[pageBookId] <= 0;
        let coverWrap = bookWrap.querySelector('.book-cover-oos-wrap');
        const coverImg = bookWrap.querySelector('img.book-cover');
        if (coverImg && !coverWrap && isOos) {
          coverWrap = document.createElement('div');
          coverWrap.className = 'book-cover-oos-wrap';
          coverImg.parentNode.insertBefore(coverWrap, coverImg);
          coverWrap.appendChild(coverImg);
        }
        if (coverWrap) {
          coverWrap.classList.toggle('is-oos', isOos);
          setCoverBadge(coverWrap, isOos);
        }
        const pageAddBtn = document.getElementById('add-to-cart-btn');
        if (pageAddBtn && isOos) {
          pageAddBtn.classList.add('oos-disabled');
          pageAddBtn.disabled = true;
          pageAddBtn.textContent = 'Out of Stock';
        }
      }
    }
  }

  window.ReadoraStore = window.ReadoraStore || {};
  window.ReadoraStore.applyGlobalOosBadges = applyGlobalOosBadges;
  window.ReadoraStore.loadGlobalStockMap = loadGlobalStockMap;
  window.ReadoraStore.fetchStockForVisibleIds = fetchStockForVisibleIds;
  window.ReadoraStore.isOutOfStock = (bid) => { const k = String(bid || '').trim(); return k && Object.prototype.hasOwnProperty.call(stockMap, k) && Number(stockMap[k]) <= 0; };

  function bootGlobalOos() {
    const path = (location.pathname || '').toLowerCase();
    if (path.endsWith('admin.html') || path.endsWith('form.html') || path.endsWith('log.html') || path.endsWith('payment.html')) return;
    injectOosStyles();
    applyGlobalOosBadges();
    let timer = null;
    const hasBookNode = (node) => {
      if (!node || node.nodeType !== 1) return false;
      if (node.classList && (node.classList.contains('book-card') || node.classList.contains('book-card-wrap') || node.id === 'book-details-content')) return true;
      return Boolean(node.querySelector && node.querySelector('.book-card, #book-details-content, .book-card-wrap, #seller-panel, .sp-row'));
    };
    const obs = new MutationObserver((mutations) => {
      let relevant = false;
      for (let i = 0; i < mutations.length; i++) {
        const added = mutations[i].addedNodes;
        for (let j = 0; j < added.length; j++) {
          if (hasBookNode(added[j])) { relevant = true; break; }
        }
        if (relevant) break;
      }
      if (!relevant) return;
      clearTimeout(timer);
      timer = setTimeout(applyGlobalOosBadges, 50);
    });
    if (document.body) obs.observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootGlobalOos);
  } else {
    bootGlobalOos();
  }
})();