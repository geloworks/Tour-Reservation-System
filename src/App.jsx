import Customer from './pages/Customer.jsx'
import Admin from './pages/Admin.jsx'
import { onAuthStateChanged } from 'firebase/auth'
import { doc, getDoc } from 'firebase/firestore'
import { useEffect, useState } from 'react'
import { auth, db } from './firebase/firebase.js'

function App() {
  const [user, setUser] = useState(undefined)
  const [isAdmin, setIsAdmin] = useState(false)
  const [authResolved, setAuthResolved] = useState(false)
  const [currentPath, setCurrentPath] = useState(window.location.pathname)
  const [notification, setNotification] = useState('')

  useEffect(() => onAuthStateChanged(auth, async (currentUser) => {
    if (!currentUser) {
      setUser(null)
      setIsAdmin(false)
      setAuthResolved(true)
      if (window.location.pathname.startsWith('/admin')) {
        window.history.replaceState({}, '', '/')
        setCurrentPath('/')
      }
      return
    }

    try {
      const [token, profileSnapshot] = await Promise.all([
        currentUser.getIdTokenResult(),
        getDoc(doc(db, 'users', currentUser.uid)),
      ])
      const role = profileSnapshot.data()?.role
      const admin = token.claims.role === 'admin'
        || String(role || '').trim().toLowerCase() === 'admin'
        || currentUser.email?.toLowerCase() === 'admin@elsewhere.com'

      setUser(currentUser)
      setIsAdmin(admin)
      setAuthResolved(true)
      if (admin && !window.location.pathname.startsWith('/admin')) {
        window.history.replaceState({}, '', '/admin')
        setCurrentPath('/admin')
      } else if (!admin && window.location.pathname.startsWith('/admin')) {
        window.history.replaceState({}, '', '/')
        setCurrentPath('/')
      }
    } catch (error) {
      console.error('Unable to load the signed-in user profile:', error)
      setUser(currentUser)
      setIsAdmin(false)
      setAuthResolved(true)
    }
  }), [])

  useEffect(() => {
    function showNotification(event) {
      setNotification(event.detail.message)
      window.setTimeout(() => setNotification(''), 4000)
    }
    window.addEventListener('auth-notification', showNotification)
    return () => window.removeEventListener('auth-notification', showNotification)
  }, [])

  const page = currentPath.startsWith('/admin')
    ? (!authResolved ? null : user && isAdmin ? <Admin /> : <Customer />)
    : <Customer />

  return (
    <>
      {page}
      {notification && (
        <p className="fixed bottom-5 right-5 z-60 rounded-xl bg-[#315b47] px-4 py-3 text-sm font-medium text-white shadow-lg" role="status">
          {notification}
        </p>
      )}
    </>
  )
}

export default App
