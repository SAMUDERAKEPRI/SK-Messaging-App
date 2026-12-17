import { Capacitor } from '@capacitor/core';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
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
  getDocFromCache,
  onSnapshot,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { getCountryDisplayName } from '../data/countryCodes';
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
import { isValidNormalizedPhone, normalizePhoneNumber } from '../utils/phoneUtils';
import {
  deriveDisplayNameFromIdentity,
  detectCountryCodeForPhoneInput,
  pickAvatarColor,
  sanitizeContactSubtitle,
} from '../utils/validation';
import { getAppConfigOnce } from './adminService';
import { ensureDeviceE2eeKeyPair, isValidE2eePublicKey } from './e2eeService';

export interface AuthResult {
  session: AuthSession;
  profile: UserProfile;
}

export interface RegisterEmailPayload {
  displayName: string;
  email: string;
  phoneNumber: string;
  countryCode?: string;
  countryName?: string;
  password: string;
}

export interface CompletePhonePayload {
  phoneNumber: string;
  countryCode?: string;
  countryName?: string;
}

export interface UpdateProfilePayload {
  displayName: string;
  bio: string;
  phoneNumber?: string;
  countryCode?: string;
  countryName?: string;
  photoURL?: string;
}

function normalizeRole(value: unknown): UserRole {
  return value === 'admin' ? 'admin' : 'member';
}

function normalizeStatus(value: unknown): UserAccountStatus {
  if (value === 'active' || value === 'suspended') return value;
  return 'pending';
}

function normalizeProvider(value: unknown, user?: User | null): 'email' | 'google' | 'anonymous' {
  if (value === 'google' || value === 'anonymous' || value === 'email') {
    return value;
  }
  const hasGoogle = user?.providerData?.some((p) => p?.providerId === 'google.com');
  if (hasGoogle) return 'google';
  if (user?.isAnonymous) return 'anonymous';
  return 'email';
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

export async function syncUserDirectoryRecord(params: {
  uid: string;
  displayName: string;
  email?: string;
  username?: string;
  phoneNumber?: string;
  phoneNormalized?: string;
  photoURL?: string;
  bio?: string;
  avatarColor?: string;
  e2eePublicKey?: string;
  role: UserRole;
  status: UserAccountStatus;
  online: boolean;
}): Promise<void> {
  if (!isFirebaseConfigured || !db || !params.uid) return;
  const cleanName = (params.displayName || '').trim().slice(0, 80) || 'Anggota SMessaging';
  const cleanEmail = (params.email || '').trim().toLowerCase().slice(0, 160);
  const derivedUsername = (
    params.username?.trim() ||
    (cleanEmail.includes('@') ? cleanEmail.split('@')[0] : '')
  )
    .toLowerCase()
    .slice(0, 80);
  const normalizedPhone = params.phoneNormalized
    ? normalizePhoneNumber(params.phoneNormalized).slice(0, 24)
    : params.phoneNumber
      ? normalizePhoneNumber(params.phoneNumber).slice(0, 24)
      : '';
  const cleanPhone = (normalizedPhone || params.phoneNumber || '').trim().slice(0, 24);
  const cleanE2eePublicKey = isValidE2eePublicKey(params.e2eePublicKey)
    ? params.e2eePublicKey.trim()
    : undefined;

  try {
    await setDoc(
      doc(db, 'user_directory', params.uid),
      {
        uid: params.uid,
        displayName: cleanName.length >= 2 ? cleanName : 'SMessaging',
        ...(derivedUsername ? { username: derivedUsername } : {}),
        ...(cleanEmail ? { email: cleanEmail } : {}),
        ...(cleanPhone && cleanPhone !== '+6200000000' ? { phoneNumber: cleanPhone } : {}),
        ...(normalizedPhone && normalizedPhone !== '+6200000000'
          ? { phoneNormalized: normalizedPhone }
          : {}),
        photoURL: (params.photoURL || '').slice(0, 65000),
        bio: (params.bio || '').slice(0, 160),
        avatarColor: (params.avatarColor || pickAvatarColor(params.uid)).slice(0, 64),
        ...(cleanE2eePublicKey ? { e2eePublicKey: cleanE2eePublicKey } : {}),
        role: params.role,
        status: params.status,
        online: Boolean(params.online),
        lastSeen: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch {
    // Abaikan jika sinkronisasi indeks direktori ringan sementara gagal offline.
  }
}

export function deriveProfileFromFirebaseUser(
  user: User,
  overrides?: Partial<
    Pick<
      UserProfile,
      | 'displayName'
      | 'bio'
      | 'avatarColor'
      | 'photoURL'
      | 'phoneNumber'
      | 'role'
      | 'status'
      | 'authProvider'
      | 'emailVerified'
      | 'countryCode'
      | 'countryName'
      | 'e2eePublicKey'
    >
  >
): AuthResult {
  const provider = normalizeProvider(overrides?.authProvider, user);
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

  const detectedCountryCode =
    overrides?.countryCode?.trim() ||
    (normalizedPhone ? detectCountryCodeForPhoneInput('+62', normalizedPhone) : undefined);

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
    status: overrides?.status ?? 'active',
    isOnline: true,
    lastSeenAt: new Date().toISOString(),
    authProvider: provider,
    emailVerified:
      overrides?.emailVerified !== undefined
        ? overrides.emailVerified
        : Boolean(user.emailVerified || provider === 'google'),
    ...(overrides?.e2eePublicKey && isValidE2eePublicKey(overrides.e2eePublicKey)
      ? { e2eePublicKey: overrides.e2eePublicKey }
      : {}),
    ...(detectedCountryCode ? { countryCode: detectedCountryCode } : {}),
    ...(overrides?.countryName
      ? { countryName: overrides.countryName }
      : detectedCountryCode
        ? {
            countryName: getCountryDisplayName(
              detectedCountryCode,
              getStoredUiLanguage()
            ),
          }
        : {}),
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

export function isNativeCapacitorRuntime(isNativeOverride?: boolean): boolean {
  if (typeof isNativeOverride === 'boolean') return isNativeOverride;
  try {
    if (Capacitor.isNativePlatform()) return true;
  } catch {
    // Abaikan jika tidak berjalan di lingkungan Capacitor.
  }
  if (
    typeof window !== 'undefined' &&
    typeof (window as Window & { SKAndroidAudio?: unknown }).SKAndroidAudio !== 'undefined'
  ) {
    return true;
  }
  return false;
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
  const rawMessage =
    error instanceof Error
      ? error.message
      : typeof error === 'object' && error !== null && 'message' in error
        ? String((error as { message?: unknown }).message)
        : '';

  if (
    code === 'auth/missing-initial-state' ||
    rawMessage.toLowerCase().includes('missing initial state')
  ) {
    return isEn
      ? 'Google sign-in state could not be verified by this browser/WebView. Please enable popups & site storage or sign in directly using Email & Password.'
      : 'Status sesi login Google tidak dapat diverifikasi oleh peramban/WebView ini. Izinkan popup & penyimpanan situs, atau masuk langsung dengan Email & Kata Sandi.';
  }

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
        ? 'Too many attempts. Please wait a moment before trying again.'
        : 'Terlalu banyak percobaan. Silakan tunggu beberapa saat sebelum mencoba lagi.';
    case 'auth/operation-not-allowed':
      return isEn
        ? 'This sign-in method is not yet enabled in Firebase Console (Authentication -> Sign-in method).'
        : 'Metode autentikasi ini belum diaktifkan di Firebase Console (Authentication -> Sign-in method).';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return isEn
        ? 'Google sign-in popup was closed before completion.'
        : 'Jendela masuk Google ditutup sebelum selesai.';
    case 'auth/popup-blocked':
      return isEn
        ? 'Google sign-in popup was blocked by your browser. Allow popups for this site or sign in using Email & Password.'
        : 'Popup masuk Google diblokir oleh peramban. Izinkan popup untuk situs ini atau masuk menggunakan Email & Kata Sandi.';
    case 'auth/web-storage-unsupported':
    case 'auth/operation-not-supported-in-this-environment':
      return isEn
        ? 'Browser storage or popup authentication is restricted in this environment. Please sign in using Email & Password.'
        : 'Penyimpanan peramban atau autentikasi popup dibatasi di lingkungan ini. Silakan masuk menggunakan Email & Kata Sandi.';
    case 'auth/unauthorized-domain':
      return isEn
        ? 'This domain is not authorized for Google Sign-In. Please sign in using Email & Password.'
        : 'Domain ini tidak terdaftar untuk login Google. Silakan masuk menggunakan Email & Kata Sandi.';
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
  const provider = normalizeProvider(data.authProvider, fallbackUser);
  const rawPhone =
    typeof data.phoneNumber === 'string' &&
    data.phoneNumber.trim() &&
    data.phoneNumber.trim() !== '+6200000000'
      ? data.phoneNumber.trim()
      : undefined;
  const rawPhoneNormalized =
    typeof data.phoneNormalized === 'string' &&
    data.phoneNormalized.trim() &&
    data.phoneNormalized.trim() !== '+6200000000'
      ? normalizePhoneNumber(data.phoneNormalized).slice(0, 24)
      : rawPhone
        ? normalizePhoneNumber(rawPhone).slice(0, 24)
        : '';

  const emailVerified =
    typeof data.emailVerified === 'boolean'
      ? data.emailVerified || Boolean(fallbackUser?.emailVerified)
      : fallbackUser
        ? Boolean(fallbackUser.emailVerified || provider === 'google')
        : true; // Backward compatibility for legacy active accounts

  const countryCode =
    typeof data.countryCode === 'string' && data.countryCode.trim()
      ? data.countryCode.trim()
      : undefined;
  const countryName =
    typeof data.countryName === 'string' && data.countryName.trim()
      ? data.countryName.trim()
      : undefined;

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
    authProvider: provider,
    emailVerified,
    ...(countryCode ? { countryCode } : {}),
    ...(countryName ? { countryName } : {}),
    ...(isValidE2eePublicKey(data.e2eePublicKey)
      ? { e2eePublicKey: data.e2eePublicKey }
      : {}),
    createdAt:
      toIsoString(data.createdAt) ??
      fallbackUser?.metadata?.creationTime ??
      new Date().toISOString(),
  };
}

async function syncUserDocumentToFirestore(
  user: User,
  registrationData?: {
    displayName?: string;
    phoneNumber?: string;
    countryCode?: string;
    countryName?: string;
    authProvider?: 'email' | 'google';
  }
): Promise<UserProfile> {
  const base = deriveProfileFromFirebaseUser(user, {
    displayName: registrationData?.displayName,
    phoneNumber: registrationData?.phoneNumber,
    countryCode: registrationData?.countryCode,
    countryName: registrationData?.countryName,
    authProvider: registrationData?.authProvider,
  });

  if (!db) return base.profile;

  const userRef = doc(db, 'users', user.uid);
  const userPath = `users/${user.uid}`;
  const resolvedEmail = (user.email ?? '').trim().toLowerCase().slice(0, 160);
  const provider = normalizeProvider(registrationData?.authProvider, user);
  const resolvedEmailVerified = Boolean(user.emailVerified || provider === 'google');
  const deviceKey = await ensureDeviceE2eeKeyPair(user.uid);
  const devicePublicKey = deviceKey?.publicKey;

  try {
    let snap = null;
    try {
      snap = await getDoc(userRef);
    } catch (readError) {
      try {
        snap = await getDocFromCache(userRef);
      } catch {
        throw readError;
      }
    }

    if (snap.exists()) {
      const existing = snap.data() as Record<string, unknown>;
      const role = normalizeRole(existing.role);
      const currentStatus = normalizeStatus(existing.status);
      const existingProvider = normalizeProvider(existing.authProvider, user);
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

      const existingE2eePublicKey = isValidE2eePublicKey(existing.e2eePublicKey)
        ? existing.e2eePublicKey
        : undefined;
      const resolvedE2eePublicKey = devicePublicKey ?? existingE2eePublicKey;

      if (currentStatus !== 'active') {
        let nextStatus: UserAccountStatus = currentStatus;
        if (currentStatus === 'pending' && resolvedEmailVerified) {
          const appConfig = await getAppConfigOnce();
          if (appConfig.registrationMode === 'auto_after_email_verification') {
            nextStatus = 'active';
          }
        }
        const shouldSyncEmailVerified =
          resolvedEmailVerified && existing.emailVerified !== true;
        await updateDoc(userRef, {
          ...(nextStatus !== currentStatus ? { status: nextStatus } : {}),
          ...(phoneNormalizedToSave && !existing.phoneNormalized
            ? { phoneNormalized: phoneNormalizedToSave }
            : {}),
          ...(shouldSyncEmailVerified ? { emailVerified: true } : {}),
          ...(resolvedE2eePublicKey && resolvedE2eePublicKey !== existingE2eePublicKey
            ? { e2eePublicKey: resolvedE2eePublicKey }
            : {}),
          online: true,
          lastSeen: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        const merged = {
          ...existing,
          ...(nextStatus !== currentStatus ? { status: nextStatus } : {}),
          ...(shouldSyncEmailVerified ? { emailVerified: true } : {}),
          ...(resolvedE2eePublicKey ? { e2eePublicKey: resolvedE2eePublicKey } : {}),
        };
        const mappedProfile = mapSnapshotToUserProfile(user.uid, merged, user);
        if (nextStatus === 'active') {
          await syncUserDirectoryRecord({
            uid: user.uid,
            displayName: mappedProfile.displayName,
            email: mappedProfile.email,
            phoneNumber: mappedProfile.phoneNumber,
            phoneNormalized: mappedProfile.phoneNormalized,
            photoURL: mappedProfile.photoURL,
            bio: mappedProfile.bio,
            avatarColor: mappedProfile.avatarColor,
            ...(mappedProfile.e2eePublicKey
              ? { e2eePublicKey: mappedProfile.e2eePublicKey }
              : {}),
            role: mappedProfile.role,
            status: 'active',
            online: true,
          });
        }
        return mappedProfile;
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
      const hasExistingPhotoField =
        'photoURL' in existing && typeof existing.photoURL === 'string';
      const resolvedPhotoUrl = (
        hasExistingPhotoField
          ? (existing.photoURL as string)
          : (user.photoURL ?? '')
      ).slice(0, 65000);
      const resolvedCountryCode =
        typeof existing.countryCode === 'string' && existing.countryCode.trim()
          ? existing.countryCode.trim().slice(0, 8)
          : base.profile.countryCode?.slice(0, 8);
      const resolvedCountryName =
        typeof existing.countryName === 'string' && existing.countryName.trim()
          ? existing.countryName.trim().slice(0, 80)
          : base.profile.countryName?.slice(0, 80);
      const persistedEmail =
        typeof existing.email === 'string' && existing.email.trim()
          ? existing.email.trim()
          : resolvedEmail;

      await updateDoc(userRef, {
        displayName: resolvedName,
        ...(normalizedExistingPhone ? { phoneNumber: normalizedExistingPhone } : {}),
        ...(phoneNormalizedToSave ? { phoneNormalized: phoneNormalizedToSave } : {}),
        photoURL: resolvedPhotoUrl,
        bio: resolvedBio,
        avatarColor: resolvedColor,
        authProvider: existingProvider,
        ...(resolvedEmailVerified ? { emailVerified: true } : {}),
        ...(resolvedCountryCode ? { countryCode: resolvedCountryCode } : {}),
        ...(resolvedCountryName ? { countryName: resolvedCountryName } : {}),
        ...(resolvedE2eePublicKey ? { e2eePublicKey: resolvedE2eePublicKey } : {}),
        online: true,
        lastSeen: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await syncUserDirectoryRecord({
        uid: user.uid,
        displayName: resolvedName,
        email: persistedEmail,
        phoneNumber: normalizedExistingPhone,
        phoneNormalized: phoneNormalizedToSave,
        photoURL: resolvedPhotoUrl,
        bio: resolvedBio,
        avatarColor: resolvedColor,
        ...(resolvedE2eePublicKey ? { e2eePublicKey: resolvedE2eePublicKey } : {}),
        role,
        status: currentStatus,
        online: true,
      });

      return {
        ...base.profile,
        displayName: resolvedName,
        bio: resolvedBio,
        phoneNumber:
          normalizedExistingPhone && normalizedExistingPhone !== '+6200000000'
            ? normalizedExistingPhone
            : undefined,
        ...(phoneNormalizedToSave && phoneNormalizedToSave !== '+6200000000'
          ? { phoneNormalized: phoneNormalizedToSave }
          : {}),
        email: persistedEmail || undefined,
        photoURL: resolvedPhotoUrl || undefined,
        avatarColor: resolvedColor,
        authProvider: existingProvider,
        emailVerified: resolvedEmailVerified || existing.emailVerified === true,
        ...(resolvedCountryCode ? { countryCode: resolvedCountryCode } : {}),
        ...(resolvedCountryName ? { countryName: resolvedCountryName } : {}),
        ...(resolvedE2eePublicKey ? { e2eePublicKey: resolvedE2eePublicKey } : {}),
        role,
        status: currentStatus,
        createdAt: toIsoString(existing.createdAt) ?? base.profile.createdAt,
      };
    }

    const rawPhoneToSave = registrationData?.phoneNumber?.trim() || '';
    const phoneToSave = rawPhoneToSave
      ? (normalizePhoneNumber(rawPhoneToSave) || rawPhoneToSave).slice(0, 24)
      : '';
    const phoneNormalized = phoneToSave
      ? normalizePhoneNumber(phoneToSave).slice(0, 24)
      : '';
    const resolvedCountryCode =
      registrationData?.countryCode?.trim().slice(0, 8) ||
      (phoneToSave ? detectCountryCodeForPhoneInput('+62', phoneToSave) : undefined);
    const resolvedCountryName =
      registrationData?.countryName?.trim().slice(0, 80) ||
      (resolvedCountryCode
        ? getCountryDisplayName(resolvedCountryCode, getStoredUiLanguage())
        : undefined);

    const initialStatus: UserAccountStatus =
      provider === 'google' || resolvedEmailVerified ? 'active' : 'pending';

    await setDoc(userRef, {
      uid: user.uid,
      displayName: base.profile.displayName,
      email: resolvedEmail,
      phoneNumber: phoneToSave,
      ...(phoneNormalized ? { phoneNormalized } : {}),
      photoURL: (user.photoURL ?? '').slice(0, 65000),
      bio: base.profile.bio,
      avatarColor: base.profile.avatarColor,
      authProvider: provider,
      emailVerified: resolvedEmailVerified,
      ...(resolvedCountryCode ? { countryCode: resolvedCountryCode } : {}),
      ...(resolvedCountryName ? { countryName: resolvedCountryName } : {}),
      ...(devicePublicKey ? { e2eePublicKey: devicePublicKey } : {}),
      role: 'member',
      status: initialStatus,
      online: true,
      lastSeen: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (initialStatus === 'active') {
      await syncUserDirectoryRecord({
        uid: user.uid,
        displayName: base.profile.displayName,
        email: resolvedEmail,
        phoneNumber: phoneToSave,
        phoneNormalized,
        photoURL: (user.photoURL ?? '').slice(0, 65000),
        bio: base.profile.bio,
        avatarColor: base.profile.avatarColor,
        ...(devicePublicKey ? { e2eePublicKey: devicePublicKey } : {}),
        role: 'member',
        status: 'active',
        online: true,
      });
    }

    return {
      ...base.profile,
      phoneNumber: phoneToSave || undefined,
      ...(phoneNormalized ? { phoneNormalized } : {}),
      email: resolvedEmail || undefined,
      authProvider: provider,
      emailVerified: resolvedEmailVerified,
      ...(resolvedCountryCode ? { countryCode: resolvedCountryCode } : {}),
      ...(resolvedCountryName ? { countryName: resolvedCountryName } : {}),
      ...(devicePublicKey ? { e2eePublicKey: devicePublicKey } : {}),
      role: 'member',
      status: initialStatus,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

async function ensureFreshVerifiedIdToken(user: User): Promise<void> {
  if (!user.emailVerified) return;
  try {
    const tokenResult = await user.getIdTokenResult();
    if (tokenResult.claims?.email_verified !== true) {
      await user.getIdToken(true);
    }
  } catch {
    // Abaikan jika refresh token sementara gagal saat offline.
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
      void ensureFreshVerifiedIdToken(user)
        .then(() => syncUserDocumentToFirestore(user))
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
      const currentUser = auth?.currentUser;
      if (currentUser && currentUser.uid === uid) {
        try {
          await currentUser.reload();
        } catch {
          // Lanjutkan pembacaan Firestore walaupun reload jaringan Auth gagal sementara.
        }
      }
      const snap = await getDoc(doc(db, 'users', uid));
      if (!snap.exists()) return null;
      const mapped = mapSnapshotToUserProfile(
        uid,
        snap.data() as Record<string, unknown>,
        auth?.currentUser ?? null
      );

      if (
        mapped.status === 'pending' &&
        (auth?.currentUser?.emailVerified || mapped.authProvider === 'google') &&
        isValidNormalizedPhone(mapped.phoneNumber)
      ) {
        const appConfig = await getAppConfigOnce();
        if (appConfig.registrationMode === 'auto_after_email_verification') {
          await updateDoc(doc(db, 'users', uid), {
            emailVerified: true,
            status: 'active',
            online: true,
            lastSeen: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          return {
            ...mapped,
            emailVerified: true,
            status: 'active',
          };
        }
      }

      return mapped;
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    }
  }

  async signInWithEmail(email: string, password: string): Promise<AuthResult> {
    const { auth: fbAuth } = requireFirebaseServices();
    try {
      const cred = await signInWithEmailAndPassword(fbAuth, email.trim(), password);
      await ensureFreshVerifiedIdToken(cred.user);
      const profile = await syncUserDocumentToFirestore(cred.user);
      const base = deriveProfileFromFirebaseUser(cred.user, profile);
      return { session: base.session, profile };
    } catch (error) {
      throw new Error(mapFirebaseAuthError(error));
    }
  }

  async signInWithGoogle(options?: { isNative?: boolean }): Promise<AuthResult> {
    const isEn = getStoredUiLanguage() === 'en';
    if (isNativeCapacitorRuntime(options?.isNative)) {
      throw new Error(
        isEn
          ? 'Google browser OAuth is disabled inside the Android app to avoid missing session state. Please sign in directly using Email & Password (if you signed up with Google on Web, tap "Forgot password?" to set a password).'
          : 'Login Google berbasis browser dinonaktifkan di dalam aplikasi Android agar tidak terjadi kendala sesi WebView. Silakan masuk langsung dengan Email & Kata Sandi (jika akun dibuat lewat Google di Web, gunakan "Lupa kata sandi?" untuk membuat kata sandi).'
      );
    }

    const { auth: fbAuth, db: fbDb } = requireFirebaseServices();
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });

    const task = (async (): Promise<AuthResult> => {
      try {
        const cred = await signInWithPopup(fbAuth, provider);
        await ensureFreshVerifiedIdToken(cred.user);
        const existingSnap = await getDoc(doc(fbDb, 'users', cred.user.uid));
        if (!existingSnap.exists()) {
          const appConfig = await getAppConfigOnce();
          if (
            !appConfig.allowRegistration ||
            appConfig.registrationMode === 'closed'
          ) {
            await signOut(fbAuth).catch(() => {});
            throw new Error(
              isEn
                ? 'New member registration is temporarily closed by the administrator.'
                : 'Pendaftaran anggota baru sedang ditutup sementara oleh pengelola.'
            );
          }
        }
        const profile = await syncUserDocumentToFirestore(cred.user, {
          authProvider: 'google',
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

  async registerWithEmail(payload: RegisterEmailPayload): Promise<AuthResult> {
    const { auth: fbAuth } = requireFirebaseServices();
    const cleanedName = payload.displayName.trim().slice(0, 80);
    const cleanedEmail = payload.email.trim().toLowerCase();
    const rawPhone = payload.phoneNumber.trim().slice(0, 24);
    const normalizedPhone = normalizePhoneNumber(
      rawPhone,
      payload.countryCode || '+62'
    ).slice(0, 24);
    const cleanedPhone = normalizedPhone || rawPhone;

    const isEn = getStoredUiLanguage() === 'en';
    if (cleanedName.length < 2) {
      throw new Error(
        isEn ? 'Full name must be at least 2 characters.' : 'Nama lengkap minimal 2 karakter.'
      );
    }
    if (!isValidNormalizedPhone(cleanedPhone)) {
      throw new Error(
        isEn
          ? 'Please enter a valid international phone number (E.164).'
          : 'Nomor telepon internasional wajib diisi dengan format yang valid.'
      );
    }

    const appConfig = await getAppConfigOnce();
    if (!appConfig.allowRegistration || appConfig.registrationMode === 'closed') {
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
        try {
          await sendEmailVerification(cred.user);
        } catch {
          // Pengguna tetap dapat mengirim ulang email verifikasi dari layar verifikasi.
        }
        const profile = await syncUserDocumentToFirestore(cred.user, {
          displayName: cleanedName,
          phoneNumber: cleanedPhone,
          countryCode: payload.countryCode,
          countryName: payload.countryName,
          authProvider: 'email',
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

  async sendPasswordReset(email: string): Promise<void> {
    const { auth: fbAuth } = requireFirebaseServices();
    const cleanedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanedEmail)) {
      throw new Error(
        getStoredUiLanguage() === 'en'
          ? 'Please enter a valid email address first.'
          : 'Masukkan alamat email yang valid terlebih dahulu.'
      );
    }
    try {
      await sendPasswordResetEmail(fbAuth, cleanedEmail);
    } catch (error) {
      throw new Error(mapFirebaseAuthError(error));
    }
  }

  async resendVerificationEmail(): Promise<void> {
    const { auth: fbAuth } = requireFirebaseServices();
    const user = fbAuth.currentUser;
    if (!user) {
      throw new Error('No active authenticated user.');
    }
    try {
      await sendEmailVerification(user);
    } catch (error) {
      throw new Error(mapFirebaseAuthError(error));
    }
  }

  async checkEmailVerificationAndSync(uid: string): Promise<{
    verified: boolean;
    profile: UserProfile | null;
  }> {
    const { auth: fbAuth, db: fbDb } = requireFirebaseServices();
    const user = fbAuth.currentUser;
    if (!user || user.uid !== uid) {
      const profile = await this.refreshOwnUserProfile(uid);
      return {
        verified: Boolean(profile?.emailVerified),
        profile,
      };
    }

    await user.reload();
    const isVerified = Boolean(user.emailVerified);
    if (!isVerified) {
      const profile = await this.refreshOwnUserProfile(uid);
      return { verified: false, profile };
    }

    try {
      await user.getIdToken(true);
    } catch {
      // Lanjutkan sinkronisasi Firestore; token akan diperbarui otomatis oleh SDK.
    }

    const path = `users/${uid}`;
    try {
      const snap = await getDoc(doc(fbDb, 'users', uid));
      if (!snap.exists()) {
        const synced = await syncUserDocumentToFirestore(user);
        return { verified: true, profile: synced };
      }

      const existing = snap.data() as Record<string, unknown>;
      const currentStatus = normalizeStatus(existing.status);
      const existingPhone =
        typeof existing.phoneNumber === 'string' ? existing.phoneNumber : '';
      const appConfig = await getAppConfigOnce();
      const canAutoActivate =
        currentStatus === 'pending' &&
        appConfig.registrationMode === 'auto_after_email_verification' &&
        isValidNormalizedPhone(existingPhone);

      await updateDoc(doc(fbDb, 'users', uid), {
        emailVerified: true,
        ...(canAutoActivate ? { status: 'active' } : {}),
        online: true,
        lastSeen: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const updatedProfile = mapSnapshotToUserProfile(
        uid,
        {
          ...existing,
          emailVerified: true,
          ...(canAutoActivate ? { status: 'active' } : {}),
        },
        user
      );
      await syncUserDirectoryRecord({
        uid,
        displayName: updatedProfile.displayName,
        email: updatedProfile.email,
        phoneNumber: updatedProfile.phoneNumber,
        phoneNormalized: updatedProfile.phoneNormalized,
        photoURL: updatedProfile.photoURL,
        bio: updatedProfile.bio,
        avatarColor: updatedProfile.avatarColor,
        ...(updatedProfile.e2eePublicKey ? { e2eePublicKey: updatedProfile.e2eePublicKey } : {}),
        role: updatedProfile.role,
        status: updatedProfile.status,
        online: true,
      });
      return { verified: true, profile: updatedProfile };
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }

  async completePendingPhoneProfile(
    uid: string,
    payload: CompletePhonePayload
  ): Promise<UserProfile> {
    const { auth: fbAuth, db: fbDb } = requireFirebaseServices();
    const isEn = getStoredUiLanguage() === 'en';
    const normalizedPhone = normalizePhoneNumber(
      payload.phoneNumber,
      payload.countryCode || '+62'
    ).slice(0, 24);
    if (!isValidNormalizedPhone(normalizedPhone)) {
      throw new Error(
        isEn
          ? 'Please enter a valid international phone number (7–15 digits).'
          : 'Masukkan nomor telepon internasional yang valid (7–15 digit).'
      );
    }

    const resolvedCountryCode =
      payload.countryCode?.trim().slice(0, 8) ||
      detectCountryCodeForPhoneInput('+62', normalizedPhone);
    const resolvedCountryName =
      payload.countryName?.trim().slice(0, 80) ||
      getCountryDisplayName(resolvedCountryCode, getStoredUiLanguage()) ||
      resolvedCountryCode;

    const path = `users/${uid}`;
    try {
      const snap = await getDoc(doc(fbDb, 'users', uid));
      const existing = snap.exists() ? (snap.data() as Record<string, unknown>) : {};
      const currentStatus = normalizeStatus(existing.status);
      const user = fbAuth.currentUser;
      const isEmailVerified = Boolean(
        user?.emailVerified ||
          existing.emailVerified === true ||
          normalizeProvider(existing.authProvider, user) === 'google'
      );

      const appConfig = await getAppConfigOnce();
      const canAutoActivate =
        currentStatus === 'pending' &&
        appConfig.registrationMode === 'auto_after_email_verification' &&
        isEmailVerified;

      await updateDoc(doc(fbDb, 'users', uid), {
        phoneNumber: normalizedPhone,
        phoneNormalized: normalizedPhone,
        countryCode: resolvedCountryCode,
        countryName: resolvedCountryName,
        ...(isEmailVerified ? { emailVerified: true } : {}),
        ...(canAutoActivate ? { status: 'active' } : {}),
        online: true,
        lastSeen: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const mappedCompleted = mapSnapshotToUserProfile(
        uid,
        {
          ...existing,
          phoneNumber: normalizedPhone,
          phoneNormalized: normalizedPhone,
          countryCode: resolvedCountryCode,
          countryName: resolvedCountryName,
          emailVerified: isEmailVerified,
          ...(canAutoActivate ? { status: 'active' } : {}),
        },
        user
      );
      await syncUserDirectoryRecord({
        uid,
        displayName: mappedCompleted.displayName,
        email: mappedCompleted.email,
        phoneNumber: mappedCompleted.phoneNumber,
        phoneNormalized: mappedCompleted.phoneNormalized,
        photoURL: mappedCompleted.photoURL,
        bio: mappedCompleted.bio,
        avatarColor: mappedCompleted.avatarColor,
        ...(mappedCompleted.e2eePublicKey ? { e2eePublicKey: mappedCompleted.e2eePublicKey } : {}),
        role: mappedCompleted.role,
        status: mappedCompleted.status,
        online: true,
      });
      return mappedCompleted;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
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
        emailVerified: true,
        countryCode: '+62',
        countryName: 'Indonesia',
        createdAt: new Date().toISOString(),
      },
    };
  }

  async updateProfile(
    payloadOrName: string | UpdateProfilePayload,
    bioOrSession: string | AuthSession,
    sessionArg?: AuthSession,
    rawPhoneNumber?: string
  ): Promise<Partial<UserProfile>> {
    const isPayloadObj = typeof payloadOrName === 'object' && payloadOrName !== null;
    const payload: UpdateProfilePayload = isPayloadObj
      ? payloadOrName
      : {
          displayName: payloadOrName,
          bio: typeof bioOrSession === 'string' ? bioOrSession : '',
          phoneNumber: rawPhoneNumber,
        };
    const session: AuthSession = isPayloadObj
      ? (bioOrSession as AuthSession)
      : (sessionArg as AuthSession);

    const isEn = getStoredUiLanguage() === 'en';
    const cleanedName = payload.displayName.trim().slice(0, 80);
    if (cleanedName.length < 2) {
      throw new Error(
        isEn ? 'Display name must be at least 2 characters.' : 'Nama tampilan minimal 2 karakter.'
      );
    }
    const cleanedBio = payload.bio.trim().slice(0, 160);

    const hasPhoneField = payload.phoneNumber !== undefined;
    const trimmedPhone = payload.phoneNumber?.trim() ?? '';
    let nextPhoneValue = '';
    let nextCountryCode = payload.countryCode?.trim().slice(0, 8) || undefined;
    let nextCountryName = payload.countryName?.trim().slice(0, 80) || undefined;

    if (hasPhoneField && trimmedPhone.length > 0) {
      const normalized = normalizePhoneNumber(trimmedPhone, nextCountryCode || '+62').slice(0, 24);
      if (!isValidNormalizedPhone(normalized)) {
        throw new Error(
          isEn
            ? 'Please enter a valid international phone number (7–15 digits).'
            : 'Masukkan nomor telepon internasional yang valid (7–15 digit).'
        );
      }
      nextPhoneValue = normalized;
      nextCountryCode =
        nextCountryCode || detectCountryCodeForPhoneInput('+62', nextPhoneValue);
      nextCountryName =
        nextCountryName ||
        getCountryDisplayName(nextCountryCode, getStoredUiLanguage()) ||
        nextCountryCode;
    }

    const hasPhotoField = payload.photoURL !== undefined;
    const nextPhotoValue = hasPhotoField
      ? payload.photoURL!.trim().slice(0, 65000)
      : undefined;

    const resultPatch: Partial<UserProfile> = {
      displayName: cleanedName,
      bio: cleanedBio,
      ...(hasPhoneField
        ? nextPhoneValue
          ? {
              phoneNumber: nextPhoneValue,
              phoneNormalized: nextPhoneValue,
              ...(nextCountryCode ? { countryCode: nextCountryCode } : {}),
              ...(nextCountryName ? { countryName: nextCountryName } : {}),
            }
          : {
              phoneNumber: undefined,
              phoneNormalized: undefined,
            }
        : {}),
      ...(hasPhotoField ? { photoURL: nextPhotoValue || undefined } : {}),
    };

    if (session.mode !== 'firebase' || !auth?.currentUser || !db) {
      return resultPatch;
    }

    await updateProfile(auth.currentUser, { displayName: cleanedName });
    const path = `users/${session.userId}`;
    try {
      const updateFields: Record<string, unknown> = {
        displayName: cleanedName,
        bio: cleanedBio,
        online: true,
        lastSeen: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      if (hasPhoneField) {
        updateFields.phoneNumber = nextPhoneValue;
        updateFields.phoneNormalized = nextPhoneValue;
        if (nextCountryCode) updateFields.countryCode = nextCountryCode;
        if (nextCountryName) updateFields.countryName = nextCountryName;
      }

      if (hasPhotoField) {
        updateFields.photoURL = nextPhotoValue ?? '';
      }

      await updateDoc(doc(db, 'users', session.userId), updateFields);
      const snap = await getDoc(doc(db, 'users', session.userId)).catch(() => null);
      const userData = snap?.exists() ? (snap.data() as Record<string, unknown>) : {};
      const resolvedPhoneForDir = hasPhoneField
        ? nextPhoneValue
        : typeof userData.phoneNormalized === 'string' && userData.phoneNormalized
          ? userData.phoneNormalized
          : typeof userData.phoneNumber === 'string'
            ? userData.phoneNumber
            : '';
      const resolvedPhotoForDir = hasPhotoField
        ? nextPhotoValue ?? ''
        : typeof userData.photoURL === 'string'
          ? userData.photoURL
          : auth.currentUser.photoURL ?? '';

      await syncUserDirectoryRecord({
        uid: session.userId,
        displayName: cleanedName,
        email:
          typeof userData.email === 'string'
            ? userData.email
            : auth.currentUser.email ?? undefined,
        phoneNumber: resolvedPhoneForDir,
        phoneNormalized: resolvedPhoneForDir,
        photoURL: resolvedPhotoForDir,
        bio: cleanedBio,
        avatarColor:
          typeof userData.avatarColor === 'string' ? userData.avatarColor : undefined,
        role: normalizeRole(userData.role),
        status:
          normalizeStatus(userData.status) === 'pending' && !snap?.exists()
            ? 'active'
            : normalizeStatus(userData.status),
        online: true,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
    return resultPatch;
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
