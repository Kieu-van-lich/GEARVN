/* ==========================================================================
   SONANCE — ARC-01 | FUNCTIONAL CART DRAWER & PROTOTYPE CHECKOUT ENGINE
   ========================================================================== */

(function (global) {
  'use strict';

  const SONANCE = (global.SONANCE = global.SONANCE || {});
  const STORAGE_KEY = 'sonance_arc01_bag_v1';

  function initCart() {
    const drawer = document.getElementById('cart-drawer');
    const backdrop = document.getElementById('drawer-backdrop');
    const openBtn = document.getElementById('cart-open-btn');
    const closeBtn = document.getElementById('cart-close-btn');
    const countBadge = document.getElementById('cart-count-badge');
    const bodyEl = document.getElementById('cart-drawer-body');
    const footerEl = document.getElementById('cart-drawer-footer');

    let items = [];
    let checkoutCompletedOrder = null;

    try {
      const saved = global.localStorage.getItem(STORAGE_KEY);
      if (saved) items = JSON.parse(saved) || [];
    } catch (err) {
      items = [];
    }

    function persist() {
      try {
        global.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
      } catch (err) {
        // Ignore storage quota issues in private browsing
      }
    }

    function getTotalQuantity() {
      return items.reduce(function (sum, item) {
        return sum + item.quantity;
      }, 0);
    }

    function getSubtotal() {
      return items.reduce(function (sum, item) {
        return sum + item.unitPrice * item.quantity;
      }, 0);
    }

    function formatMoney(amount) {
      return SONANCE.DATA.currency + amount.toLocaleString('en-US');
    }

    function openDrawer() {
      if (!drawer || !backdrop) return;
      drawer.classList.add('is-open');
      backdrop.classList.add('is-open');
      drawer.setAttribute('aria-hidden', 'false');
      document.body.classList.add('drawer-open');
      if (closeBtn) closeBtn.focus();
    }

    function closeDrawer() {
      if (!drawer || !backdrop) return;
      drawer.classList.remove('is-open');
      backdrop.classList.remove('is-open');
      drawer.setAttribute('aria-hidden', 'true');
      document.body.classList.remove('drawer-open');
      checkoutCompletedOrder = null;
      renderCart();
      if (openBtn) openBtn.focus();
    }

    function updateBadge(bump) {
      if (!countBadge) return;
      const total = getTotalQuantity();
      countBadge.textContent = total;
      if (openBtn) {
        openBtn.setAttribute('aria-label', `Túi mua sắm, ${total} món đồ`);
      }
      if (bump) {
        countBadge.classList.remove('is-bumped');
        void countBadge.offsetWidth;
        countBadge.classList.add('is-bumped');
        setTimeout(function () {
          countBadge.classList.remove('is-bumped');
        }, 320);
      }
    }

    function renderCart() {
      updateBadge(false);
      if (!bodyEl || !footerEl) return;

      if (checkoutCompletedOrder) {
        bodyEl.innerHTML = `
          <div class="checkout-confirmation" role="status" aria-live="polite">
            <div class="checkout-confirmation__tag">Đã Giữ Chỗ Phân Phối Atelier · Bản Thử Nghiệm</div>
            <h3 class="checkout-confirmation__title">Mã Đơn Hàng #${checkoutCompletedOrder.ref}</h3>
            <p class="checkout-confirmation__desc">
              Suất đặt chế tác riêng SONANCE ARC-01 của bạn (${checkoutCompletedOrder.count} sản phẩm, ${formatMoney(checkoutCompletedOrder.total)}) đã được ghi nhận ở chế độ thử nghiệm. Chưa có giao dịch thực tế nào bị trừ tiền.
            </p>
            <button type="button" class="btn btn--secondary btn--sm" id="cart-continue-btn">
              Quay Lại Xưởng Atelier
            </button>
          </div>
        `;
        footerEl.innerHTML = '';
        const contBtn = document.getElementById('cart-continue-btn');
        if (contBtn) contBtn.addEventListener('click', closeDrawer);
        return;
      }

      if (items.length === 0) {
        bodyEl.innerHTML = `
          <div class="cart-empty">
            <p style="font-family: var(--font-heading); font-size: 1.15rem; color: var(--text-color);">Túi Atelier Của Bạn Đang Trống</p>
            <p style="font-size: 0.875rem; max-width: 28ch;">Chọn một màu hoàn thiện titanium và cấu hình âm học để bắt đầu hành trình thẩm âm riêng biệt.</p>
            <a href="#purchase" class="btn btn--secondary btn--sm" id="empty-configure-btn">Cấu hình ARC-01</a>
          </div>
        `;
        footerEl.innerHTML = '';
        const cfgBtn = document.getElementById('empty-configure-btn');
        if (cfgBtn) cfgBtn.addEventListener('click', closeDrawer);
        return;
      }

      bodyEl.innerHTML = items
        .map(function (item, idx) {
          return `
            <div class="cart-item" data-cart-idx="${idx}">
              <div class="cart-item__swatch" aria-hidden="true">
                <span class="cart-item__orb" style="background: linear-gradient(135deg, ${item.swatchPrimary} 52%, ${item.swatchAccent} 100%);"></span>
              </div>
              <div>
                <div class="cart-item__top">
                  <span class="cart-item__title">${item.productName} — ${item.variantName}</span>
                  <span class="cart-item__price">${formatMoney(item.unitPrice * item.quantity)}</span>
                </div>
                <div class="cart-item__meta">${item.optionName}</div>
                <div class="cart-item__controls">
                  <div class="cart-item__qty" role="group" aria-label="Số lượng cho ${item.variantName}">
                    <button type="button" data-action="dec" data-idx="${idx}" aria-label="Giảm số lượng">−</button>
                    <span>${item.quantity}</span>
                    <button type="button" data-action="inc" data-idx="${idx}" aria-label="Tăng số lượng">+</button>
                  </div>
                  <button type="button" class="cart-item__remove" data-action="remove" data-idx="${idx}">Xóa</button>
                </div>
              </div>
            </div>
          `;
        })
        .join('');

      const subtotal = getSubtotal();
      footerEl.innerHTML = `
        <div class="cart-summary-row">
          <span>Chuyển phát Hỏa tốc Bảo hiểm DHL</span>
          <span style="color: #6EE7B7; font-family: var(--font-mono); font-size: 0.75rem;">MIỄN PHÍ</span>
        </div>
        <div class="cart-summary-row">
          <span>45 Ngày Thẩm Âm Tại Nhà</span>
          <span>Bao gồm</span>
        </div>
        <div class="cart-summary-row cart-summary-row--total">
          <span>Tổng cộng Dự tính</span>
          <span>${formatMoney(subtotal)}</span>
        </div>
        <button type="button" class="btn btn--primary" style="width: 100%;" id="prototype-checkout-btn">
          Tiến Hành Đặt Hàng — Thử Nghiệm
          <span class="btn__arrow" aria-hidden="true">↗</span>
        </button>
        <p class="checkout-prototype-note">THAO TÁC THỬ NGHIỆM · KHÔNG TRỪ TIỀN TÀI KHOẢN THỰC</p>
      `;

      const checkoutBtn = document.getElementById('prototype-checkout-btn');
      if (checkoutBtn) {
        checkoutBtn.addEventListener('click', function () {
          checkoutCompletedOrder = {
            ref: 'SN-' + Math.floor(100000 + Math.random() * 900000),
            count: getTotalQuantity(),
            total: subtotal
          };
          items = [];
          persist();
          renderCart();
        });
      }
    }

    if (bodyEl) {
      bodyEl.addEventListener('click', function (e) {
        const target = e.target.closest('button[data-action]');
        if (!target) return;
        const idx = parseInt(target.getAttribute('data-idx'), 10);
        const action = target.getAttribute('data-action');
        if (isNaN(idx) || !items[idx]) return;

        if (action === 'inc') {
          items[idx].quantity = Math.min(10, items[idx].quantity + 1);
        } else if (action === 'dec') {
          if (items[idx].quantity > 1) {
            items[idx].quantity -= 1;
          } else {
            items.splice(idx, 1);
          }
        } else if (action === 'remove') {
          items.splice(idx, 1);
        }
        persist();
        renderCart();
      });
    }

    if (openBtn) openBtn.addEventListener('click', openDrawer);
    if (closeBtn) closeBtn.addEventListener('click', closeDrawer);
    if (backdrop) backdrop.addEventListener('click', closeDrawer);

    global.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && drawer && drawer.classList.contains('is-open')) {
        closeDrawer();
      }
    });

    renderCart();

    return {
      addItem: function (variant, option, quantity) {
        checkoutCompletedOrder = null;
        const key = `${variant.id}::${option.id}`;
        const unitPrice = SONANCE.DATA.basePrice + option.priceDelta;
        const existing = items.find(function (it) {
          return it.key === key;
        });

        if (existing) {
          existing.quantity = Math.min(10, existing.quantity + quantity);
        } else {
          items.push({
            key,
            productName: SONANCE.DATA.productName,
            variantId: variant.id,
            variantName: variant.name,
            optionId: option.id,
            optionName: option.name,
            unitPrice,
            quantity,
            swatchPrimary: variant.swatchPrimary,
            swatchAccent: variant.swatchAccent
          });
        }

        persist();
        renderCart();
        updateBadge(true);
        openDrawer();
      },
      openDrawer
    };
  }

  SONANCE.Cart = {
    initCart
  };
})(window);

