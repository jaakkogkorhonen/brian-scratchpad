import Foundation

// Older local servers have no discovery endpoint. Match both the listening
// socket and the open profile database, without reading any workspace data.
enum WorkspaceListener: Equatable {
    case absent, occupied, matching

    static func lines(_ args: [String]) -> [String] {
        let task = Process(), pipe = Pipe()
        task.executableURL = URL(fileURLWithPath: "/usr/sbin/lsof")
        task.arguments = ["-nP", "-a", "-u", String(getuid()), "-Fpcn"] + args
        task.standardOutput = pipe
        task.standardError = FileHandle.nullDevice
        do { try task.run() } catch { return [] }
        let bytes = pipe.fileHandleForReading.readDataToEndOfFile()
        task.waitUntilExit()
        guard task.terminationStatus == 0 else { return [] }
        return String(decoding: bytes, as: UTF8.self).split(separator:"\n").map(String.init)
    }

    static func check(_ address: String, profile: String) -> WorkspaceListener {
        guard address.hasPrefix("127.0.0.1:"), let port = UInt16(address.dropFirst(10)),
              port > 0, address == "127.0.0.1:\(port)" else { return .absent }
        let socket = lines(["-iTCP@" + address, "-sTCP:LISTEN"])
        guard !socket.isEmpty else { return .absent }
        let pids = socket.filter { $0.hasPrefix("p") }
        guard pids.count == 1, socket.contains("cscratchpad"), socket.contains("n"+address),
              let pid = Int(pids[0].dropFirst()) else { return .occupied }
        let root = NSHomeDirectory() + "/Library/Application Support/brian-scratchpad"
        let custom = ProcessInfo.processInfo.environment["SCRATCHPAD_DATA_DIR"] ?? ""
        let dir = profile.isEmpty ? (custom.isEmpty ? root : custom) : root+"/profiles/"+profile+"/data"
        let database = URL(fileURLWithPath: dir).appendingPathComponent("scratchpad.db").resolvingSymlinksInPath().path
        let files = lines(["-p", String(pid), database])
        return files.contains("p"+String(pid)) && files.contains("cscratchpad") ? .matching : .occupied
    }
}
