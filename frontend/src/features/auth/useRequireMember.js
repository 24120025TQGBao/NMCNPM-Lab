import { useCallback } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { withRedirect } from '../../lib/redirect'
import { useAuth } from './useAuth'

// Dùng cho thao tác cần tài khoản (thả cảm xúc, bình luận, báo cáo...).
// Trả về hàm kiểm tra: là thành viên thì trả true; ngược lại trả false.
//  - guest/blocked: chuyển sang /login?redirectTo=<trang hiện tại, kèm query> rồi trả false.
//  - loading: chưa biết phiên, trả false và KHÔNG chuyển trang (tránh đẩy người đã đăng nhập ra khỏi trang).
// Chỉ là lớp giao diện; backend vẫn kiểm tra token và quyền.
export function useRequireMember() {
  const { status } = useAuth()
  const navigate = useNavigate()
  const { pathname, search } = useLocation()

  return useCallback(() => {
    if (status === 'member') return true
    if (status !== 'loading') navigate(withRedirect('/login', pathname + search))
    return false
  }, [status, navigate, pathname, search])
}
