import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router-dom'
import './index.css'
import { AuthProvider } from './features/auth/AuthProvider'
import { SuggestSessionProvider } from './features/suggest/SuggestSessionContext'
import { AllergyFilterProvider } from './features/allergy/AllergyFilterProvider'
import { router } from './app/router'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AuthProvider>
      <SuggestSessionProvider>
        <AllergyFilterProvider>
          <RouterProvider router={router} />
        </AllergyFilterProvider>
      </SuggestSessionProvider>
    </AuthProvider>
  </StrictMode>,
)
