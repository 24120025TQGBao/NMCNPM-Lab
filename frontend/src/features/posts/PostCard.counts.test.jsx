import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { PostCard } from './PostCard'

const base = { id: 1, title: 'Phở bò', content: 'Phở bò', createdAt: null, dish: null, author: null, ingredientCount: 0, stepCount: 0 }
const renderCard = (post) => render(<MemoryRouter><ul><PostCard post={{ ...base, ...post }} /></ul></MemoryRouter>)

describe('PostCard counts', () => {
  it('hides counts the API did not return instead of showing 0', () => {
    renderCard({ likeCount: null, commentCount: null })
    expect(screen.queryByText(/lượt thích/)).not.toBeInTheDocument()
    expect(screen.queryByText(/bình luận/)).not.toBeInTheDocument()
  })
  it('shows counts the API returned, including a real 0', () => {
    renderCard({ likeCount: 3, commentCount: 0 })
    expect(screen.getByText(/3 lượt thích/)).toBeInTheDocument()
    expect(screen.getByText(/0 bình luận/)).toBeInTheDocument()
  })
})
