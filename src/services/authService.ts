import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInAnonymously,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type Unsubscribe,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  isFirebaseConfigured,
  OperationType,
  requireFirebaseServices,
} from '../lib/firebase';
import type { AuthSession, IdentityMethod, UserProfile } from '../types/messaging';
import { deriveDisplayNameFromIdentity, pickAvatarColor } from '../utils/validation';

export interface AuthResult {
  session: AuthSession;
  profile: UserProfile;
}

export function resolveFirebaseAuthProvider(user: User): 'google' | 'email' | 'anonymous' {
  if (user.isAnonymous) return 'anonymous';
  const hasGoogle = user.providerData.some((p) => p.providerId === 'google.com');
  return hasGoogle ? 'google' : 'email';
}

export function deriveProfileFromFirebaseUser(
  user: User,
  overrides?: Partial<Pick<UserProfile, 'displayName' | 'bio' | 'avatarColor' | 'photoURL'>>
): AuthResult {
  const provider = resolveFirebaseAuthProvider(user);
  const identityMethod: IdentityMethod =
    provider === 'google' ? 'google' : provider === 'anonymous' ? 'anonymous' : 'email';

  const fallbackName =
    user.displayName?.trim() ||
    (user.email ? deriveDisplayNameFromIdentity('email', user.email) : '') ||
    (user.isAnonymous ? 'Tamu SK' : 'Pengguna SK');

  const displayName = (overrides?.displayName?.trim() || fallbackName).slice(0, 80);
  const bio =
    overrides?.bio !== undefined
      ? overrides.bio.slice(0, 160)
      : provider === 'anonymous'
        ? 'Sesi Tamu · SK Messaging'
        : 'Aktif di SK Messaging · PT Media Samudera Kepri';

  const profile: UserProfile = {
    id: user.uid,
    displayName,
    bio,
    email: user.email ?? undefined,
    photoURL: overrides?.photoURL ?? user.photoURL ?? undefined,
    avatarColor: overrides?.avatarColor ?? pickAvatarColor(user.uid),
    isOnline: true,
    lastSeenAt: new Date().toISOString(),
    authProvider: provider,
    createdAt: user.metadata?.creationTime ?? new Date().toISOString(),
  };

  const session: AuthSession = {
    token: `fb_${user.uid}`,
    userId: user.uid,
    identityMethod,
    identityValue: user.email || (user.isAnonymous ? 'Sesi Tamu' : user.uid),
    issuedAt: Date.now(),
    expiresAt: Date.now() + 7 * 86_400_000,
    mode: 'firebase',
  };

  return { session, profile };
}

export function mapFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'Jendela login Google ditutup sebelum proses selesai.';
    case 'auth/popup-blocked':
      return 'Pop-up login diblokir peramban. Izinkan pop-up untuk melanjutkan masuk dengan Google.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Email atau kata sandi tidak cocok. Periksa kembali kredensial Anda.';
    case 'auth/email-already-in-use':
      return 'Alamat email ini sudah terdaftar. Silakan masuk menggunakan email dan kata sandi.';
    case 'auth/weak-password':
      return 'Kata sandi terlalu lemah. Gunakan minimal 6 karakter.';
    case 'auth/invalid-email':
      return 'Format alamat email tidak valid.';
    case 'auth/operation-not-allowed':
      return 'Metode login ini belum diaktifkan di Firebase Console (Authentication -> Sign-in method).';
    case 'auth/network-request-failed':
      return 'Gagal menghubungi layanan autentikasi Firebase. Periksa koneksi internet Anda.';
    default:
      return error instanceof Error
        ? error.message
        : 'Terjadi kendala saat autentikasi Firebase.';
  }
}

async function syncUserDocumentToFirestore(
  user: User,
  preferredDisplayName?: string
): Promise<UserProfile> {
  const base = deriveProfileFromFirebaseUser(user, {
    displayName: preferredDisplayName,
  });

  if (!db) return base.profile;

  const userRef = doc(db, 'users', user.uid);
  const userPath = `users/${user.uid}`;
  const provider = resolveFirebaseAuthProvider(user);

  let resolvedName = base.profile.displayName;
  let resolvedBio = base.profile.bio;
  let resolvedColor = base.profile.avatarColor;
  let resolvedPhotoUrl = (user.photoURL ?? base.profile.photoURL ?? '').slice(0, 500);
  const resolvedEmail = (user.email ?? '').slice(0, 160);

  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const existing = snap.data();
      if (
        typeof existing.displayName === 'string' &&
        existing.displayName.trim() &&
        !preferredDisplayName
      ) {
        resolvedName = existing.displayName.trim().slice(0, 80);
      }
      if (typeof existing.bio === 'string') {
        resolvedBio = existing.bio.slice(0, 160);
      }
      if (typeof existing.avatarColor === 'string' && existing.avatarColor.trim()) {
        resolvedColor = existing.avatarColor;
      }
      if (!resolvedPhotoUrl && typeof existing.photoURL === 'string' && existing.photoURL.trim()) {
        resolvedPhotoUrl = existing.photoURL.slice(0, 500);
      }

      await updateDoc(userRef, {
        uid: user.uid,
        displayName: resolvedName,
        email: resolvedEmail,
        photoURL: resolvedPhotoUrl,
        bio: resolvedBio,
        avatarColor: resolvedColor,
        authProvider: provider,
        online: true,
        lastSeen: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(userRef, {
        uid: user.uid,
        displayName: resolvedName,
        email: resolvedEmail,
        photoURL: resolvedPhotoUrl,
        bio: resolvedBio,
        avatarColor: resolvedColor,
        authProvider: provider,
        online: true,
        lastSeen: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }

  return {
    ...base.profile,
    displayName: resolvedName,
    bio: resolvedBio,
    email: resolvedEmail || undefined,
    photoURL: resolvedPhotoUrl || undefined,
    avatarColor: resolvedColor,
  };
}

export class AuthService {
  subscribeFirebaseAuth(
    onChange: (result: AuthResult | null) => void
  ): Unsubscribe {
    if (!isFirebaseConfigured || !auth) {
      return () => {};
    }

    return onAuthStateChanged(auth, (user) => {
      if (!user) {
        onChange(null);
        return;
      }

      const initial = deriveProfileFromFirebaseUser(user);
      onChange(initial);

      void syncUserDocumentToFirestore(user)
        .then((syncedProfile) => {
          onChange({
            session: initial.session,
            profile: syncedProfile,
          });
        })
        .catch(() => {
          // Fallback tetap menggunakan profil dari Firebase Auth user
        });
    });
  }

  async signInWithGoogle(): Promise<AuthResult> {
    const { auth: fbAuth, googleProvider } = requireFirebaseServices();
    try {
      const cred = await signInWithPopup(fbAuth, googleProvider);
      const profile = await syncUserDocumentToFirestore(cred.user);
      const base = deriveProfileFromFirebaseUser(cred.user, profile);
      return { session: base.session, profile };
    } catch (error) {
      throw new Error(mapFirebaseAuthError(error));
    }
  }

  async signInWithEmail(email: string, password: string): Promise<AuthResult> {
    const { auth: fbAuth } = requireFirebaseServices();
    try {
      const cred = await signInWithEmailAndPassword(fbAuth, email.trim(), password);
      const profile = await syncUserDocumentToFirestore(cred.user);
      const base = deriveProfileFromFirebaseUser(cred.user, profile);
      return { session: base.session, profile };
    } catch (error) {
      throw new Error(mapFirebaseAuthError(error));
    }
  }

  async registerWithEmail(
    displayName: string,
    email: string,
    password: string
  ): Promise<AuthResult> {
    const { auth: fbAuth } = requireFirebaseServices();
    const cleanedName = displayName.trim().slice(0, 80);
    if (cleanedName.length < 2) {
      throw new Error('Nama tampilan minimal 2 karakter.');
    }
    try {
      const cred = await createUserWithEmailAndPassword(fbAuth, email.trim(), password);
      await updateProfile(cred.user, { displayName: cleanedName });
      const profile = await syncUserDocumentToFirestore(cred.user, cleanedName);
      const base = deriveProfileFromFirebaseUser(cred.user, profile);
      return { session: base.session, profile };
    } catch (error) {
      throw new Error(mapFirebaseAuthError(error));
    }
  }

  async signInAnonymouslyWithName(displayName: string): Promise<AuthResult> {
    const { auth: fbAuth } = requireFirebaseServices();
    const cleanedName = displayName.trim().slice(0, 80) || 'Tamu SK';
    try {
      const cred = await signInAnonymously(fbAuth);
      await updateProfile(cred.user, { displayName: cleanedName });
      const profile = await syncUserDocumentToFirestore(cred.user, cleanedName);
      const base = deriveProfileFromFirebaseUser(cred.user, profile);
      return { session: base.session, profile };
    } catch (error) {
      throw new Error(mapFirebaseAuthError(error));
    }
  }

  signInLocalPreview(displayName: string, identityLabel?: string): AuthResult {
    const cleanedName = displayName.trim().slice(0, 80) || 'Ardiansyah Putra';
    const uid = `usr_local_${cleanedName.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12) || 'sk'}`;
    const value = identityLabel?.trim() || `${uid}@samuderakepri.local`;

    return {
      session: {
        token: `sk_sim_${Date.now()}`,
        userId: uid,
        identityMethod: 'anonymous',
        identityValue: value,
        issuedAt: Date.now(),
        expiresAt: Date.now() + 7 * 86_400_000,
        mode: 'simulasi_lokal',
      },
      profile: {
        id: uid,
        displayName: cleanedName,
        bio: 'Mode Pratinjau Lokal · SK Messaging',
        email: value.includes('@') ? value : undefined,
        avatarColor: pickAvatarColor(uid),
        isOnline: true,
        lastSeenAt: new Date().toISOString(),
        authProvider: 'anonymous',
        createdAt: new Date().toISOString(),
      },
    };
  }

  async updateProfile(
    displayName: string,
    bio: string,
    session: AuthSession
  ): Promise<Partial<UserProfile>> {
    const cleanedName = displayName.trim().slice(0, 80);
    const cleanedBio = bio.trim().slice(0, 160);
    if (session.mode !== 'firebase' || !auth?.currentUser || !db) {
      return { displayName: cleanedName, bio: cleanedBio };
    }

    await updateProfile(auth.currentUser, { displayName: cleanedName });
    const path = `users/${session.userId}`;
    try {
      await updateDoc(doc(db, 'users', session.userId), {
        displayName: cleanedName,
        bio: cleanedBio,
        online: true,
        lastSeen: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
    return { displayName: cleanedName, bio: cleanedBio };
  }

  async setOnlinePresence(uid: string, isOnline: boolean): Promise<void> {
    if (!db || !auth?.currentUser || auth.currentUser.uid !== uid) return;
    try {
      await updateDoc(doc(db, 'users', uid), {
        online: isOnline,
        lastSeen: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Abaikan kegagalan pembaruan kehadiran saat tab ditutup atau offline.
    }
  }

  async signOutUser(session: AuthSession | null): Promise<void> {
    if (session?.mode === 'firebase' && auth) {
      if (session.userId) {
        await this.setOnlinePresence(session.userId, false);
      }
      await signOut(auth);
    }
  }
}

export const authService = new AuthService();
