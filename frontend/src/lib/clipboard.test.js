import { afterEach, describe, expect, it, vi } from 'vitest'
import { copyText } from './clipboard'

const original = { clipboard: Object.getOwnPropertyDescriptor(navigator, 'clipboard'), exec: document.execCommand }
function setClipboard(value) { Object.defineProperty(navigator, 'clipboard', { value, configurable: true }) }
afterEach(() => {
  if (original.clipboard) Object.defineProperty(navigator, 'clipboard', original.clipboard)
  else delete navigator.clipboard
  document.execCommand = original.exec
})

describe('copyText', () => {
  it('uses the Clipboard API when available', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    setClipboard({ writeText })
    expect(await copyText('http://x/posts/1')).toBe(true)
    expect(writeText).toHaveBeenCalledWith('http://x/posts/1')
  })

  it('falls back to execCommand when the Clipboard API rejects, and cleans up the temp element', async () => {
    setClipboard({ writeText: vi.fn().mockRejectedValue(new Error('denied')) })
    document.execCommand = vi.fn().mockReturnValue(true)
    expect(await copyText('abc')).toBe(true)
    expect(document.execCommand).toHaveBeenCalledWith('copy')
    expect(document.querySelector('textarea')).toBeNull()
  })

  it('falls back to execCommand when there is no Clipboard API', async () => {
    setClipboard(undefined)
    document.execCommand = vi.fn().mockReturnValue(true)
    expect(await copyText('abc')).toBe(true)
  })

  it('returns false when every method fails', async () => {
    setClipboard(undefined)
    document.execCommand = vi.fn().mockReturnValue(false)
    expect(await copyText('abc')).toBe(false)
    document.execCommand = vi.fn(() => { throw new Error('x') })
    expect(await copyText('abc')).toBe(false)
    document.execCommand = undefined
    expect(await copyText('abc')).toBe(false)
    expect(document.querySelector('textarea')).toBeNull()
  })
})
