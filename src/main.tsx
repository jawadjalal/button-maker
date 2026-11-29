import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app/App'
import { RenderOne } from './app/RenderOne'
import { Reel } from './app/Reel'
import { createStore } from './model/store'
import './styles/captain-tokens.css'
import './styles/app.css'

const store = createStore()
if (window.matchMedia('(prefers-color-scheme: dark)').matches) store.view({ theme: 'dark' })
if (window.matchMedia('(max-width: 760px)').matches) store.view({ zoom: 1.5 })
// a handle for the film, the perf page and the e2e tests
;(window as unknown as { __bm: typeof store }).__bm = store

const params = new URLSearchParams(location.search)
const render = params.get('render')
const reel = params.has('reel')

createRoot(document.getElementById('root')!).render(
  <StrictMode>{reel ? <Reel /> : render ? <RenderOne id={render} /> : <App store={store} />}</StrictMode>,
)
