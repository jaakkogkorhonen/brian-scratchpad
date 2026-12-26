import Cocoa

// The service owns the database and creates the one-time code. Keep the
// bootstrap channel private to the two processes, outside URLs and logs.
final class Launcher: NSObject, NSApplicationDelegate, NSWindowDelegate {
    private let server = Process()
    private let output = Pipe()
    private let address = ProcessInfo.processInfo.environment["SCRATCHPAD_ADDR"] ?? "127.0.0.1:18765"
    private var window: NSWindow!
    private var quitting = false
    private var profile = ""

    private func chooseProfile() -> Bool {
        let dialog = NSAlert()
        dialog.messageText = "Valitse paikallinen työtila"
        dialog.informativeText = "Jätä kenttä tyhjäksi avataksesi oletustyötilan. Anna uudelle työtilille oma nimi. Aiemman nimen kirjoittaminen avaa sen tiedot. Käytä kirjaimia a–z ja numeroita."
        let field = NSTextField(frame:NSRect(x:0,y:0,width:280,height:24))
        field.placeholderString = "Oletustyötila"
        field.stringValue = ProcessInfo.processInfo.environment["SCRATCHPAD_PROFILE"] ?? ""
        dialog.accessoryView = field
        dialog.addButton(withTitle:"Avaa työtila")
        dialog.addButton(withTitle:"Peruuta")
        dialog.window.initialFirstResponder = field
        while dialog.runModal() == .alertFirstButtonReturn {
            let value = field.stringValue.trimmingCharacters(in:.whitespaces)
            if value.isEmpty || value.range(of:"^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$",options:.regularExpression) != nil {
                profile = value.lowercased()
                return true
            }
            dialog.messageText = "Tarkista työtilan nimi (1–64 merkkiä)"
        }
        return false
    }

    @objc func importClient() {
        let panel = NSOpenPanel()
        panel.title = "Valitse Googlen työpöytäsovelluksen JSON-tiedosto"
        panel.allowsMultipleSelection = false
        guard panel.runModal() == .OK, let file = panel.url,
              let resources = Bundle.main.resourceURL else { return }
        let task = Process()
        task.executableURL = resources.appendingPathComponent("python/bin/python3")
        task.arguments = ["-I",resources.appendingPathComponent("scripts/calendar-auth.py").path,"install-client",file.path]
        var env = server.environment ?? [:]
        if !profile.isEmpty {
            env["SCRATCHPAD_GOOGLE_CONFIG"] = NSHomeDirectory() + "/Library/Application Support/brian-scratchpad/profiles/" + profile + "/google"
        }
        task.environment = env
        let result = NSAlert()
        result.messageText = "Tarkista Googlen työpöytäsovelluksen JSON-tiedosto."
        do {
            try task.run()
            task.waitUntilExit()
            if task.terminationStatus == 0 {
                result.messageText = "Asiakastiedosto tallennettu. Avaa Chromessa Yhteydet ja kirjaudu työtilillä."
            }
        } catch { result.messageText = "Google-asetusten tuonti ei käynnistynyt." }
        result.runModal()
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        guard let resources = Bundle.main.resourceURL else { fail(); return }
        let preferred = (ProcessInfo.processInfo.environment["SCRATCHPAD_PROFILE"] ?? "").lowercased()
        if (preferred.isEmpty || preferred.range(of:"^[a-z0-9][a-z0-9._-]{0,63}$",options:.regularExpression) != nil),
           WorkspaceListener.check(address, profile: preferred) == .matching {
            openExisting()
            return
        }
        guard chooseProfile() else { NSApp.terminate(nil); return }
        switch WorkspaceListener.check(address, profile: profile) {
        case .matching: openExisting(); return
        case .occupied: fail(occupied: true); return
        case .absent: break
        }
        let scripts = resources.appendingPathComponent("scripts")
        let python = resources.appendingPathComponent("python/bin")
        var env = ProcessInfo.processInfo.environment
        env["SCRATCHPAD_PROFILE"] = profile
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
                switch WorkspaceListener.check(self.address, profile: self.profile) {
                case .matching: self.openExisting()
                case .occupied: self.fail(occupied: true)
                case .absent: self.fail()
                }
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
        window = NSWindow(contentRect: NSRect(x:0,y:0,width:440,height:335),
                          styleMask:[.titled,.closable,.miniaturizable], backing:.buffered,defer:false)
        window.title = "Scratchpad " + version
        window.delegate = self
        window.isReleasedWhenClosed = false
        let heading = NSTextField(labelWithString: profile.isEmpty ? "Oletustyötila" : "Työtila · " + profile)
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
        let setup = NSButton(title:"Tuo Google-asiakastiedosto…",target:self,action:#selector(importClient))
        let stack = NSStackView(views:[heading,guide,key,button,setup,hint])
        stack.orientation = .vertical
        stack.alignment = .leading
        stack.spacing = 14
        stack.frame = NSRect(x:28,y:24,width:384,height:287)
        guide.widthAnchor.constraint(equalToConstant:380).isActive = true
        window.contentView?.addSubview(stack)
        window.center()
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps:true)
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        if server.isRunning && window != nil {
            window.makeKeyAndOrderFront(nil)
            openChrome()
        }
        return false
    }
    private func openExisting() { showBrowser(exitAfterOpen: true) }
    @objc func openChrome() { showBrowser(exitAfterOpen: false) }
    private func showBrowser(exitAfterOpen: Bool) {
        guard let url = URL(string:"http://" + address + "/") else { fail(); return }
        let workspace = NSWorkspace.shared
        let done: (NSRunningApplication?, Error?) -> Void = { _, error in
            DispatchQueue.main.async {
                if error != nil {
                    let alert = NSAlert()
                    alert.messageText = "Selainta ei voitu avata."
                    alert.informativeText = "Avaa Chromessa " + url.absoluteString
                    alert.runModal()
                }
                if exitAfterOpen { NSApp.terminate(nil) }
            }
        }
        if let chrome = workspace.urlForApplication(withBundleIdentifier:"com.google.Chrome") {
            workspace.open([url],withApplicationAt:chrome,configuration:NSWorkspace.OpenConfiguration(),completionHandler:done)
        } else { workspace.open(url,configuration:NSWorkspace.OpenConfiguration(),completionHandler:done) }
    }
    private func fail(occupied: Bool = false) {
        guard !quitting else { return }
        quitting = true
        let alert = NSAlert()
        alert.messageText = occupied ? "Työtilan osoite on varattu." : "Scratchpad ei käynnistynyt tai palvelu pysähtyi."
        alert.informativeText = occupied ? "Osoitteessa " + address + " toimii toinen työtila tai ohjelma. Valitse toinen portti." : "Tarkista työtilan käyttöoikeudet ja käynnistä Scratchpad uudelleen."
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
