# Agent Operating Directives & Guidelines

## 1. Overview & Purpose
This document defines the standard operating procedure (SOP) for all AI agents (Antigravity, Cursor, etc.) and human developers contributing to this repository. Following these rules ensures strict adherence to zero-knowledge security, consistent slice-by-slice delivery, and seamless context handoffs across sessions.

---

## 2. Mandatory Session Startup Protocol ("Where We Stopped")
Before writing or modifying any code in this repository, **every agent must execute this sequence**:
1. **Read [PROJECT_BRAIN.md](file:///c:/Users/Sharushan/Documents/ANITIGRAVITY%20PROJECT/PROJECT_BRAIN.md)**:
   * Inspect the `Current Execution State ("Where We Stopped")` table.
   * Note the `Active Slice` and `Exact Next Step`.
2. **Read the Target Slice in [PLAN.md](file:///c:/Users/Sharushan/Documents/ANITIGRAVITY%20PROJECT/PLAN.md)**:
   * Review the specific checklist items and verification criteria for that slice.
3. **Confirm Scope**:
   * Do **NOT** jump ahead to future slices.
   * Work strictly on the designated slice until its verification criteria pass.

---

## 3. Slice Execution & Development Lifecycle
For each assigned slice:
1. **Plan & Confirm**: Announce the specific sub-tasks to be worked on.
2. **Implement**:
   * Write clean, type-safe code (TypeScript preferred).
   * Follow zero-knowledge encryption invariants (see Section 4).
3. **Verify**:
   * Run the slice verification test (unit test, build check, or runtime validation).
   * Do not mark a slice done if any test fails.
4. **Update State**:
   * Check off completed tasks `[x]` in [PLAN.md](file:///c:/Users/Sharushan/Documents/ANITIGRAVITY%20PROJECT/PLAN.md).
   * Update `Last Completed Action` and `Exact Next Step` in [PROJECT_BRAIN.md](file:///c:/Users/Sharushan/Documents/ANITIGRAVITY%20PROJECT/PROJECT_BRAIN.md).

---

## 4. Security Invariants (Zero-Tolerance Rules)
* **Rule 1 (Zero Knowledge)**: Plaintext credentials (passwords, notes, usernames) must **NEVER** be transmitted to Firebase, external APIs, or persisted in unencrypted storage.
* **Rule 2 (No Plaintext Logging)**: Never use `console.log` or debug statements on raw user passwords, master passwords, or encryption keys.
* **Rule 3 (Authenticated Encryption)**: Only use AES-256-GCM. Unauthenticated modes (e.g., AES-CBC, AES-ECB) are strictly forbidden.
* **Rule 4 (Volatile Keys Only)**: Encryption keys must only exist in runtime memory and must be scrubbed on vault lock or inactivity timeout.

---

## 5. Session Pause / Handoff Protocol
When finishing a turn, pausing work, or awaiting user feedback:
1. Ensure the code builds and there are no uncommitted dangling syntax errors.
2. Update the `Current Execution State` table in [PROJECT_BRAIN.md](file:///c:/Users/Sharushan/Documents/ANITIGRAVITY%20PROJECT/PROJECT_BRAIN.md) with:
   * Current Phase
   * Active Slice
   * Last Completed Action
   * Exact Next Step
3. Report progress clearly to the user with references to the completed slice and what will happen next.

---

## 6. Document Ecosystem Map
* [SPEC.md](file:///c:/Users/Sharushan/Documents/ANITIGRAVITY%20PROJECT/SPEC.md) - Product Specification
* [GOAL.md](file:///c:/Users/Sharushan/Documents/ANITIGRAVITY%20PROJECT/GOAL.md) - Vision & Milestones
* [PLAN.md](file:///c:/Users/Sharushan/Documents/ANITIGRAVITY%20PROJECT/PLAN.md) - Slice Checklist
* [PROJECT_BRAIN.md](file:///c:/Users/Sharushan/Documents/ANITIGRAVITY%20PROJECT/PROJECT_BRAIN.md) - State & Memory
