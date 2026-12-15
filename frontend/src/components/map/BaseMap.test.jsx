import { StrictMode } from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import L from 'leaflet'
import { BaseMap } from './BaseMap'

const center = { lat: 10.7769, lng: 106.7009 }
const view = { center, zoom: 13 }
const findMap = () => screen.findByRole('region', { name: 'Bản đồ tương tác' })
const button = (name) => screen.getByRole('button', { name })

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

// Leaflet chạy trong jsdom, không tải ảnh qua mạng. Các lỗi tile được phát bằng sự kiện.
describe('BaseMap', () => {
  it('uses standard tiles, visible attribution and Vietnamese controls without default markers', async () => {
    const tiles = vi.spyOn(L, 'tileLayer')
    const marker = vi.spyOn(L, 'circleMarker')
    const { container } = render(<BaseMap {...view} className="custom-map" />)
    const map = await findMap()

    expect(container.firstChild).toHaveClass('custom-map')
    expect(map).toHaveAttribute('tabindex', '0')
    expect(button('Phóng to')).toBeVisible()
    expect(button('Thu nhỏ')).toBeVisible()
    expect(tiles).toHaveBeenCalledWith('https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      expect.objectContaining({ maxZoom: 19 }))
    expect(marker).not.toHaveBeenCalled()
    const credit = screen.getByRole('link', { name: '© OpenStreetMap contributors' })
    expect(credit).toBeVisible()
    expect(credit).toHaveAttribute('href', 'https://www.openstreetmap.org/copyright')
  })

  it('updates the view and point markers without recreating the map', async () => {
    const createMap = vi.spyOn(L, 'map')
    const marker = vi.spyOn(L, 'circleMarker')
    const { rerender } = render(<BaseMap {...view} markers={[center]} />)
    await findMap()
    const map = createMap.mock.results[0].value
    expect(map.getCenter()).toMatchObject(center)
    expect(map.getZoom()).toBe(13)
    const point = marker.mock.results[0].value
    expect(point.getLatLng()).toMatchObject(center)
    expect(map.hasLayer(point)).toBe(true)

    const next = { lat: 10.75, lng: 106.5 }
    rerender(<BaseMap center={next} zoom={12} markers={[]} />)
    expect(createMap).toHaveBeenCalledTimes(1)
    expect(map.getCenter()).toMatchObject(next)
    expect(map.getZoom()).toBe(12)
    expect(map.hasLayer(point)).toBe(false)
  })

  it('passes only WGS84 coordinates to the current callback and unsubscribes on unmount', async () => {
    const createMap = vi.spyOn(L, 'map')
    const first = vi.fn()
    const second = vi.fn()
    const { rerender, unmount } = render(<BaseMap {...view} onMapClick={first} />)
    await findMap()
    const map = createMap.mock.results[0].value
    const click = () => map.fire('click', { latlng: L.latLng(10.75, 106.5, 100) })
    click()
    expect(first).toHaveBeenCalledWith({ lat: 10.75, lng: 106.5 })
    rerender(<BaseMap {...view} onMapClick={second} />)
    click()
    unmount()
    click()
    expect(first).toHaveBeenCalledTimes(1)
    expect(second).toHaveBeenCalledTimes(1)
  })

  it('releases each instance and tile listener on repeated keyboard toggles in StrictMode', async () => {
    const user = userEvent.setup()
    const created = vi.spyOn(L, 'map')
    const removed = vi.spyOn(L.Map.prototype, 'remove')
    const tiles = vi.spyOn(L, 'tileLayer')
    const { unmount } = render(<StrictMode><BaseMap {...view} /></StrictMode>)
    await findMap()
    await user.tab()
    for (let i = 0; i < 2; i++) {
      expect(button('Tắt bản đồ')).toHaveFocus()
      await user.keyboard('{Enter}')
      expect(button('Bật bản đồ')).toHaveFocus()
      expect(screen.queryByRole('region')).not.toBeInTheDocument()
      expect(removed).toHaveBeenCalledTimes(created.mock.calls.length)
      expect(tiles.mock.results.at(-1).value.listens('tileerror')).toBe(false)
      fireEvent(window, new Event('offline'))
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
      await user.keyboard(' ')
      await findMap()
    }
    unmount()
    expect(removed).toHaveBeenCalledTimes(created.mock.calls.length)
  })

  it('can close immediately after zooming and reopen at the supplied zoom', async () => {
    const createMap = vi.spyOn(L, 'map')
    render(<BaseMap {...view} />)
    await findMap()
    const map = createMap.mock.results[0].value
    expect(map.options.zoomAnimation).toBe(false)
    fireEvent.click(button('Phóng to'))
    expect(map.getZoom()).toBe(14)
    fireEvent.click(button('Tắt bản đồ'))
    fireEvent.click(button('Bật bản đồ'))
    await findMap()
    expect(createMap.mock.results.at(-1).value.getZoom()).toBe(13)
  })

  it('shows one alert for multiple tile failures and lets the user retry', async () => {
    const user = userEvent.setup()
    const tiles = vi.spyOn(L, 'tileLayer')
    render(<BaseMap {...view} />)
    await findMap()
    const layer = tiles.mock.results[0].value
    act(() => {
      layer.fire('tileerror')
      layer.fire('tileerror')
    })
    expect(screen.getByRole('alert')).toHaveTextContent('Không tải được bản đồ')
    expect(screen.queryByRole('region')).not.toBeInTheDocument()
    await user.click(button('Thử lại'))
    await findMap()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(tiles.mock.results.at(-1).value).not.toBe(layer)
  })

  it('handles going offline and can be disabled and enabled again', async () => {
    const user = userEvent.setup()
    render(<BaseMap {...view} />)
    await findMap()
    fireEvent(window, new Event('offline'))
    expect(screen.getByRole('alert')).toHaveTextContent('kiểm tra kết nối mạng')
    await user.click(button('Tắt bản đồ'))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    await user.click(button('Bật bản đồ'))
    await findMap()
  })

  it('does not request tiles when opened offline', async () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    const tiles = vi.spyOn(L, 'tileLayer')
    render(<BaseMap {...view} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('kiểm tra kết nối mạng')
    expect(tiles).not.toHaveBeenCalled()
    online.mockReturnValue(true)
    await userEvent.setup().click(button('Thử lại'))
    await findMap()
    expect(tiles).toHaveBeenCalledOnce()
  })

  it('contains Leaflet initialization errors, keeping the rest of the page interactive', async () => {
    const user = userEvent.setup()
    const outside = vi.fn()
    const onCaughtError = vi.fn()
    const failure = new Error('Leaflet init failed')
    vi.spyOn(L, 'map').mockImplementationOnce(() => { throw failure })
    render(<><BaseMap {...view} /><button onClick={outside}>Tiếp tục</button></>, { onCaughtError })
    expect(await screen.findByRole('alert')).toHaveTextContent('Không thể hiển thị bản đồ')
    expect(onCaughtError).toHaveBeenCalledWith(failure, expect.anything())
    await user.click(button('Tiếp tục'))
    expect(outside).toHaveBeenCalledOnce()
    await user.click(button('Thử lại'))
    await findMap()
  })

  it('cleans up an existing map if a later render fails', async () => {
    const remove = vi.spyOn(L.Map.prototype, 'remove')
    const onCaughtError = vi.fn()
    const { rerender } = render(<BaseMap {...view} />, { onCaughtError })
    await findMap()
    rerender(<BaseMap center={null} zoom={13} />)
    expect(onCaughtError).toHaveBeenCalledOnce()
    expect(screen.getByRole('alert')).toHaveTextContent('Không thể hiển thị bản đồ')
    expect(remove).toHaveBeenCalledOnce()
    rerender(<BaseMap {...view} />)
    await userEvent.setup().click(button('Thử lại'))
    await findMap()
  })

  it('invalidates the map on container resize and disconnects on unmount', async () => {
    const observe = vi.fn()
    const disconnect = vi.fn()
    let resize
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback) { resize = callback }
      observe = observe
      disconnect = disconnect
    })
    const invalidate = vi.spyOn(L.Map.prototype, 'invalidateSize')
    const { unmount } = render(<BaseMap {...view} />)
    expect(observe).toHaveBeenCalledWith(await findMap())
    resize()
    expect(invalidate).toHaveBeenCalledOnce()
    unmount()
    expect(disconnect).toHaveBeenCalledOnce()
  })
})
