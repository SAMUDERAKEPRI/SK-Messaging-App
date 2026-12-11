-- Skema PostgreSQL Aplikasi Komunikasi SK
-- Oleh PT Media Samudera Kepri

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone_number TEXT UNIQUE,
  email TEXT UNIQUE,
  display_name TEXT NOT NULL,
  bio TEXT NOT NULL DEFAULT 'Tersedia untuk koordinasi tim di SK',
  avatar_color TEXT NOT NULL DEFAULT 'bg-[#0B4F8A] text-white',
  is_online BOOLEAN NOT NULL DEFAULT FALSE,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT users_identity_check CHECK (phone_number IS NOT NULL OR email IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS otp_challenges (
  id TEXT PRIMARY KEY,
  identity_method TEXT NOT NULL CHECK (identity_method IN ('phone', 'email')),
  identity_value TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ NOT NULL,
  resend_available_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_otp_challenges_identity
  ON otp_challenges (identity_method, identity_value, created_at DESC);

CREATE TABLE IF NOT EXISTS threads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type TEXT NOT NULL CHECK (type IN ('private', 'group')),
  is_group BOOLEAN NOT NULL DEFAULT FALSE,
  title TEXT,
  subtitle TEXT,
  direct_key TEXT UNIQUE,
  avatar_color TEXT NOT NULL DEFAULT 'bg-[#0B4F8A] text-white',
  last_message_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE threads ADD COLUMN IF NOT EXISTS is_group BOOLEAN NOT NULL DEFAULT FALSE;
UPDATE threads SET is_group = TRUE WHERE type = 'group' AND is_group = FALSE;

CREATE TABLE IF NOT EXISTS thread_members (
  thread_id UUID NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'member')),
  unread_count INTEGER NOT NULL DEFAULT 0,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (thread_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_thread_members_user
  ON thread_members (user_id, thread_id);

CREATE TABLE IF NOT EXISTS messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_temp_id TEXT NOT NULL,
  thread_id UUID NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  text TEXT NOT NULL DEFAULT '',
  attachment_json JSONB,
  reply_to_id UUID REFERENCES messages(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'sent' CHECK (status IN ('sent', 'delivered', 'read')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE messages ADD COLUMN IF NOT EXISTS attachment_json JSONB;

-- Indeks unik anti-duplikasi untuk mencegah pesan ganda saat antrean offline dikirim ulang
CREATE UNIQUE INDEX IF NOT EXISTS idx_messages_sender_client_temp_id
  ON messages (sender_id, client_temp_id);

CREATE INDEX IF NOT EXISTS idx_messages_thread_created_at
  ON messages (thread_id, created_at DESC);
