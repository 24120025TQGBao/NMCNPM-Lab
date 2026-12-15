import { Component, lazy, Suspense } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { vi } from '../../i18n/vi'
import { Alert } from '../ui/Alert'
import { Button } from '../ui/Button'
import { Spinner } from '../ui/Spinner'

const loadMap = () => import('./LeafletMap')

/** @typedef {{ lat: number, lng: number }} Coordinates Tọa độ WGS84, đơn vị độ. */

/**
 * zoom từ 0 đến 19. markers mặc định rỗng, mỗi phần tử vẽ một điểm.
 * onMapClick chỉ nhận { lat, lng } khi nhấn vào bản đồ.
 * className áp dụng cho khung ngoài, bao gồm cả nút bật/tắt.
 *
 * @extends {Component<{
 *   center: Coordinates,
 *   zoom: number,
 *   markers?: Coordinates[],
 *   onMapClick?: (point: Coordinates) => void,
 *   className?: string
 * }>}
 */
export class BaseMap extends Component {
  state = { enabled: true, error: null, MapView: lazy(loadMap) }

  static getDerivedStateFromError() {
    // React.lazy lưu cả lỗi tải module. Chỉ tạo lại khi có lỗi để lần sau có thể thử lại.
    return { error: vi.map.initError, MapView: lazy(loadMap) }
  }

  handleTileError = () => this.setState({ error: vi.map.tileError })
  toggle = () => this.setState(({ enabled }) => ({ enabled: !enabled, error: null }))
  retry = () => this.setState({ error: null })

  render() {
    const { className = '', ...mapProps } = this.props
    const { enabled, error, MapView } = this.state
    const Icon = enabled ? EyeOff : Eye

    return (
      <div className={`space-y-3 ${className}`}>
        <div className="flex flex-wrap items-center justify-end gap-3">
          {error ? (
            <Alert tone="error" className="mr-auto">{error}</Alert>
          ) : enabled && (
            <p className="mr-auto text-sm text-ink-muted">{vi.map.keyboard}</p>
          )}
          <Button variant="secondary" onClick={this.toggle} aria-expanded={enabled}>
            <Icon aria-hidden="true" size={18} />
            {enabled ? vi.map.hide : vi.map.show}
          </Button>
          {error && <Button onClick={this.retry}>{vi.map.retry}</Button>}
        </div>
        {enabled && !error && (
          <Suspense fallback={<Spinner label={vi.map.loading} />}>
            <MapView {...mapProps} onTileError={this.handleTileError} />
          </Suspense>
        )}
      </div>
    )
  }
}
