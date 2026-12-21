/* index.html Main Script (Extracted for Browser Caching) */

// --- START OF SCRIPT ---

    // Welcome Popup Functionality
    // --- UPDATED SESSION-WIDE POPUP LOGIC ---

    function closeWelcomePopup() {
        const popup = document.getElementById('welcomePopup');
        if (popup) popup.style.display = 'none';
        window.__readoraWelcomeDismissed = true;
        try { sessionStorage.setItem('readora_popup_dismissed', 'true'); } catch (e) {}
    }

    function checkWelcomePopup() {
        if (window.__readoraWelcomeChecked) return;
        window.__readoraWelcomeChecked = true;
        const isDismissed =
            window.__readoraWelcomeDismissed === true ||
            (function() { try { return sessionStorage.getItem('readora_popup_dismissed') === 'true'; } catch (e) { return false; } })();
        const popup = document.getElementById('welcomePopup');
        if (isDismissed) {
            if (popup) popup.style.display = 'none';
            return;
        }
        // Mark as shown for this session immediately so switching pages and returning won't show it again
        try { sessionStorage.setItem('readora_popup_dismissed', 'true'); } catch (e) {}
        setTimeout(() => {
            if (!window.__readoraWelcomeDismissed && popup) {
                popup.style.display = 'flex';
            }
        }, 700);
    }

    window.addEventListener('pageshow', () => {
        try {
            if (sessionStorage.getItem('readora_popup_dismissed') === 'true') {
                const popup = document.getElementById('welcomePopup');
                if (popup) popup.style.display = 'none';
            }
        } catch (e) {}
    });

    // Hero Carousel Functionality
    // --- SEAMLESS INFINITE-LOOP CAROUSEL (1 -> 2 -> 3 -> 1 -> ... with zero rewind/interrupt) ---

    let currentSlide = 0;
    let slideInterval;
    const totalSlides = 3;

    function initHeroCarousel() {
        const carousel = document.getElementById('heroCarousel');
        const indicators = document.querySelectorAll('.hero-indicator');
        if (!carousel) return;

        const originalSlides = Array.from(carousel.querySelectorAll(':scope > .hero-slide'));
        if (originalSlides.length < 2) return;

        // Build seamless track: [cloneLast, real0, real1, real2, cloneFirst]
        const firstClone = originalSlides[0].cloneNode(true);
        const lastClone = originalSlides[originalSlides.length - 1].cloneNode(true);
        firstClone.removeAttribute('id');
        lastClone.removeAttribute('id');
        firstClone.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
        lastClone.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
        firstClone.setAttribute('aria-hidden', 'true');
        lastClone.setAttribute('aria-hidden', 'true');

        carousel.insertBefore(lastClone, originalSlides[0]);
        carousel.appendChild(firstClone);
        carousel.style.touchAction = 'pan-y';

        const count = originalSlides.length; // 3
        let trackIndex = 1; // 1..count are real slides; 0 = lastClone, count+1 = firstClone
        let isTransitioning = false;
        const TRANSITION_CSS = 'transform 0.55s cubic-bezier(0.22, 1, 0.36, 1)';

        function updateIndicators(realIdx) {
            currentSlide = ((realIdx % count) + count) % count;
            indicators.forEach((indicator, i) => {
                indicator.classList.toggle('active', i === currentSlide);
            });
        }

        function setTrackPosition(index, animate) {
            carousel.style.transition = animate ? TRANSITION_CSS : 'none';
            carousel.style.transform = `translate3d(-${index * 100}%, 0, 0)`;
        }

        function moveToTrack(nextTrackIdx) {
            if (isTransitioning) return;
            isTransitioning = true;
            trackIndex = nextTrackIdx;
            updateIndicators(trackIndex - 1);
            setTrackPosition(trackIndex, true);
        }

        function goToSlide(slideIndex) {
            const target = ((slideIndex % count) + count) % count;
            moveToTrack(target + 1);
        }

        function nextSlide() {
            moveToTrack(trackIndex + 1);
        }

        function prevSlide() {
            moveToTrack(trackIndex - 1);
        }

        // Seamless invisible wrap when landing on a clone slide
        carousel.addEventListener('transitionend', (e) => {
            if (e.target !== carousel || e.propertyName !== 'transform') return;
            isTransitioning = false;
            if (trackIndex === count + 1) {
                trackIndex = 1;
                setTrackPosition(trackIndex, false);
            } else if (trackIndex === 0) {
                trackIndex = count;
                setTrackPosition(trackIndex, false);
            }
        });

        function startAutoSlide() {
            stopAutoSlide();
            if (!document.hidden) {
                slideInterval = setInterval(nextSlide, 4000);
            }
        }

        function stopAutoSlide() {
            if (slideInterval) {
                clearInterval(slideInterval);
                slideInterval = null;
            }
        }

        document.addEventListener('visibilitychange', () => {
            if (document.hidden) stopAutoSlide();
            else startAutoSlide();
        });

        indicators.forEach((indicator, index) => {
            indicator.addEventListener('click', () => {
                goToSlide(index);
                startAutoSlide();
            });
        });

        // Smooth live finger-following swipe on mobile (infinite both left & right)
        let startX = 0, startY = 0, deltaX = 0, dragging = false, axisLock = null;

        carousel.addEventListener('touchstart', (e) => {
            if (e.touches.length !== 1) return;
            stopAutoSlide();
            // If user starts a new swipe right as a clone wrap was finishing, snap cleanly first
            if (trackIndex === count + 1) { trackIndex = 1; setTrackPosition(trackIndex, false); }
            else if (trackIndex === 0) { trackIndex = count; setTrackPosition(trackIndex, false); }
            isTransitioning = false;
            startX = e.touches[0].clientX;
            startY = e.touches[0].clientY;
            deltaX = 0;
            dragging = true;
            axisLock = null;
            carousel.style.transition = 'none';
        }, { passive: true });

        carousel.addEventListener('touchmove', (e) => {
            if (!dragging || !e.touches.length) return;
            const dx = e.touches[0].clientX - startX;
            const dy = e.touches[0].clientY - startY;
            if (!axisLock && (Math.abs(dx) > 6 || Math.abs(dy) > 6)) {
                axisLock = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
            }
            if (axisLock === 'y') {
                dragging = false;
                setTrackPosition(trackIndex, true);
                return;
            }
            if (axisLock === 'x') {
                if (e.cancelable) e.preventDefault();
                deltaX = dx;
                const width = carousel.offsetWidth || window.innerWidth || 1;
                const pct = (dx / width) * 100;
                carousel.style.transform = `translate3d(calc(-${trackIndex * 100}% + ${pct}%), 0, 0)`;
            }
        }, { passive: false });

        function endTouchSwipe() {
            if (!dragging) return;
            dragging = false;
            if (axisLock === 'x' && Math.abs(deltaX) > 45) {
                if (deltaX < 0) nextSlide();
                else prevSlide();
            } else {
                setTrackPosition(trackIndex, true);
            }
            startAutoSlide();
        }

        carousel.addEventListener('touchend', endTouchSwipe, { passive: true });
        carousel.addEventListener('touchcancel', endTouchSwipe, { passive: true });

        // Also support smooth mouse drag on desktop
        let mouseDragging = false, mouseStartX = 0, mouseDeltaX = 0;
        carousel.addEventListener('mousedown', (e) => {
            if (e.button !== 0) return;
            stopAutoSlide();
            if (trackIndex === count + 1) { trackIndex = 1; setTrackPosition(trackIndex, false); }
            else if (trackIndex === 0) { trackIndex = count; setTrackPosition(trackIndex, false); }
            isTransitioning = false;
            mouseDragging = true;
            mouseStartX = e.clientX;
            mouseDeltaX = 0;
            carousel.style.transition = 'none';
        });
        window.addEventListener('mousemove', (e) => {
            if (!mouseDragging) return;
            mouseDeltaX = e.clientX - mouseStartX;
            const width = carousel.offsetWidth || window.innerWidth || 1;
            const pct = (mouseDeltaX / width) * 100;
            carousel.style.transform = `translate3d(calc(-${trackIndex * 100}% + ${pct}%), 0, 0)`;
        });
        window.addEventListener('mouseup', () => {
            if (!mouseDragging) return;
            mouseDragging = false;
            if (Math.abs(mouseDeltaX) > 45) {
                if (mouseDeltaX < 0) nextSlide();
                else prevSlide();
            } else {
                setTrackPosition(trackIndex, true);
            }
            startAutoSlide();
        });

        // Pause auto-slide on desktop hover
        carousel.addEventListener('mouseenter', stopAutoSlide);
        carousel.addEventListener('mouseleave', startAutoSlide);

        // Initialize on Real Slide 1 with zero jump
        setTrackPosition(trackIndex, false);
        updateIndicators(0);
        startAutoSlide();
    }

    // Global variable to hold book data fetched from Google Sheets.
    let books = [];
    
    // Subcategory translations
    const subcategoryTranslations = {
        "all": { "English": "All", "Bengali": "সমস্ত" },
        "Fiction": { "English": "Fiction", "Bengali": "উপন্যাস" },
        "Non-Fiction": { "English": "Non-Fiction", "Bengali": "নন-ফিকশন" },
        "Science": { "English": "Science", "Bengali": "বিজ্ঞান" },
        "Technology": { "English": "Technology", "Bengali": "প্রযুক্তি" },
        "Biography": { "English": "Biography", "Bengali": "জীবনী" },
        "Historical": { "English": "Historical", "Bengali": "ইতিহাসভিত্তিক" },
        "Science Fiction": { "English": "Science Fiction", "Bengali": "বিজ্ঞান কল্পকাহিনি" },
        "Mystery": { "English": "Mystery", "Bengali": "রহস্যকাহিনি" },
        "Adventure": { "English": "Adventure", "Bengali": "অ্যাডভেঞ্চার কাহিনি" },
        "Horror": { "English": "Horror", "Bengali": "ভৌতিক সাহিত্য" },
        "Religious": { "English": "Religious", "Bengali": "ধর্মীয় সাহিত্য" },
        "Children’s Literature": { "English": "Children's Literature", "Bengali": "শিশু সাহিত্য" },
        "Fairy Tale": { "English": "Fairy Tale", "Bengali": "রূপকথা" },
        "Philosophy": { "English": "Philosophy", "Bengali": "দর্শন সাহিত্য" },
        "Technical / Educational": { "English": "Technical / Educational", "Bengali": "প্রযুক্তি বিষয়ক বই" },
        "Political": { "English": "Political", "Bengali": "রাজনৈতিক সাহিত্য" },
        "Romance": { "English": "Romance", "Bengali": "ভালবাসার কাহিনি" },
        "Thriller": { "English": "Thriller", "Bengali": "অপরাধ কাহিনি" },
        "Motivational": { "English": "Motivational", "Bengali": "প্রেরণামূলক সাহিত্য" },
        "Poetry": { "English": "Poetry", "Bengali": "কবিতা" },
        "Short Story": { "English": "Short Story", "Bengali": "গল্প" },
        "Drama / Play": { "English": "Drama / Play", "Bengali": "নাটক" },
        "Autobiography": { "English": "Autobiography", "Bengali": "আত্মজীবনী" },
        "Travel Writing": { "English": "Travel Writing", "Bengali": "ভ্রমণকাহিনি" }
    };
    
    // **IMPORTANT**: PASTE YOUR NEW WEB APP URL HERE
    const GOOGLE_SHEET_URL = 'https://script.google.com/macros/s/AKfycbytkKNosSa4ntwBl7RqFn0JtxK4Gy8EkoiWTgaSgjl_OcMoB-25C4qmTsWCbx46oRn-XQ/exec';
    
    // FIXED: Using the functional Apps Script URL from authors.html for comments
    const COMMENT_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbytkKNosSa4ntwBl7RqFn0JtxK4Gy8EkoiWTgaSgjl_OcMoB-25C4qmTsWCbx46oRn-XQ/exec';


    // --- START: CACHING & FETCHING LOGIC ---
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

    // 👇 ADD THIS MISSING FUNCTION HERE 👇
    function normalizeBookRecord(book) {
        // The sheet columns are "Book ID", "Book Title", "New Price", "Old Price", "Image", "Publishers", "Condition", "ISBN" ...
        // They are translated here into the names this page uses (id, title, price, originalPrice, frontImg, publication, condition, isbn).
        const num = v => { const digits = String(v == null ? '' : v).replace(/[\u09e6-\u09ef]/g, d => String(d.charCodeAt(0) - 0x09e6)).replace(/[\u0966-\u096f]/g, d => String(d.charCodeAt(0) - 0x0966)); const n = parseFloat(digits.replace(/[^0-9.]/g, '')); return Number.isFinite(n) ? n : 0; };
        const has = v => v !== undefined && v !== null && v !== '';
        const condition = String(book.condition || book.Condition || '').trim();
        const isOld = /old|used|second|পুরাতন|পুরনো|ব্যবহৃত|সেকেন্ড\s*হ্যান্ড/i.test(condition);
        const newPrice = num(book['New Price']);
        const oldPrice = num(book['Old Price']);
        // price shown = Old Price for an Old book, New Price for a New book (the other one if that is empty)
        const price = has(book.price) ? num(book.price) : (isOld ? (oldPrice || newPrice) : (newPrice || oldPrice));
        // M.R.P. (crossed-out) = the New Price of an Old book, when it is higher than the used price
        const originalPrice = has(book.originalPrice) ? num(book.originalPrice) : (Math.max(newPrice, oldPrice) > price ? Math.max(newPrice, oldPrice) : 0);
        return {
            ...book,
            id: has(book.id) ? book.id : (book['Book ID'] || ''),
            title: normalizeBookText(book.title || book.Title || book['Book Title']),
            author: normalizeBookText(book.author || book.Author),
            publication: normalizeBookText(book.publication || book.Publication || book.publisher || book.Publisher || book.Publishers),
            category: normalizeBookText(book.category || book.Category),
            language: normalizeBookText(book.language || book.Language),
            status: normalizeBookText(book.status || book.Status || book['Book Status'] || book['book status']),
            tags: normalizeBookText(book.tags || book.Tags || book.tag || book.Tag),
            addedAt: normalizeBookText(book.addedAt || book['Added At'] || book.addedDate || book['Added Date'] || book.date || book.Date || book.timestamp || book.Timestamp),
            description: normalizeBookText(book.description || book.Description),
            condition: condition,
            isbn: book.isbn || book.ISBN || '',
            shopName: normalizeBookText(book.shopName || book.ShopName || book['Shop Name'] || book.businessName || book.BusinessName || book['Business Name'] || book['Business / shop name'] || book['Shop / Store Name'] || ''),
            sellerName: normalizeBookText(book.sellerName || book.SellerName || book['Seller Name'] || book.Seller || ''),
            sellerPhone: String(book.sellerPhone || book.SellerPhone || book['Seller Phone'] || book['Seller WhatsApp'] || book.Phone || book.phone || book.WhatsApp || '').replace(/\D/g, ''),
            price: price,
            originalPrice: originalPrice,
            frontImg: book.frontImg || book['Front Img'] || book.img || book.Image || 'bookimg.jpeg'
        };
    }
    // 👆 ------------------------------- 👆

    function getAddedTime(book) {
        const rawDate = book.addedAt || book.date || book.Date || book.timestamp || book.Timestamp || book.createdAt || book['Created At'];
        const parsed = Date.parse(rawDate);
        if (Number.isFinite(parsed)) return parsed;
        // Fall back to the book's row position in the sheet, so a newly added
        // row (appended at the bottom) always counts as "most recent" even
        // when the sheet has no date column and the ID isn't purely numeric.
        if (Number.isFinite(book._rowIndex)) return book._rowIndex;
        const numericId = parseInt(book.id, 10);
        return Number.isFinite(numericId) ? numericId : 0;
    }

    async function refreshBooksFromSheet(hasCachedBooks) {
        let booksArray = [];
        if (typeof fetchBooksPageFast === 'function') {
            const [pageRes, catFacets] = await Promise.all([
                fetchBooksPageFast({ page: 1, pageSize: 40 }),
                (window.ReadoraCatalog && typeof ReadoraCatalog.fetchFacetList === 'function')
                    ? ReadoraCatalog.fetchFacetList('category', 'Category').catch(() => [])
                    : Promise.resolve([])
            ]);
            booksArray = (pageRes && Array.isArray(pageRes.books)) ? pageRes.books : [];
            window.__readoraTotalServerBooks = Number(pageRes && pageRes.total || booksArray.length);
            if (Array.isArray(catFacets) && catFacets.length) {
                window.__readoraCategoryFacets = catFacets;
            }
            window.__homeServerSliceState = window.__homeServerSliceState || {};
            if (!window.__homeServerSliceState['all|all|all']) {
                window.__homeServerSliceState['all|all|all'] = {
                    nextPage: 2,
                    exhausted: booksArray.length < 40,
                    loading: false
                };
            }
            if (!hasCachedBooks && booksArray.length) {
                books = booksArray.map((book, index) => ({ ...normalizeBookRecord(book), _rowIndex: index }));
            }
        } else {
            const booksUrl = `${GOOGLE_SHEET_URL}?action=getStoreBooks&type=all`;
            const response = await fetch(booksUrl, { cache: 'no-store' });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const data = await response.json();
            booksArray = Array.isArray(data) ? data : (data.books || []);
        }
        const isModalOpenNow = document.getElementById('book-details-modal')?.style.display === 'block';
        if (hasCachedBooks && books.length && (isModalOpenNow || homePageIndex > 0) && window.ReadoraCatalog) {
            const incomingNorm = booksArray.map((book, index) => ({ ...normalizeBookRecord(book), _rowIndex: index }));
            books = ReadoraCatalog.mergeBooksDedupe(incomingNorm, books, normalizeBookRecord);
        } else {
            books = booksArray.map((book, index) => ({ ...normalizeBookRecord(book), _rowIndex: index }));
        }
        // Keep the catalog cache used by payment.html in sync with this page.
        // The cart stores IDs only, so updated details are picked up from this list.
        const cartPageBooks = books.map(({ _rowIndex, ...book }) => book);
        if (window.ReadoraStorage) {
            await ReadoraStorage.set('readoraBooksV2', cartPageBooks);
            await ReadoraStorage.set('readoraBooksVersionV2', '7');
            localStorage.setItem('readoraBooksTimeV2', String(Date.now()));
        } else {
            localStorage.setItem('readoraBooksV2', JSON.stringify(cartPageBooks));
            localStorage.setItem('readoraBooksVersionV2', '7');
            localStorage.setItem('readoraBooksTimeV2', String(Date.now()));
        }
        return books;
    }

    async function fetchBooksAndInitialize() {
        const grid = document.getElementById('category-books');
        let hasCachedBooks = false;
        try {
            let cached = window.ReadoraStorage ? await ReadoraStorage.get('readoraBooksV2') : null;
            if (!Array.isArray(cached) || !cached.length) {
                cached = JSON.parse(localStorage.getItem('readoraBooksV2') || '[]');
            }
            if (Array.isArray(cached) && cached.length) {
                books = cached.map((book, index) => ({ ...normalizeBookRecord(book), _rowIndex: index }));
                hasCachedBooks = true;
                init();
                applyInitialUrlStateOnce();
            }
        } catch (cacheError) {
            console.warn('Could not load the saved book catalog:', cacheError);
        }

        if (grid && !hasCachedBooks) {
            grid.innerHTML = '<div class="no-books"><div class="loader"><div class="inner"><div class="left"></div><div class="middle"></div><div class="right"></div></div><ul><li></li><li></li><li></li><li></li><li></li><li></li><li></li><li></li><li></li><li></li><li></li><li></li><li></li><li></li><li></li><li></li><li></li><li></li></ul></div></div>';
        }

        const lastCacheTs = Number(localStorage.getItem('readoraBooksTimeV2') || 0);
        const cacheFresh = hasCachedBooks && lastCacheTs > 0 && (Date.now() - lastCacheTs < 2 * 60 * 1000);
        if (cacheFresh) return;

        const refresh = refreshBooksFromSheet(hasCachedBooks).then(() => {
            if (books.length > 0) {
                const modalOpen = document.getElementById('book-details-modal')?.style.display === 'block';
                if (hasCachedBooks && modalOpen) {
                    renderDynamicSubcategories();
                } else {
                    init();
                    applyInitialUrlStateOnce();
                }
            }
        }).catch(error => {
            console.error('Failed to fetch books:', error);
            if (grid && !hasCachedBooks && !books.length) {
                grid.innerHTML = `<div class="no-books">Error loading books. Please check connection.</div>`;
            }
        });

        // Cached books are already visible; don't hold page startup open for the API.
        if (!hasCachedBooks) await refresh;
        else refresh.catch(() => {});
    }
    // --- END: CACHING & FETCHING LOGIC ---

    function applyInitialUrlStateOnce() {
        if (applyInitialUrlStateOnce.done) return;
        applyInitialUrlStateOnce.done = true;
        applyInitialUrlState();
    }

    let exerciseCopies = [];
    
    // Make exerciseCopies globally accessible for swipe handler
    window.exerciseCopies = exerciseCopies;

    // DOM Elements
    const searchInput = document.getElementById('search-input');
    const searchButton = document.getElementById('search-inline-btn');
    const searchFilterOptions = document.getElementById('search-filter-options');
    const categoryButtons = document.querySelectorAll('.category-btn');
    let subcategoryButtons = document.querySelectorAll('.subcategory-btn');
    const subcategoriesNav = document.getElementById('subcategories-nav');
    const languageNav = document.getElementById('language-nav');
    const categoryBooksGrid = document.getElementById('category-books');
    const searchResultsGrid = document.getElementById('search-results');
    const bookDetailsModal = document.getElementById('book-details-modal');
    const bookDetailsContent = document.getElementById('book-details-content');
    const closeModalBtns = document.querySelectorAll('.close-modal');
    const navLinks = document.querySelectorAll('.nav-link');
    const menuToggle = document.getElementById('menu-toggle');
    const mainNav = document.getElementById('main-nav');
    const seeMoreContainer = document.getElementById('see-more-container');

    // Cart Elements
    const cartIcon = document.getElementById('cart-icon');
    const cartBadge = document.getElementById('cart-badge');

    // Custom Alert Modal Elements
    const customAlertModal = document.getElementById('custom-alert-modal');
    const customAlertMessage = document.getElementById('custom-alert-message');
    const closeAlertBtn = document.querySelector('.close-alert-btn');

    function readCartFromStorage() {
        const cartKey = window.ReadoraConfig ? ReadoraConfig.storage.cart : 'readoraCart';
        try {
            const stored = JSON.parse(localStorage.getItem(cartKey)) || [];
            return stored
                .map(item => ({
                    ...(item && typeof item === 'object' ? item : {}),
                    id: item && item.id != null ? String(item.id) : '',
                    quantity: window.SecurityUtils ? SecurityUtils.validateQuantity(item.quantity || 1) : parseInt(item.quantity || '1', 10)
                }))
                .filter(item => item.id && item.quantity);
        } catch (error) {
            console.warn('Could not read cart storage:', error);
            return [];
        }
    }

    // App State
    let cart = readCartFromStorage();
    let selectedCategory = 'all'; // English name from data-category
    let selectedType = 'all';
    let selectedAge = 'new'; // Default to New Book listings
    let selectedLanguage = 'Bengali'; // 'all', 'Bengali', 'English' - default to Bengali
    let selectedSearchField = 'all';

    // Pagination state
    const BOOKS_PER_PAGE = 8;
    let homePageIndex = 0;
    let homeShowPager = false;
    let latestHomeFilteredBooks = [];

    function getBookLoaderMarkup() {
        return '<div class="no-books"><div class="loader"><div class="inner"><div class="left"></div><div class="middle"></div><div class="right"></div></div><ul><li></li><li></li><li></li><li></li><li></li><li></li><li></li><li></li><li></li><li></li><li></li><li></li><li></li><li></li><li></li><li></li><li></li><li></li></ul></div></div>';
    }

    function showSearchLoader() {
        if (!searchResultsGrid) return;
        searchResultsGrid.innerHTML = `<div class="no-books search-loading">${getBookLoaderMarkup()}<p class="search-loading-text">Loading books...</p></div>`;
    }
    
    // Function to update subcategory labels based on language
    function updateSubcategoryLabels(language) {
        const langKey = (language === 'Bengali') ? 'Bengali' : 'English';
        subcategoryButtons = document.querySelectorAll('.subcategory-btn');
        subcategoryButtons.forEach(button => {
            const categoryKey = button.getAttribute('data-category');
            if (categoryKey === 'all') {
                button.textContent = 'All';
            } else if (subcategoryTranslations[categoryKey] && subcategoryTranslations[categoryKey][langKey]) {
                button.textContent = subcategoryTranslations[categoryKey][langKey];
            } else {
                button.textContent = button.dataset[langKey.toLowerCase()] || categoryKey;
            }
        });
    }

    function isBookBengaliCheck(book) {
        const bookLangLower = (book.language || '').toLowerCase();
        const bookPubLower = (book.publication || '').toLowerCase();
        return bookLangLower.includes('bengali') || bookLangLower.includes('বাংলা') ||
               bookPubLower.includes('ananda') || bookPubLower.includes('dey') || bookPubLower.includes('বাংলা') ||
               /[\u0980-\u09FF]/.test(book.title || '') || /[\u0980-\u09FF]/.test(book.author || '') ||
               (book.category && (book.category === "উপন্যাস" || book.category === "কবিতা" || book.category === "গল্প"));
    }

    function matchesBaseBookFilters(book) {
        const typeMatch = selectedType === 'all' ||
                          (book.condition && (book.condition.toLowerCase() === selectedType || book.condition.toLowerCase() === 'both'));
        if (!typeMatch) return false;

        const bookLangLower = (book.language || '').toLowerCase();
        const isBookBengali = isBookBengaliCheck(book);
        let languageMatch = true;
        if (selectedLanguage !== 'all') {
            if (selectedLanguage === 'Bengali') {
                languageMatch = isBookBengali;
            } else if (selectedLanguage === 'English') {
                languageMatch = !isBookBengali || bookLangLower.includes('english');
            } else {
                languageMatch = bookLangLower.includes(selectedLanguage.toLowerCase());
            }
        }
        if (!languageMatch) return false;

        if (!matchesAgeFilter(book, selectedAge)) return false;
        return true;
    }

    function renderDynamicSubcategories() {
        const subcategoriesNav = document.getElementById('subcategories-nav');
        if (!subcategoriesNav) return;

        const langKey = (selectedLanguage === 'Bengali') ? 'Bengali' : 'English';
        const facetKey = `${selectedLanguage}|${selectedAge}`;
        const cachedFacetList = window.__readoraCatFacetCache && window.__readoraCatFacetCache[facetKey];

        // Fetch language + condition filtered categories from Supabase RPC if not cached yet
        if (!cachedFacetList && typeof fetchCategoryFacetsFast === 'function') {
            window.__readoraCatFacetFetching = window.__readoraCatFacetFetching || {};
            if (!window.__readoraCatFacetFetching[facetKey]) {
                window.__readoraCatFacetFetching[facetKey] = true;
                fetchCategoryFacetsFast(selectedLanguage, selectedAge)
                    .then(() => { renderDynamicSubcategories(); })
                    .catch(() => {})
                    .finally(() => { delete window.__readoraCatFacetFetching[facetKey]; });
            }
        }

        // 1. Filter loaded books using the exact same active filters (type, language, New/Old age)
        const availableBooks = books.filter(book => matchesBaseBookFilters(book));
        const localCatNames = availableBooks.map(book => String(book.category || '').trim()).filter(Boolean);
        const serverCatNames = Array.isArray(cachedFacetList)
            ? cachedFacetList.map(c => String(c.name || '').trim()).filter(Boolean)
            : [];
        const globalCatNames = (!serverCatNames.length && Array.isArray(window.__readoraCategoryFacets))
            ? window.__readoraCategoryFacets.map(c => String((c && c.name) || c || '').trim()).filter(Boolean)
            : [];

        // Trust language+condition server facets first, then global category facets + local filtered books
        const rawPool = serverCatNames.length
            ? [...serverCatNames, ...localCatNames]
            : [...globalCatNames, ...localCatNames];

        // Filter out wrong-script categories when a single language is selected
        const hasBengaliScript = (s) => /[ঀ-৿]/.test(s);
        const localSetLower = new Set(localCatNames.map(c => c.toLowerCase()));

        const seenRaw = new Set();
        const seenLabel = new Set();
        const dynamicCategories = rawPool
            .filter(Boolean)
            .filter(category => {
                if (selectedLanguage === 'Bengali' && !hasBengaliScript(category) && !localSetLower.has(category.toLowerCase())) {
                    return false;
                }
                if (selectedLanguage === 'English' && hasBengaliScript(category) && !localSetLower.has(category.toLowerCase())) {
                    return false;
                }
                const rawKey = category.toLowerCase();
                if (seenRaw.has(rawKey)) return false;
                const displayLabel = (subcategoryTranslations[category] && subcategoryTranslations[category][langKey])
                    ? subcategoryTranslations[category][langKey]
                    : category;
                const labelKey = displayLabel.trim().toLowerCase();
                if (seenLabel.has(labelKey)) return false;
                seenRaw.add(rawKey);
                seenLabel.add(labelKey);
                return true;
            })
            .sort((a, b) => a.localeCompare(b, ['bn', 'en']));

        // Reset selectedCategory to 'all' if it no longer has available books under current filters
        if (selectedCategory !== 'all') {
            const hasSelected = dynamicCategories.some(cat => {
                if (cat.toLowerCase() === selectedCategory.trim().toLowerCase()) return true;
                const bn = subcategoryTranslations[selectedCategory]?.Bengali;
                return bn && cat === bn.trim();
            });
            if (!hasSelected) selectedCategory = 'all';
        }

        // 3. Render only unique categories with available books for the active language + condition
        subcategoriesNav.innerHTML = '<button class="subcategory-btn active" data-category="all">All</button>';
        dynamicCategories.forEach(category => {
            const button = document.createElement('button');
            button.className = 'subcategory-btn';
            button.dataset.category = category;
            button.textContent = category;
            subcategoriesNav.appendChild(button);
        });

        subcategoryButtons = document.querySelectorAll('.subcategory-btn');
        updateSubcategoryLabels(selectedLanguage);
        syncCategoryFilterHighlights();
    }

    function matchesAgeFilter(book, ageFilter) {
        if (ageFilter === 'all') return true;
        const condition = String(book.condition || book.Condition || book['Book Condition'] || book.bookCondition || '').trim();
        const isOld = /old|used|second|পুরাতন|পুরনো|পুরানো|পুরোনো|ব্যবহৃত|সেকেন্ড\s*হ্যান্ড/i.test(condition);
        const isBoth = /both|new\s*and\s*old|new\/old|উভয়|উভয়/i.test(condition);
        if (isBoth) return true;
        return ageFilter === 'old' ? isOld : !isOld;
    }

    function syncCategoryFilterHighlights() {
        categoryButtons.forEach(button => button.classList.toggle('active', button.dataset.type === selectedType));
        document.querySelectorAll('#age-nav .language-btn').forEach(button => button.classList.toggle('active', button.dataset.age === selectedAge));
        document.querySelectorAll('#language-nav .language-btn').forEach(button => button.classList.toggle('active', button.dataset.language === selectedLanguage));
        document.querySelectorAll('.subcategory-btn').forEach(button => button.classList.toggle('active', button.dataset.category === selectedCategory));
    }

    function saveIndexFilterState() {
        try {
            sessionStorage.setItem('readora_index_filters', JSON.stringify({
                selectedType,
                selectedAge,
                selectedLanguage,
                selectedCategory,
                homePageIndex,
                homeShowPager
            }));
        } catch (_) {}
    }

    function restoreIndexFilterState() {
        try {
            const raw = sessionStorage.getItem('readora_index_filters');
            if (!raw) return;
            const s = JSON.parse(raw);
            if (s.selectedType) selectedType = s.selectedType;
            if (s.selectedAge) selectedAge = s.selectedAge;
            if (s.selectedLanguage) selectedLanguage = s.selectedLanguage;
            if (s.selectedCategory) selectedCategory = s.selectedCategory;
            if (typeof s.homePageIndex === 'number') homePageIndex = s.homePageIndex;
            if (typeof s.homeShowPager === 'boolean') homeShowPager = s.homeShowPager;
        } catch (_) {}
    }

    function init() {
        restoreIndexFilterState();
        const separator1 = document.getElementById('separator-1');
        const separator2 = document.getElementById('separator-2');
        const separatorAge = document.getElementById('separator-age');
        const showSubcats = selectedType !== 'exercise';
        if (subcategoriesNav) subcategoriesNav.style.display = showSubcats ? 'flex' : 'none';
        if (languageNav) languageNav.style.display = showSubcats ? 'flex' : 'none';
        const ageNavEl = document.getElementById('age-nav');
        if (ageNavEl) ageNavEl.style.display = showSubcats ? 'flex' : 'none';
        if (separator1) separator1.style.display = showSubcats ? 'block' : 'none';
        if (separator2) separator2.style.display = showSubcats ? 'block' : 'none';
        if (separatorAge) separatorAge.style.display = showSubcats ? 'block' : 'none';
        renderDynamicSubcategories();
        updateSubcategoryLabels(selectedLanguage);
        syncCategoryFilterHighlights();
        displayBooksByCategory();
        setupEventListeners();
        updateCartBadge();
    }

    function updateStars(rating) {
        const stars = document.querySelectorAll('.star-rating .fa-star');
        stars.forEach(star => star.classList.toggle('selected', star.dataset.value <= rating));
    }

    function setupEventListeners() {
        if (setupEventListeners.bound) return;
        setupEventListeners.bound = true;

        searchButton?.addEventListener('mousedown', (e) => {
            e.preventDefault();
        });
        searchButton?.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const suggestBox = document.getElementById('search-suggest-box');
            if (suggestBox) suggestBox.style.display = 'none';
            document.body.classList.remove('search-suggestions-open');
            if (searchInput && searchInput.value.trim()) {
                performSearch(searchInput.value);
            } else {
                searchInput?.focus();
            }
        });
        searchInput?.addEventListener('keypress', (e) => { if (e.key === 'Enter') performSearch(searchInput.value); });
        searchFilterOptions?.querySelectorAll('.search-filter-btn').forEach(button => {
            button.addEventListener('click', () => {
                selectedSearchField = button.dataset.searchField;
                searchFilterOptions.querySelectorAll('.search-filter-btn').forEach(btn => btn.classList.remove('active'));
                button.classList.add('active');
                if (searchInput.value.trim()) performSearch(searchInput.value);
            });
        });

        const clearSearchBtn = document.getElementById('clear-search-btn');
        if (clearSearchBtn) {
            clearSearchBtn.style.display = (searchInput && searchInput.value.length > 0) ? 'flex' : 'none';
        }
        
        clearSearchBtn?.addEventListener('click', () => {
            searchInput.value = '';
            clearSearchBtn.style.display = 'none';
            searchResultsGrid.innerHTML = '';
            window.history.pushState({}, '', window.location.pathname || 'index.html');
            const searchRelatedSection = document.getElementById('search-related-section');
            if (searchRelatedSection) searchRelatedSection.style.display = 'none';
            if (searchFilterOptions) {
                searchFilterOptions.style.display = 'none';
                searchFilterOptions.querySelectorAll('.search-filter-btn').forEach(btn => btn.classList.remove('active'));
            }
            selectedSearchField = 'all';
            window.__readoraActiveListContext = { mode: 'category', category: selectedCategory };
            if (Array.isArray(latestHomeFilteredBooks) && latestHomeFilteredBooks.length) {
                const pageStart = homePageIndex * BOOKS_PER_PAGE;
                window.currentFilteredBooks = latestHomeFilteredBooks.slice(pageStart, pageStart + BOOKS_PER_PAGE);
            }
            searchInput.focus();
        });
        searchInput?.addEventListener('input', () => {
            selectedSearchField = 'all';
            const hasValue = searchInput.value.length > 0;
            if (clearSearchBtn) clearSearchBtn.style.display = hasValue ? 'flex' : 'none';
            if (!searchInput.value.trim()) {
                window.__readoraSearchSeq = (window.__readoraSearchSeq || 0) + 1;
                window.__readoraSuggestSeq = (window.__readoraSuggestSeq || 0) + 1;
                searchResultsGrid.innerHTML = '';
                if (searchResultsGrid.nextElementSibling && searchResultsGrid.nextElementSibling.classList.contains('show-more-wrapper')) {
                    searchResultsGrid.nextElementSibling.remove();
                }
                const searchRelatedSection = document.getElementById('search-related-section');
                if (searchRelatedSection) searchRelatedSection.style.display = 'none';
                if (searchFilterOptions) searchFilterOptions.style.display = 'none';
                window.__readoraActiveListContext = { mode: 'category', category: selectedCategory };
                if (Array.isArray(latestHomeFilteredBooks) && latestHomeFilteredBooks.length) {
                    const pageStart = homePageIndex * BOOKS_PER_PAGE;
                    window.currentFilteredBooks = latestHomeFilteredBooks.slice(pageStart, pageStart + BOOKS_PER_PAGE);
                }
                window.history.pushState({}, '', window.location.pathname || 'index.html');
            }
        });

        window.addEventListener('popstate', () => {
            applyInitialUrlState();
        });

        categoryButtons.forEach(button => {
            button.addEventListener('click', () => {
                categoryButtons.forEach(btn => btn.classList.remove('active'));
                button.classList.add('active');
                selectedType = button.getAttribute('data-type');
                const separator1 = document.getElementById('separator-1');
                const separator2 = document.getElementById('separator-2');
                const separatorAge = document.getElementById('separator-age');
                const showSubcats = selectedType !== 'exercise';
                if (subcategoriesNav) subcategoriesNav.style.display = showSubcats ? 'flex' : 'none';
                if (languageNav) languageNav.style.display = showSubcats ? 'flex' : 'none';
        const ageNavEl = document.getElementById('age-nav');
        if (ageNavEl) ageNavEl.style.display = showSubcats ? 'flex' : 'none';
                if (separator1) separator1.style.display = showSubcats ? 'block' : 'none';
                if (separator2) separator2.style.display = showSubcats ? 'block' : 'none';
                if (separatorAge) separatorAge.style.display = showSubcats ? 'block' : 'none';
                if (showSubcats) renderDynamicSubcategories();
                syncCategoryFilterHighlights();
                homePageIndex = 0;
                homeShowPager = false;
                displayBooksByCategory();
            });
        });

        document.querySelectorAll('#language-nav .language-btn').forEach(button => {
            button.addEventListener('click', () => {
                // Language is a single-choice filter. Re-clicking the active
                // language keeps its subcategories isolated instead of
                // switching to a mixed Bengali + English category list.
                selectedLanguage = button.dataset.language;
                renderDynamicSubcategories();
                updateSubcategoryLabels(selectedLanguage);
                document.querySelectorAll('.subcategory-btn').forEach(btn => btn.classList.remove('active'));
                document.querySelector('.subcategory-btn[data-category="all"]')?.classList.add('active');
                selectedCategory = 'all';
                syncCategoryFilterHighlights();
                homePageIndex = 0;
                homeShowPager = false;
                displayBooksByCategory();
            });
        });

        // Age filter buttons (New Book / Old Book)
        document.querySelectorAll('#age-nav .language-btn').forEach(button => {
            button.addEventListener('click', () => {
                if (button.dataset.age === selectedAge) {
                    selectedAge = 'all';
                } else {
                    selectedAge = button.getAttribute('data-age');
                }
                renderDynamicSubcategories();
                syncCategoryFilterHighlights();
                homePageIndex = 0;
                homeShowPager = false;
                displayBooksByCategory();
            });
        });

        subcategoriesNav?.addEventListener('click', (event) => {
            const button = event.target.closest('.subcategory-btn');
            if (!button) return;
            selectedCategory = button.getAttribute('data-category');
            syncCategoryFilterHighlights();
            homePageIndex = 0;
            homeShowPager = false;
            displayBooksByCategory();
        });

        closeModalBtns.forEach(btn => btn.addEventListener('click', () => { bookDetailsModal.style.display = 'none'; document.body.style.overflow = ''; }));
        closeAlertBtn?.addEventListener('click', () => { customAlertModal.style.display = 'none'; });

        window.addEventListener('click', (e) => {
            if (e.target === bookDetailsModal) { bookDetailsModal.style.display = 'none'; document.body.style.overflow = ''; }
            if (e.target === document.getElementById('order-confirm-modal')) document.getElementById('order-confirm-modal').style.display = 'none';
            if (e.target === customAlertModal) customAlertModal.style.display = 'none';
        });

        window.addEventListener('scroll', () => {
            highlightNavOnScroll();
        });
        highlightNavOnScroll();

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
            stars.forEach(star => {
                star.addEventListener('click', function() { ratingInput.value = this.dataset.value; updateStars(parseInt(this.dataset.value)); });
                star.addEventListener('mouseover', function() { updateStars(parseInt(this.dataset.value)); });
                star.addEventListener('mouseout', function() { updateStars(parseInt(ratingInput.value || 0)); });
            });
            commentForm.addEventListener('submit', async (e) => {
                e.preventDefault();
                const submitButton = commentForm.querySelector('button[type="submit"]');
                const name = commentForm.elements['name'].value.trim();
                const email = commentForm.elements['email'].value.trim();
                let message = commentForm.elements['message'].value.trim();
                message = message.length ? message.split(/\s+/).slice(0, 20).join(' ') : message;
                const rating = ratingInput.value;
                if (!name || !email || !message || rating === '0') { showCustomAlert('Please fill in all fields and provide a star rating.'); return; }
                
                // Sanitize inputs to prevent formula injection and XSS
                const sanitizedName = window.SecurityUtils ? SecurityUtils.sanitizeForSpreadsheet(name) : name;
                const sanitizedEmail = window.SecurityUtils ? SecurityUtils.sanitizeInput(email, 100) : email;
                const sanitizedMessage = window.SecurityUtils ? SecurityUtils.sanitizeForSpreadsheet(message) : message;
                
                submitButton.textContent = 'Submitting...';
                submitButton.disabled = true;
                try {
                    await fetch(COMMENT_SCRIPT_URL, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: sanitizedName, email: sanitizedEmail, message: sanitizedMessage, rating, timestamp: new Date().toISOString() }) });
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
    }

    function updateSearchUrl(query, options = {}) {
        const trimmedQuery = String(query || '').trim();
        if (!trimmedQuery) return;

        const params = new URLSearchParams(window.location.search);
        params.set('q', trimmedQuery);
        params.delete('book');
        params.delete('b');
        if (selectedSearchField && selectedSearchField !== 'all') {
            params.set('field', selectedSearchField);
        } else {
            params.delete('field');
        }

        const nextUrl = `${window.location.pathname || 'index.html'}?${params.toString()}`;
        if (options.replace) window.history.replaceState({}, '', nextUrl);
        else window.history.pushState({}, '', nextUrl);
    }

    function updateBookUrl(bookId) {
        const params = new URLSearchParams(window.location.search);
        params.delete('book');
        params.set('b', window.ReadoraBookRef ? ReadoraBookRef.encode(bookId) : String(bookId));
        const nextUrl = `${window.location.pathname || 'index.html'}?${params.toString()}`;
        window.history.pushState({}, '', nextUrl);
    }

    function applyInitialUrlState() {
        const urlParams = new URLSearchParams(window.location.search);
        const initialField = urlParams.get('field');
        const initialSearch = urlParams.get('q');
        const _rawB = urlParams.get('b');
        const initialBook = _rawB ? (window.ReadoraBookRef ? ReadoraBookRef.decode(_rawB) : _rawB) : urlParams.get('book');

        if (initialField && ['title', 'author', 'publication'].includes(initialField)) {
            switchFilterTab(initialField);
        }

        if (initialSearch) {
            if (searchInput) {
                searchInput.value = initialSearch;
                searchInput.classList.add('has-value');
            }
            const clearSearchBtn = document.getElementById('clear-search-btn');
            if (clearSearchBtn) clearSearchBtn.style.display = 'flex';
            performSearch(initialSearch, { noScroll: true, replaceUrl: true });
        }

        if (initialBook) {
            requestAnimationFrame(() => showBookDetails(initialBook, { preserveUrl: true }));
        }
    }
        function highlightNavOnScroll() {
        const scrollPosition = window.scrollY + 150;
        let currentSectionId = 'home';
        
        const heroSection = document.querySelector('.hero');
        if (heroSection && scrollPosition < heroSection.offsetHeight) {
            currentSectionId = 'home';
        } else {
            document.querySelectorAll('.section-target').forEach(section => {
                if (scrollPosition >= section.offsetTop) {
                    currentSectionId = section.getAttribute('id');
                }
            });
        }
        
        navLinks.forEach(link => {
            const href = link.getAttribute('href');
            if (!href) return;
            const hashIndex = href.indexOf('#');
            if (hashIndex === -1) return;
            const linkSectionId = href.substring(hashIndex + 1);
            link.classList.toggle('active', linkSectionId === currentSectionId);
        });
    }
    
    function showCustomAlert(message) {
        customAlertMessage.textContent = message;
        customAlertModal.style.display = 'flex';
    }

    function displayBooksByCategory() {
        saveIndexFilterState();
        categoryBooksGrid.innerHTML = '';
        seeMoreContainer.innerHTML = '';

        if (selectedType === 'exercise') {
            window.currentFilteredBooks = exerciseCopies; // <--- TELLS SWIPE HANDLER TO USE THIS LIST
            exerciseCopies.forEach(copy => categoryBooksGrid.appendChild(createExerciseCopyCard(copy)));
            updateAddToCartButtonsUI();
            return;
        }

        const filteredBooks = books.filter(book => {
            if (!matchesBaseBookFilters(book)) return false;
            const isBookBengali = isBookBengaliCheck(book);

            let categoryMatch = true;
            if (selectedCategory !== 'all') {
                if (!book.category) return false;
                const bookCategoryValue = book.category;
                if (bookCategoryValue.trim().toLowerCase() === selectedCategory.trim().toLowerCase()) {
                    categoryMatch = true;
                }
                else if (selectedLanguage === 'Bengali' || (selectedLanguage === 'all' && isBookBengali)) {
                    const expectedBengaliCategory = subcategoryTranslations[selectedCategory]?.Bengali;
                    categoryMatch = expectedBengaliCategory && bookCategoryValue.trim() === expectedBengaliCategory.trim();
                }
                 else if (selectedLanguage === 'English' || (selectedLanguage === 'all' && !isBookBengali)) {
                      categoryMatch = false;
                 }
                 else {
                     categoryMatch = false;
                 }
            }
             if (!categoryMatch) return false;
            return true;
        });

        if (typeof fetchBooksPageFast === 'function' && window.ReadoraCatalog) {
            const filterKey = `${selectedLanguage}|${selectedAge}|${selectedCategory}`;
            window.__homeServerSliceState = window.__homeServerSliceState || {};
            const st = window.__homeServerSliceState[filterKey] || { nextPage: 1, exhausted: false, loading: false };
            window.__homeServerSliceState[filterKey] = st;
            const neededCount = (homePageIndex + 1) * BOOKS_PER_PAGE;
            if (!st.exhausted && !st.loading && filteredBooks.length < neededCount) {
                st.loading = true;
                if (filteredBooks.length === 0) {
                    categoryBooksGrid.innerHTML = '<div class="no-books">Loading books...</div>';
                }
                const serverCat = (selectedCategory && selectedCategory !== 'all')
                    ? ((selectedLanguage === 'Bengali' && subcategoryTranslations[selectedCategory]?.Bengali)
                        ? subcategoryTranslations[selectedCategory].Bengali
                        : selectedCategory)
                    : '';
                st.promise = fetchBooksPageFast({
                    page: st.nextPage,
                    pageSize: 32,
                    language: selectedLanguage !== 'all' ? selectedLanguage : '',
                    condition: selectedAge !== 'all' ? selectedAge : '',
                    category: serverCat
                }).then(res => {
                    const incoming = (res && Array.isArray(res.books)) ? res.books : [];
                    const prevTotal = books.length;
                    if (incoming.length) {
                        books = ReadoraCatalog.mergeBooksDedupe(books, incoming, normalizeBookRecord);
                    }
                    st.nextPage += 1;
                    st.exhausted = !res || !res.hasMore || incoming.length === 0;
                    st.loading = false;
                    st.promise = null;
                    displayBooksByCategory();
                    return books.length > prevTotal;
                }).catch(() => { st.loading = false; st.exhausted = true; st.promise = null; return false; });
                if (filteredBooks.length === 0) return;
            }
        }

        if (filteredBooks.length === 0) {
            categoryBooksGrid.innerHTML = '<div class="no-books">No books found for the selected filters.</div>';
            return;
        }

        filteredBooks.sort((a, b) => {
            const timeDiff = getAddedTime(b) - getAddedTime(a);
            if (timeDiff !== 0) return timeDiff;
            return String(b.id).localeCompare(String(a.id), undefined, { numeric: true });
        });
        
        latestHomeFilteredBooks = filteredBooks;

        const maxPageIndex = Math.max(0, Math.ceil(filteredBooks.length / BOOKS_PER_PAGE) - 1);
        homePageIndex = Math.min(Math.max(homePageIndex, 0), maxPageIndex);
        const pageStart = homePageIndex * BOOKS_PER_PAGE;
        const booksToShow = filteredBooks.slice(pageStart, pageStart + BOOKS_PER_PAGE);
        window.currentFilteredBooks = booksToShow;
        window.__readoraActiveListContext = { mode: 'category', category: selectedCategory };
        booksToShow.forEach(book => categoryBooksGrid.appendChild(createBookCard(book)));

        updateAddToCartButtonsUI();

        if (filteredBooks.length === 0) {
            const emptyMsg = document.createElement('div');
            emptyMsg.className = 'category-end-message';
            emptyMsg.textContent = 'No books available in this category';
            seeMoreContainer.appendChild(emptyMsg);
        } else if (homePageIndex >= maxPageIndex) {
            const endMsg = document.createElement('div');
            endMsg.className = 'category-end-message';
            endMsg.textContent = 'No more books available in this category';
            seeMoreContainer.appendChild(endMsg);
        }

        if (filteredBooks.length > BOOKS_PER_PAGE) {
            const buttonWrap = document.createElement('div');
            buttonWrap.className = 'show-more-wrapper';

            const buildPagerButton = (label, nextIndex, disabled) => {
                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'show-more-btn';
                button.textContent = label;
                button.disabled = disabled;
                button.addEventListener('click', async () => {
                    buttonWrap.querySelectorAll('button').forEach(btn => btn.disabled = true);
                    button.textContent = 'Loading...';
                    // Server-side slice loading is handled automatically by displayBooksByCategory()
                    homePageIndex = nextIndex;
                    homeShowPager = true;
                    renderDynamicSubcategories();
                    displayBooksByCategory();
                    requestAnimationFrame(() => {
                        const firstCard = categoryBooksGrid.querySelector('.book-card') || categoryBooksGrid;
                        if (firstCard) {
                            const header = document.querySelector('header');
                            const headerH = (header ? header.getBoundingClientRect().height : 72) + 14;
                            const y = firstCard.getBoundingClientRect().top + window.pageYOffset - headerH;
                            window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
                        }
                    });
                });
                return button;
            };

            if (!homeShowPager && homePageIndex === 0) {
                if (homePageIndex < maxPageIndex) {
                    buttonWrap.appendChild(buildPagerButton('Show More', 1, false));
                }
            } else {
                buttonWrap.style.display = 'flex';
                buttonWrap.style.justifyContent = 'center';
                buttonWrap.style.alignItems = 'center';
                buttonWrap.style.gap = '12px';

                if (homePageIndex > 0) {
                    buttonWrap.appendChild(buildPagerButton('Previous', homePageIndex - 1, false));
                }
                if (homePageIndex < maxPageIndex) {
                    buttonWrap.appendChild(buildPagerButton('Next', homePageIndex + 1, false));
                }
            }
            if (buttonWrap.children.length > 0) {
                seeMoreContainer.appendChild(buttonWrap);
            }
        }
    }

    const MAX_RAM_BOOKS = 200;
    const SEARCH_CACHE_KEY = 'readora_search_cache_v1';
    const SEARCH_CACHE_TTL_MS = 5 * 60 * 1000;
    const MAX_CACHED_SEARCHES = 10;

    function trimBooksWindowIfNeeded(keepIdsSet) {
        if (!Array.isArray(books) || books.length <= MAX_RAM_BOOKS) return false;
        const keep = keepIdsSet instanceof Set ? keepIdsSet : new Set();
        (window.currentFilteredBooks || []).forEach(b => { if (b && b.id != null) keep.add(String(b.id)); });
        const activeBtn = document.getElementById('details-add-to-cart-btn') || document.getElementById('modal-add-btn');
        if (activeBtn && activeBtn.dataset.id) keep.add(String(activeBtn.dataset.id));

        const pinned = [];
        const trimmable = [];
        books.forEach(b => {
            if (b && b.id != null && keep.has(String(b.id))) pinned.push(b);
            else trimmable.push(b);
        });
        const allowTrimmable = Math.max(0, MAX_RAM_BOOKS - pinned.length);
        const keptTrimmable = trimmable.slice(-allowTrimmable);
        const beforeLen = books.length;
        books = [...keptTrimmable, ...pinned];
        return books.length < beforeLen;
    }

    function readSearchCache(cacheKey) {
        try {
            const raw = sessionStorage.getItem(SEARCH_CACHE_KEY);
            if (!raw) return null;
            const map = JSON.parse(raw);
            const entry = map && map[cacheKey];
            if (!entry || (Date.now() - Number(entry.ts || 0)) > SEARCH_CACHE_TTL_MS) return null;
            return entry;
        } catch (_) { return null; }
    }

    function writeSearchCache(cacheKey, payload) {
        try {
            const raw = sessionStorage.getItem(SEARCH_CACHE_KEY);
            const map = raw ? JSON.parse(raw) : {};
            const now = Date.now();
            Object.keys(map).forEach(k => {
                if (!map[k] || (now - Number(map[k].ts || 0)) > SEARCH_CACHE_TTL_MS) delete map[k];
            });
            map[cacheKey] = {
                ts: now,
                books: Array.isArray(payload.books) ? payload.books.slice(0, 24) : [],
                hasMore: Boolean(payload.hasMore)
            };
            const keys = Object.keys(map).sort((a, b) => (map[b].ts || 0) - (map[a].ts || 0));
            if (keys.length > MAX_CACHED_SEARCHES) {
                keys.slice(MAX_CACHED_SEARCHES).forEach(k => delete map[k]);
            }
            sessionStorage.setItem(SEARCH_CACHE_KEY, JSON.stringify(map));
        } catch (_) {}
    }

    function fetchNextHomeSliceForSwipe(pinBookId) {
        if (typeof fetchBooksPageFast !== 'function' || !window.ReadoraCatalog) return Promise.resolve(false);
        const filterKey = `${selectedLanguage}|${selectedAge}|${selectedCategory}`;
        window.__homeServerSliceState = window.__homeServerSliceState || {};
        const st = window.__homeServerSliceState[filterKey] || { nextPage: 1, exhausted: false, loading: false };
        window.__homeServerSliceState[filterKey] = st;
        if (st.exhausted) return Promise.resolve(false);
        if (st.promise) return st.promise;
        st.loading = true;
        const serverCat = (selectedCategory && selectedCategory !== 'all')
            ? ((selectedLanguage === 'Bengali' && subcategoryTranslations[selectedCategory]?.Bengali)
                ? subcategoryTranslations[selectedCategory].Bengali
                : selectedCategory)
            : '';
        const pullNext = async () => {
            let addedNew = false;
            let safety = 0;
            while (!st.exhausted && safety < 6) {
                safety += 1;
                const res = await fetchBooksPageFast({
                    page: st.nextPage,
                    pageSize: 32,
                    language: selectedLanguage !== 'all' ? selectedLanguage : '',
                    condition: selectedAge !== 'all' ? selectedAge : '',
                    category: serverCat
                });
                const incoming = (res && Array.isArray(res.books)) ? res.books : [];
                const prevIds = new Set(books.map(b => String(b.id)));
                const hasTrulyNew = incoming.some(b => b && b.id != null && !prevIds.has(String(b.id)));
                if (incoming.length) {
                    const keepSet = new Set(incoming.map(b => String(b.id)));
                    if (pinBookId != null && pinBookId !== '') keepSet.add(String(pinBookId));
                    (latestHomeFilteredBooks || []).slice(-32).forEach(b => { if (b && b.id != null) keepSet.add(String(b.id)); });
                    books = ReadoraCatalog.mergeBooksDedupe(books, incoming, normalizeBookRecord);
                    if (trimBooksWindowIfNeeded(keepSet)) {
                        st.evictedBefore = true;
                    }
                }
                st.nextPage += 1;
                st.exhausted = !res || !res.hasMore || incoming.length === 0;
                if (hasTrulyNew) {
                    addedNew = true;
                    break;
                }
            }
            return addedNew;
        };
        st.promise = pullNext().then(addedNew => {
            st.loading = false;
            st.promise = null;
            return addedNew;
        }).catch(() => {
            st.loading = false;
            st.exhausted = true;
            st.promise = null;
            return false;
        });
        return st.promise;
    }

    window.ReadoraPaging = {
        prefetchMobileSwipeIfNeeded(currentId) {
            if (window.innerWidth > 768) return;
            if (window.__readoraActiveListContext && window.__readoraActiveListContext.mode === 'search') return;
            if (!latestHomeFilteredBooks.length) return;
            const globalIdx = latestHomeFilteredBooks.findIndex(b => String(b.id) === String(currentId));
            if (globalIdx === -1) return;
            const remaining = latestHomeFilteredBooks.length - 1 - globalIdx;
            if (remaining <= 8) {
                fetchNextHomeSliceForSwipe(currentId).then(added => {
                    if (!added) return;
                    const activeId = String(currentId || '');
                    displayBooksByCategory();
                    const updatedIdx = latestHomeFilteredBooks.findIndex(b => String(b.id) === activeId);
                    if (updatedIdx >= 0) {
                        const anchorPage = Math.floor(updatedIdx / BOOKS_PER_PAGE);
                        if (anchorPage !== homePageIndex) {
                            homePageIndex = anchorPage;
                            displayBooksByCategory();
                        }
                    }
                });
            }
        },
        shiftMobilePageForSwipe(direction, currentId) {
            if (window.innerWidth > 768) return '';
            if (window.__readoraActiveListContext && window.__readoraActiveListContext.mode === 'search') {
                const searchIds = (window.currentFilteredBooks || []).map(book => String(book.id));
                if (searchIds.includes(String(currentId))) return '';
            }
            if (!latestHomeFilteredBooks.length) {
                if (direction > 0) {
                    return fetchNextHomeSliceForSwipe(currentId).then(added => {
                        if (!added) return '';
                        displayBooksByCategory();
                        return String((latestHomeFilteredBooks[0] && latestHomeFilteredBooks[0].id) || '');
                    });
                }
                return '';
            }
            const globalIdx = latestHomeFilteredBooks.findIndex(b => String(b.id) === String(currentId));
            const pageIds = window.currentFilteredBooks.map(book => String(book.id));
            const currentIndex = pageIds.indexOf(String(currentId));
            const maxPageIndex = Math.max(0, Math.ceil(latestHomeFilteredBooks.length / BOOKS_PER_PAGE) - 1);
            const isLastVisibleBook = currentIndex !== -1 && currentIndex === pageIds.length - 1;
            const isFirstVisibleBook = currentIndex === 0;

            if (direction > 0 && globalIdx === -1) {
                const targetIdx = Math.min(latestHomeFilteredBooks.length - 1, (homePageIndex + 1) * BOOKS_PER_PAGE);
                const fallbackBook = latestHomeFilteredBooks[targetIdx];
                if (fallbackBook && fallbackBook.id) {
                    homePageIndex = Math.floor(targetIdx / BOOKS_PER_PAGE);
                    homeShowPager = true;
                    displayBooksByCategory();
                    return String(fallbackBook.id);
                }
            }

            if (direction > 0 && globalIdx >= 0 && globalIdx + 1 < latestHomeFilteredBooks.length) {
                const nextBook = latestHomeFilteredBooks[globalIdx + 1];
                const nextPage = Math.floor((globalIdx + 1) / BOOKS_PER_PAGE);
                if (nextPage !== homePageIndex) {
                    homePageIndex = nextPage;
                    homeShowPager = true;
                    displayBooksByCategory();
                }
                if (latestHomeFilteredBooks.length - 1 - (globalIdx + 1) <= 8) {
                    fetchNextHomeSliceForSwipe(nextBook.id).then(added => {
                        if (!added) return;
                        displayBooksByCategory();
                        const anchored = latestHomeFilteredBooks.findIndex(b => String(b.id) === String(nextBook.id));
                        if (anchored >= 0) {
                            const pIdx = Math.floor(anchored / BOOKS_PER_PAGE);
                            if (pIdx !== homePageIndex) {
                                homePageIndex = pIdx;
                                displayBooksByCategory();
                            }
                        }
                    });
                }
                return String(nextBook.id || '');
            }

            if (direction > 0 && (isLastVisibleBook || globalIdx === latestHomeFilteredBooks.length - 1)) {
                return fetchNextHomeSliceForSwipe(currentId).then(added => {
                    if (!added) return '';
                    displayBooksByCategory();
                    const newIdx = latestHomeFilteredBooks.findIndex(b => String(b.id) === String(currentId));
                    if (newIdx >= 0 && newIdx + 1 < latestHomeFilteredBooks.length) {
                        const nextBook = latestHomeFilteredBooks[newIdx + 1];
                        homePageIndex = Math.floor((newIdx + 1) / BOOKS_PER_PAGE);
                        homeShowPager = true;
                        displayBooksByCategory();
                        if (latestHomeFilteredBooks.length - 1 - (newIdx + 1) <= 8) {
                            fetchNextHomeSliceForSwipe(nextBook.id).then(moreAdded => {
                                if (moreAdded) displayBooksByCategory();
                            });
                        }
                        return String(nextBook.id || '');
                    }
                    if (homePageIndex < Math.max(0, Math.ceil(latestHomeFilteredBooks.length / BOOKS_PER_PAGE) - 1)) {
                        homePageIndex += 1;
                        homeShowPager = true;
                        displayBooksByCategory();
                        return String(window.currentFilteredBooks[0]?.id || '');
                    }
                    return '';
                });
            }

            if (direction < 0 && globalIdx > 0) {
                const prevBook = latestHomeFilteredBooks[globalIdx - 1];
                const prevPage = Math.floor((globalIdx - 1) / BOOKS_PER_PAGE);
                if (prevPage !== homePageIndex) {
                    homePageIndex = prevPage;
                    homeShowPager = true;
                    displayBooksByCategory();
                }
                return String(prevBook.id || '');
            }

            if (direction < 0 && isFirstVisibleBook && homePageIndex > 0) {
                homePageIndex -= 1;
                homeShowPager = true;
                displayBooksByCategory();
                return String(window.currentFilteredBooks[window.currentFilteredBooks.length - 1]?.id || '');
            }

            return '';
        }
    };

    function isBestSellerBook(book) {
        const status = String(book.status || book.Status || '').toLowerCase().replace(/\s+/g, '');
        const marker = `${book.status || ''} ${book.Status || ''} ${book.tags || ''} ${book.collection || ''} ${book.Collection || ''}`;
        if (status === 'bestselling' || status === 'both') return true;
        return /best\s*seller|bestseller|best-selling/i.test(marker);
    }

    function createBookCard(book) {
        const __card = __readoraBaseCard(book);
        readoraDecorateCard(__card, book, books);
        return __card;
    }
    function getBookStockQty(book) {
        if (!book) return 1;
        const bid = String(book.id || '').trim();
        if (bid && window.ReadoraStockMap && Object.prototype.hasOwnProperty.call(window.ReadoraStockMap, bid)) {
            const liveN = Number(window.ReadoraStockMap[bid]);
            if (!isNaN(liveN)) return Math.max(0, Math.floor(liveN));
        }
        const raw = book.stockQty !== undefined ? book.stockQty
            : (book.Stock !== undefined ? book.Stock : book.stock_qty);
        if (raw === undefined || raw === null || raw === '') return 1;
        const n = Number(raw);
        return isNaN(n) ? 1 : Math.max(0, Math.floor(n));
    }

    function __readoraBaseCard(book) {
        const card = document.createElement('div');
        const stockQty = getBookStockQty(book);
        const isOos = stockQty <= 0;
        const isLow = stockQty > 0 && stockQty <= 2;
        card.className = 'book-card fade-in' + (isOos ? ' is-oos' : '');
        const discount = book.originalPrice > 0 ? Math.round(((book.originalPrice - book.price) / book.originalPrice) * 100) : 0;
        const imageUrl = book.frontImg ? book.frontImg : 'bookimg.jpeg';
        const descriptionSnippet = book.description || '';

        // Use SecurityUtils to escape user-generated data
        const safeTitle = window.SecurityUtils ? SecurityUtils.escapeHTML(book.title || '') : (book.title || '');
        const safeAuthor = window.SecurityUtils ? SecurityUtils.escapeHTML(book.author || '') : (book.author || '');
        const safeCategory = window.SecurityUtils ? SecurityUtils.escapeHTML(book.category || 'Book') : (book.category || 'Book');
        const safeDescription = window.SecurityUtils ? SecurityUtils.escapeHTML(descriptionSnippet) : descriptionSnippet;
        const safePrice = window.SecurityUtils ? SecurityUtils.validatePrice(book.price) : book.price;
        const safeOriginalPrice = window.SecurityUtils ? SecurityUtils.validatePrice(book.originalPrice) : book.originalPrice;
        const safeId = String(book.id); // FIX: Ensure ID is always a string
        const ribbonHTML = isBestSellerBook(book) ? '<div class="best-seller-ribbon"><span>Best Seller</span></div>' : '';

        card.innerHTML = `
            ${ribbonHTML}
            <div class="book-img">
                    ${isOos ? '<div class="readora-oos-badge">OUT OF STOCK</div>' : ''}
                    <img src="${imageUrl}" alt="${safeTitle}" class="book-card-img" loading="lazy" decoding="async" data-fallback="bookimg.jpeg">
                <div class="book-hover-badge">${safeCategory}</div>
            </div>
            <div class="book-info">
                <div>
                    <h3 class="book-title">${safeTitle}</h3>
                    <p class="book-author">by ${safeAuthor}</p>
                        <div class="book-meta-badges"><span class="book-meta-badge condition-${/old|used|second|পুরাতন|পুরনো|ব্যবহৃত|সেকেন্ড\s*হ্যান্ড/i.test(String(book.condition || book.Condition || '')) ? 'old' : 'new'}">${/old|used|second|পুরাতন|পুরনো|ব্যবহৃত|সেকেন্ড\s*হ্যান্ড/i.test(String(book.condition || book.Condition || '')) ? 'Old' : 'New'}</span></div>
                        <div class="book-price"></div>
                    </div>
                <div class="book-actions">
                    <button class="btn-add-cart add-to-cart-btn${isOos ? ' oos-disabled' : ''}" data-id="${safeId}" ${isOos ? 'disabled' : ''}>
                        ${isOos ? 'Out of Stock' : 'Add to cart'}
                    </button>
                </div>
            </div>
            <div class="book-description-wrapper">
                <p class="book-description">${safeDescription}</p>
            </div>
        `;
        
        // Add error handler for image
        const img = card.querySelector('.book-card-img');
        if (img) {
            img.addEventListener('error', function() {
                this.src = this.dataset.fallback || 'bookimg.jpeg';
            });
        } 
        card.addEventListener('click', (e) => {
            if (!e.target.closest('.add-to-cart-btn')) {
                 showBookDetails(book.id);
            }
        });
        card.querySelector('.add-to-cart-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            if (isOos) return;
            toggleCartItem(safeId);
        });
        
        return card;
    }

    // --- *** THIS FUNCTION IS UPDATED *** ---
    function createExerciseCopyCard(copy) {
        const card = document.createElement('div');
        card.className = 'book-card fade-in';
        const safeId = String(copy.id);
        const esc = (v) => window.SecurityUtils ? SecurityUtils.escapeHTML(String(v || '')) : String(v || '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
        const mrp = Number(copy.mrp || 0);
        const price = Number(copy.price || 0);
        const disc = mrp > price ? Math.round(((mrp - price) / mrp) * 100) : 0;
        const specLine = [copy.copy_type, copy.pages ? `${copy.pages}p` : '', copy.binding].filter(Boolean).join(' · ');
        const isOos = copy.stockQty !== undefined && Number(copy.stockQty) <= 0;
        card.innerHTML = `
            <div class="book-img"><img src="${esc(copy.img || 'bookimg.jpeg')}" alt="${esc(copy.title)}" loading="lazy" decoding="async" style="object-fit: cover;"></div>
            <div class="book-info">
                 <div>
                    <h3 class="book-title">${esc(copy.title)}</h3>
                    ${copy.brand ? `<p class="book-author">${esc(copy.brand)}</p>` : ''}
                    ${specLine ? `<p style="font-size:12px;color:#64748b;margin:2px 0 4px;">${esc(specLine)}</p>` : ''}
                    <div class="book-price">
                        <span class="current-price">₹${price}</span>
                        ${mrp > price ? `<span class="original-price">₹${mrp}</span>` : ''}
                        ${disc > 0 ? `<span class="discount-badge">${disc}% OFF</span>` : ''}
                    </div>
                </div>
                <div class="book-actions">
                    <button class="btn-add-cart add-to-cart-btn${isOos ? ' out-of-stock' : ''}" data-id="${safeId}" ${isOos ? 'disabled' : ''}>
                        ${isOos ? 'Out of Stock' : 'Add to cart'}
                    </button>
                </div>
            </div>
            <div class="book-description-wrapper">
                <p class="book-description">${esc(copy.description || '')}</p>
            </div>
        `;
        card.addEventListener('click', (e) => {
            if (!e.target.closest('.add-to-cart-btn')) {
                showExerciseDetails(copy.id);
            }
        });
        card.querySelector('.add-to-cart-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            if (!isOos) toggleCartItem(safeId);
        });
        return card;
    }

    function showExerciseDetails(copyId) {
        const copy = exerciseCopies.find(c => String(c.id) === String(copyId));
        if (!copy) {
            console.log('Exercise copy not found with ID:', copyId);
            return;
        }
        const esc = (v) => window.SecurityUtils ? SecurityUtils.escapeHTML(String(v || '')) : String(v || '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
        const mrp = Number(copy.mrp || 0);
        const price = Number(copy.price || 0);
        const disc = mrp > price ? Math.round(((mrp - price) / mrp) * 100) : 0;
        const specsHtml = [
            copy.brand ? `<div><strong>Brand:</strong> ${esc(copy.brand)}</div>` : '',
            copy.copy_type ? `<div><strong>Type / Ruling:</strong> ${esc(copy.copy_type)}</div>` : '',
            copy.pages ? `<div><strong>Pages:</strong> ${esc(copy.pages)}</div>` : '',
            copy.size ? `<div><strong>Size:</strong> ${esc(copy.size)}</div>` : '',
            copy.binding ? `<div><strong>Binding:</strong> ${esc(copy.binding)}</div>` : '',
            copy.stockQty !== undefined ? `<div><strong>Stock:</strong> ${Number(copy.stockQty) > 0 ? `${copy.stockQty} available` : 'Out of Stock'}</div>` : ''
        ].filter(Boolean).join('');

        bookDetailsContent.innerHTML = `
            <div class="book-details-img"><img src="${esc(copy.img || 'bookimg.jpeg')}" alt="${esc(copy.title)}" loading="lazy" decoding="async"></div>
            <div class="book-details-info">
                <div style="display: flex; align-items: center; justify-content: center; margin-bottom: 10px;">
                    <h2 style="margin: 0; text-align: center;">${esc(copy.title)}</h2>
                </div>
                <div class="book-details-price">
                    ₹${price}
                    ${mrp > price ? `<span class="original-price" style="font-size:15px;margin-left:8px;">₹${mrp}</span>` : ''}
                    ${disc > 0 ? `<span class="discount-badge" style="margin-left:8px;">${disc}% OFF</span>` : ''}
                </div>
                <p style="font-size:14px; color: var(--gray); margin-bottom:12px;">(+ Delivery Charge)</p>
                ${specsHtml ? `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:6px 12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:10px 12px;margin-bottom:14px;font-size:13.5px;text-align:left;">${specsHtml}</div>` : ''}
                <p class="book-details-desc">${esc(copy.description || '')}</p>
            </div>`;
        bookDetailsModal.style.display = 'block';
        document.body.style.overflow = 'hidden';

        const shareBtn = document.getElementById('modal-share-btn');
        if (shareBtn) {
            shareBtn.onclick = (e) => {
                e.stopPropagation();
                openShareModal(copy.id, copy.title, copy.brand || copy.author || 'Readora');
            };
        }

        const modalAddBtn = document.getElementById('modal-add-btn');
        if (modalAddBtn) {
            modalAddBtn.dataset.id = String(copy.id);
            modalAddBtn.onclick = (e) => {
                e.stopPropagation();
                toggleCartItem(copy.id);
                updateModalAddButton(copy.id);
            };
        }

        updateAddToCartButtonsUI();
        updateModalAddButton(copy.id);
    }
    window.showExerciseDetails = showExerciseDetails;

    // --- Search Related Books Functions ---
    function createSearchRelatedBookCard(book) {
        const card = document.createElement('div');
        card.className = 'book-card related-book-card';
        const relatedPrice = readoraOfferPrices(book);
        const discount = relatedPrice.mrp > relatedPrice.price ? Math.round(((relatedPrice.mrp - relatedPrice.price) / relatedPrice.mrp) * 100) : 0;
        const imageUrl = book.frontImg ? book.frontImg : 'bookimg.jpeg';

        // Use SecurityUtils to escape user-generated data
        const safeTitle = window.SecurityUtils ? SecurityUtils.escapeHTML(book.title || '') : (book.title || '');
        const safeAuthor = window.SecurityUtils ? SecurityUtils.escapeHTML(book.author || '') : (book.author || '');
        const safeCategory = window.SecurityUtils ? SecurityUtils.escapeHTML(book.category || 'Book') : (book.category || 'Book');
        const safePrice = window.SecurityUtils ? SecurityUtils.validatePrice(relatedPrice.price) : relatedPrice.price;
        const safeOriginalPrice = window.SecurityUtils ? SecurityUtils.validatePrice(relatedPrice.mrp) : relatedPrice.mrp;
        const safeId = book.id; // FIX: Use the raw ID so it never loads as blank

        card.innerHTML = `
            <div class="book-img">
                <img src="${imageUrl}" alt="${safeTitle}" class="book-card-img" loading="lazy" decoding="async" data-fallback="bookimg.jpeg">
                <div class="book-hover-badge">${safeCategory}</div>
            </div>
            <div class="book-info">
                <div class="book-details-wrapper">
                    <h3 class="book-title">${safeTitle}</h3>
                    <p class="book-author">by ${safeAuthor}</p>
                    <div class="book-price">
                        <span class="current-price">₹${safePrice}</span>
                        ${safeOriginalPrice > 0 ? `<span class="original-price">₹${safeOriginalPrice}</span>` : ''}
                        ${discount > 0 ? `<span class="discount">${discount}% off</span>` : ''}
                    </div>
                </div>
                <div class="book-actions">
                    <button class="btn-add-cart add-to-cart-btn" data-id="${safeId}">
                        Add to cart
                    </button>
                </div>
            </div>
        `;
        
        // Add error handler for image
        const img = card.querySelector('.book-card-img');
        if (img) {
            img.addEventListener('error', function() {
                this.src = this.dataset.fallback || 'bookimg.jpeg';
            });
        }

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

    function showSearchRelatedBooks(foundBooks, searchQuery) {
        const relatedSection = document.getElementById('search-related-section');
        const relatedGrid = document.getElementById('search-related-grid');
        
        if (!relatedSection || !relatedGrid) return;
        
        relatedGrid.innerHTML = '';
        
        let suggestions = [];
        const lowerQuery = searchQuery.toLowerCase().trim();
        
        // Function to check for Bengali text (Unicode range for Bengali)
        const isBengaliText = (text) => {
            const bengaliRegex = /[\u0980-\u09FF]/;
            return bengaliRegex.test(text);
        };
        
        // Function to check if a book is Bengali
        const isBookBengali = (book) => {
            const bookLangLower = (book.language || '').toLowerCase();
            const bookPubLower = (book.publication || '').toLowerCase();
            return bookLangLower.includes('bengali') || bookLangLower.includes('বাংলা') ||
                   bookPubLower.includes('ananda') || bookPubLower.includes('dey') || bookPubLower.includes('বাংলা') ||
                   (book.category && (book.category === "উপন্যাস" || book.category === "কবিতা" || book.category === "গল্প" ));
        };
        
        // Detect language of search query
        const isQueryBengali = isBengaliText(searchQuery);
        console.log('Search query language:', isQueryBengali ? 'Bengali' : 'English');
        
        // Debug logging
        console.log('showSearchRelatedBooks called with:', foundBooks.length, 'books');
        console.log('Total books available:', books.length);
        
        if (foundBooks && foundBooks.length > 0) {
            // Book(s) found - get categories and authors from found books
            const foundCategories = [...new Set(foundBooks.map(b => b.category).filter(Boolean))];
            const foundAuthors = [...new Set(foundBooks.map(b => b.author).filter(Boolean))];
            const foundPublications = [...new Set(foundBooks.map(b => b.publication).filter(Boolean))];
            
            console.log('Found categories:', foundCategories);
            console.log('Found authors:', foundAuthors);
            console.log('Found publications:', foundPublications);
            
            // Get books not in the found results
            let availableBooks = books.filter(b => !foundBooks.find(fb => fb.id === b.id));
            
            // Filter available books based on search query language
            if (isQueryBengali) {
                availableBooks = availableBooks.filter(book => isBookBengali(book));
                console.log('Filtered to Bengali books:', availableBooks.length);
            } else {
                availableBooks = availableBooks.filter(book => !isBookBengali(book) || (book.language || '').toLowerCase().includes('english'));
                console.log('Filtered to English books:', availableBooks.length);
            }
            
            // Priority 1: Same category books (3-4 books)
            if (foundCategories.length > 0) {
                const sameCategory = availableBooks.filter(b => {
                    if (!b.category) return false;
                    const bookCat = b.category.toLowerCase().trim();
                    return foundCategories.some(cat => cat.toLowerCase().trim() === bookCat);
                });
                console.log('Same category books found:', sameCategory.length);
                const categoryShuffled = sameCategory.sort(() => 0.5 - Math.random());
                suggestions = suggestions.concat(categoryShuffled.slice(0, 4));
            }
            
            // Priority 2: Same author books (2-3 books)
            if (foundAuthors.length > 0) {
                const sameAuthor = availableBooks.filter(b => 
                    b.author && foundAuthors.some(auth => 
                        auth.toLowerCase() === b.author.toLowerCase()
                    ) && !suggestions.find(s => s.id === b.id)
                );
                const authorShuffled = sameAuthor.sort(() => 0.5 - Math.random());
                suggestions = suggestions.concat(authorShuffled.slice(0, 3));
            }
            
            // Priority 3: Same publication books (2-3 books)
            if (foundPublications.length > 0) {
                const samePublication = availableBooks.filter(b => 
                    b.publication && foundPublications.some(pub => 
                        pub.toLowerCase() === b.publication.toLowerCase()
                    ) && !suggestions.find(s => s.id === b.id)
                );
                const pubShuffled = samePublication.sort(() => 0.5 - Math.random());
                suggestions = suggestions.concat(pubShuffled.slice(0, 2));
            }
            
            // Fill remaining with random books
            const usedIds = suggestions.map(b => b.id);
            const remainingBooks = availableBooks.filter(b => !usedIds.includes(b.id));
            const needed = 10 - suggestions.length;
            if (needed > 0 && remainingBooks.length > 0) {
                const randomShuffled = remainingBooks.sort(() => 0.5 - Math.random());
                suggestions = suggestions.concat(randomShuffled.slice(0, needed));
            }
            
            // Fallback: If still no suggestions, show random books
            if (suggestions.length === 0 && books.length > 0) {
                console.log('No matching suggestions found, showing random books');
                const randomShuffled = books.filter(b => !foundBooks.find(fb => fb.id === b.id))
                    .sort(() => 0.5 - Math.random());
                suggestions = randomShuffled.slice(0, 10);
            }
        } else {
            // No books found - show random books filtered by language
            let randomBooks = books;
            if (isQueryBengali) {
                randomBooks = books.filter(book => isBookBengali(book));
                console.log('No results - showing random Bengali books:', randomBooks.length);
            } else {
                randomBooks = books.filter(book => !isBookBengali(book) || (book.language || '').toLowerCase().includes('english'));
                console.log('No results - showing random English books:', randomBooks.length);
            }
            const randomShuffled = randomBooks.sort(() => 0.5 - Math.random());
            suggestions = randomShuffled.slice(0, 10);
        }
        
        console.log('Total suggestions to show:', suggestions.length);
        
        // Final shuffle
        suggestions = suggestions.sort(() => 0.5 - Math.random());
        
        if (suggestions.length > 0) {
            suggestions.forEach(book => {
                const bookCard = createSearchRelatedBookCard(book);
                relatedGrid.appendChild(bookCard);
            });
            relatedSection.style.display = 'block';
            updateAddToCartButtonsUI();
        } else {
            relatedSection.style.display = 'none';
        }
    }

    function scrollSearchRelatedBooks(direction) {
        const container = document.getElementById('search-related-grid');
        if (container) {
            const scrollAmount = 300;
            container.scrollBy({ left: direction * scrollAmount, behavior: 'smooth' });
        }
    }
    
    function buildBookRequestMessage(query) {
        return `Hi, I'm looking for a book: "${String(query || '').trim()}". Do you have it available?`;
    }

    function openBookRequest(platform, query) {
        const message = buildBookRequestMessage(query);

        if (platform === 'whatsapp') {
            const encodedMessage = encodeURIComponent(message);
            const targetUrl = window.ReadoraConfig
                ? ReadoraConfig.getWhatsAppUrl(message)
                : `https://wa.me/919330233178?text=${encodedMessage}`;
            window.open(targetUrl, '_blank');
        } else if (platform === 'instagram' || platform === 'facebook') {
            // Instagram/Facebook can't be pre-filled with text via a link, so
            // show the same "copy the message, then go to chat" popup used
            // on the checkout page.
            showOrderConfirmModal(message, platform);
        }
    }

    function copyToClipboard(text) {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            return navigator.clipboard.writeText(text);
        }
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.left = '-9999px';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        textarea.remove();
        return Promise.resolve();
    }

    // --- UPDATED performSearch FUNCTION FOR WHATSAPP BUTTON ---
    async function performSearch(query, options = {}) {
        if (query && String(query).trim().length >= 2 && !options.skipSaveHistory) saveRecentSearch(query);
        if (!query.trim()) return;
        const mySearchSeq = (window.__readoraSearchSeq = (window.__readoraSearchSeq || 0) + 1);
        updateSearchUrl(query, { replace: options.replaceUrl });
        if (searchFilterOptions) searchFilterOptions.style.display = 'flex';
        showSearchLoader();
        
        const searchSection = document.getElementById('search');
        if (searchSection && !options.noScroll) {
            searchSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        
        let serverSearchRes = null;
        const searchCacheKey = `${(selectedSearchField || 'all').toLowerCase()}::${query.trim().toLowerCase()}`;
        const cachedSearch = readSearchCache(searchCacheKey);
        if (cachedSearch && Array.isArray(cachedSearch.books)) {
            serverSearchRes = { books: cachedSearch.books, hasMore: cachedSearch.hasMore };
            if (cachedSearch.books.length && window.ReadoraCatalog) {
                books = ReadoraCatalog.mergeBooksDedupe(books, cachedSearch.books, normalizeBookRecord);
                trimBooksWindowIfNeeded(new Set(cachedSearch.books.map(b => String(b.id))));
            }
        } else if (typeof fetchBooksPageFast === 'function') {
            try {
                serverSearchRes = await fetchBooksPageFast({
                    page: 1,
                    pageSize: 24,
                    search: query.trim(),
                    searchField: selectedSearchField || 'all'
                });
                if (serverSearchRes && Array.isArray(serverSearchRes.books)) {
                    writeSearchCache(searchCacheKey, serverSearchRes);
                    if (serverSearchRes.books.length && window.ReadoraCatalog) {
                        books = ReadoraCatalog.mergeBooksDedupe(books, serverSearchRes.books, normalizeBookRecord);
                        trimBooksWindowIfNeeded(new Set(serverSearchRes.books.map(b => String(b.id))));
                    }
                }
            } catch (error) {
                console.warn('Server search fallback to in-memory books:', error);
            }
        }

        if (mySearchSeq !== window.__readoraSearchSeq) return;
        const lowerQuery = query.trim().toLowerCase();
        
        const normalizeUnified = (value) => String(value || '').toLowerCase().normalize('NFKC')
            .replace(/\u09A1\u09BC/g, '\u09DC').replace(/\u09A2\u09BC/g, '\u09DD')
            .replace(/\u09AF\u09BC/g, '\u09DF').replace(/\s+/g, ' ').trim();

        const compactUnified = (value) => normalizeUnified(value).replace(/\s+/g, '');
        const bookIdentityKey = (book) => readoraBookKey(book);

        const matchesUnifiedText = (searchStr, targetStr) => {
            if (!targetStr) return false;
            const searchPhrase = normalizeUnified(searchStr);
            const targetPhrase = normalizeUnified(targetStr);
            const searchCompact = compactUnified(searchStr);
            const targetCompact = compactUnified(targetStr);
            if (!searchPhrase) return false;
            return targetPhrase.includes(searchPhrase) || targetCompact.includes(searchCompact);
        };
        
        const isBengaliText = (text) => /[\u0980-\u09FF]/.test(text);
        
        const matchedBooks = books.filter(book => {
            const titleMatch = book.title && matchesUnifiedText(lowerQuery, book.title);
            const authorMatch = book.author && matchesUnifiedText(lowerQuery, book.author);
            const publicationMatch = book.publication && matchesUnifiedText(lowerQuery, book.publication);
            const shopVal = book.shopName || book['Shop Name'] || book.sellerName || book.Seller || '';
            const shopMatch = shopVal && matchesUnifiedText(lowerQuery, shopVal);

            if (selectedSearchField === 'title') return titleMatch;
            if (selectedSearchField === 'author') return authorMatch;
            if (selectedSearchField === 'publication') return publicationMatch;
            if (selectedSearchField === 'shop') return shopMatch;
            return titleMatch || authorMatch || publicationMatch || shopMatch;
        });

        // Combine server-side pg_trgm search hits with any in-memory prefix hits (deduped by ID)
        const serverBooks = (serverSearchRes && Array.isArray(serverSearchRes.books))
            ? serverSearchRes.books.map(normalizeBookRecord)
            : [];
        const combinedSearchMap = new Map();
        serverBooks.forEach(b => combinedSearchMap.set(String(b.id), b));
        matchedBooks.forEach(b => { if (!combinedSearchMap.has(String(b.id))) combinedSearchMap.set(String(b.id), b); });
        const bookResults = Array.from(combinedSearchMap.values());

        searchResultsGrid.innerHTML = '';
        
        // FIX: Instantly destroy any lingering "Show More" buttons from previous searches
        if (searchResultsGrid.nextElementSibling && searchResultsGrid.nextElementSibling.classList.contains('show-more-wrapper')) {
            searchResultsGrid.nextElementSibling.remove();
        }

        if (bookResults.length === 0) {
            const safeQuery = window.SecurityUtils ? SecurityUtils.escapeHTML(query) : String(query).replace(/[&<>"']/g, char => ({
                '&': '&amp;',
                '<': '&lt;',
                '>': '&gt;',
                '"': '&quot;',
                "'": '&#39;'
            }[char]));
            searchResultsGrid.innerHTML = `
                <div class="no-books">
                    <p>No results found for "<strong>${safeQuery}</strong>".<br>
                    Search in the book's original language (Bengali or English) with correct spelling.</p>
                    <div class="book-request-actions">
                        <button type="button" class="book-request-btn sug-whatsapp" data-request-platform="whatsapp"><i class="fab fa-whatsapp"></i> WhatsApp</button>
                        <button type="button" class="book-request-btn sug-instagram" data-request-platform="instagram"><i class="fab fa-instagram"></i> Instagram</button>
                        <button type="button" class="book-request-btn sug-facebook" data-request-platform="facebook"><i class="fab fa-facebook-f"></i> Facebook</button>
                    </div>
                </div>`;
            searchResultsGrid.querySelectorAll('[data-request-platform]').forEach(button => {
                button.addEventListener('click', () => openBookRequest(button.dataset.requestPlatform, query));
            });
            showSearchRelatedBooks([], query);
            return;
        }

        const scoreBookSearchMatch = (book) => {
            const qNorm = normalizeUnified(query);
            const qComp = compactUnified(query);
            const fieldScore = (val) => {
                if (!val) return 99;
                const tNorm = normalizeUnified(val);
                const tComp = compactUnified(val);
                if (tNorm === qNorm || tComp === qComp) return 0;
                if (tNorm.startsWith(qNorm) || tComp.startsWith(qComp)) return 1;
                if (tNorm.includes(qNorm) || tComp.includes(qComp)) return 2;
                return 99;
            };
            const tScore = fieldScore(book.title);
            const aScore = fieldScore(book.author);
            const pScore = fieldScore(book.publication);
            const sScore = fieldScore(book.shopName || book['Shop Name'] || book.sellerName || book.Seller || '');
            const iScore = fieldScore(book.isbn || book.ISBN || '');
            if (selectedSearchField === 'title') return tScore;
            if (selectedSearchField === 'author') return aScore;
            if (selectedSearchField === 'publication') return pScore;
            if (selectedSearchField === 'shop') return sScore;
            // 'all': Exact title -> Exact author -> Exact ISBN/pub/shop -> Prefix title/author -> Partial title/author -> others
            const weighted = [
                tScore === 0 ? 0 : (tScore === 1 ? 5 : (tScore === 2 ? 10 : 99)),
                aScore === 0 ? 1 : (aScore === 1 ? 6 : (aScore === 2 ? 11 : 99)),
                iScore === 0 ? 2 : 99,
                pScore === 0 ? 3 : (pScore === 1 ? 7 : (pScore === 2 ? 12 : 99)),
                sScore === 0 ? 4 : (sScore === 1 ? 8 : (sScore === 2 ? 13 : 99))
            ];
            return Math.min(...weighted);
        };
        bookResults.sort((a, b) => {
            const diff = scoreBookSearchMatch(a) - scoreBookSearchMatch(b);
            if (diff !== 0) return diff;
            return String(b.id).localeCompare(String(a.id), undefined, { numeric: true });
        });
        
        window.currentFilteredBooks = bookResults;
        window.__readoraActiveListContext = { mode: 'search', field: selectedSearchField || 'all' }; 

        // Paginated search results (24 per batch) so 10,000+ catalogs never freeze the browser
        const SEARCH_BATCH = 24;
        let searchRenderedCount = Math.min(SEARCH_BATCH, bookResults.length);
        bookResults.slice(0, searchRenderedCount).forEach(book => searchResultsGrid.appendChild(createBookCard(book)));
        updateAddToCartButtonsUI();
        let serverSearchPage = 1;
        let serverHasMore = Boolean(serverSearchRes && serverSearchRes.hasMore);
        if (bookResults.length > searchRenderedCount || serverHasMore) {
            const wrap = document.createElement('div');
            wrap.className = 'show-more-wrapper';
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'show-more-btn';
            const updateBtnLabel = () => {
                const rem = Math.max(0, bookResults.length - searchRenderedCount);
                btn.textContent = serverHasMore
                    ? 'Show More Results'
                    : `Show More Results (${rem} left)`;
            };
            updateBtnLabel();
            btn.addEventListener('click', async () => {
                if (searchRenderedCount < bookResults.length) {
                    const nextEnd = Math.min(bookResults.length, searchRenderedCount + SEARCH_BATCH);
                    bookResults.slice(searchRenderedCount, nextEnd).forEach(book => searchResultsGrid.appendChild(createBookCard(book)));
                    searchRenderedCount = nextEnd;
                    updateAddToCartButtonsUI();
                } else if (serverHasMore && typeof fetchBooksPageFast === 'function') {
                    btn.disabled = true;
                    btn.textContent = 'Loading...';
                    try {
                        serverSearchPage += 1;
                        const nextRes = await fetchBooksPageFast({
                            page: serverSearchPage,
                            pageSize: SEARCH_BATCH,
                            search: query.trim(),
                            searchField: selectedSearchField || 'all'
                        });
                        const nextBooks = (nextRes && Array.isArray(nextRes.books)) ? nextRes.books.map(normalizeBookRecord) : [];
                        if (nextBooks.length && window.ReadoraCatalog) {
                            books = ReadoraCatalog.mergeBooksDedupe(books, nextBooks, normalizeBookRecord);
                        }
                        nextBooks.forEach(b => {
                            if (!bookResults.some(x => String(x.id) === String(b.id))) {
                                bookResults.push(b);
                                searchResultsGrid.appendChild(createBookCard(b));
                            }
                        });
                        searchRenderedCount = bookResults.length;
                        serverHasMore = Boolean(nextRes && nextRes.hasMore && nextBooks.length);
                        updateAddToCartButtonsUI();
                    } finally {
                        btn.disabled = false;
                    }
                }
                if (searchRenderedCount >= bookResults.length && !serverHasMore) wrap.remove();
                else updateBtnLabel();
            });
            wrap.appendChild(btn);
            searchResultsGrid.insertAdjacentElement('afterend', wrap);
        }

        showSearchRelatedBooks(bookResults, query);
    }
    window.performSearch = performSearch;
    window.showSearchRelatedBooks = showSearchRelatedBooks;
    // --- END UPDATED performSearch FUNCTION ---

    function injectBookStructuredData(book) {
        document.querySelectorAll('script[data-readora-book-jsonld="true"]').forEach(script => script.remove());

        const price = window.SecurityUtils ? SecurityUtils.validatePrice(book.price) : parseFloat(book.price);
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
                price: price == null ? undefined : price,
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
    function readoraCartBook(item) { return books.find(b => String(b.id) === String(item && item.id)) || (item && item.title ? item : item || {}); }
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
            try { cart = readCartFromStorage(); } catch (e) {}
            if (typeof updateCartBadge === 'function') updateCartBadge();
            if (typeof updateAddToCartButtonsUI === 'function') updateAddToCartButtonsUI();
        }
        window.addEventListener('pageshow', readoraReloadCart);
        document.addEventListener('visibilitychange', () => { if (!document.hidden) readoraReloadCart(); });
        window.addEventListener('storage', e => { if (!e.key || e.key === readoraCartKey()) readoraReloadCart(); });
        /* ---- end multi-seller offers ---- */

    function showBookDetails(bookId, options = {}) {
        const book = books.find(b => String(b.id) === String(bookId));
        if (!book) {
            console.log('Book not found with ID:', bookId);
            return;
        }

        if (!options.preserveUrl) updateBookUrl(bookId);
        injectBookStructuredData(book);

        const discount = book.originalPrice > 0 ? Math.round(((book.originalPrice - book.price) / book.originalPrice) * 100) : 0;
        
        let language = 'English';
        if (book.language) {
            language = book.language;
        } else if (book.publication && (book.publication.toLowerCase().includes('ananda') || book.publication.toLowerCase().includes('dey') || book.publication.toLowerCase().includes('বাংলা'))) {
             language = 'Bengali';
        }

        // Use SecurityUtils to escape user-generated data
        const safeTitle = window.SecurityUtils ? SecurityUtils.escapeHTML(book.title || '') : (book.title || '');
        const safeAuthor = window.SecurityUtils ? SecurityUtils.escapeHTML(book.author || '') : (book.author || '');
        const safePublication = window.SecurityUtils ? SecurityUtils.escapeHTML(book.publication || 'N/A') : (book.publication || 'N/A');
        const safeLanguage = window.SecurityUtils ? SecurityUtils.escapeHTML(language) : language;
        const safeISBN = window.SecurityUtils ? SecurityUtils.escapeHTML(book.isbn || 'N/A') : (book.isbn || 'N/A');
        const shopInfo = readoraShopInfo(book);
        const safeShopName = window.SecurityUtils ? SecurityUtils.escapeHTML(shopInfo.name || 'N/A') : (shopInfo.name || 'N/A');
        const safeDescription = window.SecurityUtils ? SecurityUtils.escapeHTML(book.description || '') : (book.description || '');
        const safePrice = window.SecurityUtils ? SecurityUtils.validatePrice(book.price) : book.price;
        const safeOriginalPrice = window.SecurityUtils ? SecurityUtils.validatePrice(book.originalPrice) : book.originalPrice;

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
                <img src="${imageUrl}" alt="${safeTitle}" class="book-details-image" loading="lazy" decoding="async" data-fallback="bookimg.jpeg">
            </div>
            <div class="book-details-info">
                <h2 style="margin: 0; text-align: center; margin-bottom: 10px;">${safeTitle}</h2>
                <p class="book-details-author">by ${safeAuthor}</p>
                <div style="margin: 15px 0; padding: 15px; background: #f9f9f9; border-radius: 6px; text-align: left;">
                    <p style="font-size: 14px; color: var(--dark); margin-bottom: 8px;"><strong>Publisher:</strong> ${safePublication}</p>
                    <p style="font-size: 14px; color: var(--dark); margin-bottom: 8px;"><strong>Language:</strong> ${safeLanguage}</p>
                    <p style="font-size: 14px; color: var(--dark); margin-bottom: 0;"><strong>ISBN:</strong> ${safeISBN}</p>
                    <p style="font-size: 14px; color: var(--dark); margin-bottom: 8px;"><strong>${shopInfo.label}:</strong> ${safeShopName}</p>
                    <p id="modal-availability-text" style="font-size: 14px; margin-bottom: 0; font-weight: 700; color: ${getBookStockQty(book) <= 0 ? '#b91c1c' : (getBookStockQty(book) <= 2 ? '#b45309' : '#047857')};"><strong>Availability:</strong> ${getBookStockQty(book) <= 0 ? 'Out of Stock' : (getBookStockQty(book) <= 2 ? ('Only ' + getBookStockQty(book) + ' left') : 'In Stock')}</p>
                </div>
                ${readoraBookPriceHTML(book)}
                ${descriptionHTML} 
            </div>`;
            
        // Add error handler for image
        const img = bookDetailsContent.querySelector('.book-details-image');
        if (img) {
            img.addEventListener('error', function() {
                this.src = this.dataset.fallback || 'bookimg.jpeg';
            });
        }
            
        bookDetailsModal.style.display = 'block';
        document.body.style.overflow = 'hidden';
        
        const closeModal = () => {
            bookDetailsModal.style.display = 'none';
            
            document.body.style.overflow = '';
        };
        
        const closeBtn = bookDetailsModal.querySelector('.close-modal');
        if (closeBtn) {
            closeBtn.onclick = closeModal;
        }
        
        // Set up share button for current book
        const shareBtn = document.getElementById('modal-share-btn');
        if (shareBtn) {
            shareBtn.onclick = (e) => {
                e.stopPropagation();
                openShareModal(book.id, book.title, book.author);
            };
        }

        // Set up add button in modal header
        const modalAddBtn = document.getElementById('modal-add-btn');
        if (modalAddBtn) {
            modalAddBtn.onclick = (e) => {
                e.stopPropagation();
                toggleCartItem(book.id);
                updateModalAddButton(book.id);
            };
        }

        updateAddToCartButtonsUI();
        updateModalAddButton(book.id);
        if (window.innerWidth <= 768 && Array.isArray(latestHomeFilteredBooks) && latestHomeFilteredBooks.length) {
            const curPos = latestHomeFilteredBooks.findIndex(b => String(b.id) === String(book.id));
            if (curPos >= latestHomeFilteredBooks.length - 5) {
                fetchNextHomeSliceForSwipe(book.id).then(added => {
                    if (!added) return;
                    displayBooksByCategory();
                    const anchored = latestHomeFilteredBooks.findIndex(b => String(b.id) === String(book.id));
                    if (anchored >= 0) {
                        const pIdx = Math.floor(anchored / BOOKS_PER_PAGE);
                        if (pIdx !== homePageIndex) {
                            homePageIndex = pIdx;
                            displayBooksByCategory();
                        }
                    }
                });
            }
        }
    }
    window.showBookDetails = showBookDetails;

    function updateModalAddButton(bookId) {
        const modalAddBtn = document.getElementById('modal-add-btn');
        if (!modalAddBtn) return;
        const bObj = books.find(b => String(b.id) === String(bookId));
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

    // --- CART FUNCTIONS ---
    function saveCartToStorage() { 
        const cartKey = window.ReadoraConfig ? ReadoraConfig.storage.cart : 'readoraCart';
        localStorage.setItem(cartKey, JSON.stringify(cart.map(item => ({
            id: String(item.id), quantity: item.quantity,
            title: item.title || '', author: item.author || '', publication: item.publication || '',
            condition: item.condition || '', price: item.price || 0, originalPrice: item.originalPrice || 0,
            priceNew: item.priceNew || 0, priceOld: item.priceOld || 0, frontImg: item.frontImg || '',
            description: item.description || '', isbn: item.isbn || '', shopName: item.shopName || '',
            sellerName: item.sellerName || '', sellerCode: item.sellerCode || '', stockQty: getBookStockQty(item)
        })))); 
    }

    function toggleCartItem(itemId) {
        if (window.ReadoraStore && typeof ReadoraStore.isOutOfStock === 'function' && ReadoraStore.isOutOfStock(itemId)) {
            if (typeof updateAddToCartButtonsUI === 'function') updateAddToCartButtonsUI();
            return;
        }
         if (itemId == null) return;
        if (cart.some(item => String(item.id) === String(itemId))) {
            cart = cart.filter(item => String(item.id) !== String(itemId));
            saveCartToStorage();
            updateCartBadge();
        } else {
            addToCart(itemId);
        }
        updateAddToCartButtonsUI();
    }

    // --- *** THIS FUNCTION IS UPDATED *** ---
    function addToCart(itemId) {
        // Find the item in either the books array or the exerciseCopies array
        const itemToAdd = books.find(b => String(b.id) === String(itemId)) || exerciseCopies.find(c => String(c.id) === String(itemId));
        if (!itemToAdd) {
            console.error("Item not found:", itemId);
            return; // Exit if the item isn't found
        }

        const stockAvail = getBookStockQty(itemToAdd);
        if (stockAvail <= 0) {
            showCustomAlert('Sorry, this book is currently Out of Stock.');
            return;
        }
        const itemInCart = cart.find(item => String(item.id) === String(itemId));
        const cfgMax = window.ReadoraConfig ? ReadoraConfig.app.maxQuantityPerItem : 10;
        const maxQuantity = Math.min(cfgMax, stockAvail);
        
        if (itemInCart) {
            // Validate quantity before incrementing
            const newQuantity = itemInCart.quantity + 1;
            const validatedQuantity = window.SecurityUtils ? SecurityUtils.validateQuantity(newQuantity, maxQuantity) : newQuantity;
            
            if (validatedQuantity === null) {
                showCustomAlert(`Maximum ${maxQuantity} copies per item allowed.`);
                return;
            }
            itemInCart.quantity = validatedQuantity;
        } else {
            // Keep a compact display fallback with the ID. Checkout prefers the
            // current catalog record and uses this snapshot if a cached catalog
            // does not contain the item yet.
            cart.push({ ...itemToAdd, id: String(itemToAdd.id), quantity: 1 });
        }
        saveCartToStorage();
        updateCartBadge();
    }

    
    function updateCartBadge() { 
        cartBadge.textContent = cart.length; // FIXED: show unique items
    }

    function updateAddToCartButtonsUI() {
            readoraRefreshOfferIcons();
        document.querySelectorAll('.add-to-cart-btn').forEach(btn => {
            const itemId = btn.dataset.id;
            if (itemId) {
                const bObj = books.find(b => String(b.id) === String(itemId));
                const storeOos = window.ReadoraStore && typeof ReadoraStore.isOutOfStock === 'function' && ReadoraStore.isOutOfStock(itemId);
                if (storeOos || btn.classList.contains('oos-disabled') || (bObj && getBookStockQty(bObj) <= 0)) {
                    btn.classList.add('oos-disabled');
                    btn.classList.remove('added');
                    btn.disabled = true;
                    btn.textContent = 'Out of Stock';
                    return;
                }
                btn.classList.remove('oos-disabled');
                btn.disabled = false;
                const inCart = cart.some(item => String(item.id) === String(itemId));
                if (btn.classList.contains('btn-add-cart')) {
                    if (inCart) {
                        btn.innerHTML = '<i class="fas fa-check"></i> Added';
                        btn.classList.add('added');
                    } else {
                        btn.innerHTML = 'Add to cart';
                        btn.classList.remove('added');
                    }
                } else {
                    btn.innerHTML = inCart ? `<i class="fas fa-check"></i> Added` : `<i class="fas fa-cart-plus"></i> Cart`;
                    btn.classList.toggle('added', inCart);
                }
            }
        });
    }

    // Cart functions removed - cart now redirects to payment.html

    function showOrderConfirmModal(orderText, platform) {
        const modal = document.getElementById('order-confirm-modal');
        modal.querySelector('#order-message-text').innerText = orderText;
        const copyBtn = modal.querySelector('#copy-and-redirect-btn');

        const platformDetails = {
            facebook: {
                url: 'https://m.me/718957201308613',
                name: 'Messenger',
                icon: 'fa-facebook-messenger',
                style: '' // Resets to default CSS
            },
            instagram: {
                url: 'https://www.instagram.com/direct/t/17847140604595484/',
                name: 'Instagram',
                icon: 'fa-instagram',
                style: 'linear-gradient(45deg, #f09433, #e6683c, #dc2743, #cc2366, #bc1888)'
            }
        };
        const details = platformDetails[platform];

        copyBtn.innerHTML = `<i class="fab ${details.icon}"></i> Copy & Go to ${details.name}`;
        copyBtn.style.background = details.style;

        modal.style.display = 'block';
        const closeBtn = modal.querySelector('.close-confirm-modal');
        const closeModalHandler = () => {
            modal.style.display = 'none';
            copyBtn.style.background = ''; // Reset style on close
        };
        closeBtn.onclick = closeModalHandler;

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
        try {
            const textArea = document.createElement("textarea");
            textArea.value = text;
            textArea.style.position = "fixed";
            textArea.style.top = "0";
            textArea.style.left = "0";
            textArea.style.opacity = "0";
            document.body.appendChild(textArea);
            textArea.focus();
            textArea.select();
            const successful = document.execCommand('copy');
            document.body.removeChild(textArea);
            return successful ? Promise.resolve() : Promise.reject(new Error('Copy command failed'));
        } catch (err) {
            console.error('Fallback copy failed:', err);
            return Promise.reject(err);
        }
    }

    // --- SHARE MODAL FUNCTIONS ---
    const shareModal = document.getElementById('share-modal');
    const shareLinkInput = document.getElementById('share-link-input');
    const btnCopyLink = document.getElementById('btn-copy-link');
    const closeShareModalBtn = document.querySelector('.close-share-modal');
    const shareWhatsappBtn = document.getElementById('share-whatsapp');
    const shareInstagramBtn = document.getElementById('share-instagram');
    const shareFacebookBtn = document.getElementById('share-facebook');

    let currentShareBookId = null;
    let currentShareTitle = '';
    let currentShareAuthor = '';

    function openShareModal(bookId, title, author) {
        if (!shareModal || !shareLinkInput) return;
        // Set current book data
        currentShareBookId = String(bookId || document.getElementById('modal-add-btn')?.dataset.id || '').trim();
        currentShareTitle = title;
        currentShareAuthor = author;
        if (!currentShareBookId) {
            shareModal.classList.remove('loading');
            return;
        }
        
        // Show modal immediately for instant feedback
        shareModal.style.display = 'flex';
        shareModal.classList.add('loading');
        
        // Build a complete, encoded URL from the current page so existing
        // query parameters and hosted paths are preserved.
        try {
            const bookUrl = new URL(window.location.href);
            bookUrl.searchParams.delete('book');
            bookUrl.searchParams.set('b', window.ReadoraBookRef ? ReadoraBookRef.encode(currentShareBookId) : currentShareBookId);
            shareLinkInput.value = bookUrl.toString();
        } catch (error) {
            shareLinkInput.value = `${window.location.origin}${window.location.pathname}?b=${encodeURIComponent(window.ReadoraBookRef ? ReadoraBookRef.encode(currentShareBookId) : currentShareBookId)}`;
        }
            
            // Reset copy button text
            if (btnCopyLink) {
                btnCopyLink.textContent = 'Copy';
                btnCopyLink.classList.remove('copied');
            }
            
        // Remove loading state once the shareable URL is ready.
        shareModal.classList.remove('loading');
    }

    function closeShareModal() {
        shareModal.style.display = 'none';
        currentShareBookId = null;
        currentShareTitle = '';
        currentShareAuthor = '';
    }

    // Copy link functionality
    if (btnCopyLink) {
        btnCopyLink.addEventListener('click', async () => {
            const linkToCopy = shareLinkInput.value;
            try {
                await navigator.clipboard.writeText(linkToCopy);
                btnCopyLink.textContent = 'Copied!';
                btnCopyLink.classList.add('copied');
                setTimeout(() => {
                    btnCopyLink.textContent = 'Copy';
                    btnCopyLink.classList.remove('copied');
                }, 2000);
            } catch (err) {
                // Fallback for older browsers
                fallbackCopyTextToClipboard(linkToCopy);
                btnCopyLink.textContent = 'Copied!';
                btnCopyLink.classList.add('copied');
                setTimeout(() => {
                    btnCopyLink.textContent = 'Copy';
                    btnCopyLink.classList.remove('copied');
                }, 2000);
            }
        });
    }

    // Close modal handlers
    if (closeShareModalBtn) {
        closeShareModalBtn.addEventListener('click', closeShareModal);
    }

    if (shareModal) {
        shareModal.addEventListener('click', (e) => {
            if (e.target === shareModal) {
                closeShareModal();
            }
        });
    }

    // Social share handlers
    if (shareWhatsappBtn) {
        shareWhatsappBtn.addEventListener('click', () => {
            const bookLink = shareLinkInput.value;
            const shareText = `Check out this book: "${currentShareTitle}" by ${currentShareAuthor}\n\n${bookLink}`;
            const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
            window.open(whatsappUrl, '_blank');
        });
    }

    if (shareInstagramBtn) {
        shareInstagramBtn.addEventListener('click', () => {
            const bookLink = shareLinkInput.value;
            const shareText = `Check out this book: "${currentShareTitle}" by ${currentShareAuthor}\n\n${bookLink}`;
            
            // Copy to clipboard for Instagram sharing
            navigator.clipboard.writeText(shareText).then(() => {
                showCustomAlert('Book details copied! Open Instagram and paste to share.');
            }).catch(() => {
                fallbackCopyTextToClipboard(shareText);
                showCustomAlert('Book details copied! Open Instagram and paste to share.');
            });
        });
    }

    if (shareFacebookBtn) {
        shareFacebookBtn.addEventListener('click', () => {
            const bookLink = shareLinkInput.value;
            const facebookShareUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(bookLink)}&quote=${encodeURIComponent(`Check out this book: "${currentShareTitle}" by ${currentShareAuthor}`)}`;
            window.open(facebookShareUrl, '_blank', 'width=600,height=400');
        });
    }

    // Interpolation Search Algorithm for O(log log n) complexity
    function interpolationSearch(arr, targetId) {
        if (!arr || arr.length === 0) return -1;
        
        let left = 0;
        let right = arr.length - 1;
        
        // Convert target to number for comparison
        const target = parseInt(targetId);
        if (isNaN(target)) {
            console.log('Invalid target ID:', targetId);
            return -1;
        }
        
        console.log('Searching for target:', target, 'in array of size:', arr.length);
        console.log('First ID:', parseInt(arr[0].id), 'Last ID:', parseInt(arr[arr.length - 1].id));
        
        while (left <= right && target >= parseInt(arr[left].id) && target <= parseInt(arr[right].id)) {
            if (left === right) {
                return parseInt(arr[left].id) === target ? left : -1;
            }
            
            // Calculate the position using interpolation formula
            const pos = left + Math.floor(((target - parseInt(arr[left].id)) * (right - left)) / 
                                          (parseInt(arr[right].id) - parseInt(arr[left].id)));
            
            // Check bounds
            if (pos < 0 || pos >= arr.length) break;
            
            const currentId = parseInt(arr[pos].id);
            console.log('Checking position:', pos, 'ID:', currentId);
            
            if (currentId === target) {
                console.log('Found target at position:', pos);
                return pos;
            } else if (currentId < target) {
                left = pos + 1;
            } else {
                right = pos - 1;
            }
        }
        
        console.log('Target not found in interpolation search');
        return -1;
    }

    // Optimized book finding function
    function findBookOptimized(bookId) {
        return new Promise((resolve) => {
            // Use requestAnimationFrame for non-blocking search
            requestAnimationFrame(() => {
                let book = null;
                let copy = null;
                
                // Sort books by ID for interpolation search
                if (books && books.length > 0) {
                    const sortedBooks = [...books].sort((a, b) => parseInt(a.id) - parseInt(b.id));
                    const bookIndex = interpolationSearch(sortedBooks, bookId);
                    
                    if (bookIndex !== -1) {
                        book = sortedBooks[bookIndex];
                    }
                }
                
                // If not found in books, check exercise copies
                if (!book && exerciseCopies && exerciseCopies.length > 0) {
                    const sortedCopies = [...exerciseCopies].sort((a, b) => parseInt(a.id) - parseInt(b.id));
                    const copyIndex = interpolationSearch(sortedCopies, bookId);
                    
                    if (copyIndex !== -1) {
                        copy = sortedCopies[copyIndex];
                    }
                }
                
                resolve({ book, copy });
            });
        });
    }

    // Handle URL parameters to open book details on page load
    async function handleBookUrlParam() {
        const urlParams = new URLSearchParams(window.location.search);
        const _rawBookRef = urlParams.get('b');
        const bookId = _rawBookRef ? (window.ReadoraBookRef ? ReadoraBookRef.decode(_rawBookRef) : _rawBookRef) : urlParams.get('book');
        if (bookId) {
            try {
                console.log('Looking for book with ID:', bookId);
                console.log('Available books count:', books?.length || 0);
                
                // Use optimized search
                const { book, copy } = await findBookOptimized(bookId);
                
                if (book) {
                    console.log('Found book:', book.title);
                    showBookDetails(bookId);
                } else if (copy) {
                    console.log('Found exercise copy:', copy.title);
                    showExerciseDetails(bookId);
                } else {
                    console.log('Book not found for ID:', bookId);
                    console.log('Available book IDs:', books?.slice(0, 5).map(b => b.id) || 'No books');
                }
            } catch (error) {
                console.error('Error loading book:', error);
            }
        }
    }
    // --- END SHARE MODAL FUNCTIONS ---

    // ══════════════════════════════════════════════════════════════
    // ANIMATED SEARCH PLACEHOLDER + LIVE AUTOCOMPLETE
    // ══════════════════════════════════════════════════════════════
    const PH_WORDS  = ['Books', 'Authors', 'Publication', 'Sellers'];
    let phIdx = 0, phCurrent = null, phTimer = null;

    function animSearchPlaceholder() {
        const slot = document.getElementById('search-ph-slot');
        const overlay = document.getElementById('search-ph-overlay');
        const inp = document.getElementById('search-input');
        if (!slot || !overlay || !inp) return;

        function showNextWord() {
            if (phCurrent) {
                phCurrent.classList.remove('ph-in');
                phCurrent.classList.add('ph-out');
                const dying = phCurrent;
                setTimeout(() => { if (dying.parentNode) dying.parentNode.removeChild(dying); }, 420);
            }
            const w = document.createElement('span');
            w.className = 'search-ph-word';
            w.textContent = PH_WORDS[phIdx];
            slot.appendChild(w);
            requestAnimationFrame(() => requestAnimationFrame(() => w.classList.add('ph-in')));
            phCurrent = w;
            phIdx = (phIdx + 1) % PH_WORDS.length;
        }

        function stopAnim() { clearInterval(phTimer); overlay.style.display = 'none'; }
        function startAnim() {
            if (inp.value.trim()) return;
            overlay.style.display = '';
            phIdx = 0; slot.innerHTML = ''; phCurrent = null;
            showNextWord();
            phTimer = setInterval(showNextWord, 2200);
        }

        inp.addEventListener('focus', stopAnim);
        inp.addEventListener('blur',  () => { setTimeout(() => { if (!inp.value.trim()) startAnim(); }, 200); });
        inp.addEventListener('focus', () => {
            if (!inp.value.trim()) renderRecentSearchesBox();
            else renderSuggestBox(inp.value, selectedSearchField || 'all');
        });
        inp.addEventListener('click', () => {
            if (!inp.value.trim()) renderRecentSearchesBox();
        });
        inp.addEventListener('input', () => { inp.classList.toggle('has-value', !!inp.value.trim()); });
        startAnim();
    }

    // ── Live autocomplete ──────────────────────────────────────────
    function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }

    // Enhanced Highlight function (Supports spaces and ignores case)
    function highlightMatch(text, query) {
        if (!query) return text;
        const source = String(text || '');
        const prefix = String(query || '').trim();
        if (!prefix || !source.toLowerCase().startsWith(prefix.toLowerCase())) return source;
        return `<span class="sug-match">${source.slice(0, prefix.length)}</span>${source.slice(prefix.length)}`;
    }

    function findWordStartMatchIndex(source, query) {
        const src = String(source || '');
        const q = String(query || '').trim().toLowerCase();
        if (!src || !q) return { wordRank: -1, index: -1 };
        const low = src.toLowerCase();
        // Split into words while tracking start index of each word
        const wordRegex = /[^\s]+/g;
        let m;
        let rank = 0;
        while ((m = wordRegex.exec(low)) !== null) {
            if (m[0].startsWith(q) || low.slice(m.index).startsWith(q)) {
                return { wordRank: rank, index: m.index };
            }
            rank += 1;
        }
        return { wordRank: -1, index: -1 };
    }

    function appendHighlightedSuggestion(container, text, query) {
        const source = String(text || '');
        const prefix = String(query || '').trim();
        const hit = findWordStartMatchIndex(source, prefix);

        if (!prefix || hit.index < 0) {
            container.textContent = source;
            return;
        }

        if (hit.index > 0) {
            container.appendChild(document.createTextNode(source.slice(0, hit.index)));
        }
        const match = document.createElement('span');
        match.className = 'sug-match';
        match.textContent = source.slice(hit.index, hit.index + prefix.length);
        container.appendChild(match);
        if (hit.index + prefix.length < source.length) {
            container.appendChild(document.createTextNode(source.slice(hit.index + prefix.length)));
        }
    }

    function buildSuggestions(query, filterField) {
        if (!query || !books || !books.length) return null;
        const lq = query.toLowerCase().trim();
        if (!lq) return null;
        const LIMIT = 7;
        const seen = { title: new Set(), author: new Set(), publication: new Set(), shop: new Set() };
        const buckets = { title: [], author: [], publication: [], shop: [] };

        const addVal = (key, val) => {
            if (!val || (key === 'publication' && val === 'N/A')) return;
            const low = val.toLowerCase();
            if (seen[key].has(low)) return;
            const hit = findWordStartMatchIndex(val, lq);
            if (hit.wordRank >= 0) {
                seen[key].add(low);
                buckets[key].push({ val, rank: hit.wordRank });
            }
        };

        books.forEach(b => {
            addVal('title', (b.title || '').trim());
            addVal('author', (b.author || '').trim());
            addVal('publication', (b.publication || '').trim());
            addVal('shop', (b.shopName || b['Shop Name'] || b.sellerName || b.Seller || '').trim());
        });

        const pickTop = (arr) => arr
            .sort((a, b) => a.rank - b.rank || a.val.localeCompare(b.val))
            .slice(0, LIMIT)
            .map(x => x.val);

        return {
            title: pickTop(buckets.title),
            author: pickTop(buckets.author),
            publication: pickTop(buckets.publication),
            shop: pickTop(buckets.shop)
        };
    }

    const RECENT_SEARCH_KEY = 'readora_recent_searches_v1';
    function getRecentSearches() {
        try {
            const arr = JSON.parse(localStorage.getItem(RECENT_SEARCH_KEY) || '[]');
            return Array.isArray(arr) ? arr.filter(x => typeof x === 'string' && x.trim()) : [];
        } catch (_) { return []; }
    }
    function saveRecentSearch(term) {
        const clean = String(term || '').trim();
        if (clean.length < 2) return;
        let list = getRecentSearches().filter(x => x.toLowerCase() !== clean.toLowerCase());
        list.unshift(clean);
        list = list.slice(0, 8);
        try { localStorage.setItem(RECENT_SEARCH_KEY, JSON.stringify(list)); } catch (_) {}
    }
    function removeRecentSearch(term) {
        const list = getRecentSearches().filter(x => x.toLowerCase() !== String(term || '').toLowerCase());
        try { localStorage.setItem(RECENT_SEARCH_KEY, JSON.stringify(list)); } catch (_) {}
    }
    function renderRecentSearchesBox() {
        const box = document.getElementById('search-suggest-box');
        if (!box) return;
        const recent = getRecentSearches();
        box.innerHTML = '';
        if (!recent.length) {
            box.style.display = 'none';
            document.body.classList.remove('search-suggestions-open');
            return;
        }
        const header = document.createElement('div');
        header.className = 'sug-group-label';
        header.style.display = 'flex';
        header.style.justifyContent = 'space-between';
        header.style.alignItems = 'center';
        const lblSpan = document.createElement('span');
        lblSpan.textContent = 'RECENT SEARCHES';
        const clrBtn = document.createElement('button');
        clrBtn.type = 'button';
        clrBtn.textContent = 'Clear';
        clrBtn.style.cssText = 'border:none;background:none;color:#dc2626;font-size:11px;font-weight:600;cursor:pointer;padding:0;';
        clrBtn.addEventListener('mousedown', e => {
            e.preventDefault();
            try { localStorage.removeItem(RECENT_SEARCH_KEY); } catch (_) {}
            box.style.display = 'none';
            document.body.classList.remove('search-suggestions-open');
        });
        header.append(lblSpan, clrBtn);
        box.appendChild(header);

        recent.forEach(item => {
            const d = document.createElement('div');
            d.className = 'sug-item';
            d.style.display = 'flex';
            d.style.alignItems = 'center';
            d.style.justifyContent = 'space-between';

            const left = document.createElement('span');
            left.style.cssText = 'display:flex;align-items:center;gap:8px;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
            const ic = document.createElement('i');
            ic.className = 'fas fa-history';
            ic.style.color = '#64748b';
            const txt = document.createElement('span');
            txt.textContent = item;
            left.append(ic, txt);

            const del = document.createElement('span');
            del.innerHTML = '&times;';
            del.title = 'Remove';
            del.style.cssText = 'color:#94a3b8;font-size:16px;padding:0 6px;cursor:pointer;';
            del.addEventListener('mousedown', e => {
                e.preventDefault();
                e.stopPropagation();
                removeRecentSearch(item);
                renderRecentSearchesBox();
            });

            d.append(left, del);
            d.addEventListener('mousedown', e => {
                e.preventDefault();
                const inp = document.getElementById('search-input');
                if (inp) {
                    inp.value = item;
                    inp.classList.add('has-value');
                }
                box.style.display = 'none';
                document.body.classList.remove('search-suggestions-open');
                performSearch(item);
            });
            box.appendChild(d);
        });

        box.style.display = 'block';
        document.body.classList.add('search-suggestions-open');
    }

    function drawSuggestDropdown(box, query, res) {
        box.innerHTML = '';
        if (!res) {
            box.style.display = 'none';
            document.body.classList.remove('search-suggestions-open');
            return false;
        } 
        if (!res) {
            box.style.display = 'none';
            document.body.classList.remove('search-suggestions-open');
            return;
        }

        const groups = [];
        groups.push({ label: 'BOOKS',        items: res.title,       icon: 'fa-book',     field: 'title' });
        groups.push({ label: 'AUTHORS',      items: res.author,      icon: 'fa-user',     field: 'author' });
        groups.push({ label: 'PUBLICATIONS', items: res.publication, icon: 'fa-building', field: 'publication' });
        groups.push({ label: 'SHOPS',        items: res.shop || [],  icon: 'fa-store',    field: 'shop' });

        let hasAny = false;
        groups.forEach(grp => {
            if (!grp.items.length) return;
            hasAny = true;
            
            // Add Category Header
            const lbl = document.createElement('div');
            lbl.className = 'sug-group-label';
            lbl.textContent = grp.label;
            box.appendChild(lbl);
            
            // Add Items
            grp.items.forEach(item => {
                const d = document.createElement('div');
                d.className = 'sug-item';
                const icon = document.createElement('i');
                icon.className = `fas ${grp.icon}`;
                icon.setAttribute('aria-hidden', 'true');

                const text = document.createElement('span');
                appendHighlightedSuggestion(text, item, query);

                d.appendChild(icon);
                d.appendChild(text);
                
                // Click Event
                d.addEventListener('mousedown', e => {
                    e.preventDefault();
                    const inp = document.getElementById('search-input');
                    inp.value = item;
                    inp.classList.add('has-value');
                    box.style.display = 'none';
                    document.body.classList.remove('search-suggestions-open');
                    
                    // Secretly set the filter so it searches perfectly
                    switchFilterTab(grp.field);
                    performSearch(item);
                });
                box.appendChild(d);
            });
        });

        // If no suggestions, keep the dropdown closed.
        if (!hasAny) {
            box.style.display = 'none';
            document.body.classList.remove('search-suggestions-open');
            return;
        }

        box.style.display = hasAny ? 'block' : 'none';
        document.body.classList.toggle('search-suggestions-open', hasAny);
        return hasAny;
    }

    async function renderSuggestBox(query, filterField) {
        const box = document.getElementById('search-suggest-box');
        if (!box) return;

        const cleanQ = String(query || '').trim();
        if (!cleanQ) {
            renderRecentSearchesBox();
            return;
        }

        const mySuggestSeq = (window.__readoraSuggestSeq = (window.__readoraSuggestSeq || 0) + 1);
        const localHasAny = drawSuggestDropdown(box, cleanQ, buildSuggestions(cleanQ, 'all'));
        if (localHasAny && searchResultsGrid && searchResultsGrid.querySelector('.no-books')) {
            searchResultsGrid.innerHTML = '';
        }

        if (cleanQ.length >= 2 && typeof fetchBooksPageFast === 'function') {
            try {
                const dbRes = await fetchBooksPageFast({
                    page: 1,
                    pageSize: 20,
                    search: cleanQ,
                    searchField: 'all'
                });
                if (mySuggestSeq !== window.__readoraSuggestSeq) return;
                const inp = document.getElementById('search-input');
                if (!inp || inp.value.trim() !== cleanQ) return;
                if (dbRes && Array.isArray(dbRes.books) && dbRes.books.length && window.ReadoraCatalog) {
                    books = ReadoraCatalog.mergeBooksDedupe(books, dbRes.books, normalizeBookRecord);
                    const hasSuggest = (document.activeElement === inp)
                        ? drawSuggestDropdown(box, cleanQ, buildSuggestions(cleanQ, 'all'))
                        : false;
                    if (hasSuggest && searchResultsGrid && searchResultsGrid.querySelector('.no-books')) {
                        searchResultsGrid.innerHTML = '';
                    }
                } else if (!localHasAny) {
                    const postHasAny = drawSuggestDropdown(box, cleanQ, buildSuggestions(cleanQ, 'all'));
                    if (!postHasAny) {
                        performSearch(cleanQ, { noScroll: true, skipSaveHistory: true });
                    }
                }
            } catch (_) {}
        }
    }

    function switchFilterTab(field) {
        selectedSearchField = field || 'all';
        const opts = document.getElementById('search-filter-options');
        if (!opts) return;
        opts.style.display = 'flex';
        opts.querySelectorAll('.search-filter-btn').forEach(btn => {
            const active = btn.dataset.searchField === selectedSearchField;
            btn.classList.toggle('active', active);
        });
    }

    const debouncedSuggest = debounce((query) => {
        renderSuggestBox(query, selectedSearchField || 'all');
    }, 220);

    // Wire autocomplete to search input (after DOM ready, patched in below)
    function initAutocomplete() {
        const inp = document.getElementById('search-input');
        const box = document.getElementById('search-suggest-box');
        if (!inp || !box) return;

        inp.addEventListener('input', () => {
            const q = inp.value.trim();
            if (!q) {
                box.style.display = 'none';
                document.body.classList.remove('search-suggestions-open');
                return;
            }
            debouncedSuggest(q);
        });
        inp.addEventListener('keydown', e => {
            if (e.key === 'Enter' || e.key === 'Escape') {
                box.style.display = 'none';
                document.body.classList.remove('search-suggestions-open');
            }
        });
        inp.addEventListener('blur', () => {
            setTimeout(() => {
                box.style.display = 'none';
                document.body.classList.remove('search-suggestions-open');
            }, 200);
        });
        inp.addEventListener('focus', () => { if (inp.value.trim()) debouncedSuggest(inp.value.trim()); });

        document.addEventListener('click', e => {
            if (!e.target.closest('.search-input-wrapper')) {
                box.style.display = 'none';
                document.body.classList.remove('search-suggestions-open');
            }
        });
    }
    // ── END: Animated placeholder + autocomplete ───────────────────

    // Initialize the app by fetching data first.
    document.addEventListener('DOMContentLoaded', function() {
        checkWelcomePopup(); // Check and show welcome popup
        initHeroCarousel(); // Initialize the auto-swappable hero carousel
        animSearchPlaceholder(); // Animated search placeholder
        initAutocomplete();      // Live autocomplete suggestions
        
        // Initialize critical UI listeners immediately on DOM load
        const menuToggle = document.getElementById('menu-toggle');
        const mainNav = document.getElementById('main-nav');
        
        if (menuToggle && mainNav && menuToggle.dataset.globalReady !== 'true') {
            menuToggle.dataset.globalReady = 'true';
            menuToggle.addEventListener('click', function(e) {
                e.preventDefault();
                e.stopImmediatePropagation();
                menuToggle.classList.toggle('active');
                mainNav.classList.toggle('active');
                if (!mainNav.classList.contains('active')) {
                    document.querySelectorAll('.dropdown').forEach(dropdown => dropdown.classList.remove('open'));
                }
            }, true);
            
            // Add click handlers for mobile dropdowns
            document.querySelectorAll('.dropdown > a').forEach(dropdownToggle => {
                dropdownToggle.addEventListener('click', function(e) {
                    if (window.innerWidth <= 768) {
                        e.preventDefault();
                        e.stopPropagation();
                        const dropdown = this.parentElement;
                        dropdown.classList.toggle('open');
                    }
                });
            });
        }
        
        const cartIcon = document.getElementById('cart-icon');
        if (cartIcon && cartIcon.dataset.globalReady !== 'true') {
            cartIcon.dataset.globalReady = 'true';
            const openCart = function(e) {
                e.preventDefault();
                e.stopImmediatePropagation();
                window.location.href = 'payment.html';
            };
            cartIcon.onclick = openCart;
            cartIcon.addEventListener('click', openCart, true);
        }
        
        // Start async book fetching after critical UI is initialized
        fetchBooksAndInitialize().then(() => {
            // Call handleBookUrlParam after books are loaded
            handleBookUrlParam();
        }).catch(error => {
            console.error('Error initializing app:', error);
            // Still try to handle URL parameter even if there's an error
            handleBookUrlParam();
        });
    });


// --- STOREFRONT OFFERS LOADER (read from Supabase offers where is_active = true) ---
async function loadAndRenderStorefrontOffers() {
    const sec = document.getElementById('offers-banner-section');
    const grid = document.getElementById('offers-grid');
    if (!sec || !grid || typeof fetchActiveOffersFast !== 'function') return;
    try {
        const offers = await fetchActiveOffersFast();
        if (!Array.isArray(offers) || !offers.length) {
            sec.style.display = 'none';
            grid.innerHTML = '';
            return;
        }
        grid.innerHTML = '';
        grid.classList.toggle('offers-single', offers.length === 1);
        offers.forEach(o => {
            const card = document.createElement('div');
            const theme = ['emerald', 'amber', 'blue', 'rose', 'violet'].includes(o.theme_color) ? o.theme_color : 'emerald';
            card.className = `offer-card theme-${theme}`;

            const top = document.createElement('div');
            top.className = 'offer-card-main';
            if (o.badge_text) {
                const b = document.createElement('span');
                b.className = 'offer-badge';
                b.textContent = o.badge_text;
                top.appendChild(b);
            }
            const h3 = document.createElement('h3');
            h3.className = 'offer-title';
            h3.textContent = o.title || '';
            top.appendChild(h3);

            if (o.subtitle) {
                const p = document.createElement('p');
                p.className = 'offer-subtitle';
                p.textContent = o.subtitle;
                top.appendChild(p);
            }
            card.appendChild(top);

            if (o.coupon_code) {
                const foot = document.createElement('div');
                foot.className = 'offer-footer';
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'offer-copy-pill';
                const codeStr = String(o.coupon_code).trim().toUpperCase();
                btn.innerHTML = `<i class="fas fa-ticket-alt"></i> <span>${codeStr.replace(/[<>&"']/g, '')}</span> <i class="far fa-copy" style="font-size:0.75rem;opacity:0.75;"></i>`;
                btn.onclick = () => {
                    try { navigator.clipboard?.writeText(codeStr); } catch (_) {}
                    const orig = btn.innerHTML;
                    btn.innerHTML = `<i class="fas fa-check"></i> <span>Copied ${codeStr.replace(/[<>&"']/g, '')}!</span>`;
                    setTimeout(() => { btn.innerHTML = orig; }, 1600);
                };
                foot.appendChild(btn);
                if (o.min_order_amount !== null && o.min_order_amount !== undefined) {
                    const minEl = document.createElement('div');
                    minEl.className = 'offer-min-order';
                    const minVal = Number(o.min_order_amount || 0);
                    minEl.textContent = minVal > 0 ? `Min order: ₹${minVal}` : 'Min order: ₹0 (No minimum)';
                    foot.appendChild(minEl);
                }
                card.appendChild(foot);
            }
            grid.appendChild(card);
        });
        sec.style.display = 'block';
    } catch (_) {
        sec.style.display = 'none';
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', loadAndRenderStorefrontOffers);
} else {
    loadAndRenderStorefrontOffers();
}
