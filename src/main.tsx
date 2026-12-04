import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { initClarity } from './lib/clarity'
import { initThemeFromStorage } from './app/theme/theme'
import './style.css'

initClarity()
initThemeFromStorage()



document.documentElement.classList.add('density-comfortable', 'accent-gradient')

ReactDOM.createRoot(document.getElementById('root')!).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
)

