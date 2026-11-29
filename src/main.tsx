import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app/App'
import { RenderOne } from './app/RenderOne'
import { createStore } from './model/store'
import './styles/captain-tokens.css'
import './styles/base.css'
import './styles/stage.css'
import './styles/panels.css'

const store = createStore()
// a handle for the film and the e2e tests
;(window as unknown as { __bm: typeof store }).__bm = store

const render = new URLSearchParams(location.search).get('render')

createRoot(document.getElementById('root')!).render(<StrictMode>{render ? <RenderOne id={render} /> : <App store={store} />}</StrictMode>)
