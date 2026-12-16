# Operation: Lost Valley — Render deploy package (v0.4.0)

A browser 3D multiplayer prototype with shareable room links and up to five simultaneous players per room.

## Render deployment

1. Extract this ZIP on your computer.
2. Create a new **public or private GitHub repository** and upload the contents of this folder (the `package.json`, `server.js`, `render.yaml`, `public/` folder, etc. must be at the repository root).
3. In Render, choose **New + → Blueprint** and select that GitHub repository. Render reads `render.yaml`; approve creation of the `operation-lost-valley` web service.
   - Alternative: choose **New + → Web Service**, connect the repository, set Runtime to **Node**, Build Command to `npm install`, and Start Command to `npm start`.
4. Wait until the service is **Live**, then open its `onrender.com` URL.
5. Create or enter a room code, press **JOIN**, then press **DAVET LİNKİNİ KOPYALA** and send that URL to your friend.

Both players must open the exact same invite URL (same room code). The server allows up to five simultaneous players in each room.

## Notes and limits

- Uses a Node.js HTTP server and WebSocket (`ws`), so it is compatible with Render Web Services. HTTPS/WSS is handled automatically by Render's proxy.
- Room state is held in server memory. It is not persistent and is lost when the service restarts or spins down. Render's free service may spin down after inactivity, so the first visit can take a little time to wake it.
- Use one Render instance/one service instance for this prototype; in-memory rooms are not shared across multiple instances.
- This is a multiplayer foundation, not a finished competitive game. Player positions are relayed with basic speed limiting; NPCs and hit detection remain client-side. Full authoritative simulation, anti-cheat, persistent progression, and full vehicle/heli systems are not implemented.

## Local test

Requires Node.js 20+.

```bash
npm install
npm start
```

Open `http://localhost:10000`. Open the same room in another browser/device on the same reachable network to test multiplayer. Health check: `/health`.
