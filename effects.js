// Touch effects for the HUD:
//   magnetic buttons with press feedback, a spotlight and lean on panels under your finger,
//   a targeting reticle where you tap, panels that slide in as you scroll,
//   a frosted mini header once you scroll down, and a back-to-top button.
// Everything switches off in Battery Saver and for people who ask for reduced motion.
(() => {
  'use strict';

  const root = document.documentElement;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const calm = () => reduced || root.classList.contains('saver');
  const $ = (id) => document.getElementById(id);
  // Run at most once per frame with the latest arguments.
  const perFrame = (fn) => {
    let queued = false, last = [];
    return (...args) => {
      last = args;
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; fn(...last); });
    };
  };

  // ---------- Magnetic buttons + press feedback ----------
  document.querySelectorAll('.chip, .round, .presets button, .seg button').forEach((el) => {
    if (!el.closest('.fan, .boot, .alarm')) el.classList.add('fx-mag');
  });
  let magEl = null;
  const magMove = perFrame((x, y) => {
    if (!magEl) return;
    const r = magEl.getBoundingClientRect();
    const clamp = (v) => Math.max(-7, Math.min(7, v));
    magEl.style.setProperty('--mx', `${clamp((x - (r.left + r.width / 2)) * 0.22).toFixed(1)}px`);
    magEl.style.setProperty('--my', `${clamp((y - (r.top + r.height / 2)) * 0.22).toFixed(1)}px`);
  });
  function magRelease() {
    if (!magEl) return;
    magEl.classList.remove('fx-dragging');
    magEl.style.setProperty('--mx', '0px');
    magEl.style.setProperty('--my', '0px');
    magEl = null;
  }

  // ---------- Panel spotlight + lean ----------
  let panelEl = null;
  const panelMove = perFrame((x, y, lean) => {
    if (!panelEl) return;
    const r = panelEl.getBoundingClientRect();
    panelEl.style.setProperty('--sx', `${Math.round(x - r.left)}px`);
    panelEl.style.setProperty('--sy', `${Math.round(y - r.top)}px`);
    if (lean) {
      const px = (x - r.left) / r.width, py = (y - r.top) / r.height;
      panelEl.style.setProperty('--prx', `${((0.5 - py) * 5).toFixed(2)}deg`);
      panelEl.style.setProperty('--pry', `${((px - 0.5) * 6).toFixed(2)}deg`);
    }
  });
  function panelRelease() {
    if (!panelEl) return;
    panelEl.classList.remove('fx-lit');
    panelEl.style.setProperty('--prx', '0deg');
    panelEl.style.setProperty('--pry', '0deg');
    panelEl = null;
  }

  // ---------- Targeting reticle where you tap ----------
  const RETICLE = '<svg viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="22"/><circle class="fx-ri" cx="30" cy="30" r="13"/><path d="M30 1v9M30 50v9M1 30h9M50 30h9"/></svg>';
  function reticle(x, y) {
    const d = document.createElement('div');
    d.className = 'fx-reticle';
    d.style.left = `${x}px`;
    d.style.top = `${y}px`;
    d.innerHTML = RETICLE;
    document.body.append(d);
    setTimeout(() => d.remove(), 800);
  }

  // ---------- Pointer wiring ----------
  document.addEventListener('pointerdown', (e) => {
    if (calm() || !e.isPrimary) return;
    if (!e.target.closest('#boot')) reticle(e.clientX, e.clientY);
    const mag = e.target.closest('.fx-mag');
    if (mag) { magEl = mag; mag.classList.add('fx-dragging'); magMove(e.clientX, e.clientY); }
    const panel = e.target.closest('.panel');
    if (panel && !e.target.closest('input, select, textarea')) {
      panelEl = panel;
      panel.classList.add('fx-lit');
      panelMove(e.clientX, e.clientY, true);
    }
  }, { passive: true, capture: true });

  document.addEventListener('pointermove', (e) => {
    if (calm()) return;
    if (e.pointerType === 'mouse') {
      // With a mouse, magnets and spotlights follow hover too.
      const mag = e.target.closest('.fx-mag');
      if (mag !== magEl) { magRelease(); if (mag) { magEl = mag; mag.classList.add('fx-dragging'); } }
      const panel = e.target.closest('.panel');
      if (panel !== panelEl && !(e.buttons & 1)) { panelRelease(); if (panel) { panelEl = panel; panel.classList.add('fx-lit'); } }
    }
    if (magEl) magMove(e.clientX, e.clientY);
    if (panelEl) panelMove(e.clientX, e.clientY, e.pointerType !== 'mouse' || (e.buttons & 1) === 1);
  }, { passive: true });

  const release = () => { magRelease(); panelRelease(); };
  document.addEventListener('pointerup', release, { passive: true });
  document.addEventListener('pointercancel', release, { passive: true });
  document.addEventListener('mouseleave', release);

  // ---------- Panels slide in as you scroll ----------
  if (!calm() && 'IntersectionObserver' in window) {
    const below = [...document.querySelectorAll('.panel')].filter((el) => el.getBoundingClientRect().top > window.innerHeight * 0.92);
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) { en.target.classList.add('fx-in'); io.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.05 });
    below.forEach((el) => { el.classList.add('fx-pre'); io.observe(el); });
  }

  // ---------- Frosted mini header + back to top ----------
  const bar = document.createElement('div');
  bar.className = 'fx-bar';
  bar.setAttribute('role', 'button');
  bar.setAttribute('aria-label', 'Back to top');
  bar.innerHTML = '<span class="b-tag">J.A.R.V.I.S</span><span class="b-time"></span><span class="b-temp"></span><span class="b-pwr"></span>';
  document.body.append(bar);

  const top = document.createElement('button');
  top.type = 'button';
  top.className = 'fx-top';
  top.setAttribute('aria-label', 'Back to top');
  top.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 14l6-6 6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  document.body.append(top);

  const toTop = () => window.scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' });
  bar.addEventListener('click', toTop);
  top.addEventListener('click', toTop);

  const header = document.querySelector('.top');
  const copyText = (sel, from) => {
    const el = bar.querySelector(sel), src = $(from);
    const t = src && !src.hidden ? src.textContent.trim() : '';
    if (el.textContent !== t) el.textContent = t;
  };
  function fillBar() {
    copyText('.b-time', 'time');
    copyText('.b-temp', 'w-temp');
    copyText('.b-pwr', 'pwr');
  }
  const onScroll = perFrame(() => {
    const threshold = header ? header.offsetTop + header.offsetHeight : 160;
    const showBar = window.scrollY > threshold;
    if (showBar) fillBar();
    bar.classList.toggle('on', showBar);
    top.classList.toggle('on', window.scrollY > 600);
  });
  window.addEventListener('scroll', onScroll, { passive: true });
  setInterval(() => { if (bar.classList.contains('on')) fillBar(); }, 1000);
  onScroll();
})();
