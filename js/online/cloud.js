// Firebase: Google sign-in, backup of games and ratings, and the online-room transport.
// The SDK is loaded from Google's CDN only when a config is set (firebase-config.js).
import { FIREBASE_CONFIG } from './firebase-config.js';

const SDK = 'https://www.gstatic.com/firebasejs/10.14.1';
let fb = null; // { app, auth, db, A (auth module), F (firestore module) }
let user = null;
const userListeners = new Set();

export const cloudConfigured = () => Boolean(FIREBASE_CONFIG);
export const currentUser = () => user;
export function onUser(fn) { userListeners.add(fn); fn(user); return () => userListeners.delete(fn); }

async function load() {
  if (fb || !FIREBASE_CONFIG) return fb;
  const [{ initializeApp }, A, F] = await Promise.all([
    import(`${SDK}/firebase-app.js`), import(`${SDK}/firebase-auth.js`), import(`${SDK}/firebase-firestore.js`),
  ]);
  const app = initializeApp(FIREBASE_CONFIG);
  fb = { app, auth: A.getAuth(app), db: F.getFirestore(app), A, F };
  A.onAuthStateChanged(fb.auth, (u) => {
    user = u ? { id: u.uid, name: u.displayName || u.email || 'Player', email: u.email } : null;
    for (const fn of userListeners) fn(user);
  });
  return fb;
}

/** Start Firebase if configured (restores an earlier sign-in). */
export async function initCloud() {
  try { await load(); } catch (e) { console.warn('Firebase failed to load', e); }
}

export async function signIn() {
  const f = await load();
  if (!f) throw new Error('Online features are not set up yet (see FIREBASE.md).');
  await f.A.signInWithPopup(f.auth, new f.A.GoogleAuthProvider());
}

export async function signOut() {
  const f = await load();
  if (f) await f.A.signOut(f.auth);
}

// ----- backup: profile and games --------------------------------------------------------
/**
 * Copy this device's unsynced games to the cloud and save the signed-in person's rating.
 * profile: the local profile linked to this account. Returns how many games were uploaded.
 */
export async function syncToCloud(db, profile) {
  const f = await load();
  if (!f || !user) return 0;
  const { doc, setDoc, serverTimestamp } = f.F;
  let n = 0;
  for (const gm of db.games) {
    if (gm.synced) continue;
    try {
      await setDoc(doc(f.db, 'games', gm.id), {
        ...gm, synced: true, uploadedBy: user.id, uploadedAt: serverTimestamp(),
        rec: gm.rec ? JSON.stringify(gm.rec) : null, // stored as text: arrays of arrays aren't allowed
      });
    } catch (e) {
      // An online game is uploaded by each player's device under one id; the rules let only the
      // first one write it, so a refusal here means it's already saved.
      if (e.code !== 'permission-denied' || !gm.id.startsWith('room-')) throw e;
    }
    gm.synced = true;
    n++;
  }
  if (profile) {
    await setDoc(doc(f.db, 'players', user.id), {
      name: profile.name, rating: profile.rating, profileId: profile.id, updated: serverTimestamp(),
    }, { merge: true });
  }
  return n;
}

/** The signed-in person's saved rating, to continue on a new device. */
export async function cloudRating() {
  const f = await load();
  if (!f || !user) return null;
  const snap = await f.F.getDoc(f.F.doc(f.db, 'players', user.id));
  return snap.exists() ? snap.data() : null;
}

// ----- rooms: the transport used by rooms.js ----------------------------------------------
export function firestoreTransport() {
  return {
    kind: 'firebase',
    me: () => (user ? { id: user.id, name: user.name } : null),
    async create(code, data) {
      const f = await load();
      const ref = f.F.doc(f.db, 'rooms', code);
      return f.F.runTransaction(f.db, async (tx) => {
        if ((await tx.get(ref)).exists()) return false;
        tx.set(ref, data);
        return true;
      });
    },
    async get(code) {
      const f = await load();
      const snap = await f.F.getDoc(f.F.doc(f.db, 'rooms', code));
      return snap.exists() ? snap.data() : null;
    },
    watch(code, cb) {
      let unsub = () => {};
      load().then((f) => { unsub = f.F.onSnapshot(f.F.doc(f.db, 'rooms', code), (s) => cb(s.exists() ? s.data() : null)); });
      return () => unsub();
    },
    async update(code, fn) {
      const f = await load();
      const ref = f.F.doc(f.db, 'rooms', code);
      return f.F.runTransaction(f.db, async (tx) => {
        const snap = await tx.get(ref);
        const next = fn(snap.exists() ? snap.data() : null);
        if (!next) return null;
        tx.set(ref, next);
        return next;
      });
    },
  };
}
