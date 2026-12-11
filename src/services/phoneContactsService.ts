import { Capacitor } from '@capacitor/core';
import type { ContactEntry } from '../types/messaging';
import {
  deduplicateNormalizedPhones,
  isValidNormalizedPhone,
  normalizePhoneNumber,
} from '../utils/phoneUtils';
import {
  matchFirestoreUsersByPhones,
  upsertFirestoreContact,
  type FirestoreUserDirectoryEntry,
} from './firestoreChatService';

export interface DevicePhoneContactEntry {
  displayName: string;
  phoneNumbers: string[];
}

export interface PhoneContactsSyncResult {
  ok: boolean;
  isNativePlatform: boolean;
  permissionDenied?: boolean;
  totalDeviceContacts: number;
  matchedUsers: FirestoreUserDirectoryEntry[];
  savedCount: number;
  message: string;
}

export type ContactsPermissionState = 'granted' | 'limited' | 'denied' | 'prompt';

export interface PhoneContactsAdapter {
  isNativePlatform: () => boolean;
  requestContactsPermission: () => Promise<ContactsPermissionState>;
  readDeviceContacts: () => Promise<DevicePhoneContactEntry[]>;
  matchUsers: (
    normalizedPhones: string[],
    excludeUid: string
  ) => Promise<FirestoreUserDirectoryEntry[]>;
  saveContact: (
    contactUid: string,
    nickname: string,
    originalName?: string,
    phoneNumber?: string
  ) => Promise<void>;
}

export function extractDeviceContactName(nameObj?: {
  display?: string | null;
  given?: string | null;
  middle?: string | null;
  family?: string | null;
}): string {
  const display = nameObj?.display?.trim();
  if (display) return display.slice(0, 80);

  const combined = [nameObj?.given, nameObj?.middle, nameObj?.family]
    .map((part) => (typeof part === 'string' ? part.trim() : ''))
    .filter(Boolean)
    .join(' ');
  return combined.slice(0, 80);
}

function normalizePermissionValue(raw: unknown): ContactsPermissionState {
  if (raw === 'granted' || raw === 'limited' || raw === 'denied') {
    return raw;
  }
  return 'prompt';
}

async function loadCapacitorContactsPlugin() {
  try {
    const mod = await import('@capacitor-community/contacts');
    return mod.Contacts;
  } catch {
    return null;
  }
}

export async function syncDeviceContacts(params: {
  currentUid: string;
  existingContacts: Record<string, ContactEntry>;
  directoryUsers?: FirestoreUserDirectoryEntry[];
  saveContact?: (
    contactUid: string,
    nickname: string,
    originalName?: string,
    phoneNumber?: string
  ) => Promise<void>;
  adapter?: Partial<PhoneContactsAdapter>;
}): Promise<PhoneContactsSyncResult> {
  const isNative =
    params.adapter?.isNativePlatform?.() ?? Capacitor.isNativePlatform();

  if (!isNative) {
    return {
      ok: false,
      isNativePlatform: false,
      totalDeviceContacts: 0,
      matchedUsers: [],
      savedCount: 0,
      message:
        'Sinkronisasi buku telepon otomatis tersedia di aplikasi Android APK SMessaging. Di browser web, Anda tetap dapat mencari dan menambahkan kontak secara manual lewat nomor telepon.',
    };
  }

  let contactsPlugin: Awaited<ReturnType<typeof loadCapacitorContactsPlugin>> = null;
  const ensurePlugin = async () => {
    if (contactsPlugin) return contactsPlugin;
    contactsPlugin = await loadCapacitorContactsPlugin();
    if (!contactsPlugin) {
      throw new Error(
        'Modul kontak perangkat belum tersedia di build aplikasi ini.'
      );
    }
    return contactsPlugin;
  };

  try {
    const permission = params.adapter?.requestContactsPermission
      ? await params.adapter.requestContactsPermission()
      : normalizePermissionValue(
          (await (await ensurePlugin()).requestPermissions())?.contacts
        );

    if (permission !== 'granted' && permission !== 'limited') {
      return {
        ok: false,
        isNativePlatform: true,
        permissionDenied: true,
        totalDeviceContacts: 0,
        matchedUsers: [],
        savedCount: 0,
        message:
          'Izin akses kontak HP ditolak. Aktifkan izin Kontak untuk SMessaging di Pengaturan Android lalu coba lagi.',
      };
    }

    const deviceContacts: DevicePhoneContactEntry[] = params.adapter
      ?.readDeviceContacts
      ? await params.adapter.readDeviceContacts()
      : (
          await (await ensurePlugin()).getContacts({
            projection: { name: true, phones: true },
          })
        ).contacts.map((c) => ({
          displayName: extractDeviceContactName(c.name),
          phoneNumbers: (c.phones ?? [])
            .map((p) => (typeof p.number === 'string' ? p.number.trim() : ''))
            .filter(Boolean),
        }));

    const rawNumbers: string[] = [];
    const deviceNameByPhone = new Map<string, string>();

    for (const entry of deviceContacts) {
      const cleanName = entry.displayName.trim().slice(0, 80);
      for (const rawPhone of entry.phoneNumbers) {
        rawNumbers.push(rawPhone);
        const normalized = normalizePhoneNumber(rawPhone);
        if (
          isValidNormalizedPhone(normalized) &&
          cleanName &&
          !deviceNameByPhone.has(normalized)
        ) {
          deviceNameByPhone.set(normalized, cleanName);
        }
      }
    }

    const uniqueNormalizedPhones = deduplicateNormalizedPhones(rawNumbers);
    if (uniqueNormalizedPhones.length === 0) {
      return {
        ok: true,
        isNativePlatform: true,
        totalDeviceContacts: deviceContacts.length,
        matchedUsers: [],
        savedCount: 0,
        message:
          'Tidak ditemukan nomor telepon valid di buku telepon perangkat Anda.',
      };
    }

    const matchedUsers = params.adapter?.matchUsers
      ? await params.adapter.matchUsers(uniqueNormalizedPhones, params.currentUid)
      : await matchFirestoreUsersByPhones(uniqueNormalizedPhones, {
          excludeUid: params.currentUid,
          directoryUsers: params.directoryUsers,
        });

    if (matchedUsers.length === 0) {
      return {
        ok: true,
        isNativePlatform: true,
        totalDeviceContacts: deviceContacts.length,
        matchedUsers: [],
        savedCount: 0,
        message:
          'Tidak ditemukan nomor buku telepon yang sudah terdaftar aktif di SMessaging.',
      };
    }

    const persistContact =
      params.adapter?.saveContact ??
      params.saveContact ??
      (async (
        contactUid: string,
        nickname: string,
        originalName?: string,
        phoneNumber?: string
      ) => {
        await upsertFirestoreContact(params.currentUid, {
          contactUid,
          nickname,
          originalName,
          phoneNumber,
        });
      });

    let savedCount = 0;
    for (const user of matchedUsers) {
      const normalizedUserPhone =
        user.phoneNormalized ||
        (user.phoneNumber ? normalizePhoneNumber(user.phoneNumber) : '');
      const existing = params.existingContacts[user.uid];
      const deviceName = normalizedUserPhone
        ? deviceNameByPhone.get(normalizedUserPhone)
        : undefined;

      if (existing && existing.nickname.trim() && existing.phoneNumber) {
        continue;
      }

      const resolvedNickname =
        existing?.nickname?.trim() ||
        deviceName ||
        user.displayName?.trim() ||
        normalizedUserPhone ||
        user.phoneNumber ||
        'Kontak SMessaging';

      await persistContact(
        user.uid,
        resolvedNickname,
        user.displayName,
        normalizedUserPhone || user.phoneNumber
      );
      savedCount += 1;
    }

    const message =
      savedCount > 0
        ? `${savedCount} kontak SMessaging berhasil disinkronkan dari buku telepon HP.`
        : `Semua ${matchedUsers.length} kontak SMessaging dari buku telepon HP sudah tersimpan.`;

    return {
      ok: true,
      isNativePlatform: true,
      totalDeviceContacts: deviceContacts.length,
      matchedUsers,
      savedCount,
      message,
    };
  } catch (err) {
    return {
      ok: false,
      isNativePlatform: true,
      totalDeviceContacts: 0,
      matchedUsers: [],
      savedCount: 0,
      message:
        err instanceof Error && err.message
          ? err.message
          : 'Gagal menyinkronkan kontak dari perangkat.',
    };
  }
}
