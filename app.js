(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const setText = (node, text) => { if (node.textContent !== text) node.textContent = text; };
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };

  // Running inside the JARVIS iPhone app? It handles speech, torch, screen-on, calendar and location natively.
  const nativeBridge = (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.hud) || null;
  const toNative = (msg) => { try { nativeBridge.postMessage(msg); return true; } catch { return false; } };

  const prefs = Object.assign(
    { unit: 'C', place: null, tab: 'timer', voice: true, tilt: true, saver: false },
    load('hud-prefs', {}),
  );
  const savePrefs = () => save('hud-prefs', prefs);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Battery saver: no animations, glows or blur, pure black, slower updates.
  document.documentElement.classList.toggle('saver', !!prefs.saver);

  // ---------- Sound (unlocked by the first tap; iOS needs that) ----------
  let audio = null;
  function unlockAudio() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!audio) audio = new AC();
      if (audio.state === 'suspended') audio.resume();
    } catch { audio = null; }
  }
  document.addEventListener('pointerdown', unlockAudio, { passive: true });
  function chime() {
    if (!audio) return;
    const t0 = audio.currentTime;
    [[880, 0], [1318.5, 0.16], [1760, 0.32]].forEach(([f, off]) => {
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0 + off);
      g.gain.exponentialRampToValueAtTime(0.3, t0 + off + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + off + 0.35);
      o.connect(g).connect(audio.destination);
      o.start(t0 + off); o.stop(t0 + off + 0.4);
    });
  }

  // ---------- Clock ----------
  const timeFmt = new Intl.DateTimeFormat([], { hour: 'numeric', minute: '2-digit' });
  const dateFmt = new Intl.DateTimeFormat([], { weekday: 'short', day: 'numeric', month: 'short' });
  const SEC_RING = 2 * Math.PI * 127;
  $('sec-arc').style.strokeDasharray = String(SEC_RING);
  function greeting(h) {
    const part = h < 5 ? 'Up late' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : h < 22 ? 'Good evening' : 'Late night';
    return `${part}, boss`;
  }
  const uses12h = /h1[12]/.test(timeFmt.resolvedOptions().hourCycle || '') || /[AP]M/i.test(timeFmt.format(new Date(2020, 0, 1, 15)));
  const bareTime = (d) => timeFmt.formatToParts(d).filter((p) => p.type !== 'dayPeriod').map((p) => p.value).join('').trim();
  function tickClock() {
    const now = new Date();
    setText($('time'), bareTime(now));
    setText($('date'), dateFmt.format(now).replace(/,/g, '').toUpperCase());
    setText($('secs'), String(now.getSeconds()).padStart(2, '0'));
    $('sec-arc').style.strokeDashoffset = String(SEC_RING * (1 - (now.getSeconds() + 1) / 60));
    setText($('greet'), greeting(now.getHours()));
  }

  // ---------- Weather (Open-Meteo, no key needed) ----------
  const CONDITIONS = {
    0: 'Clear', 1: 'Mostly Clear', 2: 'Partly Cloudy', 3: 'Cloudy', 45: 'Fog', 48: 'Fog',
    51: 'Light Drizzle', 53: 'Drizzle', 55: 'Drizzle', 56: 'Freezing Drizzle', 57: 'Freezing Drizzle',
    61: 'Light Rain', 63: 'Rain', 65: 'Heavy Rain', 66: 'Freezing Rain', 67: 'Freezing Rain',
    71: 'Light Snow', 73: 'Snow', 75: 'Heavy Snow', 77: 'Snow', 80: 'Showers', 81: 'Showers', 82: 'Heavy Showers',
    85: 'Snow Showers', 86: 'Snow Showers', 95: 'Thunderstorms', 96: 'Thunderstorms', 99: 'Thunderstorms',
  };
  function kind(code) {
    if (code === 0) return 'clear';
    if (code <= 2) return 'partly';
    if (code === 3) return 'cloud';
    if (code === 45 || code === 48) return 'fog';
    if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
    if (code >= 95) return 'storm';
    return 'cloud';
  }
  const rays = [0, 45, 90, 135, 180, 225, 270, 315].map((a) => {
    const r = (a * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
    return `<line x1="${(16 + c * 9.5).toFixed(1)}" y1="${(16 + s * 9.5).toFixed(1)}" x2="${(16 + c * 12.5).toFixed(1)}" y2="${(16 + s * 12.5).toFixed(1)}"/>`;
  }).join('');
  const SUN = `<circle cx="16" cy="16" r="5.5" fill="none" stroke="#5ee7ff" stroke-width="2"/><g stroke="#5ee7ff" stroke-width="2" stroke-linecap="round">${rays}</g>`;
  const MOON = '<path d="M19 4.5a11.5 11.5 0 1 0 8.5 16.4A9.5 9.5 0 0 1 19 4.5z" fill="none" stroke="#c9f6ff" stroke-width="2" stroke-linejoin="round"/>';
  const CLOUD = () => '<path d="M9.5 26h13.5a5.5 5.5 0 0 0 .4-11A7.5 7.5 0 0 0 8.7 16.6 4.7 4.7 0 0 0 9.5 26z" fill="#03070b" stroke="#c9f6ff" stroke-width="2" stroke-linejoin="round"/>';
  function icon(k, day) {
    const sky = day ? SUN : MOON;
    const up = (s) => `<g transform="translate(0 -4)">${s}</g>`;
    let body;
    switch (k) {
      case 'clear': body = sky; break;
      case 'partly': body = `<g transform="translate(-3 -4) scale(.85)">${sky}</g><g transform="translate(2 1)">${CLOUD()}</g>`; break;
      case 'cloud': body = CLOUD(); break;
      case 'fog': body = '<g stroke="#c9f6ff" stroke-width="2.2" stroke-linecap="round"><line x1="5" y1="11" x2="27" y2="11"/><line x1="8" y1="17" x2="24" y2="17"/><line x1="5" y1="23" x2="27" y2="23"/></g>'; break;
      case 'rain': body = up(CLOUD()) + '<g stroke="#2fb8ff" stroke-width="2.2" stroke-linecap="round"><line x1="11" y1="25" x2="10" y2="29"/><line x1="16" y1="25" x2="15" y2="29"/><line x1="21" y1="25" x2="20" y2="29"/></g>'; break;
      case 'snow': body = up(CLOUD()) + '<g fill="#eefcff"><circle cx="11" cy="27" r="1.6"/><circle cx="16" cy="29" r="1.6"/><circle cx="21" cy="27" r="1.6"/></g>'; break;
      case 'storm': body = up(CLOUD()) + '<path d="M17 21l-4 6h3.5l-1.5 4 5-6.5h-3.5l1.5-3.5z" fill="#5ee7ff"/>'; break;
      default: body = CLOUD();
    }
    return `<svg viewBox="0 0 32 32" aria-hidden="true">${body}</svg>`;
  }

  const temp = (c) => Math.round(c); // always Celsius
  let wx = load('hud-weather', null);
  let wxBusy = false;

  function setSys(ok) {
    $('sys').classList.toggle('down', !ok);
    $('sys').lastChild.textContent = !ok ? 'Satellite link down' : prefs.saver ? 'Power saving' : 'All systems online';
  }
  function showWxMsg(text) { $('w-msg').hidden = !text; $('w-msg').textContent = text || ''; }

  function renderWeather() {
    if (!wx || !wx.data || !wx.data.current) return;
    const { current: c, daily: d, hourly: h } = wx.data;
    const k = kind(c.weather_code);
    const day = c.is_day === 1;
    setText($('w-city'), wx.name || 'My Location');
    setText($('w-temp'), `${temp(c.temperature_2m)}°`);
    $('w-icon').innerHTML = icon(k, day);
    setText($('w-cond'), CONDITIONS[c.weather_code] || 'Weather');
    setText($('w-hl'), `H ${temp(d.temperature_2m_max[0])}°  L ${temp(d.temperature_2m_min[0])}°`);
    const sunTime = (v) => {
      if (!v) return '--:--';
      const dt = new Date(v);
      return `${bareTime(dt)}${uses12h ? (dt.getHours() < 12 ? ' AM' : ' PM') : ''}`;
    };
    setText($('w-rise'), sunTime(d.sunrise && d.sunrise[0]));
    setText($('w-set'), sunTime(d.sunset && d.sunset[0]));
    setText($('w-updated'), `Synced ${bareTime(new Date(wx.at))}${uses12h ? (new Date(wx.at).getHours() < 12 ? ' AM' : ' PM') : ''}`);

    const nowKey = c.time.slice(0, 13);
    let i0 = h.time.findIndex((t) => t.slice(0, 13) >= nowKey);
    if (i0 < 0) i0 = 0;
    const row = $('w-hours');
    row.textContent = '';
    for (let i = i0; i < Math.min(h.time.length, i0 + 8); i++) {
      const hr = Number(h.time[i].slice(11, 13));
      const label = i === i0 ? 'Now' : uses12h ? `${hr % 12 || 12} ${hr < 12 ? 'AM' : 'PM'}` : String(hr).padStart(2, '0');
      const cell = document.createElement('div');
      cell.className = 'hour';
      const a = document.createElement('span'); a.className = 'h'; a.textContent = label;
      const ic = document.createElement('span'); ic.innerHTML = icon(kind(h.weather_code[i]), h.is_day[i] === 1);
      const b = document.createElement('span'); b.className = 't'; b.textContent = `${temp(h.temperature_2m[i])}°`;
      cell.append(a, ic, b);
      row.append(cell);
    }
  }

  function locate() {
    return new Promise((resolve, reject) => {
      if (!('geolocation' in navigator)) { reject({ code: 2 }); return; }
      navigator.geolocation.getCurrentPosition(
        (p) => resolve({ lat: p.coords.latitude, lon: p.coords.longitude }),
        reject,
        { enableHighAccuracy: false, timeout: 15000, maximumAge: 10 * 60 * 1000 },
      );
    });
  }

  async function placeName(lat, lon) {
    try {
      const r = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&localityLanguage=en`);
      const j = await r.json();
      return j.city || j.locality || j.principalSubdivision || 'My Location';
    } catch { return 'My Location'; }
  }

  async function fetchForecast(lat, lon) {
    const q = new URLSearchParams({
      latitude: lat.toFixed(3), longitude: lon.toFixed(3),
      current: 'temperature_2m,weather_code,is_day',
      hourly: 'temperature_2m,weather_code,is_day',
      daily: 'temperature_2m_max,temperature_2m_min,sunrise,sunset',
      timezone: 'auto', forecast_days: '2',
    });
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?${q}`);
    if (!r.ok) throw new Error(`Weather service answered ${r.status}`);
    return r.json();
  }

  async function refreshWeather() {
    // In the app, wait for the app to send your location instead of asking the web view.
    if (nativeBridge && !prefs.place && !hostLoc) return;
    if (wxBusy) return;
    wxBusy = true;
    try {
      let lat, lon, name;
      if (prefs.place) ({ lat, lon, name } = prefs.place);
      else if (hostLoc) {
        ({ lat, lon, name } = hostLoc);
        if (!name || name === 'My Location') {
          name = await placeName(lat, lon);
          hostLoc.name = name;
          save('hud-hostloc', hostLoc);
        }
      }
      else {
        ({ lat, lon } = await locate());
        const near = wx && wx.gps && Math.abs(wx.lat - lat) < 0.05 && Math.abs(wx.lon - lon) < 0.05;
        name = near && wx.name ? wx.name : await placeName(lat, lon);
      }
      const data = await fetchForecast(lat, lon);
      wx = { data, name, lat, lon, at: Date.now(), gps: !prefs.place };
      save('hud-weather', wx);
      showWxMsg('');
      setSys(true);
      renderWeather();
    } catch (e) {
      setSys(!!wx);
      if (e && e.code === 1) {
        showWxMsg('Location is off. Go to Settings › Privacy & Security › Location Services › Safari Websites and choose While Using, then reopen the HUD and tap Allow. Or tap the place name to pick a city.');
        if (!wx) setText($('w-cond'), 'No location');
        setText($('w-city'), 'Offline');
      } else if (!wx) {
        showWxMsg("Couldn't load the weather. Check your connection and try again.");
        setText($('w-cond'), 'Unavailable');
      }
    } finally {
      wxBusy = false;
    }
  }

  // City search
  const form = $('w-form');
  $('w-place').addEventListener('click', () => {
    form.hidden = !form.hidden;
    if (!form.hidden) { $('w-input').value = ''; $('w-input').focus(); }
  });
  $('w-cancel').addEventListener('click', () => { form.hidden = true; });
  $('w-use-loc').addEventListener('click', () => {
    prefs.place = null; savePrefs(); form.hidden = true; refreshWeather();
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = $('w-input').value.trim();
    if (!q) return;
    try {
      const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&name=${encodeURIComponent(q)}`);
      const j = await r.json();
      const hit = j.results && j.results[0];
      if (!hit) { showWxMsg(`No place called "${q}". Try another spelling.`); return; }
      prefs.place = { name: hit.name, lat: hit.latitude, lon: hit.longitude };
      savePrefs();
      form.hidden = true;
      showWxMsg('');
      await refreshWeather();
    } catch {
      showWxMsg("Couldn't search right now. Check your connection.");
    }
  });

  // ---------- Timer ----------
  const timer = Object.assign({ dur: 300, endAt: 0, left: 0, state: 'idle' }, load('hud-timer', {}));
  const saveTimer = () => save('hud-timer', timer);
  const RING = 2 * Math.PI * 54;
  $('ring').style.strokeDasharray = String(RING);

  const fmtClock = (secs) => {
    const s = Math.max(0, Math.ceil(secs));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
    return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
  };
  const remaining = () => timer.state === 'run' ? (timer.endAt - Date.now()) / 1000 : timer.state === 'pause' ? timer.left : timer.dur;

  function renderTimer() {
    const rem = remaining();
    if (timer.state === 'run' && rem <= 0) { finishTimer(); return; }
    setText($('t-left'), fmtClock(rem));
    const frac = timer.state === 'idle' ? 1 : Math.max(0, rem / timer.dur);
    $('ring').style.strokeDashoffset = String(RING * (1 - frac));
    const ends = timer.state === 'run'
      ? `Ends ${bareTime(new Date(timer.endAt))}${uses12h ? (new Date(timer.endAt).getHours() < 12 ? ' AM' : ' PM') : ''}`
      : timer.state === 'pause' ? 'Paused' : ' ';
    setText($('t-ends'), ends);
  }
  function renderTimerControls() {
    const start = $('t-start');
    const [label, cls] = timer.state === 'run' ? ['Pause', 'orange'] : timer.state === 'pause' ? ['Resume', 'green'] : ['Start', 'green'];
    start.textContent = label;
    start.className = `round ${cls}`;
    $('t-cancel').disabled = timer.state === 'idle';
    for (const b of $('presets').querySelectorAll('button')) {
      b.disabled = timer.state !== 'idle';
      b.setAttribute('aria-pressed', String(Number(b.dataset.s) === timer.dur));
    }
    renderTimer();
  }
  function finishTimer() {
    timer.state = 'idle'; saveTimer();
    renderTimerControls();
    ringAlarm();
  }

  $('presets').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || timer.state !== 'idle') return;
    timer.dur = Number(b.dataset.s); saveTimer(); renderTimerControls();
  });
  $('t-start').addEventListener('click', () => {
    unlockAudio();
    if (timer.state === 'run') { timer.left = remaining(); timer.state = 'pause'; }
    else if (timer.state === 'pause') { timer.endAt = Date.now() + timer.left * 1000; timer.state = 'run'; }
    else { timer.endAt = Date.now() + timer.dur * 1000; timer.state = 'run'; }
    saveTimer(); renderTimerControls();
  });
  $('t-cancel').addEventListener('click', () => { timer.state = 'idle'; saveTimer(); renderTimerControls(); });

  let alarmTimer = null;
  function ringAlarm() {
    $('alarm').hidden = false;
    let n = 0;
    chime();
    clearInterval(alarmTimer);
    alarmTimer = setInterval(() => { if (++n > 30) stopAlarm(); else chime(); }, 1500);
    $('alarm-stop').focus();
  }
  function stopAlarm() { clearInterval(alarmTimer); alarmTimer = null; $('alarm').hidden = true; }
  $('alarm-stop').addEventListener('click', stopAlarm);

  // ---------- Stopwatch ----------
  const sw = Object.assign({ run: false, startAt: 0, base: 0, laps: [] }, load('hud-sw', {}));
  const saveSw = () => save('hud-sw', sw);
  const elapsed = () => sw.base + (sw.run ? Date.now() - sw.startAt : 0);
  const fmtSw = (ms) => {
    const cs = Math.floor(ms / 10) % 100, s = Math.floor(ms / 1000) % 60, m = Math.floor(ms / 60000) % 60, h = Math.floor(ms / 3600000);
    const core = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
    return h ? `${h}:${core}` : core;
  };

  function renderSwTime() {
    const ms = elapsed();
    setText($('sw-time'), fmtSw(ms));
    const live = $('laps').querySelector('li.live span:last-child');
    if (live) setText(live, fmtSw(ms - sw.laps.reduce((a, b) => a + b, 0)));
  }
  function renderSw() {
    const start = $('sw-start'), lap = $('sw-lap');
    start.textContent = sw.run ? 'Stop' : 'Start';
    start.className = `round ${sw.run ? 'red' : 'green'}`;
    lap.textContent = !sw.run && elapsed() > 0 ? 'Reset' : 'Lap';
    lap.disabled = !sw.run && elapsed() === 0;

    const list = $('laps');
    list.textContent = '';
    const total = sw.laps.reduce((a, b) => a + b, 0);
    const rows = [];
    if (sw.run || elapsed() > total) rows.push({ n: sw.laps.length + 1, ms: elapsed() - total, live: true });
    for (let i = sw.laps.length - 1; i >= 0; i--) rows.push({ n: i + 1, ms: sw.laps[i] });
    const best = sw.laps.length >= 2 ? Math.min(...sw.laps) : null;
    const worst = sw.laps.length >= 2 ? Math.max(...sw.laps) : null;
    for (const r of rows) {
      const li = document.createElement('li');
      if (r.live) li.className = 'live';
      else if (r.ms === best) li.className = 'best';
      else if (r.ms === worst) li.className = 'worst';
      const a = document.createElement('span'); a.textContent = `Lap ${r.n}`;
      const b = document.createElement('span'); b.textContent = fmtSw(r.ms);
      li.append(a, b);
      list.append(li);
    }
    renderSwTime();
  }
  $('sw-start').addEventListener('click', () => {
    if (sw.run) { sw.base = elapsed(); sw.run = false; }
    else { sw.startAt = Date.now(); sw.run = true; swLoop(); }
    saveSw(); renderSw();
  });
  $('sw-lap').addEventListener('click', () => {
    if (sw.run) sw.laps.push(elapsed() - sw.laps.reduce((a, b) => a + b, 0));
    else { sw.base = 0; sw.laps = []; }
    saveSw(); renderSw();
  });
  let swRaf = 0;
  function swLoop() {
    cancelAnimationFrame(swRaf); clearTimeout(swRaf);
    const next = (fn) => (prefs.saver ? setTimeout(fn, 100) : requestAnimationFrame(fn));
    const step = () => {
      if (!sw.run || $('sw-pane').hidden) { swRaf = 0; return; }
      renderSwTime();
      swRaf = next(step);
    };
    swRaf = next(step);
  }

  // ---------- Tabs ----------
  function showTab(name) {
    prefs.tab = name; savePrefs();
    const isTimer = name === 'timer';
    $('tab-timer').setAttribute('aria-selected', String(isTimer));
    $('tab-sw').setAttribute('aria-selected', String(!isTimer));
    $('timer-pane').hidden = !isTimer;
    $('sw-pane').hidden = isTimer;
    if (!isTimer) { renderSw(); if (sw.run) swLoop(); }
  }
  $('tab-timer').addEventListener('click', () => showTab('timer'));
  $('tab-sw').addEventListener('click', () => showTab('sw'));

  // ---------- Keep screen on ----------
  const awakeBtn = $('awake');
  let wakeLock = null, wantAwake = false;
  async function lockScreen() {
    try {
      if (!wakeLock && document.visibilityState === 'visible') {
        wakeLock = await navigator.wakeLock.request('screen');
        wakeLock.addEventListener('release', () => { wakeLock = null; });
      }
    } catch { wantAwake = false; }
    awakeBtn.setAttribute('aria-pressed', String(wantAwake));
    awakeBtn.textContent = wantAwake ? 'Screen Locked On' : 'Keep Screen On';
  }
  if (nativeBridge) {
    awakeBtn.hidden = false;
    awakeBtn.addEventListener('click', () => {
      wantAwake = !wantAwake;
      toNative({ type: 'awake', on: wantAwake });
      awakeBtn.setAttribute('aria-pressed', String(wantAwake));
      awakeBtn.textContent = wantAwake ? 'Screen Locked On' : 'Keep Screen On';
    });
  } else if ('wakeLock' in navigator) {
    awakeBtn.hidden = false;
    awakeBtn.addEventListener('click', () => {
      wantAwake = !wantAwake;
      if (wantAwake) lockScreen();
      else { if (wakeLock) wakeLock.release(); wakeLock = null; lockScreen(); }
    });
  }

  // ---------- JARVIS voice ----------
  const { canSpeak, quality } = window.HUDVoice;
  const pickVoice = () => window.HUDVoice.pick(prefs.voiceURI);
  // Voice settings live on the Settings page; pick them up when coming back to the HUD.
  window.addEventListener('pageshow', () => {
    const p = load('hud-prefs', {});
    prefs.voice = p.voice !== false;
    prefs.voiceURI = p.voiceURI || null;
    if (p.tilt !== undefined) prefs.tilt = p.tilt !== false;
    if (p.saver !== undefined && !!p.saver !== !!prefs.saver) setSaver(!!p.saver, false);
    else if (window.__hudTilt) window.__hudTilt.update();
  });
  // When the HUD runs inside the Scriptable "HUD" script, the iPhone's own speech engine talks
  // (it can use downloaded voices such as Jamie, which Safari often hides from web pages).
  let nativeVoice = false;
  function speak(text, force) {
    if (!prefs.voice && !force) return;
    if (nativeBridge) {
      const btn = $('brief');
      btn.classList.add('talking');
      setTimeout(() => btn.classList.remove('talking'), Math.min(12000, 600 + text.length * 70));
      toNative({ type: 'speak', text });
      return;
    }
    if (nativeVoice) {
      const btn = $('brief');
      btn.classList.add('talking');
      setTimeout(() => btn.classList.remove('talking'), Math.min(12000, 600 + text.length * 70));
      location.href = 'hudspeak:' + encodeURIComponent(text);
      return;
    }
    if (!canSpeak) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const v = pickVoice();
    if (v) { try { u.voice = v; u.lang = v.lang; } catch { /* keep the default voice */ } }
    u.rate = 0.96;
    u.pitch = quality(v || {}) ? 0.95 : 0.9;
    const btn = $('brief');
    u.onstart = () => btn.classList.add('talking');
    u.onend = u.onerror = () => btn.classList.remove('talking');
    speechSynthesis.speak(u);
  }
  const spokenTime = (d) => `${bareTime(d)}${uses12h ? (d.getHours() < 12 ? ' AM' : ' PM') : ''}`;
  function weatherSentence() {
    if (!wx || !wx.data || !wx.data.current) return '';
    const c = wx.data.current, dl = wx.data.daily;
    const cond = (CONDITIONS[c.weather_code] || '').toLowerCase();
    const where = wx.name && wx.name !== 'My Location' ? ` in ${wx.name}` : '';
    return `It's ${temp(c.temperature_2m)} degrees${cond ? ` and ${cond}` : ''}${where}, with a high of ${temp(dl.temperature_2m_max[0])}.`;
  }
  function briefingText() {
    const now = new Date();
    const say = [`${greeting(now.getHours())}.`, `It's ${spokenTime(now)}.`];
    const w = weatherSentence();
    if (w) say.push(w);
    const nx = nextEventSentence();
    if (nx) say.push(nx);
    if (timer.state === 'run') say.push(`Your timer has ${fmtClock(remaining()).replace(':', ' minutes ')} seconds left.`);
    if (sw.run) say.push('The stopwatch is running.');
    return say.join(' ');
  }
  $('brief').addEventListener('click', () => { unlockAudio(); speak(briefingText(), true); });
  if (!canSpeak) $('brief').hidden = true;

  // ---------- Boot-up sequence ----------
  function powerUpSound() {
    if (!audio) return;
    try {
      const t = audio.currentTime;
      const o = audio.createOscillator(), f = audio.createBiquadFilter(), g = audio.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(55, t);
      o.frequency.exponentialRampToValueAtTime(880, t + 1.3);
      f.type = 'lowpass';
      f.frequency.setValueAtTime(300, t);
      f.frequency.exponentialRampToValueAtTime(5000, t + 1.3);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.09, t + 0.4);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
      o.connect(f).connect(g).connect(audio.destination);
      o.start(t); o.stop(t + 1.6);
      setTimeout(chime, 1350);
    } catch { /* no sound */ }
  }
  const boot = $('boot');
  let booted = false;
  function startBoot() {
    if (booted) return;
    booted = true;
    if (window.__hudTilt) window.__hudTilt.start();
    unlockAudio();
    powerUpSound();
    boot.classList.add('on');
    const fast = reducedMotion || !!prefs.saver;
    const lines = [
      ['Arc reactor', 'Online'],
      ['Atmospherics', wx ? 'Online' : 'Linking'],
      ['Chrono', 'Online'],
      ['Voice', prefs.voice && canSpeak ? 'Online' : 'Muted'],
    ];
    const log = $('boot-log');
    lines.forEach(([k, v], i) => setTimeout(() => {
      const li = document.createElement('li');
      const a = document.createElement('span'); a.textContent = k;
      const b = document.createElement('b'); b.textContent = v;
      li.append(a, b);
      log.append(li);
    }, fast ? 0 : 250 + i * 260));
    setTimeout(() => {
      const li = document.createElement('li');
      li.className = 'final';
      li.textContent = 'All systems online';
      log.append(li);
      const h = new Date().getHours();
      speak(`${greeting(h)}. All systems online. ${weatherSentence()}`.trim());
    }, fast ? 0 : 1450);
    setTimeout(() => {
      boot.classList.add('out');
      setTimeout(() => { boot.hidden = true; }, 650);
    }, fast ? 600 : 2500);
  }
  boot.addEventListener('click', startBoot);
  // The app speaks natively, so it can power up without a tap.
  if (nativeBridge) {
    setTimeout(startBoot, 400);
    document.addEventListener('pointerdown', () => window.__hudTilt && window.__hudTilt.start(), { once: true });
  }
  boot.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') startBoot(); });
  $('boot-go').focus({ preventScroll: true });

  // ---------- Radial app launcher ----------
  // Hold the bottom-right button, slide to an app, let go to open it. A quick tap opens it too.
  const fan = $('fan'), core = $('fan-core'), fanItems = [...fan.querySelectorAll('.fan-item')];
  const fanLabel = $('fan-label');
  const FAN_R = 128;
  // Torch: websites can't switch the flashlight, so this runs your "Torch" Shortcut and comes straight back.
  // In the Home Screen app there's no link back into the app, so skip the return link there:
  // iPhone shows "◀ HUD" in the top-left corner to come straight back.
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  $('fan-torch').setAttribute('href', standalone
    ? 'shortcuts://run-shortcut?name=Torch'
    : `shortcuts://x-callback-url/run-shortcut?name=Torch&x-success=${encodeURIComponent(location.origin + location.pathname)}`);
  fanItems.forEach((el, i) => {
    const t = fanItems.length === 1 ? 0.5 : i / (fanItems.length - 1);
    const a = (180 + 90 * t) * Math.PI / 180; // from left (180°) to straight up (270°)
    el.style.setProperty('--x', `${(Math.cos(a) * FAN_R).toFixed(1)}px`);
    el.style.setProperty('--y', `${(Math.sin(a) * FAN_R).toFixed(1)}px`);
    el.style.setProperty('--i', String(i));
    el.dataset.angle = String(a);
  });
  // Light tap feedback where the phone supports it (iOS 18 Safari: switch toggles give a haptic tick).
  const hapticEl = (() => {
    try {
      const l = document.createElement('label');
      l.setAttribute('aria-hidden', 'true');
      l.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;overflow:hidden';
      const inp = document.createElement('input');
      inp.type = 'checkbox'; inp.setAttribute('switch', ''); inp.tabIndex = -1;
      l.append(inp); document.body.append(l);
      return l;
    } catch { return null; }
  })();
  function haptic() {
    try { if (navigator.vibrate) navigator.vibrate(8); else if (hapticEl) hapticEl.click(); } catch { /* no haptics */ }
  }
  let fanOpen = false, fanMode = null, holdTimer = 0, fanSel = -1, downX = 0, downY = 0;
  function setFanOpen(v) {
    fanOpen = v;
    fan.dataset.open = String(v);
    core.setAttribute('aria-expanded', String(v));
    fanItems.forEach((el) => { el.tabIndex = v ? 0 : -1; });
    if (!v) selectFan(-1);
    fanLabel.querySelector('span').textContent = fanMode === 'drag' ? 'Slide to an app' : 'Tap an app';
  }
  function selectFan(i) {
    if (i === fanSel) return;
    fanSel = i;
    fanItems.forEach((el, j) => el.classList.toggle('sel', j === i));
    fan.classList.toggle('has-sel', i >= 0);
    fanLabel.querySelector('b').textContent = i >= 0 ? fanItems[i].dataset.name : '';
    fanLabel.querySelector('span').textContent = i >= 0 ? (fanItems[i].dataset.verb || 'Release to open') : (fanMode === 'drag' ? 'Slide to an app' : 'Tap an app');
    if (i >= 0) haptic();
  }
  function launch(el) {
    window.__hudLastLaunch = el.getAttribute('href');
    el.classList.add('launch');
    haptic();
    if (nativeBridge && el.id === 'fan-torch') {
      toNative({ type: 'torch' });
      setTimeout(() => { el.classList.remove('launch'); setFanOpen(false); }, 200);
      return;
    }
    setTimeout(() => {
      location.href = el.getAttribute('href');
      el.classList.remove('launch');
      setFanOpen(false);
    }, 200);
  }
  function coreCenter() {
    const r = core.getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height / 2];
  }
  function trackFan(x, y) {
    const [cx, cy] = coreCenter();
    const dx = x - cx, dy = y - cy, dist = Math.hypot(dx, dy);
    if (dist < 46) { selectFan(-1); return; }
    const a = (Math.atan2(dy, dx) + 2 * Math.PI) % (2 * Math.PI);
    let best = -1, bestDiff = Infinity;
    fanItems.forEach((el, i) => {
      const diff = Math.abs(((a - Number(el.dataset.angle)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI);
      if (diff < bestDiff) { bestDiff = diff; best = i; }
    });
    selectFan(bestDiff < 0.7 ? best : -1);
  }
  core.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    try { core.setPointerCapture(e.pointerId); } catch { /* fine */ }
    downX = e.clientX; downY = e.clientY;
    core.classList.add('press');
    if (fanOpen) { fanMode = 'close'; return; }
    fanMode = 'pending';
    holdTimer = setTimeout(() => { fanMode = 'drag'; setFanOpen(true); haptic(); }, 170);
  });
  core.addEventListener('pointermove', (e) => {
    if (fanMode === 'pending' && Math.hypot(e.clientX - downX, e.clientY - downY) > 10) {
      clearTimeout(holdTimer); fanMode = 'drag'; setFanOpen(true); haptic();
    }
    if (fanMode === 'drag' && fanOpen) trackFan(e.clientX, e.clientY);
  });
  function endFan(cancel) {
    core.classList.remove('press');
    clearTimeout(holdTimer);
    if (fanMode === 'pending') { fanMode = 'tap'; setFanOpen(true); }
    else if (fanMode === 'close') { fanMode = null; setFanOpen(false); }
    else if (fanMode === 'drag') {
      if (!cancel && fanSel >= 0) launch(fanItems[fanSel]);
      else setFanOpen(false);
      fanMode = null;
    }
  }
  core.addEventListener('pointerup', () => endFan(false));
  core.addEventListener('pointercancel', () => endFan(true));
  core.addEventListener('contextmenu', (e) => e.preventDefault());
  core.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fanMode = 'tap'; setFanOpen(!fanOpen); if (fanOpen) fanItems[0].focus(); }
  });
  fanItems.forEach((el) => {
    el.addEventListener('pointerenter', () => { if (fanOpen && fanMode === 'tap') selectFan(fanItems.indexOf(el)); });
    el.addEventListener('click', (e) => { e.preventDefault(); launch(el); });
  });
  $('fan-scrim').addEventListener('click', () => { fanMode = null; setFanOpen(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && fanOpen) { fanMode = null; setFanOpen(false); core.focus(); } });

  // ---------- Agenda: data sent in by the HUD script in Scriptable ----------
  // Web pages can't read the iPhone calendar, so Scriptable reads it and calls window.hudInject(data).
  let agenda = load('hud-agenda', null);
  const dayKey = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const dayFmtLong = new Intl.DateTimeFormat([], { weekday: 'long', day: 'numeric', month: 'short' });
  const clock = (d) => `${bareTime(d)}${uses12h ? (d.getHours() < 12 ? ' AM' : ' PM') : ''}`;
  function dayLabel(d) {
    const t = new Date(); t.setHours(0, 0, 0, 0);
    const x = new Date(d); x.setHours(0, 0, 0, 0);
    const diff = Math.round((x - t) / 864e5);
    return diff <= 0 ? 'Today' : diff === 1 ? 'Tomorrow' : dayFmtLong.format(d);
  }
  const safeColor = (c) => (typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c : null);
  function renderAgenda() {
    const list = $('ag-list'), tasks = $('ag-tasks');
    list.textContent = ''; tasks.textContent = '';
    if (!agenda) { $('ag-hint').hidden = false; $('ag-tasks-wrap').hidden = true; setText($('ag-sync'), ''); return; }
    $('ag-hint').hidden = true;
    setText($('ag-sync'), `Synced ${clock(new Date(agenda.at))}`);
    const now = new Date();
    const events = (agenda.events || [])
      .map((e) => ({ ...e, s: new Date(e.start), e: new Date(e.end) }))
      .filter((e) => !isNaN(e.s) && e.e > now)
      .slice(0, 12);
    if (agenda.events === null) {
      const p = document.createElement('p'); p.className = 'ag-empty';
      p.textContent = 'Calendar access is off. Allow it for Scriptable in Settings › Privacy & Security › Calendars.';
      list.append(p);
    } else if (!events.length) {
      const p = document.createElement('p'); p.className = 'ag-empty';
      p.textContent = 'Nothing on your calendar this week, boss.';
      list.append(p);
    }
    let n = 0, group = null, lastKey = '';
    for (const ev of events) {
      const k = dayKey(ev.s < now ? now : ev.s);
      if (k !== lastKey) {
        lastKey = k;
        group = document.createElement('div'); group.className = 'ag-day';
        const h = document.createElement('h3'); h.textContent = dayLabel(ev.s < now ? now : ev.s);
        group.append(h); list.append(group);
      }
      const row = document.createElement('div');
      row.className = 'ag-row' + (!ev.allDay && ev.s <= now && ev.e > now ? ' now' : '');
      row.style.setProperty('--n', String(n++));
      const c = safeColor(ev.color); if (c) row.style.setProperty('--c', c);
      const time = document.createElement('div'); time.className = 'ag-time';
      if (ev.allDay) time.textContent = 'All day';
      else { time.textContent = clock(ev.s); const sm = document.createElement('small'); sm.textContent = clock(ev.e); time.append(sm); }
      const main = document.createElement('div'); main.className = 'ag-main';
      const b = document.createElement('b'); b.textContent = ev.title || 'Event';
      main.append(b);
      if (ev.location) { const sp = document.createElement('span'); sp.textContent = ev.location; main.append(sp); }
      row.append(time, main); group.append(row);
    }
    const rem = agenda.reminders || [];
    $('ag-tasks-wrap').hidden = !rem.length;
    rem.slice(0, 8).forEach((r, i) => {
      const li = document.createElement('li'); li.style.setProperty('--n', String(i));
      const sp = document.createElement('span'); sp.textContent = r.title || 'Reminder';
      li.append(sp);
      if (r.due) { const sm = document.createElement('small'); sm.textContent = dayLabel(new Date(r.due)).replace(/^(\w{3}).*/, (m, a) => (m.length > 9 ? a : m)).toUpperCase(); li.append(sm); }
      tasks.append(li);
    });
  }
  // Location sent by a Shortcut (Safari's own location often fails when a Shortcut opens the HUD). Remembered.
  let hostLoc = load('hud-hostloc', null);
  window.hudInject = (data) => {
    try {
      if (!data || typeof data !== 'object') return;
      if (data.host === 'scriptable' && !nativeVoice) {
        nativeVoice = true;
        $('brief').hidden = false;
        if (!booted) setTimeout(startBoot, 250);
      }
      agenda = { events: Array.isArray(data.events) ? data.events : data.events === null ? null : [], reminders: Array.isArray(data.reminders) ? data.reminders : [], at: Number(data.at) || Date.now() };
      save('hud-agenda', agenda);
      renderAgenda();
      if (data.battery && typeof data.battery.level === 'number') {
        const pct = Math.round(Math.max(0, Math.min(1, data.battery.level)) * 100);
        const el = $('pwr'); el.hidden = false;
        el.textContent = `PWR ${pct}%${data.battery.charging ? ' ⚡︎' : ''}`;
        el.classList.toggle('low', pct <= 20 && !data.battery.charging);
      }
      if (data.location && Number.isFinite(data.location.lat) && Number.isFinite(data.location.lon)) {
        const first = !hostLoc || Math.abs(hostLoc.lat - data.location.lat) > 0.05 || Math.abs(hostLoc.lon - data.location.lon) > 0.05;
        hostLoc = { lat: data.location.lat, lon: data.location.lon, name: String(data.location.city || (hostLoc && hostLoc.name) || 'My Location') };
        save('hud-hostloc', hostLoc);
        if (first && !prefs.place) refreshWeather();
      }
    } catch { /* bad data: ignore */ }
  };
  function nextEventSentence() {
    if (!agenda || !agenda.events || !agenda.events.length) return '';
    const now = new Date();
    const ev = agenda.events.map((e) => ({ ...e, s: new Date(e.start), e: new Date(e.end) })).find((e) => e.e > now && !e.allDay);
    if (!ev) return '';
    const today = dayKey(ev.s) === dayKey(now);
    return ev.s <= now ? `You're in ${ev.title} until ${clock(ev.e)}.` : `Next up: ${ev.title}${today ? ` at ${clock(ev.s)}` : ` ${dayLabel(ev.s).toLowerCase()} at ${clock(ev.s)}`}.`;
  }
  // A Shortcut can open the HUD with your calendar in the link:
  //   ?bat=<0-100>&cal=<lines of "Title|Start|End|All day|Location">  (dates in ISO 8601)
  function readShortcutLink() {
    const params = new URLSearchParams(location.search || location.hash.replace(/^#/, ''));
    if (!params.has('cal') && !params.has('bat') && !params.has('lat')) return;
    const yes = (v) => /^(yes|true|1)$/i.test(String(v || '').trim());
    const events = [];
    for (const line of String(params.get('cal') || '').split(/\r?\n/)) {
      if (!line.trim()) continue;
      const [title, start, end, allDay, ...loc] = line.split('|');
      const s = new Date(String(start || '').trim()), e = new Date(String(end || '').trim());
      if (isNaN(s)) continue;
      events.push({ title: String(title || '').trim(), start: s.toISOString(), end: (isNaN(e) ? new Date(s.getTime() + 3600e3) : e).toISOString(), allDay: yes(allDay), location: loc.join('|').trim() });
    }
    events.sort((a, b) => new Date(a.start) - new Date(b.start));
    const data = { at: Date.now(), reminders: [] };
    if (params.has('cal')) data.events = events;
    else data.events = agenda ? agenda.events : [];
    const lat = parseFloat(String(params.get('lat') || '').replace(',', '.'));
    const lon = parseFloat(String(params.get('lon') || '').replace(',', '.'));
    if (Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
      data.location = { lat, lon, city: String(params.get('city') || '').slice(0, 60) };
    }
    const bat = parseFloat(params.get('bat'));
    if (Number.isFinite(bat)) data.battery = { level: bat > 1 ? bat / 100 : bat, charging: yes(params.get('charging')) };
    window.hudInject(data);
    // Tidy the address so a reload doesn't bring back old data.
    try { history.replaceState(null, '', location.pathname); } catch { /* fine */ }
  }
  readShortcutLink();
  window.addEventListener('hashchange', readShortcutLink);
  renderAgenda();
  setInterval(renderAgenda, 60 * 1000);

  // ---------- 3D tilt: the HUD shifts as you tilt the phone, like a hologram ----------
  window.__hudTilt = (() => {
    const root = document.documentElement;
    const clamp = (v) => Math.max(-1, Math.min(1, v));
    let listening = false, raf = 0, base = null, lastEvent = 0;
    const target = { x: 0, y: 0 }, now = { x: 0, y: 0 };
    const wanted = () => prefs.tilt && !prefs.saver && !reducedMotion;
    function onOrient(e) {
      if (e.beta == null || e.gamma == null) return;
      const ang = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
      let x = e.gamma, y = e.beta;
      if (ang === 90) { x = e.beta; y = -e.gamma; } else if (ang === -90 || ang === 270) { x = -e.beta; y = e.gamma; }
      if (!base) base = { x, y };
      // Slowly re-centre on however you're holding the phone, so only movement shows.
      base.x += (x - base.x) * 0.004;
      base.y += (y - base.y) * 0.004;
      target.x = clamp((x - base.x) / 14);
      target.y = clamp((y - base.y) / 14);
      lastEvent = performance.now();
      if (!raf) raf = requestAnimationFrame(step);
    }
    function step() {
      now.x += (target.x - now.x) * 0.14;
      now.y += (target.y - now.y) * 0.14;
      root.style.setProperty('--tx', now.x.toFixed(4));
      root.style.setProperty('--ty', now.y.toFixed(4));
      const moving = Math.abs(target.x - now.x) > 0.001 || Math.abs(target.y - now.y) > 0.001;
      raf = moving || performance.now() - lastEvent < 250 ? requestAnimationFrame(step) : 0;
    }
    function attach() {
      if (listening || !wanted()) return;
      listening = true;
      window.addEventListener('deviceorientation', onOrient);
    }
    function detach() {
      if (listening) window.removeEventListener('deviceorientation', onOrient);
      listening = false; base = null;
      cancelAnimationFrame(raf); raf = 0;
      target.x = target.y = now.x = now.y = 0;
      root.style.setProperty('--tx', '0');
      root.style.setProperty('--ty', '0');
    }
    // iPhone asks permission for motion; it has to come from a tap.
    function start() {
      if (!wanted()) { detach(); return; }
      const DOE = window.DeviceOrientationEvent;
      if (!DOE) return;
      if (typeof DOE.requestPermission === 'function') {
        DOE.requestPermission().then((s) => { if (s === 'granted') attach(); }).catch(() => {
          document.addEventListener('pointerdown', start, { once: true });
        });
      } else attach();
    }
    return { start, update: () => (wanted() ? start() : detach()), stop: detach };
  })();

  // ---------- Battery saver ----------
  const saverBtn = $('saver');
  function renderSaver() {
    saverBtn.setAttribute('aria-pressed', String(!!prefs.saver));
    saverBtn.textContent = prefs.saver ? 'Battery Saver On' : 'Battery Saver';
  }
  function setSaver(on, speakIt) {
    prefs.saver = on; savePrefs();
    document.documentElement.classList.toggle('saver', on);
    renderSaver();
    setSys(!$('sys').classList.contains('down'));
    window.__hudTilt.update();
    if (sw.run) swLoop();
    if (speakIt) speak(on ? 'Battery saver on, boss.' : 'Battery saver off. Full power.');
  }
  saverBtn.addEventListener('click', () => setSaver(!prefs.saver, true));
  renderSaver();

  // ---------- Run ----------
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (wantAwake) lockScreen();
    if (!wx || Date.now() - wx.at > 10 * 60 * 1000) refreshWeather();
    if (sw.run) swLoop();
  });

  tickClock();
  renderWeather();
  renderTimerControls();
  showTab(prefs.tab === 'sw' ? 'sw' : 'timer');
  refreshWeather();
  (function tickLoop() {
    tickClock();
    if (timer.state !== 'idle') renderTimer();
    setTimeout(tickLoop, prefs.saver ? 1000 : 250);
  })();
  let lastWx = Date.now();
  setInterval(() => {
    // Weather every 15 minutes (every 30 in battery saver).
    if (document.visibilityState !== 'visible' || Date.now() - lastWx < (prefs.saver ? 30 : 15) * 60 * 1000 - 5000) return;
    lastWx = Date.now();
    refreshWeather();
  }, 60 * 1000);

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
