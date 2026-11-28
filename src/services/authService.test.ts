import test from 'node:test';
import assert from 'node:assert/strict';
import type { User } from 'firebase/auth';
import {
  AuthService,
  deriveProfileFromFirebaseUser,
  mapFirebaseAuthError,
} from './authService';

test('deriveProfileFromFirebaseUser memetakan pengguna Google menjadi AuthSession dan UserProfile valid', () => {
  const mockUser = {
    uid: 'uid_google_123',
    displayName: 'Nadia Kusuma',
    email: 'nadia@samuderakepri.co.id',
    photoURL: 'https://example.com/nadia.jpg',
    isAnonymous: false,
    providerData: [{ providerId: 'google.com' }],
    metadata: { creationTime: '2026-11-27T10:00:00Z' },
  } as unknown as User;

  const { session, profile } = deriveProfileFromFirebaseUser(mockUser);
  assert.equal(session.userId, 'uid_google_123');
  assert.equal(session.identityMethod, 'google');
  assert.equal(session.mode, 'firebase');
  assert.equal(profile.id, 'uid_google_123');
  assert.equal(profile.displayName, 'Nadia Kusuma');
  assert.equal(profile.email, 'nadia@samuderakepri.co.id');
  assert.equal(profile.isOnline, true);
  assert.equal(profile.authProvider, 'google');
});

test('deriveProfileFromFirebaseUser mendukung pengguna Anonymous dan Email tanpa displayName', () => {
  const anonUser = {
    uid: 'uid_anon_456',
    displayName: null,
    email: null,
    isAnonymous: true,
    providerData: [],
    metadata: {},
  } as unknown as User;

  const anonRes = deriveProfileFromFirebaseUser(anonUser, { displayName: 'Tamu Kepri' });
  assert.equal(anonRes.session.identityMethod, 'anonymous');
  assert.equal(anonRes.profile.displayName, 'Tamu Kepri');
  assert.equal(anonRes.profile.authProvider, 'anonymous');

  const emailUser = {
    uid: 'uid_email_789',
    displayName: '',
    email: 'raka.pratama@samuderakepri.co.id',
    isAnonymous: false,
    providerData: [{ providerId: 'password' }],
    metadata: {},
  } as unknown as User;

  const emailRes = deriveProfileFromFirebaseUser(emailUser);
  assert.equal(emailRes.session.identityMethod, 'email');
  assert.equal(emailRes.profile.displayName, 'Raka Pratama');
});

test('mapFirebaseAuthError menerjemahkan kode error Firebase Auth ke Bahasa Indonesia', () => {
  assert.match(
    mapFirebaseAuthError({ code: 'auth/invalid-credential' }),
    /Email atau kata sandi tidak cocok/
  );
  assert.match(
    mapFirebaseAuthError({ code: 'auth/popup-closed-by-user' }),
    /Jendela login Google ditutup/
  );
  assert.match(
    mapFirebaseAuthError({ code: 'auth/operation-not-allowed' }),
    /Firebase Console/
  );
});

test('AuthService.signInLocalPreview menghasilkan sesi simulasi_lokal valid', () => {
  const service = new AuthService();
  const res = service.signInLocalPreview('Ardiansyah Putra', 'ardi@samuderakepri.co.id');
  assert.equal(res.session.mode, 'simulasi_lokal');
  assert.equal(res.profile.displayName, 'Ardiansyah Putra');
  assert.equal(res.profile.isOnline, true);
});
