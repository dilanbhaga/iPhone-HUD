# Iron HUD

A futuristic heads-up display for your iPhone, in ice blue.

**The app** (open it from your Home Screen):
- A boot-up sequence with a power-up sound and a spoken JARVIS welcome
- A **Brief me** button: JARVIS reads you the time and weather
- A glowing clock inside spinning arc-reactor rings, with a seconds ring
- A greeting that changes with the time of day ("Good evening, boss")
- Weather where you are: temperature, conditions, high and low, sunrise and sunset, and the next few hours
- Timer with quick lengths and an alarm
- Stopwatch with laps
- App launcher: hold the reactor button in the bottom-right corner, slide to WhatsApp, Instagram, Snapchat or the Torch, and let go (or just tap the button). The torch runs a one-action Shortcut named "Torch" (Set Flashlight › Toggle), since websites can't switch the flashlight

**Home Screen widgets** (made with the free Scriptable app), in any size, including Lock Screen:
- A live clock, the date and a greeting
- Weather, sunrise and sunset
- Battery level
- Your next calendar events and reminders
- A countdown to a date you choose
- Buttons that open WhatsApp, Instagram and Snapchat (medium and larger sizes)
- Tap the widget, or say **"Hey Siri, JARVIS"**, for a spoken briefing
- JARVIS alerts: a morning briefing, a heads-up before events, and a low-battery warning

**Your calendar in the HUD**: a Shortcuts automation can open the HUD with your calendar and battery in the link: `?bat=<0-100>&cal=<lines of Title|Start|End|All day|Location>` (ISO 8601 dates). Steps are on the Setup page.

**Wallpapers** for the Lock Screen and Home Screen, in `wallpapers/`.

## The JARVIS iPhone app

A real app (in `ios/`) that shows the HUD full screen and adds your calendar, reminders, location, battery, torch, the best installed voice and keep-screen-on. Install it from a Mac with Xcode: see [ios/README.md](ios/README.md).

## Open the app

https://dilanbhaga.github.io/iPhone-HUD/

In Safari, tap **Share › Add to Home Screen**.

## Add the widgets, Siri and wallpapers

Open the app and tap **Widgets, Siri & Wallpapers** for step-by-step instructions, or go to
https://dilanbhaga.github.io/iPhone-HUD/widget.html

## Good to know

- Weather comes from Open-Meteo (free, no account). Your rough location is sent there to get the forecast.
- iPhone doesn't let apps or widgets read your notifications, so they can't be shown.
- The timer alarm only plays while the app is open on screen.

## Files

| File | What it does |
| --- | --- |
| `index.html`, `style.css`, `app.js` | The Iron HUD app |
| `widget.html` | Widget, Siri and wallpaper steps, with a copy button |
| `wallpapers/` | Lock Screen and Home Screen wallpapers (1290 × 2796) |
| `widgets/IronHUD.js` | The widget script for Scriptable |
| `widgets/HUD.js` | Opens the HUD in Scriptable with your calendar |
| `sw.js`, `manifest.webmanifest`, `icons/` | Home Screen icon and offline support |
