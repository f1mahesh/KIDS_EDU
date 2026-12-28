import { createRoot } from 'react-dom/client'
import '@fontsource-variable/fredoka'
import '@fontsource-variable/nunito'
import './lab.css'
import App from './App'

createRoot(document.getElementById('root')!).render(<App />)
async function install() {
  const firstVisit = !navigator.serviceWorker.controller
  await navigator.serviceWorker.register('./sw.js')
  if (!firstVisit) return
  // A direct visit can load all of Vite's chunks before the shared worker claims
  // the page. Warm only this local entry and its dependencies on that visit.
  await navigator.serviceWorker.ready
  if (!navigator.serviceWorker.controller) {
    await new Promise(resolve => navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true}))
  }
  await document.fonts.ready
  const resources = performance.getEntriesByType('resource')
    .map(entry => new URL(entry.name))
    .filter(url => url.origin === location.origin && url.pathname.startsWith(new URL('./assets/',location.href).pathname))
  const urls = new Set([location.href,'./ar-lab.html','./ar-lab.webmanifest','./ar-lab.svg',...resources.map(u => u.href)])
  await Promise.all([...urls].map(url => fetch(url)))
}
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  void install().catch(() => {
    // A sandboxed webview may allow play but block offline installation.
  })
}
