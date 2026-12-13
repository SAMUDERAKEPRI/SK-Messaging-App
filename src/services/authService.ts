import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type Unsubscribe,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocFromCache,
  onSnapshot,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { getStoredUiLanguage, type UiLanguage } from '../i18n/translations';
import {
  auth,
  db,
  handleFirestoreError,
  isFirebaseConfigured,
  OperationType,
  requireFirebaseServices,
} from '../lib/firebase';
import type {
  AuthSession,
  UserAccountStatus,
  UserProfile,
  UserRole,
} from '../types/messaging';
import { normalizePhoneNumber } from '../utils/phoneUtils';
import {
  deriveDisplayNameFromIdentity,
  pickAvatarColor,
  sanitizeContactSubtitle,
} from '../utils/validation';
import { getAppConfigOnce } from './adminService';

export interface AuthResult {
  session: AuthSession;
  profile: UserProfile;
}

export interface RegisterEmailPayload {
  displayName: string;
  email: string;
  phoneNumber: string;
  password: string;
}

function normalizeRole(value: unknown): UserRole {
  return value === 'admin' ? 'admin' : 'member';
}

function normalizeStatus(value: unknown): UserAccountStatus {
  if (value === 'active' || value === 'suspended') return value;
  return 'pending';
}

function toIsoString(value: unknown): string | undefined {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string' && value.trim()) {
    return value;
  }
  return undefined;
}

export function deriveProfileFromFirebaseUser(
  user: User,
  overrides?: Partial<
    Pick<
      UserProfile,
      'displayName' | 'bio' | 'avatarColor' | 'photoURL' | 'phoneNumber' | 'role' | 'status'
    >
  >
): AuthResult {
  const fallbackName =
    user.displayName?.trim() ||
    (user.email ? deriveDisplayNameFromIdentity('email', user.email) : '') ||
    (getStoredUiLanguage() === 'en' ? 'SMessaging Member' : 'Anggota SMessaging');

  const displayName = (overrides?.displayName?.trim() || fallbackName).slice(0, 80);
  const bio =
    overrides?.bio !== undefined
      ? sanitizeContactSubtitle(overrides.bio)?.slice(0, 160) ?? ''
      : '';

  const rawOverridePhone = overrides?.phoneNumber?.trim();
  const normalizedPhone = rawOverridePhone
    ? (normalizePhoneNumber(rawOverridePhone) || rawOverridePhone).slice(0, 24)
    : undefined;
  const phoneNormalized = normalizedPhone
    ? normalizePhoneNumber(normalizedPhone).slice(0, 24) || undefined
    : undefined;

  const profile: UserProfile = {
    id: user.uid,
    displayName,
    bio,
    phoneNumber: normalizedPhone,
    ...(phoneNormalized ? { phoneNormalized } : {}),
    email: user.email ?? undefined,
    photoURL: overrides?.photoURL ?? user.photoURL ?? undefined,
    avatarColor: overrides?.avatarColor ?? pickAvatarColor(user.uid),
    role: overrides?.role ?? 'member',
    status: overrides?.status ?? 'pending',
    isOnline: true,
    lastSeenAt: new Date().toISOString(),
    authProvider: 'email',
    createdAt: user.metadata?.creationTime ?? new Date().toISOString(),
  };

  const session: AuthSession = {
    token: `fb_${user.uid}`,
    userId: user.uid,
    identityMethod: 'email',
    identityValue: user.email || user.uid,
    issuedAt: Date.now(),
    expiresAt: Date.now() + 7 * 86_400_000,
    mode: 'firebase',
  };

  return { session, profile };
}

export function mapFirebaseAuthError(
  error: unknown,
  lang: UiLanguage = getStoredUiLanguage()
): string {
  const isEn = lang === 'en';
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return isEn
        ? 'Email or password does not match. Please double-check your credentials.'
        : 'Email atau kata sandi tidak cocok. Periksa kembali kredensial Anda.';
    case 'auth/email-already-in-use':
      return isEn
        ? 'This email address is already registered. Please sign in via the Sign In tab.'
        : 'Alamat email ini sudah terdaftar. Silakan masuk melalui tab Masuk.';
    case 'auth/weak-password':
      return isEn
        ? 'Password is too weak. Use at least 6 characters.'
        : 'Kata sandi terlalu lemah. Gunakan minimal 6 karakter.';
    case 'auth/invalid-email':
      return isEn
        ? 'Invalid email address format.'
        : 'Format alamat email tidak valid.';
    case 'auth/too-many-requests':
      return isEn
        ? 'Too many login attempts. Please wait a moment before trying again.'
        : 'Terlalu banyak percobaan login. Silakan tunggu beberapa saat sebelum mencoba lagi.';
    case 'auth/operation-not-allowed':
      return isEn
        ? 'Email/Password sign-in is not yet enabled in Firebase Console (Authentication -> Sign-in method).'
        : 'Metode Email/Kata Sandi belum diaktifkan di Firebase Console (Authentication -> Sign-in method).';
    case 'auth/network-request-failed':
      return isEn
        ? 'Unable to reach Firebase authentication service. Please check your internet connection.'
        : 'Gagal menghubungi layanan autentikasi Firebase. Periksa koneksi internet Anda.';
    default:
      return error instanceof Error
        ? error.message
        : isEn
          ? 'An error occurred during Firebase authentication.'
          : 'Terjadi kendala saat autentikasi Firebase.';
  }
}

function mapSnapshotToUserProfile(
  uid: string,
  data: Record<string, unknown>,
  fallbackUser?: User | null
): UserProfile {
  const rawPhone =
    typeof data.phoneNumber === 'string' && data.phoneNumber.trim()
      ? data.phoneNumber.trim()
      : undefined;
  const rawPhoneNormalized =
    typeof data.phoneNormalized === 'string' && data.phoneNormalized.trim()
      ? normalizePhoneNumber(data.phoneNormalized).slice(0, 24)
      : rawPhone
        ? normalizePhoneNumber(rawPhone).slice(0, 24)
        : '';

  return {
    id: uid,
    displayName:
      typeof data.displayName === 'string' && data.displayName.trim()
        ? data.displayName.trim().slice(0, 80)
        : fallbackUser?.displayName?.trim() || 'Anggota SMessaging',
    bio:
      typeof data.bio === 'string'
        ? sanitizeContactSubtitle(data.bio)?.slice(0, 160) ?? ''
        : '',
    phoneNumber: rawPhone,
    ...(rawPhoneNormalized ? { phoneNormalized: rawPhoneNormalized } : {}),
    email:
      typeof data.email === 'string' && data.email.trim()
        ? data.email.trim()
        : fallbackUser?.email ?? undefined,
    photoURL:
      typeof data.photoURL === 'string' && data.photoURL.trim()
        ? data.photoURL.trim()
        : fallbackUser?.photoURL ?? undefined,
    avatarColor:
      typeof data.avatarColor === 'string' && data.avatarColor.trim()
        ? data.avatarColor
        : pickAvatarColor(uid),
    role: normalizeRole(data.role),
    status: normalizeStatus(data.status),
    isOnline: Boolean(data.online ?? true),
    lastSeenAt: toIsoString(data.lastSeen) ?? new Date().toISOString(),
    authProvider: 'email',
    createdAt:
      toIsoString(data.createdAt) ??
      fallbackUser?.metadata?.creationTime ??
      new Date().toISOString(),
  };
}

async function syncUserDocumentToFirestore(
  user: User,
  registrationData?: { displayName?: string; phoneNumber?: string }
): Promise<UserProfile> {
  const base = deriveProfileFromFirebaseUser(user, {
    displayName: registrationData?.displayName,
    phoneNumber: registrationData?.phoneNumber,
  });

  if (!db) return base.profile;

  const userRef = doc(db, 'users', user.uid);
  const userPath = `users/${user.uid}`;
  const resolvedEmail = (user.email ?? '').trim().toLowerCase().slice(0, 160);

  try {
    let snap = null;
    if (!registrationData) {
      try {
        const cachedSnap = await getDocFromCache(userRef);
        if (cachedSnap.exists()) {
          const cachedData = cachedSnap.data() as Record<string, unknown>;
          if (normalizeStatus(cachedData.status) === 'active') {
            snap = cachedSnap;
          }
        }
      } catch {
        // Cache belum tersedia di perangkat; lanjutkan baca dari server Firestore.
      }
    }
    if (!snap) {
      snap = await getDoc(userRef);
    }
    if (snap.exists()) {
      const existing = snap.data() as Record<string, unknown>;
      const role = normalizeRole(existing.role);
      const status = normalizeStatus(existing.status);
      const rawExistingPhone =
        typeof existing.phoneNumber === 'string' && existing.phoneNumber.trim()
          ? existing.phoneNumber.trim()
          : registrationData?.phoneNumber ?? '';
      const normalizedExistingPhone = rawExistingPhone
        ? (normalizePhoneNumber(rawExistingPhone) || rawExistingPhone).slice(0, 24)
        : '';
      const phoneNormalizedToSave = normalizedExistingPhone
        ? normalizePhoneNumber(normalizedExistingPhone).slice(0, 24)
        : '';

      if (status !== 'active') {
        await updateDoc(userRef, {
          ...(phoneNormalizedToSave && !existing.phoneNormalized
            ? { phoneNormalized: phoneNormalizedToSave }
            : {}),
          online: true,
          lastSeen: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return mapSnapshotToUserProfile(user.uid, existing, user);
      }

      const resolvedName =
        typeof existing.displayName === 'string' && existing.displayName.trim()
          ? existing.displayName.trim().slice(0, 80)
          : base.profile.displayName;
      const resolvedBio =
        typeof existing.bio === 'string'
          ? sanitizeContactSubtitle(existing.bio)?.slice(0, 160) ?? ''
          : base.profile.bio;
      const resolvedColor =
        typeof existing.avatarColor === 'string' && existing.avatarColor.trim()
          ? existing.avatarColor
          : base.profile.avatarColor;
      const resolvedPhotoUrl = (
        user.photoURL ??
        (typeof existing.photoURL === 'string' ? existing.photoURL : '')
      ).slice(0, 500);

      await updateDoc(userRef, {
        displayName: resolvedName,
        email: resolvedEmail || (typeof existing.email === 'string' ? existing.email : ''),
        ...(normalizedExistingPhone ? { phoneNumber: normalizedExistingPhone } : {}),
        ...(phoneNormalizedToSave ? { phoneNormalized: phoneNormalizedToSave } : {}),
        photoURL: resolvedPhotoUrl,
        bio: resolvedBio,
        avatarColor: resolvedColor,
        authProvider: 'email',
        online: true,
        lastSeen: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      return {
        ...base.profile,
        displayName: resolvedName,
        bio: resolvedBio,
        phoneNumber: normalizedExistingPhone || undefined,
        ...(phoneNormalizedToSave ? { phoneNormalized: phoneNormalizedToSave } : {}),
        email: resolvedEmail || undefined,
        photoURL: resolvedPhotoUrl || undefined,
        avatarColor: resolvedColor,
        role,
        status,
        createdAt: toIsoString(existing.createdAt) ?? base.profile.createdAt,
      };
    }

    const rawPhoneToSave = registrationData?.phoneNumber?.trim() || '+6200000000';
    const phoneToSave = (normalizePhoneNumber(rawPhoneToSave) || rawPhoneToSave).slice(0, 24);
    const phoneNormalized = normalizePhoneNumber(phoneToSave).slice(0, 24);
    await setDoc(userRef, {
      uid: user.uid,
      displayName: base.profile.displayName,
      email: resolvedEmail,
      phoneNumber: phoneToSave,
      ...(phoneNormalized ? { phoneNormalized } : {}),
      photoURL: (user.photoURL ?? '').slice(0, 500),
      bio: base.profile.bio,
      avatarColor: base.profile.avatarColor,
      authProvider: 'email',
      role: 'member',
      status: 'pending',
      online: true,
      lastSeen: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      ...base.profile,
      phoneNumber: phoneToSave,
      ...(phoneNormalized ? { phoneNormalized } : {}),
      email: resolvedEmail || undefined,
      role: 'member',
      status: 'pending',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export class AuthService {
  private activeRegistrationPromise: Promise<AuthResult> | null = null;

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

      if (this.activeRegistrationPromise) {
        void this.activeRegistrationPromise
          .then((result) => {
            onChange(result);
          })
          .catch(() => {
            // Error registrasi ditangani di layar pendaftaran.
          });
        return;
      }

      const initial = deriveProfileFromFirebaseUser(user);
      void syncUserDocumentToFirestore(user)
        .then((syncedProfile) => {
          onChange({
            session: initial.session,
            profile: syncedProfile,
          });
        })
        .catch(() => {
          onChange(initial);
        });
    });
  }

  subscribeOwnUserProfile(
    uid: string,
    onProfile: (profile: UserProfile) => void,
    onError?: (err: Error) => void
  ): Unsubscribe {
    if (!isFirebaseConfigured || !db) {
      return () => {};
    }
    const path = `users/${uid}`;
    return onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (!snap.exists()) return;
        onProfile(
          mapSnapshotToUserProfile(
            uid,
            snap.data() as Record<string, unknown>,
            auth?.currentUser ?? null
          )
        );
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.GET, path);
        } catch (wrapped) {
          onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );
  }

  async refreshOwnUserProfile(uid: string): Promise<UserProfile | null> {
    if (!isFirebaseConfigured || !db) return null;
    const path = `users/${uid}`;
    try {
      const snap = await getDoc(doc(db, 'users', uid));
      if (!snap.exists()) return null;
      return mapSnapshotToUserProfile(
        uid,
        snap.data() as Record<string, unknown>,
        auth?.currentUser ?? null
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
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

  async registerWithEmail(payload: RegisterEmailPayload): Promise<AuthResult> {
    const { auth: fbAuth } = requireFirebaseServices();
    const cleanedName = payload.displayName.trim().slice(0, 80);
    const cleanedEmail = payload.email.trim().toLowerCase();
    const rawPhone = payload.phoneNumber.trim().slice(0, 24);
    const normalizedPhone = normalizePhoneNumber(rawPhone).slice(0, 24);
    const cleanedPhone = normalizedPhone || rawPhone;

    const isEn = getStoredUiLanguage() === 'en';
    if (cleanedName.length < 2) {
      throw new Error(
        isEn ? 'Full name must be at least 2 characters.' : 'Nama lengkap minimal 2 karakter.'
      );
    }
    if (cleanedPhone.length < 8) {
      throw new Error(
        isEn
          ? 'Please enter a valid phone / WhatsApp number.'
          : 'Nomor telepon / WhatsApp wajib diisi dengan format yang valid.'
      );
    }

    const appConfig = await getAppConfigOnce();
    if (!appConfig.allowRegistration) {
      throw new Error(
        isEn
          ? 'New member registration is temporarily paused by the administrator.'
          : 'Pendaftaran anggota baru sedang ditutup sementara oleh pengelola.'
      );
    }

    const task = (async (): Promise<AuthResult> => {
      try {
        const cred = await createUserWithEmailAndPassword(
          fbAuth,
          cleanedEmail,
          payload.password
        );
        await updateProfile(cred.user, { displayName: cleanedName });
        const profile = await syncUserDocumentToFirestore(cred.user, {
          displayName: cleanedName,
          phoneNumber: cleanedPhone,
        });
        const base = deriveProfileFromFirebaseUser(cred.user, profile);
        return { session: base.session, profile };
      } catch (error) {
        throw new Error(mapFirebaseAuthError(error));
      }
    })();

    this.activeRegistrationPromise = task;
    try {
      return await task;
    } finally {
      if (this.activeRegistrationPromise === task) {
        this.activeRegistrationPromise = null;
      }
    }
  }

  signInLocalPreview(
    displayName: string,
    identityLabel?: string,
    overrides?: { role?: UserRole; status?: UserAccountStatus; phoneNumber?: string }
  ): AuthResult {
    const cleanedName = displayName.trim().slice(0, 80) || 'Pengguna Pratinjau';
    const uid = `usr_local_${cleanedName.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12) || 'sk'}`;
    const value = identityLabel?.trim() || `${uid}@smessaging.app`;
    const rawPhone = overrides?.phoneNumber ?? '+6280000000000';
    const normalizedPhone = (normalizePhoneNumber(rawPhone) || rawPhone).slice(0, 24);

    return {
      session: {
        token: `sk_sim_${Date.now()}`,
        userId: uid,
        identityMethod: 'email',
        identityValue: value,
        issuedAt: Date.now(),
        expiresAt: Date.now() + 7 * 86_400_000,
        mode: 'simulasi_lokal',
      },
      profile: {
        id: uid,
        displayName: cleanedName,
        bio: 'Anggota SMessaging',
        email: value.includes('@') ? value : undefined,
        phoneNumber: normalizedPhone,
        phoneNormalized: normalizedPhone,
        avatarColor: pickAvatarColor(uid),
        role: overrides?.role ?? 'member',
        status: overrides?.status ?? 'active',
        isOnline: true,
        lastSeenAt: new Date().toISOString(),
        authProvider: 'email',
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
