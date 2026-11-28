import express from 'express';
import { query, withTransaction } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { normalizePhoneValue } from './auth.js';
import {
  formatGroupPresenceLabel,
  formatServerLastSeenLabel,
  normalizeGroupCreationPayload,
} from '../utils/threadUtils.js';

const router = express.Router();
router.use(requireAuth);

const GROUP_AVATAR_COLORS = [
  'bg-[#0B4F8A] text-white',
  'bg-indigo-700 text-white',
  'bg-emerald-700 text-white',
  'bg-sky-700 text-white',
  'bg-amber-700 text-white',
];

function pickGroupAvatarColor(title) {
  let hash = 0;
  for (let i = 0; i < title.length; i += 1) {
    hash = (hash * 31 + title.charCodeAt(i)) >>> 0;
  }
  return GROUP_AVATAR_COLORS[hash % GROUP_AVATAR_COLORS.length];
}

function mapMemberRow(row) {
  return {
    id: row.id,
    displayName: row.display_name,
    phoneNumber: row.phone_number ?? undefined,
    avatarColor: row.avatar_color,
    isOnline: Boolean(row.is_online),
    lastSeenAt: row.last_seen_at ? new Date(row.last_seen_at).toISOString() : undefined,
    role: row.role,
  };
}

function mapThreadRow(row, members) {
  const isGroup = Boolean(row.is_group) || row.type === 'group';
  const participantCount = Number(row.participant_count) || 1;
  const onlineCount = Number(row.online_peer_count) || 0;
  const peerLastSeenIso = row.peer_last_seen_at
    ? new Date(row.peer_last_seen_at).toISOString()
    : undefined;

  return {
    id: row.id,
    type: isGroup ? 'group' : 'private',
    title: !isGroup
      ? row.peer_name && row.peer_name !== 'Pengguna SK'
        ? row.peer_name
        : row.peer_phone || row.title || 'Kontak SK'
      : row.title || 'Grup SK',
    subtitle: !isGroup ? row.peer_phone || row.subtitle || undefined : row.subtitle || undefined,
    participantCount,
    avatarColor: !isGroup
      ? row.peer_avatar_color || row.avatar_color
      : row.avatar_color,
    isOnline: !isGroup ? Boolean(row.peer_online) : onlineCount > 0,
    isTyping: false,
    lastSeenAt: !isGroup ? peerLastSeenIso : undefined,
    lastSeenLabel: !isGroup
      ? formatServerLastSeenLabel(Boolean(row.peer_online), peerLastSeenIso)
      : formatGroupPresenceLabel(participantCount, onlineCount),
    unreadCount: Number(row.unread_count) || 0,
    lastMessageAt: Math.round(Number(row.last_message_at_ms)) || Date.now(),
    ...(members ? { members } : {}),
  };
}

async function fetchThreadMembers(client, threadId) {
  const membersRes = await client.query(
    `SELECT u.id, u.display_name, u.phone_number, u.avatar_color, u.is_online, u.last_seen_at, tm.role
     FROM thread_members tm
     INNER JOIN users u ON u.id = tm.user_id
     WHERE tm.thread_id = $1
     ORDER BY CASE tm.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, u.display_name ASC`,
    [threadId]
  );
  return membersRes.rows.map(mapMemberRow);
}

async function fetchFormattedThreadForUser(client, threadId, currentUserId, includeMembers = false) {
  const res = await client.query(
    `SELECT
       t.id,
       t.type,
       t.is_group,
       t.title,
       t.subtitle,
       t.avatar_color,
       EXTRACT(EPOCH FROM t.last_message_at) * 1000 AS last_message_at_ms,
       tm.unread_count,
       (SELECT COUNT(*)::int FROM thread_members tm_cnt WHERE tm_cnt.thread_id = t.id) AS participant_count,
       (
         SELECT COUNT(*)::int
         FROM thread_members tm_on
         INNER JOIN users u_on ON u_on.id = tm_on.user_id
         WHERE tm_on.thread_id = t.id AND tm_on.user_id <> $1 AND u_on.is_online = TRUE
       ) AS online_peer_count,
       peer.id AS peer_id,
       peer.display_name AS peer_name,
       peer.phone_number AS peer_phone,
       peer.avatar_color AS peer_avatar_color,
       peer.is_online AS peer_online,
       peer.last_seen_at AS peer_last_seen_at
     FROM threads t
     INNER JOIN thread_members tm
       ON tm.thread_id = t.id AND tm.user_id = $1
     LEFT JOIN LATERAL (
       SELECT u.id, u.display_name, u.phone_number, u.avatar_color, u.is_online, u.last_seen_at
       FROM thread_members tm_other
       INNER JOIN users u ON u.id = tm_other.user_id
       WHERE tm_other.thread_id = t.id AND tm_other.user_id <> $1
       LIMIT 1
     ) peer ON (t.type = 'private' AND t.is_group = FALSE)
     WHERE t.id = $2
     LIMIT 1`,
    [currentUserId, threadId]
  );

  if (res.rowCount === 0) return null;
  const members = includeMembers ? await fetchThreadMembers(client, threadId) : undefined;
  return mapThreadRow(res.rows[0], members);
}

router.get('/', async (req, res) => {
  try {
    const userId = req.auth.userId;
    const result = await query(
      `SELECT
         t.id,
         t.type,
         t.is_group,
         t.title,
         t.subtitle,
         t.avatar_color,
         EXTRACT(EPOCH FROM t.last_message_at) * 1000 AS last_message_at_ms,
         tm.unread_count,
         (SELECT COUNT(*)::int FROM thread_members tm_cnt WHERE tm_cnt.thread_id = t.id) AS participant_count,
         (
           SELECT COUNT(*)::int
           FROM thread_members tm_on
           INNER JOIN users u_on ON u_on.id = tm_on.user_id
           WHERE tm_on.thread_id = t.id AND tm_on.user_id <> $1 AND u_on.is_online = TRUE
         ) AS online_peer_count,
         peer.display_name AS peer_name,
         peer.phone_number AS peer_phone,
         peer.avatar_color AS peer_avatar_color,
         peer.is_online AS peer_online,
         peer.last_seen_at AS peer_last_seen_at
       FROM threads t
       INNER JOIN thread_members tm
         ON tm.thread_id = t.id AND tm.user_id = $1
       LEFT JOIN LATERAL (
         SELECT u.display_name, u.phone_number, u.avatar_color, u.is_online, u.last_seen_at
         FROM thread_members tm_other
         INNER JOIN users u ON u.id = tm_other.user_id
         WHERE tm_other.thread_id = t.id AND tm_other.user_id <> $1
         LIMIT 1
       ) peer ON (t.type = 'private' AND t.is_group = FALSE)
       ORDER BY t.last_message_at DESC`,
      [userId]
    );

    const threads = result.rows.map((row) => mapThreadRow(row));
    return res.status(200).json({ threads });
  } catch (err) {
    console.error('[SK Threads] Gagal memuat daftar obrolan:', err);
    return res.status(500).json({ error: 'Gagal memuat daftar obrolan.' });
  }
});

router.post('/direct', async (req, res) => {
  try {
    const currentUserId = req.auth.userId;
    const normalizedPhone = normalizePhoneValue(req.body?.phoneNumber);
    const contactName =
      typeof req.body?.displayName === 'string'
        ? req.body.displayName.trim().slice(0, 60)
        : '';

    if (!normalizedPhone) {
      return res.status(400).json({
        error: 'Nomor HP tujuan tidak valid. Gunakan format seperti +6281234567890.',
      });
    }

    const thread = await withTransaction(async (client) => {
      const selfRes = await client.query(
        `SELECT id, phone_number FROM users WHERE id = $1 LIMIT 1`,
        [currentUserId]
      );
      if (selfRes.rowCount === 0) {
        return { errorStatus: 404, error: 'Akun pengguna tidak ditemukan.' };
      }
      if (selfRes.rows[0].phone_number === normalizedPhone) {
        return { errorStatus: 400, error: 'Tidak dapat memulai obrolan langsung dengan nomor sendiri.' };
      }

      const peerRes = await client.query(
        `SELECT id FROM users WHERE phone_number = $1 LIMIT 1`,
        [normalizedPhone]
      );

      let peerUserId;
      if (peerRes.rowCount > 0) {
        peerUserId = peerRes.rows[0].id;
      } else {
        const insertedPeer = await client.query(
          `INSERT INTO users (phone_number, display_name, avatar_color)
           VALUES ($1, $2, 'bg-sky-700 text-white')
           RETURNING id`,
          [normalizedPhone, contactName || normalizedPhone]
        );
        peerUserId = insertedPeer.rows[0].id;
      }

      const directKey = [currentUserId, peerUserId].sort().join(':');
      const existingThread = await client.query(
        `SELECT id FROM threads WHERE direct_key = $1 LIMIT 1`,
        [directKey]
      );

      let threadId;
      if (existingThread.rowCount > 0) {
        threadId = existingThread.rows[0].id;
      } else {
        const created = await client.query(
          `INSERT INTO threads (type, is_group, direct_key, avatar_color)
           VALUES ('private', FALSE, $1, 'bg-sky-700 text-white')
           RETURNING id`,
          [directKey]
        );
        threadId = created.rows[0].id;

        await client.query(
          `INSERT INTO thread_members (thread_id, user_id, role)
           VALUES ($1, $2, 'member'), ($1, $3, 'member')
           ON CONFLICT DO NOTHING`,
          [threadId, currentUserId, peerUserId]
        );
      }

      const formatted = await fetchFormattedThreadForUser(client, threadId, currentUserId);
      return { thread: formatted };
    });

    if (thread.error) {
      return res.status(thread.errorStatus).json({ error: thread.error });
    }

    return res.status(200).json({ thread: thread.thread });
  } catch (err) {
    console.error('[SK Threads] Gagal memulai obrolan langsung:', err);
    return res.status(500).json({ error: 'Gagal membuat obrolan baru.' });
  }
});

router.post('/group', async (req, res) => {
  try {
    const currentUserId = req.auth.userId;
    const validation = normalizeGroupCreationPayload(req.body, normalizePhoneValue);
    if (!validation.valid) {
      return res.status(400).json({ error: validation.error });
    }

    const result = await withTransaction(async (client) => {
      const selfRes = await client.query(
        `SELECT id, phone_number FROM users WHERE id = $1 LIMIT 1`,
        [currentUserId]
      );
      if (selfRes.rowCount === 0) {
        return { errorStatus: 404, error: 'Akun pengguna tidak ditemukan.' };
      }

      const selfPhone = selfRes.rows[0].phone_number;
      const candidatePhones = validation.phones.filter((phone) => phone !== selfPhone);

      if (candidatePhones.length === 0) {
        return {
          errorStatus: 400,
          error: 'Masukkan minimal 1 nomor HP anggota selain nomor akun Anda sendiri.',
        };
      }

      const usersRes = await client.query(
        `SELECT id, phone_number FROM users WHERE phone_number = ANY($1::text[])`,
        [candidatePhones]
      );

      const matchedByPhone = new Map();
      for (const row of usersRes.rows) {
        if (row.phone_number) {
          matchedByPhone.set(row.phone_number, row.id);
        }
      }

      const unregisteredPhones = candidatePhones.filter((phone) => !matchedByPhone.has(phone));
      const validMemberIds = Array.from(matchedByPhone.values()).filter(
        (id) => id !== currentUserId
      );

      if (validMemberIds.length === 0) {
        return {
          errorStatus: 400,
          error: 'Belum ada nomor HP anggota yang terdaftar di SK.',
          unregisteredPhones,
        };
      }

      const avatarColor = pickGroupAvatarColor(validation.title);
      const subtitle = validation.subtitle || 'Grup SK';

      const createdThreadRes = await client.query(
        `INSERT INTO threads (type, is_group, title, subtitle, avatar_color)
         VALUES ('group', TRUE, $1, $2, $3)
         RETURNING id`,
        [validation.title, subtitle, avatarColor]
      );
      const threadId = createdThreadRes.rows[0].id;

      await client.query(
        `INSERT INTO thread_members (thread_id, user_id, role)
         VALUES ($1, $2, 'owner')
         ON CONFLICT DO NOTHING`,
        [threadId, currentUserId]
      );

      for (const memberId of validMemberIds) {
        await client.query(
          `INSERT INTO thread_members (thread_id, user_id, role)
           VALUES ($1, $2, 'member')
           ON CONFLICT DO NOTHING`,
          [threadId, memberId]
        );
      }

      const formattedThread = await fetchFormattedThreadForUser(
        client,
        threadId,
        currentUserId,
        true
      );
      return {
        thread: formattedThread,
        members: formattedThread?.members ?? [],
        unregisteredPhones,
      };
    });

    if (result.error) {
      return res.status(result.errorStatus).json({
        error: result.error,
        ...(result.unregisteredPhones ? { unregisteredPhones: result.unregisteredPhones } : {}),
      });
    }

    return res.status(201).json({
      thread: result.thread,
      members: result.members,
      unregisteredPhones: result.unregisteredPhones,
    });
  } catch (err) {
    console.error('[SK Threads] Gagal membuat grup baru:', err);
    return res.status(500).json({ error: 'Gagal membuat grup obrolan baru.' });
  }
});

router.get('/:threadId/messages', async (req, res) => {
  try {
    const userId = req.auth.userId;
    const { threadId } = req.params;
    const uuidPattern =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uuidPattern.test(threadId)) {
      return res.status(400).json({ error: 'Format ID obrolan tidak valid.' });
    }

    const memberCheck = await query(
      `SELECT 1 FROM thread_members WHERE thread_id = $1 AND user_id = $2 LIMIT 1`,
      [threadId, userId]
    );
    if (memberCheck.rowCount === 0) {
      return res.status(403).json({ error: 'Anda tidak memiliki akses ke obrolan ini.' });
    }

    const rawLimit = Number.parseInt(String(req.query.limit ?? '60'), 10);
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 150) : 60;

    const msgRes = await query(
      `SELECT
         m.id,
         m.client_temp_id,
         m.thread_id,
         m.sender_id,
         u.display_name AS sender_name,
         m.text,
         m.attachment_json,
         m.reply_to_id,
         m.status,
         EXTRACT(EPOCH FROM m.created_at) * 1000 AS created_at_ms
       FROM messages m
       INNER JOIN users u ON u.id = m.sender_id
       WHERE m.thread_id = $1
       ORDER BY m.created_at DESC
       LIMIT $2`,
      [threadId, limit]
    );

    const messages = msgRes.rows.reverse().map((row) => ({
      id: row.id,
      clientTempId: row.client_temp_id,
      threadId: row.thread_id,
      senderId: row.sender_id,
      senderName: row.sender_name,
      text: row.text,
      timestamp: Math.round(Number(row.created_at_ms)) || Date.now(),
      status: row.status,
      replyToId: row.reply_to_id ?? undefined,
      ...(row.attachment_json ? { attachment: row.attachment_json } : {}),
    }));

    return res.status(200).json({ messages });
  } catch (err) {
    console.error('[SK Threads] Gagal memuat riwayat pesan:', err);
    return res.status(500).json({ error: 'Gagal memuat riwayat pesan.' });
  }
});

export default router;
