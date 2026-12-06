/* HalvenMotos — shared behaviour: menu dialog, header state, footer, model cards, scroll reveal, form a11y. */
(() => {
  'use strict';
  const MODELS = window.HALVEN_MODELS || [];
  const ARROW = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1 8h13.4M9 2.4 14.6 8 9 13.6"/></svg>';
  const page = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- navigation drawer: modal <dialog> with a scroll-snap sheet (swipe, tap outside, Esc or ✕ to close) ----------
  const LINKS = [['index.html', 'Home'], ['models.html', 'Models'], ['about.html', 'About'], ['contact.html', 'Test drive']];
  let k = 0;
  const drawer = document.createElement('dialog');
  drawer.className = 'drawer';
  drawer.id = 'site-menu';
  drawer.setAttribute('aria-label', 'Site menu');
  drawer.innerHTML = `
    <div class="drawer-scroller">
      <div class="drawer-sheet">
        <div class="dr-top">
          <a class="dr-logo" href="index.html">HalvenMotos<sup>®</sup></a>
          <button class="dr-close" type="button" aria-label="Close menu" autofocus>
            <svg viewBox="0 0 14 14" aria-hidden="true"><path d="M1 1l12 12M13 1 1 13"/></svg>
          </button>
        </div>
        <nav aria-label="Site"><ul class="dr-main">${LINKS.map(([href, label], i) => `
          <li data-stagger style="--i:${k++}"><a href="${href}"><span class="dr-num">0${i + 1}</span><span>${label}</span>${ARROW}</a></li>`).join('')}
        </ul></nav>
        <p class="dr-sub" data-stagger style="--i:${k++}">The lineup</p>
        <ul class="dr-models">${MODELS.map((m) => `
          <li data-stagger style="--i:${k++}"><a href="model.html?m=${m.id}" style="--c:${m.color}">
            <span class="dr-thumb"><img src="${m.img}" alt="" width="1340" height="512" loading="lazy" decoding="async"></span>
            <span><strong>${esc(m.name)}</strong><small>${esc(m.kind)}</small></span>${ARROW}
          </a></li>`).join('')}
        </ul>
        <div class="dr-actions" data-stagger style="--i:${k++}">
          <a class="btn btn-accent" href="contact.html">Test drive</a>
          <a class="btn btn-ghost" href="models.html">Compare</a>
        </div>
        <p class="dr-foot" data-stagger style="--i:${k++}"><a href="mailto:hello@halvenmotos.example">hello@halvenmotos.example</a><span><kbd>Esc</kbd> to close</span></p>
      </div>
    </div>`;
  document.body.append(drawer);
  const scroller = drawer.querySelector('.drawer-scroller');
  const sheet = drawer.querySelector('.drawer-sheet');
  const openers = () => document.querySelectorAll('[data-menu-open]');
  openers().forEach((b) => { b.setAttribute('aria-controls', 'site-menu'); b.setAttribute('aria-expanded', 'false'); });
  let drawerState = 'closed'; // closed | opening | open | closing

  async function openDrawer() {
    if (drawer.open) return;
    drawerState = 'opening';
    drawer.showModal();
    if (!CSS.supports('scroll-initial-target', 'nearest')) {
      // Start from the closed snap stop so the sheet visibly slides in.
      scroller.scrollTo({ left: scroller.offsetWidth, behavior: 'instant' });
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    }
    drawer.classList.add('is-open');
    scroller.scrollTo({ left: 0, behavior: 'auto' });
  }
  function closeDrawer() {
    if (!drawer.open) return;
    drawerState = 'closing';
    drawer.classList.remove('is-open');
    // The IntersectionObserver below calls close() once the sheet has left the screen.
    scroller.scrollTo({ left: scroller.offsetWidth, behavior: 'auto' });
  }
  const visible = 1 / window.innerWidth;
  new IntersectionObserver((entries) => {
    const e = entries[entries.length - 1];
    if (e.intersectionRatio === 1 && drawer.open) {
      drawerState = 'open';
      drawer.classList.add('is-open');
      openers().forEach((b) => b.setAttribute('aria-expanded', 'true'));
    } else if (e.intersectionRatio < visible && (drawerState === 'open' || drawerState === 'closing')) {
      drawerState = 'closed';
      drawer.classList.remove('is-open');
      drawer.close();
      openers().forEach((b) => b.setAttribute('aria-expanded', 'false'));
    } else if (drawerState === 'open' && e.intersectionRatio < 1) {
      drawer.classList.toggle('is-open', e.intersectionRatio > 0.5); // swiping it shut
    }
  }, { root: drawer, threshold: [visible, 0.5, 1] }).observe(sheet);
  if (!CSS.supports('animation-timeline: scroll()')) {
    scroller.addEventListener('scroll', () => {
      drawer.style.setProperty('--drawer-backdrop', Math.max(0, 1 - scroller.scrollLeft / sheet.offsetWidth));
    }, { passive: true });
  }
  drawer.querySelector('.dr-close').addEventListener('click', closeDrawer);
  drawer.addEventListener('click', (e) => { if (!sheet.contains(e.target)) closeDrawer(); });
  drawer.addEventListener('cancel', (e) => { if (e.cancelable) { e.preventDefault(); closeDrawer(); } });
  drawer.addEventListener('close', () => { drawerState = 'closed'; drawer.classList.remove('is-open'); });
  // Arrow keys move between the drawer's links and buttons.
  sheet.addEventListener('keydown', (e) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
    const items = [...sheet.querySelectorAll('a, button')];
    const i = items.indexOf(document.activeElement);
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1
      : (i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
    items[next].focus();
    e.preventDefault();
  });
  document.addEventListener('click', (e) => {
    const opener = e.target.closest('[data-menu-open]');
    if (opener) { e.preventDefault(); openDrawer(); }
  });

  // ---------- current page markers ----------
  const current = (href) => href.split('?')[0].toLowerCase() === page;
  document.querySelectorAll('.sh-links a, .dr-main a').forEach((a) => {
    const href = a.getAttribute('href') || '';
    if (current(href) || (page === 'model.html' && href === 'models.html')) a.setAttribute('aria-current', 'page');
  });

  // ---------- header state ----------
  const header = document.querySelector('.site-header');
  if (header) {
    const hero = document.getElementById('hero');
    if (header.classList.contains('is-floating') && hero) {
      // Home: the hero has its own nav, so the bar slides in once the hero has scrolled away.
      header.inert = true;
      new IntersectionObserver(([e]) => {
        const show = !e.isIntersecting;
        header.classList.toggle('is-shown', show);
        header.classList.toggle('is-solid', show);
        header.inert = !show;
      }, { rootMargin: '-80px 0px 0px 0px' }).observe(hero);
    } else {
      const sentinel = document.createElement('div');
      sentinel.setAttribute('aria-hidden', 'true');
      sentinel.style.cssText = 'position:absolute;top:0;left:0;width:1px;height:24px;pointer-events:none';
      document.body.prepend(sentinel);
      new IntersectionObserver(([e]) => header.classList.toggle('is-solid', !e.isIntersecting)).observe(sentinel);
    }
  }

  // ---------- footer ----------
  const footerSlot = document.querySelector('[data-site-footer]');
  if (footerSlot) {
    footerSlot.outerHTML = `
      <footer class="site-footer"><div class="wrap">
        <div class="sf-top">
          <a class="sf-logo" href="index.html">HalvenMotos<sup>®</sup></a>
          <p>Four cars on one ground line. Built by hand at Halven Works.</p>
        </div>
        <div class="sf-cols">
          <div><h3>Models</h3><ul>${MODELS.map((m) => `<li><a href="model.html?m=${m.id}">${esc(m.name)}</a></li>`).join('')}<li><a href="models.html">Compare all</a></li></ul></div>
          <div><h3>Company</h3><ul><li><a href="about.html">Our story</a></li><li><a href="contact.html">Book a test drive</a></li><li><a href="contact.html#faq">FAQ</a></li></ul></div>
          <div><h3>Visit</h3><p>Halven Works showroom<br>Monday to Saturday, 10:00–18:00<br><a href="mailto:hello@halvenmotos.example">hello@halvenmotos.example</a></p></div>
        </div>
        <div class="sf-bottom"><p>© ${new Date().getFullYear()} HalvenMotos. Concept site.</p><a href="#top">Back to top ↑</a></div>
      </div></footer>`;
  }

  // ---------- model cards ----------
  function cardHTML(m, opts = {}) {
    return `
      <a class="car-card reveal" href="model.html?m=${m.id}" style="--c:${m.color}">
        <div class="cc-stage paint-bg">
          ${opts.bigName ? `<span class="cc-name-bg" aria-hidden="true">${esc(m.name)}</span>` : ''}
          <img src="${m.img}" alt="" width="1340" height="512" loading="lazy" decoding="async" style="position:relative">
        </div>
        <div class="cc-body">
          <p class="cc-kind">${esc(m.kind)} · ${esc(m.paint)}</p>
          <h3 class="cc-name">${esc(m.name)}</h3>
          <p class="cc-tag">${esc(m.tagline)}</p>
          <dl class="cc-stats">
            <div><dt>0–100 km/h</dt><dd>${esc(m.specs.accel)}</dd></div>
            <div><dt>Top speed</dt><dd>${esc(m.specs.top)}</dd></div>
            <div><dt>Seats</dt><dd>${esc(m.specs.seats.replace(' seats', ''))}</dd></div>
          </dl>
          <span class="link-arrow cc-more">Explore ${esc(m.name)} ${ARROW}</span>
        </div>
      </a>`;
  }
  document.querySelectorAll('[data-cards]').forEach((el) => {
    const exclude = el.dataset.exclude || '';
    el.innerHTML = MODELS.filter((m) => m.id !== exclude).map((m) => cardHTML(m, { bigName: el.hasAttribute('data-big-name') })).join('');
  });

  window.HM = { MODELS, ARROW, esc, cardHTML, findModel: (id) => MODELS.find((m) => m.id === id) || MODELS[0] };

  // ---------- scroll reveal fallback (native scroll-driven animation is in site.css) ----------
  window.HM.reveal = function reveal(root = document) {
    const native = window.CSS && CSS.supports('(animation-timeline: view()) and (animation-range: entry)');
    if (native || !matchMedia('(prefers-reduced-motion: no-preference)').matches || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        e.target.classList.add('reveal-go');
        e.target.classList.remove('reveal-wait');
        io.unobserve(e.target);
      }
    }, { rootMargin: '0px 0px -8% 0px' });
    root.querySelectorAll('.reveal:not(.reveal-go)').forEach((el) => { el.classList.add('reveal-wait'); io.observe(el); });
  };
  window.HM.reveal();

  // ---------- form accessibility: keep aria-invalid in step with :user-invalid ----------
  if (document.querySelector('form [data-error]')) {
    const linkError = (el, shown) => {
      const id = el.dataset.error;
      if (!id) return;
      const ids = (el.getAttribute('aria-describedby') || '').split(/\s+/).filter((x) => x && x !== id);
      if (shown) ids.push(id);
      if (ids.length) el.setAttribute('aria-describedby', ids.join(' ')); else el.removeAttribute('aria-describedby');
    };
    const announcer = document.createElement('div');
    announcer.setAttribute('aria-live', 'polite');
    announcer.className = 'visually-hidden';
    document.body.append(announcer);
    let timer, announcedField;
    const announce = (el) => {
      const err = document.getElementById(el.dataset.error);
      if (!err) return;
      const label = el.labels && el.labels[0] ? el.labels[0].textContent.replace(/\s+/g, ' ').trim() + ': ' : '';
      clearTimeout(timer); announcer.textContent = ''; announcedField = el;
      timer = setTimeout(() => { announcer.textContent = label + err.textContent.trim(); }, 500);
    };
    const flagged = new WeakSet(), announced = new WeakSet();
    const sync = (el, doAnnounce = false) => {
      if (!el.matches || !el.matches('input, select, textarea')) return;
      let invalid = false;
      try { invalid = el.matches(':user-invalid'); } catch (e) { invalid = false; }
      if (invalid) {
        if (doAnnounce && !announced.has(el)) { announce(el); announced.add(el); }
        el.setAttribute('aria-invalid', 'true'); linkError(el, true); flagged.add(el);
      } else if (flagged.has(el) || el.getAttribute('aria-invalid') !== 'true') {
        el.setAttribute('aria-invalid', 'false'); linkError(el, false);
        flagged.delete(el); announced.delete(el);
        if (announcedField === el) { clearTimeout(timer); announcer.textContent = ''; }
      }
    };
    document.querySelectorAll('form input, form select, form textarea').forEach((el) => sync(el));
    document.addEventListener('blur', (e) => sync(e.target, true), true);
    document.addEventListener('input', (e) => { if (e.target.hasAttribute && e.target.hasAttribute('aria-invalid')) sync(e.target); });
    document.addEventListener('change', (e) => sync(e.target, true), true);
    document.addEventListener('invalid', (e) => { announced.add(e.target); sync(e.target); }, true);
  }

  // ---------- scroll: progress bar, back-to-top ring, tucking header, count-up ----------
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const progress = document.createElement('div');
  progress.className = 'scroll-progress';
  progress.setAttribute('aria-hidden', 'true');
  document.body.prepend(progress);

  const toTop = document.createElement('button');
  toTop.type = 'button';
  toTop.className = 'to-top';
  toTop.setAttribute('aria-label', 'Back to top');
  toTop.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 14V2.6M2.4 8 8 2.4 13.6 8"/></svg>';
  document.body.append(toTop);
  toTop.addEventListener('click', () => {
    window.scrollTo({ top: 0 }); // smooth via CSS scroll-behavior unless reduced motion
    const main = document.getElementById('main');
    if (main) { main.tabIndex = -1; main.focus({ preventScroll: true }); }
  });

  // Show the button once the reader is about a screen down.
  const sentinel = document.createElement('div');
  sentinel.setAttribute('aria-hidden', 'true');
  sentinel.style.cssText = 'position:absolute;top:0;left:0;width:1px;height:90vh;pointer-events:none;visibility:hidden';
  document.body.prepend(sentinel);
  new IntersectionObserver(([e]) => {
    document.documentElement.classList.toggle('scrolled', !e.isIntersecting);
    if (e.isIntersecting && document.activeElement === toTop) {
      const main = document.getElementById('main');
      if (main) { main.tabIndex = -1; main.focus({ preventScroll: true }); }
    }
  }).observe(sentinel);

  // Fallback for the two progress indicators where scroll-driven animations aren't supported.
  if (!CSS.supports('animation-timeline: scroll()')) {
    let queued = false;
    const update = () => {
      queued = false;
      const max = document.documentElement.scrollHeight - innerHeight;
      const p = max > 0 ? Math.min(1, scrollY / max) : 0;
      progress.style.setProperty('--progress', p);
      toTop.style.setProperty('--ring', p);
    };
    addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(update); } }, { passive: true });
    update();
  }

  // Header slides away while scrolling down, comes back on the way up.
  if (header) {
    let lastY = scrollY, ticking = false;
    addEventListener('scroll', () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        const y = scrollY, d = y - lastY;
        if (Math.abs(d) < 8) return;
        const hide = d > 0 && y > 240 && !header.contains(document.activeElement) && !drawer.open;
        header.classList.toggle('is-tucked', hide);
        lastY = y;
      });
    }, { passive: true });
    header.addEventListener('focusin', () => header.classList.remove('is-tucked'));
  }

  // Figures in the numbers band count up the first time they come into view.
  const counters = [...document.querySelectorAll('.numbers strong')].map((el) => {
    const node = [...el.childNodes].find((n) => n.nodeType === 3 && /\d/.test(n.textContent));
    return node ? { el, node, text: node.textContent } : null;
  }).filter(Boolean);
  if (counters.length && !reducedMotion.matches && 'IntersectionObserver' in window) {
    const run = ({ node, text }) => {
      const target = parseFloat(text.replace(/,/g, ''));
      const decimals = (text.split('.')[1] || '').replace(/\D/g, '').length;
      const t0 = performance.now(), dur = 1400;
      const tick = (now) => {
        const x = Math.min(1, (now - t0) / dur);
        const v = target * (1 - Math.pow(1 - x, 4));
        node.textContent = x < 1 ? v.toFixed(decimals) : text;
        if (x < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    };
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        io.unobserve(e.target);
        const c = counters.find((x) => x.el === e.target);
        if (c) run(c);
      }
    }, { threshold: 0.6 });
    counters.forEach((c) => {
      c.el.setAttribute('aria-label', c.el.textContent.trim()); // screen readers get the final figure, not the ticking one
      c.node.textContent = (0).toFixed((c.text.split('.')[1] || '').replace(/\D/g, '').length);
      io.observe(c.el);
    });
  }
})();
