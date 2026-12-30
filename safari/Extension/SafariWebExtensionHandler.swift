import Foundation

/// Safari requires this class. PageLens does everything in the web extension
/// and never sends the app a message, so there is nothing to answer.
final class SafariWebExtensionHandler: NSObject, NSExtensionRequestHandling {
    func beginRequest(with context: NSExtensionContext) {
        context.completeRequest(returningItems: nil)
    }
}
