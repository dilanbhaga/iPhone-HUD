// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-blue; icon-glyph: atom;

// ============================================================
//  HUD  ·  opens your HUD full screen, with your calendar,
//  reminders, battery and location sent into it.
//  (Web pages can't read the iPhone calendar; Scriptable can.)
// ============================================================

const HUD_URL = "https://dilanbhaga.github.io/iPhone-HUD/";
const DAYS_AHEAD = 7;

async function collect() {
  const now = new Date();
  const startOfDay = new Date(now); startOfDay.setHours(0, 0, 0, 0);
  const end = new Date(startOfDay.getTime() + (DAYS_AHEAD + 1) * 864e5);

  let events = [];
  try {
    const list = await CalendarEvent.between(startOfDay, end, []);
    events = list
      .filter((e) => e.endDate > now)
      .sort((a, b) => a.startDate - b.startDate)
      .slice(0, 40)
      .map((e) => {
        let color = null;
        try { const hex = e.calendar && e.calendar.color ? e.calendar.color.hex : null; if (hex) color = "#" + hex.replace("#", "").slice(0, 6); } catch (x) {}
        return { title: e.title, start: e.startDate.toISOString(), end: e.endDate.toISOString(), allDay: e.isAllDay, location: e.location || "", color };
      });
  } catch (err) {
    events = null; // calendar access is off
  }

  let reminders = [];
  try {
    const due = (r) => (r.dueDate ? r.dueDate.getTime() : Number.MAX_SAFE_INTEGER);
    reminders = (await Reminder.allIncomplete())
      .sort((a, b) => due(a) - due(b))
      .slice(0, 10)
      .map((r) => ({ title: r.title, due: r.dueDate ? r.dueDate.toISOString() : null }));
  } catch (err) {
    reminders = [];
  }

  let location = null;
  try {
    Location.setAccuracyToThreeKilometers();
    const l = await Location.current();
    let city = "";
    try {
      const g = await Location.reverseGeocode(l.latitude, l.longitude);
      city = (g && g[0] && (g[0].locality || g[0].administrativeArea)) || "";
    } catch (x) {}
    location = { lat: l.latitude, lon: l.longitude, city };
  } catch (err) {}

  return { host: "scriptable", events, reminders, location, battery: { level: Device.batteryLevel(), charging: Device.isCharging() }, at: Date.now() };
}

const view = new WebView();
// App buttons inside the HUD (WhatsApp, Instagram, Snapchat) open the real apps.
view.shouldAllowRequest = (req) => {
  const url = String(req.url || "");
  if (/^(https?:|about:|data:|blob:)/i.test(url)) return true;
  // JARVIS speaking: the HUD hands its words to the iPhone's speech engine.
  if (url.startsWith("hudspeak:")) {
    Speech.speak(decodeURIComponent(url.slice("hudspeak:".length)));
    return false;
  }
  Safari.open(url);
  return false;
};
await view.loadURL(HUD_URL);

async function send() {
  const data = await collect();
  await view.evaluateJavaScript(`window.hudInject && window.hudInject(${JSON.stringify(data)})`, false);
}
await send();
const refresher = Timer.schedule(5 * 60 * 1000, true, () => { send(); });
await view.present(true);
refresher.invalidate();
Script.complete();
