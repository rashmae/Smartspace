import {
  getStorage,
  ref,
  uploadBytesResumable,
  getDownloadURL,
  getBlob,
  deleteObject,
  type FirebaseStorage,
} from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';
import { app, auth } from './firebase';
import { BookingAttachment } from '../types';
import { validateUploadedFile } from '../utils/securityValidation';

export const MAX_BOOKING_ATTACHMENT_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_BOOKING_ATTACHMENTS_PER_REQUEST = 3;
export const ALLOWED_BOOKING_ATTACHMENT_EXTENSIONS = ['.pdf', '.jpg', '.jpeg', '.png'];

const UPLOAD_TIMEOUT_MS = 18000;

export class StorageUnavailableError extends Error {
  public readonly code: string;
  public readonly setupRequired: boolean;

  constructor(message: string, code = 'storage/not-configured', setupRequired = true) {
    super(message);
    this.name = 'StorageUnavailableError';
    this.code = code;
    this.setupRequired = setupRequired;
  }
}

export function isStorageConfiguredInConfig(): boolean {
  const bucket =
    typeof firebaseConfig.storageBucket === 'string'
      ? firebaseConfig.storageBucket.trim()
      : '';
  return bucket.length > 0;
}

function getConfiguredStorage(): FirebaseStorage {
  if (!isStorageConfiguredInConfig()) {
    throw new StorageUnavailableError(
      'Firebase Storage bucket is not configured in firebase-applet-config.json.',
      'storage/not-configured',
      true
    );
  }
  const storage = getStorage(app);
  // Fail fast (~12s) instead of hanging up to 10 minutes if Storage is not initialized in Console.
  storage.maxUploadRetryTime = 12000;
  storage.maxOperationRetryTime = 12000;
  return storage;
}

export function formatStorageFailureMessage(err: unknown): {
  message: string;
  setupRequired: boolean;
  code: string;
} {
  if (err instanceof StorageUnavailableError) {
    return {
      message: err.message,
      setupRequired: err.setupRequired,
      code: err.code,
    };
  }

  const rawCode =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const rawMessage = err instanceof Error ? err.message : String(err || '');

  if (
    rawCode === 'storage/bucket-not-found' ||
    rawCode === 'storage/project-not-found' ||
    /bucket.*does not exist|not configured|404/i.test(rawMessage)
  ) {
    return {
      code: rawCode || 'storage/bucket-not-found',
      setupRequired: true,
      message:
        'Firebase Storage is not initialized yet for this project. Enable Storage in Firebase Console (Build → Storage → Get started) and deploy storage.rules before uploading attachments.',
    };
  }

  if (
    rawCode === 'storage/unauthorized' ||
    rawCode === 'storage/unauthenticated' ||
    /permission|unauthorized|403/i.test(rawMessage)
  ) {
    return {
      code: rawCode || 'storage/unauthorized',
      setupRequired: true,
      message:
        'Firebase Storage rejected the upload (missing storage.rules deployment or unverified account). Deploy storage.rules via "firebase deploy --only storage" and ensure you are signed in with a verified email.',
    };
  }

  if (rawCode === 'storage/retry-limit-exceeded' || /timed out|network|cors/i.test(rawMessage)) {
    return {
      code: rawCode || 'storage/retry-limit-exceeded',
      setupRequired: true,
      message:
        'Upload timed out while contacting Firebase Storage. Confirm Firebase Storage is enabled in the Firebase Console and storage.rules + bucket CORS are configured.',
    };
  }

  return {
    code: rawCode || 'storage/unknown',
    setupRequired: false,
    message: rawMessage || 'Unable to upload attachment to Firebase Storage.',
  };
}

export interface ValidatedAttachmentFile {
  valid: boolean;
  error?: string;
  contentType?: 'application/pdf' | 'image/jpeg' | 'image/png';
  sha256Hex?: string;
  safeFilename?: string;
}

export async function validateBookingAttachmentFile(
  file: File
): Promise<ValidatedAttachmentFile> {
  const res = await validateUploadedFile(file, {
    maxBytes: MAX_BOOKING_ATTACHMENT_BYTES,
    allowedExtensions: ALLOWED_BOOKING_ATTACHMENT_EXTENSIONS,
  });

  if (!res.valid || !res.detectedType || !res.sha256Hex || !res.safeFilename) {
    return {
      valid: false,
      error: res.error || 'Only PDF, JPG, and PNG files up to 5 MB are allowed.',
    };
  }

  if (
    res.detectedType !== 'application/pdf' &&
    res.detectedType !== 'image/jpeg' &&
    res.detectedType !== 'image/png'
  ) {
    return {
      valid: false,
      error: 'Unsupported attachment format. Allowed types: PDF, JPG, PNG (max 5 MB).',
    };
  }

  return {
    valid: true,
    contentType: res.detectedType,
    sha256Hex: res.sha256Hex,
    safeFilename: res.safeFilename,
  };
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export async function uploadBookingAttachment(params: {
  file: File;
  institutionId: string;
  facilityId: string;
  bookingId: string;
  onProgress?: (percent: number) => void;
}): Promise<BookingAttachment> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new StorageUnavailableError(
      'You must sign in with a verified institutional account to upload booking attachments.',
      'storage/unauthenticated',
      false
    );
  }

  const validation = await validateBookingAttachmentFile(params.file);
  if (
    !validation.valid ||
    !validation.contentType ||
    !validation.sha256Hex ||
    !validation.safeFilename
  ) {
    throw new Error(validation.error || 'Attachment validation failed.');
  }

  const storage = getConfiguredStorage();
  const attId = `att_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const safeName = validation.safeFilename;
  const storagePath = `booking-attachments/${params.institutionId}/${params.facilityId}/${params.bookingId}/${attId}_${safeName}`;
  const storageRef = ref(storage, storagePath);

  const uploadTask = uploadBytesResumable(storageRef, params.file, {
    contentType: validation.contentType,
    customMetadata: {
      ownerUid: user.uid,
      ownerEmail: (user.email || '').trim().toLowerCase(),
      institutionId: params.institutionId,
      facilityId: params.facilityId,
      bookingId: params.bookingId,
      originalName: safeName,
      sha256Hex: validation.sha256Hex,
    },
  });

  await new Promise<void>((resolve, reject) => {
    let settled = false;
    const timeoutId = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      try {
        uploadTask.cancel();
      } catch {
        // ignore cancel failure
      }
      reject(
        new StorageUnavailableError(
          'Firebase Storage did not respond within 18 seconds. Ensure Storage is enabled in Firebase Console (Build → Storage → Get started) and storage.rules is deployed.',
          'storage/retry-limit-exceeded',
          true
        )
      );
    }, UPLOAD_TIMEOUT_MS);

    uploadTask.on(
      'state_changed',
      (snapshot) => {
        if (snapshot.totalBytes > 0 && params.onProgress) {
          const pct = Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100);
          params.onProgress(pct);
        }
      },
      (err) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeoutId);
        const formatted = formatStorageFailureMessage(err);
        reject(new StorageUnavailableError(formatted.message, formatted.code, formatted.setupRequired));
      },
      () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeoutId);
        resolve();
      }
    );
  });

  const downloadUrl = await getDownloadURL(storageRef);

  return {
    id: attId,
    name: safeName,
    contentType: validation.contentType,
    sizeBytes: params.file.size,
    storagePath,
    downloadUrl,
    sha256Hex: validation.sha256Hex,
    uploadedAt: new Date().toISOString(),
    uploadedByUid: user.uid,
  };
}

export async function deleteBookingAttachmentsBestEffort(
  attachments: BookingAttachment[]
): Promise<void> {
  if (!attachments || attachments.length === 0) return;
  try {
    const storage = getConfiguredStorage();
    await Promise.allSettled(
      attachments.map((att) => deleteObject(ref(storage, att.storagePath)))
    );
  } catch {
    // Best-effort cleanup
  }
}

export async function fetchBookingAttachmentBlobUrl(
  attachment: BookingAttachment
): Promise<{ blobUrl: string; cleanup: () => void }> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new StorageUnavailableError(
      'Sign in with your verified institutional account to view booking attachments.',
      'storage/unauthenticated',
      false
    );
  }

  const storage = getConfiguredStorage();

  let blob: Blob | null = null;
  let sdkError: unknown = null;
  try {
    blob = await getBlob(ref(storage, attachment.storagePath));
  } catch (err) {
    sdkError = err;
  }

  if (!blob && attachment.downloadUrl && attachment.downloadUrl.startsWith('https://')) {
    try {
      const resp = await fetch(attachment.downloadUrl, { method: 'GET' });
      if (resp.ok) {
        blob = await resp.blob();
      }
    } catch {
      // Fall through to structured error
    }
  }

  if (!blob) {
    const formatted = formatStorageFailureMessage(sdkError);
    throw new StorageUnavailableError(formatted.message, formatted.code, formatted.setupRequired);
  }

  const typedBlob = new Blob([blob], { type: attachment.contentType });
  const blobUrl = URL.createObjectURL(typedBlob);
  return {
    blobUrl,
    cleanup: () => URL.revokeObjectURL(blobUrl),
  };
}
