import { useState } from 'react'
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth'
import { doc, serverTimestamp, setDoc } from 'firebase/firestore'
import { auth, db } from '../../firebase/firebase.js'
import CloseIcon from '@mui/icons-material/Close'
import GoogleIcon from '@mui/icons-material/Google'

const googleProvider = new GoogleAuthProvider()
const passwordRequirements = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z\d]).{8,}$/

async function syncUserProfile(user, role) {
  const profile = {
    name: user.displayName || '',
    email: user.email || '',
    status: 'Active',
    provider: user.providerData[0]?.providerId || 'password',
    lastLoginAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }
  if (role) profile.role = role
  await setDoc(doc(db, 'users', user.uid), profile, { merge: true })
}

const authErrorMessages = {
  'auth/account-exists-with-different-credential': 'An account with this email already exists using a different sign-in method. Log in with that method first.',
  'auth/app-not-authorized': 'This app is not authorized to use Firebase Authentication. Check the Firebase project configuration.',
  'auth/cancelled-popup-request': 'Another Google sign-in window is already open. Finish or close it, then try again.',
  'auth/configuration-not-found': 'Firebase Authentication is not configured for this project. In Firebase Console, open Authentication and complete setup, then enable the Google provider and set a support email.',
  'auth/credential-already-in-use': 'This Google account is already linked to another account.',
  'auth/email-already-in-use': 'An account with this email already exists. Try logging in instead.',
  'auth/invalid-api-key': 'Firebase Authentication is misconfigured. Check the Firebase API key in the app configuration.',
  'auth/invalid-credential': 'That email and password combination is not recognized.',
  'auth/invalid-email': 'Enter a valid email address.',
  'auth/network-request-failed': 'A network error interrupted sign-in. Check your connection and try again.',
  'auth/operation-not-allowed': 'Google sign-in is not enabled for this Firebase project. Enable the Google provider in Firebase Authentication settings.',
  'auth/operation-not-supported-in-this-environment': 'Google sign-in is not supported in this browser environment. Open the site in a standard browser window.',
  'auth/popup-closed-by-user': 'The Google sign-in window was closed before finishing.',
  'auth/popup-blocked': 'Your browser blocked the Google sign-in window. Allow pop-ups and try again.',
  'auth/too-many-requests': 'Too many attempts. Please wait a moment and try again.',
  'auth/unauthorized-domain': 'This website domain is not authorized for Firebase sign-in. Add the current domain to Firebase Authentication’s authorized domains.',
  'auth/weak-password': 'Choose a password with at least 8 characters, including uppercase, lowercase, a number, and a special character.',
}

function getAuthErrorMessage(error) {
  const code = error?.code
  return authErrorMessages[code] ?? `We could not complete that request. Please try again. (${code || 'unknown Firebase error'})`
}

function AuthModal({ initialMode = 'signup', onClose }) {
  const [mode, setMode] = useState(initialMode)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setErrorMessage('')

    if (mode === 'signup' && !passwordRequirements.test(password)) {
      setErrorMessage('Password must be at least 8 characters and include uppercase, lowercase, a number, and a special character.')
      return
    }

    setIsSubmitting(true)

    try {
      if (mode === 'signup') {
        const credential = await createUserWithEmailAndPassword(auth, email, password)
        await updateProfile(credential.user, { displayName: name.trim() })
        await syncUserProfile({ ...credential.user, displayName: name.trim() }, 'Customer')
      } else {
        const credential = await signInWithEmailAndPassword(auth, email, password)
        await syncUserProfile(credential.user)
      }
      window.dispatchEvent(new CustomEvent('auth-notification', {
        detail: {
          message: `${isSignup ? 'Signed up' : 'Logged in'} as ${auth.currentUser?.displayName || auth.currentUser?.email}.`,
        },
      }))
      onClose()
    } catch (error) {
      console.error('Email/password authentication failed:', error)
      setErrorMessage(getAuthErrorMessage(error))
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleGoogleSignIn() {
    setErrorMessage('')
    setIsSubmitting(true)

    try {
      const credential = await signInWithPopup(auth, googleProvider)
      await syncUserProfile(credential.user)
      window.dispatchEvent(new CustomEvent('auth-notification', {
        detail: { message: `Logged in as ${credential.user.displayName || credential.user.email}.` },
      }))
      onClose()
    } catch (error) {
      console.error('Google authentication failed:', error)
      setErrorMessage(getAuthErrorMessage(error))
    } finally {
      setIsSubmitting(false)
    }
  }

  const isSignup = mode === 'signup'

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#20231f]/55 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) onClose()
      }}
    >
      <section
        aria-labelledby="auth-title"
        aria-modal="true"
        className="relative my-auto w-full max-w-md rounded-3xl bg-[#fcfaf6] p-7 shadow-2xl sm:p-10"
        role="dialog"
      >
        <button
          aria-label="Close"
          className="absolute right-5 top-5 flex h-9 w-9 items-center justify-center rounded-full text-[#666b62] transition hover:bg-[#eeece5] hover:text-[#20231f]"
          disabled={isSubmitting}
          onClick={onClose}
          type="button"
        >
          <CloseIcon aria-hidden="true" />
        </button>

        <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-[#66816c]">
          Welcome to elsewhere
        </p>
        <h2 id="auth-title" className="font-serif text-3xl font-semibold tracking-tight text-[#20231f]">
          {isSignup ? 'Create your account' : 'Welcome back'}
        </h2>
        <p className="mt-2 text-sm leading-6 text-[#686d64]">
          {isSignup
            ? 'Save the trips you love and plan your next escape.'
            : 'Log in to pick up where your next adventure begins.'}
        </p>

        <button
          className="mt-7 flex w-full items-center justify-center gap-3 rounded-xl border border-[#dedbd2] bg-white px-4 py-3 text-sm font-semibold text-[#30342e] transition hover:bg-[#f6f4ee] disabled:cursor-wait disabled:opacity-60"
          disabled={isSubmitting}
          onClick={handleGoogleSignIn}
          type="button"
        >
          <GoogleIcon aria-hidden="true" className="h-5 w-5" />
          Continue with Google
        </button>

        <div className="my-6 flex items-center gap-4 text-xs text-[#888b83]">
          <span className="h-px flex-1 bg-[#e7e4dc]" />
          or continue with email
          <span className="h-px flex-1 bg-[#e7e4dc]" />
        </div>

        <form className="space-y-4" onSubmit={handleSubmit}>
          {isSignup && (
            <label className="block text-sm font-medium text-[#41463f]">
              Full name
              <input
                autoComplete="name"
                className="mt-2 w-full rounded-xl border border-[#dedbd2] bg-white px-4 py-3 text-sm outline-none transition placeholder:text-[#a3a59e] focus:border-[#66816c] focus:ring-2 focus:ring-[#66816c]/15"
                onChange={(event) => setName(event.target.value)}
                placeholder="Your name"
                required
                type="text"
                value={name}
              />
            </label>
          )}
          <label className="block text-sm font-medium text-[#41463f]">
            Email address
            <input
              autoComplete="email"
              className="mt-2 w-full rounded-xl border border-[#dedbd2] bg-white px-4 py-3 text-sm outline-none transition placeholder:text-[#a3a59e] focus:border-[#66816c] focus:ring-2 focus:ring-[#66816c]/15"
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              required
              type="email"
              value={email}
            />
          </label>
          <label className="block text-sm font-medium text-[#41463f]">
            Password
            <input
              autoComplete={isSignup ? 'new-password' : 'current-password'}
              className="mt-2 w-full rounded-xl border border-[#dedbd2] bg-white px-4 py-3 text-sm outline-none transition placeholder:text-[#a3a59e] focus:border-[#66816c] focus:ring-2 focus:ring-[#66816c]/15"
              minLength={isSignup ? 8 : undefined}
              onChange={(event) => setPassword(event.target.value)}
              pattern={isSignup ? passwordRequirements.source : undefined}
              placeholder={isSignup ? 'Your password' : 'Your password'}
              required
              type="password"
              value={password}
            />
          </label>
          {isSignup && (
            <p className="text-xs leading-5 text-[#7a7b75]">
              Use at least 8 characters with one uppercase letter, one lowercase letter, one number, and one special character.
            </p>
          )}

          {errorMessage && (
            <p aria-live="polite" className="rounded-lg bg-[#fff0ec] px-3 py-2 text-sm text-[#a13e2b]" role="alert">
              {errorMessage}
            </p>
          )}

          <button
            className="w-full rounded-xl bg-[#315b47] px-4 py-3.5 text-sm font-semibold text-white transition hover:bg-[#244936] disabled:cursor-wait disabled:opacity-60"
            disabled={isSubmitting}
            type="submit"
          >
            {isSubmitting ? 'Please wait…' : isSignup ? 'Create account' : 'Log in'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-[#686d64]">
          {isSignup ? 'Already have an account?' : 'New to elsewhere?'}{' '}
          <button
            className="font-semibold text-[#315b47] underline-offset-4 hover:underline"
            disabled={isSubmitting}
            onClick={() => {
              setMode(isSignup ? 'login' : 'signup')
              setErrorMessage('')
            }}
            type="button"
          >
            {isSignup ? 'Log in' : 'Create an account'}
          </button>
        </p>
      </section>
    </div>
  )
}

export default AuthModal
