// The Ratings section is only shown to the site's owner. Their email isn't written here, since
// this code is public: only its SHA-256 fingerprint. This hides a part of the page; what someone
// can read or write in the cloud is decided by firestore.rules.
const OWNER = '31eb80fd7b8871e3546ef18d7a7ea181c7d5e08bfd62d075877c39fe41aabe44';

/** Is this signed-in account ({ email }) the owner's? */
export async function isOwner(user, owner = OWNER) {
  const email = user?.email?.trim().toLowerCase();
  if (!email || !globalThis.crypto?.subtle) return false;
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(email)));
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('') === owner;
}
