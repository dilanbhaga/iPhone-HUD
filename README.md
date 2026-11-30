# Iron HUD

An Iron Man style heads-up display for your iPhone, in red and gold.

**The app** (open it from your Home Screen):
- A glowing clock inside spinning arc-reactor rings, with a seconds ring
- A greeting that changes with the time of day ("Good evening, boss")
- Weather where you are: temperature, conditions, high and low, sunrise and sunset, and the next few hours
- Timer with quick lengths and an alarm
- Stopwatch with laps

**Home Screen widgets** (made with the free Scriptable app), in any size, including Lock Screen:
- A live clock, the date and a greeting
- Weather, sunrise and sunset
- Battery level
- Your next calendar events and reminders
- A countdown to a date you choose

## Open the app

https://dilanbhaga.github.io/iPhone-HUD/

In Safari, tap **Share › Add to Home Screen**.

## Add the widgets

Open the app and tap **Get Home Screen Widgets** for step-by-step instructions, or go to
https://dilanbhaga.github.io/iPhone-HUD/widget.html

## Good to know

- Weather comes from Open-Meteo (free, no account). Your rough location is sent there to get the forecast.
- iPhone doesn't let apps or widgets read your notifications, so they can't be shown.
- The timer alarm only plays while the app is open on screen.

## Files

| File | What it does |
| --- | --- |
| `index.html`, `style.css`, `app.js` | The Iron HUD app |
| `widget.html` | Widget install steps and copy button |
| `widgets/IronHUD.js` | The widget script for Scriptable |
| `sw.js`, `manifest.webmanifest`, `icons/` | Home Screen icon and offline support |
