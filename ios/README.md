# JARVIS iPhone app

A real iPhone app that shows the HUD full screen and adds what a website can't do:
your calendar and reminders, location for the weather, battery, the torch,
the best installed voice (like Jamie) and keeping the screen on.

The HUD screen itself loads from https://dilanbhaga.github.io/iPhone-HUD/, so design
updates show up without rebuilding the app.

## Put it on your iPhone (Mac + free Apple ID)

1. Install **Xcode** from the Mac App Store (free).
2. Download this project: https://github.com/dilanbhaga/iPhone-HUD/archive/refs/heads/claude/iphone-heads-up-display-79jxjp.zip
   and unzip it.
3. Open `ios/JarvisHUD.xcodeproj`.
4. In Xcode: **Settings › Accounts › +**, and sign in with your Apple ID.
5. Click **JarvisHUD** in the left list, then **Signing & Capabilities**. Set **Team** to your name.
   If it complains about the Bundle Identifier, change it to something unique, like `com.yourname.jarvishud`.
6. Plug your iPhone into the Mac and tap **Trust** on the phone.
   On the iPhone: **Settings › Privacy & Security › Developer Mode › On** (it restarts).
7. At the top of Xcode, pick your iPhone, then press **▶ Run**.
8. The first time, on the iPhone: **Settings › General › VPN & Device Management**, tap your Apple ID and **Trust**.
9. Open **JARVIS** and allow Calendar, Reminders and Location.

## Every 7 days

With a free Apple ID the app stops opening after 7 days. Open the project in Xcode on your Mac,
connect your iPhone, and press **▶ Run** again. A weekly reminder helps.
