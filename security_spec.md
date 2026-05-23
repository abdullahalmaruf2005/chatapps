# security_spec.md

## 1. Data Invariants

1. **User Ownership & PII Isolation**:
   - Every user's public profile `users/{userId}` can be read by other authenticated users so they can inspect display names and avatars.
   - However, the subcollection `users/{userId}/private/info` containing the user's authentic phone number (PII) is strictly private—only the user themself (`request.auth.uid == userId`) can read or write it.
   - No user can set or alter their creator roles or spoof their identity because UIDs are checked against `request.auth.uid`.

2. **Chat Room Membership Enforcements**:
   - An authenticated user can only view/read a `room` if their UID is part of the `members` list of that room.
   - A user can only write/create a room if they are designated as a member, and `members` is strictly capped at `10` to avoid unbounded resource consumption.
   - Members cannot access rooms they were not invited to or are not a member of.

3. **Message Security & Relational Gates**:
   - No message can be posted to a chat room unless the sender is currently a member of that chat room (`request.auth.uid in get(/databases/$(database)/documents/rooms/$(roomId)).data.members`).
   - Senders cannot forge the `senderId` key—it must strictly match `request.auth.uid`.
   - Message text must be bounded between `1` and `2000` characters to prevent Denial-of-Wallet resource consumption attacks.

## 2. The "Dirty Dozen" Malicious Payloads

The following payloads represent security threats that our ruleset will strictly block:

1. **User Spoofing (Create User for other UID)**:
   - Target: `users/different_user_uid`
   - Payload: `{ "displayName": "Attacker", "createdAt": "request.time" }` as user `attacker_uid`.
   - Expected Result: `PERMISSION_DENIED` (cannot write to user doc with different ID).

2. **Ghost-Field Injection on Profile Creation**:
   - Target: `users/my_uid`
   - Payload: `{ "displayName": "Me", "createdAt": "request.time", "isAdmin": true }`
   - Expected Result: `PERMISSION_DENIED` (strict schema prevents extra keys).

3. **PII Scraping Attack (Read other user's phone)**:
   - Target: `users/victim_uid/private/info`
   - Action: `get` by user `attacker_uid`.
   - Expected Result: `PERMISSION_DENIED`.

4. **PII Overwrite Attack**:
   - Target: `users/victim_uid/private/info`
   - Payload: `{ "phoneNumber": "+15555555555", "createdAt": "request.time" }` by user `attacker_uid`.
   - Expected Result: `PERMISSION_DENIED`.

5. **Unauthorized Room Access (Get non-member room)**:
   - Target: `rooms/private_room_1` (where attacker is not in `members`)
   - Action: `get` or `list` by user `attacker_uid`.
   - Expected Result: `PERMISSION_DENIED`.

6. **Shadow Member Injection (Force join a private room)**:
   - Target: `rooms/private_room_1` (with existing member list: `["victim"]`)
   - Payload: Adding `attacker_uid` directly, bypassing owner controls.
   - Expected Result: `PERMISSION_DENIED`.

7. **Room Creator Spoofing**:
   - Target: `rooms/new_room`
   - Payload: `{ "isGroup": true, "members": ["attacker_uid"], "createdBy": "victim_uid", "createdAt": "request.time" }` as `attacker_uid`.
   - Expected Result: `PERMISSION_DENIED` (createdBy must match authenticated user's ID).

8. **Unbounded Room Expansion (Denial of Wallet)**:
   - Target: `rooms/new_room`
   - Payload: `{ "isGroup": true, "members": ["u1", "u2", "u3", "u4", "u5", "u6", "u7", "u8", "u9", "u10", "u11"], ... }`
   - Expected Result: `PERMISSION_DENIED` (members must be <= 10).

9. **Foreign Room Spammer (Post to rooms that attacker is not a member of)**:
   - Target: `rooms/private_room_1/messages/msg_999`
   - Payload: `{ "text": "spam", "senderId": "attacker_uid", "senderName": "Attacker", "sentAt": "request.time" }` where `attacker_uid` is NOT in `private_room_1.members`.
   - Expected Result: `PERMISSION_DENIED` (Master Gate blocks foreign messages).

10. **Sender Identity Impersonation (Spoof senderId)**:
    - Target: `rooms/group_room_1/messages/msg_123`
    - Payload: `{ "text": "hello", "senderId": "victim_uid", "senderName": "Victim", "sentAt": "request.time" }` requested by `attacker_uid`.
    - Expected Result: `PERMISSION_DENIED` (senderId must match `request.auth.uid`).

11. **Massive Payload Injection (Resource exhaustion)**:
    - Target: `rooms/group_room_1/messages/msg_124`
    - Payload: `{ "text": "a".repeat(3000), "senderId": "attacker_uid", "senderName": "Attacker", "sentAt": "request.time" }`
    - Expected Result: `PERMISSION_DENIED` (text size <= 2000).

12. **Future Timestamp Forgery**:
    - Target: `rooms/group_room_1/messages/msg_125`
    - Payload: `{ "text": "hello", "senderId": "attacker_uid", "senderName": "Attacker", "sentAt": "2100-01-01T00:00:00Z" }`
    - Expected Result: `PERMISSION_DENIED` (timestamp must match `request.time`).
