# Dash HUD

A heads-up display for your iPhone. Lay the phone flat on the dashboard and its screen reflects in the windshield, showing:

- **Speed** from GPS, in mph or km/h, eased so the digits don't jump
- **Heading**: a compass tape plus a cardinal and degree readout (GPS course while moving, the phone's compass when stopped)
- **Time, trip distance and max speed**, kept across launches
- **Speed alert**: the speed turns red and an optional beep plays above a limit you set
- **Mirror** and **Rotate 180°** so the reflection reads the right way round
- **Brightness** control for night driving, plus four readout colors
- **Demo Drive** to try it while parked

It's a web app (HTML, CSS and JavaScript, no build step). Once added to the Home Screen it opens full screen and works offline.

## Get it on your iPhone

Location access needs **https**, so the app has to be hosted. GitHub Pages is the simplest option:

1. On GitHub, open the repository's **Settings › Pages**.
2. Under **Build and deployment**, choose **Deploy from a branch**, pick this branch and the `/ (root)` folder, then **Save**.
   (On a free GitHub plan, Pages needs the repository to be public.)
3. After a minute, open the URL GitHub shows (`https://<user>.github.io/<repo>/`) in **Safari** on your iPhone.
4. Tap **Share › Add to Home Screen**, then launch **HUD** from your Home Screen.

## Use it

1. Tap **Start GPS** and allow Location (and Motion & Orientation if asked).
2. Turn on **Mirror**, lay the phone flat on the dashboard below the windshield and tap **Done**.
3. If the reflection reads upside down, turn on **Rotate 180°**.
4. Tap anywhere on the display to bring Settings back.

Tips:
- It works best at night or in low light. In daylight a windshield reflection is faint, so use the phone as a normal dash display.
- Set **Settings › Display & Brightness › Auto-Lock** to **Never** while driving. The app also asks the screen to stay awake.
- The app has to stay on screen to keep reading GPS. iOS pauses web apps in the background.
- GPS speed lags real speed by about a second. Your car's speedometer is the reference.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Display and settings markup |
| `style.css` | Layout and styling |
| `app.js` | GPS, compass, smoothing, alerts, settings |
| `sw.js` | Offline caching |
| `manifest.webmanifest`, `icons/` | Home Screen app metadata |

Add `#demo` to the URL to open straight into the simulated drive.

---

Keep your eyes on the road. The display is a convenience, not a replacement for the car's instruments.
