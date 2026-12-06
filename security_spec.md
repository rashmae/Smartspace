# Security Specification & Threat Model for SmartSpace

## 1. Data Invariants
- An Institution document can only be created or modified with valid schema constraints, and registration status transitions must be authorized.
- A Facility must always reference a valid `institutionId` and can only be updated or deleted by a Super Admin or an active assigned/permitted/code-unlocked handler of that specific facility.
- End-user `BookingRequest` documents are strictly isolated to the requester (`uid` or verified `requesterEmail`), Super Admins, and authorized handlers/unlocked admins of the target `facilityId`. No user can list or read another user's pending/rejected/approved booking details unless authorized for that facility.
- `FacilityBusySlot` documents contain zero PII (only `id`, `facilityId`, `institutionId`, `date`, `startTime`, `endTime`, `status: 'approved'`) so public/campus availability calendars never expose requester identities or event titles.
- Inactive or suspended user accounts cannot perform state-mutating booking or facility management operations.
- PlatformSettings cannot be modified by unprivileged standard student, faculty, or school admin accounts.
- School admins and facility handlers can only manage or approve facilities within their enrolled `institutionId` AND assigned to them personally, unless unlocked via a valid `facilityCodeTokens/{tokenHash}` proof or explicitly permitted via `facilityPermissions` by an active handler of that facility.
- Plaintext or crackable access code hashes (`accessCodeHash`) must never be stored in `facilityAssignments` documents; non-enumerable `facilityCodeTokens/{tokenHash}` documents deny `list` queries (`allow list: if false`) and only permit exact `get` lookups.
- `/facilityAccessIndex/{emailLower}` can only mutate a single facility ID per write (`facilityIds` delta +/-1) backed by an active `facilityAssignments` or `facilityPermissions` grant for that `lastModifiedFacilityId`.

## 2. The Dirty Dozen Payloads (Target Negative Scenarios)
1. **Cross-User Booking Snooping**: A verified student attempts `get` or `list` on `/bookings` filtering for another student's `requesterEmail` or `uid`.
2. **Cross-Facility Admin Tampering (Same School)**: A school admin assigned only to Facility A attempts to update `/facilities/{facilityB}`, approve a booking on Facility B, assign handlers to Facility B, or revoke Facility B's permissions without an active assignment, permission, or code unlock.
3. **Facility Code Token Enumeration**: Any authenticated user attempts a `list` query against `/facilityCodeTokens` to harvest SHA-256 access code hashes.
4. **Forged Code-Unlock Permission**: A user attempts to create `/facilityPermissions/{facilityB_userEmail}` with `grantType: 'access_code_unlock'` using a fabricated or mismatched `proofTokenHash` belonging to Facility A or a different school.
5. **Cross-School Privilege Escalation via Unlock**: A user enrolled in University A tries to unlock or accept handler delegation for a facility belonging to University B.
6. **Unauthorized Access Index Injection**: A user directly adds unauthorized `facilityId` values to `/facilityAccessIndex/{emailLower}` without a matching active assignment or permission document.
7. **Arbitrary Status Override**: A requester directly creates or updates their `BookingRequest` status to `'approved'` bypassing facility handler review.
8. **Plaintext/Hash Leakage in Assignments**: Writing `accessCodeHash` inside `/facilityAssignments` documents.
9. **Busy Slot Manipulation**: A student or unauthorized user writes a fake `/facilityBusySlots` entry to block campus venues without an approved booking.
10. **Self-Escalation**: A student or facility handler modifying their own `role` to `'super_admin'` or `'university_admin'` on `/registeredUsers`.
11. **Malicious Payload Size Flooding / Unbounded Lists**: Submitting oversized strings or giant arrays (`facilityIds`, `equipment`, `rules`) exceeding schema bounds.
12. **Impersonated Institutional Registration**: Modifying an official registration submission post-approval or impersonating another user's email in `bookings`.

All negative scenarios must be blocked by the declarative rules engine.
