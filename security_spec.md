# Security Specification — Blog Studio & Real-Time Live Chat

## 1. Data Invariants
1. Only a verified administrator (`request.auth.token.email_verified == true` and either email `ajsm1276@gmail.com` or an existing `/admins/{uid}` record) may create, edit, publish, unpublish, or delete blog posts.
2. Public visitors may only read or list blog posts where `status == 'published'`. Drafts are strictly invisible to non-admins.
3. Chat threads contain PII (`visitorEmail`) and are strictly isolated: a visitor may only `get`, `list`, `create`, and update their own thread (`visitorUid == request.auth.uid`), and only the admin may list all threads.
4. Messages in `/chatThreads/{threadId}/messages/{messageId}` inherit authorization from the parent `/chatThreads/{threadId}` document via `get()` / `getAfter()`. Messages are append-only for visitors and immutable once sent.
5. All IDs are restricted to `^[a-zA-Z0-9_\-]+$` and `<= 128` chars; all timestamps must match `request.time`; shadow fields are rejected via `hasAll` + `hasOnly` on create and `affectedKeys().hasOnly` on update.

## 2. The "Dirty Dozen" Attack Payloads
1. Unverified user claiming admin email (`email: 'ajsm1276@gmail.com'`, `email_verified: false`) attempting to write `/posts/p1` -> **DENIED**.
2. Visitor adding shadow field `{ ..., isFeatured: true }` to `/posts/p1` -> **DENIED**.
3. Visitor trying to list draft posts (`where('status', '==', 'draft')`) -> **DENIED**.
4. Non-admin creating `/admins/{uid}` to self-assign admin role -> **DENIED**.
5. Visitor creating `/chatThreads/t1` with spoofed `visitorUid: 'other-uid'` -> **DENIED**.
6. Visitor creating `/chatThreads/t1` with spoofed `visitorEmail: 'victim@example.com'` -> **DENIED**.
7. Visitor listing all `/chatThreads` without `where('visitorUid', '==', request.auth.uid)` -> **DENIED**.
8. Visitor flipping `status: 'closed'` or `lastSenderRole: 'admin'` on their own thread -> **DENIED**.
9. Visitor sending message into another visitor's `/chatThreads/other/messages/m1` -> **DENIED**.
10. Visitor sending message with `senderRole: 'admin'` -> **DENIED**.
11. Visitor sending a 10KB message body (`text.size() > 2000`) or malformed document ID (`../../evil`) -> **DENIED**.
12. Visitor backdating `createdAt` or `updatedAt` instead of `request.time` -> **DENIED**.

## 3. Manual Verification Summary
All 12 payloads are blocked by explicit rules in `firestore.rules` (enforced via `isAdmin()`, `isValidPost()`, `isValidChatThread()`, `isValidChatMessage()`, `isValidId()`, `request.time`, and `affectedKeys().hasOnly()`).
