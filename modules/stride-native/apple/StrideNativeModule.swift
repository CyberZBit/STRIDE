import UserNotifications
import ActivityKit
import ExpoModulesCore
import UIKit

public final class StrideNativeModule: Module {
  private let backups = StrideBackups()
  private let sensors = StrideWalkSensors()

  public func definition() -> ModuleDefinition {
    Name("StrideNative")

    AsyncFunction("backupStatus") { () -> [String: Any] in
      self.backups.status()
    }
    AsyncFunction("chooseBackupFolder") { (promise: Promise) in
      self.backups.pick(folder: true, presenter: self.appContext?.utilities?.currentViewController(), promise: promise)
    }.runOnQueue(.main)
    AsyncFunction("pickRestore") { (promise: Promise) in
      self.backups.pick(folder: false, presenter: self.appContext?.utilities?.currentViewController(), promise: promise)
    }.runOnQueue(.main)
    AsyncFunction("disableBackup") {
      self.backups.disable()
    }
    AsyncFunction("backupTempPath") { () throws -> String in
      try self.backups.prepare().path
    }
    AsyncFunction("commitBackup") { () throws -> Bool in
      try self.backups.commit()
    }.runOnQueue(.global(qos: .utility))
    AsyncFunction("clearBackupTemp") {
      self.backups.clear()
    }

    AsyncFunction("autoStatus") { () -> [String: Any] in
      AutomaticWalks.shared.status()
    }.runOnQueue(.main)
    AsyncFunction("enableAuto") { (enabled: Bool) in
      AutomaticWalks.shared.setEnabled(enabled)
    }.runOnQueue(.main)
    AsyncFunction("autoActivities") { (from: Double, to: Double, promise: Promise) in
      AutomaticWalks.shared.activities(from, to, promise)
    }.runOnQueue(.main)
    AsyncFunction("autoSample") { (from: Double, to: Double, promise: Promise) in
      AutomaticWalks.shared.sample(from, to, promise)
    }.runOnQueue(.main)
    AsyncFunction("pruneAuto") { (before: Double) in
      AutomaticWalks.shared.prune(before)
    }.runOnQueue(.main)
    AsyncFunction("allowWalkAlerts") { (promise: Promise) in
      UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { granted, _ in
        promise.resolve(granted)
      }
    }
    AsyncFunction("walkAlert") { (id: String, title: String, message: String) in
      let content = UNMutableNotificationContent()
      content.title = title
      content.body = message
      let request = UNNotificationRequest(identifier: id, content: content, trigger: nil)
      UNUserNotificationCenter.current().add(request, withCompletionHandler: nil)
    }

    AsyncFunction("startWalkSensors") {
      UIApplication.shared.applicationState == .active && self.sensors.start()
    }.runOnQueue(.main)

    AsyncFunction("drainWalkLocations") { (stop: Bool) -> [String: Any] in
      self.sensors.drain(stop: stop)
    }.runOnQueue(.main)

    AsyncFunction("queryWalkSteps") { (from: Double, to: Double, promise: Promise) in
      self.sensors.querySteps(from: from, to: to) { steps in
        if let steps { promise.resolve(steps) }
        else { promise.resolve(nil) }
      }
    }.runOnQueue(.main)

    AsyncFunction("setWalkActivity") {
      (id: String, timerStartedAt: Double, distance: String, paused: Bool, elapsed: String, promise: Promise) in
      Task { @MainActor in
        let timerStart = Date(timeIntervalSince1970: timerStartedAt / 1000)
        let state = WalkActivityAttributes.ContentState(
          distance: distance, paused: paused, elapsed: elapsed, timerStartedAt: timerStart
        )
        let content = ActivityContent(state: state, staleDate: paused ? nil : Date().addingTimeInterval(90))
        if let existing = Activity<WalkActivityAttributes>.activities.first(where: { $0.attributes.sessionId == id }) {
          await existing.update(content)
        } else if !paused && UIApplication.shared.applicationState == .active
            && ActivityAuthorizationInfo().areActivitiesEnabled {
          do {
            let attributes = WalkActivityAttributes(
              sessionId: id, startedAt: timerStart
            )
            _ = try Activity.request(attributes: attributes, content: content, pushType: nil)
          } catch {
            promise.reject(error)
            return
          }
        }
        promise.resolve(nil)
      }
    }

    AsyncFunction("clearWalkActivities") { (promise: Promise) in
      Task { @MainActor in
        for activity in Activity<WalkActivityAttributes>.activities {
          await activity.end(nil, dismissalPolicy: .immediate)
        }
        promise.resolve(nil)
      }
    }

    View(StrideRouteMapView.self) {
      Prop("points") { (view: StrideRouteMapView, points: [[Double]]) in
        view.setPoints(points)
      }
      Prop("live") { (view: StrideRouteMapView, live: Bool) in
        view.isLive = live
      }
      Prop("overviewRequest") { (view: StrideRouteMapView, request: Int) in
        view.overviewRequest = request
      }
      OnViewDidUpdateProps { (view: StrideRouteMapView) in
        view.render()
      }
    }
  }
}
