// Sao chép văn bản: dùng Clipboard API khi có, không thì thử execCommand. Trả true nếu sao chép được.
// Cả hai cách đều có thể bị chặn (không phải HTTPS, trình duyệt từ chối), nên nơi gọi phải có cách dự phòng.
export async function copyText(text) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // thử cách dự phòng bên dưới
  }
  let area = null
  try {
    if (typeof document.execCommand !== 'function') return false
    area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    return document.execCommand('copy') === true
  } catch {
    return false
  } finally {
    area?.remove()
  }
}
