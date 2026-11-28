import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type Auth } from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  type Firestore,
} from 'firebase/firestore';
import appletConfig from '../../firebase-applet-config.json' with { type: 'json' };

function cleanEnvValue(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function isPlaceholderValue(value: string): boolean {
  if (!value) return true;
  return (
    value.startsWith('your-firebase-') ||
    value === 'MY_FIREBASE_API_KEY' ||
    value.includes('your-project-id') ||
    value === 'remixed-project-id'
  );
}

function pickConfigValue(envValue: string, fallbackValue: string): string {
  return !isPlaceholderValue(envValue) ? envValue : cleanEnvValue(fallbackValue);
}

function readFirebaseConfig() {
  const readEnv = (getter: () => unknown): string => {
    try {
      return cleanEnvValue(getter());
    } catch {
      return '';
    }
  };

  return {
    apiKey: pickConfigValue(
      readEnv(() => import.meta.env.VITE_FIREBASE_API_KEY),
      appletConfig.apiKey
    ),
    authDomain: pickConfigValue(
      readEnv(() => import.meta.env.VITE_FIREBASE_AUTH_DOMAIN),
      appletConfig.authDomain
    ),
    projectId: pickConfigValue(
      readEnv(() => import.meta.env.VITE_FIREBASE_PROJECT_ID),
      appletConfig.projectId
    ),
    storageBucket: pickConfigValue(
      readEnv(() => import.meta.env.VITE_FIREBASE_STORAGE_BUCKET),
      appletConfig.storageBucket
    ),
    messagingSenderId: pickConfigValue(
      readEnv(() => import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID),
      appletConfig.messagingSenderId
    ),
    appId: pickConfigValue(
      readEnv(() => import.meta.env.VITE_FIREBASE_APP_ID),
      appletConfig.appId
    ),
    firestoreDatabaseId: cleanEnvValue(appletConfig.firestoreDatabaseId),
  };
}

export const firebaseConfig = readFirebaseConfig();

export const missingFirebaseEnvVars: string[] = (
  [
    ['VITE_FIREBASE_API_KEY', firebaseConfig.apiKey],
    ['VITE_FIREBASE_AUTH_DOMAIN', firebaseConfig.authDomain],
    ['VITE_FIREBASE_PROJECT_ID', firebaseConfig.projectId],
    ['VITE_FIREBASE_STORAGE_BUCKET', firebaseConfig.storageBucket],
    ['VITE_FIREBASE_MESSAGING_SENDER_ID', firebaseConfig.messagingSenderId],
    ['VITE_FIREBASE_APP_ID', firebaseConfig.appId],
  ] as const
)
  .filter(([, val]) => isPlaceholderValue(val))
  .map(([key]) => key);

export const isFirebaseConfigured: boolean =
  !isPlaceholderValue(firebaseConfig.apiKey) &&
  !isPlaceholderValue(firebaseConfig.authDomain) &&
  !isPlaceholderValue(firebaseConfig.projectId) &&
  !isPlaceholderValue(firebaseConfig.appId);

let firebaseApp: FirebaseApp | null = null;
let firebaseAuth: Auth | null = null;
let firestoreDb: Firestore | null = null;
let googleAuthProvider: GoogleAuthProvider | null = null;

function createFirestoreInstance(appInstance: FirebaseApp, databaseId: string): Firestore {
  try {
    if (typeof window !== 'undefined') {
      return initializeFirestore(
        appInstance,
        { experimentalForceLongPolling: true },
        databaseId || undefined
      );
    }
    return databaseId ? getFirestore(appInstance, databaseId) : getFirestore(appInstance);
  } catch {
    return databaseId ? getFirestore(appInstance, databaseId) : getFirestore(appInstance);
  }
}

if (isFirebaseConfigured) {
  firebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  firebaseAuth = getAuth(firebaseApp);
  firestoreDb = createFirestoreInstance(firebaseApp, firebaseConfig.firestoreDatabaseId);
  googleAuthProvider = new GoogleAuthProvider();
  googleAuthProvider.setCustomParameters({ prompt: 'select_account' });
}

export const app: FirebaseApp | null = firebaseApp;
export const auth: Auth | null = firebaseAuth;
export const db: Firestore | null = firestoreDb;
export const googleProvider: GoogleAuthProvider | null = googleAuthProvider;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const currentUser = firebaseAuth?.currentUser ?? null;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid ?? null,
      email: currentUser?.email ?? null,
      emailVerified: currentUser?.emailVerified ?? null,
      isAnonymous: currentUser?.isAnonymous ?? null,
      tenantId: currentUser?.tenantId ?? null,
      providerInfo:
        currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) ?? [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function requireFirebaseServices(): {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
  googleProvider: GoogleAuthProvider;
} {
  if (!firebaseApp || !firebaseAuth || !firestoreDb || !googleAuthProvider) {
    const missingList =
      missingFirebaseEnvVars.length > 0
        ? missingFirebaseEnvVars.join(', ')
        : 'VITE_FIREBASE_*';
    throw new Error(
      `Konfigurasi Firebase belum lengkap (${missingList}). Periksa firebase-applet-config.json atau .env.local Anda.`
    );
  }
  return {
    app: firebaseApp,
    auth: firebaseAuth,
    db: firestoreDb,
    googleProvider: googleAuthProvider,
  };
}

let connectionTested = false;

export async function testFirestoreConnection(): Promise<void> {
  if (connectionTested || !firestoreDb || !firebaseAuth?.currentUser) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(firestoreDb, 'users', firebaseAuth.currentUser.uid));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
