import ExpoModulesCore
import MapKit
import UIKit

final class StrideRouteMapView: ExpoView, MKMapViewDelegate {
  private let map = MKMapView()
  private var points: [[Double]] = []
  private var needsRender = false
  private var renderedLive: Bool?
  private var fitted = false
  private var renderedOverview = 0
  private var routeBounds = MKMapRect.null
  private let accent = UIColor(red: 1, green: 121.0 / 255, blue: 56.0 / 255, alpha: 1)
  var isLive = false
  var overviewRequest = 0

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    clipsToBounds = true
    map.overrideUserInterfaceStyle = .dark
    map.isPitchEnabled = false
    map.delegate = self
    let configuration = MKStandardMapConfiguration(elevationStyle: .flat, emphasisStyle: .muted)
    configuration.pointOfInterestFilter = .excludingAll
    map.preferredConfiguration = configuration
    addSubview(map)
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    map.frame = bounds
    if !fitted { fitRoute(animated: false) }
  }

  func setPoints(_ points: [[Double]]) {
    self.points = points
    needsRender = true
  }

  func render() {
    var latestCoordinate: CLLocationCoordinate2D?
    if needsRender || renderedLive != isLive {
      needsRender = false
      renderedLive = isLive
      var segments: [[CLLocationCoordinate2D]] = []
      // Exploration rows carry a fourth value for the visit-frequency band.
      let exploring = points.first?.count == 4
      var bands: [Int] = []
      for point in points where point.count == (exploring ? 4 : 3) {
        let coordinate = CLLocationCoordinate2D(latitude: point[0], longitude: point[1])
        guard CLLocationCoordinate2DIsValid(coordinate) else { continue }
        if segments.isEmpty || point[2] == 1 {
          segments.append([])
          bands.append(exploring ? Int(point[3]) : 0)
        }
        segments[segments.count - 1].append(coordinate)
      }

      map.removeOverlays(map.overlays)
      map.removeAnnotations(map.annotations)
      routeBounds = .null
      var groups: [Int: [MKPolyline]] = [:]
      for (index, segment) in segments.enumerated() {
        for coordinate in segment {
          let point = MKMapPoint(coordinate)
          routeBounds = routeBounds.union(MKMapRect(x: point.x, y: point.y, width: 1, height: 1))
        }
        if segment.count > 1 {
          let line = MKPolyline(coordinates: segment, count: segment.count)
          if exploring {
            groups[bands[index], default: []].append(line)
          } else {
            map.addOverlay(line, level: .aboveRoads)
          }
        }
      }
      for band in groups.keys.sorted() {
        guard let lines = groups[band] else { continue }
        let overlay = MKMultiPolyline(lines)
        overlay.title = String(band)
        map.addOverlay(overlay, level: .aboveRoads)
      }
      if !exploring, let start = segments.first?.first {
        addMarker(at: start, title: "Start")
        if points.count > 1, let last = segments.last?.last {
          latestCoordinate = last
          addMarker(at: last, title: isLive ? "Last GPS fix" : "End")
        }
      }
    }
    if !fitted || overviewRequest != renderedOverview {
      let animated = fitted
      renderedOverview = overviewRequest
      fitRoute(animated: animated)
    } else if isLive, let latestCoordinate {
      let visible = map.visibleMapRect
      let inner = visible.insetBy(dx: visible.width * 0.15, dy: visible.height * 0.15)
      if !inner.contains(MKMapPoint(latestCoordinate)) {
        map.setCenter(latestCoordinate, animated: true)
      }
    }
  }

  private func fitRoute(animated: Bool) {
    guard !routeBounds.isNull, map.bounds.width > 0, map.bounds.height > 0 else { return }
    let center = MKMapPoint(x: routeBounds.midX, y: routeBounds.midY)
    let minimumWidth = 120 * MKMapPointsPerMeterAtLatitude(center.coordinate.latitude)
    let width = max(routeBounds.width, minimumWidth)
    let height = max(routeBounds.height, minimumWidth)
    let padded = MKMapRect(x: center.x - width / 2, y: center.y - height / 2, width: width, height: height)
    map.setVisibleMapRect(
      padded, edgePadding: UIEdgeInsets(top: 35, left: 35, bottom: 38, right: 35), animated: animated
    )
    fitted = true
  }

  private func addMarker(at coordinate: CLLocationCoordinate2D, title: String) {
    let annotation = MKPointAnnotation()
    annotation.coordinate = coordinate
    annotation.title = title
    map.addAnnotation(annotation)
  }

  func mapView(_ mapView: MKMapView, rendererFor overlay: MKOverlay) -> MKOverlayRenderer {
    if let group = overlay as? MKMultiPolyline {
      let renderer = MKMultiPolylineRenderer(multiPolyline: group)
      let palette = [accent, UIColor(red: 0.59, green: 0.58, blue: 1, alpha: 1),
                     UIColor(red: 0.99, green: 0.41, blue: 0.61, alpha: 1),
                     UIColor(red: 1, green: 0.52, blue: 0.24, alpha: 1),
                     UIColor(red: 1, green: 0.88, blue: 0.45, alpha: 1)]
      let band = Int(group.title ?? "") ?? 0
      renderer.strokeColor = palette.indices.contains(band) ? palette[band] : accent
      renderer.lineWidth = band == 0 ? 3 : 4 + CGFloat(band)
      renderer.lineCap = .round
      renderer.lineJoin = .round
      return renderer
    }
    guard let route = overlay as? MKPolyline else { return MKOverlayRenderer(overlay: overlay) }
    let renderer = MKPolylineRenderer(polyline: route)
    renderer.strokeColor = accent
    renderer.lineWidth = 5
    renderer.lineCap = .round
    renderer.lineJoin = .round
    return renderer
  }

  func mapView(_ mapView: MKMapView, viewFor annotation: MKAnnotation) -> MKAnnotationView? {
    let title = (annotation as? MKPointAnnotation)?.title
    let marker = MKMarkerAnnotationView(annotation: annotation, reuseIdentifier: nil)
    marker.canShowCallout = true
    marker.markerTintColor = title == "Start" ? .systemGreen : title == "End" ? .systemRed : accent
    marker.glyphImage = UIImage(systemName: title == "Start" ? "play.fill" : title == "End" ? "flag.fill" : "location.fill")
    return marker
  }
}
