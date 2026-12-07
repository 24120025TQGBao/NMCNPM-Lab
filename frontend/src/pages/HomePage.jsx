import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Leaf, Sparkles } from 'lucide-react'
import hero from '../assets/v7/hero.jpg'
import buncha from '../assets/v7/buncha.jpg'
import pho from '../assets/v7/pho.jpg'
import goicuon from '../assets/v7/goicuon.jpg'

const chapters = [
  { number: '01', eyebrow: 'Khám phá & nguyên liệu', title: 'Gợi ý món', description: 'Gợi ý món theo khẩu vị, hoàn cảnh hoặc nguyên liệu sẵn có. Chọn món và xem những cách nấu từ cộng đồng.', image: buncha, href: '/goi-y', action: 'Gợi ý món' },
  { number: '02', eyebrow: 'Địa điểm ăn uống', title: 'Quán ăn', description: 'Tìm hiểu những quán ăn phục vụ món bạn thích, cùng thực đơn, vị trí và đánh giá khi dữ liệu được kết nối.', image: pho, href: '/restaurants', action: 'Xem quán ăn' },
  { number: '03', eyebrow: 'Chia sẻ & đánh giá', title: 'Cộng đồng', description: 'Đăng công thức nấu ăn và cùng những người yêu bếp chia sẻ trải nghiệm ẩm thực.', image: goicuon, href: '/community', action: 'Xem cộng đồng' },
]

export default function HomePage() {
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return undefined
    const observer = new IntersectionObserver((entries) => {
      entries.forEach(({ target, isIntersecting }) => target.classList.toggle('is-in-view', isIntersecting))
    }, { rootMargin: '-24% 0px -34% 0px', threshold: 0 })
    document.querySelectorAll('.home-reveal').forEach((node) => observer.observe(node))
    return () => observer.disconnect()
  }, [])

  return (
    <div className="home-page">
      <section className="home-hero citrus-scene" aria-labelledby="home-title">
        <div className="home-hero-copy">
          <p className="home-eyebrow"><Sparkles size={15} aria-hidden="true" /> Một bữa ăn, nhiều lựa chọn</p>
          <h1 id="home-title">Mỗi ngày là một<br /><em>món ngon mới.</em></h1>
          <p>Từ những nguyên liệu còn lại trong tủ bếp đến những quán ăn quanh bạn. Tìm một món ngon theo cách của riêng mình.</p>
          <div className="home-actions">
            <Link className="home-cta" to="/goi-y">Khám phá món ngon <ArrowRight size={18} aria-hidden="true" /></Link>
            <Link className="home-cta home-cta-light" to="/goi-y?tab=nguyen-lieu">Tôi có sẵn nguyên liệu</Link>
          </div>
          <p className="home-note">Không cần đăng nhập để khám phá món và xem công thức.</p>
        </div>
        <div className="home-plate-stage">
          <div className="home-halo" aria-hidden="true" />
          <div className="home-orbit" aria-hidden="true" />
          <div className="home-orbit home-orbit-outer" aria-hidden="true" />
          <img src={hero} alt="Mâm cơm Việt Nam" />
          <span className="home-float-label home-float-label-top"><Sparkles size={15} aria-hidden="true" /> Hôm nay ăn gì?</span>
          <span className="home-float-label home-float-label-bottom"><Leaf size={15} aria-hidden="true" /> Từ bếp nhà đến bàn ăn</span>
        </div>
      </section>
      <section className="home-story" aria-labelledby="story-title">
        <div className="home-intro home-reveal">
          <p className="home-eyebrow">Hành trình của một bữa ăn</p>
          <h2 id="story-title">Ngon hơn, từ những điều rất nhỏ.</h2>
          <p>Ba cách để tìm bữa ăn hợp ý bạn hôm nay.</p>
        </div>
        {chapters.map((chapter) => (
          <article className="home-chapter home-reveal" key={chapter.number}>
            <span className="home-chapter-number">{chapter.number}</span>
            <div className="home-chapter-copy">
              <p className="home-eyebrow">{chapter.eyebrow}</p>
              <h2>{chapter.title}</h2>
              <p>{chapter.description}</p>
              <Link className="home-text-link" to={chapter.href}>{chapter.action} <ArrowRight size={17} aria-hidden="true" /></Link>
            </div>
            <img src={chapter.image} alt="" loading="lazy" />
          </article>
        ))}
      </section>
    </div>
  )
}
