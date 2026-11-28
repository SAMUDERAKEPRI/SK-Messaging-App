import { firebaseConfig, isFirebaseConfigured, missingFirebaseEnvVars } from '../lib/firebase';
import type { ConnectionMode, ServerConfig } from '../types/messaging';

function readStaticConnectionMode(): string | undefined {
  try {
    const val = import.meta.env.VITE_CONNECTION_MODE;
    return typeof val === 'string' && val.trim().length > 0 ? val.trim() : undefined;
  } catch {
    return undefined;
  }
}

function resolveDefaultMode(): ConnectionMode {
  const raw = readStaticConnectionMode();
  if (raw === 'simulasi_lokal') return 'simulasi_lokal';
  if (raw === 'firebase') return isFirebaseConfigured ? 'firebase' : 'simulasi_lokal';
  return isFirebaseConfigured ? 'firebase' : 'simulasi_lokal';
}

export const DEFAULT_SERVER_CONFIG: ServerConfig = {
  mode: resolveDefaultMode(),
  firebaseProjectId: firebaseConfig.projectId || 'com-samuderakepri',
};

export function validateFirebaseServerConfig(config: ServerConfig): {
  valid: boolean;
  errors: { mode?: string };
} {
  if (config.mode === 'firebase' && !isFirebaseConfigured) {
    return {
      valid: false,
      errors: {
        mode: `Variabel environment Firebase belum lengkap (${missingFirebaseEnvVars.join(', ')}).`,
      },
    };
  }
  return { valid: true, errors: {} };
}
