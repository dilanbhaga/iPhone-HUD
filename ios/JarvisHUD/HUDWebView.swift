import SwiftUI
import WebKit

/// Shows the HUD full screen and connects it to the native bridge.
struct HUDWebView: UIViewRepresentable {
    /// The HUD is loaded from the web, so design updates arrive without rebuilding the app.
    static let hudURL = URL(string: "https://dilanbhaga.github.io/iPhone-HUD/")!

    func makeCoordinator() -> NativeBridge { NativeBridge() }

    func makeUIView(context: Context) -> WKWebView {
        let bridge = context.coordinator

        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        // The HUD posts messages to window.webkit.messageHandlers.hud
        config.userContentController.add(WeakMessageHandler(bridge), name: "hud")

        let webView = WKWebView(frame: .zero, configuration: config)
        webView.isOpaque = false
        webView.backgroundColor = .black
        webView.scrollView.backgroundColor = .black
        // Let the page draw under the notch; it pads itself with the safe-area insets.
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.allowsLinkPreview = false
        webView.navigationDelegate = bridge

        bridge.webView = webView
        webView.load(URLRequest(url: Self.hudURL))
        return webView
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}
}

/// Passes messages on without the web view keeping the bridge alive forever.
final class WeakMessageHandler: NSObject, WKScriptMessageHandler {
    private weak var target: WKScriptMessageHandler?

    init(_ target: WKScriptMessageHandler) {
        self.target = target
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        target?.userContentController(userContentController, didReceive: message)
    }
}
