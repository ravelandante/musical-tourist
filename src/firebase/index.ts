import { initializeApp } from 'firebase/app'
import { connectAuthEmulator, getAuth } from 'firebase/auth'
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore'
import { firebaseConfig } from './config'

export const app = initializeApp(firebaseConfig)
export const auth = getAuth(app)
export const db = getFirestore(app)

/** The single group this deployment serves (`.env.development` / `.env.production`). */
export const groupId: string = import.meta.env.VITE_GROUP_ID ?? ''
if (!groupId && import.meta.env.MODE !== 'test') {
  throw new Error('VITE_GROUP_ID is not set')
}

if (import.meta.env.DEV) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectFirestoreEmulator(db, '127.0.0.1', 8080)
}
