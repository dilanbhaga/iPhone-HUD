# HUD

A clean, Apple-style screen for your iPhone that shows what you need at a glance:

- **Time and date**, big and easy to read
- **Weather** for where you are: temperature, conditions, today's high and low, and the next few hours. The card's color follows the sky (blue by day, navy at night, grey when it's cloudy).
- **Timer** with one-tap lengths (1 min to 1 hour) and a chime when it's done
- **Stopwatch** with laps. The fastest lap shows in green and the slowest in red.
- **Keep Screen On**, so it can sit on your desk or nightstand

Tips:
- Tap the temperature to switch between °F and °C.
- Tap the place name to look up another city, or to go back to your current location.
- Turn the phone sideways for a two-column layout.

## Put it on your iPhone

The app is a web page, so it needs to be online first (location only works on a secure https page):

1. On GitHub, open this repository's **Settings › Pages**.
2. Choose **Deploy from a branch**, pick this branch and the `/ (root)` folder, then **Save**.
   (On a free GitHub plan the repository has to be public.)
3. After about a minute, open the link GitHub shows (`https://<user>.github.io/<repo>/`) in **Safari** on your iPhone.
4. Tap **Share › Add to Home Screen**. Open **HUD** from your Home Screen and allow Location when asked.

## Good to know

- Weather comes from [Open-Meteo](https://open-meteo.com) (free, no account), and the place name comes from BigDataCloud. Your rough location is sent to them to get the forecast.
- iPhone pauses web apps in the background. The timer still knows when it ends, but the chime only plays while the app is on screen.
- iPhone doesn't let apps read your notifications, and web apps can't see your calendar, so neither is shown here.

## Files

| File | What it does |
| --- | --- |
| `index.html` | Page layout |
| `style.css` | Look and feel |
| `app.js` | Clock, weather, timer, stopwatch |
| `sw.js` | Works offline after the first visit |
| `manifest.webmanifest`, `icons/` | Home Screen icon and name |
