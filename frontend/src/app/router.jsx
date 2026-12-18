import { createBrowserRouter } from 'react-router-dom'
import AppLayout from './AppLayout'
import NotFoundPage from './NotFoundPage'
import UnderConstructionPage from './UnderConstructionPage'
import { BaseMap } from '../components/map/BaseMap'
import { PageHeader } from '../components/ui/PageHeader'
import LoginPage from '../features/auth/LoginPage'
import RegisterPage from '../features/auth/RegisterPage'
import { RequireAuth } from '../features/auth/RequireAuth'
import { RequireRole } from '../features/auth/RequireRole'
import ProfilePage from '../features/profile/ProfilePage'
import AdminReportsPage from '../features/admin/AdminReportsPage'
import CommunityPage from '../features/community/CommunityPage'
import PostDetailPage from '../features/posts/PostDetailPage'
import CreatePostPage from '../features/posts/CreatePostPage'
import DishListPage from '../features/dishes/DishListPage'
import SuggestPage from '../pages/SuggestPage'
import SearchPage from '../pages/SearchPage'
import DishDetailPage from '../pages/DishDetailPage'
import RecipeDetailPage from '../pages/RecipeDetailPage'
import DishRecipesPage from '../pages/DishRecipesPage'
import { ROLE_ADMIN } from '../lib/config'
import { vi } from '../i18n/vi'
import HomePage from '../pages/HomePage'
import CreateRestaurantPage from '../features/restaurants/CreateRestaurantPage'
import MyRestaurantsPage from '../features/restaurants/MyRestaurantsPage'
import ManageMenuPage from '../features/restaurants/ManageMenuPage'

const f = vi.construction.features
const wip = (name) => <UnderConstructionPage feature={name} />

// Route chưa làm hiển thị trang "Đang xây dựng". RequireAuth/RequireRole chỉ chặn ở giao diện; backend kiểm tra quyền thật.
export const router = createBrowserRouter([
  {
    path: '/',
    element: <AppLayout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'community', element: <CommunityPage /> },
      { path: 'login', element: <LoginPage /> },
      { path: 'register', element: <RegisterPage /> },
      { path: 'posts/:id', element: <PostDetailPage /> },
      { path: 'dishes', element: <DishListPage /> },
      { path: 'goi-y', element: <SuggestPage /> },
      { path: 'search', element: <SearchPage /> },
      { path: 'dishes/:id', element: <DishDetailPage /> },
      { path: 'recipes/:id', element: <RecipeDetailPage /> },
      { path: 'dishes/:id/recipes', element: <DishRecipesPage /> },
      { path: 'by-ingredient', element: wip(f.byIngredient) },
      {
        path: 'restaurants',
        element: import.meta.env.DEV ? (
          <>
            <PageHeader title={f.restaurants} subtitle={vi.map.preview} />
            <BaseMap center={{ lat: 10.7769, lng: 106.7009 }} zoom={13} />
          </>
        ) : wip(f.restaurants),
      },
      { path: 'restaurants/:id', element: wip(f.restaurants) },
      {
        element: <RequireAuth />,
        children: [
          { path: 'posts/new', element: <CreatePostPage /> },
          { path: 'restaurants/new', element: <CreateRestaurantPage /> },
          { path: 'me/restaurants', element: <MyRestaurantsPage /> },
          { path: 'me/restaurants/:id/menu', element: <ManageMenuPage /> },
          { path: 'me/profile', element: <ProfilePage /> },
          { path: 'posts/:id/edit', element: wip(f.editPost) },
          { path: 'me/drafts', element: wip(f.drafts) },
          { path: 'saved', element: wip(f.saved) },
        ],
      },
      {
        element: <RequireRole role={ROLE_ADMIN} />,
        children: [{ path: 'admin/reports', element: <AdminReportsPage /> }],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])
