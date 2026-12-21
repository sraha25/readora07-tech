/* Readora Shared Catalog UI & Share Helpers (Extracted & Deduplicated) */

/* --- Block 806d3064 --- */
document.addEventListener('DOMContentLoaded', function() {
    const menuToggle = document.getElementById('menu-toggle');
    const mainNav = document.getElementById('main-nav');

    // Single clean mobile dropdown toggle (Explore & Contact)
    document.querySelectorAll('#main-nav .dropdown > a').forEach(dropdownToggle => {
        dropdownToggle.addEventListener('click', function(e) {
            e.preventDefault();
            e.stopPropagation();
            const currentDropdown = this.parentElement;
            const willOpen = !currentDropdown.classList.contains('open');
            document.querySelectorAll('#main-nav .dropdown').forEach(d => {
                if (d !== currentDropdown) d.classList.remove('open');
            });
            currentDropdown.classList.toggle('open', willOpen);
        });
    });

    // Single clean hamburger toggle
    if (menuToggle && mainNav) {
        menuToggle.addEventListener('click', function(e) {
            e.stopPropagation();
            menuToggle.classList.toggle('active');
            mainNav.classList.toggle('active');
            if (!mainNav.classList.contains('active')) {
                document.querySelectorAll('#main-nav .dropdown').forEach(d => d.classList.remove('open'));
            }
        });
    }

    // Close menu & dropdowns when tapping outside
    document.addEventListener('click', function(e) {
        if (mainNav && menuToggle && !mainNav.contains(e.target) && !menuToggle.contains(e.target)) {
            menuToggle.classList.remove('active');
            mainNav.classList.remove('active');
            document.querySelectorAll('#main-nav .dropdown').forEach(d => d.classList.remove('open'));
        }
    });

    // Smooth scroll for in-page links (e.g. #footer)
    document.querySelectorAll('a.smooth-scroll, .dropdown-menu a').forEach(anchor => {
        anchor.addEventListener('click', function(e) {
            const targetId = this.getAttribute('href');
            if (!targetId || targetId === '#' || targetId.includes('.html')) return;
            e.preventDefault();
            const targetElement = document.querySelector(targetId);
            if (targetElement) {
                if (mainNav && mainNav.classList.contains('active')) {
                    menuToggle && menuToggle.classList.remove('active');
                    mainNav.classList.remove('active');
                }
                document.querySelectorAll('#main-nav .dropdown').forEach(d => d.classList.remove('open'));
                window.scrollTo({ top: targetElement.offsetTop - 100, behavior: 'smooth' });
            }
        });
    });
});

/* --- Block 6542aded --- */
// Share functionality
        let currentShareBookId = '';
        let currentShareTitle = '';
        let currentShareAuthor = '';

        function openShareModal(bookId, title, author) {
            const shareModal = document.getElementById('share-modal');
            const shareLinkInput = document.getElementById('share-link-input');
            if (!shareModal || !shareLinkInput || !bookId) return;
            // Set current book data
            currentShareBookId = String(bookId).trim();
            currentShareTitle = title;
            currentShareAuthor = author;
            
            // Show modal immediately for instant feedback
            shareModal.style.display = 'flex';
            shareModal.classList.add('loading');
            
            // Generate and set link asynchronously
            requestAnimationFrame(() => {
                const baseUrl = new URL('index.html', window.location.href);
                baseUrl.searchParams.set('b', window.ReadoraBookRef ? ReadoraBookRef.encode(currentShareBookId) : currentShareBookId);
                const sharedBook = allBooks.find(item => String(item.id) === String(bookId));
                const sellerId = sharedBook && (sharedBook.SellerId || sharedBook['Seller ID'] || sharedBook.sellerId || sharedBook.EmailAddress || sharedBook['Email Address']);
                if (sellerId) baseUrl.searchParams.set('seller', String(sellerId));
                const bookLink = baseUrl.href;
                
                shareLinkInput.value = bookLink;
                
                // Reset copy button text
                const btnCopyLink = document.getElementById('btn-copy-link');
                if (btnCopyLink) {
                    btnCopyLink.textContent = 'Copy';
                    btnCopyLink.classList.remove('copied');
                }
                
                // Remove loading state
                shareModal.classList.remove('loading');
            });
        }

        function closeShareModal() {
            const shareModal = document.getElementById('share-modal');
            shareModal.style.display = 'none';
        }

        // Share modal event listeners
        document.addEventListener('DOMContentLoaded', function() {
            // Close share modal
            document.querySelector('.close-share-modal').addEventListener('click', closeShareModal);
            
            // Copy link functionality
            document.getElementById('btn-copy-link').addEventListener('click', async function() {
                const shareLinkInput = document.getElementById('share-link-input');
                try {
                    await navigator.clipboard.writeText(shareLinkInput.value);
                    this.textContent = 'Copied!';
                    this.classList.add('copied');
                } catch (err) {
                    // Fallback for older browsers
                    shareLinkInput.select();
                    document.execCommand('copy');
                    this.textContent = 'Copied!';
                    this.classList.add('copied');
                }
            });
            
            // Social media share buttons
            document.getElementById('share-whatsapp').addEventListener('click', function() {
                const shareLinkInput = document.getElementById('share-link-input');
                const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(`Check out this book: ${currentShareTitle} by ${currentShareAuthor} - ${shareLinkInput.value}`)}`;
                window.open(whatsappUrl, '_blank');
            });
            
            document.getElementById('share-facebook').addEventListener('click', function() {
                const shareLinkInput = document.getElementById('share-link-input');
                const facebookUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareLinkInput.value)}`;
                window.open(facebookUrl, '_blank');
            });
            
            document.getElementById('share-instagram').addEventListener('click', function() {
                // Instagram doesn't support direct URL sharing, so we copy the link
                const shareLinkInput = document.getElementById('share-link-input');
                navigator.clipboard.writeText(shareLinkInput.value).then(() => {
                    alert('Link copied! You can now paste it in your Instagram story or bio.');
                });
            });
            
            // Close modal when clicking outside
            document.getElementById('share-modal').addEventListener('click', function(e) {
                if (e.target === this) {
                    closeShareModal();
                }
            });
        });

