import { WebSocket, WebSocketServer } from 'ws';
import { query, withTransaction } from '../db/pool.js';
import { extractWsToken, verifyAccessToken } from '../middleware/auth.js';
import {
  formatGroupPresenceLabel,
  formatServerLastSeenLabel,
  validateIncomingAttachment,
} from '../utils/threadUtils.js';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isValidUuid(value) {
  return typeof value === 'string' && UUID_REGEX.test(value);
}

function sendJson(ws, payload) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

export function attachWsGateway(httpServer) {
  const wss = new WebSocketServer({ noServer: true });
  /** @type {Map<string, Set<WebSocket>>} */
  const userSockets = new Map();

  function sendToUser(userId, eventPayload) {
    const sockets = userSockets.get(userId);
    if (!sockets) return false;
    let delivered = false;
    for (const socket of sockets) {
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify(eventPayload));
        delivered = true;
      }
    }
    return delivered;
  }

  async function broadcastToThreadPeers(threadId, excludeUserId, eventPayload) {
    const membersRes = await query(
      `SELECT user_id FROM thread_members WHERE thread_id = $1`,
      [threadId]
    );
    const deliveredUserIds = [];
    for (const row of membersRes.rows) {
      if (row.user_id === excludeUserId) continue;
      if (sendToUser(row.user_id, eventPayload)) {
        deliveredUserIds.push(row.user_id);
      }
    }
    return deliveredUserIds;
  }

  async function broadcastPresence(userId, isOnline, lastSeenAtIso) {
    const threadsRes = await query(
      `SELECT t.id AS thread_id, t.type, t.is_group
       FROM thread_members tm
       INNER JOIN threads t ON t.id = tm.thread_id
       WHERE tm.user_id = $1`,
      [userId]
    );

    const privateLabel = formatServerLastSeenLabel(isOnline, lastSeenAtIso);

    for (const row of threadsRes.rows) {
      const isGroup = Boolean(row.is_group) || row.type === 'group';
      if (!isGroup) {
        await broadcastToThreadPeers(row.thread_id, userId, {
          type: 'presence.update',
          payload: {
            threadId: row.thread_id,
            userId,
            isOnline,
            lastSeenAt: lastSeenAtIso,
            threadIsOnline: isOnline,
            lastSeenLabel: privateLabel,
          },
        });
        continue;
      }

      const peersRes = await query(
        `SELECT tm.user_id, u.is_online
         FROM thread_members tm
         INNER JOIN users u ON u.id = tm.user_id
         WHERE tm.thread_id = $1`,
        [row.thread_id]
      );

      const totalMembers = peersRes.rowCount || 1;
      for (const peer of peersRes.rows) {
        if (peer.user_id === userId) continue;
        const onlinePeersForRecipient = peersRes.rows.filter(
          (m) => m.user_id !== peer.user_id && Boolean(m.is_online)
        ).length;

        sendToUser(peer.user_id, {
          type: 'presence.update',
          payload: {
            threadId: row.thread_id,
            userId,
            isOnline,
            lastSeenAt: lastSeenAtIso,
            threadIsOnline: onlinePeersForRecipient > 0,
            lastSeenLabel: formatGroupPresenceLabel(totalMembers, onlinePeersForRecipient),
          },
        });
      }
    }
  }

  httpServer.on('upgrade', (req, socket, head) => {
    let pathname = '/';
    try {
      pathname = new URL(req.url || '/', 'http://localhost').pathname;
    } catch {
      socket.destroy();
      return;
    }

    if (pathname !== '/v1/realtime') {
      socket.write('HTTP/1.1 404 Not Found\r\n\r\n');
      socket.destroy();
      return;
    }

    const token = extractWsToken(req);
    if (!token) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }

    try {
      const decoded = verifyAccessToken(token);
      if (!decoded || typeof decoded.sub !== 'string') {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }

      wss.handleUpgrade(req, socket, head, (ws) => {
        ws.userId = decoded.sub;
        wss.emit('connection', ws, req);
      });
    } catch {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
    }
  });

  wss.on('connection', async (ws) => {
    const userId = ws.userId;
    ws.isAlive = true;

    let set = userSockets.get(userId);
    const wasOffline = !set || set.size === 0;
    if (!set) {
      set = new Set();
      userSockets.set(userId, set);
    }
    set.add(ws);

    try {
      const userRes = await query(
        `UPDATE users
         SET is_online = TRUE, last_seen_at = NOW()
         WHERE id = $1
         RETURNING last_seen_at`,
        [userId]
      );
      if (wasOffline && userRes.rowCount > 0) {
        const lastSeenAtIso = new Date(userRes.rows[0].last_seen_at).toISOString();
        await broadcastPresence(userId, true, lastSeenAtIso);
      }
    } catch (err) {
      console.error('[SK WS] Gagal memperbarui status online:', err.message);
    }

    ws.on('pong', () => {
      ws.isAlive = true;
    });

    ws.on('message', async (rawData) => {
      let parsed;
      try {
        parsed = JSON.parse(String(rawData));
      } catch {
        return;
      }

      if (!parsed || typeof parsed.type !== 'string') return;

      if (parsed.type === 'ping') {
        sendJson(ws, { type: 'pong', ts: Date.now() });
        return;
      }

      const payload = parsed.payload && typeof parsed.payload === 'object' ? parsed.payload : {};

      try {
        if (parsed.type === 'message.send') {
          const clientTempId =
            typeof payload.clientTempId === 'string' ? payload.clientTempId.trim() : '';
          const threadId = typeof payload.threadId === 'string' ? payload.threadId.trim() : '';
          const text = typeof payload.text === 'string' ? payload.text.trim() : '';
          const replyToId =
            typeof payload.replyToId === 'string' && payload.replyToId.trim()
              ? payload.replyToId.trim()
              : null;

          const attachmentCheck = validateIncomingAttachment(payload.attachment);
          if (!attachmentCheck.valid) {
            if (clientTempId) {
              sendJson(ws, {
                type: 'message.error',
                payload: {
                  clientTempId,
                  threadId,
                  error: attachmentCheck.error,
                },
              });
            }
            return;
          }

          if (!clientTempId || !threadId || (!text && !attachmentCheck.attachment)) return;
          if (!isValidUuid(threadId)) {
            sendJson(ws, {
              type: 'message.error',
              payload: {
                clientTempId,
                threadId,
                error: 'ID percakapan lokal tidak terdaftar di server nyata.',
              },
            });
            return;
          }

          const saved = await withTransaction(async (client) => {
            const memberCheck = await client.query(
              `SELECT 1 FROM thread_members WHERE thread_id = $1 AND user_id = $2 LIMIT 1`,
              [threadId, userId]
            );
            if (memberCheck.rowCount === 0) return null;

            let safeReplyToId = null;
            if (replyToId && isValidUuid(replyToId)) {
              const replyCheck = await client.query(
                `SELECT id FROM messages WHERE id = $1 AND thread_id = $2 LIMIT 1`,
                [replyToId, threadId]
              );
              if (replyCheck.rowCount > 0) {
                safeReplyToId = replyCheck.rows[0].id;
              }
            }

            const attachmentJson = attachmentCheck.attachment
              ? JSON.stringify(attachmentCheck.attachment)
              : null;

            const insertRes = await client.query(
              `INSERT INTO messages (client_temp_id, thread_id, sender_id, text, attachment_json, reply_to_id, status)
               VALUES ($1, $2, $3, $4, $5::jsonb, $6, 'sent')
               ON CONFLICT (sender_id, client_temp_id) DO NOTHING
               RETURNING id, client_temp_id, thread_id, sender_id, text, attachment_json, reply_to_id, status,
                         EXTRACT(EPOCH FROM created_at) * 1000 AS created_at_ms`,
              [clientTempId, threadId, userId, text, attachmentJson, safeReplyToId]
            );

            let msgRow = insertRes.rows[0];
            const isDuplicate = !msgRow;
            if (!msgRow) {
              const existing = await client.query(
                `SELECT id, client_temp_id, thread_id, sender_id, text, attachment_json, reply_to_id, status,
                        EXTRACT(EPOCH FROM created_at) * 1000 AS created_at_ms
                 FROM messages
                 WHERE sender_id = $1 AND client_temp_id = $2
                 LIMIT 1`,
                [userId, clientTempId]
              );
              msgRow = existing.rows[0];
            }

            if (!isDuplicate) {
              await client.query(
                `UPDATE threads SET last_message_at = NOW() WHERE id = $1`,
                [threadId]
              );
              await client.query(
                `UPDATE thread_members
                 SET unread_count = unread_count + 1
                 WHERE thread_id = $1 AND user_id <> $2`,
                [threadId, userId]
              );
            }

            const senderRes = await client.query(
              `SELECT display_name FROM users WHERE id = $1 LIMIT 1`,
              [userId]
            );

            return {
              isDuplicate,
              message: {
                id: msgRow.id,
                clientTempId: msgRow.client_temp_id,
                threadId: msgRow.thread_id,
                senderId: msgRow.sender_id,
                senderName: senderRes.rows[0]?.display_name || 'Pengguna SK',
                text: msgRow.text,
                timestamp: Math.round(Number(msgRow.created_at_ms)) || Date.now(),
                status: msgRow.status,
                replyToId: msgRow.reply_to_id ?? undefined,
                ...(msgRow.attachment_json ? { attachment: msgRow.attachment_json } : {}),
              },
            };
          });

          if (!saved) return;

          sendToUser(userId, {
            type: 'message.ack',
            payload: {
              clientTempId: saved.message.clientTempId,
              serverId: saved.message.id,
              status: saved.message.status === 'read' ? 'read' : 'sent',
            },
          });

          if (!saved.isDuplicate) {
            const deliveredUsers = await broadcastToThreadPeers(threadId, userId, {
              type: 'message.new',
              payload: saved.message,
            });

            if (deliveredUsers.length > 0) {
              await query(
                `UPDATE messages SET status = 'delivered' WHERE id = $1 AND status = 'sent'`,
                [saved.message.id]
              );
              sendToUser(userId, {
                type: 'message.ack',
                payload: {
                  clientTempId: saved.message.clientTempId,
                  serverId: saved.message.id,
                  status: 'delivered',
                },
              });
            }
          }
        } else if (parsed.type === 'message.read') {
          const threadId = typeof payload.threadId === 'string' ? payload.threadId.trim() : '';
          if (!isValidUuid(threadId)) return;

          const messageIds = Array.isArray(payload.messageIds)
            ? payload.messageIds.filter((id) => typeof id === 'string' && id.trim()).map((id) => id.trim())
            : [];

          const updatedRows = await withTransaction(async (client) => {
            const memberRes = await client.query(
              `UPDATE thread_members
               SET unread_count = 0
               WHERE thread_id = $1 AND user_id = $2
               RETURNING user_id`,
              [threadId, userId]
            );
            if (memberRes.rowCount === 0) return null;

            const res =
              messageIds.length > 0
                ? await client.query(
                    `UPDATE messages
                     SET status = 'read'
                     WHERE thread_id = $1
                       AND sender_id <> $2
                       AND status <> 'read'
                       AND (id::text = ANY($3::text[]) OR client_temp_id = ANY($3::text[]))
                     RETURNING id, sender_id, client_temp_id`,
                    [threadId, userId, messageIds]
                  )
                : await client.query(
                    `UPDATE messages
                     SET status = 'read'
                     WHERE thread_id = $1 AND sender_id <> $2 AND status <> 'read'
                     RETURNING id, sender_id, client_temp_id`,
                    [threadId, userId]
                  );

            return res.rows;
          });

          if (!updatedRows || updatedRows.length === 0) return;

          /** @type {Map<string, string[]>} */
          const bySender = new Map();
          for (const row of updatedRows) {
            const list = bySender.get(row.sender_id) ?? [];
            list.push(row.client_temp_id);
            bySender.set(row.sender_id, list);
          }

          for (const [senderId, clientTempIds] of bySender.entries()) {
            sendToUser(senderId, {
              type: 'message.read',
              payload: { threadId, clientTempIds, readerId: userId },
            });
          }
        } else if (parsed.type === 'presence.typing') {
          const threadId = typeof payload.threadId === 'string' ? payload.threadId.trim() : '';
          if (!isValidUuid(threadId)) return;

          const memberRes = await query(
            `SELECT u.display_name
             FROM thread_members tm
             INNER JOIN users u ON u.id = tm.user_id
             WHERE tm.thread_id = $1 AND tm.user_id = $2
             LIMIT 1`,
            [threadId, userId]
          );
          if (memberRes.rowCount === 0) return;

          await broadcastToThreadPeers(threadId, userId, {
            type: 'presence.typing',
            payload: {
              threadId,
              userId,
              senderName: memberRes.rows[0]?.display_name || undefined,
              isTyping: Boolean(payload.isTyping),
            },
          });
        }
      } catch (err) {
        console.error('[SK WS] Gagal memproses event WebSocket:', err.message);
        if (
          parsed.type === 'message.send' &&
          typeof payload.clientTempId === 'string' &&
          payload.clientTempId.trim()
        ) {
          sendJson(ws, {
            type: 'message.error',
            payload: {
              clientTempId: payload.clientTempId.trim(),
              threadId: typeof payload.threadId === 'string' ? payload.threadId.trim() : '',
              error: 'Gagal menyimpan pesan di server. Pesan dikembalikan ke antrean.',
            },
          });
        }
      }
    });

    ws.on('close', async () => {
      const currentSet = userSockets.get(userId);
      if (currentSet) {
        currentSet.delete(ws);
        if (currentSet.size === 0) {
          userSockets.delete(userId);
          try {
            const userRes = await query(
              `UPDATE users
               SET is_online = FALSE, last_seen_at = NOW()
               WHERE id = $1
               RETURNING last_seen_at`,
              [userId]
            );
            const lastSeenAtIso =
              userRes.rowCount > 0
                ? new Date(userRes.rows[0].last_seen_at).toISOString()
                : new Date().toISOString();
            await broadcastPresence(userId, false, lastSeenAtIso);
          } catch (err) {
            console.error('[SK WS] Gagal memperbarui status offline:', err.message);
          }
        }
      }
    });
  });

  const heartbeatInterval = setInterval(() => {
    for (const client of wss.clients) {
      if (client.isAlive === false) {
        client.terminate();
        continue;
      }
      client.isAlive = false;
      client.ping();
    }
  }, 30_000);

  wss.on('close', () => {
    clearInterval(heartbeatInterval);
  });

  return wss;
}
