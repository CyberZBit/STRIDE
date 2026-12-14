import ExpoModulesCore
import UIKit
import UniformTypeIdentifiers

// Files grants access only to the folder the user chooses. Keep the bookmark
// private to this installation, outside the exported SQLite database.
final class StrideBackups: NSObject, UIDocumentPickerDelegate {
  private let prefs = UserDefaults.standard
  private let files = FileManager.default
  private let bookmark = "stride.backup.folder"
  private let label = "stride.backup.name"
  private let last = "stride.backup.last"
  private let history = "stride.backup.files"
  private let staging = FileManager.default.temporaryDirectory
    .appendingPathComponent("STRIDE-Backup-Staging", isDirectory: true)
  private var pending: (folder: Bool, promise: Promise)?

  func status() -> [String: Any] {
    var result: [String: Any] = ["folder": NSNull(), "last": NSNull()]
    if let name = prefs.string(forKey: label) { result["folder"] = name }
    if let time = prefs.object(forKey: last) { result["last"] = time }
    return result
  }

  func disable() {
    for key in [bookmark, label, last] { prefs.removeObject(forKey: key) }
  }

  func clear() {
    try? files.removeItem(at: staging)
  }

  func prepare() throws -> URL {
    clear()
    try files.createDirectory(at: staging, withIntermediateDirectories: true)
    return staging.appendingPathComponent("walks.sqlite")
  }

  func pick(folder: Bool, presenter: UIViewController?, promise: Promise) {
    guard pending == nil, let presenter, presenter.viewIfLoaded?.window != nil else {
      promise.reject("PICKER_BUSY", "Cannot open Files right now.")
      return
    }
    let type: UTType = folder ? .folder : .data
    let picker = UIDocumentPickerViewController(forOpeningContentTypes: [type], asCopy: false)
    picker.allowsMultipleSelection = false
    picker.delegate = self
    pending = (folder, promise)
    presenter.present(picker, animated: true)
  }

  func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
    guard let request = pending else { return }
    pending = nil
    if request.folder { request.promise.resolve(false) }
    else { request.promise.resolve(nil) }
  }

  func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
    guard let url = urls.first, let request = pending else {
      documentPickerWasCancelled(controller)
      return
    }
    pending = nil
    DispatchQueue.global(qos: .utility).async {
      let access = url.startAccessingSecurityScopedResource()
      defer { if access { url.stopAccessingSecurityScopedResource() } }
      do {
        if request.folder {
          let data = try url.bookmarkData(options: .minimalBookmark, includingResourceValuesForKeys: nil, relativeTo: nil)
          self.prefs.set(data, forKey: self.bookmark)
          self.prefs.set(url.lastPathComponent, forKey: self.label)
          self.prefs.removeObject(forKey: self.last)
          request.promise.resolve(true)
        } else {
          let destination = try self.prepare()
          var coordinationError: NSError?
          var copyResult: Result<Void, Error>?
          NSFileCoordinator().coordinate(readingItemAt: url, options: [], error: &coordinationError) { source in
            copyResult = Result {
              let values = try source.resourceValues(forKeys: [.isRegularFileKey, .isSymbolicLinkKey])
              guard values.isRegularFile == true, values.isSymbolicLink != true else { throw CocoaError(.fileReadCorruptFile) }
              try self.files.copyItem(at: source, to: destination)
            }
          }
          if let coordinationError { throw coordinationError }
          guard let copyResult else { throw CocoaError(.fileReadUnknown) }
          try copyResult.get()
          request.promise.resolve(destination.path)
        }
      } catch {
        request.promise.reject(error)
      }
    }
  }

  func commit() throws -> Bool {
    guard let data = prefs.data(forKey: bookmark) else { throw CocoaError(.fileNoSuchFile) }
    var stale = false
    let folder = try URL(resolvingBookmarkData: data, options: [.withoutUI], relativeTo: nil,
                         bookmarkDataIsStale: &stale)
    let access = folder.startAccessingSecurityScopedResource()
    defer { if access { folder.stopAccessingSecurityScopedResource() } }
    if stale {
      let updated = try folder.bookmarkData(options: .minimalBookmark, includingResourceValuesForKeys: nil, relativeTo: nil)
      prefs.set(updated, forKey: bookmark)
    }
    let source = staging.appendingPathComponent("walks.sqlite")
    let now = Date()
    let stamp = ISO8601DateFormatter().string(from: now).replacingOccurrences(of: ":", with: "-")
    let name = "STRIDE-\(stamp)-\(UUID().uuidString).sqlite"
    var failure: NSError?
    var result: Result<Bool, Error>?
    NSFileCoordinator().coordinate(writingItemAt: folder, options: .forMerging, error: &failure) { directory in
      result = Result {
        let target = directory.appendingPathComponent(name)
        try self.files.copyItem(at: source, to: target)
        guard self.files.contentsEqual(atPath: source.path, andPath: target.path) else {
          throw CocoaError(.fileWriteUnknown)
        }
        self.prefs.set(now.timeIntervalSince1970 * 1000, forKey: self.last)
        self.prefs.set(folder.lastPathComponent, forKey: self.label)
        // Only rotate filenames we actually created. Never remove unrelated
        // files, renamed copies, folders or backups from another installation.
        var known = self.prefs.stringArray(forKey: self.history) ?? []
        known.append(name)
        self.prefs.set(known, forKey: self.history)
        guard let entries = try? self.files.contentsOfDirectory(at: directory,
          includingPropertiesForKeys: [.isRegularFileKey, .isSymbolicLinkKey]) else { return false }
        let existing = Set(entries.map { $0.lastPathComponent })
        let here = known.filter { existing.contains($0) }
        var removed = Set<String>()
        var cleaned = true
        for old in here.dropLast(10) {
          let file = directory.appendingPathComponent(old)
          do {
            let info = try file.resourceValues(forKeys: [.isRegularFileKey, .isSymbolicLinkKey])
            guard info.isRegularFile == true, info.isSymbolicLink != true else { cleaned = false; continue }
            try self.files.removeItem(at: file)
            removed.insert(old)
          } catch { cleaned = false }
        }
        self.prefs.set(known.filter { !removed.contains($0) }, forKey: self.history)
        return cleaned
      }
    }
    if let failure { throw failure }
    guard let result else { throw CocoaError(.fileWriteUnknown) }
    return try result.get()
  }
}
