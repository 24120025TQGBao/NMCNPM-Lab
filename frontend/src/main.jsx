import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router-dom'
import './index.css'
import { AuthProvider } from './features/auth/AuthProvider'
import { SavedDishesProvider } from './features/saved-dishes/SavedDishesProvider'
import { SuggestSessionProvider } from './features/suggest/SuggestSessionContext'
import { router } from './app/router'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AuthProvider>
      <SavedDishesProvider>
        <SuggestSessionProvider>
          <RouterProvider router={router} />
        </SuggestSessionProvider>
      </SavedDishesProvider>
    </AuthProvider>
  </StrictMode>,
)
