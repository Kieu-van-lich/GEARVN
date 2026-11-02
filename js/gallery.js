/* ==========================================================================
   SONANCE — ARC-01 | HORIZONTALLY DRAGGABLE & SWIPEABLE EDITORIAL GALLERY
   ========================================================================== */

(function (global) {
  'use strict';

  const SONANCE = (global.SONANCE = global.SONANCE || {});

  function initGallery() {
    const viewport = document.getElementById('gallery-viewport');
    const prevBtn = document.getElementById('gallery-prev');
    const nextBtn = document.getElementById('gallery-next');
    const counterEl = document.getElementById('gallery-counter');
    const progressBar = document.getElementById('gallery-progress-bar');

    if (!viewport) return;

    const cards = Array.from(viewport.querySelectorAll('.gallery-card'));
    const totalCards = cards.length;

    let isDown = false;
    let startX = 0;
    let startScrollLeft = 0;
    let velocity = 0;
    let lastPageX = 0;
    let momentumId = null;

    function updateGalleryHUD() {
      const maxScroll = Math.max(1, viewport.scrollWidth - viewport.clientWidth);
      const ratio = Math.max(0, Math.min(1, viewport.scrollLeft / maxScroll));

      if (prevBtn) prevBtn.disabled = viewport.scrollLeft <= 6;
      if (nextBtn) nextBtn.disabled = viewport.scrollLeft >= maxScroll - 6;

      if (progressBar) {
        const barWidthPct = 24;
        const maxTranslatePct = ((100 - barWidthPct) / barWidthPct) * 100;
        progressBar.style.width = barWidthPct + '%';
        progressBar.style.transform = `translateX(${ratio * maxTranslatePct}%)`;
      }

      if (counterEl && totalCards > 0) {
        const activeIdx = Math.min(
          totalCards,
          Math.max(1, Math.round(ratio * (totalCards - 1)) + 1)
        );
        const pad = function (n) {
          return n < 10 ? '0' + n : '' + n;
        };
        counterEl.textContent = `${pad(activeIdx)} / ${pad(totalCards)}`;
      }
    }

    function stopMomentum() {
      if (momentumId) {
        global.cancelAnimationFrame(momentumId);
        momentumId = null;
      }
    }

    function applyMomentum() {
      if (Math.abs(velocity) < 0.4) {
        stopMomentum();
        return;
      }
      viewport.scrollLeft -= velocity;
      velocity *= 0.93;
      updateGalleryHUD();
      momentumId = global.requestAnimationFrame(applyMomentum);
    }

    // Mouse drag support (let native touch scroll handle coarse touch smoothly)
    viewport.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'touch') return;
      stopMomentum();
      isDown = true;
      viewport.classList.add('is-dragging');
      startX = e.pageX;
      lastPageX = e.pageX;
      startScrollLeft = viewport.scrollLeft;
      velocity = 0;
      if (SONANCE.Cursor) SONANCE.Cursor.setDragging(true);
    });

    global.addEventListener('pointermove', function (e) {
      if (!isDown) return;
      e.preventDefault();
      const dx = e.pageX - startX;
      velocity = e.pageX - lastPageX;
      lastPageX = e.pageX;
      viewport.scrollLeft = startScrollLeft - dx * 1.15;
      updateGalleryHUD();
    });

    function endPointerDrag() {
      if (!isDown) return;
      isDown = false;
      viewport.classList.remove('is-dragging');
      if (SONANCE.Cursor) SONANCE.Cursor.setDragging(false);
      applyMomentum();
    }

    global.addEventListener('pointerup', endPointerDrag);
    global.addEventListener('pointercancel', endPointerDrag);

    viewport.addEventListener('scroll', updateGalleryHUD, { passive: true });
    global.addEventListener('resize', updateGalleryHUD);

    function scrollByCard(direction) {
      stopMomentum();
      const cardWidth = cards[0] ? cards[0].offsetWidth + 28 : 420;
      viewport.scrollBy({
        left: direction * cardWidth,
        behavior: 'smooth'
      });
    }

    if (prevBtn) {
      prevBtn.addEventListener('click', function () {
        scrollByCard(-1);
      });
    }

    if (nextBtn) {
      nextBtn.addEventListener('click', function () {
        scrollByCard(1);
      });
    }

    // Keyboard accessibility on gallery container
    viewport.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        scrollByCard(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        scrollByCard(-1);
      }
    });

    updateGalleryHUD();
  }

  SONANCE.Gallery = {
    initGallery
  };
})(window);

