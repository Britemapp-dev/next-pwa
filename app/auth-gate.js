'use client'

import { createContext, useContext, useEffect, useState } from 'react'
import { GoogleAuthProvider, linkWithPopup, onIdTokenChanged, signInWithPopup, signOut } from 'firebase/auth'
import { LogOut, Sprout } from 'lucide-react'
import { firebaseConfigured, inventoryAuth } from './firebase'
import { InstallAppButton } from './install-app'

const EncoderContext = createContext(null)

export function useEncoder() {
  return useContext(EncoderContext)
}

export function SignOutButton() {
  const encoder = useEncoder()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (!encoder) return null

  async function leave() {
    setBusy(true)
    setError('')
    try {
      await signOut(inventoryAuth())
    } catch (problem) {
      setError(problem.message)
      setBusy(false)
    }
  }

  return <div className="account-control">
    <span title={encoder.email}>{encoder.email || 'Google account'}</span>
    <button className="icon-button" aria-label="Sign out" title="Sign out" disabled={busy} onClick={leave}><LogOut size={17} /></button>
    {error && <p role="alert">{error}</p>}
  </div>
}

export default function AuthGate({ children }) {
  const [session, setSession] = useState(null)
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!firebaseConfigured) return
    let active = true
    let revision = 0
    let unsubscribe
    try {
      unsubscribe = onIdTokenChanged(inventoryAuth(), async (user) => {
        const current = ++revision
        try {
          const token = user ? await user.getIdTokenResult() : null
          if (!active || current !== revision) return
          const google = Boolean(token?.claims.firebase?.identities?.['google.com']?.length)
          setSession(user ? {
            anonymous: user.isAnonymous,
            encoder: google ? { uid: user.uid, email: token.claims.email ?? '' } : null,
          } : null)
        } catch (problem) {
          if (!active || current !== revision) return
          setSession(null)
          setError(problem.message)
        } finally {
          if (active && current === revision) setReady(true)
        }
      }, (problem) => {
        if (!active) return
        setSession(null)
        setError(problem.message)
        setReady(true)
      })
    } catch (problem) {
      setError(problem.message)
      setReady(true)
    }
    return () => { active = false; unsubscribe?.() }
  }, [])

  if (!firebaseConfigured) return children
  const encoder = session?.encoder
  if (encoder) return <EncoderContext.Provider key={encoder.uid} value={encoder}>{children}</EncoderContext.Provider>

  async function authenticate() {
    setBusy(true)
    setError('')
    try {
      const auth = inventoryAuth()
      const provider = new GoogleAuthProvider()
      provider.setCustomParameters({ prompt: 'select_account' })
      const current = auth.currentUser
      const result = current?.isAnonymous
        ? await linkWithPopup(current, provider)
        : await signInWithPopup(auth, provider)
      await result.user.getIdToken(true)
    } catch (problem) {
      const conflict = ['auth/credential-already-in-use', 'auth/account-exists-with-different-credential'].includes(problem.code)
      setError(conflict && session?.anonymous
        ? 'This Google account already belongs to another Firebase account. Choose an unused Google account to keep this browser’s existing workspace.'
        : problem.message)
    } finally {
      setBusy(false)
    }
  }

  return <main className="signin-screen">
    <section className="panel signin-panel">
      <span className="brand-icon"><Sprout size={25} /></span>
      <h1>Britemapp</h1>
      <p className="description">{session?.anonymous
        ? 'Link Google to keep the surveys and photos in this browser’s existing workspace.'
        : 'Sign in to access your bamboo survey inventory.'}</p>
      <button className="button primary" disabled={!ready || busy} onClick={authenticate}>
        {!ready ? 'Checking session…' : busy ? 'Opening Google sign-in…' : session?.anonymous ? 'Link Google account' : 'Continue with Google'}
      </button>
      <InstallAppButton />
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  </main>
}
