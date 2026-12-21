(function() {
    const SHEET_URL = window.ReadoraConfig ? ReadoraConfig.googleAppsScript.sheetUrl : 'https://script.google.com/macros/s/AKfycbytkKNosSa4ntwBl7RqFn0JtxK4Gy8EkoiWTgaSgjl_OcMoB-25C4qmTsWCbx46oRn-XQ/exec';
    const CACHE_KEY = window.ReadoraConfig ? ReadoraConfig.storage.books : 'readoraBooks';
    const VERSION_KEY = window.ReadoraConfig ? ReadoraConfig.storage.booksVersion : 'readoraBooksVersion';

    function normalizeTextField(value) {
        return typeof value === 'string'
            ? value.normalize('NFKC')
                .replace(/\u09A1\u09BC/g, '\u09DC')
                .replace(/\u09A2\u09BC/g, '\u09DD')
                .replace(/\u09AF\u09BC/g, '\u09DF')
                .replace(/\s+/g, ' ')
                .trim()
            : value;
    }

    function processBooks(rawData) {
        const list = Array.isArray(rawData) ? rawData : (rawData && rawData.books ? rawData.books : []);
        return list.map((book, index) => {
            let uniqueId = book.id || book.ID || book.Id || book['Book ID'] || book.BookId || book['Seller Book ID'];
            if (!uniqueId) {
                const sellerPart = (book.SellerId || book['Seller ID'] || book.EmailAddress || book['Email Address'] || 'book').toString().toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 24);
                const titlePart = (book['Book Title'] || book.title || book.Title || 'item').toString().toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 24);
                uniqueId = `${sellerPart}-${titlePart}`;
            }
            return {
                ...book,
                id: uniqueId.toString(),
                title: normalizeTextField(book.title || book.Title),
                author: normalizeTextField(book.author || book.Author),
                publication: normalizeTextField(book.publication || book.Publication || book.publisher || book.Publisher),
                category: normalizeTextField(book.category || book.Category),
                language: normalizeTextField(book.language || book.Language),
                status: normalizeTextField(book.status || book.Status || book['Book Status'] || book['book status']),
                description: normalizeTextField(book.description || book.Description),
                frontImg: book.frontImg || book['Front Img'] || book.img
            };
        });
    }

    function getCachedBooks() {
        try {
            const cached = JSON.parse(localStorage.getItem(CACHE_KEY));
            const version = localStorage.getItem(VERSION_KEY);
            const hasValidIds = cached && cached.length > 0 && cached.every(b => b.id && String(b.id).length > 5);
            if (cached && hasValidIds && (version === '2' || version === '3' || version === '4')) {
                const processed = processBooks(cached);
                if (version !== '4') saveBooks(processed);
                return processed;
            }
        } catch (e) {
            console.warn('ReadoraBooksLoader: cache read failed', e);
        }
        return [];
    }

    async function getCachedBooksAsync() {
        if (window.ReadoraStorage) {
            try {
                const cached = await ReadoraStorage.get(CACHE_KEY);
                const version = await ReadoraStorage.get(VERSION_KEY);
                const hasValidIds = Array.isArray(cached) && cached.length > 0 && cached.every(b => b.id && String(b.id).length > 0);
                if (cached && hasValidIds && version === '6') {
                    return processBooks(cached);
                }
            } catch (e) {
                console.warn('ReadoraBooksLoader: IndexedDB cache read failed', e);
            }
        }

        return new Promise((resolve) => {
            setTimeout(() => resolve(getCachedBooks()), 0);
        });
    }

    async function saveBooks(books) {
        if (window.ReadoraStorage) {
            try {
                await ReadoraStorage.set(CACHE_KEY, books);
                await ReadoraStorage.set(VERSION_KEY, '6');
                localStorage.removeItem(CACHE_KEY);
                localStorage.removeItem(VERSION_KEY);
                return;
            } catch (e) {
                console.warn('ReadoraBooksLoader: IndexedDB cache write failed', e);
            }
        }

        localStorage.setItem(CACHE_KEY, JSON.stringify(books));
        localStorage.setItem(VERSION_KEY, '6');
    }

    async function fetchFreshBooks() {
        let data;
        if (typeof fetchBooksPageFast === 'function') {
            const pageRes = await fetchBooksPageFast({ page: 1, pageSize: 40 });
            data = (pageRes && Array.isArray(pageRes.books)) ? pageRes.books : [];
        } else if (typeof fetchAllBooksFormattedForWeb === 'function') {
            data = await fetchAllBooksFormattedForWeb();
        } else {
            const booksUrl = window.ReadoraConfig && typeof ReadoraConfig.getBooksUrl === 'function'
                ? ReadoraConfig.getBooksUrl('all')
                : `${SHEET_URL}?action=getStoreBooks&type=all`;
            const response = await fetch(booksUrl, { cache: 'no-store' });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            data = await response.json();
            if (data && data.error) throw new Error(data.error);
        }
        const processed = processBooks(data);
        await saveBooks(processed);
        return processed;
    }

    /**
     * Loads books: returns cache immediately, then fetches fresh data in background.
     * @param {{ onBooks?: (books: object[]) => void }} options
     * @returns {Promise<object[]>}
     */
    async function loadBooks(options) {
        const onBooks = options && typeof options.onBooks === 'function' ? options.onBooks : null;
        const cached = await getCachedBooksAsync();
        if (cached.length && onBooks) onBooks(cached);

        try {
            const fresh = await fetchFreshBooks();
            if (onBooks) onBooks(fresh);
            return fresh;
        } catch (error) {
            console.error('ReadoraBooksLoader: fetch failed', error);
            return cached;
        }
    }

    window.ReadoraBooksLoader = {
        SHEET_URL,
        getCachedBooks,
        getCachedBooksAsync,
        fetchFreshBooks,
        loadBooks,
        processBooks,
        saveBooks
    };
})();
