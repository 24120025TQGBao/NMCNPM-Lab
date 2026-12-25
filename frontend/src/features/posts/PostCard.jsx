import { Link } from 'react-router-dom'
import { formatDateTime } from '../../lib/format'
import { ArrowRight, ChefHat } from 'lucide-react'
import { vi } from '../../i18n/vi'

// G16 (cách a): danh sách API chỉ có id, title, createdAt, dish, author. Dòng phụ chỉ hiện khi API có trả.
// G13: thẻ bài cộng đồng không có nút Lưu. Không hiển thị email.
export function PostCard({ post, communitySearch }) {
  const postPath = `/posts/${post.id}`
  const linkState = communitySearch ? { communitySearch } : undefined
  const when = formatDateTime(post.createdAt)
  const excerpt = post.content.trim() && post.content.trim() !== post.title.trim() ? post.content.trim() : ''
  const meta = [
    post.ingredientCount > 0 ? vi.post.ingredientCount(post.ingredientCount) : null,
    post.stepCount > 0 ? vi.post.stepCount(post.stepCount) : null,
    // Số đếm chỉ hiện khi API có trả (null là chưa biết, không hiện 0).
    post.likeCount != null ? vi.post.interactions.likeCount(post.likeCount) : null,
    post.commentCount != null ? vi.post.interactions.commentCount(post.commentCount) : null,
  ].filter(Boolean)
  return (
    <li className="overflow-hidden rounded-card border border-border bg-white shadow-card">
      <article>
        <div className="flex items-center gap-3 border-b border-border px-5 py-4">
          <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-lime-zest font-bold text-jungle-green">{post.author?.displayName?.trim()?.charAt(0)?.toUpperCase() || '?'}</span>
          <p className="min-w-0 text-sm"><span className="block truncate font-semibold text-ink">{post.author?.displayName ? vi.post.byAuthor(post.author.displayName) : vi.post.unknownAuthor}</span>
          {when && <> · <time dateTime={post.createdAt}>{when}</time></>}
          </p>
        </div>
        <div className="space-y-3 p-5">
          {post.dish?.name && <p className="flex items-center gap-2 text-sm font-semibold text-jungle-green"><ChefHat size={16} aria-hidden="true" />{vi.post.dish(post.dish.name)}</p>}
          {post.type === 'REVIEW' && post.restaurant?.id && <p><Link to={`/restaurants/${post.restaurant.id}`} className="font-semibold text-jungle-green underline">{post.restaurant.name || `Quán #${post.restaurant.id}`}</Link></p>}
          {post.type === 'REVIEW' && post.rating != null && <p>{post.rating}/5 sao</p>}
          <h2 className="break-words font-serif text-2xl font-semibold leading-snug"><Link to={postPath} state={linkState} className="hover:underline">{post.title}</Link></h2>
          {excerpt && <p className="break-words whitespace-pre-line text-ink-muted">{excerpt}</p>}
          {meta.length > 0 && <p className="text-sm text-ink-muted">{meta.join(' · ')}</p>}
          <Link to={postPath} state={linkState} className="inline-flex items-center gap-2 font-semibold text-jungle-green hover:underline">
            {post.type === 'REVIEW' ? vi.community.openReview : 'Công thức chi tiết tại đây'}
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </article>
    </li>
  )
}
