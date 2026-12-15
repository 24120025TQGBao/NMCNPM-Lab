import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import './LeafletMap.css'
import { vi } from '../../i18n/vi'

const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
const MAX_ZOOM = 19
const NO_MARKERS = []

export default function LeafletMap({ center, zoom, markers = NO_MARKERS, onMapClick, onTileError }) {
  const container = useRef(null)
  const map = useRef(null)
  const { lat, lng } = center

  useEffect(() => {
    const instance = L.map(container.current, {
      attributionControl: false,
      zoomControl: false,
      // Leaflet 1.9 có thể chạy tiếp hiệu ứng và bộ hẹn giờ zoom sau khi gỡ bản đồ.
      zoomAnimation: false,
      scrollWheelZoom: false,
      maxZoom: MAX_ZOOM,
      trackResize: typeof ResizeObserver === 'undefined',
    })
    map.current = instance
    return () => {
      instance.remove()
      map.current = null
    }
  }, [])

  useEffect(() => {
    map.current.setView({ lat, lng }, zoom, { animate: false })
  }, [lat, lng, zoom])

  useEffect(() => {
    const instance = map.current
    L.control.zoom({ zoomInTitle: vi.map.zoomIn, zoomOutTitle: vi.map.zoomOut }).addTo(instance)
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => instance.invalidateSize({ animate: false }))
    observer.observe(container.current)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!navigator.onLine) {
      onTileError()
      return
    }
    const tiles = L.tileLayer(TILE_URL, { maxZoom: MAX_ZOOM, updateWhenIdle: true })
    tiles.once('tileerror', onTileError)
    tiles.addTo(map.current)
    window.addEventListener('offline', onTileError)
    return () => {
      window.removeEventListener('offline', onTileError)
      tiles.off('tileerror', onTileError)
      tiles.remove()
    }
  }, [onTileError])

  useEffect(() => {
    if (!onMapClick) return
    const instance = map.current
    function handleClick({ latlng }) {
      const { lat, lng } = latlng.wrap()
      onMapClick({ lat, lng })
    }
    instance.on('click', handleClick)
    return () => instance.off('click', handleClick)
  }, [onMapClick])

  useEffect(() => {
    if (!markers.length) return
    const points = markers.map((point) => L.circleMarker(point, { radius: 7, interactive: false }))
    const group = L.layerGroup(points).addTo(map.current)
    return () => group.remove()
  }, [markers])

  return (
    <div className="relative isolate">
      <div
        ref={container}
        role="region"
        aria-label={vi.map.label}
        className="base-map isolate h-[clamp(16rem,52vh,30rem)] w-full rounded-card border border-border"
      />
      <a
        href="https://www.openstreetmap.org/copyright"
        className="absolute right-0 bottom-0 max-w-full rounded-tl-control rounded-br-card bg-white/95 px-3 py-1.5 text-xs font-medium text-jungle-green underline"
      >
        {vi.map.attribution}
      </a>
    </div>
  )
}
