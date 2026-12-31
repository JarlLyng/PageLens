import IAMJARLDesignTokens
import SwiftUI

private typealias Palette = DesignTokens.Palette
private typealias Spacing = DesignTokens.Spacing

struct ContentView: View {
    @Environment(\.scenePhase) private var scenePhase
    @State private var status = SafariExtension.Status.unknown

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Spacing.xxl) {
                Header()
                StatusCard(status: status)
                if status != .on {
                    Steps(title: "Turn it on", steps: Self.turnOnSteps)
                }
                Steps(title: "Measure a page", steps: Self.measureSteps)
                PrivacyNote()
                Links()
            }
            .frame(maxWidth: 560, alignment: .leading)
            .padding(Spacing.xxl)
            .frame(maxWidth: .infinity)
        }
        .background(Palette.Background.app)
        .foregroundStyle(Palette.Text.primary)
        .tint(Palette.primary)
        // Also runs when the user comes back from Safari's settings.
        .task(id: scenePhase) {
            guard scenePhase == .active else { return }
            status = await SafariExtension.status()
        }
    }

    #if os(macOS)
    private static let turnOnSteps: [LocalizedStringKey] = [
        "Open Safari’s settings with the button above.",
        "Turn on **PageLens** in the list of extensions.",
    ]
    private static let measureSteps: [LocalizedStringKey] = [
        "Open a web page in Safari.",
        "Click the PageLens button in the toolbar.",
        "If Safari asks, allow PageLens on the page.",
    ]
    #else
    // Safari on iPad has a button of its own for extensions, but only when the window is wide. In a
    // narrow one they are in the page menu, as on iPhone. This app can't see how wide Safari is.
    private static let isPad = UIDevice.current.userInterfaceIdiom == .pad
    private static let turnOnSteps: [LocalizedStringKey] = isPad ? [
        "Open a web page in Safari.",
        "Tap the puzzle piece at the right of the address. In a narrow window, tap the button at the left instead.",
        "If you see a menu, choose **Manage Extensions**.",
        "Turn on **PageLens**.",
    ] : [
        "Open a web page in Safari.",
        "Tap the button at the left of the address, then **Manage Extensions**.",
        "Turn on **PageLens**.",
    ]
    private static let measureSteps: [LocalizedStringKey] = isPad ? [
        "Open a web page in Safari.",
        "Tap the puzzle piece at the right of the address. In a narrow window, tap the button at the left instead.",
        "Choose **PageLens**.",
        "If Safari asks, allow PageLens on the page.",
    ] : [
        "Open a web page in Safari.",
        "Tap the button at the left of the address, then **PageLens**.",
        "If Safari asks, allow PageLens on the page.",
    ]
    #endif
}

private struct Header: View {
    var body: some View {
        HStack(spacing: Spacing.lg) {
            Image("Mark")
                .resizable()
                .frame(width: 64, height: 64)
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: Spacing.xs) {
                Text("PageLens")
                    .ijFont(.xl, weight: .bold)
                    .accessibilityAddTraits(.isHeader)
                Text("See the carbon footprint of any web page.")
                    .ijFont(.base)
                    .foregroundStyle(Palette.Text.secondary)
            }
        }
    }
}

private struct StatusCard: View {
    let status: SafariExtension.Status

    var body: some View {
        VStack(alignment: .leading, spacing: Spacing.md) {
            Label(title, systemImage: symbol)
                .ijFont(.base, weight: .semibold)
                .foregroundStyle(status == .on ? Palette.State.success : Palette.Text.primary)
            if SafariExtension.canOpenSettings {
                Button("Open Safari’s settings", action: SafariExtension.openSettings)
                    .buttonStyle(PrimaryButtonStyle())
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(Spacing.lg)
        .background(Palette.Background.card, in: .rect(cornerRadius: DesignTokens.Radius.lg))
    }

    private var title: LocalizedStringKey {
        switch status {
        case .on: "PageLens is on in Safari"
        case .off: "PageLens is off in Safari"
        case .unknown: "PageLens works inside Safari"
        }
    }

    private var symbol: String {
        switch status {
        case .on: "checkmark.circle.fill"
        case .off: "circle.dashed"
        case .unknown: "safari"
        }
    }
}

private struct PrimaryButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .ijFont(.base, weight: .semibold)
            .foregroundStyle(Palette.onPrimary)
            .padding(.horizontal, Spacing.lg)
            .frame(minHeight: 44)
            .background(
                configuration.isPressed ? Palette.primaryPressed : Palette.primary,
                in: .rect(cornerRadius: DesignTokens.Radius.md)
            )
    }
}

private struct Steps: View {
    let title: LocalizedStringKey
    /// Fixed lists, so the position is a stable identity.
    let steps: [LocalizedStringKey]

    var body: some View {
        VStack(alignment: .leading, spacing: Spacing.md) {
            Text(title)
                .ijFont(.lg, weight: .semibold)
                .accessibilityAddTraits(.isHeader)
            ForEach(steps.indices, id: \.self) { index in
                HStack(alignment: .firstTextBaseline, spacing: Spacing.sm) {
                    Text("\(index + 1).")
                        .monospacedDigit()
                        .foregroundStyle(Palette.Text.secondary)
                    Text(steps[index])
                }
                .ijFont(.base)
                .accessibilityElement(children: .combine)
            }
        }
    }
}

private struct PrivacyNote: View {
    var body: some View {
        VStack(alignment: .leading, spacing: Spacing.sm) {
            Text("What leaves your device")
                .ijFont(.lg, weight: .semibold)
                .accessibilityAddTraits(.isHeader)
            Text("Only the site’s name, such as example.com. PageLens sends it to The Green Web Foundation to check for green hosting. The page is measured on your device.")
                .ijFont(.base)
                .foregroundStyle(Palette.Text.secondary)
        }
    }
}

private struct Links: View {
    var body: some View {
        VStack(alignment: .leading, spacing: Spacing.xs) {
            LinkRow(title: "Website and guide", address: "https://pagelens.iamjarl.com")
            LinkRow(title: "Privacy policy", address: "https://pagelens.iamjarl.com/privacy.html")
            LinkRow(title: "Send feedback", address: "mailto:support@iamjarl.com?subject=PageLens%20for%20Safari")
        }
    }
}

private struct LinkRow: View {
    let title: LocalizedStringKey
    let address: String

    var body: some View {
        if let url = URL(string: address) {
            Link(title, destination: url)
                .ijFont(.base)
                .foregroundStyle(Palette.primary)
                .frame(minHeight: 44)
                .contentShape(.rect)
        }
    }
}

#Preview {
    ContentView()
}
