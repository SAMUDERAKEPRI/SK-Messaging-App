/**
 * Skema data inti SMessaging — Global Connection (Oleh PT Media Samudera Kepri).
 * Diselaraskan langsung dengan Firebase Authentication & Cloud Firestore.
 */

export type IdentityMethod = 'email' | 'phone' | 'anonymous';

export type ConnectionMode = 'firebase' | 'simulasi_lokal';

export type NetworkState = 'online' | 'reconnecting' | 'offline';

export type MessageStatus = 'queued' | 'sending' | 'sent' | 'delivered' | 'read';

export type ThreadType = 'private' | 'group';

export type ThreadFilter = 'all' | 'unread' | 'group';

export type UserRole = 'admin' | 'member';

export type UserAccountStatus = 'pending' | 'active' | 'suspended';

export type RegistrationMode =
  | 'manual_verified'
  | 'auto_after_email_verification'
  | 'closed';

export interface SponsorConfig {
  enabled: boolean;
  pillLabel: string;
  title: string;
  description: string;
  ctaLabel?: string;
  ctaUrl?: string;
}

export interface GlobalAnnouncement {
  id: string;
  title: string;
  body: string;
  type: 'info' | 'warning' | 'release';
  active: boolean;
  createdBy?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface AppGlobalConfig {
  allowRegistration: boolean;
  registrationMode: RegistrationMode;
  maintenanceMode: boolean;
  apkVersionLabel?: string;
  apkDownloadUrl?: string;
  sponsorConfig?: SponsorConfig;
  updatedAt?: string;
}

export const QUICK_REACTION_EMOJIS = ['👍', '❤️', '😂', '😮', '🙏', '👏'] as const;

export type QuickReactionEmoji = (typeof QUICK_REACTION_EMOJIS)[number];

export interface MessageAttachment {
  kind: 'image' | 'file';
  dataUrl: string;
  downloadUrl?: string;
  storagePath?: string;
  mimeType: string;
  fileName: string;
  sizeBytes: number;
  width?: number;
  height?: number;
}

export interface MessageLinkPreview {
  url: string;
  domain: string;
  title: string;
  description?: string;
  imageUrl?: string;
  siteName?: string;
  status?: 'ready' | 'fallback';
}

export interface MessageStatusReply {
  statusId: string;
  statusType: StatusMediaType;
  text?: string;
  mediaUrl?: string;
  bgColor?: string;
  authorName: string;
}

export type StatusReplyMetadata = MessageStatusReply;

export interface MessageE2eePayload {
  v: 1;
  iv: string;
  ct: string;
  senderPublicKey: string;
  recipientPublicKey?: string;
}

export type MessageReactions = Record<string, string[]>;

export interface ServerConfig {
  mode: ConnectionMode;
  firebaseProjectId: string;
}

export interface UserProfile {
  id: string;
  displayName: string;
  bio: string;
  phoneNumber?: string;
  phoneNormalized?: string;
  email?: string;
  photoURL?: string;
  avatarColor: string;
  role: UserRole;
  status: UserAccountStatus;
  isOnline?: boolean;
  lastSeenAt?: string;
  authProvider?: 'email' | 'google' | 'anonymous';
  emailVerified?: boolean;
  countryCode?: string;
  countryName?: string;
  e2eePublicKey?: string;
  createdAt: string;
}

export interface AuthSession {
  token: string;
  userId: string;
  identityMethod: IdentityMethod;
  identityValue: string;
  issuedAt: number;
  expiresAt: number;
  mode: ConnectionMode;
}

export interface ThreadMember {
  id: string;
  displayName: string;
  phoneNumber?: string;
  avatarColor?: string;
  isOnline?: boolean;
  lastSeenAt?: string;
  role?: string;
}

export interface ContactEntry {
  contactUid: string;
  nickname: string;
  originalName?: string;
  phoneNumber?: string;
  updatedAt?: string;
}

export interface ChatThread {
  id: string;
  type: ThreadType;
  title: string;
  originalTitle?: string;
  subtitle?: string;
  participantCount?: number;
  participantIds?: string[];
  createdBy?: string;
  ownerId?: string;
  peerUserId?: string;
  avatarColor: string;
  isOnline: boolean;
  isTyping: boolean;
  typingUserName?: string;
  lastSeenAt?: string;
  lastSeenLabel: string;
  unreadCount: number;
  lastMessageAt: number;
  lastMessageText?: string;
  lastMessageSenderId?: string;
  members?: ThreadMember[];
  /** Petunjuk konteks untuk simulasi balasan otomatis saat mode simulasi_lokal aktif. */
  roleTag?: string;
}

export interface ChatMessage {
  id: string;
  clientTempId: string;
  threadId: string;
  senderId: string;
  senderName: string;
  text: string;
  timestamp: number;
  status: MessageStatus;
  replyToId?: string;
  statusReply?: MessageStatusReply;
  attachment?: MessageAttachment;
  linkPreview?: MessageLinkPreview;
  e2ee?: MessageE2eePayload;
  e2eeDecryptionFailed?: boolean;
  reactions?: MessageReactions;
  uploadProgress?: number;
  uploadError?: string;
  isSystem?: boolean;
}

export interface UserAppPreferences {
  notificationsAndSound: boolean;
  showOnlineStatus: boolean;
  dataSaverMode: boolean;
  language?: 'id' | 'en';
}

export type CallType = 'audio' | 'video';

export type CallStatus = 'ringing' | 'accepted' | 'rejected' | 'ended' | 'missed';

export interface CallSessionDescription {
  type: 'offer' | 'answer';
  sdp: string;
}

export interface CallRecord {
  id: string;
  callerId: string;
  callerName: string;
  callerPhotoURL?: string;
  calleeId: string;
  calleeName: string;
  callType: CallType;
  status: CallStatus;
  offer?: CallSessionDescription | null;
  answer?: CallSessionDescription | null;
  createdAt?: number;
  updatedAt?: number;
  endedAt?: number;
}

export interface CallIceCandidate {
  candidate: string;
  sdpMid?: string | null;
  sdpMLineIndex?: number | null;
  senderId: string;
}

export type CallDirection = 'outgoing' | 'incoming';

export interface CallHistoryEntry {
  id: string;
  callType: CallType;
  direction: CallDirection;
  status: CallStatus;
  peerId: string;
  peerName: string;
  peerAvatarColor: string;
  peerPhotoUrl?: string;
  startedAt: number;
  endedAt?: number;
  durationSeconds?: number;
  source: 'firebase' | 'local';
}

export interface ScheduledCallEntry {
  id: string;
  title: string;
  peerId: string;
  peerName: string;
  peerAvatarColor: string;
  peerPhotoUrl?: string;
  callType: CallType;
  scheduledFor: number;
  createdAt: number;
}

export type StatusMediaType = 'text' | 'image' | 'video';

export type StatusFontStyle = 'sans' | 'serif' | 'display' | 'mono';

export interface StatusViewerEntry {
  viewerId: string;
  viewerName: string;
  viewerAvatarColor: string;
  viewerPhotoUrl?: string;
  viewedAt: number;
}

export interface UserStatusItem {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatarColor: string;
  authorPhotoUrl?: string;
  mediaType: StatusMediaType;
  text?: string;
  bgStyle?: string;
  fontStyle?: StatusFontStyle;
  mediaDataUrl?: string;
  caption?: string;
  createdAt: number;
  expiresAt: number;
  isOwn?: boolean;
  viewedByMe?: boolean;
}

export interface FeedbackEntry {
  id: string;
  kind: 'bug' | 'suggestion';
  title: string;
  details: string;
  createdAt: string;
  reporterUid?: string;
  reporterName: string;
  appVersion: string;
  platform: string;
  syncedToFirebase?: boolean;
}

export interface PersistedMessagingState {
  version: number;
  session: AuthSession | null;
  profile: UserProfile | null;
  threads: ChatThread[];
  messages: ChatMessage[];
  contacts?: Record<string, ContactEntry>;
  activeThreadId: string | null;
  networkState: NetworkState;
  serverConfig: ServerConfig;
  preferences?: UserAppPreferences;
}
