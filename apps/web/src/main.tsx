import './index.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { session } from './api/session'
import { App } from './app/App'
import { createQueryClient } from './app/queryClient'

// 한글 글꼴은 정의만 해도 커서, 첫 화면을 막지 않게 따로 불러옵니다.
void import('./fonts')
void session.restore()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App queryClient={createQueryClient()} />
    </BrowserRouter>
  </StrictMode>,
)
