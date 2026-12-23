import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { Admin } from '@/pages/Admin'
import { Home } from '@/pages/Home'
import { Join } from '@/pages/Join'
import { Journal } from '@/pages/Journal'
import { JournalRound } from '@/pages/JournalRound'
import { NotMember } from '@/pages/NotMember'
import { Profile } from '@/pages/Profile'
import { SignIn } from '@/pages/SignIn'
import { MemberSiteHeader } from '@/pages/SiteHeader'
import { SpinPage } from '@/pages/SpinPage'
import { Stats } from '@/pages/Stats'
import { useScrollMemory } from '@/pages/useScrollMemory'
import { MemberContext } from '@/session/MemberContext'
import { useSession } from '@/session/useSession'

const MapPage = lazy(() => import('@/pages/MapPage'))

export default function App() {
  return (
    // Navigations commit right away rather than in a React transition, so a view transition
    // (pages/transition.ts) can flushSync the new page in before the browser snapshots it.
    <BrowserRouter useTransitions={false}>
      <Gate />
    </BrowserRouter>
  )
}

/** Signed out → sign in (on any URL, so invite links survive it); otherwise route by membership. */
function Gate() {
  useScrollMemory()
  const session = useSession()

  if (session.status === 'loading') {
    return (
      <main className="page">
        <p role="status">Loading…</p>
      </main>
    )
  }
  if (session.status === 'signed-out') return <SignIn />

  const isMember = session.status === 'member'
  return (
    <Routes>
      <Route
        path="/join/:token"
        element={<Join user={session.user} isMember={isMember} onJoined={session.recheck} />}
      />
      <Route
        path="*"
        element={
          isMember ? (
            <MemberContext value={{ user: session.user, group: session.group }}>
              <MemberSiteHeader />
              <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/spin" element={<SpinPage />} />
                <Route path="/profile" element={<Profile />} />
                <Route path="/journal" element={<Journal />} />
                <Route path="/journal/:n" element={<JournalRound />} />
                <Route path="/archive" element={<Navigate to="/journal" replace />} />
                <Route path="/stats" element={<Stats />} />
                <Route path="/admin" element={<Admin />} />
                <Route
                  path="/map"
                  element={
                    <Suspense fallback={<p role="status">Loading the map…</p>}>
                      <MapPage />
                    </Suspense>
                  }
                />
                <Route path="*" element={<Home />} />
              </Routes>
            </MemberContext>
          ) : (
            <NotMember user={session.user} />
          )
        }
      />
    </Routes>
  )
}
