# Cadence Security Specification (Phase 0)

## 1. Data Invariants & Master Source of Truth

1. **Parent Ownership Invariant**: Every subcollection document under `/users/{userId}/workouts/{workoutId}`, `/users/{userId}/dailyLogs/{dateId}`, `/users/{userId}/metrics/{metricId}`, and `/users/{userId}/routines/{routineId}` cannot exist without an existing parent `/users/{userId}` document (`exists(...)` Master Gate on create).
2. **Verified Identity & Strict Owner Isolation**: All reads and writes require `request.auth != null`, `request.auth.token.email_verified == true`, and `request.auth.uid == userId`. No blanket `isSignedIn()` reads or list queries are allowed.
3. **Immutability & Temporal Integrity**: `userId` and `createdAt` are immutable once written; `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
4. **Strict Key & Size Bounding**: Every write enforces `keys().hasAll(...)` and `keys().hasOnly(...)` on create and `affectedKeys().hasOnly(...)` on update, with explicit `.size()` bounds on every string and array.
5. **Path Variable Hardening**: Every document ID path variable is validated with `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars), and `dailyLogs/{dateId}` enforces `date == dateId` (`^\d{4}-\d{2}-\d{2}$`).

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Identity Spoofing (Profile)**: User A writes to `/users/userB` or sets `userId: "userB"`.
2. **Ghost / Shadow Field Injection**: User appends `isAdmin: true` or `tier: "pro"` to `/users/{uid}`.
3. **Unverified Email Bypass**: Token has `email_verified: false` attempting create/update.
4. **Orphaned Subcollection Write**: Creating `/users/{uid}/workouts/{id}` when `/users/{uid}` does not exist.
5. **Client Timestamp Forgery**: Setting `createdAt` or `updatedAt` to a client-chosen past/future timestamp instead of `request.time`.
6. **Immutable Field Mutation**: Updating `userId` or `createdAt` on an existing `WorkoutLog`.
7. **ID Poisoning**: Creating a document with a 500-character or path-traversal ID (`../admin`).
8. **Value / Type Poisoning**: Sending `durationMinutes: "thirty"` or `durationMinutes: 99999` or `title: <2000 chars>`.
9. **DailyLog Date Mismatch**: Creating `/users/{uid}/dailyLogs/2026-12-08` with `date: "2026-01-01"`.
10. **Unbounded Array Exhaustion**: Creating `CustomRoutine` with 50 items in `exerciseLines` or non-string element `exerciseLines: [123]`.
11. **Invalid Enum Injection**: Setting `category: "hacking"` or `primaryGoal: "unlimited"`.
12. **Unauthorized List Scraping**: Listing `/users/userB/workouts` as User A or omitting `userId` ownership check.
13. **Pricing Cap Bypass**: Attempting to write `amountUsd: 99` or `planId: "enterprise"` to `/users/{uid}/subscription/current`.

