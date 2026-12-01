import AVFoundation
import CoreLocation
import EventKit
import UIKit
import WebKit

/// Gives the HUD page what a website can't have on iPhone.
///
/// From the page (window.webkit.messageHandlers.hud.postMessage):
///   { type: "speak", text }   speak with the best installed voice (Premium/Enhanced British first)
///   { type: "torch" }         switch the flashlight on or off
///   { type: "awake", on }     keep the screen on
///
/// To the page (window.hudInject): calendar events, reminders, location and battery,
/// sent when the page loads, when the app comes back to the front, when the calendar
/// changes, when the location updates, and every 5 minutes.
final class NativeBridge: NSObject, WKScriptMessageHandler, WKNavigationDelegate, CLLocationManagerDelegate, AVSpeechSynthesizerDelegate {
    weak var webView: WKWebView?

    private let store = EKEventStore()
    private let locationManager = CLLocationManager()
    private let geocoder = CLGeocoder()
    private let speech = AVSpeechSynthesizer()
    private var location: [String: Any]?
    private var refreshTimer: Timer?
    private var pageReady = false
    private var askedForAccess = false

    private static let iso: ISO8601DateFormatter = {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime]
        return f
    }()

    override init() {
        super.init()
        UIDevice.current.isBatteryMonitoringEnabled = true
        locationManager.delegate = self
        locationManager.desiredAccuracy = kCLLocationAccuracyKilometer
        speech.delegate = self

        let center = NotificationCenter.default
        center.addObserver(self, selector: #selector(appBecameActive), name: UIApplication.didBecomeActiveNotification, object: nil)
        center.addObserver(self, selector: #selector(calendarChanged), name: .EKEventStoreChanged, object: store)
        center.addObserver(self, selector: #selector(batteryChanged), name: UIDevice.batteryStateDidChangeNotification, object: nil)

        refreshTimer = Timer.scheduledTimer(withTimeInterval: 300, repeats: true) { [weak self] _ in
            self?.sendData()
        }
    }

    deinit {
        refreshTimer?.invalidate()
        NotificationCenter.default.removeObserver(self)
    }

    // MARK: - Messages from the HUD

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any], let type = body["type"] as? String else { return }
        switch type {
        case "speak":
            if let text = body["text"] as? String { speak(text) }
        case "torch":
            toggleTorch()
        case "awake":
            UIApplication.shared.isIdleTimerDisabled = (body["on"] as? Bool) ?? false
        default:
            break
        }
    }

    // MARK: - Voice

    private func speak(_ text: String) {
        let session = AVAudioSession.sharedInstance()
        try? session.setCategory(.playback, mode: .spokenAudio, options: [.duckOthers])
        try? session.setActive(true)
        if speech.isSpeaking { speech.stopSpeaking(at: .immediate) }
        let utterance = AVSpeechUtterance(string: text)
        utterance.voice = Self.bestVoice()
        utterance.rate = AVSpeechUtteranceDefaultSpeechRate * 0.98
        utterance.pitchMultiplier = 0.95
        speech.speak(utterance)
    }

    func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }

    /// Prefers downloaded Premium/Enhanced British voices (like Jamie), then any British voice.
    static func bestVoice() -> AVSpeechSynthesisVoice? {
        let english = AVSpeechSynthesisVoice.speechVoices().filter { $0.language.hasPrefix("en") }
        func score(_ voice: AVSpeechSynthesisVoice) -> Int {
            var s = 0
            if voice.language == "en-GB" { s += 30 }
            switch voice.quality {
            case .premium: s += 50
            case .enhanced: s += 40
            default: break
            }
            if ["Jamie", "Daniel", "Arthur", "Malcolm", "Oliver"].contains(where: { voice.name.contains($0) }) { s += 15 }
            if #available(iOS 17.0, *), voice.voiceTraits.contains(.isNoveltyVoice) { s -= 100 }
            return s
        }
        return english.max { score($0) < score($1) } ?? AVSpeechSynthesisVoice(language: "en-GB")
    }

    // MARK: - Torch

    private func toggleTorch() {
        guard let device = AVCaptureDevice.default(for: .video), device.hasTorch else { return }
        do {
            try device.lockForConfiguration()
            device.torchMode = device.torchMode == .on ? .off : .on
            device.unlockForConfiguration()
        } catch {
            // Torch busy (for example the camera is in use): leave it.
        }
    }

    // MARK: - Page loading and links

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = navigationAction.request.url, let scheme = url.scheme?.lowercased() else {
            decisionHandler(.allow)
            return
        }
        if ["http", "https", "about", "data", "blob"].contains(scheme) {
            decisionHandler(.allow)
            return
        }
        // WhatsApp, Instagram, Snapchat and other app links open the real apps.
        UIApplication.shared.open(url)
        decisionHandler(.cancel)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        pageReady = true
        requestAccessIfNeeded()
        sendData()
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        let e = error as NSError
        guard e.domain == NSURLErrorDomain, e.code != NSURLErrorCancelled else { return }
        showOffline()
    }

    private func showOffline() {
        let retry = HUDWebView.hudURL.absoluteString
        let html = """
        <!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head>
        <body style="margin:0;height:100vh;display:grid;place-items:center;background:#03070b;color:#c9f6ff;font:17px -apple-system,sans-serif;text-align:center">
        <div><p style="font-weight:700;letter-spacing:.3em;color:#5ee7ff">J.A.R.V.I.S</p>
        <p>Can't reach the HUD.<br>Check your internet connection.</p>
        <p><a href="\(retry)" style="color:#5ee7ff;font-weight:700">Try again</a></p></div></body></html>
        """
        webView?.loadHTMLString(html, baseURL: nil)
    }

    // MARK: - Permissions

    private func requestAccessIfNeeded() {
        guard !askedForAccess else { return }
        askedForAccess = true

        locationManager.requestWhenInUseAuthorization()
        refreshLocation()

        let finished: (Bool, Error?) -> Void = { [weak self] _, _ in
            DispatchQueue.main.async { self?.sendData() }
        }
        // Ask one after the other so the two questions don't overlap.
        if #available(iOS 17.0, *) {
            store.requestFullAccessToEvents { [weak self] _, _ in
                self?.store.requestFullAccessToReminders(completion: finished)
            }
        } else {
            store.requestAccess(to: .event) { [weak self] _, _ in
                self?.store.requestAccess(to: .reminder, completion: finished)
            }
        }
    }

    private func hasAccess(_ type: EKEntityType) -> Bool {
        let status = EKEventStore.authorizationStatus(for: type)
        if #available(iOS 17.0, *) {
            return status == .fullAccess
        }
        return status == .authorized
    }

    // MARK: - Location

    private func refreshLocation() {
        let status = locationManager.authorizationStatus
        if status == .authorizedWhenInUse || status == .authorizedAlways {
            locationManager.requestLocation()
        }
    }

    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        refreshLocation()
    }

    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard let loc = locations.last else { return }
        var entry: [String: Any] = ["lat": loc.coordinate.latitude, "lon": loc.coordinate.longitude]
        geocoder.reverseGeocodeLocation(loc) { [weak self] places, _ in
            let place = places?.first
            entry["city"] = place?.locality ?? place?.subAdministrativeArea ?? ""
            DispatchQueue.main.async {
                self?.location = entry
                self?.sendData()
            }
        }
    }

    func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        // No location right now; the HUD keeps its last known place.
    }

    // MARK: - Sending data to the HUD

    @objc private func appBecameActive() {
        guard pageReady else { return }
        refreshLocation()
        sendData()
    }

    @objc private func calendarChanged() {
        DispatchQueue.main.async { self.sendData() }
    }

    @objc private func batteryChanged() {
        DispatchQueue.main.async { self.sendData() }
    }

    private func sendData() {
        guard pageReady else { return }
        var data: [String: Any] = ["host": "native", "at": Date().timeIntervalSince1970 * 1000]
        if let events = calendarEvents() {
            data["events"] = events
        } else {
            data["events"] = NSNull() // the HUD shows how to allow calendar access
        }
        let device = UIDevice.current
        data["battery"] = [
            "level": device.batteryLevel < 0 ? 1.0 : Double(device.batteryLevel),
            "charging": device.batteryState == .charging || device.batteryState == .full,
        ]
        if let location { data["location"] = location }

        fetchReminders { [weak self] reminders in
            var payload = data
            payload["reminders"] = reminders
            guard JSONSerialization.isValidJSONObject(payload),
                  let json = try? JSONSerialization.data(withJSONObject: payload),
                  let text = String(data: json, encoding: .utf8) else { return }
            DispatchQueue.main.async {
                self?.webView?.evaluateJavaScript("window.hudInject && window.hudInject(\(text))", completionHandler: nil)
            }
        }
    }

    private func calendarEvents() -> [[String: Any]]? {
        guard hasAccess(.event) else { return nil }
        let calendar = Calendar.current
        let start = calendar.startOfDay(for: Date())
        guard let end = calendar.date(byAdding: .day, value: 8, to: start) else { return [] }
        let now = Date()
        let predicate = store.predicateForEvents(withStart: start, end: end, calendars: nil)
        return store.events(matching: predicate)
            .filter { $0.endDate > now }
            .sorted { $0.startDate < $1.startDate }
            .prefix(40)
            .map { event in
                var item: [String: Any] = [
                    "title": event.title ?? "Event",
                    "start": Self.iso.string(from: event.startDate),
                    "end": Self.iso.string(from: event.endDate),
                    "allDay": event.isAllDay,
                    "location": event.location ?? "",
                ]
                if let color = event.calendar?.cgColor, let hex = Self.hex(color) { item["color"] = hex }
                return item
            }
    }

    private func fetchReminders(_ done: @escaping ([[String: Any]]) -> Void) {
        guard hasAccess(.reminder) else { done([]); return }
        let predicate = store.predicateForIncompleteReminders(withDueDateStarting: nil, ending: nil, calendars: nil)
        store.fetchReminders(matching: predicate) { reminders in
            func due(_ r: EKReminder) -> Date? {
                guard let parts = r.dueDateComponents else { return nil }
                return Calendar.current.date(from: parts)
            }
            let list = (reminders ?? [])
                .sorted { (due($0) ?? .distantFuture) < (due($1) ?? .distantFuture) }
                .prefix(10)
                .map { reminder -> [String: Any] in
                    var item: [String: Any] = ["title": reminder.title ?? "Reminder"]
                    if let date = due(reminder) { item["due"] = Self.iso.string(from: date) } else { item["due"] = NSNull() }
                    return item
                }
            done(list)
        }
    }

    private static func hex(_ color: CGColor) -> String? {
        guard let srgb = CGColorSpace(name: CGColorSpace.sRGB),
              let converted = color.converted(to: srgb, intent: .defaultIntent, options: nil),
              let c = converted.components, c.count >= 3 else { return nil }
        let to255 = { (v: CGFloat) in Int((min(max(v, 0), 1) * 255).rounded()) }
        return String(format: "#%02X%02X%02X", to255(c[0]), to255(c[1]), to255(c[2]))
    }
}
