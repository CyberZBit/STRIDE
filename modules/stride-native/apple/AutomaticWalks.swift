import CoreLocation
import CoreMotion
import ExpoModulesCore
import UIKit

// Recreate the manager even on a location-triggered cold launch, before React mounts.
public final class StrideLocationSubscriber: ExpoAppDelegateSubscriber {
  public func application(_ application: UIApplication,
                          didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
    AutomaticWalks.shared.refresh()
    return true
  }
  public func applicationDidBecomeActive(_ application: UIApplication) {
    AutomaticWalks.shared.refresh()
  }
}

// Independent from the manual recorder, whose start/stop calls must never reset this buffer.
final class AutomaticWalks: NSObject, CLLocationManagerDelegate {
  static let shared = AutomaticWalks()
  private let manager = CLLocationManager()
  private let motion = CMMotionActivityManager()
  private let pedometer = CMPedometer()
  private let journal = RouteJournal()
  private let key = "stride.auto.since"
  private var running = false
  private var lastTimestamp = 0.0
  private var since: Double { UserDefaults.standard.double(forKey: key) }

  private override init() {
    super.init()
    manager.delegate = self
    manager.activityType = .fitness
    manager.desiredAccuracy = kCLLocationAccuracyNearestTenMeters
    manager.distanceFilter = 8
    manager.pausesLocationUpdatesAutomatically = false
    // Suppress only the optional blue indicator; iOS still enforces required indicators.
    manager.showsBackgroundLocationIndicator = false
  }

  func setEnabled(_ enabled: Bool) {
    if enabled {
      if since == 0 { UserDefaults.standard.set(Date().timeIntervalSince1970 * 1000, forKey: key) }
    } else {
      UserDefaults.standard.removeObject(forKey: key)
      journal.clear()
    }
    refresh()
  }

  func refresh() {
    let allowed = since > 0 && manager.authorizationStatus == .authorizedAlways
      && manager.accuracyAuthorization == .fullAccuracy
      && CMMotionActivityManager.authorizationStatus() == .authorized
      && CMMotionActivityManager.isActivityAvailable() && CMPedometer.isStepCountingAvailable()
    guard allowed != running else { return }
    running = allowed
    if allowed {
      manager.allowsBackgroundLocationUpdates = true
      if CLLocationManager.significantLocationChangeMonitoringAvailable() {
        manager.startMonitoringSignificantLocationChanges()
      }
      manager.startUpdatingLocation()
      motion.startActivityUpdates(to: .main) { [weak self] activity in
        guard let self, self.running, let activity else { return }
        let walking = activity.walking && !activity.automotive && !activity.cycling
        self.manager.desiredAccuracy = walking ? kCLLocationAccuracyBest : kCLLocationAccuracyNearestTenMeters
        self.manager.distanceFilter = walking ? 3 : 8
      }
    } else {
      manager.stopUpdatingLocation()
      manager.stopMonitoringSignificantLocationChanges()
      motion.stopActivityUpdates()
    }
  }

  func status() -> [String: Any] {
    refresh()
    return ["since": since, "running": running, "storageError": journal.failed]
  }

  func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) { refresh() }

  func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
    if (error as? CLError)?.code == .denied { refresh() }
  }

  func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
    guard running else { return }
    for location in locations {
      let stamp = location.timestamp.timeIntervalSince1970 * 1000
      guard stamp >= since, stamp > lastTimestamp, location.horizontalAccuracy >= 0,
            location.horizontalAccuracy <= 30, CLLocationCoordinate2DIsValid(location.coordinate),
            location.timestamp.timeIntervalSinceNow <= 1 else { continue }
      lastTimestamp = stamp
      var point = ["timestamp": stamp, "latitude": location.coordinate.latitude,
                   "longitude": location.coordinate.longitude, "accuracy": location.horizontalAccuracy]
      if location.speed >= 0 { point["speed"] = location.speed }
      journal.append(point, at: stamp)
    }
  }

  func activities(_ from: Double, _ to: Double, _ promise: Promise) {
    motion.queryActivityStarting(from: Date(timeIntervalSince1970: from / 1000),
                                 to: Date(timeIntervalSince1970: to / 1000), to: .main) { events, error in
      if let error { promise.reject(error); return }
      guard let events else { promise.resolve(nil); return }
      let rows: [[String: Any]] = events.map { item in
        let kind: String
        if item.automotive || item.cycling || item.running { kind = "transport" }
        else if item.walking { kind = "walk" }
        else { kind = "idle" }
        return ["time": item.startDate.timeIntervalSince1970 * 1000, "kind": kind]
      }
      promise.resolve(rows)
    }
  }

  func sample(_ from: Double, _ to: Double, _ promise: Promise) {
    pedometer.queryPedometerData(from: Date(timeIntervalSince1970: from / 1000),
                                to: Date(timeIntervalSince1970: to / 1000)) { [journal] data, error in
      if let error { promise.reject(error); return }
      guard let data else { promise.resolve(nil); return }
      journal.read(from, to) { points in
        var sample: [String: Any] = ["steps": data.numberOfSteps.intValue, "fixes": points]
        if let distance = data.distance { sample["meters"] = distance.doubleValue }
        promise.resolve(sample)
      }
    }
  }

  func prune(_ before: Double) { journal.prune(before) }
}

// Append one JSON line per fix. Ignore an incomplete line after an interrupted write.
// File protection permits writes with the screen locked after the first unlock.
private final class RouteJournal {
  private let io = DispatchQueue(label: "stride.route-journal", qos: .utility)
  private let root = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
    .appendingPathComponent("AutoRoutes", isDirectory: true)
  private var currentHour: Int?
  private(set) var failed = false // accessed on the main queue
  private func hour(_ time: Double) -> Int { Int(time / 3600000) }

  func append(_ fix: [String: Double], at stamp: Double) {
    io.async { [self] in
      do {
        let bucket = hour(stamp)
        if currentHour != bucket {
          var folder = root
          try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
          var values = URLResourceValues()
          values.isExcludedFromBackup = true
          try folder.setResourceValues(values)
          removeOldFiles(before: stamp - 7 * 86400000)
          currentHour = bucket
        }
        let url = root.appendingPathComponent(String(bucket))
        var bytes = try JSONEncoder().encode(fix)
        bytes.append(10)
        if FileManager.default.fileExists(atPath: url.path) {
          let handle = try FileHandle(forWritingTo: url)
          defer { try? handle.close() }
          try handle.seekToEnd()
          try handle.write(contentsOf: bytes)
        } else {
          try bytes.write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        }
        DispatchQueue.main.async { self.failed = false }
      } catch {
        DispatchQueue.main.async { self.failed = true }
      }
    }
  }

  func read(_ start: Double, _ end: Double, completion: @escaping ([[String: Double]]) -> Void) {
    io.async { [self] in
      var points: [[String: Double]] = []
      let decoder = JSONDecoder()
      for bucket in hour(start)...hour(end) {
        guard let bytes = try? Data(contentsOf: root.appendingPathComponent(String(bucket))) else { continue }
        let lines: [Data] = bytes.split(separator: 10)
        for line in lines {
          guard let fix = try? decoder.decode([String: Double].self, from: Data(line)),
                let time = fix["timestamp"], time >= start && time <= end else { continue }
          points.append(fix)
        }
      }
      completion(points)
    }
  }

  private func removeOldFiles(before time: Double) {
    let files = (try? FileManager.default.contentsOfDirectory(atPath: root.path)) ?? []
    for file in files where (Int(file) ?? Int.max) < hour(time) {
      try? FileManager.default.removeItem(at: root.appendingPathComponent(file))
    }
  }
  func prune(_ before: Double) { io.async { self.removeOldFiles(before: before) } }
  func clear() {
    io.async {
      try? FileManager.default.removeItem(at: self.root)
      self.currentHour = nil
    }
  }
}
