import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import 'bootstrap/dist/css/bootstrap.min.css'

import App from './App.jsx'
import LegalPage from './LegalPage.jsx'

const caminho = window.location.pathname.replace(/\/+$/, '') || '/'
const paginaLegal = caminho === '/termos' || caminho === '/privacidade' ? caminho : null

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {paginaLegal ? <LegalPage caminho={paginaLegal} /> : <App />}
  </StrictMode>,
)
