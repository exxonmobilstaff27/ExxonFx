import { initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  initializeFirestore,
  doc,
  getDocFromServer,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = initializeFirestore(
  app,
  {
    experimentalForceLongPolling: true,
  },
  firebaseConfig.firestoreDatabaseId
);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const GMAIL_SEND_SCOPE = 'https://www.googleapis.com/auth/gmail.send';

export const GOOGLE_DRIVE_SCOPES = [
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/drive.activity',
  'https://www.googleapis.com/auth/drive.activity.readonly',
  'https://www.googleapis.com/auth/drive.appdata',
  'https://www.googleapis.com/auth/drive.apps.readonly',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.install',
  'https://www.googleapis.com/auth/drive.meet.readonly',
  'https://www.googleapis.com/auth/drive.metadata',
  'https://www.googleapis.com/auth/drive.metadata.readonly',
  'https://www.googleapis.com/auth/drive.photos.readonly',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/drive.scripts',
] as const;

// Dedicated provider for administrators enabling direct customer Gmail alerts.
// Keeps standard customer sign-in free of unnecessary Gmail permissions.
const googleGmailProvider = new GoogleAuthProvider();
googleGmailProvider.addScope(GMAIL_SEND_SCOPE);
googleGmailProvider.setCustomParameters({ prompt: 'select_account' });

// Dedicated provider for Google Drive Vault features (preserves Gmail scope as well).
const googleDriveProvider = new GoogleAuthProvider();
googleDriveProvider.addScope(GMAIL_SEND_SCOPE);
GOOGLE_DRIVE_SCOPES.forEach((scope) => googleDriveProvider.addScope(scope));
googleDriveProvider.setCustomParameters({ prompt: 'select_account' });

// In-memory only OAuth access token caches (never stored in localStorage/sessionStorage).
let cachedGmailAccessToken: string | null = null;
let cachedDriveAccessToken: string | null = null;

export const BOOTSTRAP_ADMIN_EMAIL = 'exxonmobilstaff27@gmail.com';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function buildFirestoreErrorInfo(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  return {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo = buildFirestoreErrorInfo(error, operationType, path);
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(retryCount = 0): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    const message = error instanceof Error ? error.message : String(error);

    // permission-denied proves the Firestore backend is reachable and enforcing rules.
    if (code === 'permission-denied' || message.includes('Missing or insufficient permissions')) {
      return;
    }

    const isTransientOffline =
      code === 'unavailable' || message.toLowerCase().includes('the client is offline');

    if (isTransientOffline && retryCount < 2) {
      window.setTimeout(() => {
        void testConnection(retryCount + 1);
      }, 2500 * (retryCount + 1));
      return;
    }

    if (isTransientOffline && typeof navigator !== 'undefined' && navigator.onLine !== false) {
      console.warn(
        'Cloud Firestore backend is temporarily unreachable. Retrying automatically when connectivity recovers.'
      );
    }
  }
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function connectGmailForAdmin(): Promise<{ user: User; accessToken: string }> {
  const result = await signInWithPopup(auth, googleGmailProvider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error('Could not obtain Gmail sending permission from Google.');
  }
  cachedGmailAccessToken = credential.accessToken;
  return { user: result.user, accessToken: cachedGmailAccessToken };
}

export function getGmailAccessToken(): string | null {
  return cachedGmailAccessToken;
}

export function hasGmailAccessToken(): boolean {
  return Boolean(cachedGmailAccessToken);
}

export function clearGmailAccessToken(): void {
  cachedGmailAccessToken = null;
}

export async function connectGoogleDrive(): Promise<{ user: User; accessToken: string }> {
  const result = await signInWithPopup(auth, googleDriveProvider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error('Could not obtain Google Drive permission from Google.');
  }
  cachedDriveAccessToken = credential.accessToken;
  return { user: result.user, accessToken: cachedDriveAccessToken };
}

export function getDriveAccessToken(): string | null {
  return cachedDriveAccessToken;
}

export function hasDriveAccessToken(): boolean {
  return Boolean(cachedDriveAccessToken);
}

export function clearDriveAccessToken(): void {
  cachedDriveAccessToken = null;
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  const result = await signInWithEmailAndPassword(auth, email.trim(), password);
  return result.user;
}

export async function signUpWithEmail(
  email: string,
  password: string,
  displayName: string
): Promise<{ user: User; verificationSent: boolean }> {
  const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
  if (displayName.trim()) {
    try {
      await updateProfile(result.user, { displayName: displayName.trim().slice(0, 100) });
    } catch {
      // Non-blocking: Firestore profile document stores displayName authoritatively.
    }
  }
  let verificationSent = false;
  try {
    await sendEmailVerification(result.user);
    verificationSent = true;
  } catch {
    // Rate-limit or SMTP error must not abort account creation; user can resend later.
    verificationSent = false;
  }
  return { user: result.user, verificationSent };
}

export async function resetPasswordWithEmail(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function resendVerificationEmail(user: User): Promise<void> {
  await sendEmailVerification(user);
}

export async function signOutUser(): Promise<void> {
  cachedGmailAccessToken = null;
  cachedDriveAccessToken = null;
  await firebaseSignOut(auth);
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    void testConnection(0);
  });
  void testConnection(0);
}
