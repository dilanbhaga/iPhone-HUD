(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const el = {
    hud: $('hud'), speed: $('speed'), speedWrap: $('speed-wrap'), unit: $('unit'),
    limitBadge: $('limit-badge'), heading: $('heading'), tape: $('tape'),
    status: $('status'), statusText: $('status-text'),
    clock: $('clock'), trip: $('trip'), tripUnit: $('trip-unit'), max: $('max'),
    dim: $('dim'), hint: $('hint'), panel: $('panel'), msg: $('msg'),
    start: $('start'), done: $('done'), reset: $('reset'),
    units: $('units'), colors: $('colors'), mirror: $('mirror'), flip: $('flip'),
    bright: $('bright'), limDn: $('lim-dn'), limUp: $('lim-up'), limOut: $('lim-out'),
    sound: $('sound'), demo: $('demo'),
  };

  // ---------- Constants ----------
  const COLORS = { white: '#ffffff', green: '#30d158', blue: '#64d2ff', orange: '#ff9f0a' };
  const UNITS = {
    mph: { f: 2.2369363, label: 'MPH', perMeter: 1 / 1609.344, dist: 'mi' },
    kmh: { f: 3.6, label: 'KM/H', perMeter: 1 / 1000, dist: 'km' },
  };
  const CARDINALS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const SETTINGS_KEY = 'dash-hud-settings';
  const TRIP_KEY = 'dash-hud-trip';
  const MIN_MOVING = 0.5;      // m/s; below this we show 0 (GPS jitter at standstill)
  const MAX_PLAUSIBLE = 120;   // m/s (~430 km/h); faster readings are glitches
  const STALE_MS = 5000;
  const LOST_MS = 12000;

  // ---------- Storage (all optional) ----------
  const load = (k) => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch { return {}; } };
  const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };

  const mphLocale = /^en-(US|GB|LR|MM)\b/i.test(navigator.language || '');
  const settings = Object.assign(
    { units: mphLocale ? 'mph' : 'kmh', color: 'white', mirror: false, flip: false, bright: 1, limit: 0, sound: true },
    load(SETTINGS_KEY),
  );
  const trip = Object.assign({ dist: 0, max: 0 }, load(TRIP_KEY));
  const saveSettings = () => store(SETTINGS_KEY, settings);
  let tripSavedAt = 0;
  const saveTrip = (force) => {
    const now = Date.now();
    if (force || now - tripSavedAt > 5000) { tripSavedAt = now; store(TRIP_KEY, trip); }
  };

  // ---------- Live state ----------
  let running = false;       // GPS watch started
  let demo = false;
  let watchId = null;
  let target = 0;            // m/s, latest reading
  let shown = 0;             // m/s, smoothed for display
  let lastFixAt = 0;         // performance.now() of last reading
  let lastPos = null;        // {lat, lon, t}
  let accuracy = null;
  let gpsHeading = null, gpsHeadingAt = 0;
  let compass = null, compassAt = 0;
  let shownHeading = null;
  let geoError = null;
  let over = false;

  // ---------- Helpers ----------
  const norm = (d) => ((d % 360) + 360) % 360;
  const angleDiff = (a, b) => ((b - a + 540) % 360) - 180;
  const cardinal = (d) => CARDINALS[Math.round(norm(d) / 45) % 8];
  const toRad = (d) => (d * Math.PI) / 180;
  function haversine(lat1, lon1, lat2, lon2) {
    const R = 6371008.8;
    const dLat = toRad(lat2 - lat1), dLon = toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
  }
  const screenAngle = () =>
    (screen.orientation && typeof screen.orientation.angle === 'number')
      ? screen.orientation.angle
      : (typeof window.orientation === 'number' ? window.orientation : 0);
  const setText = (node, text) => { if (node.textContent !== text) node.textContent = text; };

  // ---------- Speed input ----------
  function ingest(v, hdg) {
    const now = performance.now();
    target = v < MIN_MOVING ? 0 : v;
    lastFixAt = now;
    if (hdg != null) { gpsHeading = norm(hdg); gpsHeadingAt = now; }
    if (target > trip.max) trip.max = target;
    saveTrip(false);
  }

  function onPosition(p) {
    if (demo) return;
    geoError = null;
    const c = p.coords;
    const t = p.timestamp || Date.now();
    accuracy = c.accuracy;

    let v = (typeof c.speed === 'number' && c.speed >= 0 && !Number.isNaN(c.speed)) ? c.speed : null;
    let d = 0, dt = 0;
    if (lastPos) {
      d = haversine(lastPos.lat, lastPos.lon, c.latitude, c.longitude);
      dt = (t - lastPos.t) / 1000;
      if (v == null && dt > 0.3) v = d / dt; // derive speed when the browser doesn't report it
    }
    if (v != null && v > MAX_PLAUSIBLE) return; // glitch: keep previous fix

    // Only count distance while actually moving with a decent fix, so parked jitter doesn't add up.
    if (lastPos && v != null && v > 0.8 && c.accuracy <= 40 && dt < 30) trip.dist += d;
    lastPos = { lat: c.latitude, lon: c.longitude, t };

    const hdg = (typeof c.heading === 'number' && !Number.isNaN(c.heading) && (v || 0) > 1.5) ? c.heading : null;
    ingest(v || 0, hdg);
  }

  function onGeoError(err) {
    if (err.code === 1) {
      geoError = 'Location is blocked. On iPhone: Settings › Privacy & Security › Location Services › Safari Websites › While Using. Then reload.';
      running = false;
      if (watchId != null) { navigator.geolocation.clearWatch(watchId); watchId = null; }
      showMsg(geoError);
      el.panel.hidden = false;
      el.start.textContent = 'Start GPS';
      el.start.classList.remove('on');
    } else if (err.code === 2) {
      geoError = 'No GPS position yet. Make sure Location Services is on and you have a view of the sky.';
    }
    // code 3 (timeout): keep waiting, the watch continues.
  }

  // ---------- Compass ----------
  function onOrientation(e) {
    let h = null;
    if (typeof e.webkitCompassHeading === 'number' && !Number.isNaN(e.webkitCompassHeading)) h = e.webkitCompassHeading;
    else if (e.absolute && typeof e.alpha === 'number') h = 360 - e.alpha;
    if (h == null) return;
    compass = norm(h + screenAngle());
    compassAt = performance.now();
  }
  let orientationOn = false;
  function enableCompass() {
    if (orientationOn) return;
    const DOE = window.DeviceOrientationEvent;
    if (!DOE) return;
    const attach = () => {
      orientationOn = true;
      window.addEventListener('deviceorientationabsolute', onOrientation, true);
      window.addEventListener('deviceorientation', onOrientation, true);
    };
    // iOS asks permission; must be called straight from the tap.
    if (typeof DOE.requestPermission === 'function') {
      DOE.requestPermission().then((s) => { if (s === 'granted') attach(); }).catch(() => {});
    } else attach();
  }

  // ---------- Keep screen on ----------
  let wakeLock = null;
  async function keepAwake() {
    try {
      if ('wakeLock' in navigator && document.visibilityState === 'visible' && !wakeLock) {
        wakeLock = await navigator.wakeLock.request('screen');
        wakeLock.addEventListener('release', () => { wakeLock = null; });
      }
    } catch { /* not supported or refused */ }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && (running || demo)) keepAwake();
  });

  // ---------- Alert beep ----------
  let audio = null;
  function unlockAudio() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!audio) audio = new AC();
      if (audio.state === 'suspended') audio.resume();
    } catch { audio = null; }
  }
  function beep() {
    if (!audio || !settings.sound) return;
    const t0 = audio.currentTime;
    [0, 0.18].forEach((off) => {
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = 'sine'; o.frequency.value = 1046;
      g.gain.setValueAtTime(0.0001, t0 + off);
      g.gain.exponentialRampToValueAtTime(0.35, t0 + off + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + off + 0.14);
      o.connect(g).connect(audio.destination);
      o.start(t0 + off); o.stop(t0 + off + 0.16);
    });
  }

  // ---------- Demo drive ----------
  let demoTimer = null, demoT = 0;
  function setDemo(on) {
    demo = on;
    clearInterval(demoTimer);
    demoTimer = null;
    if (!on) { target = 0; return; }
    unlockAudio();
    keepAwake();
    let prev = performance.now();
    demoTimer = setInterval(() => {
      const now = performance.now();
      const dt = (now - prev) / 1000; prev = now;
      demoT += dt;
      // A loose city/highway cycle: stops, accelerations, cruising.
      const base = 17 + 11 * Math.sin(demoT / 9) + 4 * Math.sin(demoT / 2.7);
      const v = Math.max(0, base);
      const hdg = 70 + 55 * Math.sin(demoT / 14) + 10 * Math.sin(demoT / 3.1);
      trip.dist += v * dt;
      accuracy = 5;
      ingest(v, hdg);
    }, 250);
  }

  // ---------- Rendering ----------
  const ctx = el.tape.getContext('2d');
  let tapeW = 0, tapeH = 0, dpr = 1;
  function sizeTape() {
    dpr = Math.min(3, window.devicePixelRatio || 1);
    const r = el.tape.getBoundingClientRect();
    tapeW = r.width; tapeH = r.height;
    el.tape.width = Math.round(tapeW * dpr);
    el.tape.height = Math.round(tapeH * dpr);
  }

  function drawTape(h, color) {
    if (!tapeW) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, tapeW, tapeH);
    const span = tapeW < 500 ? 70 : 100;           // degrees visible
    const ppd = tapeW / span;
    const mid = tapeW / 2;
    const hasHeading = h != null;
    const hh = hasHeading ? h : 0;
    const base = tapeH * 0.72;
    const font = Math.max(10, Math.min(15, Math.round(tapeH * 0.3)));
    ctx.font = `600 ${font}px -apple-system, "SF Pro Text", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';

    const start = Math.floor((hh - span / 2) / 5) * 5;
    for (let d = start; d <= hh + span / 2 + 5; d += 5) {
      const x = mid + (d - hh) * ppd;
      const edge = 1 - Math.min(1, Math.abs(x - mid) / mid);
      ctx.globalAlpha = (hasHeading ? 0.9 : 0.3) * Math.pow(edge, 0.7);
      const nd = norm(d);
      const major = nd % 45 === 0;
      const mid15 = nd % 15 === 0;
      const len = major ? tapeH * 0.3 : mid15 ? tapeH * 0.2 : tapeH * 0.11;
      ctx.lineWidth = major ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(x, tapeH - 2);
      ctx.lineTo(x, tapeH - 2 - len);
      ctx.stroke();
      if (major) ctx.fillText(CARDINALS[nd / 45], x, base - len * 0.55);
      else if (mid15 && tapeW >= 360) {
        ctx.save();
        ctx.globalAlpha *= 0.65;
        ctx.font = `600 ${Math.round(font * 0.72)}px -apple-system, "SF Pro Text", system-ui, sans-serif`;
        ctx.fillText(String(nd), x, base - len * 0.55);
        ctx.restore();
      }
    }
    // Center caret
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.moveTo(mid - 5, 0);
    ctx.lineTo(mid + 5, 0);
    ctx.lineTo(mid, 6);
    ctx.closePath();
    ctx.fill();
  }

  function applySettings() {
    if (!COLORS[settings.color]) settings.color = 'white';
    const color = COLORS[settings.color];
    document.documentElement.style.setProperty('--hud', color);
    const sx = settings.mirror ? -1 : 1;
    el.hud.style.transform = `scale(${sx}, 1) rotate(${settings.flip ? 180 : 0}deg)`;
    el.dim.style.opacity = String(1 - settings.bright);
    const u = UNITS[settings.units];
    setText(el.unit, u.label);
    setText(el.tripUnit, u.dist);
    el.limitBadge.hidden = !settings.limit;
    setText(el.limitBadge, settings.limit ? `Alert ${settings.limit}` : '');
    setText(el.limOut, settings.limit ? `${settings.limit} ${settings.units === 'mph' ? 'mph' : 'km/h'}` : 'Off');

    for (const b of el.units.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.v === settings.units));
    for (const b of el.colors.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.v === settings.color));
    el.mirror.checked = settings.mirror;
    el.flip.checked = settings.flip;
    el.bright.value = String(settings.bright);
    el.sound.checked = settings.sound;
    el.demo.checked = demo;
    lastDrawnSpeed = null;
  }

  let lastFrame = performance.now();
  let lastDrawnSpeed = null;
  let lastStatus = '';
  function frame(now) {
    const dt = Math.min(0.2, (now - lastFrame) / 1000);
    lastFrame = now;
    const u = UNITS[settings.units];
    const age = now - lastFixAt;
    const live = (running || demo) && lastFixAt > 0;
    const stale = live && age > STALE_MS && !demo;
    const lost = live && age > LOST_MS && !demo;

    // Speed: ease toward the latest reading so digits don't jump.
    const goal = lost ? 0 : target;
    shown += (goal - shown) * (1 - Math.exp(-dt * 4));
    if (Math.abs(goal - shown) < 0.02) shown = goal;
    const disp = Math.round(shown * u.f);
    const speedText = lost ? '--' : String(disp);
    if (speedText !== lastDrawnSpeed) { el.speed.textContent = speedText; lastDrawnSpeed = speedText; }
    el.speedWrap.classList.toggle('stale', stale);

    // Over-speed alert (in display units)
    const isOver = !!settings.limit && !lost && Math.round(target * u.f) > settings.limit;
    if (isOver !== over) {
      over = isOver;
      el.speedWrap.classList.toggle('over', over);
      if (over) beep();
    }

    // Heading: GPS course while moving, compass otherwise.
    let h = null;
    if (gpsHeading != null && now - gpsHeadingAt < 4000) h = gpsHeading;
    else if (compass != null && now - compassAt < 3000) h = compass;
    if (h == null) shownHeading = null;
    else if (shownHeading == null) shownHeading = h;
    else shownHeading = norm(shownHeading + angleDiff(shownHeading, h) * (1 - Math.exp(-dt * 5)));
    drawTape(shownHeading, getComputedStyle(el.hud).color);
    setText(el.heading, shownHeading == null ? '---' : `${cardinal(shownHeading)} ${String(Math.round(shownHeading) % 360).padStart(3, '0')}°`);

    // Stats
    setText(el.clock, new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));
    const dist = trip.dist * u.perMeter;
    setText(el.trip, dist < 100 ? dist.toFixed(1) : String(Math.round(dist)));
    setText(el.max, String(Math.round(trip.max * u.f)));

    // Status
    let state, text;
    if (demo) { state = 'demo'; text = 'Demo'; }
    else if (geoError && !running) { state = 'err'; text = 'No Location'; }
    else if (!running) { state = 'off'; text = 'GPS Off'; }
    else if (!lastFixAt) { state = 'wait'; text = 'Searching…'; }
    else if (lost || stale) { state = 'lost'; text = 'GPS Lost'; }
    else if (accuracy != null && accuracy > 30) { state = 'weak'; text = `Weak · ±${Math.round(accuracy)} m`; }
    else { state = 'ok'; text = accuracy != null ? `GPS · ±${Math.round(accuracy)} m` : 'GPS'; }
    const key = state + text;
    if (key !== lastStatus) { lastStatus = key; el.status.dataset.state = state; el.statusText.textContent = text; }

    requestAnimationFrame(frame);
  }

  // ---------- Controls ----------
  function showMsg(text) { el.msg.hidden = !text; el.msg.textContent = text || ''; }
  let hintShown = false;
  function closePanel() {
    el.panel.hidden = true;
    if (!hintShown) {
      hintShown = true;
      el.hint.hidden = false;
      setTimeout(() => { el.hint.hidden = true; }, 4200);
    }
  }
  function openPanel() { el.panel.hidden = false; el.hint.hidden = true; }

  function startGps() {
    // Order matters on iOS: permission prompts must come straight from the tap.
    enableCompass();
    unlockAudio();
    keepAwake();
    if (!('geolocation' in navigator)) {
      showMsg('This browser has no location access. Open the page in Safari.');
      return false;
    }
    if (!window.isSecureContext) {
      showMsg('Location only works over https. Open the GitHub Pages link, not a local file.');
      return false;
    }
    if (watchId == null) {
      watchId = navigator.geolocation.watchPosition(onPosition, onGeoError, {
        enableHighAccuracy: true, maximumAge: 0, timeout: 15000,
      });
    }
    running = true;
    geoError = null;
    showMsg('');
    el.start.textContent = 'GPS On';
    el.start.classList.add('on');
    return true;
  }

  el.start.addEventListener('click', () => { if (startGps()) closePanel(); });
  el.done.addEventListener('click', () => {
    if (!running && !demo) startGps();
    unlockAudio();
    keepAwake();
    closePanel();
  });
  el.reset.addEventListener('click', () => {
    trip.dist = 0; trip.max = 0; lastPos = null; saveTrip(true);
  });

  el.units.addEventListener('click', (e) => {
    const v = e.target.closest('button')?.dataset.v;
    if (v && UNITS[v]) {
      // Keep the alert at roughly the same real speed when switching units.
      if (settings.limit && v !== settings.units) {
        const ms = settings.limit / UNITS[settings.units].f;
        settings.limit = Math.round((ms * UNITS[v].f) / 5) * 5;
      }
      settings.units = v; saveSettings(); applySettings();
    }
  });
  el.colors.addEventListener('click', (e) => {
    const v = e.target.closest('button')?.dataset.v;
    if (v && COLORS[v]) { settings.color = v; saveSettings(); applySettings(); }
  });
  el.mirror.addEventListener('change', () => { settings.mirror = el.mirror.checked; saveSettings(); applySettings(); });
  el.flip.addEventListener('change', () => { settings.flip = el.flip.checked; saveSettings(); applySettings(); });
  el.bright.addEventListener('input', () => { settings.bright = Number(el.bright.value); saveSettings(); applySettings(); });
  el.sound.addEventListener('change', () => { settings.sound = el.sound.checked; if (settings.sound) unlockAudio(); saveSettings(); });
  el.demo.addEventListener('change', () => setDemo(el.demo.checked));
  const stepLimit = (delta) => {
    settings.limit = Math.max(0, Math.min(250, settings.limit + delta));
    unlockAudio();
    saveSettings(); applySettings();
  };
  el.limDn.addEventListener('click', () => stepLimit(-5));
  el.limUp.addEventListener('click', () => stepLimit(5));

  // Tap the HUD anywhere to bring settings back; tap the dark backdrop to dismiss.
  el.hud.addEventListener('click', openPanel);
  el.panel.addEventListener('click', (e) => { if (e.target === el.panel) closePanel(); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') (el.panel.hidden ? openPanel : closePanel)();
  });

  window.addEventListener('resize', sizeTape);
  window.addEventListener('orientationchange', () => setTimeout(sizeTape, 250));
  window.addEventListener('pagehide', () => saveTrip(true));

  // Offline support once installed to the Home Screen.
  if ('serviceWorker' in navigator && window.isSecureContext && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  // Optional: open with #demo to start the simulated drive straight away.
  sizeTape();
  applySettings();
  if (location.hash === '#demo') { setDemo(true); applySettings(); closePanel(); }
  requestAnimationFrame(frame);
})();
