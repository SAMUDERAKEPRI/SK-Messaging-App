import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractDeviceContactName,
  syncDeviceContacts,
} from './phoneContactsService';
import type { FirestoreUserDirectoryEntry } from './firestoreChatService';

test('extractDeviceContactName menggabungkan nama tampilan atau bagian nama kontak perangkat', () => {
  assert.equal(extractDeviceContactName({ display: '  Budi Santoso  ' }), 'Budi Santoso');
  assert.equal(
    extractDeviceContactName({ given: 'Siti', middle: 'Nur', family: 'Haliza' }),
    'Siti Nur Haliza'
  );
  assert.equal(extractDeviceContactName(undefined), '');
});

test('syncDeviceContacts mengembalikan panduan ramah saat dijalankan di web non-native', async () => {
  const result = await syncDeviceContacts({
    currentUid: 'usr_1',
    existingContacts: {},
    adapter: {
      isNativePlatform: () => false,
    },
  });

  assert.equal(result.ok, false);
  assert.equal(result.isNativePlatform, false);
  assert.equal(result.savedCount, 0);
  assert.match(result.message, /Android APK SMessaging/);
});

test('syncDeviceContacts menangani penolakan izin kontak Android dengan jelas', async () => {
  const result = await syncDeviceContacts({
    currentUid: 'usr_1',
    existingContacts: {},
    adapter: {
      isNativePlatform: () => true,
      requestContactsPermission: async () => 'denied',
    },
  });

  assert.equal(result.ok, false);
  assert.equal(result.isNativePlatform, true);
  assert.equal(result.permissionDenied, true);
  assert.match(result.message, /ditolak/i);
});

test('syncDeviceContacts menormalkan nomor HP lintas format dan menyimpan kontak SMessaging baru', async () => {
  const savedCalls: Array<{
    contactUid: string;
    nickname: string;
    originalName?: string;
    phoneNumber?: string;
  }> = [];

  const matchedSample: FirestoreUserDirectoryEntry[] = [
    {
      uid: 'usr_target_1',
      displayName: 'Nadia Kusuma (Profil)',
      phoneNumber: '+6281234567890',
      phoneNormalized: '+6281234567890',
      bio: '',
      avatarColor: 'bg-sky-600 text-white',
      role: 'member',
      status: 'active',
      isOnline: true,
    },
    {
      uid: 'usr_target_2',
      displayName: 'Raka Pratama',
      phoneNumber: '+6281377889900',
      phoneNormalized: '+6281377889900',
      bio: '',
      avatarColor: 'bg-sky-600 text-white',
      role: 'member',
      status: 'active',
      isOnline: false,
    },
  ];

  let queriedPhones: string[] = [];

  const result = await syncDeviceContacts({
    currentUid: 'usr_me',
    existingContacts: {
      usr_target_2: {
        contactUid: 'usr_target_2',
        nickname: 'Bos Raka',
        originalName: 'Raka Pratama',
        phoneNumber: '+6281377889900',
      },
    },
    adapter: {
      isNativePlatform: () => true,
      requestContactsPermission: async () => 'granted',
      readDeviceContacts: async () => [
        { displayName: 'Nadia Kantor', phoneNumbers: ['0812-3456-7890'] },
        { displayName: 'Raka', phoneNumbers: ['62 813-7788-9900'] },
      ],
      matchUsers: async (normalizedPhones) => {
        queriedPhones = normalizedPhones;
        return matchedSample;
      },
      saveContact: async (contactUid, nickname, originalName, phoneNumber) => {
        savedCalls.push({ contactUid, nickname, originalName, phoneNumber });
      },
    },
  });

  assert.deepEqual(queriedPhones, ['+6281234567890', '+6281377889900']);
  assert.equal(result.ok, true);
  assert.equal(result.totalDeviceContacts, 2);
  assert.equal(result.matchedUsers.length, 2);
  assert.equal(result.savedCount, 1);
  assert.equal(savedCalls.length, 1);
  assert.deepEqual(savedCalls[0], {
    contactUid: 'usr_target_1',
    nickname: 'Nadia Kantor',
    originalName: 'Nadia Kusuma (Profil)',
    phoneNumber: '+6281234567890',
  });
});
