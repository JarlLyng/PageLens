import SafariServices

/// Whether PageLens is turned on in Safari, and the way to its switch.
@MainActor
enum SafariExtension {
    enum Status {
        case on, off
        /// The system can't say: iOS before 26.2, or Safari gave an error.
        case unknown
    }

    static let identifier = "com.iamjarl.pagelens.Extension"

    static func status() async -> Status {
        #if os(macOS)
        // The async version on purpose. Apple's header promises that the completion handler runs on
        // the main actor, but Safari calls it on a background queue, and Swift 6 stops the app there.
        guard let state = try? await SFSafariExtensionManager.stateOfSafariExtension(withIdentifier: identifier)
        else { return .unknown }
        return state.isEnabled ? .on : .off
        #else
        guard #available(iOS 26.2, *) else { return .unknown }
        guard let state = try? await SFSafariExtensionManager.stateOfExtension(withIdentifier: identifier)
        else { return .unknown }
        return state.isEnabled ? .on : .off
        #endif
    }

    /// False where only Safari itself can get to the switch.
    static var canOpenSettings: Bool {
        #if os(macOS)
        true
        #else
        if #available(iOS 26.2, *) { true } else { false }
        #endif
    }

    static func openSettings() {
        #if os(macOS)
        SFSafariApplication.showPreferencesForExtension(withIdentifier: identifier)
        #else
        if #available(iOS 26.2, *) {
            SFSafariSettings.openExtensionsSettings(forIdentifiers: [identifier])
        }
        #endif
    }
}
