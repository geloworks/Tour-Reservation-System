import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore'
import { useEffect, useState } from 'react'
import { signOut } from 'firebase/auth'
import AdminHeader from '../components/admin/AdminHeader.jsx'
import AdminSidebar from '../components/admin/AdminSidebar.jsx'
import {
  AdminLoading,
  Bookings,
  Dashboard,
  Sales,
  Tours,
  Users,
} from '../components/admin/AdminContent.jsx'
import LogoutModal from '../components/LogoutModal.jsx'
import { auth, db } from '../firebase/firebase.js'

const sections = ['Dashboard', 'Tours', 'Users', 'Bookings', 'Sales']

function Admin() {
  const [section, setSection] = useState('Dashboard')
  const [data, setData] = useState({ tours: [], users: [], bookings: [] })
  const [editingTour, setEditingTour] = useState(null)
  const [editingUser, setEditingUser] = useState(null)
  const [showTourModal, setShowTourModal] = useState(false)
  const [showUserModal, setShowUserModal] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [loading, setLoading] = useState(true)
  const [showLogoutModal, setShowLogoutModal] = useState(false)
  const [isSigningOut, setIsSigningOut] = useState(false)

  useEffect(() => {
    const unsubscribers = ['tours', 'users', 'bookings'].map((name) =>
      onSnapshot(
        collection(db, name),
        (snapshot) => {
          setData((current) => ({
            ...current,
            [name]: snapshot.docs.map((item) => ({ id: item.id, ...item.data() })),
          }))
          setLoading(false)
        },
        (error) => {
          console.error(`Unable to load ${name}:`, error)
          setErrorMessage(`Unable to load ${name}. Check your Firestore rules.`)
          setLoading(false)
        },
      ),
    )
    return () => unsubscribers.forEach((unsubscribe) => unsubscribe())
  }, [])

  const earnings = data.bookings
    .filter((booking) => booking.status === 'Confirmed')
    .reduce((total, booking) => total + Number(booking.amount || 0), 0)

  async function saveTour(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const tour = {
      name: form.get('name'),
      place: form.get('place'),
      category: form.get('category'),
      price: Number(form.get('price')),
      date: form.get('date'),
      days: form.get('days'),
      image: form.get('image'),
      imageAlt: form.get('name'),
      updatedAt: serverTimestamp(),
    }

    try {
      if (editingTour) await updateDoc(doc(db, 'tours', editingTour.id), tour)
      else await addDoc(collection(db, 'tours'), { ...tour, createdAt: serverTimestamp() })
      setEditingTour(null)
      event.currentTarget.reset()
    } catch (error) {
      console.error('Unable to save tour:', error)
      setErrorMessage('Unable to save the tour. Check your Firestore permissions.')
    }
  }

  async function deleteTour(id) {
    try {
      await deleteDoc(doc(db, 'tours', id))
    } catch (error) {
      console.error('Unable to delete tour:', error)
      setErrorMessage('Unable to delete the tour. Check your Firestore permissions.')
    }
  }

  async function updateRole(userId, role) {
    try {
      await updateDoc(doc(db, 'users', userId), { role, updatedAt: serverTimestamp() })
    } catch (error) {
      console.error('Unable to update user role:', error)
      setErrorMessage('Unable to update the role. Check your Firestore permissions.')
    }
  }

  async function saveUser(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const user = {
      name: form.get('name'),
      email: form.get('email'),
      role: form.get('role'),
      status: form.get('status'),
      updatedAt: serverTimestamp(),
    }

    try {
      if (editingUser) await updateDoc(doc(db, 'users', editingUser.id), user)
      else await addDoc(collection(db, 'users'), { ...user, provider: 'admin-created', createdAt: serverTimestamp() })
      setEditingUser(null)
      event.currentTarget.reset()
    } catch (error) {
      console.error('Unable to save user:', error)
      setErrorMessage('Unable to save the user profile. Check your Firestore permissions.')
    }
  }

  async function deleteUser(userId) {
    try {
      await deleteDoc(doc(db, 'users', userId))
      if (editingUser?.id === userId) setEditingUser(null)
    } catch (error) {
      console.error('Unable to delete user:', error)
      setErrorMessage('Unable to delete the user profile. Check your Firestore permissions.')
    }
  }

  async function logout() {
    setIsSigningOut(true)
    try {
      await signOut(auth)
      setShowLogoutModal(false)
      window.dispatchEvent(new CustomEvent('auth-notification', {
        detail: { message: 'You have been logged out successfully.' },
      }))
    } catch (error) {
      console.error('Unable to log out:', error)
      setErrorMessage('We could not log you out. Please try again.')
    } finally {
      setIsSigningOut(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#f6f8f5] text-[#17211b]">
      <AdminSidebar sections={sections} activeSection={section} onSectionChange={setSection} onLogout={() => setShowLogoutModal(true)} />
      <main className="pl-20 md:pl-64">
        <AdminHeader section={section} />
        <div className="mx-auto max-w-7xl space-y-6 px-5 py-7 sm:px-8 lg:px-10">
          {errorMessage && <p role="alert" className="rounded-xl border border-[#f0d1cb] bg-[#fff7f5] px-4 py-3 text-sm text-[#a24a43]">{errorMessage}</p>}
          {loading ? <AdminLoading /> : (
            <>
              {section === 'Dashboard' && <Dashboard data={data} earnings={earnings} />}
              {section === 'Tours' && <Tours tours={data.tours} editingTour={editingTour} setEditingTour={setEditingTour} saveTour={saveTour} deleteTour={deleteTour} showModal={showTourModal} setShowModal={setShowTourModal} />}
              {section === 'Users' && <Users users={data.users} editingUser={editingUser} setEditingUser={setEditingUser} saveUser={saveUser} deleteUser={deleteUser} updateRole={updateRole} showModal={showUserModal} setShowModal={setShowUserModal} />}
              {section === 'Bookings' && <Bookings bookings={data.bookings} />}
              {section === 'Sales' && <Sales bookings={data.bookings} earnings={earnings} />}
            </>
          )}
        </div>
      </main>
      {showLogoutModal && <LogoutModal isSubmitting={isSigningOut} onCancel={() => setShowLogoutModal(false)} onConfirm={logout} />}
    </div>
  )
}

export default Admin
