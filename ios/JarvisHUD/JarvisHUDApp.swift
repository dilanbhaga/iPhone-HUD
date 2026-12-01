import SwiftUI

/// JARVIS: the HUD as a real iPhone app.
/// The HUD screen is the web app (so it looks and animates the same); the app adds what a
/// website can't do: calendar, reminders, location, battery, torch, the best voices and keeping
/// the screen on. See NativeBridge.swift.
@main
struct JarvisHUDApp: App {
    var body: some Scene {
        WindowGroup {
            HUDWebView()
                .ignoresSafeArea()
                .background(Color.black)
                .statusBarHidden(true)
                .preferredColorScheme(.dark)
        }
    }
}
