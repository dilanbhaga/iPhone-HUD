// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: red; icon-glyph: shield-alt;

// ============================================================
//  IRON HUD  ·  Home Screen widget for the Scriptable app
//  Works in every widget size, plus Lock Screen widgets.
// ============================================================

// ---- Things you can change ----
const NAME = "boss";        // what the greeting calls you
const UNITS = "celsius";    // "celsius" or "fahrenheit"
const ALERTS = true;        // JARVIS notifications on/off
const MORNING = "07:30";    // time of the daily morning briefing alert (24-hour)
const EVENT_WARNING = 10;   // minutes of warning before calendar events
// Quick-launch buttons (they work on the medium, large and extra large widgets).
const APPS = [
  { name: "WhatsApp", url: "whatsapp://", symbol: "phone.bubble.fill" },
  { name: "Instagram", url: "instagram://", symbol: "camera.fill" },
  { name: "Snapchat", url: "snapchat://", symbol: "camera.viewfinder" },
];
// Countdown: long-press the widget › Edit Widget › Parameter, and type
//   Trip, 2026-12-24
// Leave it empty to count down to New Year.

// ---- Colors and fonts ----
const C = {
  bg: new Color("#03070b"),
  // Ice blue does all the work; red is kept for warnings only.
  red: new Color("#ff4d5e"),        // alerts (low battery)
  redSoft: new Color("#ff8a95"),
  redDim: new Color("#5ee7ff", 0.22),  // ring tracks
  gold: new Color("#5ee7ff"),       // main accent
  goldLight: new Color("#c9f6ff"),
  goldDim: new Color("#5ee7ff", 0.35),
  accent2: new Color("#2f9bff"),
  text: new Color("#eefcff"),
  muted: new Color("#c9f6ff", 0.6),
  glow: new Color("#2fd4ff"),
};
const F = {
  heavy: (s) => new Font("AvenirNextCondensed-Heavy", s),
  bold: (s) => new Font("AvenirNextCondensed-Bold", s),
  demi: (s) => new Font("AvenirNextCondensed-DemiBold", s),
  med: (s) => new Font("AvenirNextCondensed-Medium", s),
  mono: (s) => Font.semiboldMonospacedSystemFont(s),
};

// ---- Storage for cached data (so the widget still shows something offline) ----
const fm = FileManager.local();
const dir = fm.joinPath(fm.documentsDirectory(), "iron-hud");
if (!fm.fileExists(dir)) fm.createDirectory(dir, true);
function readCache(name) {
  const p = fm.joinPath(dir, name);
  try { return fm.fileExists(p) ? JSON.parse(fm.readString(p)) : null; } catch (e) { return null; }
}
function writeCache(name, value) {
  try { fm.writeString(fm.joinPath(dir, name), JSON.stringify(value)); } catch (e) {}
}

// ---- Data ----
async function getLocation() {
  const cached = readCache("location.json");
  try {
    Location.setAccuracyToThreeKilometers();
    const loc = await Location.current();
    let city = cached && cached.city;
    const moved = !cached || Math.abs(cached.lat - loc.latitude) > 0.05 || Math.abs(cached.lon - loc.longitude) > 0.05;
    if (moved || !city) {
      try {
        const g = await Location.reverseGeocode(loc.latitude, loc.longitude);
        city = (g && g[0] && (g[0].locality || g[0].subAdministrativeArea || g[0].administrativeArea)) || "Here";
      } catch (e) { city = city || "Here"; }
    }
    const value = { lat: loc.latitude, lon: loc.longitude, city };
    writeCache("location.json", value);
    return value;
  } catch (e) {
    return cached;
  }
}

async function getWeather() {
  const cached = readCache("weather.json");
  if (cached && cached.units === UNITS && Date.now() - cached.at < 20 * 60 * 1000) return cached;
  const loc = await getLocation();
  if (!loc) return cached;
  try {
    const url = "https://api.open-meteo.com/v1/forecast"
      + `?latitude=${loc.lat.toFixed(3)}&longitude=${loc.lon.toFixed(3)}`
      + "&current=temperature_2m,weather_code,is_day"
      + "&daily=temperature_2m_max,temperature_2m_min,sunrise,sunset"
      + `&timezone=auto&forecast_days=1&temperature_unit=${UNITS}`;
    const j = await new Request(url).loadJSON();
    const value = {
      at: Date.now(), units: UNITS, city: loc.city,
      temp: j.current.temperature_2m, code: j.current.weather_code, day: j.current.is_day === 1,
      hi: j.daily.temperature_2m_max[0], lo: j.daily.temperature_2m_min[0],
      sunrise: j.daily.sunrise[0], sunset: j.daily.sunset[0],
    };
    writeCache("weather.json", value);
    return value;
  } catch (e) {
    return cached;
  }
}

async function getEvents(max) {
  try {
    const now = new Date();
    const end = new Date(now.getTime() + 3 * 24 * 3600 * 1000);
    const events = await CalendarEvent.between(now, end, []);
    return events
      .filter((e) => e.endDate > now)
      .sort((a, b) => a.startDate - b.startDate)
      .slice(0, max)
      .map((e) => ({ id: e.identifier, title: e.title, start: e.startDate, allDay: e.isAllDay }));
  } catch (e) {
    return null; // no permission
  }
}

async function getReminders(max) {
  try {
    const list = await Reminder.allIncomplete();
    const due = (r) => (r.dueDate ? r.dueDate.getTime() : Number.MAX_SAFE_INTEGER);
    return list.sort((a, b) => due(a) - due(b)).slice(0, max).map((r) => ({ title: r.title, due: r.dueDate }));
  } catch (e) {
    return null; // no permission
  }
}

function battery() {
  const level = Math.max(0, Math.min(1, Device.batteryLevel()));
  return { level, pct: Math.round(level * 100), charging: Device.isCharging() };
}

function countdown() {
  const p = String(args.widgetParameter || "").trim();
  let label = "New Year", target;
  let m = p.match(/^(.*?)[,|]\s*(\d{4})-(\d{1,2})-(\d{1,2})\s*$/);
  if (m) { label = m[1].trim() || "Countdown"; target = new Date(+m[2], +m[3] - 1, +m[4]); }
  else if ((m = p.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) { label = "Countdown"; target = new Date(+m[1], +m[2] - 1, +m[3]); }
  else { target = new Date(new Date().getFullYear() + 1, 0, 1); }
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const days = Math.round((target - today) / 86400000);
  return { label, days };
}

// ---- Words ----
function greeting() {
  const h = new Date().getHours();
  const part = h < 5 ? "Up late" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : h < 22 ? "Good evening" : "Late night";
  return `${part}, ${NAME}.`;
}
function shortGreeting() {
  const h = new Date().getHours();
  const part = h < 5 ? "Up late" : h < 12 ? "Morning" : h < 17 ? "Afternoon" : h < 22 ? "Evening" : "Late night";
  return `${part}, ${NAME}`;
}
function status(b) {
  if (b.charging) return `Charging. Power at ${b.pct}%.`;
  if (b.pct <= 20) return `Power at ${b.pct}%. Recommend charging.`;
  return "All systems online.";
}

const CONDITIONS = {
  0: "Clear", 1: "Mostly Clear", 2: "Partly Cloudy", 3: "Cloudy", 45: "Fog", 48: "Fog",
  51: "Drizzle", 53: "Drizzle", 55: "Drizzle", 56: "Freezing Drizzle", 57: "Freezing Drizzle",
  61: "Light Rain", 63: "Rain", 65: "Heavy Rain", 66: "Freezing Rain", 67: "Freezing Rain",
  71: "Light Snow", 73: "Snow", 75: "Heavy Snow", 77: "Snow", 80: "Showers", 81: "Showers", 82: "Heavy Showers",
  85: "Snow Showers", 86: "Snow Showers", 95: "Thunderstorm", 96: "Thunderstorm", 99: "Thunderstorm",
};
function weatherSymbol(code, day) {
  if (code === 0) return day ? "sun.max.fill" : "moon.stars.fill";
  if (code <= 2) return day ? "cloud.sun.fill" : "cloud.moon.fill";
  if (code === 3) return "cloud.fill";
  if (code === 45 || code === 48) return "cloud.fog.fill";
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return "cloud.rain.fill";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "cloud.snow.fill";
  if (code >= 95) return "cloud.bolt.rain.fill";
  return "cloud.fill";
}

const timeFmt = new DateFormatter(); timeFmt.useNoDateStyle(); timeFmt.useShortTimeStyle();
const dateFmt = new DateFormatter(); dateFmt.dateFormat = "EEE d MMM";
const dayFmt = new DateFormatter(); dayFmt.dateFormat = "EEE";
const fmtTime = (d) => timeFmt.string(d);
const fmtDate = (d) => dateFmt.string(d).toUpperCase();
const fmtSun = (s) => (s ? fmtTime(new Date(s)) : "--:--");
function whenLabel(ev) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const evDay = new Date(ev.start); evDay.setHours(0, 0, 0, 0);
  const diff = Math.round((evDay - today) / 86400000);
  if (ev.allDay) return diff <= 0 ? "TODAY" : diff === 1 ? "TMRW" : dayFmt.string(ev.start).toUpperCase();
  if (diff <= 0) return fmtTime(ev.start);
  if (diff === 1) return "TMRW";
  return dayFmt.string(ev.start).toUpperCase();
}

// ---- Drawing ----
function strokeLine(dc, x1, y1, x2, y2) {
  const p = new Path();
  p.move(new Point(x1, y1));
  p.addLine(new Point(x2, y2));
  dc.addPath(p);
  dc.strokePath();
}
function arc(dc, cx, cy, r, from, to, color, width) {
  if (to - from <= 0) return;
  const p = new Path();
  const steps = Math.max(2, Math.ceil((to - from) * 120));
  for (let i = 0; i <= steps; i++) {
    const a = (from + (to - from) * (i / steps)) * 2 * Math.PI - Math.PI / 2;
    const pt = new Point(cx + r * Math.cos(a), cy + r * Math.sin(a));
    if (i === 0) p.move(pt); else p.addLine(pt);
  }
  dc.addPath(p);
  dc.setStrokeColor(color);
  dc.setLineWidth(width);
  dc.strokePath();
}

// Dark background with a soft red glow and a faint grid.
function backdrop(w, h, glowX = 0.3, glowY = 0.35) {
  const dc = new DrawContext();
  dc.size = new Size(w, h);
  dc.opaque = true;
  dc.respectScreenScale = true;
  dc.setFillColor(C.bg);
  dc.fillRect(new Rect(0, 0, w, h));
  const glowR = Math.max(w, h) * 0.9;
  for (let i = 14; i > 0; i--) {
    const r = (glowR * i) / 14;
    dc.setFillColor(new Color("#2fd4ff", 0.014));
    dc.fillEllipse(new Rect(w * glowX - r / 2, h * glowY - r / 2, r, r));
  }
  dc.setStrokeColor(new Color("#5ee7ff", 0.05));
  dc.setLineWidth(1);
  for (let x = 18; x < w; x += 18) strokeLine(dc, x, 0, x, h);
  for (let y = 18; y < h; y += 18) strokeLine(dc, 0, y, w, y);
  return dc.getImage();
}

// Arc-reactor rings; the bright arc shows battery level.
function reactor(size, b) {
  const dc = new DrawContext();
  dc.size = new Size(size, size);
  dc.opaque = false;
  dc.respectScreenScale = true;
  const c = size / 2;
  dc.setStrokeColor(C.goldDim);
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * 2 * Math.PI - Math.PI / 2;
    const r1 = c - 2, r2 = i % 5 === 0 ? c - 9 : c - 5;
    dc.setLineWidth(i % 5 === 0 ? 2 : 1);
    strokeLine(dc, c + r1 * Math.cos(a), c + r1 * Math.sin(a), c + r2 * Math.cos(a), c + r2 * Math.sin(a));
  }
  arc(dc, c, c, c - 15, 0, 1, C.redDim, 4);
  arc(dc, c, c, c - 15, 0, b.level, b.pct <= 20 ? C.red : C.gold, 4);
  arc(dc, c, c, c - 21, 0, 1, new Color("#5ee7ff", 0.12), 1);
  return dc.getImage();
}

// ---- Widget helpers ----
function addText(stack, str, font, color, opts = {}) {
  const t = stack.addText(String(str));
  t.font = font;
  t.textColor = color;
  t.lineLimit = opts.lines || 1;
  t.minimumScaleFactor = opts.scale || 0.6;
  if (opts.glow) { t.shadowColor = opts.glow; t.shadowRadius = 6; t.shadowOffset = new Point(0, 0); }
  if (opts.center) t.centerAlignText();
  if (opts.right) t.rightAlignText();
  return t;
}
function addSymbol(stack, name, size, color) {
  const sym = SFSymbol.named(name);
  if (!sym) return null;
  sym.applyFont(Font.systemFont(size));
  const img = stack.addImage(sym.image);
  img.imageSize = new Size(size, size);
  img.tintColor = color;
  return img;
}
// A clock that keeps ticking on the Home Screen (time since midnight, shown as h:mm:ss).
function liveClock(stack, font, color, center) {
  const midnight = new Date(); midnight.setHours(0, 0, 0, 0);
  const t = stack.addDate(midnight);
  t.applyTimerStyle();
  t.font = font;
  t.textColor = color;
  t.shadowColor = C.glow;
  t.shadowRadius = 8;
  t.shadowOffset = new Point(0, 0);
  t.minimumScaleFactor = 0.5;
  t.lineLimit = 1;
  if (center) t.centerAlignText();
  return t;
}
function row(parent, spacing) {
  const s = parent.addStack();
  s.layoutHorizontally();
  s.centerAlignContent();
  if (spacing != null) s.spacing = spacing;
  return s;
}
function col(parent, spacing) {
  const s = parent.addStack();
  s.layoutVertically();
  if (spacing != null) s.spacing = spacing;
  return s;
}
function sectionLabel(parent, label) {
  const r = row(parent, 6);
  const bar = r.addStack();
  bar.size = new Size(3, 10);
  bar.backgroundColor = C.gold;
  addText(r, label, F.heavy(10), C.gold);
  r.addSpacer();
  return r;
}
function divider(parent) {
  const d = parent.addStack();
  d.size = new Size(0, 1);
  d.backgroundColor = C.goldDim;
  d.addSpacer();
}
function batteryBadge(parent, b, size) {
  const r = row(parent, 3);
  addSymbol(r, b.charging ? "bolt.fill" : b.pct <= 20 ? "battery.25" : "battery.100", size, b.pct <= 20 ? C.red : C.gold);
  addText(r, `${b.pct}%`, F.demi(size + 1), b.pct <= 20 ? C.red : C.goldLight);
  return r;
}
function weatherLine(parent, wx, size) {
  const r = row(parent, 4);
  if (!wx) { addText(r, "No weather yet", F.med(size), C.muted); return r; }
  addSymbol(r, weatherSymbol(wx.code, wx.day), size + 2, C.gold);
  addText(r, `${Math.round(wx.temp)}°`, F.bold(size + 3), C.text);
  return r;
}

// Row of tappable app buttons. compact = icons only.
function appButtons(parent, compact) {
  const r = row(parent, compact ? 8 : 6);
  APPS.forEach((app, i) => {
    const b = r.addStack();
    b.layoutHorizontally();
    b.centerAlignContent();
    b.spacing = 5;
    b.url = app.url;
    b.cornerRadius = compact ? 7 : 6;
    b.borderWidth = 1;
    b.borderColor = C.goldDim;
    b.backgroundColor = new Color("#5ee7ff", 0.08);
    b.setPadding(compact ? 5 : 6, compact ? 8 : 8, compact ? 5 : 6, compact ? 8 : 8);
    // Names only fit when there are 3 or fewer apps; otherwise show icons.
    const showName = !compact && APPS.length <= 3;
    if (!compact) b.addSpacer();
    addSymbol(b, app.symbol, compact ? 12 : showName ? 12 : 15, C.gold);
    if (showName) addText(b, app.name.toUpperCase(), F.demi(10), C.goldLight, { scale: 0.75 });
    if (!compact) b.addSpacer();
  });
  return r;
}

// ---- Layouts ----
function base(w, h) {
  const widget = new ListWidget();
  // A smooth gradient scales cleanly to every widget size (an image grid got stretched).
  const g = new LinearGradient();
  g.colors = [new Color("#0a1c26"), new Color("#03070b"), new Color("#020508")];
  g.locations = [0, 0.55, 1];
  g.startPoint = new Point(0, 0);
  g.endPoint = new Point(1, 1);
  widget.backgroundGradient = g;
  widget.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);
  widget.url = URLScheme.forRunningScript();
  return widget;
}

function small(d) {
  const w = base(170, 170);
  w.setPadding(13, 14, 12, 14);
  const top = row(w);
  addText(top, "J.A.R.V.I.S", F.heavy(9), C.gold);
  top.addSpacer();
  batteryBadge(top, d.b, 9);
  w.addSpacer(3);
  addText(w, shortGreeting(), F.demi(12), C.goldLight);
  w.addSpacer();
  liveClock(w, F.heavy(30), C.text);
  addText(w, fmtDate(new Date()), F.demi(12), C.gold);
  w.addSpacer();
  const bottom = row(w, 4);
  weatherLine(bottom, d.wx, 13);
  bottom.addSpacer();
  if (d.wx) addText(bottom, `H${Math.round(d.wx.hi)} L${Math.round(d.wx.lo)}`, F.med(10), C.muted);
  return w;
}

function reactorClock(parent, d, size) {
  const r = parent.addStack();
  r.size = new Size(size, size);
  r.backgroundImage = reactor(size * 2, d.b);
  r.layoutVertically();
  r.centerAlignContent();
  r.addSpacer();
  // Keep the text well inside the inner ring (about 70% of the circle's width).
  const inner = r.addStack();
  inner.layoutVertically();
  inner.size = new Size(size * 0.7, 0);
  inner.spacing = 1;
  const t = row(inner); t.addSpacer(); liveClock(t, F.heavy(size * 0.14), C.text, true); t.addSpacer();
  const dt = row(inner); dt.addSpacer(); addText(dt, fmtDate(new Date()), F.demi(size * 0.075), C.gold, { center: true }); dt.addSpacer();
  const bt = row(inner); bt.addSpacer(); addText(bt, `PWR ${d.b.pct}%${d.b.charging ? " ⚡︎" : ""}`, F.demi(size * 0.065), d.b.pct <= 20 ? C.red : C.muted, { center: true }); bt.addSpacer();
  r.addSpacer();
  return r;
}

function nextUpLine(parent, d, size) {
  const r = row(parent, 5);
  const ev = d.events && d.events[0];
  if (ev) {
    addText(r, whenLabel(ev), F.heavy(size), C.gold);
    addText(r, ev.title, F.med(size), C.text);
  } else {
    addText(r, d.cd.label.toUpperCase(), F.heavy(size), C.gold);
    addText(r, `${d.cd.days} days`, F.med(size), C.text);
  }
  return r;
}

function medium(d) {
  const w = base(360, 170);
  w.setPadding(10, 12, 10, 14);
  const main = row(w, 12);
  reactorClock(main, d, 132);
  const right = col(main, 3);
  addText(right, greeting(), F.bold(14), C.text, { glow: C.glow });
  addText(right, status(d.b), F.med(11), C.muted);
  right.addSpacer();
  if (d.wx) {
    const wr = row(right, 6);
    addSymbol(wr, weatherSymbol(d.wx.code, d.wx.day), 24, C.gold);
    addText(wr, `${Math.round(d.wx.temp)}°`, F.heavy(28), C.text, { glow: C.glow });
    const info = col(wr, 0);
    addText(info, (CONDITIONS[d.wx.code] || "Weather").toUpperCase(), F.demi(10), C.goldLight);
    addText(info, `${d.wx.city || ""}  H${Math.round(d.wx.hi)}° L${Math.round(d.wx.lo)}°`.trim(), F.med(10), C.muted);
    const sun = row(right, 4);
    addSymbol(sun, "sunrise.fill", 10, C.gold);
    addText(sun, fmtSun(d.wx.sunrise), F.demi(10), C.goldLight);
    sun.addSpacer(6);
    addSymbol(sun, "sunset.fill", 10, C.accent2);
    addText(sun, fmtSun(d.wx.sunset), F.demi(10), C.goldLight);
  } else {
    addText(right, "Weather offline. Open Scriptable and run Iron HUD once.", F.med(10), C.muted, { lines: 2 });
  }
  right.addSpacer(2);
  nextUpLine(right, d, 11);
  right.addSpacer(6);
  appButtons(right, true);
  right.addSpacer();
  return w;
}

function listBlock(parent, items, emptyText, deniedText, render) {
  if (items === null) { addText(parent, deniedText, F.med(11), C.muted, { lines: 2 }); return; }
  if (!items.length) { addText(parent, emptyText, F.med(11), C.muted); return; }
  items.forEach((it) => render(parent, it));
}

function eventRow(p, ev, size) {
  const r = row(p, 6);
  const when = r.addStack();
  when.size = new Size(size * 3.6, 0);
  addText(when, whenLabel(ev), F.heavy(size - 1), C.gold, { scale: 0.85 });
  addText(r, ev.title, F.med(size), C.text, { scale: 0.85 });
  r.addSpacer();
}
function taskRow(p, t, size) {
  const r = row(p, 6);
  addSymbol(r, "diamond", size - 3, C.gold);
  addText(r, t.title, F.med(size), C.text, { scale: 0.85 });
  r.addSpacer();
}
function weatherBlock(parent, d, big) {
  const wx = col(parent, 2);
  if (!d.wx) {
    addText(wx, "Weather offline. Open Scriptable and run Iron HUD once.", F.med(11), C.muted, { lines: 3 });
    return wx;
  }
  const t = row(wx, 6);
  addSymbol(t, weatherSymbol(d.wx.code, d.wx.day), big ? 28 : 24, C.gold);
  addText(t, `${Math.round(d.wx.temp)}°`, F.heavy(big ? 38 : 32), C.text, { glow: C.glow });
  addText(wx, `${(CONDITIONS[d.wx.code] || "Weather").toUpperCase()} · ${d.wx.city || ""}`, F.demi(11), C.goldLight);
  addText(wx, `High ${Math.round(d.wx.hi)}°  ·  Low ${Math.round(d.wx.lo)}°`, F.med(11), C.muted);
  const sun = row(wx, 4);
  addSymbol(sun, "sunrise.fill", 11, C.gold);
  addText(sun, fmtSun(d.wx.sunrise), F.demi(11), C.goldLight);
  sun.addSpacer(10);
  addSymbol(sun, "sunset.fill", 11, C.accent2);
  addText(sun, fmtSun(d.wx.sunset), F.demi(11), C.goldLight);
  return wx;
}
function countdownChip(parent, d) {
  const chip = row(parent, 6);
  chip.setPadding(3, 8, 3, 8);
  chip.cornerRadius = 4;
  chip.backgroundColor = new Color("#5ee7ff", 0.14);
  addText(chip, d.cd.label.toUpperCase(), F.heavy(10), C.gold);
  addText(chip, d.cd.days === 0 ? "TODAY" : `${d.cd.days} DAYS`, F.heavy(10), C.text);
  return chip;
}
function agendaColumn(parent, d, max, size) {
  const c = col(parent, 4);
  c.url = "calshow://"; // tap the agenda to open Calendar
  sectionLabel(c, "AGENDA");
  const items = d.events ? d.events.slice(0, max) : null;
  listBlock(c, items, "Nothing scheduled.", "Allow Calendar in Scriptable.", (p, ev) => eventRow(p, ev, size));
  c.addSpacer();
  return c;
}
function tasksColumn(parent, d, max, size) {
  const c = col(parent, 4);
  c.url = "x-apple-reminderkit://"; // tap tasks to open Reminders
  sectionLabel(c, "TASKS");
  const items = d.reminders ? d.reminders.slice(0, max) : null;
  listBlock(c, items, "All clear.", "Allow Reminders in Scriptable.", (p, t) => taskRow(p, t, size));
  c.addSpacer();
  return c;
}

function large(d, tall) {
  const w = base(360, 380);
  w.setPadding(16, 16, 14, 16);
  const head = row(w);
  addText(head, "J.A.R.V.I.S", F.heavy(10), C.gold);
  head.addSpacer();
  batteryBadge(head, d.b, 10);
  w.addSpacer(4);
  addText(w, greeting(), F.bold(18), C.text, { glow: C.glow });
  addText(w, status(d.b), F.med(11), d.b.pct <= 20 && !d.b.charging ? C.redSoft : C.muted);
  w.addSpacer(10);

  const mid = row(w, 14);
  reactorClock(mid, d, 112);
  const right = col(mid, 6);
  weatherBlock(right, d, false);
  countdownChip(right, d);
  mid.addSpacer();
  w.addSpacer(12);
  divider(w);
  w.addSpacer(10);

  const lists = row(w, 14);
  lists.topAlignContent();
  const a = agendaColumn(lists, d, tall ? 7 : 3, 12);
  a.size = new Size(170, 0);
  tasksColumn(lists, d, tall ? 7 : 3, 12);
  w.addSpacer();
  appButtons(w, false);
  return w;
}

function extraLarge(d) {
  const w = base(760, 380);
  w.setPadding(16, 18, 16, 18);
  const main = row(w, 20);
  main.topAlignContent();

  const left = col(main, 6);
  left.size = new Size(210, 0);
  const head = row(left);
  addText(head, "J.A.R.V.I.S", F.heavy(10), C.gold);
  head.addSpacer();
  batteryBadge(head, d.b, 10);
  addText(left, greeting(), F.bold(18), C.text, { glow: C.glow, lines: 2 });
  addText(left, status(d.b), F.med(11), d.b.pct <= 20 && !d.b.charging ? C.redSoft : C.muted);
  left.addSpacer(6);
  const rc = row(left); rc.addSpacer(); reactorClock(rc, d, 150); rc.addSpacer();

  const midCol = col(main, 10);
  midCol.size = new Size(200, 0);
  sectionLabel(midCol, "ATMOSPHERICS");
  weatherBlock(midCol, d, true);
  midCol.addSpacer(4);
  countdownChip(midCol, d);
  midCol.addSpacer(8);
  sectionLabel(midCol, "QUICK LAUNCH");
  const apps = col(midCol, 6);
  appButtons(apps, false);

  const right = col(main, 12);
  agendaColumn(right, d, 4, 12);
  tasksColumn(right, d, 3, 12);
  return w;
}

// Lock Screen widgets (iOS shows these in one tint, so keep them simple).
function lockRect(d) {
  const w = new ListWidget();
  w.url = URLScheme.forRunningScript();
  w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);
  const top = row(w, 4);
  if (d.wx) { addSymbol(top, weatherSymbol(d.wx.code, d.wx.day), 13, Color.white()); addText(top, `${Math.round(d.wx.temp)}° ${CONDITIONS[d.wx.code] || ""}`, Font.semiboldSystemFont(13), Color.white()); }
  else addText(top, shortGreeting(), Font.semiboldSystemFont(13), Color.white());
  const ev = d.events && d.events[0];
  addText(w, ev ? `${whenLabel(ev)} ${ev.title}` : `${d.cd.label}: ${d.cd.days} days`, Font.systemFont(12), Color.white());
  addText(w, `Power ${d.b.pct}%${d.b.charging ? " · charging" : ""}`, Font.systemFont(12), Color.white());
  return w;
}
function lockCircle(d) {
  const w = new ListWidget();
  w.url = URLScheme.forRunningScript();
  w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);
  w.backgroundImage = reactor(120, d.b);
  w.addSpacer();
  const r = row(w); r.addSpacer();
  addText(r, `${d.b.pct}`, Font.boldRoundedSystemFont(16), Color.white(), { center: true });
  r.addSpacer();
  w.addSpacer();
  return w;
}
function lockInline(d) {
  const w = new ListWidget();
  w.url = URLScheme.forRunningScript();
  const bits = [];
  if (d.wx) bits.push(`${Math.round(d.wx.temp)}°`);
  bits.push(`${d.b.pct}%`);
  bits.push(`${d.cd.label} ${d.cd.days}d`);
  addText(w, bits.join(" · "), Font.systemFont(12), Color.white());
  return w;
}

// ---- JARVIS voice briefing ----
function spokenWhen(ev) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const evDay = new Date(ev.start); evDay.setHours(0, 0, 0, 0);
  const diff = Math.round((evDay - today) / 86400000);
  if (ev.allDay) return diff <= 0 ? "today" : diff === 1 ? "tomorrow" : `on ${dayName(ev.start)}`;
  if (diff <= 0) return `at ${fmtTime(ev.start)}`;
  if (diff === 1) return `tomorrow at ${fmtTime(ev.start)}`;
  return `on ${dayName(ev.start)}`;
}
function dayName(d) { const f = new DateFormatter(); f.dateFormat = "EEEE"; return f.string(d); }

function briefing(d) {
  const say = [greeting()];
  if (d.wx) {
    const cond = (CONDITIONS[d.wx.code] || "").toLowerCase();
    say.push(`It's ${Math.round(d.wx.temp)} degrees${cond ? ` and ${cond}` : ""}${d.wx.city && d.wx.city !== "Here" ? ` in ${d.wx.city}` : ""}, with a high of ${Math.round(d.wx.hi)}.`);
  }
  if (d.events && d.events.length) say.push(`Your next event is ${d.events[0].title} ${spokenWhen(d.events[0])}.`);
  else if (d.events) say.push("Your calendar is clear.");
  if (d.reminders && d.reminders.length) {
    const n = d.reminders.length;
    say.push(`You have ${n === 3 ? "a few" : n} reminder${n === 1 ? "" : "s"}. First up: ${d.reminders[0].title}.`);
  }
  if (d.b.charging) say.push(`Power at ${d.b.pct} percent and charging.`);
  else if (d.b.pct <= 20) say.push(`Power is low, at ${d.b.pct} percent. I'd plug in soon.`);
  else say.push(`Power at ${d.b.pct} percent.`);
  if (d.cd.days > 0) say.push(`${d.cd.days} day${d.cd.days === 1 ? "" : "s"} until ${d.cd.label}.`);
  else if (d.cd.days === 0) say.push(`${d.cd.label} is today.`);
  return say.join(" ");
}

// ---- JARVIS alerts (notifications) ----
async function scheduleAlerts(d) {
  if (!ALERTS) return;
  const state = readCache("alerts.json") || {};
  try {
    const [hh, mm] = MORNING.split(":").map(Number);
    const morning = new Notification();
    morning.identifier = "ironhud-morning";
    morning.title = "J.A.R.V.I.S";
    morning.body = `Good morning, ${NAME}. Tap for today's briefing.`;
    morning.openURL = URLScheme.forRunningScript();
    morning.setDailyTrigger(hh, mm, true);
    await morning.schedule();

    if (d.events) {
      const ids = [];
      for (const ev of d.events) {
        if (ev.allDay) continue;
        const at = new Date(ev.start.getTime() - EVENT_WARNING * 60000);
        if (at <= new Date()) continue;
        const n = new Notification();
        n.identifier = `ironhud-ev-${ev.id}-${ev.start.getTime()}`;
        n.title = "J.A.R.V.I.S";
        n.body = `${ev.title} starts in ${EVENT_WARNING} minutes, ${NAME}.`;
        n.openURL = URLScheme.forRunningScript();
        n.setTriggerDate(at);
        await n.schedule();
        ids.push(n.identifier);
      }
      const pending = await Notification.allPending();
      const stale = pending.map((n) => n.identifier).filter((id) => id && id.startsWith("ironhud-ev-") && !ids.includes(id));
      if (stale.length) await Notification.removePending(stale);
    }

    if (d.b.pct <= 20 && !d.b.charging && Date.now() - (state.lowAt || 0) > 3 * 3600e3) {
      const n = new Notification();
      n.identifier = "ironhud-battery";
      n.title = "J.A.R.V.I.S";
      n.body = `Power at ${d.b.pct}%, ${NAME}. Recommend charging.`;
      await n.schedule();
      state.lowAt = Date.now();
    }
    writeCache("alerts.json", state);
  } catch (e) {
    // notifications not allowed; the widget still works
  }
}

// ---- Run ----
async function gather() {
  const [wx, events, reminders] = await Promise.all([getWeather(), getEvents(8), getReminders(7)]);
  return { wx, events, reminders, b: battery(), cd: countdown() };
}

function build(family, d) {
  switch (family) {
    case "small": return small(d);
    case "large": return large(d);
    case "extraLarge": return extraLarge(d);
    case "accessoryRectangular": return lockRect(d);
    case "accessoryCircular": return lockCircle(d);
    case "accessoryInline": return lockInline(d);
    case "medium": return medium(d);
    default: return large(d, true); // newer, taller sizes get the full layout with longer lists
  }
}

const data = await gather();
await scheduleAlerts(data);

if (config.runsInWidget) {
  Script.setWidget(build(config.widgetFamily, data));
} else if (config.runsWithSiri) {
  // "Hey Siri, JARVIS": Siri reads the briefing out loud.
  Speech.speak(briefing(data));
} else {
  // Opened in Scriptable, or the widget was tapped: JARVIS speaks, then offers previews.
  Speech.speak(briefing(data));
  const pick = new Alert();
  pick.title = "J.A.R.V.I.S";
  pick.message = briefing(data);
  ["Brief Me Again", "Preview Small", "Preview Medium", "Preview Large"].forEach((s) => pick.addAction(s));
  pick.addCancelAction("Done");
  const i = await pick.presentSheet();
  if (i === 0) Speech.speak(briefing(data));
  if (i === 1) await build("small", data).presentSmall();
  if (i === 2) await build("medium", data).presentMedium();
  if (i === 3) await build("large", data).presentLarge();
}
Script.complete();
