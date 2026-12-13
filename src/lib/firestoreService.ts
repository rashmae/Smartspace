import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  query,
  where,
  limit,
  runTransaction,
} from 'firebase/firestore';
import { db, auth, handleFirestoreError, OperationType } from './firebase';
import {
  Institution,
  Facility,
  FacilityBusySlot,
  FacilityTimeSlotLock,
  BookingRequest,
  InstitutionalRegistrationRequest,
  InstitutionalDemoRequest,
  RegisteredUserAccount,
  PlatformSettings,
  FacilityHandler,
  FacilityAssignment,
  FacilityApprovalLog,
  FacilityAccessPermission,
  FacilityAccessIndex,
  FacilityCodeToken,
  AIAutomationJob,
  EmailDeliveryRecord,
  AIWorkflowDefinition,
} from '../types';
import {
  DEMO_INSTITUTIONS,
  INITIAL_FACILITIES,
  INITIAL_BOOKINGS,
  INITIAL_FACILITY_HANDLERS,
  INITIAL_FACILITY_ASSIGNMENTS,
  INITIAL_FACILITY_APPROVAL_LOGS,
} from '../data/initialData';

const COLLECTIONS = {
  INSTITUTIONS: 'institutions',
  FACILITIES: 'facilities',
  BOOKINGS: 'bookings',
  BUSY_SLOTS: 'facilityBusySlots',
  TIME_SLOT_LOCKS: 'facilityTimeSlotLocks',
  FACILITY_HANDLERS: 'facilityHandlers',
  FACILITY_ASSIGNMENTS: 'facilityAssignments',
  FACILITY_PERMISSIONS: 'facilityPermissions',
  FACILITY_ACCESS_INDEX: 'facilityAccessIndex',
  FACILITY_CODE_TOKENS: 'facilityCodeTokens',
  FACILITY_APPROVAL_LOGS: 'facilityApprovalLogs',
  REGISTRATIONS: 'institutionalRegistrations',
  DEMO_REQUESTS: 'demoRequests',
  USERS: 'registeredUsers',
  SETTINGS: 'platformSettings',
};

const MAX_QUERY_LIMIT = 100;

function sanitizeForFirestore<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

const BOOTSTRAPPED_SUPER_ADMIN_EMAILS = new Set([
  'leahansay19@gmail.com',
  'rashmae26@gmail.com',
  'ansayrashmae05@gmail.com',
  'krishapminoza@gmail.com',
  'gonzalesangelmae279@gmail.com',
  'karlhadrielc@gmail.com',
  'smartspaceinquiries0@gmail.com',
]);

function getVerifiedAuthUser() {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return null;
  return user;
}

export function isBootstrappedSuperAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return BOOTSTRAPPED_SUPER_ADMIN_EMAILS.has(email.trim().toLowerCase());
}

export function getDeterministicAssignmentId(facilityId: string, handlerEmail: string): string {
  return `${facilityId}_${handlerEmail.trim().toLowerCase()}`;
}

export function getDeterministicPermissionId(facilityId: string, granteeEmail: string): string {
  return `${facilityId}_${granteeEmail.trim().toLowerCase()}`;
}

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

const inFlightReads = new Map<string, Promise<unknown>>();

function isTransientTargetCollisionError(err: unknown): boolean {
  const message =
    err instanceof Error ? err.message : typeof err === 'string' ? err : JSON.stringify(err || '');
  return /target id already exists/i.test(message);
}

async function runFirestoreReadWithRetry<T>(
  readKey: string | null,
  operation: () => Promise<T>,
  maxRetries = 2
): Promise<T> {
  if (readKey && inFlightReads.has(readKey)) {
    return inFlightReads.get(readKey) as Promise<T>;
  }

  const execute = (async () => {
    let attempt = 0;
    while (true) {
      try {
        return await operation();
      } catch (err) {
        if (attempt < maxRetries && isTransientTargetCollisionError(err)) {
          attempt += 1;
          await new Promise((resolve) => setTimeout(resolve, 200 * attempt));
          continue;
        }
        throw err;
      }
    }
  })();

  if (!readKey) {
    return execute;
  }

  inFlightReads.set(readKey, execute);
  try {
    return await execute;
  } finally {
    inFlightReads.delete(readKey);
  }
}

export async function checkSuperAdminCloudAccess(uid: string, email?: string | null): Promise<boolean> {
  if (isBootstrappedSuperAdminEmail(email)) return true;
  if (!uid) return false;

  try {
    const adminSnap = await getDoc(doc(db, 'admins', uid));
    if (adminSnap.exists()) return true;
  } catch {
    // Expected permission denial for non-admins
  }

  try {
    const userSnap = await getDoc(doc(db, COLLECTIONS.USERS, uid));
    if (userSnap.exists()) {
      const data = userSnap.data() as RegisteredUserAccount;
      if (data.role === 'super_admin' && data.status === 'active') return true;
    }
  } catch {
    // Ignore if user doc not present
  }

  return false;
}

export async function getUserAccountProfileFromCloud(
  uid: string,
  email?: string | null
): Promise<RegisteredUserAccount | null> {
  if (!getVerifiedAuthUser()) return null;
  const cleanEmail = (email || '').trim().toLowerCase();
  const readKey = `userProfile:${uid}:${cleanEmail}`;
  try {
    return await runFirestoreReadWithRetry(readKey, async () => {
      if (uid) {
        const directSnap = await getDoc(doc(db, COLLECTIONS.USERS, uid));
        if (directSnap.exists()) {
          return directSnap.data() as RegisteredUserAccount;
        }
      }
      if (!cleanEmail) return null;
      const q = query(
        collection(db, COLLECTIONS.USERS),
        where('email', '==', cleanEmail),
        limit(MAX_QUERY_LIMIT)
      );
      const snap = await getDocs(q);
      if (!snap.empty) {
        return snap.docs[0].data() as RegisteredUserAccount;
      }
      return null;
    });
  } catch {
    return null;
  }
}

export async function getFacilityHandlerProfileFromCloud(
  email?: string | null
): Promise<FacilityHandler | null> {
  const user = getVerifiedAuthUser();
  const cleanEmail = (email || user?.email || '').trim().toLowerCase();
  if (!user || !cleanEmail) return null;
  const readKey = `handlerProfile:${cleanEmail}`;
  try {
    return await runFirestoreReadWithRetry(readKey, async () => {
      const q = query(
        collection(db, COLLECTIONS.FACILITY_HANDLERS),
        where('email', '==', cleanEmail),
        limit(10)
      );
      const snap = await getDocs(q);
      if (!snap.empty) {
        return snap.docs[0].data() as FacilityHandler;
      }
      return null;
    });
  } catch {
    return null;
  }
}

// ==========================================
// 1. INSTITUTIONS
// ==========================================
export async function getInstitutionsFromCloud(): Promise<Institution[] | null> {
  const user = getVerifiedAuthUser();
  if (!user) return null;
  const isSuper = isBootstrappedSuperAdminEmail(user.email);
  const readKey = `institutions:${isSuper ? 'super' : 'active'}`;
  try {
    return await runFirestoreReadWithRetry(readKey, async () => {
      const q = isSuper
        ? query(collection(db, COLLECTIONS.INSTITUTIONS), limit(MAX_QUERY_LIMIT))
        : query(
            collection(db, COLLECTIONS.INSTITUTIONS),
            where('status', '==', 'active'),
            limit(MAX_QUERY_LIMIT)
          );
      const snap = await getDocs(q);
      const items: Institution[] = [];
      snap.forEach((d) => items.push(d.data() as Institution));
      if (items.length > 0) {
        hasVerifiedNonEmptySeed = true;
      }
      return items;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, COLLECTIONS.INSTITUTIONS);
  }
}

export async function saveInstitutionToCloud(inst: Institution): Promise<void> {
  if (!getVerifiedAuthUser()) return;
  const path = `${COLLECTIONS.INSTITUTIONS}/${inst.id}`;
  try {
    await setDoc(doc(db, COLLECTIONS.INSTITUTIONS, inst.id), sanitizeForFirestore(inst), {
      merge: true,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// ==========================================
// 2. FACILITIES
// ==========================================
export async function getFacilitiesFromCloud(): Promise<Facility[] | null> {
  if (!getVerifiedAuthUser()) return null;
  try {
    return await runFirestoreReadWithRetry('facilities:all', async () => {
      const snap = await getDocs(
        query(collection(db, COLLECTIONS.FACILITIES), limit(MAX_QUERY_LIMIT))
      );
      const items: Facility[] = [];
      snap.forEach((d) => items.push(d.data() as Facility));
      return items;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, COLLECTIONS.FACILITIES);
  }
}

export async function saveFacilityToCloud(fac: Facility): Promise<void> {
  if (!getVerifiedAuthUser()) return;
  const path = `${COLLECTIONS.FACILITIES}/${fac.id}`;
  try {
    await setDoc(doc(db, COLLECTIONS.FACILITIES, fac.id), sanitizeForFirestore(fac), {
      merge: true,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteFacilityFromCloud(facilityId: string): Promise<void> {
  if (!getVerifiedAuthUser()) return;
  const path = `${COLLECTIONS.FACILITIES}/${facilityId}`;
  try {
    await deleteDoc(doc(db, COLLECTIONS.FACILITIES, facilityId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ==========================================
// 3. BOOKINGS & ANONYMIZED BUSY SLOTS (Strict Isolation)
// ==========================================
export async function getBookingsFromCloud(options?: {
  isSuperAdmin?: boolean;
  authorizedFacilityIds?: string[];
}): Promise<BookingRequest[] | null> {
  const user = getVerifiedAuthUser();
  if (!user) return null;
  const email = (user.email || '').trim().toLowerCase();
  const isSuper = Boolean(options?.isSuperAdmin || isBootstrappedSuperAdminEmail(email));
  const facilityIds = Array.from(new Set(options?.authorizedFacilityIds || [])).filter(Boolean).sort();
  const readKey = isSuper
    ? `bookings:super:${user.uid}`
    : `bookings:${user.uid}:${email}:${facilityIds.join(',')}`;

  try {
    return await runFirestoreReadWithRetry(readKey, async () => {
      if (isSuper) {
        const snap = await getDocs(
          query(collection(db, COLLECTIONS.BOOKINGS), limit(MAX_QUERY_LIMIT))
        );
        const items: BookingRequest[] = [];
        snap.forEach((d) => items.push(d.data() as BookingRequest));
        return items;
      }

      const dedup = new Map<string, BookingRequest>();
      const queries = [
        getDocs(
          query(
            collection(db, COLLECTIONS.BOOKINGS),
            where('uid', '==', user.uid),
            limit(MAX_QUERY_LIMIT)
          )
        ),
      ];

      if (email) {
        queries.push(
          getDocs(
            query(
              collection(db, COLLECTIONS.BOOKINGS),
              where('requesterEmail', '==', email),
              limit(MAX_QUERY_LIMIT)
            )
          )
        );
      }

      for (const chunk of chunkArray(facilityIds, 10)) {
        queries.push(
          getDocs(
            query(
              collection(db, COLLECTIONS.BOOKINGS),
              where('facilityId', 'in', chunk),
              limit(MAX_QUERY_LIMIT)
            )
          )
        );
      }

      const snapshots = await Promise.allSettled(queries);
      for (const result of snapshots) {
        if (result.status === 'fulfilled') {
          result.value.forEach((d) => {
            const item = d.data() as BookingRequest;
            dedup.set(item.id, item);
          });
        }
      }

      return Array.from(dedup.values());
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, COLLECTIONS.BOOKINGS);
  }
}

const SLOT_BUCKET_MINUTES = 15;

export function parseTimeToMinutes24(timeStr: string): number {
  const trimmed = (timeStr || '').trim();
  const amPmMatch = trimmed.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (amPmMatch) {
    let h = parseInt(amPmMatch[1], 10);
    const m = parseInt(amPmMatch[2], 10);
    const isPm = amPmMatch[3].toUpperCase() === 'PM';
    if (h === 12) h = isPm ? 12 : 0;
    else if (isPm) h += 12;
    return h * 60 + m;
  }
  const parts = trimmed.split(':');
  const hours = parseInt(parts[0] || '0', 10);
  const minutes = parseInt(parts[1] || '0', 10);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return -1;
  return hours * 60 + minutes;
}

export function computeTimeSlotIndices(startTime: string, endTime: string): number[] {
  const startMin = parseTimeToMinutes24(startTime);
  const endMin = parseTimeToMinutes24(endTime);
  if (startMin < 0 || endMin <= startMin || endMin > 24 * 60) return [];
  const firstSlot = Math.max(0, Math.floor(startMin / SLOT_BUCKET_MINUTES));
  const lastSlot = Math.min(95, Math.floor((endMin - 1) / SLOT_BUCKET_MINUTES));
  const indices: number[] = [];
  for (let idx = firstSlot; idx <= lastSlot; idx += 1) {
    indices.push(idx);
  }
  return indices;
}

export function buildTimeSlotLockId(facilityId: string, date: string, slotIndex: number): string {
  const padded = slotIndex < 10 ? `0${slotIndex}` : `${slotIndex}`;
  return `${facilityId}__${date}__${padded}`;
}

export async function approveBookingAtomicallyInCloud(params: {
  bookingId: string;
  reviewedBy: string;
  permitReference: string;
  reviewedAt: string;
  existingApprovedSlots?: FacilityBusySlot[];
}): Promise<{
  success: boolean;
  booking?: BookingRequest;
  busySlot?: FacilityBusySlot;
  conflictError?: string;
  error?: string;
}> {
  const user = getVerifiedAuthUser();
  if (!user) {
    return {
      success: false,
      error: 'Verified Firebase sign-in is required to approve bookings in Firestore.',
    };
  }

  const bookingRef = doc(db, COLLECTIONS.BOOKINGS, params.bookingId);

  try {
    const result = await runTransaction(db, async (tx) => {
      const bookingSnap = await tx.get(bookingRef);
      if (!bookingSnap.exists()) {
        throw new Error('BOOKING_NOT_FOUND');
      }

      const currentBooking = bookingSnap.data() as BookingRequest;
      if (currentBooking.status !== 'pending') {
        throw new Error(`STATUS_ALREADY_PROCESSED:${currentBooking.status}`);
      }

      const slotIndices = computeTimeSlotIndices(currentBooking.startTime, currentBooking.endTime);
      if (slotIndices.length === 0) {
        throw new Error('INVALID_TIME_RANGE');
      }

      const targetStart = parseTimeToMinutes24(currentBooking.startTime);
      const targetEnd = parseTimeToMinutes24(currentBooking.endTime);

      const lockRefs = slotIndices.map((idx) =>
        doc(
          db,
          COLLECTIONS.TIME_SLOT_LOCKS,
          buildTimeSlotLockId(currentBooking.facilityId, currentBooking.date, idx)
        )
      );

      const overlappingBusyIds = Array.from(
        new Set(
          (params.existingApprovedSlots || [])
            .filter(
              (s) =>
                s.id !== currentBooking.id &&
                s.status === 'approved' &&
                s.facilityId === currentBooking.facilityId &&
                s.date === currentBooking.date &&
                targetStart < parseTimeToMinutes24(s.endTime) &&
                targetEnd > parseTimeToMinutes24(s.startTime)
            )
            .map((s) => s.id)
        )
      ).slice(0, 10);

      const legacyBusyRefs = overlappingBusyIds.map((id) =>
        doc(db, COLLECTIONS.BUSY_SLOTS, id)
      );

      const [lockSnaps, legacyBusySnaps] = await Promise.all([
        Promise.all(lockRefs.map((ref) => tx.get(ref))),
        Promise.all(legacyBusyRefs.map((ref) => tx.get(ref))),
      ]);

      for (const lockSnap of lockSnaps) {
        if (lockSnap.exists()) {
          const lockData = lockSnap.data() as FacilityTimeSlotLock;
          if (lockData.bookingId !== currentBooking.id) {
            throw new Error('CONCURRENT_SLOT_CONFLICT');
          }
        }
      }

      for (const busySnap of legacyBusySnaps) {
        if (busySnap.exists()) {
          const busyData = busySnap.data() as FacilityBusySlot;
          if (busyData.status === 'approved') {
            throw new Error('CONCURRENT_SLOT_CONFLICT');
          }
        }
      }

      const busySlot: FacilityBusySlot = {
        id: currentBooking.id,
        facilityId: currentBooking.facilityId,
        institutionId: currentBooking.institutionId,
        date: currentBooking.date,
        startTime: currentBooking.startTime,
        endTime: currentBooking.endTime,
        status: 'approved',
      };

      tx.set(doc(db, COLLECTIONS.BUSY_SLOTS, currentBooking.id), sanitizeForFirestore(busySlot));

      slotIndices.forEach((slotIdx, i) => {
        const lockDoc: FacilityTimeSlotLock = {
          id: lockRefs[i].id,
          institutionId: currentBooking.institutionId,
          facilityId: currentBooking.facilityId,
          date: currentBooking.date,
          slotIndex: slotIdx,
          bookingId: currentBooking.id,
          startTime: currentBooking.startTime,
          endTime: currentBooking.endTime,
          lockedAt: params.reviewedAt,
          lockedByUid: user.uid,
        };
        tx.set(lockRefs[i], sanitizeForFirestore(lockDoc));
      });

      tx.update(bookingRef, {
        status: 'approved',
        reviewedAt: params.reviewedAt,
        reviewedBy: params.reviewedBy,
        permitReference: params.permitReference,
      });

      const updatedBooking: BookingRequest = {
        ...currentBooking,
        status: 'approved',
        reviewedAt: params.reviewedAt,
        reviewedBy: params.reviewedBy,
        permitReference: params.permitReference,
        rejectionReason: undefined,
      };

      return { updatedBooking, busySlot };
    });

    return {
      success: true,
      booking: result.updatedBooking,
      busySlot: result.busySlot,
    };
  } catch (err: unknown) {
    const rawMsg = err instanceof Error ? err.message : String(err || '');
    if (rawMsg.includes('CONCURRENT_SLOT_CONFLICT')) {
      return {
        success: false,
        conflictError:
          'Double-booking prevented: another administrator already approved an overlapping reservation for this time slot.',
      };
    }
    if (rawMsg.startsWith('STATUS_ALREADY_PROCESSED:')) {
      const currentStatus = rawMsg.split(':')[1] || 'processed';
      return {
        success: false,
        conflictError: `This booking request was already ${currentStatus} by another reviewer.`,
      };
    }
    if (rawMsg.includes('BOOKING_NOT_FOUND')) {
      return {
        success: false,
        error: 'Booking record not found in Firestore (it may have been cancelled by the requester).',
      };
    }
    if (rawMsg.includes('INVALID_TIME_RANGE')) {
      return {
        success: false,
        error: 'Booking has an invalid start/end time range.',
      };
    }
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    if (code === 'permission-denied') {
      return {
        success: false,
        error:
          'Permission denied while locking this time slot. Verify your facility handler authority and deployed Firestore rules.',
      };
    }
    if (code === 'aborted' || code === 'failed-precondition') {
      return {
        success: false,
        conflictError:
          'Concurrent approval conflict detected on this time slot. Please refresh and verify availability.',
      };
    }
    return {
      success: false,
      error: rawMsg || 'Could not complete transactional booking approval.',
    };
  }
}

export async function releaseBookingLocksInCloud(booking: {
  id: string;
  facilityId: string;
  date: string;
  startTime: string;
  endTime: string;
}): Promise<void> {
  const user = getVerifiedAuthUser();
  if (!user) return;
  const slotIndices = computeTimeSlotIndices(booking.startTime, booking.endTime);
  const busyRef = doc(db, COLLECTIONS.BUSY_SLOTS, booking.id);
  const lockRefs = slotIndices.map((idx) =>
    doc(db, COLLECTIONS.TIME_SLOT_LOCKS, buildTimeSlotLockId(booking.facilityId, booking.date, idx))
  );

  try {
    await runTransaction(db, async (tx) => {
      const lockSnaps = await Promise.all(lockRefs.map((ref) => tx.get(ref)));
      tx.delete(busyRef);
      lockSnaps.forEach((snap, idx) => {
        if (snap.exists() && (snap.data() as FacilityTimeSlotLock).bookingId === booking.id) {
          tx.delete(lockRefs[idx]);
        }
      });
    });
  } catch {
    await deleteDoc(busyRef).catch(() => {});
  }
}

export async function saveBookingToCloud(booking: BookingRequest): Promise<void> {
  const user = getVerifiedAuthUser();
  if (!user) return;
  const path = `${COLLECTIONS.BOOKINGS}/${booking.id}`;
  try {
    const payload: BookingRequest = sanitizeForFirestore({
      ...booking,
      uid: booking.uid || user.uid,
      requesterEmail: booking.requesterEmail.trim().toLowerCase(),
    });
    await setDoc(doc(db, COLLECTIONS.BOOKINGS, booking.id), payload, { merge: true });

    // Sync non-PII anonymized approved availability slot (for non-approval saves; approvals use approveBookingAtomicallyInCloud)
    if (booking.status === 'rejected') {
      await releaseBookingLocksInCloud(booking).catch(() => {});
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteBookingFromCloud(
  bookingId: string,
  bookingMeta?: { facilityId: string; date: string; startTime: string; endTime: string }
): Promise<void> {
  if (!getVerifiedAuthUser()) return;
  const path = `${COLLECTIONS.BOOKINGS}/${bookingId}`;
  try {
    if (bookingMeta) {
      await releaseBookingLocksInCloud({ id: bookingId, ...bookingMeta }).catch(() => {});
    } else {
      await deleteDoc(doc(db, COLLECTIONS.BUSY_SLOTS, bookingId)).catch(() => {});
    }
    await deleteDoc(doc(db, COLLECTIONS.BOOKINGS, bookingId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function getFacilityBusySlotsFromCloud(): Promise<FacilityBusySlot[] | null> {
  if (!getVerifiedAuthUser()) return null;
  try {
    return await runFirestoreReadWithRetry('busySlots:all', async () => {
      const snap = await getDocs(
        query(collection(db, COLLECTIONS.BUSY_SLOTS), limit(MAX_QUERY_LIMIT))
      );
      const items: FacilityBusySlot[] = [];
      snap.forEach((d) => items.push(d.data() as FacilityBusySlot));
      return items;
    });
  } catch {
    return null;
  }
}

// ==========================================
// 4. INSTITUTIONAL REGISTRATIONS (Public Intake Create; Super-Admin List)
// ==========================================
export async function getRegistrationsFromCloud(): Promise<InstitutionalRegistrationRequest[] | null> {
  const user = getVerifiedAuthUser();
  if (!user || !isBootstrappedSuperAdminEmail(user.email)) return null;
  try {
    return await runFirestoreReadWithRetry('registrations:all', async () => {
      const snap = await getDocs(
        query(collection(db, COLLECTIONS.REGISTRATIONS), limit(MAX_QUERY_LIMIT))
      );
      const items: InstitutionalRegistrationRequest[] = [];
      snap.forEach((d) => items.push(d.data() as InstitutionalRegistrationRequest));
      return items;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, COLLECTIONS.REGISTRATIONS);
  }
}

export async function saveRegistrationToCloud(reg: InstitutionalRegistrationRequest): Promise<void> {
  const path = `${COLLECTIONS.REGISTRATIONS}/${reg.id}`;
  try {
    await setDoc(doc(db, COLLECTIONS.REGISTRATIONS, reg.id), sanitizeForFirestore(reg), {
      merge: true,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// ==========================================
// 5. DEMO REQUESTS (Public Intake Create; Super-Admin List)
// ==========================================
export async function getDemoRequestsFromCloud(): Promise<InstitutionalDemoRequest[] | null> {
  const user = getVerifiedAuthUser();
  if (!user || !isBootstrappedSuperAdminEmail(user.email)) return null;
  try {
    return await runFirestoreReadWithRetry('demoRequests:all', async () => {
      const snap = await getDocs(
        query(collection(db, COLLECTIONS.DEMO_REQUESTS), limit(MAX_QUERY_LIMIT))
      );
      const items: InstitutionalDemoRequest[] = [];
      snap.forEach((d) => items.push(d.data() as InstitutionalDemoRequest));
      return items;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, COLLECTIONS.DEMO_REQUESTS);
  }
}

export async function saveDemoRequestToCloud(demo: InstitutionalDemoRequest): Promise<void> {
  const path = `${COLLECTIONS.DEMO_REQUESTS}/${demo.id}`;
  try {
    await setDoc(doc(db, COLLECTIONS.DEMO_REQUESTS, demo.id), sanitizeForFirestore(demo), {
      merge: true,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// ==========================================
// 6. REGISTERED USERS (Strict Self / Admin Scoped Queries)
// ==========================================
export async function getUsersFromCloud(): Promise<RegisteredUserAccount[] | null> {
  const user = getVerifiedAuthUser();
  if (!user) return null;
  const email = (user.email || '').trim().toLowerCase();
  const isSuper = isBootstrappedSuperAdminEmail(email);
  const readKey = isSuper ? 'users:super' : `users:${email}`;
  try {
    return await runFirestoreReadWithRetry(readKey, async () => {
      const q = isSuper
        ? query(collection(db, COLLECTIONS.USERS), limit(MAX_QUERY_LIMIT))
        : query(
            collection(db, COLLECTIONS.USERS),
            where('email', '==', email),
            limit(MAX_QUERY_LIMIT)
          );
      const snap = await getDocs(q);
      const items: RegisteredUserAccount[] = [];
      snap.forEach((d) => items.push(d.data() as RegisteredUserAccount));
      return items;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, COLLECTIONS.USERS);
  }
}

export async function saveUserToCloud(userAccount: RegisteredUserAccount): Promise<void> {
  const user = getVerifiedAuthUser();
  if (!user) return;
  const path = `${COLLECTIONS.USERS}/${userAccount.id}`;
  try {
    const payload = sanitizeForFirestore({
      ...userAccount,
      uid: userAccount.uid || user.uid,
      email: userAccount.email.trim().toLowerCase(),
    });
    await setDoc(doc(db, COLLECTIONS.USERS, userAccount.id), payload, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// ==========================================
// 7. PLATFORM SETTINGS
// ==========================================
export async function getSettingsFromCloud(): Promise<PlatformSettings | null> {
  if (!getVerifiedAuthUser()) return null;
  const path = `${COLLECTIONS.SETTINGS}/global`;
  try {
    return await runFirestoreReadWithRetry('settings:global', async () => {
      const snap = await getDoc(doc(db, COLLECTIONS.SETTINGS, 'global'));
      return snap.exists() ? (snap.data() as PlatformSettings) : null;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveSettingsToCloud(settings: PlatformSettings): Promise<void> {
  if (!getVerifiedAuthUser()) return;
  const path = `${COLLECTIONS.SETTINGS}/global`;
  try {
    await setDoc(
      doc(db, COLLECTIONS.SETTINGS, 'global'),
      { ...sanitizeForFirestore(settings), id: 'global' },
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// ==========================================
// 8. FACILITY HANDLERS (Top-Level Collection Scoped by Institution)
// ==========================================
export async function getFacilityHandlersFromCloud(
  institutionId?: string
): Promise<FacilityHandler[] | null> {
  const user = getVerifiedAuthUser();
  if (!user) return null;
  const email = (user.email || '').trim().toLowerCase();
  const isSuper = isBootstrappedSuperAdminEmail(user.email);
  const readKey = isSuper ? 'handlers:super' : `handlers:${institutionId || ''}:${email}`;
  try {
    return await runFirestoreReadWithRetry(readKey, async () => {
      if (isSuper) {
        const snap = await getDocs(
          query(collection(db, COLLECTIONS.FACILITY_HANDLERS), limit(MAX_QUERY_LIMIT))
        );
        const items: FacilityHandler[] = [];
        snap.forEach((d) => items.push(d.data() as FacilityHandler));
        return items;
      }

      const queries = [
        ...(email
          ? [
              getDocs(
                query(
                  collection(db, COLLECTIONS.FACILITY_HANDLERS),
                  where('email', '==', email),
                  limit(10)
                )
              ),
            ]
          : []),
        ...(institutionId
          ? [
              getDocs(
                query(
                  collection(db, COLLECTIONS.FACILITY_HANDLERS),
                  where('institutionId', '==', institutionId),
                  limit(MAX_QUERY_LIMIT)
                )
              ),
            ]
          : []),
      ];

      const dedup = new Map<string, FacilityHandler>();
      const results = await Promise.allSettled(queries);
      for (const r of results) {
        if (r.status === 'fulfilled') {
          r.value.forEach((d) => {
            const item = d.data() as FacilityHandler;
            dedup.set(item.id, item);
          });
        }
      }
      return Array.from(dedup.values());
    });
  } catch {
    return null;
  }
}

export async function saveFacilityHandlerToCloud(
  handler: FacilityHandler
): Promise<void> {
  const user = getVerifiedAuthUser();
  if (!user) return;
  const path = `${COLLECTIONS.FACILITY_HANDLERS}/${handler.id}`;
  try {
    await setDoc(
      doc(db, COLLECTIONS.FACILITY_HANDLERS, handler.id),
      sanitizeForFirestore({
        ...handler,
        email: handler.email.trim().toLowerCase(),
      }),
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveFacilityHandlersToCloud(handlers: FacilityHandler[]): Promise<void> {
  const user = getVerifiedAuthUser();
  if (!user) return;
  await Promise.all(handlers.slice(0, 50).map((h) => saveFacilityHandlerToCloud(h)));
}

export async function deleteFacilityHandlerFromCloud(
  handlerId: string
): Promise<void> {
  const user = getVerifiedAuthUser();
  if (!user) return;
  const path = `${COLLECTIONS.FACILITY_HANDLERS}/${handlerId}`;
  try {
    await deleteDoc(doc(db, COLLECTIONS.FACILITY_HANDLERS, handlerId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ==========================================
// 9. FACILITY ASSIGNMENTS (Top-Level Deterministic Docs; Never Stores Code Hash)
// ==========================================
export async function getFacilityAssignmentsFromCloud(
  institutionId?: string
): Promise<FacilityAssignment[] | null> {
  const user = getVerifiedAuthUser();
  if (!user) return null;
  const email = (user.email || '').trim().toLowerCase();
  const isSuper = isBootstrappedSuperAdminEmail(user.email);
  const readKey = isSuper ? 'assignments:super' : `assignments:${institutionId || ''}:${email}`;
  try {
    return await runFirestoreReadWithRetry(readKey, async () => {
      if (isSuper) {
        const snap = await getDocs(
          query(collection(db, COLLECTIONS.FACILITY_ASSIGNMENTS), limit(MAX_QUERY_LIMIT))
        );
        const items: FacilityAssignment[] = [];
        snap.forEach((d) => items.push(d.data() as FacilityAssignment));
        return items;
      }

      const queries = [
        ...(email
          ? [
              getDocs(
                query(
                  collection(db, COLLECTIONS.FACILITY_ASSIGNMENTS),
                  where('handlerEmail', '==', email),
                  limit(MAX_QUERY_LIMIT)
                )
              ),
            ]
          : []),
        ...(institutionId
          ? [
              getDocs(
                query(
                  collection(db, COLLECTIONS.FACILITY_ASSIGNMENTS),
                  where('institutionId', '==', institutionId),
                  limit(MAX_QUERY_LIMIT)
                )
              ),
            ]
          : []),
      ];

      const dedup = new Map<string, FacilityAssignment>();
      const results = await Promise.allSettled(queries);
      for (const r of results) {
        if (r.status === 'fulfilled') {
          r.value.forEach((d) => {
            const item = d.data() as FacilityAssignment;
            dedup.set(d.id, { ...item, id: d.id });
          });
        }
      }
      return Array.from(dedup.values());
    });
  } catch {
    return null;
  }
}

export async function saveFacilityAssignmentToCloud(
  asgn: FacilityAssignment
): Promise<void> {
  const user = getVerifiedAuthUser();
  if (!user) return;
  const docId = getDeterministicAssignmentId(asgn.facilityId, asgn.handlerEmail);
  const path = `${COLLECTIONS.FACILITY_ASSIGNMENTS}/${docId}`;
  try {
    const { accessCodeHash: _omit, ...cloudSafeAsgn } = asgn;
    await setDoc(
      doc(db, COLLECTIONS.FACILITY_ASSIGNMENTS, docId),
      sanitizeForFirestore({
        ...cloudSafeAsgn,
        id: docId,
        handlerEmail: asgn.handlerEmail.trim().toLowerCase(),
      }),
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteFacilityAssignmentFromCloud(
  assignmentId: string
): Promise<void> {
  const user = getVerifiedAuthUser();
  if (!user) return;
  const path = `${COLLECTIONS.FACILITY_ASSIGNMENTS}/${assignmentId}`;
  try {
    await deleteDoc(doc(db, COLLECTIONS.FACILITY_ASSIGNMENTS, assignmentId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ==========================================
// 9B. FACILITY ACCESS PERMISSIONS & NON-ENUMERABLE CODE TOKENS
// ==========================================
export async function getFacilityPermissionsFromCloud(
  institutionId?: string
): Promise<FacilityAccessPermission[] | null> {
  const user = getVerifiedAuthUser();
  if (!user) return null;
  const email = (user.email || '').trim().toLowerCase();
  const isSuper = isBootstrappedSuperAdminEmail(user.email);
  const readKey = isSuper ? 'permissions:super' : `permissions:${institutionId || ''}:${email}`;
  try {
    return await runFirestoreReadWithRetry(readKey, async () => {
      if (isSuper) {
        const snap = await getDocs(
          query(collection(db, COLLECTIONS.FACILITY_PERMISSIONS), limit(MAX_QUERY_LIMIT))
        );
        const items: FacilityAccessPermission[] = [];
        snap.forEach((d) => items.push(d.data() as FacilityAccessPermission));
        return items;
      }

      const queries = [
        ...(email
          ? [
              getDocs(
                query(
                  collection(db, COLLECTIONS.FACILITY_PERMISSIONS),
                  where('granteeEmail', '==', email),
                  limit(MAX_QUERY_LIMIT)
                )
              ),
            ]
          : []),
        ...(institutionId
          ? [
              getDocs(
                query(
                  collection(db, COLLECTIONS.FACILITY_PERMISSIONS),
                  where('institutionId', '==', institutionId),
                  limit(MAX_QUERY_LIMIT)
                )
              ),
            ]
          : []),
      ];

      const dedup = new Map<string, FacilityAccessPermission>();
      const results = await Promise.allSettled(queries);
      for (const r of results) {
        if (r.status === 'fulfilled') {
          r.value.forEach((d) => {
            const item = d.data() as FacilityAccessPermission;
            dedup.set(d.id, { ...item, id: d.id });
          });
        }
      }
      return Array.from(dedup.values());
    });
  } catch {
    return null;
  }
}

export async function saveFacilityPermissionToCloud(
  perm: FacilityAccessPermission
): Promise<void> {
  const user = getVerifiedAuthUser();
  if (!user) return;
  const docId = getDeterministicPermissionId(perm.facilityId, perm.granteeEmail);
  const path = `${COLLECTIONS.FACILITY_PERMISSIONS}/${docId}`;
  try {
    await setDoc(
      doc(db, COLLECTIONS.FACILITY_PERMISSIONS, docId),
      sanitizeForFirestore({
        ...perm,
        id: docId,
        granteeEmail: perm.granteeEmail.trim().toLowerCase(),
        grantedByEmail: perm.grantedByEmail.trim().toLowerCase(),
      }),
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function syncFacilityAccessIndexDelta(params: {
  email: string;
  institutionId: string;
  facilityId: string;
  action: 'grant' | 'revoke';
}): Promise<void> {
  const user = getVerifiedAuthUser();
  const cleanEmail = params.email.trim().toLowerCase();
  if (!user || !cleanEmail || !params.facilityId) return;
  const ref = doc(db, COLLECTIONS.FACILITY_ACCESS_INDEX, cleanEmail);
  try {
    const snap = await getDoc(ref);
    const existingData = snap.exists() ? (snap.data() as FacilityAccessIndex) : null;
    const currentIds = Array.isArray(existingData?.facilityIds) ? existingData.facilityIds : [];
    const nextIds =
      params.action === 'grant'
        ? Array.from(new Set([...currentIds, params.facilityId])).slice(0, 50)
        : currentIds.filter((id) => id !== params.facilityId);

    const payload: FacilityAccessIndex = {
      id: cleanEmail,
      email: cleanEmail,
      institutionId: existingData?.institutionId || params.institutionId,
      facilityIds: nextIds,
      lastModifiedFacilityId: params.facilityId,
      action: params.action,
      updatedAt: new Date().toISOString(),
    };
    await setDoc(ref, sanitizeForFirestore(payload));
  } catch {
    // Non-fatal if caller lacks authority on target index
  }
}

export async function ensureFacilityAccessIndexSynced(params: {
  email: string;
  institutionId?: string;
  authorizedFacilityIds: string[];
}): Promise<void> {
  const user = getVerifiedAuthUser();
  const cleanEmail = params.email.trim().toLowerCase();
  if (!user || !cleanEmail || !params.institutionId) return;
  const ref = doc(db, COLLECTIONS.FACILITY_ACCESS_INDEX, cleanEmail);
  try {
    const snap = await getDoc(ref);
    const currentIds = snap.exists()
      ? (Array.isArray((snap.data() as FacilityAccessIndex)?.facilityIds)
          ? (snap.data() as FacilityAccessIndex).facilityIds
          : [])
      : [];
    const targetSet = new Set(params.authorizedFacilityIds);
    const missing = params.authorizedFacilityIds.filter((id) => !currentIds.includes(id));
    const extra = currentIds.filter((id) => !targetSet.has(id));

    for (const facId of missing.slice(0, 15)) {
      await syncFacilityAccessIndexDelta({
        email: cleanEmail,
        institutionId: params.institutionId,
        facilityId: facId,
        action: 'grant',
      });
    }
    for (const facId of extra.slice(0, 15)) {
      await syncFacilityAccessIndexDelta({
        email: cleanEmail,
        institutionId: params.institutionId,
        facilityId: facId,
        action: 'revoke',
      });
    }
  } catch {
    // Ignore sync errors
  }
}

export async function saveFacilityCodeTokenToCloud(
  token: FacilityCodeToken,
  previousTokenId?: string
): Promise<void> {
  const user = getVerifiedAuthUser();
  if (!user) return;
  const path = `${COLLECTIONS.FACILITY_CODE_TOKENS}/${token.id}`;
  try {
    await setDoc(doc(db, COLLECTIONS.FACILITY_CODE_TOKENS, token.id), sanitizeForFirestore(token));
    if (previousTokenId && previousTokenId !== token.id) {
      await deleteDoc(doc(db, COLLECTIONS.FACILITY_CODE_TOKENS, previousTokenId)).catch(() => {});
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function verifyFacilityCodeTokenInCloud(
  facilityId: string,
  tokenHash: string
): Promise<FacilityCodeToken | null> {
  const user = getVerifiedAuthUser();
  if (!user || !tokenHash) return null;
  try {
    const snap = await getDoc(doc(db, COLLECTIONS.FACILITY_CODE_TOKENS, tokenHash));
    if (!snap.exists()) return null;
    const data = snap.data() as FacilityCodeToken;
    if (data.facilityId !== facilityId) return null;
    return data;
  } catch {
    return null;
  }
}

// ==========================================
// 10. FACILITY APPROVAL LOGS (Scoped to Authorized Facilities)
// ==========================================
export async function getFacilityApprovalLogsFromCloud(options?: {
  isSuperAdmin?: boolean;
  authorizedFacilityIds?: string[];
}): Promise<FacilityApprovalLog[] | null> {
  const user = getVerifiedAuthUser();
  if (!user) return null;
  const isSuper = Boolean(options?.isSuperAdmin || isBootstrappedSuperAdminEmail(user.email));
  const facIds = Array.from(new Set(options?.authorizedFacilityIds || [])).filter(Boolean).sort();
  if (!isSuper && facIds.length === 0) return [];
  const readKey = isSuper ? 'logs:super' : `logs:${facIds.join(',')}`;

  try {
    return await runFirestoreReadWithRetry(readKey, async () => {
      if (isSuper) {
        const snap = await getDocs(
          query(collection(db, COLLECTIONS.FACILITY_APPROVAL_LOGS), limit(MAX_QUERY_LIMIT))
        );
        const items: FacilityApprovalLog[] = [];
        snap.forEach((d) => items.push(d.data() as FacilityApprovalLog));
        return items;
      }

      const dedup = new Map<string, FacilityApprovalLog>();
      const results = await Promise.allSettled(
        chunkArray(facIds, 10).map((chunk) =>
          getDocs(
            query(
              collection(db, COLLECTIONS.FACILITY_APPROVAL_LOGS),
              where('facilityId', 'in', chunk),
              limit(MAX_QUERY_LIMIT)
            )
          )
        )
      );
      for (const res of results) {
        if (res.status === 'fulfilled') {
          res.value.forEach((d) => {
            const item = d.data() as FacilityApprovalLog;
            dedup.set(item.id, item);
          });
        }
      }
      return Array.from(dedup.values());
    });
  } catch {
    return null;
  }
}

export async function saveFacilityApprovalLogToCloud(
  log: FacilityApprovalLog
): Promise<void> {
  const user = getVerifiedAuthUser();
  if (!user) return;
  const path = `${COLLECTIONS.FACILITY_APPROVAL_LOGS}/${log.id}`;
  try {
    await setDoc(
      doc(db, COLLECTIONS.FACILITY_APPROVAL_LOGS, log.id),
      sanitizeForFirestore(log),
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// ==========================================
// 11. AI WORKFLOWS, AUTOMATION JOBS & DISPATCH LOGS (Super-Admin Only)
// ==========================================
export async function getAIWorkflowsFromCloud(): Promise<AIWorkflowDefinition[] | null> {
  const user = getVerifiedAuthUser();
  if (!user || !isBootstrappedSuperAdminEmail(user.email)) return null;
  const path = `${COLLECTIONS.SETTINGS}/ai_workflows`;
  try {
    return await runFirestoreReadWithRetry('settings:ai_workflows', async () => {
      const snap = await getDoc(doc(db, COLLECTIONS.SETTINGS, 'ai_workflows'));
      if (snap.exists() && Array.isArray(snap.data()?.items)) {
        return snap.data().items as AIWorkflowDefinition[];
      }
      return null;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveAIWorkflowsToCloud(workflows: AIWorkflowDefinition[]): Promise<void> {
  const user = getVerifiedAuthUser();
  if (!user || !isBootstrappedSuperAdminEmail(user.email)) return;
  const path = `${COLLECTIONS.SETTINGS}/ai_workflows`;
  try {
    await setDoc(
      doc(db, COLLECTIONS.SETTINGS, 'ai_workflows'),
      {
        id: 'ai_workflows',
        items: sanitizeForFirestore(workflows),
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function getAIAutomationJobsFromCloud(): Promise<AIAutomationJob[] | null> {
  const user = getVerifiedAuthUser();
  if (!user || !isBootstrappedSuperAdminEmail(user.email)) return null;
  const path = `${COLLECTIONS.SETTINGS}/ai_automation_jobs`;
  try {
    return await runFirestoreReadWithRetry('settings:ai_automation_jobs', async () => {
      const snap = await getDoc(doc(db, COLLECTIONS.SETTINGS, 'ai_automation_jobs'));
      if (snap.exists() && Array.isArray(snap.data()?.items)) {
        return snap.data().items as AIAutomationJob[];
      }
      return null;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveAIAutomationJobsToCloud(jobs: AIAutomationJob[]): Promise<void> {
  const user = getVerifiedAuthUser();
  if (!user || !isBootstrappedSuperAdminEmail(user.email)) return;
  const path = `${COLLECTIONS.SETTINGS}/ai_automation_jobs`;
  try {
    await setDoc(
      doc(db, COLLECTIONS.SETTINGS, 'ai_automation_jobs'),
      {
        id: 'ai_automation_jobs',
        items: sanitizeForFirestore(jobs.slice(0, 100)),
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function getEmailDeliveryRecordsFromCloud(): Promise<EmailDeliveryRecord[] | null> {
  const user = getVerifiedAuthUser();
  if (!user || !isBootstrappedSuperAdminEmail(user.email)) return null;
  const path = `${COLLECTIONS.SETTINGS}/email_delivery_records`;
  try {
    return await runFirestoreReadWithRetry('settings:email_delivery_records', async () => {
      const snap = await getDoc(doc(db, COLLECTIONS.SETTINGS, 'email_delivery_records'));
      if (snap.exists() && Array.isArray(snap.data()?.items)) {
        return snap.data().items as EmailDeliveryRecord[];
      }
      return null;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveEmailDeliveryRecordsToCloud(records: EmailDeliveryRecord[]): Promise<void> {
  const user = getVerifiedAuthUser();
  if (!user || !isBootstrappedSuperAdminEmail(user.email)) return;
  const path = `${COLLECTIONS.SETTINGS}/email_delivery_records`;
  try {
    await setDoc(
      doc(db, COLLECTIONS.SETTINGS, 'email_delivery_records'),
      {
        id: 'email_delivery_records',
        items: sanitizeForFirestore(records.slice(0, 100)),
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// ==========================================
// INITIAL DATABASE SEEDER (Super-Admin Only)
// ==========================================
let hasVerifiedNonEmptySeed = false;
let seedInFlightPromise: Promise<{ seeded: boolean; count: number }> | null = null;

export function markFirestoreSeedVerified(): void {
  hasVerifiedNonEmptySeed = true;
}

export async function seedFirestoreIfEmpty(): Promise<{ seeded: boolean; count: number }> {
  if (hasVerifiedNonEmptySeed) {
    return { seeded: false, count: 0 };
  }
  const user = getVerifiedAuthUser();
  if (!user || !isBootstrappedSuperAdminEmail(user.email)) {
    return { seeded: false, count: 0 };
  }
  if (seedInFlightPromise) {
    return seedInFlightPromise;
  }

  seedInFlightPromise = (async () => {
    try {
      const existingInstitutions = await runFirestoreReadWithRetry(
        'seed:check_institutions',
        () => getDocs(query(collection(db, COLLECTIONS.INSTITUTIONS), limit(1)))
      );
      if (!existingInstitutions.empty) {
        hasVerifiedNonEmptySeed = true;
        return { seeded: false, count: existingInstitutions.size };
      }

      const approvedBookings = INITIAL_BOOKINGS.filter((b) => b.status === 'approved');
      const approvedBusySlots: FacilityBusySlot[] = approvedBookings.map((b) => ({
        id: b.id,
        facilityId: b.facilityId,
        institutionId: b.institutionId,
        date: b.date,
        startTime: b.startTime,
        endTime: b.endTime,
        status: 'approved',
      }));

      const seededTimeSlotLocks: FacilityTimeSlotLock[] = [];
      const seededLockIds = new Set<string>();
      for (const b of approvedBookings) {
        const indices = computeTimeSlotIndices(b.startTime, b.endTime);
        for (const idx of indices) {
          const lockId = buildTimeSlotLockId(b.facilityId, b.date, idx);
          if (seededLockIds.has(lockId)) continue;
          seededLockIds.add(lockId);
          seededTimeSlotLocks.push({
            id: lockId,
            institutionId: b.institutionId,
            facilityId: b.facilityId,
            date: b.date,
            slotIndex: idx,
            bookingId: b.id,
            startTime: b.startTime,
            endTime: b.endTime,
            lockedAt: new Date().toISOString(),
            lockedByUid: user.uid,
          });
        }
      }

      const accessIndexMap = new Map<string, FacilityAccessIndex>();
      for (const a of INITIAL_FACILITY_ASSIGNMENTS) {
        if (a.assignmentStatus !== 'active') continue;
        const emailLower = a.handlerEmail.trim().toLowerCase();
        const prev = accessIndexMap.get(emailLower);
        const nextIds = Array.from(new Set([...(prev?.facilityIds || []), a.facilityId])).slice(0, 50);
        accessIndexMap.set(emailLower, {
          id: emailLower,
          email: emailLower,
          institutionId: a.institutionId,
          facilityIds: nextIds,
          lastModifiedFacilityId: a.facilityId,
          action: 'grant',
          updatedAt: new Date().toISOString(),
        });
      }

      await Promise.all([
        ...DEMO_INSTITUTIONS.map((inst) =>
          setDoc(doc(db, COLLECTIONS.INSTITUTIONS, inst.id), sanitizeForFirestore(inst))
        ),
        ...INITIAL_FACILITIES.map((fac) =>
          setDoc(doc(db, COLLECTIONS.FACILITIES, fac.id), sanitizeForFirestore(fac))
        ),
        ...INITIAL_BOOKINGS.map((b) =>
          setDoc(doc(db, COLLECTIONS.BOOKINGS, b.id), sanitizeForFirestore(b))
        ),
        ...approvedBusySlots.map((slot) =>
          setDoc(doc(db, COLLECTIONS.BUSY_SLOTS, slot.id), sanitizeForFirestore(slot))
        ),
        ...seededTimeSlotLocks.map((lock) =>
          setDoc(doc(db, COLLECTIONS.TIME_SLOT_LOCKS, lock.id), sanitizeForFirestore(lock))
        ),
        ...INITIAL_FACILITY_HANDLERS.map((h) =>
          setDoc(doc(db, COLLECTIONS.FACILITY_HANDLERS, h.id), sanitizeForFirestore(h))
        ),
        ...INITIAL_FACILITY_ASSIGNMENTS.map((a) => {
          const docId = getDeterministicAssignmentId(a.facilityId, a.handlerEmail);
          const { accessCodeHash: _omit, ...cloudSafeAsgn } = a;
          return setDoc(
            doc(db, COLLECTIONS.FACILITY_ASSIGNMENTS, docId),
            sanitizeForFirestore({ ...cloudSafeAsgn, id: docId })
          );
        }),
        ...Array.from(accessIndexMap.values()).map((idxDoc) =>
          setDoc(doc(db, COLLECTIONS.FACILITY_ACCESS_INDEX, idxDoc.id), sanitizeForFirestore(idxDoc))
        ),
        ...INITIAL_FACILITY_APPROVAL_LOGS.map((l) =>
          setDoc(doc(db, COLLECTIONS.FACILITY_APPROVAL_LOGS, l.id), sanitizeForFirestore(l))
        ),
      ]);

      hasVerifiedNonEmptySeed = true;
      return {
        seeded: true,
        count: DEMO_INSTITUTIONS.length + INITIAL_FACILITIES.length + INITIAL_BOOKINGS.length,
      };
    } catch (err) {
      console.warn('Firestore initial seeding deferred:', err);
      return { seeded: false, count: 0 };
    } finally {
      seedInFlightPromise = null;
    }
  })();

  return seedInFlightPromise;
}
