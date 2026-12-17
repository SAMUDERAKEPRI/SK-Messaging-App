import test from 'node:test';
import assert from 'node:assert/strict';
import type { User } from 'firebase/auth';
import { sortAdminUsers, type AdminUserRecord } from './adminService';
import {
  AuthService,
  deriveProfileFromFirebaseUser,
  mapFirebaseAuthError,
} from './authService';

test('deriveProfileFromFirebaseUser memetakan pengguna Email dengan role member dan status active secara default', () => {
  const mockUser = {
    uid: 'uid_email_123',
    displayName: 'Nadia Kusuma',
    email: 'nadia@samuderakepri.co.id',
    photoURL: null,
    isAnonymous: false,
    providerData: [{ providerId: 'password' }],
    metadata: { creationTime: '2026-11-27T10:00:00Z' },
  } as unknown as User;

  const { session, profile } = deriveProfileFromFirebaseUser(mockUser, {
    phoneNumber: '0812-7000-1122',
  });
  assert.equal(session.userId, 'uid_email_123');
  assert.equal(session.identityMethod, 'email');
  assert.equal(session.mode, 'firebase');
  assert.equal(profile.id, 'uid_email_123');
  assert.equal(profile.displayName, 'Nadia Kusuma');
  assert.equal(profile.email, 'nadia@samuderakepri.co.id');
  assert.equal(profile.phoneNumber, '+6281270001122');
  assert.equal(profile.phoneNormalized, '+6281270001122');
  assert.equal(profile.role, 'member');
  assert.equal(profile.status, 'active');
  assert.equal(profile.authProvider, 'email');
});

test('deriveProfileFromFirebaseUser mendukung override role admin dan status active', () => {
  const emailUser = {
    uid: 'uid_admin_789',
    displayName: '',
    email: 'raka.pratama@samuderakepri.co.id',
    isAnonymous: false,
    providerData: [{ providerId: 'password' }],
    metadata: {},
  } as unknown as User;

  const emailRes = deriveProfileFromFirebaseUser(emailUser, {
    role: 'admin',
    status: 'active',
    phoneNumber: '+6281377889900',
  });
  assert.equal(emailRes.session.identityMethod, 'email');
  assert.equal(emailRes.profile.displayName, 'Raka Pratama');
  assert.equal(emailRes.profile.role, 'admin');
  assert.equal(emailRes.profile.status, 'active');
});

test('mapFirebaseAuthError menerjemahkan kode error Firebase Auth ke Bahasa Indonesia dan Inggris', () => {
  assert.match(
    mapFirebaseAuthError({ code: 'auth/invalid-credential' }),
    /Email atau kata sandi tidak cocok/
  );
  assert.match(
    mapFirebaseAuthError({ code: 'auth/email-already-in-use' }),
    /sudah terdaftar/
  );
  assert.match(
    mapFirebaseAuthError({ code: 'auth/operation-not-allowed' }),
    /Firebase Console/
  );
  assert.match(
    mapFirebaseAuthError({ code: 'auth/popup-blocked' }, 'id'),
    /Popup masuk Google diblokir/
  );
  assert.match(
    mapFirebaseAuthError({ code: 'auth/popup-blocked' }, 'en'),
    /popup was blocked/i
  );
  assert.match(
    mapFirebaseAuthError({ code: 'auth/popup-closed-by-user' }, 'id'),
    /Jendela masuk Google ditutup/
  );
  assert.match(
    mapFirebaseAuthError({ code: 'auth/cancelled-popup-request' }, 'en'),
    /popup was closed/i
  );
  assert.match(
    mapFirebaseAuthError({ message: 'Unable to process request due to missing initial state' }, 'id'),
    /Email & Kata Sandi/
  );
  assert.match(
    mapFirebaseAuthError({ code: 'auth/missing-initial-state' }, 'en'),
    /Email & Password/
  );
});

test('AuthService.signInWithGoogle menolak alur OAuth browser pada platform native Android tanpa redirect', async () => {
  const service = new AuthService();
  await assert.rejects(
    () => service.signInWithGoogle({ isNative: true }),
    /aplikasi Android|Email & Kata Sandi|Android app/i
  );
});

test('AuthService.signInLocalPreview menghasilkan sesi simulasi_lokal dengan role default member', () => {
  const service = new AuthService();
  const res = service.signInLocalPreview('Raka Pratama', 'raka@samuderakepri.co.id');
  assert.equal(res.session.mode, 'simulasi_lokal');
  assert.equal(res.profile.displayName, 'Raka Pratama');
  assert.equal(res.profile.role, 'member');
  assert.equal(res.profile.status, 'active');
  assert.equal(res.profile.isOnline, true);

  const adminOverride = service.signInLocalPreview('Raka Admin', 'admin@samuderakepri.co.id', {
    role: 'admin',
  });
  assert.equal(adminOverride.profile.role, 'admin');
});

test('sortAdminUsers mengurutkan pendaftar pending paling atas diikuti anggota aktif dan nonaktif', () => {
  const sample: AdminUserRecord[] = [
    {
      uid: 'u3',
      displayName: 'Zaki',
      email: 'zaki@samuderakepri.co.id',
      phoneNumber: '+628120000003',
      bio: '',
      avatarColor: 'bg-slate-700 text-white',
      role: 'member',
      status: 'suspended',
      isOnline: false,
    },
    {
      uid: 'u2',
      displayName: 'Adi',
      email: 'adi@samuderakepri.co.id',
      phoneNumber: '+628120000002',
      bio: '',
      avatarColor: 'bg-slate-700 text-white',
      role: 'admin',
      status: 'active',
      isOnline: true,
    },
    {
      uid: 'u1',
      displayName: 'Budi',
      email: 'budi@samuderakepri.co.id',
      phoneNumber: '+628120000001',
      bio: '',
      avatarColor: 'bg-slate-700 text-white',
      role: 'member',
      status: 'pending',
      isOnline: false,
    },
  ];

  const sorted = sortAdminUsers(sample);
  assert.deepEqual(
    sorted.map((u) => u.uid),
    ['u1', 'u2', 'u3']
  );
});
