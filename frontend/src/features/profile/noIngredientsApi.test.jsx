import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { AuthContext } from '../auth/AuthContext'

// Nếu bất kỳ module nào của trang hồ sơ (kể cả gián tiếp) nạp api/ingredientsApi.js thì factory này ném lỗi lúc import.
// Adapter đó có mock bật mặc định (VITE_USE_MOCK_API), có thể trả ID nguyên liệu giả vào hồ sơ dị ứng.
vi.mock('../../api/ingredientsApi', () => { throw new Error('Trang hồ sơ không được import api/ingredientsApi.js') })
vi.mock('../../api/adapters', () => { throw new Error('Trang hồ sơ không được import api/adapters.js') })

const sources = import.meta.glob(['./*.js', './*.jsx', '!./*.test.*'], { query: '?raw', import: 'default', eager: true })

describe('profile page does not depend on api/ingredientsApi.js', () => {
  it('no source file in features/profile mentions ingredientsApi or the old adapters', () => {
    const files = Object.keys(sources)
    expect(files.length).toBeGreaterThanOrEqual(5)
    for (const file of files) {
      // Bỏ qua dòng chú thích giải thích lý do.
      const code = sources[file].split('\n').filter((line) => !line.trim().startsWith('//')).join('\n')
      expect(code, file).not.toMatch(/ingredientsApi|api\/adapters/)
    }
  })

  it('the page and the AllergySection module load and render without importing it', async () => {
    const { default: ProfilePage } = await import('./ProfilePage')
    const router = createMemoryRouter([{ path: '/me/profile', element: <ProfilePage /> }], { initialEntries: ['/me/profile'] })
    render(
      <AuthContext.Provider value={{ status: 'member', isAuthenticated: true }}>
        <RouterProvider router={router} />
      </AuthContext.Provider>,
    )
    expect(await screen.findByRole('heading', { name: 'Hồ sơ của tôi' })).toBeInTheDocument()
  })
})
