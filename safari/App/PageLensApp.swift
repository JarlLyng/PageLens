import SwiftUI

@main
struct PageLensApp: App {
    var body: some Scene {
        #if os(macOS)
        Window("PageLens", id: "main") {
            ContentView()
                .frame(minWidth: 420, idealWidth: 480, minHeight: 480, idealHeight: 680)
        }
        .defaultSize(width: 480, height: 680)
        #else
        WindowGroup {
            ContentView()
        }
        #endif
    }
}
