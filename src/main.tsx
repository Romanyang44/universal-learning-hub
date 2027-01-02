import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { initKeyStore } from './lib/key-store'
import './index.css'

void initKeyStore().finally(() => {
  createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  )
})
