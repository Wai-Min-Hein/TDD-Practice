# Socket TDD

A Node.js, Express, TypeScript, WebSocket, and Socket.IO messaging project grown
outside-in using London-school TDD and object-oriented design.

## Local configuration

Copy `.env.example` to `.env`. The local setup uses:

```env
MONGODB_URI=mongodb://localhost:27017/socket-tdd
```

MongoDB must be running before starting the application:

```bash
brew services start mongodb-community@8.0
pnpm start
```

## Room polls

After `join-room`, participants can create, list, and vote in polls in their
current room. The connection that created a poll can also close it early. Polls
are stored in server memory and are cleared on restart.

| Socket.IO event | Payload |
| --- | --- |
| `create-room-poll` | `{ question, options, durationMinutes }` |
| `list-room-polls` | Omit the payload and pass the callback as the first argument |
| `get-room-poll` | `{ pollId }` |
| `vote-in-room-poll` | `{ pollId, optionId }` |
| `close-room-poll` | `{ pollId }` |

Each event acknowledges with `{ ok: true, data }` or `{ ok: false, error }`.
Creation takes two to six distinct option labels after trimming spaces and
ignoring capitalization. The poll expires after the requested number of minutes.
Each connection can vote once, and `list-room-polls` returns the newest polls
first. Results include vote counts and percentages. A closed poll has a winner
only when one option gets more votes than every other option.

Run the automated checks for the room poll review exercise.

```bash
pnpm exec vitest run tests/unit/room-poll.service.test.ts tests/e2e/room-polls.test.ts
```

## Current step: 1 — write the failing E2E acceptance test

The first happy-path behavior is:

> A message sent by one participant is delivered to another participant in the
> same room.

The acceptance test speaks only in domain terms. `MessagingSystemDriver` is the
boundary that will hide ports, Socket.IO events, acknowledgements, and process
lifecycle details.

### Run this step

```bash
pnpm install
pnpm test:e2e
```

Expected result: **RED** with this diagnostic:

```text
Messaging application is not connected yet; build the walking skeleton next
```

That failure is intentional. It proves the acceptance test runs and fails for
the missing application, not because of an unclear assertion or test setup.

## TDD notebook (not implemented yet)

- Connect the E2E system driver to a real application boundary.
- Establish the smallest Express + Socket.IO walking skeleton.
- Catch the room-join event at the boundary and discover collaborators outside-in.
- Catch the send-message event and deliver it to room participants.
- Add failures and boundary cases only after the happy path is green.
