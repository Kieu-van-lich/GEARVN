/* ==========================================================================
   SONANCE — ARC-01 | MAIN APPLICATION ORCHESTRATOR & UI INTERACTIONS
   ========================================================================== */

(function (global) {
  'use strict';

  const SONANCE = (global.SONANCE = global.SONANCE || {});

  /* ------------------------------------------------------------------------
     Custom Editorial Cursor (Desktop Only)
     ------------------------------------------------------------------------ */
  function initCustomCursor() {
    const cursor = document.getElementById('custom-cursor');
    const isCoarse = global.matchMedia && global.matchMedia('(pointer: coarse)').matches;
    const reduced = global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!cursor || isCoarse || reduced) {
      if (cursor) cursor.style.display = 'none';
      return null;
    }

    let mouseX = -100;
    let mouseY = -100;
    let curX = -100;
    let curY = -100;

    global.addEventListener('pointermove', function (e) {
      mouseX = e.clientX;
      mouseY = e.clientY;
    });

    const interactiveSelector = 'a, button, input, [role="radio"], .gallery-card';
    document.addEventListener('mouseover', function (e) {
      if (e.target.closest(interactiveSelector)) {
        cursor.classList.add('is-hovering');
      }
    });
    document.addEventListener('mouseout', function (e) {
      if (e.target.closest(interactiveSelector)) {
        cursor.classList.remove('is-hovering');
      }
    });

    function tickCursor() {
      curX += (mouseX - curX) * 0.22;
      curY += (mouseY - curY) * 0.22;
      cursor.style.transform = `translate3d(${curX - cursor.offsetWidth / 2}px, ${curY - cursor.offsetHeight / 2}px, 0)`;
      global.requestAnimationFrame(tickCursor);
    }
    global.requestAnimationFrame(tickCursor);

    const api = {
      setDragging: function (dragging) {
        cursor.classList.toggle('is-dragging', !!dragging);
      }
    };
    SONANCE.Cursor = api;
    return api;
  }

  /* ------------------------------------------------------------------------
     Main Boot Sequence
     ------------------------------------------------------------------------ */
  function boot() {
    const DATA = SONANCE.DATA;
    let activeVariant = DATA.variants[0];
    let activeOption = DATA.options[0];
    let activeQuantity = 1;

    initCustomCursor();
    const threeApi = SONANCE.Stages ? SONANCE.Stages.initThreeStages() : null;
    if (SONANCE.Gallery) SONANCE.Gallery.initGallery();
    const cartApi = SONANCE.Cart ? SONANCE.Cart.initCart() : null;

    // 1. Sticky Header Scroll State & Mobile Navigation
    const header = document.getElementById('site-header');
    const menuToggle = document.getElementById('menu-toggle');
    const mobileDrawer = document.getElementById('mobile-nav-drawer');

    function handleHeaderScroll() {
      if (!header) return;
      header.classList.toggle('is-scrolled', global.scrollY > 36);
    }
    global.addEventListener('scroll', handleHeaderScroll, { passive: true });
    handleHeaderScroll();

    function closeMobileMenu() {
      if (!menuToggle || !mobileDrawer) return;
      menuToggle.setAttribute('aria-expanded', 'false');
      mobileDrawer.classList.remove('is-open');
      mobileDrawer.setAttribute('aria-hidden', 'true');
      document.body.classList.remove('drawer-open');
    }

    if (menuToggle && mobileDrawer) {
      menuToggle.addEventListener('click', function () {
        const expanded = menuToggle.getAttribute('aria-expanded') === 'true';
        if (expanded) {
          closeMobileMenu();
        } else {
          menuToggle.setAttribute('aria-expanded', 'true');
          mobileDrawer.classList.add('is-open');
          mobileDrawer.setAttribute('aria-hidden', 'false');
          document.body.classList.add('drawer-open');
        }
      });

      mobileDrawer.querySelectorAll('a').forEach(function (link) {
        link.addEventListener('click', closeMobileMenu);
      });
    }

    // 2. Scroll Reveal Observer
    const revealEls = document.querySelectorAll('.reveal');
    if ('IntersectionObserver' in global) {
      const revealObs = new IntersectionObserver(
        function (entries, obs) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              entry.target.classList.add('is-visible');
              obs.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
      );
      revealEls.forEach(function (el) {
        revealObs.observe(el);
      });
    } else {
      revealEls.forEach(function (el) {
        el.classList.add('is-visible');
      });
    }

    // 3. Global Variant / Colorway Synchronization (Hero <-> Studio <-> Purchase <-> 3D)
    const heroActiveVariantName = document.getElementById('hero-active-variant-name');
    const studioVariantCode = document.getElementById('studio-variant-code');
    const studioVariantNote = document.getElementById('studio-variant-note');
    const purchaseVariantSub = document.getElementById('purchase-variant-sub');
    const purchaseVariantValue = document.getElementById('purchase-variant-value');
    const purchaseShowcaseImg = document.getElementById('purchase-showcase-img');
    const purchaseShowcaseBadge = document.getElementById('purchase-showcase-badge');
    const purchasePriceEl = document.getElementById('purchase-price');
    const addToCartBtnText = document.getElementById('add-to-cart-text');

    function updatePricingDisplay() {
      const unitPrice = DATA.basePrice + activeOption.priceDelta;
      const total = unitPrice * activeQuantity;
      if (purchasePriceEl) {
        purchasePriceEl.textContent = DATA.currency + unitPrice.toLocaleString('en-US');
      }
      if (addToCartBtnText) {
        addToCartBtnText.textContent = `Thêm vào Túi — ${DATA.currency}${total.toLocaleString('en-US')}`;
      }
    }

    function selectVariant(variantId) {
      const found = DATA.variants.find(function (v) {
        return v.id === variantId;
      });
      if (!found) return;
      activeVariant = found;

      // Update CSS Dynamic Ambient Tokens
      document.documentElement.style.setProperty('--active-variant-accent', found.cssAccent);
      document.documentElement.style.setProperty('--active-variant-glow', found.cssGlow);

      // Update all 3D WebGL stages smoothly
      if (threeApi) {
        threeApi.setVariantAll(found);
      }

      // Sync all swatch buttons & variant studio cards across the page
      document.querySelectorAll('[data-variant-select]').forEach(function (btn) {
        const isMatch = btn.getAttribute('data-variant-select') === found.id;
        btn.classList.toggle('is-selected', isMatch);
        btn.setAttribute('aria-checked', isMatch ? 'true' : 'false');

        const statusBadge = btn.querySelector('.variant-card__status');
        if (statusBadge) {
          statusBadge.textContent = isMatch ? 'Đang chọn' : 'Chọn';
        }
      });

      if (heroActiveVariantName) heroActiveVariantName.textContent = found.name;
      if (studioVariantCode) studioVariantCode.textContent = found.code;
      if (studioVariantNote) studioVariantNote.textContent = found.finishNote;
      if (purchaseVariantSub) purchaseVariantSub.textContent = `${found.name} · ${found.shortLabel}`;
      if (purchaseVariantValue) purchaseVariantValue.textContent = found.name;
      if (purchaseShowcaseBadge) purchaseShowcaseBadge.textContent = `${found.code} — ${found.name}`;
      if (purchaseShowcaseImg) purchaseShowcaseImg.style.filter = found.imageFilter;
    }

    document.querySelectorAll('[data-variant-select]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        selectVariant(btn.getAttribute('data-variant-select'));
      });
    });

    // 4. Technology Section: Interactive Feature Rows & Exploded CAD Controls
    const explodeSlider = document.getElementById('explode-slider');
    const explodeToggleBtn = document.getElementById('explode-toggle-btn');
    const activePartLabel = document.getElementById('tech-active-part');
    const featureRows = document.querySelectorAll('.feature-row[data-feature-id]');

    featureRows.forEach(function (row) {
      function activateFeature() {
        const fid = row.getAttribute('data-feature-id');
        const feat = DATA.features.find(function (f) {
          return f.id === fid;
        });
        if (!feat) return;

        featureRows.forEach(function (r) {
          r.classList.toggle('is-active', r === row);
        });

        if (activePartLabel) activePartLabel.textContent = feat.partLabel;
        if (explodeSlider) explodeSlider.value = Math.round(feat.explodeAmount * 100);
        if (explodeToggleBtn) {
          explodeToggleBtn.setAttribute('aria-pressed', feat.explodeAmount > 0.2 ? 'true' : 'false');
          explodeToggleBtn.textContent = feat.explodeAmount > 0.2 ? 'Lắp ráp' : 'Phân rã';
        }
        if (threeApi) threeApi.focusTechFeature(feat);
      }

      row.addEventListener('click', activateFeature);
      row.addEventListener('focus', activateFeature);
    });

    if (explodeSlider) {
      explodeSlider.addEventListener('input', function () {
        const val = parseFloat(explodeSlider.value) / 100;
        if (threeApi) threeApi.setTechExplode(val);
        if (explodeToggleBtn) {
          const isExp = val > 0.2;
          explodeToggleBtn.setAttribute('aria-pressed', isExp ? 'true' : 'false');
          explodeToggleBtn.textContent = isExp ? 'Lắp ráp' : 'Phân rã';
        }
      });
    }

    if (explodeToggleBtn) {
      explodeToggleBtn.addEventListener('click', function () {
        const currentlyExpanded = explodeToggleBtn.getAttribute('aria-pressed') === 'true';
        const nextVal = currentlyExpanded ? 0 : 0.9;
        explodeToggleBtn.setAttribute('aria-pressed', currentlyExpanded ? 'false' : 'true');
        explodeToggleBtn.textContent = currentlyExpanded ? 'Phân rã' : 'Lắp ráp';
        if (explodeSlider) explodeSlider.value = Math.round(nextVal * 100);
        if (threeApi) threeApi.setTechExplode(nextVal);
      });
    }

    // 5. Purchase Panel: Acoustic Kit Options, Quantity Stepper & Add to Bag
    const optionBtns = document.querySelectorAll('[data-option-select]');
    const optionValueEl = document.getElementById('purchase-option-value');
    const qtyInput = document.getElementById('purchase-qty-input');
    const qtyDecBtn = document.getElementById('qty-dec-btn');
    const qtyIncBtn = document.getElementById('qty-inc-btn');
    const addToCartBtn = document.getElementById('add-to-cart-btn');

    optionBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        const oid = btn.getAttribute('data-option-select');
        const foundOpt = DATA.options.find(function (o) {
          return o.id === oid;
        });
        if (!foundOpt) return;
        activeOption = foundOpt;

        optionBtns.forEach(function (b) {
          const isSel = b === btn;
          b.classList.toggle('is-selected', isSel);
          b.setAttribute('aria-checked', isSel ? 'true' : 'false');
        });

        if (optionValueEl) optionValueEl.textContent = foundOpt.name;
        updatePricingDisplay();
      });
    });

    function setQuantity(nextQty) {
      activeQuantity = Math.max(1, Math.min(10, nextQty));
      if (qtyInput) qtyInput.value = activeQuantity;
      updatePricingDisplay();
    }

    if (qtyDecBtn) {
      qtyDecBtn.addEventListener('click', function () {
        setQuantity(activeQuantity - 1);
      });
    }
    if (qtyIncBtn) {
      qtyIncBtn.addEventListener('click', function () {
        setQuantity(activeQuantity + 1);
      });
    }

    if (addToCartBtn && cartApi) {
      addToCartBtn.addEventListener('click', function () {
        cartApi.addItem(activeVariant, activeOption, activeQuantity);
        addToCartBtn.classList.add('is-added');
        if (addToCartBtnText) addToCartBtnText.textContent = 'Đã thêm vào Túi Atelier ✓';
        setTimeout(function () {
          addToCartBtn.classList.remove('is-added');
          updatePricingDisplay();
        }, 1200);
      });
    }

    // 6. Manifesto Modal (Brand Story CTA)
    const manifestoBtn = document.getElementById('open-manifesto-btn');
    const manifestoModal = document.getElementById('manifesto-modal');
    const closeManifestoBtn = document.getElementById('close-manifesto-btn');

    function closeManifesto() {
      if (!manifestoModal) return;
      manifestoModal.classList.remove('is-open');
      manifestoModal.setAttribute('aria-hidden', 'true');
      document.body.classList.remove('drawer-open');
      if (manifestoBtn) manifestoBtn.focus();
    }

    if (manifestoBtn && manifestoModal) {
      manifestoBtn.addEventListener('click', function () {
        manifestoModal.classList.add('is-open');
        manifestoModal.setAttribute('aria-hidden', 'false');
        document.body.classList.add('drawer-open');
        if (closeManifestoBtn) closeManifestoBtn.focus();
      });
    }
    if (closeManifestoBtn) closeManifestoBtn.addEventListener('click', closeManifesto);
    if (manifestoModal) {
      manifestoModal.addEventListener('click', function (e) {
        if (e.target === manifestoModal) closeManifesto();
      });
    }

    global.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        closeMobileMenu();
        if (manifestoModal && manifestoModal.classList.contains('is-open')) {
          closeManifesto();
        }
      }
    });

    // 7. Footer Newsletter Validation
    const newsletterForm = document.getElementById('newsletter-form');
    const newsletterInput = document.getElementById('newsletter-email');
    const newsletterFeedback = document.getElementById('newsletter-feedback');

    if (newsletterForm && newsletterInput && newsletterFeedback) {
      newsletterForm.addEventListener('submit', function (e) {
        e.preventDefault();
        const email = newsletterInput.value.trim();
        const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

        newsletterFeedback.classList.remove('is-error', 'is-success');

        if (!emailPattern.test(email)) {
          newsletterFeedback.textContent = 'Vui lòng nhập một địa chỉ email hợp lệ.';
          newsletterFeedback.classList.add('is-error');
          newsletterInput.focus();
          return;
        }

        newsletterFeedback.textContent = 'Chào mừng bạn đến với Bản tin Kín SONANCE. Thông tin phát hành sắp được gửi đến bạn.';
        newsletterFeedback.classList.add('is-success');
        newsletterInput.value = '';
      });
    }

    // Initialize default pricing & active variant UI
    selectVariant(activeVariant.id);
    updatePricingDisplay();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window);

