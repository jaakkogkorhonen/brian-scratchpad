import Cocoa

// The service owns the database and creates the one-time code. Keep the
// bootstrap channel private to the two processes, outside URLs and logs.
final class Launcher: NSObject, NSApplicationDelegate, NSWindowDelegate {
    private let server = Process()
    private let output = Pipe()
    private let address = ProcessInfo.processInfo.environment["SCRATCHPAD_ADDR"] ?? "127.0.0.1:18765"
    private var window: NSWindow!
    private var quitting = false

    func applicationDidFinishLaunching(_ notification: Notification) {
        guard let resources = Bundle.main.resourceURL else { fail(); return }
        let scripts = resources.appendingPathComponent("scripts")
        let python = resources.appendingPathComponent("python/bin")
        var env = ProcessInfo.processInfo.environment
        env["PATH"] = python.path + ":/usr/bin:/bin:/usr/sbin:/sbin:/opt/homebrew/bin:/usr/local/bin"
        env["SCRATCHPAD_CALENDAR_PYTHON"] = python.appendingPathComponent("python3").path
        for (key, file) in ["DRIVE_HELPER":"drive", "CALENDAR_TOKEN_HELPER":"calendar-token",
                            "CALENDAR_CONNECT_HELPER":"connect-calendar", "ODOO_TEST_HELPER":"odoo-test-read",
                            "ODOO_COMMIT_HELPER":"odoo-test-commit"] {
            env["SCRATCHPAD_" + key] = scripts.appendingPathComponent(file).path
        }
        env["PYTHONDONTWRITEBYTECODE"] = "1"
        server.environment = env
        server.executableURL = resources.appendingPathComponent("scratchpad")
        server.standardOutput = output
        server.terminationHandler = { [weak self] _ in
            DispatchQueue.main.async {
                guard let self = self, !self.quitting else { return }
                self.fail()
            }
        }
        do { try server.run() } catch { fail(); return }
        DispatchQueue.global().async { [weak self] in
            guard let self = self else { return }
            var buffer = Data()
            while buffer.count < 4096 {
                let part = self.output.fileHandleForReading.availableData
                if part.isEmpty { return }
                buffer.append(part)
                let lines = String(decoding: buffer, as: UTF8.self).components(separatedBy: "\n")
                if lines.count >= 3, lines[1].hasPrefix("Kertakoodi: ") {
                    let code = String(lines[1].dropFirst("Kertakoodi: ".count))
                    DispatchQueue.main.async { self.show(code) }
                    return
                }
            }
        }
    }

    private func show(_ code: String) {
        let version = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? ""
        window = NSWindow(contentRect: NSRect(x:0,y:0,width:440,height:270),
                          styleMask:[.titled,.closable,.miniaturizable], backing:.buffered,defer:false)
        window.title = "Scratchpad " + version
        window.delegate = self
        window.isReleasedWhenClosed = false
        let heading = NSTextField(labelWithString: "Avaa oma työtila")
        heading.font = .systemFont(ofSize: 23, weight: .semibold)
        let guide = NSTextField(wrappingLabelWithString: "Syötä kertakoodi Chromessa. Jätä tämä ikkuna auki työskentelyn ajaksi.")
        let key = NSTextField(labelWithString: code)
        key.font = .monospacedSystemFont(ofSize: 23, weight: .medium)
        key.isSelectable = true
        key.textColor = .systemGreen
        let button = NSButton(title:"Avaa Chromessa",target:self,action:#selector(openChrome))
        button.bezelStyle = .rounded
        button.keyEquivalent = "\r"
        let hint = NSTextField(labelWithString: "Ikkunan sulkeminen pysäyttää paikallisen palvelun.")
        hint.textColor = .secondaryLabelColor
        hint.font = .systemFont(ofSize:12)
        let stack = NSStackView(views:[heading,guide,key,button,hint])
        stack.orientation = .vertical
        stack.alignment = .leading
        stack.spacing = 14
        stack.frame = NSRect(x:28,y:24,width:384,height:222)
        guide.widthAnchor.constraint(equalToConstant:380).isActive = true
        window.contentView?.addSubview(stack)
        window.center()
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps:true)
    }

    @objc func openChrome() {
        guard let url = URL(string:"http://" + address + "/") else { return }
        if let chrome = NSWorkspace.shared.urlForApplication(withBundleIdentifier:"com.google.Chrome") {
            NSWorkspace.shared.open([url],withApplicationAt:chrome,configuration:NSWorkspace.OpenConfiguration())
        } else { NSWorkspace.shared.open(url) }
    }
    private func fail() {
        quitting = true
        let alert = NSAlert()
        alert.messageText = "Scratchpad ei käynnistynyt tai palvelu pysähtyi."
        alert.informativeText = "Sulje aiempi Scratchpad ja yritä uudelleen. Tarkista myös työtilan käyttöoikeudet."
        alert.runModal()
        NSApp.terminate(nil)
    }
    func windowWillClose(_ notification: Notification) { NSApp.terminate(nil) }
    func applicationWillTerminate(_ notification: Notification) {
        quitting = true
        if server.isRunning { server.terminate(); server.waitUntilExit() }
    }
}
let app = NSApplication.shared
let delegate = Launcher()
app.delegate = delegate
app.setActivationPolicy(.regular)
let menu = NSMenu()
let top = menu.addItem(withTitle:"Scratchpad",action:nil,keyEquivalent:"")
top.submenu = NSMenu()
top.submenu?.addItem(withTitle:"Lopeta Scratchpad",action:#selector(NSApplication.terminate(_:)),keyEquivalent:"q")
let edit = menu.addItem(withTitle:"Muokkaa",action:nil,keyEquivalent:"")
edit.submenu = NSMenu(title:"Muokkaa")
edit.submenu?.addItem(withTitle:"Kopioi",action:#selector(NSText.copy(_:)),keyEquivalent:"c")
edit.submenu?.addItem(withTitle:"Valitse kaikki",action:#selector(NSText.selectAll(_:)),keyEquivalent:"a")
app.mainMenu = menu
app.run()
