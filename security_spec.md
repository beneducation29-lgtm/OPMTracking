# Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. Every `/projects/{projectId}` document must have an `ownerId` matching `request.auth.uid` on creation, and `ownerId`, `id`, and `createdAt` remain immutable after creation.
2. Every subcollection document under `/projects/{projectId}/tasks/{taskId}`, `/projects/{projectId}/riskAssessments/{taskId}`, and `/projects/{projectId}/reports/{reportId}` cannot exist without a valid parent `/projects/{projectId}` owned by `request.auth.uid` (Master Gate).
3. All document IDs (`projectId`, `taskId`, `reportId`) must match `^[a-zA-Z0-9_-]+$` and stay `<= 128` characters.
4. All writes require `request.auth != null && request.auth.token.email_verified == true`.
5. Server timestamps (`request.time`) are strictly enforced on `createdAt`, `updatedAt`, and `evaluatedAt`.
6. No unbounded arrays or shadow fields are permitted: `keys().hasAll(...) && keys().hasOnly(...)` on create, `affectedKeys().hasOnly(...)` + full entity validation on update.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Identity Spoofing on Project Create**: `ownerId: "victim-uid"` when `request.auth.uid == "attacker-uid"`.
2. **Unverified Email Write**: `request.auth.token.email_verified == false` attempting to create `/projects/p1`.
3. **ID Poisoning**: Document ID `projectId = "a".repeat(200)` or `"bad/id$!"`.
4. **Shadow Field Injection on Create**: Extra key `isAdmin: true` in `/projects/p1`.
5. **Shadow Field Injection on Update**: Update payload changing `name` plus extra field `role: "superadmin"`.
6. **Immutable Field Tampering**: Updating `ownerId` or `createdAt` on an existing project.
7. **Orphan Subcollection Write**: Creating `/projects/nonexistent/tasks/t1` without a parent project owned by caller.
8. **Cross-Tenant Task Read/List**: Listing `/projects/other-user-project/tasks` where parent `ownerId != request.auth.uid`.
9. **Blanket Project List Bypass**: Querying `/projects` without `where('ownerId', '==', request.auth.uid)`.
10. **Value Poisoning (Out-of-Range Progress)**: Updating task `progress: 999` or `progress: "100%"` (wrong type/bounds).
11. **Array Overflow**: Creating a task with `predecessorIds` containing 15 IDs (`> 10` limit) or non-string element `[123]`.
12. **Client Timestamp Forgery**: Creating a project with `createdAt: Timestamp.fromMillis(0)` instead of `serverTimestamp()`.
