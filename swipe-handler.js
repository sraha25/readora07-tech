// Swipe Handler for the Book Details modal

(function() {
    const SWIPE_THRESHOLD = 80;
    const FLICK_DISTANCE_THRESHOLD = 42;
    const FLICK_VELOCITY_THRESHOLD = 0.35; // px/ms
    const VERTICAL_CANCEL_THRESHOLD = 40;
    const BOUNDARY_HINT_DRAG_THRESHOLD = 45;
    const MAX_TILT_Z_DEG = 13;
    const MAX_TILT_Y_DEG = 11;
    const STACK_REST_OFFSET_X = 16;
    const STACK_REST_ROTATE_Z_DEG = 6;
    const STACK_REST_ROTATE_Y_DEG = 10;
    const STACK_REST_Z = -36;
    const STACK_REST_SCALE = 0.92;
    const SWIPE_ANIM_MS = 290;

    let activeSwipe = null;
    let activeBookId = '';
    let swipeHintTimer = null;
    let boundaryMsgTimer = null;
    let suppressNextSwipeHint = false;

    function isMobileView() {
        return window.innerWidth <= 768;
    }

    function rememberCurrentBook(bookId) {
        activeBookId = bookId == null ? '' : String(bookId);

        const modalAddButton = document.getElementById('modal-add-btn');
        if (modalAddButton) {
            modalAddButton.dataset.id = activeBookId;
        }
    }

    function getPoint(event) {
        return event.touches ? event.touches[0] : event;
    }

    function ensureSwipeHintStyles() {
        if (!document.getElementById('readora-swipe-hint-style')) {
            const hintStyle = document.createElement('style');
            hintStyle.id = 'readora-swipe-hint-style';
            hintStyle.textContent = `
                .readora-swipe-hint {
                    position: fixed;
                    left: 50%;
                    bottom: 22px;
                    transform: translate(-50%, 8px);
                    max-width: min(90vw, 330px);
                    z-index: 200100;
                    background: rgba(255, 255, 255, 0.96);
                    color: #2d3436;
                    border: 1px solid #dfd3c3;
                    padding: 9px 15px;
                    border-radius: 999px;
                    box-shadow: 0 8px 24px rgba(15, 23, 42, 0.12);
                    backdrop-filter: blur(8px);
                    -webkit-backdrop-filter: blur(8px);
                    font-size: 12.5px;
                    font-weight: 500;
                    line-height: 1.4;
                    text-align: center;
                    opacity: 0;
                    pointer-events: none;
                    transition: opacity 0.22s ease, transform 0.22s ease;
                }
                .readora-swipe-hint.show {
                    opacity: 1;
                    transform: translate(-50%, 0);
                }
                .readora-swipe-boundary-msg {
                    position: fixed;
                    left: 50%;
                    top: 68px;
                    transform: translate(-50%, -8px);
                    width: min(90vw, 350px);
                    z-index: 200110;
                    display: flex;
                    align-items: center;
                    gap: 10px;
                    background: #fffdf9;
                    color: #2d3436;
                    border: 1px solid #dfd3c3;
                    border-left: 4px solid #8b6f4e;
                    padding: 11px 14px;
                    border-radius: 12px;
                    box-shadow: 0 10px 28px rgba(15, 23, 42, 0.14);
                    font-size: 13px;
                    font-weight: 500;
                    line-height: 1.4;
                    text-align: left;
                    opacity: 0;
                    pointer-events: none;
                    transition: opacity 0.22s ease, transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
                }
                .readora-swipe-boundary-msg.show {
                    opacity: 1;
                    transform: translate(-50%, 0);
                }
                .readora-swipe-boundary-icon {
                    flex: 0 0 auto;
                    width: 24px;
                    height: 24px;
                    border-radius: 50%;
                    background: #f5efe6;
                    color: #8b6f4e;
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    font-size: 13px;
                    font-weight: 700;
                }
            `;
            document.head.appendChild(hintStyle);
        }

        if (!document.getElementById('readora-swipe-stack-style')) {
            const stackStyle = document.createElement('style');
            stackStyle.id = 'readora-swipe-stack-style';
            stackStyle.textContent = `
                @media (max-width: 768px) {
                    #book-details-modal .modal-body.readora-swipe-host {
                        position: relative;
                        overflow-x: hidden;
                        padding: 14px 18px;
                        background: radial-gradient(circle at 50% 35%, #f1f5f9 0%, #e2e8f0 100%);
                        perspective: 1200px;
                        perspective-origin: 50% 50%;
                    }
                    #book-details-content.readora-swipe-card {
                        position: relative;
                        z-index: 3;
                        padding: 14px;
                        border-radius: 16px;
                        background: #ffffff;
                        box-shadow: 0 12px 28px rgba(15, 23, 42, 0.14), 0 2px 8px rgba(15, 23, 42, 0.08);
                        transform-origin: 50% 82%;
                        transform-style: preserve-3d;
                        backface-visibility: hidden;
                    }
                    #book-details-content.readora-swipe-card.is-dragging {
                        box-shadow: 0 20px 42px rgba(15, 23, 42, 0.22), 0 6px 14px rgba(15, 23, 42, 0.12);
                    }
                    .readora-swipe-stack-layer {
                        position: absolute;
                        inset: 14px 18px;
                        pointer-events: none;
                        z-index: 1;
                        transform-style: preserve-3d;
                    }
                    .readora-swipe-stack-card {
                        position: absolute;
                        inset: 0;
                        border-radius: 16px;
                        background: linear-gradient(155deg, #cbd5e1 0%, #94a3b8 100%);
                        border: 1px solid rgba(255, 255, 255, 0.55);
                        box-shadow: 0 10px 24px rgba(15, 23, 42, 0.16), inset 0 1px 0 rgba(255, 255, 255, 0.45);
                        transform-origin: 50% 85%;
                        opacity: 0;
                        transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.22s ease, background 0.22s ease;
                        will-change: transform, opacity;
                    }
                    .readora-swipe-stack-card.is-visible {
                        opacity: 0.9;
                    }
                    .readora-swipe-stack-card--prev {
                        transform: translate3d(-${STACK_REST_OFFSET_X}px, 6px, ${STACK_REST_Z}px) rotateY(${STACK_REST_ROTATE_Y_DEG}deg) rotateZ(-${STACK_REST_ROTATE_Z_DEG}deg) scale(${STACK_REST_SCALE});
                    }
                    .readora-swipe-stack-card--next {
                        transform: translate3d(${STACK_REST_OFFSET_X}px, 6px, ${STACK_REST_Z}px) rotateY(-${STACK_REST_ROTATE_Y_DEG}deg) rotateZ(${STACK_REST_ROTATE_Z_DEG}deg) scale(${STACK_REST_SCALE});
                    }
                    .readora-swipe-ghost {
                        position: absolute;
                        z-index: 5;
                        padding: 14px;
                        border-radius: 16px;
                        background: #ffffff;
                        box-shadow: 0 20px 42px rgba(15, 23, 42, 0.22), 0 6px 14px rgba(15, 23, 42, 0.12);
                        transform-origin: 50% 82%;
                        transform-style: preserve-3d;
                        backface-visibility: hidden;
                        pointer-events: none;
                        will-change: transform, opacity;
                    }
                }
            `;
            document.head.appendChild(stackStyle);
        }
    }

    function getBoundaryMessage(direction) {
        const ctx = window.__readoraActiveListContext;
        if (ctx && ctx.mode === 'search') {
            if (direction > 0) {
                if (ctx.field === 'author') return 'No books available from the author.';
                if (ctx.field === 'shop') return 'No books available from the seller.';
                if (ctx.field === 'publication') return 'No books available from the publication.';
                return 'No more books available for this search.';
            }
            if (ctx.field === 'author') return 'You are on the first book from the author.';
            if (ctx.field === 'shop') return 'You are on the first book from the seller.';
            if (ctx.field === 'publication') return 'You are on the first book from the publication.';
            return 'You are on the first book of this search.';
        }
        const path = (window.location.pathname || '').toLowerCase();
        if (path.includes('authors')) {
            return direction > 0 ? 'No books available from the author.' : 'You are on the first book from the author.';
        }
        if (path.includes('sellers')) {
            return direction > 0 ? 'No books available from the seller.' : 'You are on the first book from the seller.';
        }
        if (path.includes('publications')) {
            return direction > 0 ? 'No books available from the publication.' : 'You are on the first book from the publication.';
        }
        return direction > 0 ? 'No more books in this category.' : 'You are on the first book of this category.';
    }

    function showBoundaryMessage(customText) {
        if (!isMobileView()) return;

        ensureSwipeHintStyles();

        let msg = document.getElementById('readora-swipe-boundary-msg');
        if (!msg) {
            msg = document.createElement('div');
            msg.id = 'readora-swipe-boundary-msg';
            msg.className = 'readora-swipe-boundary-msg';
            msg.setAttribute('role', 'status');
            msg.setAttribute('aria-live', 'polite');

            const icon = document.createElement('span');
            icon.className = 'readora-swipe-boundary-icon';
            icon.setAttribute('aria-hidden', 'true');
            icon.textContent = 'i';

            const text = document.createElement('span');
            text.className = 'readora-swipe-boundary-text';

            msg.appendChild(icon);
            msg.appendChild(text);
            document.body.appendChild(msg);
        }

        const textEl = msg.querySelector('.readora-swipe-boundary-text');
        if (textEl) {
            textEl.textContent = customText || 'Please switch to a different category to display books from other categories.';
        }

        clearTimeout(boundaryMsgTimer);
        requestAnimationFrame(() => msg.classList.add('show'));
        boundaryMsgTimer = setTimeout(() => {
            msg.classList.remove('show');
            setTimeout(() => {
                if (!msg.classList.contains('show')) msg.remove();
            }, 220);
        }, 3200);
    }

    function resolveCardBackground(panel) {
        const bg = window.getComputedStyle(panel).backgroundColor;
        if (bg && bg !== 'transparent' && bg !== 'rgba(0, 0, 0, 0)') {
            return bg;
        }
        return '#ffffff';
    }

    function ensureStackLayer(panel) {
        const host = panel.parentElement;
        if (!host) return null;

        ensureSwipeHintStyles();
        host.classList.add('readora-swipe-host');
        panel.classList.add('readora-swipe-card');

        let layer = host.querySelector('.readora-swipe-stack-layer');
        if (!layer) {
            layer = document.createElement('div');
            layer.className = 'readora-swipe-stack-layer';
            layer.setAttribute('aria-hidden', 'true');

            const prevCard = document.createElement('div');
            prevCard.className = 'readora-swipe-stack-card readora-swipe-stack-card--prev';

            const nextCard = document.createElement('div');
            nextCard.className = 'readora-swipe-stack-card readora-swipe-stack-card--next';

            layer.appendChild(prevCard);
            layer.appendChild(nextCard);
            host.insertBefore(layer, panel);
        }

        return layer;
    }

    function syncStackCards(panel) {
        if (!panel || !isMobileView()) return;
        const layer = ensureStackLayer(panel);
        if (!layer) return;

        const prevCard = layer.querySelector('.readora-swipe-stack-card--prev');
        const nextCard = layer.querySelector('.readora-swipe-stack-card--next');
        const canPage = isMobileView() && window.ReadoraPaging && typeof window.ReadoraPaging.shiftMobilePageForSwipe === 'function';
        const hasPrev = Boolean(getAdjacentBookId(-1, false)) || !!canPage;
        const hasNext = Boolean(getAdjacentBookId(1, false)) || !!canPage;

        if (prevCard) {
            prevCard.classList.toggle('is-visible', hasPrev);
            prevCard.style.transition = '';
            prevCard.style.transform = '';
            prevCard.style.opacity = '';
        }
        if (nextCard) {
            nextCard.classList.toggle('is-visible', hasNext);
            nextCard.style.transition = '';
            nextCard.style.transform = '';
            nextCard.style.opacity = '';
        }
    }

    function updateStackProgress(panel, deltaX, hasPrev, hasNext) {
        const layer = panel.parentElement?.querySelector('.readora-swipe-stack-layer');
        if (!layer) return;

        const prevCard = layer.querySelector('.readora-swipe-stack-card--prev');
        const nextCard = layer.querySelector('.readora-swipe-stack-card--next');
        const progress = Math.min(1, Math.abs(deltaX) / SWIPE_THRESHOLD);

        if (deltaX < 0 && nextCard && hasNext) {
            nextCard.style.transition = 'none';
            const tx = STACK_REST_OFFSET_X * (1 - progress);
            const ty = 6 * (1 - progress);
            const tz = STACK_REST_Z * (1 - progress);
            const rotY = -STACK_REST_ROTATE_Y_DEG * (1 - progress);
            const rotZ = STACK_REST_ROTATE_Z_DEG * (1 - progress);
            const sc = STACK_REST_SCALE + (1 - STACK_REST_SCALE) * progress;
            nextCard.style.transform = `translate3d(${tx}px, ${ty}px, ${tz}px) rotateY(${rotY}deg) rotateZ(${rotZ}deg) scale(${sc})`;
            nextCard.style.opacity = String(0.9 + 0.1 * progress);
            if (prevCard && hasPrev) {
                prevCard.style.transition = 'none';
                prevCard.style.opacity = String(0.9 * (1 - progress * 0.45));
            }
        } else if (deltaX > 0 && prevCard && hasPrev) {
            prevCard.style.transition = 'none';
            const tx = -STACK_REST_OFFSET_X * (1 - progress);
            const ty = 6 * (1 - progress);
            const tz = STACK_REST_Z * (1 - progress);
            const rotY = STACK_REST_ROTATE_Y_DEG * (1 - progress);
            const rotZ = -STACK_REST_ROTATE_Z_DEG * (1 - progress);
            const sc = STACK_REST_SCALE + (1 - STACK_REST_SCALE) * progress;
            prevCard.style.transform = `translate3d(${tx}px, ${ty}px, ${tz}px) rotateY(${rotY}deg) rotateZ(${rotZ}deg) scale(${sc})`;
            prevCard.style.opacity = String(0.9 + 0.1 * progress);
            if (nextCard && hasNext) {
                nextCard.style.transition = 'none';
                nextCard.style.opacity = String(0.9 * (1 - progress * 0.45));
            }
        }
    }

    function resetStackCards(panel) {
        const layer = panel.parentElement?.querySelector('.readora-swipe-stack-layer');
        if (!layer) return;
        layer.querySelectorAll('.readora-swipe-stack-card').forEach(card => {
            card.style.transition = '';
            card.style.transform = '';
            card.style.opacity = '';
        });
    }

    function showSwipeHint(customText, durationMs) {
        if (!isMobileView()) return;

        ensureSwipeHintStyles();

        let hint = document.getElementById('readora-swipe-hint');
        if (!hint) {
            hint = document.createElement('div');
            hint.id = 'readora-swipe-hint';
            hint.className = 'readora-swipe-hint';
            document.body.appendChild(hint);
        }

        if (customText) {
            hint.textContent = customText;
        } else {
            hint.innerHTML = '&#8592; Swipe left for next &bull; Swipe right for previous &#8594;';
        }
        clearTimeout(swipeHintTimer);

        requestAnimationFrame(() => hint.classList.add('show'));
        swipeHintTimer = setTimeout(() => {
            hint.classList.remove('show');
            setTimeout(() => {
                if (!hint.classList.contains('show')) hint.remove();
            }, 220);
        }, typeof durationMs === 'number' ? durationMs : 3000);
    }

    function hideSwipeHint() {
        clearTimeout(swipeHintTimer);
        const hint = document.getElementById('readora-swipe-hint');
        if (!hint) return;
        hint.classList.remove('show');
        setTimeout(() => {
            if (!hint.classList.contains('show')) hint.remove();
        }, 220);
    }

    function resetBookDetailsScroll() {
        const modalBody = document.querySelector('#book-details-modal .modal-body');
        const panel = document.getElementById('book-details-content');

        requestAnimationFrame(() => {
            if (modalBody) modalBody.scrollTop = 0;
            if (panel) panel.scrollTop = 0;
        });
    }

    function getCurrentBookId() {
        const detailsButton = document.getElementById('details-add-to-cart-btn');
        if (detailsButton?.dataset.id) return String(detailsButton.dataset.id);

        const modalAddButton = document.getElementById('modal-add-btn');
        if (modalAddButton?.dataset.id) return String(modalAddButton.dataset.id);

        return activeBookId;
    }

    function getSwipeBookIds(currentId) {
        // 1. STRICT MATCH: Uses the globally tracked active filter array
        // (Solves the issue where it swipes through unrelated books)
        if (window.currentFilteredBooks && window.currentFilteredBooks.length > 0) {
            const ids = window.currentFilteredBooks.map(b => String(b.id));
            if (ids.includes(currentId)) return ids;
        }

        // 2. FALLBACK: Use whatever buttons are currently visible on screen
        const buttons = Array.from(document.querySelectorAll('.book-card .add-to-cart-btn[data-id]'));
        const pageIds = [];
        buttons.forEach(button => {
            const card = button.closest('.book-card');
            const modal = button.closest('.modal');
            if (!card || (modal && modal.id === 'book-details-modal')) return;
            const id = String(button.dataset.id);
            if (id && !pageIds.includes(id)) pageIds.push(id);
        });

        if (pageIds.includes(currentId)) return pageIds;
        return [];
    }

    function getAdjacentBookId(direction, allowPaging = true) {
        const currentId = getCurrentBookId();
        if (!currentId) return '';

        const ids = getSwipeBookIds(currentId);
        const currentIndex = ids.indexOf(currentId);
        if (currentIndex !== -1) {
            const nextIndex = currentIndex + direction;
            if (ids.length > 1 && nextIndex >= 0 && nextIndex < ids.length) return ids[nextIndex];
        }

        if (allowPaging && window.ReadoraPaging && typeof window.ReadoraPaging.shiftMobilePageForSwipe === 'function') {
            return window.ReadoraPaging.shiftMobilePageForSwipe(direction, currentId) || '';
        }

        return '';
    }

    function openAdjacentBook(direction, adjacentId) {
        adjacentId = adjacentId || getAdjacentBookId(direction);
        if (!adjacentId) return false;

        rememberCurrentBook(adjacentId);
        suppressNextSwipeHint = true;
        if (direction > 0 && window.ReadoraPaging && typeof window.ReadoraPaging.prefetchMobileSwipeIfNeeded === 'function') {
            window.ReadoraPaging.prefetchMobileSwipeIfNeeded(adjacentId);
        }

        if (typeof window.showExerciseDetails === 'function' && window.exerciseCopies?.some(c => String(c.id) === adjacentId)) {
            window.showExerciseDetails(adjacentId);
        } else if (typeof window.showBookDetails === 'function') {
            window.showBookDetails(adjacentId);
        }
        return true;
    }

    function resetDetailsPanel(panel) {
        panel.classList.remove('is-dragging');
        panel.style.transition = '';
        panel.style.transform = '';
        panel.style.opacity = '';
        panel.style.willChange = '';
        panel.style.filter = '';
        panel.style.visibility = '';
        resetStackCards(panel);
    }

    function createSwipeGhost(panel, currentTransform) {
        const host = panel.parentElement;
        if (!host) return null;

        const ghost = panel.cloneNode(true);
        ghost.removeAttribute('id');
        ghost.dataset.swipeGhost = 'true';
        ghost.className = 'readora-swipe-ghost';
        ghost.style.top = `${panel.offsetTop}px`;
        ghost.style.left = `${panel.offsetLeft}px`;
        ghost.style.width = `${panel.offsetWidth}px`;
        ghost.style.height = `${panel.offsetHeight}px`;
        ghost.style.backgroundColor = resolveCardBackground(panel);
        ghost.style.transform = currentTransform || 'translate3d(0, 0, 16px) rotateY(0deg) rotateZ(0deg)';
        ghost.style.opacity = '1';

        host.appendChild(ghost);
        return ghost;
    }

    function animateToAdjacentBook(panel, direction, currentDeltaX, boundaryAlreadyShown, preResolvedId) {
        const adjacentOrPromise = preResolvedId || getAdjacentBookId(direction);
        if (adjacentOrPromise && typeof adjacentOrPromise.then === 'function') {
            panel.style.transition = 'transform 0.18s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.16s ease';
            panel.style.transform = 'translate3d(0, 0, 0) rotateY(0deg) rotateZ(0deg)';
            panel.style.opacity = '0.88';
            resetStackCards(panel);
            showSwipeHint('Loading next page...', 4000);
            adjacentOrPromise.then(resolvedId => {
                hideSwipeHint();
                panel.style.opacity = '1';
                if (resolvedId) {
                    animateToAdjacentBook(panel, direction, currentDeltaX, false, String(resolvedId));
                } else if (!boundaryAlreadyShown) {
                    showBoundaryMessage(getBoundaryMessage(direction));
                }
            }).catch(() => {
                hideSwipeHint();
                panel.style.opacity = '1';
                if (!boundaryAlreadyShown) {
                    showBoundaryMessage(getBoundaryMessage(direction));
                }
            });
            return;
        }
        const adjacentId = adjacentOrPromise;
        if (!adjacentId) {
            if (!boundaryAlreadyShown) {
                showBoundaryMessage(getBoundaryMessage(direction));
            }
            panel.style.transition = 'transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.2s ease';
            panel.style.transform = 'translate3d(0, 0, 0) rotateY(0deg) rotateZ(0deg)';
            panel.style.opacity = '1';
            resetStackCards(panel);
            setTimeout(() => resetDetailsPanel(panel), 280);
            return;
        }

        const currentTransform = panel.style.transform || 'translate3d(0, 0, 16px) rotateY(0deg) rotateZ(0deg)';
        const ghost = createSwipeGhost(panel, currentTransform);

        // Render the next book into the underlying card immediately so there is no blank gap.
        resetDetailsPanel(panel);
        openAdjacentBook(direction, adjacentId);

        // Fly the swiped-away card off-screen with 3D tilt.
        if (ghost && typeof ghost.animate === 'function') {
            const exitX = direction > 0 ? -Math.max(window.innerWidth * 0.95, 360) : Math.max(window.innerWidth * 0.95, 360);
            const exitY = -32;
            const exitTiltZ = direction > 0 ? -20 : 20;
            const exitTiltY = direction > 0 ? -18 : 18;
            const startTiltZ = Math.max(-MAX_TILT_Z_DEG, Math.min(MAX_TILT_Z_DEG, (currentDeltaX || 0) * 0.055));
            const startTiltY = Math.max(-MAX_TILT_Y_DEG, Math.min(MAX_TILT_Y_DEG, (currentDeltaX || 0) * 0.045));
            const startX = (currentDeltaX || 0) * 0.9;
            const startY = -Math.min(18, Math.abs(currentDeltaX || 0) * 0.06);

            const ghostAnim = ghost.animate(
                [
                    { transform: `translate3d(${startX}px, ${startY}px, 16px) rotateY(${startTiltY}deg) rotateZ(${startTiltZ}deg)`, opacity: 1 },
                    { transform: `translate3d(${exitX}px, ${exitY}px, 40px) rotateY(${exitTiltY}deg) rotateZ(${exitTiltZ}deg)`, opacity: 0 }
                ],
                { duration: SWIPE_ANIM_MS, easing: 'cubic-bezier(0.22, 0.85, 0.36, 1)', fill: 'forwards' }
            );
            ghostAnim.onfinish = () => ghost.remove();
            setTimeout(() => {
                if (ghost.isConnected) ghost.remove();
            }, SWIPE_ANIM_MS + 60);
        } else if (ghost) {
            ghost.remove();
        }

        // Bring the incoming book card forward from its 3D fanned stack position to center.
        if (typeof panel.animate === 'function') {
            const enterX = direction > 0 ? STACK_REST_OFFSET_X : -STACK_REST_OFFSET_X;
            const enterTiltZ = direction > 0 ? STACK_REST_ROTATE_Z_DEG : -STACK_REST_ROTATE_Z_DEG;
            const enterTiltY = direction > 0 ? -STACK_REST_ROTATE_Y_DEG : STACK_REST_ROTATE_Y_DEG;
            panel.animate(
                [
                    {
                        transform: `translate3d(${enterX}px, 6px, ${STACK_REST_Z}px) rotateY(${enterTiltY}deg) rotateZ(${enterTiltZ}deg) scale(${STACK_REST_SCALE})`,
                        opacity: 0.85
                    },
                    {
                        transform: 'translate3d(0, 0, 0) rotateY(0deg) rotateZ(0deg) scale(1)',
                        opacity: 1
                    }
                ],
                { duration: SWIPE_ANIM_MS, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
            );
        }
    }

    function attachBookDetailsSwipe() {
        const panel = document.getElementById('book-details-content');
        const modal = document.getElementById('book-details-modal');
        if (!panel || !modal || panel.dataset.swipeReady === 'true') return;

        panel.dataset.swipeReady = 'true';
        panel.style.touchAction = 'pan-y';
        ensureStackLayer(panel);
        syncStackCards(panel);

        const onStart = (event) => {
            if (!isMobileView() || !event.type.startsWith('touch')) return;
            if (event.target.closest('button, a, input, textarea, select')) return;
            if (document.querySelector('[data-swipe-ghost="true"]')) return;

            const point = getPoint(event);
            activeSwipe = {
                startX: point.clientX,
                startY: point.clientY,
                currentX: point.clientX,
                currentY: point.clientY,
                startTime: Date.now(),
                isHorizontal: false,
                isCancelled: false,
                boundaryNoticeShown: false,
                hasPrev: Boolean(getAdjacentBookId(-1, false)) || !!(isMobileView() && window.ReadoraPaging && typeof window.ReadoraPaging.shiftMobilePageForSwipe === 'function'),
                hasNext: Boolean(getAdjacentBookId(1, false)) || !!(isMobileView() && window.ReadoraPaging && typeof window.ReadoraPaging.shiftMobilePageForSwipe === 'function')
            };
        };

        const onMove = (event) => {
            if (!activeSwipe) return;

            const point = getPoint(event);
            activeSwipe.currentX = point.clientX;
            activeSwipe.currentY = point.clientY;

            const deltaX = activeSwipe.currentX - activeSwipe.startX;
            const deltaY = activeSwipe.currentY - activeSwipe.startY;

            if (!activeSwipe.isHorizontal && Math.abs(deltaY) > VERTICAL_CANCEL_THRESHOLD && Math.abs(deltaY) > Math.abs(deltaX)) {
                activeSwipe.isCancelled = true;
                resetDetailsPanel(panel);
                return;
            }

            if (Math.abs(deltaX) > Math.abs(deltaY) && Math.abs(deltaX) > 10) {
                activeSwipe.isHorizontal = true;
                if (event.cancelable) event.preventDefault();

                const direction = deltaX < 0 ? 1 : -1;
                const canMoveInDirection = direction > 0 ? activeSwipe.hasNext : activeSwipe.hasPrev;
                const resistance = canMoveInDirection ? 0.9 : 0.25;
                const moveX = deltaX * resistance;
                const moveY = -Math.min(18, Math.abs(deltaX) * 0.06);
                const tiltZ = Math.max(-MAX_TILT_Z_DEG, Math.min(MAX_TILT_Z_DEG, deltaX * 0.055 * (canMoveInDirection ? 1 : 0.35)));
                const tiltY = Math.max(-MAX_TILT_Y_DEG, Math.min(MAX_TILT_Y_DEG, deltaX * 0.045 * (canMoveInDirection ? 1 : 0.35)));

                panel.classList.add('is-dragging');
                panel.style.transition = 'none';
                panel.style.willChange = 'transform, opacity';
                panel.style.transform = `translate3d(${moveX}px, ${moveY}px, 16px) rotateY(${tiltY}deg) rotateZ(${tiltZ}deg)`;

                if (!canMoveInDirection && !activeSwipe.boundaryNoticeShown && Math.abs(deltaX) >= BOUNDARY_HINT_DRAG_THRESHOLD) {
                    const hasPagingHandler = window.ReadoraPaging && typeof window.ReadoraPaging.shiftMobilePageForSwipe === 'function';
                    if (!hasPagingHandler) {
                        activeSwipe.boundaryNoticeShown = true;
                        showBoundaryMessage();
                    }
                }

                updateStackProgress(panel, deltaX, activeSwipe.hasPrev, activeSwipe.hasNext);
            }
        };

        const onEnd = () => {
            if (!activeSwipe) return;

            const deltaX = activeSwipe.currentX - activeSwipe.startX;
            const elapsed = Math.max(1, Date.now() - activeSwipe.startTime);
            const velocity = Math.abs(deltaX) / elapsed;
            const isFlick = Math.abs(deltaX) >= FLICK_DISTANCE_THRESHOLD && velocity >= FLICK_VELOCITY_THRESHOLD;
            const shouldSwipe = !activeSwipe.isCancelled && activeSwipe.isHorizontal && (Math.abs(deltaX) >= SWIPE_THRESHOLD || isFlick);
            const boundaryShown = activeSwipe.boundaryNoticeShown;
            activeSwipe = null;

            if (shouldSwipe) {
                animateToAdjacentBook(panel, deltaX < 0 ? 1 : -1, deltaX, boundaryShown);
            } else {
                panel.style.transition = 'transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.2s ease';
                panel.style.transform = 'translate3d(0, 0, 0) rotateY(0deg) rotateZ(0deg)';
                panel.style.opacity = '1';
                resetStackCards(panel);
                setTimeout(() => resetDetailsPanel(panel), 280);
            }
        };

        const onCancel = () => {
            activeSwipe = null;
            panel.style.transition = 'transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.2s ease';
            panel.style.transform = 'translate3d(0, 0, 0) rotateY(0deg) rotateZ(0deg)';
            panel.style.opacity = '1';
            resetStackCards(panel);
            setTimeout(() => resetDetailsPanel(panel), 280);
        };

        panel.addEventListener('touchstart', onStart, { passive: true });
        window.addEventListener('touchmove', onMove, { passive: false });
        window.addEventListener('touchend', onEnd);
        window.addEventListener('touchcancel', onCancel);
        window.addEventListener('blur', onCancel);
    }

    function wrapDetailsOpeners() {
        if (typeof window.showBookDetails === 'function' && window.showBookDetails.swipeWrapped !== true) {
            const originalShowBookDetails = window.showBookDetails;
            window.showBookDetails = function(bookId, ...rest) {
                rememberCurrentBook(bookId);
                const result = originalShowBookDetails.call(this, bookId, ...rest);
                const panel = document.getElementById('book-details-content');
                if (panel) syncStackCards(panel);
                resetBookDetailsScroll();
                if (suppressNextSwipeHint) suppressNextSwipeHint = false;
                else showSwipeHint();
                return result;
            };
            window.showBookDetails.swipeWrapped = true;
        }

        if (typeof window.showExerciseDetails === 'function' && window.showExerciseDetails.swipeWrapped !== true) {
            const originalShowExerciseDetails = window.showExerciseDetails;
            window.showExerciseDetails = function(copyId, ...rest) {
                rememberCurrentBook(copyId);
                const result = originalShowExerciseDetails.call(this, copyId, ...rest);
                const panel = document.getElementById('book-details-content');
                if (panel) syncStackCards(panel);
                resetBookDetailsScroll();
                if (suppressNextSwipeHint) suppressNextSwipeHint = false;
                else showSwipeHint();
                return result;
            };
            window.showExerciseDetails.swipeWrapped = true;
        }
    }

    document.addEventListener('DOMContentLoaded', attachBookDetailsSwipe);
    document.addEventListener('DOMContentLoaded', wrapDetailsOpeners);
    wrapDetailsOpeners();
})();
