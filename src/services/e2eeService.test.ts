import test from 'node:test';
import assert from 'node:assert/strict';
import type { ChatMessage } from '../types/messaging';
import {
  decryptMessageListForDisplay,
  decryptPrivateTextMessage,
  encryptPrivateTextMessage,
  ensureDeviceE2eeKeyPair,
  isValidE2eePayload,
  isValidE2eePublicKey,
  resetE2eeMemoryCachesForTest,
} from './e2eeService';

test('ensureDeviceE2eeKeyPair generates valid ECDH P-256 public key and keeps same keypair per uid', async () => {
  resetE2eeMemoryCachesForTest();
  const alice1 = await ensureDeviceE2eeKeyPair('uid_alice');
  assert.ok(alice1);
  assert.equal(isValidE2eePublicKey(alice1.publicKey), true);
  assert.ok(alice1.privateKeyJwk.d);

  const alice2 = await ensureDeviceE2eeKeyPair('uid_alice');
  assert.ok(alice2);
  assert.equal(alice1.publicKey, alice2.publicKey);
});

test('Alice and Bob can encrypt and decrypt 1-to-1 messages using ECDH + AES-256-GCM', async () => {
  resetE2eeMemoryCachesForTest();
  const alice = await ensureDeviceE2eeKeyPair('uid_alice');
  const bob = await ensureDeviceE2eeKeyPair('uid_bob');
  assert.ok(alice && bob);

  const secretMessage = 'Halo Bob! Dokumen laporan Batam sudah aman terkirim.';
  const encrypted = await encryptPrivateTextMessage({
    uid: 'uid_alice',
    peerPublicKey: bob.publicKey,
    plaintext: secretMessage,
  });

  assert.ok(encrypted);
  assert.equal(isValidE2eePayload(encrypted), true);
  assert.notEqual(encrypted.ct, secretMessage);
  assert.equal(encrypted.senderPublicKey, alice.publicKey);
  assert.equal(encrypted.recipientPublicKey, bob.publicKey);

  // Bob decrypts message from Alice
  const bobDecrypted = await decryptPrivateTextMessage({
    uid: 'uid_bob',
    senderId: 'uid_alice',
    payload: encrypted,
  });
  assert.equal(bobDecrypted.ok, true);
  assert.equal(bobDecrypted.text, secretMessage);

  // Alice can also decrypt her own sent message later using recipientPublicKey
  const aliceDecrypted = await decryptPrivateTextMessage({
    uid: 'uid_alice',
    senderId: 'uid_alice',
    payload: encrypted,
  });
  assert.equal(aliceDecrypted.ok, true);
  assert.equal(aliceDecrypted.text, secretMessage);
});

test('Third-party Eve cannot decrypt ciphertext between Alice and Bob', async () => {
  resetE2eeMemoryCachesForTest();
  await ensureDeviceE2eeKeyPair('uid_alice');
  const bob = await ensureDeviceE2eeKeyPair('uid_bob');
  await ensureDeviceE2eeKeyPair('uid_eve');
  assert.ok(bob);

  const encrypted = await encryptPrivateTextMessage({
    uid: 'uid_alice',
    peerPublicKey: bob.publicKey,
    plaintext: 'Pesan rahasia khusus berdua',
  });
  assert.ok(encrypted);

  const eveAttempt = await decryptPrivateTextMessage({
    uid: 'uid_eve',
    senderId: 'uid_alice',
    payload: encrypted,
  });
  assert.equal(eveAttempt.ok, false);
  assert.equal(eveAttempt.text, '');
});

test('decryptMessageListForDisplay preserves legacy plaintext and flags undecryptable E2EE messages gracefully', async () => {
  resetE2eeMemoryCachesForTest();
  const alice = await ensureDeviceE2eeKeyPair('uid_alice');
  const bob = await ensureDeviceE2eeKeyPair('uid_bob');
  await ensureDeviceE2eeKeyPair('uid_charlie');
  assert.ok(alice && bob);

  const encrypted = await encryptPrivateTextMessage({
    uid: 'uid_alice',
    peerPublicKey: bob.publicKey,
    plaintext: 'Terdekripsi di perangkat Bob',
  });
  assert.ok(encrypted);

  const messages: ChatMessage[] = [
    {
      id: 'm1',
      clientTempId: 'm1',
      threadId: 't1',
      senderId: 'uid_alice',
      senderName: 'Alice',
      text: 'Pesan lama tanpa enkripsi E2EE',
      timestamp: 1000,
      status: 'read',
    },
    {
      id: 'm2',
      clientTempId: 'm2',
      threadId: 't1',
      senderId: 'uid_alice',
      senderName: 'Alice',
      text: '',
      timestamp: 2000,
      status: 'sent',
      e2ee: encrypted,
    },
  ];

  const forBob = await decryptMessageListForDisplay('uid_bob', messages);
  assert.equal(forBob[0].text, 'Pesan lama tanpa enkripsi E2EE');
  assert.equal(forBob[1].text, 'Terdekripsi di perangkat Bob');
  assert.equal(forBob[1].e2eeDecryptionFailed, false);

  const forCharlie = await decryptMessageListForDisplay('uid_charlie', messages);
  assert.equal(forCharlie[0].text, 'Pesan lama tanpa enkripsi E2EE');
  assert.equal(forCharlie[1].text, '');
  assert.equal(forCharlie[1].e2eeDecryptionFailed, true);
});
