/* newarrival.html Main Script (Extracted for Browser Caching) */

// Google Sheet URL for fetching books
        const GOOGLE_SHEET_URL = 'https://script.google.com/macros/s/AKfycbytkKNosSa4ntwBl7RqFn0JtxK4Gy8EkoiWTgaSgjl_OcMoB-25C4qmTsWCbx46oRn-XQ/exec';

        let allBooks = [];
        let cart = JSON.parse(localStorage.getItem(readoraCartKey())) || [];

        function normalizeBookText(value) {
            return typeof value === 'string'
                ? value.normalize('NFKC').replace(/\s+/g, ' ').trim()
                : value;
        }

        function normalizeBookRecord(book) {
            return {
                ...book,
                id: book.id || book.ID || book['Book ID'] || book['Book ID '],
                title: normalizeBookText(book.title || book.Title || book['Book Title']),
                author: normalizeBookText(book.author || book.Author),
                publication: normalizeBookText(book.publication || book.Publication || book.Publishers),
                category: normalizeBookText(book.category || book.Category),
                condition: normalizeBookText(book.condition || book.Condition),
                language: normalizeBookText(book.language || book.Language),
                price: readoraOfferPrices(book).price,
                originalPrice: readoraOfferPrices(book).mrp,
                frontImg: book.frontImg || book.FrontImg || book.Image || book.image || '',
                addedAt: normalizeBookText(book.addedAt || book['Added At'] || book.addedDate || book['Added Date'] || book.date || book.Date || book.timestamp || book.Timestamp || book.createdAt || book['Created At']),
                description: normalizeBookText(book.description || book.Description),
                shopName: normalizeBookText(book.shopName || book.ShopName || book['Shop Name'] || book.businessName || book.BusinessName || book['Business Name'] || book['Business / shop name'] || book['Shop / Store Name'] || ''),
                sellerName: normalizeBookText(book.sellerName || book.SellerName || book['Seller Name'] || book.Seller || ''),
                sellerPhone: String(book.sellerPhone || book.SellerPhone || book['Seller Phone'] || book['Seller WhatsApp'] || book.Phone || book.phone || book.WhatsApp || '').replace(/\D/g, '')
            };
        }

        function getAddedTime(book) {
            const rawDate = book.addedAt || book.date || book.Date || book.timestamp || book.Timestamp || book.createdAt || book['Created At'];
            const parsed = Date.parse(rawDate);
            if (Number.isFinite(parsed)) return parsed;
            const numericId = parseInt(book.id, 10);
            return Number.isFinite(numericId) ? numericId : 0;
        }

        function isOldBookRecord(book) {
            return /old|used|second|পুরাতন|পুরনো|পুরানো|পুরোনো|ব্যবহৃত|সেকেন্ড\s*হ্যান্ড/i.test(
                String((book && (book.condition || book.Condition || book['Book Condition'])) || '')
            );
        }

        async function fetchLiveBooks() {
            const container = document.getElementById('new-arrivals-grid');
            try {
                let cached = JSON.parse(localStorage.getItem('readoraNewArrivals') || '[]');
                if (!Array.isArray(cached) || !cached.length) {
                    cached = window.ReadoraStorage ? await ReadoraStorage.get('readoraBooksV2') : null;
                }
                if (!Array.isArray(cached) || !cached.length) {
                    cached = JSON.parse(localStorage.getItem('readoraBooksV2') || localStorage.getItem('readoraBooks') || '[]');
                }
                if (Array.isArray(cached) && cached.length) {
                    allBooks = cached.map(normalizeBookRecord);
                    if (allBooks.length) populateNewArrivals();
                }
            } catch (cacheError) { console.warn('Could not load saved new-arrival catalog:', cacheError); }
            if (container && allBooks.length === 0) {
                container.innerHTML = '<div class="no-books"><div class="loader"><div class="inner"><div class="left"></div><div class="middle"></div><div class="right"></div></div><ul><li></li><li></li><li></li><li></li><li></li><li></li><li></li><li></li><li></li><li></li><li></li><li></li><li></li><li></li><li></li><li></li><li></li><li></li></ul></div></div>';
            }

            try {
                let booksArray = [];
                if (typeof fetchNewArrivalsFormattedFast === 'function') {
                    booksArray = await fetchNewArrivalsFormattedFast();
                } else {
                    const booksUrl = `${GOOGLE_SHEET_URL}?action=getStoreBooks&type=all`;
                    const response = await fetch(booksUrl, { cache: 'no-store' });
                    const data = await response.json();
                    if (data.newArrivals && Array.isArray(data.newArrivals) && data.newArrivals.length > 0) {
                        booksArray = data.newArrivals;
                    } else if (data.books && Array.isArray(data.books) && data.books.length > 0) {
                        booksArray = data.books;
                    } else if (Array.isArray(data)) {
                        booksArray = data;
                    }
                }

                if (booksArray.length > 0) {
                    let normalized = booksArray.map(normalizeBookRecord);
                    // Ensure Best Seller status from public_books / cached catalog is preserved even if public_new_arrivals omits or overrides status
                    try {
                        const ids = normalized.map(b => b.id).filter(Boolean);
                        if (ids.length && typeof sbPublicQuery === 'function') {
                            const inList = ids.map(id => encodeURIComponent(String(id))).join(',');
                            const statusRes = await sbPublicQuery('public_books', `select=book_id,status&book_id=in.(${inList})`);
                            const statusRows = await statusRes.json();
                            if (Array.isArray(statusRows)) {
                                const statusMap = new Map(statusRows.map(r => [String(r.book_id), r.status]));
                                normalized = normalized.map(b => {
                                    const liveStatus = statusMap.get(String(b.id));
                                    return liveStatus && !isBestSellerBook(b) && /best|both/i.test(String(liveStatus))
                                        ? { ...b, status: liveStatus, Status: liveStatus }
                                        : b;
                                });
                            }
                        }
                    } catch (_) {}
                    allBooks = normalized;
                    localStorage.setItem('readoraNewArrivals', JSON.stringify(allBooks));
                    populateNewArrivals();
                } else {
                    if (container) container.innerHTML = '<div class="no-books">No new arrival books found.</div>';
                }
            } catch (error) {
                console.error('Failed to fetch:', error);
                if (container && !allBooks.length) container.innerHTML = '<div class="no-books">Failed to load new arrivals.</div>';
            }
        }

        function populateNewArrivals() {
            const container = document.getElementById('new-arrivals-grid');
            if (!container) return;
            container.innerHTML = '';
            
            if (allBooks.length === 0) {
                container.innerHTML = '<div class="no-books">No new arrival books at the moment.</div>';
                return;
            }

            const latestBooks = [...allBooks]
                .sort((a, b) => getAddedTime(b) - getAddedTime(a))
                .slice(0, 10);
            if (latestBooks.length === 0) {
                container.innerHTML = '<div class="no-books">No new arrival books at the moment.</div>';
                return;
            }
            const booksGrid = document.createElement('div');
            booksGrid.className = 'books-grid';

            latestBooks.forEach(book => {
                const card = createBookCard(book);
                booksGrid.appendChild(card);
            });

            container.appendChild(booksGrid);
            updateAddToCartButtonsUI();
        }

        function isBestSellerBook(book) {
            const status = String(book.status || book.Status || '').toLowerCase().replace(/\s+/g, '');
            const marker = `${book.status || ''} ${book.Status || ''} ${book.tags || ''} ${book.collection || ''} ${book.Collection || ''}`;
            if (status === 'bestselling' || status === 'both') return true;
            return /best\s*seller|bestseller|best-selling/i.test(marker);
        }

        // Standardized createBookCard function (matches publications.html and authors.html)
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
                        <div class="book-price">
                            <span class="current-price">₹${book.price}</span>
                            ${book.originalPrice > 0 ? `<span class="original-price">₹${book.originalPrice}</span>` : ''}
                            ${discount > 0 ? `<span class="discount">(${discount}% off)</span>` : ''}
                        </div>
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

            // Clicking card opens book details modal (unless clicking add to cart button)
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

        // Standardized showBookDetails function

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
            const author = book.author || book.authorName || book.Author || book.AuthorName || '';
            const ak = readoraNameKey(author);
            if (!ak) return '';
            const groups = {};
            pool.forEach(b => {
                const otherAuthor = b.author || b.authorName || b.Author || b.AuthorName || '';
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
                '<p class="sp-meta"><i class="fas fa-user-pen"></i> <strong>Author:</strong> ' + __esc(book.author || book.authorName || book.Author || book.AuthorName || 'Unknown author') + '</p></div>' +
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

        function toggleCartItem(bookId) {
            if (window.ReadoraStore && typeof ReadoraStore.isOutOfStock === 'function' && ReadoraStore.isOutOfStock(bookId)) {
                if (typeof updateAddToCartButtonsUI === 'function') updateAddToCartButtonsUI();
                return;
            }
            const itemInCart = cart.some(item => String(item.id) === String(bookId));
            if (itemInCart) { 
                cart = cart.filter(item => String(item.id) !== String(bookId)); 
            } else { 
                const rawBook = allBooks.find(b => String(b.id) === String(bookId));
                if (rawBook) {
                    const book = normalizeBookRecord(rawBook);
                    cart.push({ 
                        id: book.id,
                        title: book.title,
                        author: book.author,
                        price: book.price,
                        originalPrice: book.originalPrice,
                        publication: book.publication,
                        frontImg: book.frontImg,
                        quantity: 1 
                    });
                }
            }
            saveCartToStorage();
            updateCartBadge();
            updateAddToCartButtonsUI();
        }

        function saveCartToStorage() { 
            localStorage.setItem(readoraCartKey(), JSON.stringify(cart)); 
        }
        
        function updateCartBadge() {
            const cartBadge = document.getElementById('cart-badge');
            if (cartBadge) cartBadge.textContent = cart.length;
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
                btn.textContent = inCart ? 'Added' : 'Add to cart';
                btn.classList.toggle('added', inCart);
            });
        }

        document.addEventListener('DOMContentLoaded', function() {
            fetchLiveBooks();
            updateCartBadge();

            // Modal close listener bindings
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
        });
