const MAX_PLAYERS = 5;
const ROOM_RE = /^[A-Z0-9-]{3,20}$/;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/health") return new Response("OK");
    const match = url.pathname.match(/^\/room\/([A-Z0-9-]{3,20})$/i);
    if (match && request.headers.get("Upgrade") === "websocket") {
      const room = match[1].toUpperCase();
      if (!ROOM_RE.test(room)) return new Response("Invalid room", {status:400});
      const id = env.GAME_ROOMS.idFromName(room);
      return env.GAME_ROOMS.get(id).fetch(request);
    }
    if (env.ASSETS) return env.ASSETS.fetch(request);
    return new Response("Operation: Lost Valley", {status:200});
  }
};

export class GameRoom {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.clients = new Map();
    this.state = {startedAt: Date.now()};
    this.ctx.blockConcurrencyWhile(async () => {
      this.state = (await this.ctx.storage.get("state")) || this.state;
    });
  }

  async fetch(request) {
    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("WebSocket endpoint", {status:426});
    }
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    server.accept();
    const playerId = crypto.randomUUID().slice(0,8);
    const player = {
      id: playerId, x: 0, z: 4, yaw: 0, className: "Piyade",
      hp: 100, vehicle: null, lastUpdate: 0
    };

    if (this.clients.size >= MAX_PLAYERS) {
      server.send(JSON.stringify({type:"full", message:"Oda dolu. En fazla 5 oyuncu katılabilir."}));
      server.close(1008, "Room full");
      return new Response(null, {status:101, webSocket:client});
    }

    this.clients.set(playerId, {ws:server, player});
    server.send(JSON.stringify({
      type:"welcome", id:playerId, players:[...this.clients.values()].map(x=>x.player)
    }));
    this.broadcast({type:"playerJoined", player}, playerId);

    server.addEventListener("message", event => {
      let msg;
      try { msg = JSON.parse(event.data); } catch { return; }
      const entry = this.clients.get(playerId);
      if (!entry) return;

      if (msg.type === "state") {
        const now = Date.now();
        if (now - entry.player.lastUpdate < 35) return;
        entry.player.lastUpdate = now;
        const requestedX = clamp(Number(msg.x)||0, -145, 145);
        const requestedZ = clamp(Number(msg.z)||0, -145, 145);
        // Basic server-side speed envelope: reject impossible position jumps.
        const elapsed = Math.max(0.035, Math.min(0.5, (now - (entry.player.lastMoveAt || now - 100)) / 1000));
        const dx = requestedX - entry.player.x, dz = requestedZ - entry.player.z;
        const distance = Math.hypot(dx, dz), maxDistance = 18 * elapsed + 1.25;
        if (distance > maxDistance) {
          const scale = maxDistance / distance;
          entry.player.x += dx * scale; entry.player.z += dz * scale;
        } else { entry.player.x = requestedX; entry.player.z = requestedZ; }
        entry.player.lastMoveAt = now;
        entry.player.yaw = clamp(Number(msg.yaw)||0, -Math.PI*4, Math.PI*4);
        if (typeof msg.className === "string") entry.player.className = msg.className.slice(0,24);
        if (typeof msg.hp === "number") entry.player.hp = clamp(msg.hp,0,100);
        entry.player.vehicle = ["none","truck"].includes(msg.vehicle) ? msg.vehicle : null;
        this.broadcast({type:"state", player:entry.player}, playerId);
      } else if (msg.type === "event") {
        // Only small, non-authoritative game events are relayed in this prototype.
        if (!["objective","emote"].includes(msg.name)) return;
        this.broadcast({type:"event", from:playerId, name:msg.name});
      }
    });

    const cleanup = () => {
      this.clients.delete(playerId);
      this.broadcast({type:"playerLeft", id:playerId});
    };
    server.addEventListener("close", cleanup);
    server.addEventListener("error", cleanup);
    return new Response(null, {status:101, webSocket:client});
  }

  broadcast(data, exceptId=null) {
    const packet = JSON.stringify(data);
    for (const [id, entry] of this.clients) {
      if (id === exceptId) continue;
      try { entry.ws.send(packet); } catch {}
    }
  }
}
function clamp(v,min,max){ return Math.max(min,Math.min(max,v)); }
