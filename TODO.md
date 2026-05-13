# TODO - Event Registration Fix

- [ ] Implement missing student event registration APIs in `server.js`:
  - [ ] GET `/api/users/check-registration?email=&eventId=`
  - [ ] POST `/api/users/register-event`
  - [ ] POST `/api/users/unregister-event`
- [ ] Ensure endpoints use `User.registerForEvent` / `User.unregisterFromEvent` and also update `Event.participants` using `Event.registerParticipant` / `Event.cancelRegistration`.
- [ ] Return response payloads compatible with `HTML/user.html`:
  - [ ] `check-registration` returns `{ isRegistered: true/false }`
  - [ ] `register-event` returns non-2xx with `{ code: 'ALREADY_REGISTERED', message }` when already registered
- [ ] Quick test from browser UI (`HTML/user.html`):
  - [ ] Register for an event
  - [ ] Prevent double-registration
  - [ ] Unregister from an event

