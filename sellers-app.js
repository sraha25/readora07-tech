/* sellers.html Main Script (Extracted for Browser Caching) */

// NEW: Apps Script URL for the comment form on this page
        const COMMENT_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbytkKNosSa4ntwBl7RqFn0JtxK4Gy8EkoiWTgaSgjl_OcMoB-25C4qmTsWCbx46oRn-XQ/exec';

        // Google Sheet URL for fetching books
        const GOOGLE_SHEET_URL = 'https://script.google.com/macros/s/AKfycbytkKNosSa4ntwBl7RqFn0JtxK4Gy8EkoiWTgaSgjl_OcMoB-25C4qmTsWCbx46oRn-XQ/exec';

        let allBooks = [];
        let sheetAuthors = []; // <--- Declared globally here
        let cart = JSON.parse(localStorage.getItem(readoraCartKey())) || [];

        function normalizeBookText(value) {
            return typeof value === 'string'
                ? value.normalize('NFKC')
                    .replace(/\u09A1\u09BC/g, '\u09DC')
                    .replace(/\u09A2\u09BC/g, '\u09DD')
                    .replace(/\u09AF\u09BC/g, '\u09DF')
                    .replace(/\s+/g, ' ')
                    .trim()
                : value;
        }

        function normalizeBookRecord(book) {
            return {
                ...book,
                id: String(book.id || book.ID || book.Id || book['Book ID'] || book['Book ID '] || book.BookId || book['Seller Book ID'] || book.rowId || `${String(book.SellerId || book['Seller ID'] || book.EmailAddress || book['Email Address'] || 'book').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 24)}-${String(book['Book Title'] || book.Title || 'item').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 24)}`),
                title: normalizeBookText(book.title || book.Title || book['Book Title'] || book.BOOK_TITLE),
                author: normalizeBookText(book.author || book.sellerName || book.Author || book.AUTHOR || book.AuthorName || book['Author Name'] || book.author_name || book.writer || book.Writer),
                publication: normalizeBookText(book.publication || book.Publication || book.Publishers || book.publisher || book.Publisher),
                category: normalizeBookText(book.category || book.Category || book.CATEGORY),
                price: readoraOfferPrices(book).price,
                originalPrice: readoraOfferPrices(book).mrp,
                frontImg: book.frontImg || book.FrontImg || book.Image || book.image || book.img || '',
                language: normalizeBookText(book.language || book.Language),
                addedAt: normalizeBookText(book.addedAt || book['Timestamp'] || book['Added At'] || book.date || book.Date),
                description: normalizeBookText(book.description || book.Description),
                shopName: normalizeBookText(book.shopName || book.ShopName || book["Shop Name"] || book.businessName || book.BusinessName || book["Business Name"] || book["Business / shop name"] || book["Shop / Store Name"] || ""),
                sellerName: normalizeBookText(book.sellerName || book.SellerName || book["Seller Name"] || book.Seller || ""),
                sellerPhone: String(book.sellerPhone || book.SellerPhone || book["Seller Phone"] || book["Seller WhatsApp"] || book.phone || book.Phone || book.WhatsApp || "").replace(/\D/g, "")
            };
        }

        function getAddedTime(book) {
            const rawDate = book.addedAt || book.date || book.Date || book.timestamp || book.Timestamp || book.createdAt || book['Created At'];
            const parsed = Date.parse(rawDate);
            if (Number.isFinite(parsed)) return parsed;
            const numericId = parseInt(book.id, 10);
            return Number.isFinite(numericId) ? numericId : 0;
        }

        async function fetchBooksAndInitialize() {
            const authorsGridContainer = document.getElementById('sellers-grid-container');
            try {
                let cached = window.ReadoraStorage ? await ReadoraStorage.get('readoraBooksV2') : null;
                if (!Array.isArray(cached) || !cached.length) cached = JSON.parse(localStorage.getItem('readoraBooksV2') || localStorage.getItem('readoraBooks') || '[]');
                if (Array.isArray(cached) && cached.length) {
                    allBooks = cached.map(normalizeBookRecord);
                    sheetAuthors = JSON.parse(localStorage.getItem('readoraSheetAuthors') || '[]');
                    init();
                }
            } catch (cacheError) { console.warn('Could not load saved author catalog:', cacheError); }
            if (authorsGridContainer) {
                if (!allBooks.length) authorsGridContainer.innerHTML = '<div class="no-books"><div class="loader"><div class="inner"><div class="left"></div><div class="middle"></div><div class="right"></div></div><ul><li></li><li></li><li></li><li></li><li></li><li></li><li></li><li></li><li></li><li></li><li></li><li></li><li></li><li></li><li></li><li></li><li></li><li></li></ul></div></div>';
            }

            try {
                let booksArray = [];
                let filterArray = [];
                if (window.ReadoraCatalog && typeof ReadoraCatalog.fetchFacetList === 'function') {
                    const facets = await ReadoraCatalog.fetchFacetList('shop_name', '');
                    allBooks = [];
                    window.__readoraSellerFacets = facets.filter(x => x.count === undefined || x.count > 0);
                    try { localStorage.setItem('readoraSheetSellers', JSON.stringify(facets.map(x => x.name))); } catch (_) {}
                    init();
                    return;
                } else {
                    const booksUrl = `${GOOGLE_SHEET_URL}?action=getStoreBooks&type=all`;
                    const response = await fetch(booksUrl, { cache: 'no-store' });
                    if (!response.ok) throw new Error(`HTTP ${response.status}`);
                    const data = await response.json();
                    booksArray = Array.isArray(data) ? data : (data?.books || data?.bookDatabase || []);
                    filterArray = Array.isArray(data?.filterTab) ? data.filterTab : (Array.isArray(data?.filters) ? data.filters : (Array.isArray(data?.authorsTab) ? data.authorsTab : []));
                }

                allBooks = booksArray.map(normalizeBookRecord);
                if (window.ReadoraStorage && typeof ReadoraStorage.set === 'function') { ReadoraStorage.set('readoraBooksV2', booksArray).catch(() => {}); } else { try { if (allBooks.length <= 2000) localStorage.setItem('readoraBooks', JSON.stringify(allBooks)); } catch (_) {} }

                // Render only after the full server response has arrived.
                sheetAuthors = filterArray.map(item => normalizeBookText(item.Author || item.author)).filter(Boolean);
                try { localStorage.setItem('readoraSheetAuthors', JSON.stringify(sheetAuthors)); } catch (_) {}
                init();
            } catch (error) {
                console.error('Failed to fetch:', error);
                if (authorsGridContainer && !allBooks.length) authorsGridContainer.innerHTML = '<p class="no-books-placeholder">Could not load authors. Please refresh to try again.</p>';
            }
        }

        function init() {
            setupEventListeners();
            populateSellers();
            updateCartBadge();
        }
        
        // NEW: Function to update star display
        function updateStars(rating) {
            const stars = document.querySelectorAll('.star-rating .fa-star');
            stars.forEach(star => {
                star.classList.toggle('selected', star.dataset.value <= rating);
            });
        }

        function isBestSellerBook(book) {
            const status = String(book.status || book.Status || '').toLowerCase().replace(/\s+/g, '');
            const marker = `${book.status || ''} ${book.Status || ''} ${book.tags || ''} ${book.collection || ''} ${book.Collection || ''}`;
            if (status === 'bestselling' || status === 'both') return true;
            return /best\s*seller|bestseller|best-moving/i.test(marker);
        }
        
        function setupEventListeners() {
            // Mobile nav & dropdown handlers bound once below
            
            document.querySelectorAll('.close-modal, .close-confirm-modal, .close-alert-btn').forEach(btn => {
                btn.addEventListener('click', () => {
                    btn.closest('.modal, .order-confirm-modal, .custom-alert').style.display = 'none';
                });
            });
            const detailsOverlay = document.getElementById('book-details-modal');
            if (detailsOverlay) detailsOverlay.addEventListener('click', event => {
                if (event.target !== detailsOverlay) return;
                detailsOverlay.style.display = 'none';
                detailsOverlay.setAttribute('aria-hidden', 'true');
                document.body.style.overflow = '';
            });

            // UPDATED: Comment Form Logic
            const commentForm = document.querySelector('.comment-form');
            if (commentForm) {
                const stars = document.querySelectorAll('.star-rating .fa-star');
                const ratingInput = document.getElementById('rating-input');
                            (function() {
                                const messageInput = commentForm.elements['message'];
                                const wordCountLabel = messageInput ? messageInput.parentElement.querySelector('.comment-word-count') : null;
                                const MAX_WORDS = 20;
                                function enforceWordLimit() {
                                    const words = messageInput.value.trim().length ? messageInput.value.trim().split(/\s+/) : [];
                                    if (words.length > MAX_WORDS) {
                                        messageInput.value = words.slice(0, MAX_WORDS).join(' ');
                                    }
                                    const count = messageInput.value.trim().length ? messageInput.value.trim().split(/\s+/).length : 0;
                                    if (wordCountLabel) {
                                        wordCountLabel.textContent = count + '/' + MAX_WORDS + ' words';
                                        wordCountLabel.classList.toggle('limit-reached', count >= MAX_WORDS);
                                    }
                                }
                                if (messageInput) {
                                    messageInput.addEventListener('input', enforceWordLimit);
                                    enforceWordLimit();
                                }
                            })();

                // NEW: Star rating interaction logic
                stars.forEach(star => {
                    star.addEventListener('click', function() {
                        ratingInput.value = this.dataset.value;
                        updateStars(parseInt(this.dataset.value));
                    });
                    star.addEventListener('mouseover', function() {
                        updateStars(parseInt(this.dataset.value));
                    });
                    star.addEventListener('mouseout', function() {
                        updateStars(parseInt(ratingInput.value || 0));
                    });
                });

                commentForm.addEventListener('submit', async (e) => {
                    e.preventDefault();
                    const submitButton = commentForm.querySelector('button[type="submit"]');
                    const name = commentForm.elements['name'].value.trim();
                    const email = commentForm.elements['email'].value.trim();
                    let message = commentForm.elements['message'].value.trim();
                    message = message.length ? message.split(/\s+/).slice(0, 20).join(' ') : message;
                    const rating = ratingInput.value; // Get rating value

                    if (!name || !email || !message || rating === "0") {
                        showCustomAlert('Please fill in all fields and provide a rating.');
                        return;
                    }

                    submitButton.textContent = 'Submitting...';
                    submitButton.disabled = true;

                    try {
                        const response = await fetch(COMMENT_SCRIPT_URL, {
                            method: 'POST',
                            mode: 'no-cors', // Use no-cors for simple app script POST
                            headers: {
                                'Content-Type': 'application/json',
                            },
                            body: JSON.stringify({
                                name: name,
                                email: email,
                                message: message,
                                rating: rating,
                                timestamp: new Date().toISOString()
                            })
                        });
                        
                        // With no-cors, we can't check response.ok, so we assume success
                        showCustomAlert('Thank you for your review!');
                        commentForm.reset();
                        ratingInput.value = '0';
                        updateStars(0);

                    } catch (error) {
                        console.error('Error submitting review:', error);
                        showCustomAlert('Could not submit your review. Please try again later.');
                    } finally {
                        submitButton.textContent = 'Send Comment';
                        submitButton.disabled = false;
                    }
                });
            }

            window.addEventListener('click', (e) => {
                if (e.target.classList.contains('modal') || e.target.classList.contains('order-confirm-modal') || e.target.classList.contains('custom-alert')) {
                    e.target.style.display = 'none';
                }
            });
        }

        function normalizeUnifiedName(value) {
            return String(value || '')
                .normalize('NFKC')
                .replace(/\u09A1\u09BC/g, '\u09DC')
                .replace(/\u09A2\u09BC/g, '\u09DD')
                .replace(/\u09AF\u09BC/g, '\u09DF')
                .replace(/\s+/g, ' ')
                .trim();
        }

        function unifiedNameKey(value) {
            return normalizeUnifiedName(value).toLocaleLowerCase('bn-IN').replace(/\s+/g, '');
        }

        function getUnifiedNames(items, field) {
            const namesByKey = new Map();
            items.forEach(item => {
                const displayName = normalizeUnifiedName(item[field]);
                if (!displayName) return;
                const key = unifiedNameKey(displayName);
                if (!namesByKey.has(key) || displayName.length < namesByKey.get(key).length) {
                    namesByKey.set(key, displayName);
                }
            });
            return Array.from(namesByKey.entries())
                .map(([key, name]) => ({ key, name }))
                .sort((a, b) => a.name.localeCompare(b.name));
        }

        function populateSellers() {
            const authorsGridContainer = document.getElementById('sellers-grid-container');
            if (!authorsGridContainer) return;

            const facetNames = Array.isArray(window.__readoraSellerFacets) && window.__readoraSellerFacets.length
                ? window.__readoraSellerFacets
                : (function() { try { return JSON.parse(localStorage.getItem('readoraSheetSellers') || '[]').map(n => ({ name: n })); } catch (_) { return []; } })();
            const uniqueAuthors = facetNames.length
                ? getUnifiedNames(facetNames.map(x => ({ seller: x.name || x })), 'seller')
                : getUnifiedNames(allBooks.map(b => ({ seller: b.shopName || b['Shop Name'] || b.sellerName || b.Seller || '' })).filter(x => x.seller), 'seller');

            authorsGridContainer.innerHTML = '';
            if (!uniqueAuthors.length) {
                authorsGridContainer.innerHTML = '<p class="no-books-placeholder">No sellers found.</p>';
                return;
            }
            uniqueAuthors.forEach(({ key, name: sellerName }) => {
                if (!sellerName) return;
                const sellerCard = document.createElement('div'); // Fixed typo from authorcard to sellerCard
                sellerCard.className = 'author-card';
                sellerCard.dataset.sellerKey = key;
                sellerCard.innerHTML = `<h3 class="author-name">${((window.SecurityUtils && SecurityUtils.escapeHTML) ? SecurityUtils.escapeHTML(String(sellerName ?? '')) : String(sellerName ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch])))}</h3>`;
                sellerCard.addEventListener('click', (e) => {
                    document.querySelectorAll('.author-card').forEach(box => box.classList.remove('active'));
                    e.currentTarget.classList.add('active');
                    try { sessionStorage.setItem('readora_sellers_state', JSON.stringify({ key, name: sellerName })); } catch (_) {}
                    showSellerDetails(key, sellerName);
                });
                authorsGridContainer.appendChild(sellerCard);
            });

            try {
                const raw = sessionStorage.getItem('readora_sellers_state');
                if (raw) {
                    const saved = JSON.parse(raw);
                    if (saved && saved.key) {
                        const matchCard = [...authorsGridContainer.querySelectorAll('.author-card')]
                            .find(c => c.dataset.sellerKey === saved.key);
                        if (matchCard) {
                            matchCard.classList.add('active');
                            showSellerDetails(saved.key, saved.name, true);
                        }
                    }
                }
            } catch (_) {}
        }

        function showSellerDetails(sellerKey, sellerName, skipScroll = false) {
            const authorDetailsSection = document.getElementById('seller-details-section');
            const authorDetailsContainer = document.getElementById('seller-details-container');
            if (window.ReadoraCatalog && typeof ReadoraCatalog.renderServerFacetBooks === 'function' && typeof fetchBooksPageFast === 'function') {
                ReadoraCatalog.renderServerFacetBooks({
                    filterParam: 'seller',
                    value: sellerName,
                    titleText: sellerName,
                    sectionEl: authorDetailsSection,
                    containerEl: authorDetailsContainer,
                    createCard: createBookCard,
                    normalizeFn: normalizeBookRecord,
                    onBooksMerged: (newBooks) => { allBooks = ReadoraCatalog.mergeBooksDedupe(allBooks, newBooks, normalizeBookRecord); },
                    afterRender: updateAddToCartButtonsUI,
                    emptyMessage: 'No books from this seller are currently available.',
                    skipScroll
                });
                return;
            }
            const authorMatches = allBooks.filter(b => unifiedNameKey(b.shopName || b['Shop Name'] || b.sellerName || b.Seller || '') === sellerKey);
            const sameBookKeys = new Set(authorMatches.map(b => readoraBookKey(b)));
            const authorBooks = authorMatches;
            
            authorBooks.sort((a, b) => {
                const timeDiff = getAddedTime(b) - getAddedTime(a);
                if (timeDiff !== 0) return timeDiff;
                return String(b.id).localeCompare(String(a.id), undefined, { numeric: true });
            });
            
            authorDetailsContainer.innerHTML = `<h3 class="author-books-title">${((window.SecurityUtils && SecurityUtils.escapeHTML) ? SecurityUtils.escapeHTML(String(sellerName ?? '')) : String(sellerName ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch])))}'s Books</h3>`;
            
            const booksGrid = document.createElement('div');
            booksGrid.className = 'books-grid';
            
            authorDetailsContainer.appendChild(booksGrid);
            if (typeof renderPaginatedBooks === 'function') {
                renderPaginatedBooks({
                    items: authorBooks,
                    grid: booksGrid,
                    createCard: createBookCard,
                    emptyMessage: 'No books by this seller are currently available.',
                    endMessage: 'No more books available from this seller',
                    afterRender: updateAddToCartButtonsUI
                });
            } else if (authorBooks.length === 0) {
                booksGrid.innerHTML = `<div class="no-books">No books by this seller are currently available.</div>`;
            } else {
                authorBooks.forEach(book => booksGrid.appendChild(createBookCard(book)));
            }

            authorDetailsSection.style.display = 'block';
            if (!skipScroll) authorDetailsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
            
            updateAddToCartButtonsUI();
        }
        
        // --- START: EXACT createBookCard function from publications.html ---
        function createBookCard(book) {
            const __card = __readoraBaseCard(book);
            readoraDecorateCard(__card, book, allBooks);
            return __card;
        }
        function __readoraBaseCard(book) {
            const card = document.createElement('div');
            card.className = 'book-card';
            const discount = book.originalPrice > 0 ? Math.round(((book.originalPrice - book.price) / book.originalPrice) * 100) : 0;
            const _esc = s => (window.ReadoraStore && ReadoraStore.escapeHTML) ? ReadoraStore.escapeHTML(s) : String(s || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
            const rawImg = String(book.frontImg || '').trim();
            const imageUrl = (/^(https?:|data:image\/|\.?\/?[a-zA-Z0-9_\-./]+$)/i.test(rawImg) && !/^javascript:/i.test(rawImg)) ? _esc(rawImg || 'bookimg.jpeg') : 'bookimg.jpeg';
            const descriptionSnippet = _esc(book.description || '');
            const safeTitleHtml = _esc(book.title || '');
            const safeAuthorHtml = _esc(book.author || '');
            const conditionLabel = /old|used|second|পুরাতন|পুরনো|ব্যবহৃত|সেকেন্ড\s*হ্যান্ড/i.test(String(book.condition || book.Condition || '')) ? 'Old' : 'New';
            const safeCategory = String(book.category || 'Book').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
            const ribbonHTML = isBestSellerBook(book) ? '<div class="best-seller-ribbon"><span>Best Seller</span></div>' : '';

            card.innerHTML = `
                ${ribbonHTML}
                <div class="book-img">
                    <img src="${imageUrl}" alt="${safeTitleHtml}" loading="lazy" decoding="async" onerror="this.onerror=null; this.src='bookimg.jpeg';">
                    <div class="book-hover-badge">${book.category || 'Book'}</div>
                </div>
                <div class="book-info">
                    <div>
                        <h3 class="book-title">${safeTitleHtml}</h3>
                        <p class="book-author">by ${safeAuthorHtml}</p>
                        <div class="book-meta-badges"><span class="book-meta-badge condition-${conditionLabel.toLowerCase()}">${conditionLabel}</span></div>
                        <div class="book-price"></div>
                        </div>
                    <div class="book-actions">
                        <button class="btn-add-cart add-to-cart-btn" data-id="${book.id}">
                            Add to cart
                        </button>
                    </div>
                </div>
                <div class="book-description-wrapper">
                    <p class="book-description">${descriptionSnippet}</p>
                </div>
            `;

            card.addEventListener('click', (e) => {
                if (!e.target.closest('.add-to-cart-btn')) {
                    showBookDetails(book.id);
                }
            });
            card.querySelector('.add-to-cart-btn').addEventListener('click', (e) => {
                e.stopPropagation();
                toggleCartItem(book.id);
            });
            return card;
        }
        // --- END: EXACT createBookCard function ---

        function injectBookStructuredData(book) {
            document.querySelectorAll('script[data-readora-book-jsonld="true"]').forEach(script => script.remove());
            const script = document.createElement('script');
            script.type = 'application/ld+json';
            script.dataset.readoraBookJsonld = 'true';
            script.textContent = JSON.stringify({
                '@context': 'https://schema.org/',
                '@type': 'Book',
                name: book.title || '',
                author: { '@type': 'Person', name: book.author || 'N/A' },
                publisher: book.publication ? { '@type': 'Organization', name: book.publication } : undefined,
                isbn: book.isbn && book.isbn !== 'N/A' ? String(book.isbn) : undefined,
                image: book.frontImg || undefined,
                description: book.description || undefined,
                offers: {
                    '@type': 'Offer',
                    priceCurrency: 'INR',
                    price: parseFloat(book.price),
                    availability: 'https://schema.org/InStock'
                }
            });
            document.head.appendChild(script);
        }


        /* ---- Readora: multi-seller offers (same book from several sellers) ---- */
        function readoraNameKey(s) {
            // ignore capital/small letters, spaces, punctuation and invisible joiners, in Bengali and English
            return String(s == null ? '' : s).replace(/[\u200B-\u200D\uFEFF]/g, '').normalize('NFKC')
                .replace(/\u09A1\u09BC/g, '\u09DC').replace(/\u09A2\u09BC/g, '\u09DD').replace(/\u09AF\u09BC/g, '\u09DF')
                .toLowerCase().replace(/[^\p{L}\p{N}\p{M}]/gu, '');
        }

        function readoraBookKey(b) {
            const sk = String(b.bookKey || b['Book Key'] || '').trim();
            if (sk) return 'k:' + sk.toLowerCase();
            return 't:' + readoraNameKey(b.title || b['Book Title']) + '|' + readoraNameKey(b.author || b.Author);
        }

        function readoraOfferPrices(o) {
            const norm = value => String(value == null ? '' : value).toLowerCase().normalize('NFKC').replace(/[^a-z0-9\u0980-\u09ff]/g, '');
            const field = (...names) => {
                for (const name of names) if (o && o[name] != null && String(o[name]).trim() !== '') return o[name];
                const wanted = names.map(norm);
                const key = Object.keys(o || {}).find(candidate => {
                    const candidateName = norm(candidate);
                    return wanted.some(name => candidateName === name || (name.length >= 6 && candidateName.includes(name))) && o[candidate] != null && String(o[candidate]).trim() !== '';
                });
                return key ? o[key] : '';
            };
            const num = value => { const digits = String(value == null ? '' : value).replace(/[\u09e6-\u09ef]/g, d => String(d.charCodeAt(0) - 0x09e6)).replace(/[\u0966-\u096f]/g, d => String(d.charCodeAt(0) - 0x0966)); const parsed = parseFloat(digits.replace(/[^0-9.]/g, '')); return Number.isFinite(parsed) ? parsed : 0; };
            const isOld = /old|used|second|পুরাতন|পুরনো|পুরানো|পুরোনো|ব্যবহৃত|সেকেন্ড\s*হ্যান্ড/i.test(String(field('condition', 'Condition', 'Book Condition', 'অবস্থা')));
            const np = (o.priceNew != null && o.priceNew !== '') ? (Number(o.priceNew) || 0) : num(field('New Price', 'newPrice', 'NEW_PRICE', 'নতুন দাম', 'নতুন মূল্য', 'New Book Price'));
            const op = (o.priceOld != null && o.priceOld !== '') ? (Number(o.priceOld) || 0) : num(field('Old Price', 'oldPrice', 'OLD_PRICE', 'পুরাতন দাম', 'পুরনো দাম', 'পুরাতন মূল্য', 'Old Book Price'));
            const directPrice = num(field('price', 'Price', 'দাম', 'মূল্য'));
            const listedMrp = num(field('originalPrice', 'Original Price', 'MRP', 'List Price', 'বইয়ের মূল্য'));
            const price = np || directPrice || op;
            const oldPrice = Math.max(op, listedMrp);
            return { isOld, price, mrp: oldPrice > price ? oldPrice : 0, other: 0, otherLabel: '' };
        }

        function readoraBookPriceHTML(book) {
            const { price, mrp } = readoraOfferPrices(book);
            const discount = mrp > price ? Math.round((mrp - price) / mrp * 100) : 0;
            return '<div class="book-details-price"><span class="current-price">₹' + price + '</span>' +
                (mrp > price ? '<s class="original-price">₹' + mrp + '</s><span class="discount">(' + discount + '% off)</span>' : '') +
                '</div>';
        }

        function readoraUniqueBooks(list) {
            const best = new Map();
            list.forEach(b => {
                const k = readoraBookKey(b);
                const cur = best.get(k);
                if (!cur || readoraOfferPrices(b).price < readoraOfferPrices(cur).price) best.set(k, b);
            });
            return Array.from(best.values());
        }

        function readoraWaLink(offer, book) {
            let phone = String(offer.sellerPhone || '').replace(/\D/g, '').replace(/^0+/, '');
            if (!phone) return '';
            if (phone.length === 10) phone = '91' + phone;
            const p = readoraOfferPrices(offer);
            const shopName = readoraShopDisplayName(offer);
            const msg = 'Hello' + (shopName ? ' ' + shopName : '') + ', I found your book on Readora.\n' +
                'Book: ' + (book.title || '') + '\n' +
                'Author: ' + (book.author || '') + '\n' +
                'Condition: ' + (p.isOld ? 'Old' : 'New') + '\n' +
                'Price: \u20B9' + p.price + '\n' +
                'Book ID: ' + (offer.id || '') + '\n' +
                'Is it still available?';
            return 'https://wa.me/' + phone + '?text=' + encodeURIComponent(msg);
        }

        function readoraSellerOffersHTML(book, pool) {
            const safe = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
            const key = readoraBookKey(book);
            const offers = (pool || []).filter(b => readoraBookKey(b) === key);
            if (!offers.some(o => String(o.id) === String(book.id))) offers.unshift(book);
            offers.sort((a, b) => readoraOfferPrices(a).price - readoraOfferPrices(b).price);
            const rows = offers.map(o => {
                const p = readoraOfferPrices(o);
                const chat = readoraWaLink(o, book);
                return '<div class="seller-offer">' +
                    '<strong class="seller-name">' + safe(readoraShopDisplayName(o) || 'Readora shop') + '</strong>' +
                    '<span class="seller-cond ' + (p.isOld ? 'old' : 'new') + '">' + (p.isOld ? 'Old' : 'New') + '</span>' +
                    '<span class="seller-price">\u20B9' + safe(p.price) + '</span>' +
                    (p.mrp > p.price ? '<s class="seller-mrp">\u20B9' + safe(p.mrp) + '</s>' : '') +
                    (chat ? '<a class="seller-chat" href="' + chat + '" target="_blank" rel="noopener" aria-label="Chat with seller on WhatsApp"><i class="fab fa-whatsapp"></i> Chat</a>'
                          : '<span class="seller-nochat">Chat unavailable</span>') +
                    '</div>';
            }).join('');
            return '<div class="seller-offers"><h3 class="seller-offers-title">' + (offers.length > 1 ? 'Available from ' + offers.length + ' shops' : 'Shop') + '</h3>' + rows + '</div>';
        }

        /* ---- Readora: card seller count, side panel, cart sync ---- */
        const __esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
        function readoraCartKey() { return (window.ReadoraConfig && ReadoraConfig.storage && ReadoraConfig.storage.cart) || 'readoraCart'; }
        function readoraCartBook(item) { if (item && item.title) return item; return allBooks.find(b => String(b.id) === String(item && item.id)) || item || {}; }
        function readoraCartTitleLink(item) { return '<a class="cart-book-link" href="book.html?id=' + encodeURIComponent(item.id) + '">' + __esc(readoraCartBook(item).title || 'Book') + '</a>'; }
        function readoraCartPriceHTML(item) {
            const p = readoraOfferPrices(readoraCartBook(item));
            const discount = p.mrp > p.price ? Math.round((p.mrp - p.price) / p.mrp * 100) : 0;
            return '<strong class="readora-cart-new-price">\u20B9' + p.price + '</strong>' + (p.mrp > p.price ? ' <s class="seller-mrp">\u20B9' + p.mrp + '</s> <small class="seller-discount">(' + discount + '% off)</small>' : '');
        }
        function readoraShopInfo(book) {
            const shop = String(book && (book.shopName || book.ShopName || book['Shop Name'] || book.businessName || book.BusinessName || book['Business Name'] || book['Business / shop name'] || book['Shop / Store Name']) || '').trim();
            const seller = String(book && (book.sellerName || book.SellerName || book['Seller Name'] || book.Seller) || '').trim();
            const code = String(book && (book.sellerCode || book.SellerCode || book['Seller Code']) || '').trim();
            const name = shop || seller;
            return { label: shop ? 'Shop' : 'Seller', name, code, text: name + (code ? ' (' + code + ')' : '') };
        }
        function readoraShopDisplayName(book) { return readoraShopInfo(book).name; }
        function readoraShopNameOnly(book) {
            const shop = String(book && (book.shopName || book.ShopName || book['Shop Name'] || book.businessName || book.BusinessName || book['Business Name'] || book['Business / shop name'] || book['Shop / Store Name']) || '').trim();
            const seller = String(book && (book.sellerName || book.SellerName || book['Seller Name'] || book.Seller) || '').trim();
            return shop || seller || 'Readora shop';
        }


        function readoraSellerId(b) { return String(b.sellerId || b.Email || b['Email Address'] || b.sellerEmail || b.sellerName || '').trim().toLowerCase(); }
        function readoraMoreFromSellers(offers, key, pool) {
            const seen = {}, blocks = [];
            offers.forEach(o => {
                const sid = readoraSellerId(o);
                if (!sid || seen[sid]) return;
                seen[sid] = 1;
                const more = readoraUniqueBooks(pool.filter(b => readoraSellerId(b) === sid && readoraBookKey(b) !== key)).slice(0, 3);
                if (!more.length) return;
                blocks.push('<div class="sp-more"><h4>More from ' + __esc(readoraShopDisplayName(o) || 'this shop') + '</h4>' +
                    more.map(b => '<a data-open="' + __esc(b.id) + '">' + __esc(b.title) + ' <span>\u20B9' + readoraOfferPrices(b).price + '</span></a>').join('') + '</div>');
            });
            return blocks.join('');
        }
        function readoraCartSellerHTML(item) { const shop = readoraShopInfo(readoraCartBook(item)); return shop.name ? '<p class="cart-seller">' + shop.label + ': ' + __esc(shop.text) + '</p>' : ''; }

        function readoraMoreByAuthor(book, key, pool, isLoading = false) {
            const getAuthor = item => item && (item.author || item.sellerName || item.Author || item.AuthorName || item['Author Name'] || item.author_name || item.writer || item.Writer || '');
            const author = getAuthor(book);
            const ak = readoraNameKey(author);
            if (!ak) return '';
            const groups = {};
            pool.forEach(b => {
                const otherAuthor = getAuthor(b);
                const bookKey = readoraBookKey(b);
                const oak = readoraNameKey(otherAuthor); if (oak && (oak === ak || oak.includes(ak) || ak.includes(oak)) && bookKey && bookKey !== key) (groups[bookKey] = groups[bookKey] || []).push(b);
            });
            const rows = Object.keys(groups).sort((a, b) => String(groups[a][0].title || '').localeCompare(String(groups[b][0].title || ''))).slice(0, 5).map(k => {
                const list = groups[k], first = list[0];
                const best = cond => list.filter(b => readoraOfferPrices(b).isOld === cond).map(b => readoraOfferPrices(b).price).filter(Boolean).sort((a, c) => a - c)[0];
                const nw = best(false), od = best(true);
                let price, isOld = false;
                if (nw && od) { const newPrice = Math.min(nw, od), oldPrice = Math.max(nw, od); const discount = oldPrice > newPrice ? Math.round((oldPrice - newPrice) / oldPrice * 100) : 0; isOld = list.some(b => readoraOfferPrices(b).isOld && readoraOfferPrices(b).price === newPrice); price = '<b>\u20B9' + newPrice + '</b>' + (oldPrice > newPrice ? ' <s>\u20B9' + oldPrice + '</s> <small>(' + discount + '% off)</small>' : ''); }
                else { const p = readoraOfferPrices(list.sort((a, c) => readoraOfferPrices(a).price - readoraOfferPrices(c).price)[0]);
                    isOld = p.isOld;
                    price = '<b>\u20B9' + p.price + '</b>' + (p.mrp ? ' <s>\u20B9' + p.mrp + '</s> <small>(' + Math.round((p.mrp - p.price) / p.mrp * 100) + '% off)</small>' : ''); }
                const condition = '<em class="sp-more-condition ' + (isOld ? 'old' : 'new') + '">' + (isOld ? 'Old' : 'New') + '</em>';
                const _words = String(first.title || '').trim().split(/\s+/).filter(Boolean);
                const _shortTitle = _words.length > 3 ? _words.slice(0, 3).join(' ') + '...' : String(first.title || '');
                return '<a data-open="' + __esc(first.id) + '" title="' + __esc(first.title) + '"><span class="sp-more-title">' + __esc(_shortTitle) + condition + '</span><span class="sp-more-price">' + price + '</span></a>';
            });
            return '<div class="sp-more sp-author-books"><h4>More books by ' + __esc(author) + '</h4>' +
                (rows.length ? rows.join('') : '<p class="sp-author-empty">' + (isLoading ? 'Loading more books...' : 'No other books by this author are currently available.') + '</p>') + '</div>';
        }

        function readoraDecorateCard(card, book, pool) {
            try {
                const p = readoraOfferPrices(book);
                let priceEl = card.querySelector('.book-price');
                if (!priceEl) {
                    priceEl = document.createElement('div');
                    priceEl.className = 'book-price';
                    const actions = card.querySelector('.book-actions');
                    if (actions && actions.parentNode) actions.parentNode.insertBefore(priceEl, actions);
                    else (card.querySelector('.book-info') || card).appendChild(priceEl);
                }
                priceEl.innerHTML = '<span class="current-price">\u20B9' + p.price + '</span>' +
                    (p.mrp ? '<span class="original-price">\u20B9' + p.mrp + '</span><span class="discount">' + Math.round((p.mrp - p.price) / p.mrp * 100) + '% off</span>' : '') +
                    (p.other ? (p.other > p.price ? '<s class="price-other">Old \u20B9' + p.other + '</s>' : '<span class="price-other">' + p.otherLabel + ' \u20B9' + p.other + '</span>') : '');
                const key = readoraBookKey(book);
                const n = pool.filter(b => readoraBookKey(b) === key).length;
                if (n > 1) {
                    const btn = document.createElement('button');
                    btn.type = 'button';
                    btn.className = 'seller-count-btn';
                    btn.innerHTML = '<i class="fas fa-users"></i> Available from ' + n + ' shops';
                    btn.addEventListener('click', e => { e.stopPropagation(); readoraOpenSellerPanel(book, pool); });
                    priceEl.insertAdjacentElement('afterend', btn);
                }
            } catch (err) { console.warn('card decorate failed', err); }
        }

        function readoraOpenSellerPanel(book, pool) {
            const key = readoraBookKey(book);
            const offers = pool.filter(b => readoraBookKey(b) === key).sort((a, b) => readoraOfferPrices(a).price - readoraOfferPrices(b).price);
            let back = document.getElementById('seller-panel-backdrop'), panel = document.getElementById('seller-panel');
            const close = () => { panel.classList.remove('open'); back.classList.remove('open'); document.body.classList.remove('readora-seller-dialog-open'); };
            if (!panel) {
                back = document.createElement('div'); back.id = 'seller-panel-backdrop';
                panel = document.createElement('aside'); panel.id = 'seller-panel'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'true'); panel.setAttribute('aria-label', 'Shop offers');
                document.body.append(back, panel);
                back.addEventListener('click', close);
                document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
            }
            const rows = offers.map(o => {
                const p = readoraOfferPrices(o);
                const discount = p.mrp > p.price ? Math.round((p.mrp - p.price) / p.mrp * 100) : 0;
                return '<div class="sp-row"><span class="sp-seller" data-open="' + __esc(o.id) + '">' + __esc(readoraShopNameOnly(o)) + '<em class="seller-cond ' + (p.isOld ? 'old' : 'new') + '">' + (p.isOld ? 'Old' : 'New') + '</em></span>' +
                    '<span class="sp-price">\u20B9' + p.price + (p.mrp > p.price ? ' <s>\u20B9' + p.mrp + '</s><small>' + discount + '% off</small>' : '') + (p.other ? (p.other > p.price ? '<s class="price-other">Old \u20B9' + p.other + '</s>' : '<small class="price-other">' + p.otherLabel + ' \u20B9' + p.other + '</small>') : '') + '</span>' +
                    '<button type="button" class="panel-cart" data-id="' + __esc(o.id) + '" aria-label="Add to cart"><i class="fas fa-plus"></i></button></div>';
            }).join('');
            panel.innerHTML = '<div class="sp-panel-head"><div>' +
                '<h3 class="sp-title" data-open="' + __esc(book.id) + '">' + __esc(book.title) + '</h3></div></div>' +
                '<button type="button" class="sp-close" aria-label="Close">&times;</button>' +
                '<div class="sp-meta-group"><p class="sp-meta"><i class="fas fa-language"></i> <strong>Language:</strong> ' + __esc(book.language || 'Language unavailable') + '</p>' +
                '<p class="sp-meta"><i class="fas fa-user-pen"></i> <strong>Author:</strong> ' + __esc(book.author || book.sellerName || book.Author || book.AuthorName || 'Unknown author') + '</p></div>' +
                '<p class="sp-availability"><i class="fas fa-users"></i> Available from ' + offers.length + (offers.length === 1 ? ' shop' : ' shops') + '</p>' +
                '<div class="sp-list">' + rows + '</div><div id="sp-more-author-wrap">' + readoraMoreByAuthor(book, key, pool, Boolean(book.author || book.sellerName || book.Author || book.AuthorName)) + '</div>';
            panel.onclick = e => {
                const cartBtn = e.target.closest('.panel-cart');
                if (cartBtn) { if (cartBtn.disabled || cartBtn.classList.contains('oos-disabled')) return; toggleCartItem(cartBtn.dataset.id); readoraRefreshOfferIcons(); return; }
                const open = e.target.closest('[data-open]');
                if (open) { close(); if (typeof showBookDetails === 'function') showBookDetails(open.dataset.open); return; }
                if (e.target.closest('.sp-close')) close();
            };
            readoraRefreshOfferIcons();
            const _authorVal = String(book.author || book.authorName || book.Author || book.AuthorName || book['Author Name'] || book.author_name || book.writer || book.Writer || '').trim();
            const _sellerFallbackVal = _authorVal ? '' : String(book.sellerName || book.SellerName || book['Seller Name'] || book.Seller || '').trim();
            const _queryVal = _authorVal || _sellerFallbackVal;
            const _queryField = _authorVal ? 'author' : 'seller_name';
            if (_queryVal) {
                const _nfcVal = _queryVal.normalize('NFKC').replace(/\u09A1\u09BC/g, '\u09DC').replace(/\u09A2\u09BC/g, '\u09DD').replace(/\u09AF\u09BC/g, '\u09DF');
                const _nfdVal = _nfcVal.replace(/\u09DC/g, '\u09A1\u09BC').replace(/\u09DD/g, '\u09A2\u09BC').replace(/\u09DF/g, '\u09AF\u09BC');
                const _filterExpr = _nfcVal !== _nfdVal
                    ? `or=(${_queryField}.ilike.${encodeURIComponent('*' + _nfcVal + '*')},${_queryField}.ilike.${encodeURIComponent('*' + _nfdVal + '*')})`
                    : `${_queryField}=ilike.${encodeURIComponent('*' + _nfcVal + '*')}`;
                const _fetchAuthorBooks = (typeof sbPublicQuery === 'function' && typeof mapSupabaseBookRow === 'function')
                    ? sbPublicQuery('public_books', 'select=*&' + _filterExpr + '&limit=60')
                        .then(r => r.json())
                        .then(async rows => {
                            const mapped = Array.isArray(rows) ? rows.map(mapSupabaseBookRow) : [];
                            if (mapped.length || !_authorVal || typeof fetchBooksPageFast !== 'function') return mapped;
                            try {
                                const res = await fetchBooksPageFast({ search: _nfcVal, searchField: 'author', page: 1, pageSize: 60 });
                                return (res && Array.isArray(res.books)) ? res.books : [];
                            } catch (_) { return []; }
                        })
                    : (_authorVal && typeof fetchBooksPageFast === 'function'
                        ? fetchBooksPageFast({ search: _nfcVal, searchField: 'author', page: 1, pageSize: 60 }).then(res => (res && Array.isArray(res.books)) ? res.books : [])
                        : Promise.resolve([]));
                _fetchAuthorBooks.then(fetched => {
                    if (Array.isArray(fetched) && fetched.length) {
                        const seenIds = new Set(pool.map(x => String(x.id)));
                        fetched.forEach(raw => {
                            const norm = (typeof normalizeBookRecord === 'function') ? normalizeBookRecord(raw) : raw;
                            if (norm && norm.id != null && !seenIds.has(String(norm.id))) {
                                seenIds.add(String(norm.id));
                                pool.push(norm);
                            }
                        });
                    }
                    const wrap = document.getElementById('sp-more-author-wrap');
                    if (wrap) wrap.innerHTML = readoraMoreByAuthor(book, key, pool, false);
                }).catch(() => {
                    const wrap = document.getElementById('sp-more-author-wrap');
                    if (wrap) wrap.innerHTML = readoraMoreByAuthor(book, key, pool, false);
                });
            } else {
                const wrap = document.getElementById('sp-more-author-wrap');
                if (wrap) wrap.innerHTML = readoraMoreByAuthor(book, key, pool, false);
            }
            if (window.ReadoraStore && typeof ReadoraStore.applyGlobalOosBadges === 'function') {
                ReadoraStore.applyGlobalOosBadges();
                if (typeof ReadoraStore.fetchStockForVisibleIds === 'function') {
                    ReadoraStore.fetchStockForVisibleIds(offers.map(o => o.id)).then(() => {
                        if (typeof ReadoraStore.applyGlobalOosBadges === 'function') ReadoraStore.applyGlobalOosBadges();
                        readoraRefreshOfferIcons();
                    });
                }
            }
            document.body.classList.add('readora-seller-dialog-open');
            requestAnimationFrame(() => { back.classList.add('open'); panel.classList.add('open'); });
        }

        function readoraRefreshOfferIcons() {
            document.querySelectorAll('.panel-cart').forEach(btn => {
                const bid = String(btn.dataset.id || '').trim();
                const isStoreOos = window.ReadoraStore && typeof ReadoraStore.isOutOfStock === 'function' && ReadoraStore.isOutOfStock(bid);
                const hasStock = window.ReadoraStockMap && Object.prototype.hasOwnProperty.call(window.ReadoraStockMap, bid);
                if (isStoreOos || (hasStock && Number(window.ReadoraStockMap[bid]) <= 0)) {
                    btn.classList.add('oos-disabled');
                    btn.classList.remove('added');
                    btn.disabled = true;
                    btn.innerHTML = '<i class="fas fa-ban"></i>';
                    return;
                }
                if (btn.classList.contains('oos-disabled')) {
                    btn.classList.remove('oos-disabled');
                    btn.disabled = false;
                }
                const inCart = cart.some(i => String(i.id) === bid);
                btn.innerHTML = inCart ? '<i class="fas fa-check"></i>' : '<i class="fas fa-plus"></i>';
                btn.classList.toggle('added', inCart);
            });
        }

        function readoraReloadCart() {
            try { const s = JSON.parse(localStorage.getItem(readoraCartKey()) || '[]'); cart = Array.isArray(s) ? s : []; } catch (e) {}
            if (typeof updateCartBadge === 'function') updateCartBadge();
            if (typeof updateAddToCartButtonsUI === 'function') updateAddToCartButtonsUI();
        }
        window.addEventListener('pageshow', readoraReloadCart);
        document.addEventListener('visibilitychange', () => { if (!document.hidden) readoraReloadCart(); });
        window.addEventListener('storage', e => { if (!e.key || e.key === readoraCartKey()) readoraReloadCart(); });
        /* ---- end multi-seller offers ---- */

        // --- START: EXACT showBookDetails function from publications.html ---
        function getBookStockQty(book) {
            if (!book) return 0;
            const bid = String(book.id || '').trim();
            if (bid && window.ReadoraStockMap && Object.prototype.hasOwnProperty.call(window.ReadoraStockMap, bid)) {
                return Math.max(0, Math.floor(Number(window.ReadoraStockMap[bid])));
            }
            const raw = book.Stock ?? book.stock_qty ?? book.stockQty ?? book.stock;
            if (raw === undefined || raw === null || raw === '') return 1;
            const n = Number(raw);
            return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 1;
        }

        function showBookDetails(bookId) {
            const book = allBooks.find(b => String(b.id) === String(bookId));
            if (!book) return;
            if (typeof injectBookStructuredData === 'function') injectBookStructuredData(book);

            const bookDetailsContent = document.getElementById('book-details-content');
            const bookDetailsModal = document.getElementById('book-details-modal');
            if (!bookDetailsContent || !bookDetailsModal) return;

            let language = 'English';
            if (book.language) {
                language = book.language;
            } else if (book.publication && (book.publication.toLowerCase().includes('ananda') || book.publication.toLowerCase().includes('dey') || book.publication.toLowerCase().includes('বাংলা'))) {
                language = 'Bengali';
            }

            const _esc = val => (window.SecurityUtils && typeof SecurityUtils.escapeHTML === 'function')
                ? SecurityUtils.escapeHTML(String(val ?? ''))
                : String(val ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
            const safeTitle = _esc(book.title || '');
            const safeAuthor = _esc(book.author || '');
            const safePublication = _esc(book.publication || 'N/A');
            const safeLanguage = _esc(language);
            const safeISBN = _esc(book.isbn || book.ISBN || 'N/A');
            const shopInfo = readoraShopInfo(book);
            const safeShopName = _esc(shopInfo.name || 'N/A');
            const safeDescription = _esc(book.description || '');
            const stockQty = getBookStockQty(book);

            let descriptionHTML = '';
            if (book.description) {
                descriptionHTML = `
                    <div style="margin-top: 20px; text-align: left;">
                        <h3 style="font-size: 16px; margin-bottom: 10px; color: var(--dark);">Description:</h3>
                        <p class="book-details-desc" id="book-desc-text">${safeDescription}</p>
                    </div>`;
            }

            const imageUrl = book.frontImg ? book.frontImg : 'bookimg.jpeg';

            bookDetailsContent.innerHTML = `
                <div class="book-details-img">
                    <img src="${_esc(imageUrl)}" alt="${safeTitle}" class="book-details-image" loading="lazy" decoding="async" data-fallback="bookimg.jpeg">
                </div>
                <div class="book-details-info">
                    <h2 style="margin: 0; text-align: center; margin-bottom: 10px;">${safeTitle}</h2>
                    <p class="book-details-author">by ${safeAuthor}</p>
                    <div style="margin: 15px 0; padding: 15px; background: #f9f9f9; border-radius: 6px; text-align: left;">
                        <p style="font-size: 14px; color: var(--dark); margin-bottom: 8px;"><strong>Publisher:</strong> ${safePublication}</p>
                        <p style="font-size: 14px; color: var(--dark); margin-bottom: 8px;"><strong>Language:</strong> ${safeLanguage}</p>
                        <p style="font-size: 14px; color: var(--dark); margin-bottom: 8px;"><strong>ISBN:</strong> ${safeISBN}</p>
                        <p style="font-size: 14px; color: var(--dark); margin-bottom: 8px;"><strong>${_esc(shopInfo.label)}:</strong> ${safeShopName}</p>
                        <p id="modal-availability-text" style="font-size: 14px; margin-bottom: 0; font-weight: 700; color: ${stockQty <= 0 ? '#b91c1c' : (stockQty <= 2 ? '#b45309' : '#047857')};"><strong>Availability:</strong> ${stockQty <= 0 ? 'Out of Stock' : (stockQty <= 2 ? ('Only ' + stockQty + ' left') : 'In Stock')}</p>
                    </div>
                    ${readoraBookPriceHTML(book)}
                    ${descriptionHTML}
                </div>`;

            const img = bookDetailsContent.querySelector('.book-details-image');
            if (img) {
                img.addEventListener('error', function() {
                    this.src = this.dataset.fallback || 'bookimg.jpeg';
                });
            }

            bookDetailsModal.style.display = 'block';
            document.body.style.overflow = 'hidden';

            const closeBtn = bookDetailsModal.querySelector('.close-modal');
            if (closeBtn) {
                closeBtn.onclick = () => {
                    bookDetailsModal.style.display = 'none';
                    document.body.style.overflow = '';
                };
            }

            const modalShareBtn = document.getElementById('modal-share-btn');
            if (modalShareBtn) {
                modalShareBtn.onclick = (e) => {
                    e.stopPropagation();
                    if (typeof openShareModal === 'function') openShareModal(book.id, book.title, book.author);
                };
            }

            const modalAddBtn = document.getElementById('modal-add-btn');
            if (modalAddBtn) {
                modalAddBtn.dataset.id = String(book.id);
                modalAddBtn.onclick = (e) => {
                    e.stopPropagation();
                    toggleCartItem(book.id);
                    updateModalAddButton(book.id);
                };
            }

            updateAddToCartButtonsUI();
            updateModalAddButton(book.id);
        }
        window.showBookDetails = showBookDetails;

        function updateModalAddButton(bookId) {
            const modalAddBtn = document.getElementById('modal-add-btn');
            if (!modalAddBtn) return;
            const bObj = allBooks.find(b => String(b.id) === String(bookId));
            const isOos = bObj && getBookStockQty(bObj) <= 0;
            modalAddBtn.classList.toggle('oos-disabled', !!isOos);
            modalAddBtn.disabled = !!isOos;
            if (isOos) {
                modalAddBtn.classList.remove('added');
                modalAddBtn.innerHTML = '<i class="fas fa-ban"></i>';
                modalAddBtn.title = 'Out of Stock';
                return;
            }
            modalAddBtn.title = 'Add to cart';
            const inCart = cart.some(item => String(item.id) === String(bookId));
            if (inCart) {
                modalAddBtn.classList.add('added');
                modalAddBtn.innerHTML = '<i class="fas fa-check"></i>';
            } else {
                modalAddBtn.classList.remove('added');
                modalAddBtn.innerHTML = '<i class="fas fa-plus"></i>';
            }
        }
        // --- END: EXACT showBookDetails function ---
        
        function showCustomAlert(message) {
            document.getElementById('custom-alert-message').textContent = message;
            document.getElementById('custom-alert-modal').style.display = 'flex';
        }

        function saveCartToStorage() { localStorage.setItem(readoraCartKey(), JSON.stringify(cart)); }
        function updateCartBadge() {
            const cartBadge = document.getElementById('cart-badge');
            if (cartBadge) cartBadge.textContent = cart.length;
        }

        function toggleCartItem(bookId) {
            if (window.ReadoraStore && typeof ReadoraStore.isOutOfStock === 'function' && ReadoraStore.isOutOfStock(bookId)) {
                if (typeof updateAddToCartButtonsUI === 'function') updateAddToCartButtonsUI();
                return;
            }
            const itemInCart = cart.some(item => String(item.id) === String(bookId));
            if (itemInCart) { cart = cart.filter(item => String(item.id) !== String(bookId)); } 
            else { 
                const book = allBooks.find(b => String(b.id) === String(bookId));
                if (book) cart.push({ ...book, quantity: 1 });
            }
            saveCartToStorage();
            updateCartBadge();
            updateAddToCartButtonsUI();
        }

        function updateAddToCartButtonsUI() {
            readoraRefreshOfferIcons();
            document.querySelectorAll('.add-to-cart-btn').forEach(btn => {
                const bookId = btn.dataset.id;
                const storeOos = window.ReadoraStore && typeof ReadoraStore.isOutOfStock === 'function' && ReadoraStore.isOutOfStock(bookId);
                if (storeOos || btn.classList.contains('oos-disabled')) {
                    btn.classList.add('oos-disabled');
                    btn.classList.remove('added');
                    btn.disabled = true;
                    btn.textContent = 'Out of Stock';
                    return;
                }
                const inCart = cart.some(item => String(item.id) === String(bookId));
                if(btn.classList.contains('btn-add-cart')) {
                    btn.textContent = inCart ? 'Added' : 'Add to cart';
                    btn.classList.toggle('added', inCart);
                } else {
                    btn.innerHTML = inCart ? `<i class="fas fa-check"></i> Added` : `<i class="fas fa-cart-plus"></i> Cart`;
                    btn.classList.toggle('added', inCart);
                }
            });
        }
        
        function displayCart() {
            const cartModal = document.getElementById('cart-modal');
            const cartItemsContainer = document.getElementById('cart-items-container');
            const checkoutButtons = cartModal.querySelector('.cart-checkout-buttons');
            cartItemsContainer.innerHTML = '';
            if (cart.length === 0) {
                cartItemsContainer.innerHTML = `<p class="cart-empty-message">Your cart is empty.</p>`;
                if(checkoutButtons) checkoutButtons.style.display = 'none';
            } else {
                cart.forEach(item => {
                    const cartItemEl = document.createElement('div');
                    cartItemEl.className = 'cart-item';
                    cartItemEl.innerHTML = `
                        <img src="${readoraCartBook(item).frontImg || 'bookimg.jpeg'}" alt="${__esc(readoraCartBook(item).title)}" class="cart-item-img" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='bookimg.jpeg';">
                        <div class="cart-item-info"><h4>${readoraCartTitleLink(item)}</h4>${readoraCartSellerHTML(item)}<p class="cart-item-price">${readoraCartPriceHTML(item)}</p></div>
                        <div class="cart-item-quantity">
                            <button class="quantity-btn" data-id="${item.id}" data-change="-1">-</button>
                            <span>${item.quantity}</span>
                            <button class="quantity-btn" data-id="${item.id}" data-change="1">+</button>
                        </div>
                        <i class="fas fa-trash cart-item-remove" data-id="${item.id}"></i>`;
                    cartItemsContainer.appendChild(cartItemEl);
                });
                if(checkoutButtons) checkoutButtons.style.display = 'flex';
            }
            updateCartTotal();
            addCartEventListeners();
            cartModal.style.display = 'block';
        }

        function addCartEventListeners() {
            document.querySelectorAll('.quantity-btn').forEach(btn => btn.addEventListener('click', e => updateQuantity(e.currentTarget.dataset.id, parseInt(e.currentTarget.dataset.change))));
            document.querySelectorAll('.cart-item-remove').forEach(btn => btn.addEventListener('click', e => removeFromCart(e.currentTarget.dataset.id)));
        }

        function updateQuantity(bookId, change) {
            const itemInCart = cart.find(item => String(item.id) === String(bookId));
            if (itemInCart) {
                itemInCart.quantity += change;
                if (itemInCart.quantity <= 0) removeFromCart(bookId);
                else { saveCartToStorage(); displayCart(); }
            }
        }

        function removeFromCart(bookId) {
            cart = cart.filter(item => String(item.id) !== String(bookId));
            saveCartToStorage(); 
            displayCart(); 
            updateCartBadge(); 
            updateAddToCartButtonsUI();
        }

        function updateCartTotal() {
            const total = cart.reduce((sum, item) => sum + (readoraOfferPrices(readoraCartBook(item)).price * item.quantity), 0);
            document.getElementById('cart-total-price').textContent = `₹${total}`;
        }

      function handleCheckoutWithPlatform(platform) {
    const dateTime = new Date().toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' });
    let orderDetails = "I would like to order the following books:\n\n";
    cart.forEach(item => {
        // This is the corrected line that now includes the publisher
        orderDetails += `📖 ${readoraCartBook(item).title}\n✍️ by ${readoraCartBook(item).author}\n🏢 Publisher: ${readoraCartBook(item).publication || 'N/A'}\n🏪 ${readoraShopInfo(readoraCartBook(item)).label}: ${readoraShopDisplayName(readoraCartBook(item)) || 'N/A'}\n- Qty: ${item.quantity}, Price: ₹${readoraOfferPrices(readoraCartBook(item)).price * item.quantity}\n\n`;
    });
    const total = cart.reduce((sum, item) => sum + (readoraOfferPrices(readoraCartBook(item)).price * item.quantity), 0);
    orderDetails += `--------------------\n💰 Total Bill: ₹${total}\n📅 Order Time: ${dateTime}\n\nPlease confirm availability and delivery details.`;
    
    showOrderConfirmModal(orderDetails, platform);
    document.getElementById('cart-modal').style.display = 'none';
}

        function showOrderConfirmModal(orderText, platform) {
            const modal = document.getElementById('order-confirm-modal');
            modal.querySelector('#order-message-text').innerText = orderText;
            const copyBtn = modal.querySelector('#copy-and-redirect-btn');

            const platformDetails = {
                facebook: { url: 'https://m.me/718957201308613', name: 'Messenger', icon: 'fa-facebook-messenger', style: '' },
                instagram: { url: 'https://www.instagram.com/direct/t/17847140604595484/', name: 'Instagram', icon: 'fa-instagram', style: 'linear-gradient(45deg, #f09433, #e6683c, #dc2743, #cc2366, #bc1888)' }
            };
            const details = platformDetails[platform];

            copyBtn.innerHTML = `<i class="fab ${details.icon}"></i> Copy & Go to ${details.name}`;
            copyBtn.style.background = details.style;

            modal.style.display = 'block';
            const closeModalHandler = () => {
                modal.style.display = 'none';
                copyBtn.style.background = ''; // Reset style on close
            };
            modal.querySelector('.close-confirm-modal').onclick = closeModalHandler;

            copyBtn.onclick = async function() {
                this.innerHTML = `<i class="fas fa-spinner fa-spin"></i> Copying...`;
                this.disabled = true;
                try {
                    await copyToClipboard(orderText);
                    window.open(details.url, '_blank');
                } catch (err) {
                    console.error('Failed to copy or open:', err);
                } finally {
                    setTimeout(() => {
                        this.disabled = false;
                        closeModalHandler();
                    }, 1000);
                }
            };
        }

        function copyToClipboard(text) {
            return navigator.clipboard.writeText(text);
        }

        // Handle URL parameters to open book details on page load
        function handleBookUrlParam() {
            const urlParams = new URLSearchParams(window.location.search);
            const bookId = urlParams.get('book');
            if (bookId) {
                const book = allBooks.find(b => String(b.id) === String(bookId));
                if (book) {
                    showBookDetails(bookId);
                } else {
                    console.log('Book not found for ID:', bookId);
                }
            }
        }

        document.addEventListener('DOMContentLoaded', function() {
            fetchBooksAndInitialize();

            // Handle URL parameter to open book details
            handleBookUrlParam();
            
        });
