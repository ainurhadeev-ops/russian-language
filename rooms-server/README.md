# Comma Wars rooms (Cloudflare Workers Free)

This service stores password-protected room definitions and matches waiting players in the same room into independent two-player WebRTC duels. It relays only connection codes, never game state or media. It does not use TatNet. No student accounts are needed.

## Deploy once
1. Create/sign in to a Cloudflare account on the Workers Free plan. No paid upgrade is needed for this prototype. If the daily free limits are exhausted, the service may stop until the next reset.
2. In a clone of this repository, run:
   ```sh
   cd rooms-server
   npm install
   npx wrangler login
   npx wrangler deploy
   npx wrangler secret put ROOMS_ADMIN_KEY
   npx wrangler secret put ROOMS_PASSWORD_PEPPER
   ```
   Choose a unique random 20+ character admin key that you keep privately. The pepper is a different random secret (at least 20 characters); keep it stable. Never put either into GitHub or the frontend.
3. Copy the HTTPS address of the deployed worker (workers.dev), then set only that **public URL** in `games/comma-wars/rooms-config.js` and commit to the main branch. The frontend is served from `https://ainurhadeev-ops.github.io` (the Worker checks the Origin). For another site origin, set the optional Worker variable `ALLOWED_ORIGIN` to that precise origin.
4. Open Comma Wars → Комната → Администратор. Enter the private key, name, shared password (at least 4 characters), and bank, then create the room.
5. Students enter the room name, password and nickname, click "Найти соперника", and are matched in pairs. A player can go back into the lobby after a match. The room password is checked only by the service; it is not stored in GitHub.

The service uses a private HMAC pepper and per-room salt for password verification; basic login limits apply, and membership is scoped to the current connection. Room names and password hashes are persisted in SQLite-backed Durable Object storage. Nicknames and connection state are temporary WebSocket attachments. No game state is stored. STUN helps establish WebRTC connectivity; isolated or symmetric NAT networks may still require TURN, which is not included in this prototype. Test across the school and home networks before wider use.
