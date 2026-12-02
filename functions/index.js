const { onDocumentCreated } = require('firebase-functions/v2/firestore');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { getMessaging } = require('firebase-admin/messaging');

initializeApp();

const DATABASE_ID = 'ai-studio-remixsk-de5d571e-1996-4bb6-975d-6236693b371c';

function getAppDb() {
  return getFirestore(DATABASE_ID);
}

async function collectTokensForUsers(uids) {
  const db = getAppDb();
  const tokens = [];
  const tokenRefs = [];

  for (const uid of uids) {
    if (!uid) continue;
    const snap = await db.collection('users').doc(uid).collection('pushTokens').get();
    for (const docSnap of snap.docs) {
      const token = docSnap.get('token');
      if (typeof token === 'string' && token.length > 10) {
        tokens.push(token);
        tokenRefs.push(docSnap.ref);
      }
    }
  }
  return { tokens, tokenRefs };
}

async function cleanupInvalidTokens(batchResponse, tokenRefs) {
  if (!batchResponse || !Array.isArray(batchResponse.responses)) return;
  const deletions = [];
  batchResponse.responses.forEach((res, idx) => {
    if (res.success) return;
    const code = res.error?.code || '';
    if (
      code === 'messaging/registration-token-not-registered' ||
      code === 'messaging/invalid-registration-token'
    ) {
      deletions.push(tokenRefs[idx].delete().catch(() => {}));
    }
  });
  await Promise.all(deletions);
}

exports.notifyOnNewMessage = onDocumentCreated(
  {
    document: 'chats/{chatId}/messages/{messageId}',
    database: DATABASE_ID,
    region: 'asia-southeast1',
  },
  async (event) => {
    const data = event.data?.data();
    if (!data) return;

    const senderId = String(data.senderId || '');
    const senderName = String(data.senderName || 'Anggota SMessaging');
    const participantIds = Array.isArray(data.participantIds) ? data.participantIds : [];
    const recipients = participantIds.filter((uid) => typeof uid === 'string' && uid !== senderId);
    if (recipients.length === 0) return;

    const { tokens, tokenRefs } = await collectTokensForUsers(recipients);
    if (tokens.length === 0) return;

    const text = typeof data.text === 'string' ? data.text.trim() : '';
    const body = data.attachment
      ? text
        ? `Foto: ${text}`
        : 'Mengirim foto'
      : text || 'Pesan baru';

    const chatId = event.params.chatId;
    const messageId = event.params.messageId;

    const resp = await getMessaging().sendEachForMulticast({
      tokens,
      notification: {
        title: senderName.slice(0, 80),
        body: body.slice(0, 180),
      },
      data: {
        kind: 'message',
        threadId: chatId,
        messageId,
        title: senderName.slice(0, 80),
        body: body.slice(0, 180),
      },
      android: {
        priority: 'high',
        notification: {
          channelId: 'sk_messages_v2',
          sound: 'sk_message',
          visibility: 'PUBLIC',
        },
      },
      webpush: {
        headers: {
          Urgency: 'high',
          TTL: '120',
        },
        notification: {
          title: senderName.slice(0, 80),
          body: body.slice(0, 180),
          icon: '/icon-192.png',
          badge: '/favicon-32x32.png',
          tag: `msg_${chatId}`,
          renotify: true,
        },
      },
    });

    await cleanupInvalidTokens(resp, tokenRefs);
  }
);

exports.notifyOnIncomingCall = onDocumentCreated(
  {
    document: 'calls/{callId}',
    database: DATABASE_ID,
    region: 'asia-southeast1',
  },
  async (event) => {
    const data = event.data?.data();
    if (!data || data.status !== 'ringing') return;

    const calleeId = String(data.calleeId || '');
    if (!calleeId) return;

    const { tokens, tokenRefs } = await collectTokensForUsers([calleeId]);
    if (tokens.length === 0) return;

    const callId = event.params.callId;
    const callType = data.callType === 'video' ? 'video' : 'audio';
    const callerName = String(data.callerName || 'Anggota SMessaging');
    const title = callType === 'video' ? 'Panggilan Video Masuk' : 'Panggilan Suara Masuk';
    const body = `${callerName} menelepon Anda di SMessaging`;

    const resp = await getMessaging().sendEachForMulticast({
      tokens,
      data: {
        kind: 'call',
        callId,
        callType,
        callerName,
        title,
        body,
      },
      android: {
        priority: 'high',
        ttl: 45000,
        notification: {
          channelId: 'sk_calls_v2',
          sound: 'sk_ringtone',
          visibility: 'PUBLIC',
        },
      },
      webpush: {
        headers: {
          Urgency: 'high',
          TTL: '45',
        },
        notification: {
          title,
          body,
          icon: '/icon-192.png',
          badge: '/favicon-32x32.png',
          tag: `call_${callId}`,
          renotify: true,
          requireInteraction: true,
        },
      },
    });

    await cleanupInvalidTokens(resp, tokenRefs);
  }
);
