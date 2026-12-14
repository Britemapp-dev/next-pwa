'use client'

import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { Download, X } from 'lucide-react'

const InstallContext = createContext(null)

export function InstallProvider({ children }) {
  const [installPrompt, setInstallPrompt] = useState(null)
  const [installed, setInstalled] = useState(false)

  useEffect(() => {
    const standalone = window.matchMedia('(display-mode: standalone)')
    function checkDisplayMode() {
      if (standalone.matches || navigator.standalone === true) setInstalled(true)
    }

    function capturePrompt(event) {
      event.preventDefault()
      setInstallPrompt(event)
    }

    function markInstalled() {
      setInstallPrompt(null)
      setInstalled(true)
    }

    checkDisplayMode()
    standalone.addEventListener('change', checkDisplayMode)
    window.addEventListener('beforeinstallprompt', capturePrompt)
    window.addEventListener('appinstalled', markInstalled)

    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(console.error)
    }

    return () => {
      standalone.removeEventListener('change', checkDisplayMode)
      window.removeEventListener('beforeinstallprompt', capturePrompt)
      window.removeEventListener('appinstalled', markInstalled)
    }
  }, [])

  async function install() {
    if (!installPrompt) return false
    setInstallPrompt(null)
    try {
      await installPrompt.prompt()
      const { outcome } = await installPrompt.userChoice
      if (outcome === 'accepted') setInstalled(true)
      return true
    } catch {
      return false
    }
  }

  return <InstallContext.Provider value={{ installed, install }}>{children}</InstallContext.Provider>
}

export function InstallAppButton() {
  const { installed, install } = useContext(InstallContext)
  const dialog = useRef(null)
  const [busy, setBusy] = useState(false)
  const [secure, setSecure] = useState(true)

  async function handleClick() {
    if (installed) {
      dialog.current?.showModal()
      return
    }
    setBusy(true)
    try {
      if (!(await install())) {
        setSecure(window.isSecureContext)
        dialog.current?.showModal()
      }
    } finally {
      setBusy(false)
    }
  }

  return <>
    <button type="button" className="install-menu-button" disabled={busy} onClick={handleClick}>
      <Download size={20} /><span>Install App</span>
    </button>
    <dialog ref={dialog} className="install-dialog" aria-labelledby="install-title">
      <div className="dialog-heading">
        <h2 id="install-title">Install Britemapp</h2>
        <button type="button" className="icon-button" aria-label="Close installation guide" onClick={() => dialog.current.close()}><X size={19} /></button>
      </div>
      {installed ? <p>Britemapp is installed on this device. Open it from your app list, Dock, or home screen.</p> : <>
        {!secure && <p className="install-note">Open Britemapp over HTTPS to install it on this device.</p>}
        <dl className="install-platforms">
          <div><dt>Windows or Mac · Chrome / Edge</dt><dd>Look for the install icon in the address bar or the install option in the browser menu.</dd></div>
          <div><dt>Mac · Safari</dt><dd>Choose <strong>File → Add to Dock</strong>.</dd></div>
          <div><dt>Android · Chrome</dt><dd>Open the menu and choose <strong>Add to Home screen → Install</strong> if offered.</dd></div>
          <div><dt>iPhone or iPad · Safari</dt><dd>Tap <strong>Share → Add to Home Screen</strong>. Turn on <strong>Open as Web App</strong> if shown, then tap <strong>Add</strong>.</dd></div>
        </dl>
      </>}
    </dialog>
  </>
}
