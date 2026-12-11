/* eslint-disable no-restricted-globals */
/**
 * Handler Service Worker untuk notifikasi latar belakang & klik layar kunci SMessaging.
 * Dimuat oleh Workbox sw.js via importScripts maupun secara mandiri sebagai fallback.
 */

self.addEventListener('push', (event) => {
  if (!event.data) return;

  let payload = {};
  try {
    payload = event.data.json();
  } catch {
    try {
      payload = { body: event.data.text() };
    } catch {
      payload = {};
    }
  }

  const data = payload.data && typeof payload.data === 'object' ? payload.data : payload;
  const notif = payload.notification && typeof payload.notification === 'object' ? payload.notification : {};
  const kind = data.kind === 'call' ? 'call' : 'message';
  const callType = data.callType === 'video' ? 'video' : 'audio';
  const callId = typeof data.callId === 'string' ? data.callId : '';
  const threadId = typeof data.threadId === 'string' ? data.threadId : '';

  const title =
    notif.title ||
    data.title ||
    (kind === 'call'
      ? callType === 'video'
        ? 'Panggilan Video Masuk'
        : 'Panggilan Suara Masuk'
      : 'Pesan Baru SMessaging');

  const body =
    notif.body ||
    data.body ||
    (kind === 'call'
      ? `${data.callerName || 'Anggota SMessaging'} menelepon Anda di SMessaging`
      : 'Ada pesan baru untuk Anda');

  const tag =
    kind === 'call' && callId
      ? `call_${callId}`
      : threadId
        ? `msg_${threadId}`
        : `smessaging_${Date.now()}`;

  const options = {
    body,
    icon: '/icon-192.png',
    badge: '/favicon-32x32.png',
    tag,
    renotify: true,
    silent: false,
    requireInteraction: kind === 'call',
    vibrate: kind === 'call' ? [500, 250, 500, 250, 500, 250, 500] : [180, 80, 180],
    data: {
      kind,
      callType,
      callId,
      threadId,
      callerName: data.callerName || '',
    },
    actions:
      kind === 'call'
        ? [
            { action: 'accept', title: 'Terima' },
            { action: 'reject', title: 'Tolak' },
          ]
        : [{ action: 'open', title: 'Buka Chat' }],
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  const notification = event.notification;
  const data = (notification && notification.data) || {};
  const action = event.action || 'open';

  notification.close();

  const targetParams = new URLSearchParams();
  targetParams.set('app', '1');
  if (typeof data.threadId === 'string' && data.threadId) {
    targetParams.set('threadId', data.threadId);
  }
  if (typeof data.callId === 'string' && data.callId) {
    targetParams.set('callId', data.callId);
    if (action === 'accept' || action === 'reject') {
      targetParams.set('callAction', action);
    }
  }
  const targetUrl = `/?${targetParams.toString()}`;

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        const messagePayload = {
          type: 'SK_NOTIFICATION_ACTION',
          kind: data.kind || 'message',
          threadId: data.threadId || '',
          callId: data.callId || '',
          action,
        };

        for (const client of clientList) {
          if ('focus' in client) {
            client.postMessage(messagePayload);
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      })
  );
});
