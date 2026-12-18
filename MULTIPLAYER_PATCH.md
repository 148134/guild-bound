# Multiplayer wiring (no accounts: each visitor is an auto-assigned `Guest-xxxxxxxx`)

Your repo already has `useMultiplayer.ts` and `backend/app/main.py`, but nothing used them. Four small edits connect them.

## 1. src/components/Hud.tsx
Replace with the provided `Hud.tsx` (adds online count + connection status).

## 2. src/components/RemotePlayerShape.tsx
Add the provided new file.

## 3. src/App.tsx
```diff
+import { useMultiplayer } from './game/useMultiplayer'
```
After the `dirRef` line (`const dirRef = useRef<Vec>(...)`) add:
```diff
+  const { others, online, status } = useMultiplayer(roomId, posRef, dirRef)
```
In the JSX:
```diff
-        <RoomView room={room} player={player} nearby={nearby} onMoveTo={moveTo} />
-        <Hud roomName={room.name} />
+        <RoomView room={room} player={player} others={others} nearby={nearby} onMoveTo={moveTo} />
+        <Hud roomName={room.name} online={online} status={status} />
```

## 4. src/components/RoomView.tsx
```diff
+import { RemotePlayerShape } from './RemotePlayerShape'
+import type { RemotePlayer } from '../game/useMultiplayer'
 interface Props {
   room: RoomDef
   player: PlayerState
+  others: RemotePlayer[]
   nearby: Nearby | null
```
```diff
-export function RoomView({ room, player, nearby, onMoveTo }: Props) {
+export function RoomView({ room, player, others, nearby, onMoveTo }: Props) {
```
In the `entities` array, before the `{ y: player.y + PLAYER_RADIUS ...}` line add:
```diff
+    ...others.map((o) => ({ y: o.y + PLAYER_RADIUS, node: <RemotePlayerShape key={o.id} player={o} /> })),
```

## Run locally
```
cd backend && pip install -r requirements.txt && uvicorn app.main:app --port 8000
npm run dev          # dev auto-connects to ws://localhost:8000
```

## Deploy
- Backend (Render/Fly/Railway): `uvicorn app.main:app --host 0.0.0.0 --port $PORT`, set `ALLOWED_ORIGINS=https://your-frontend-domain` (the WebSocket Origin check rejects anything else).
- Frontend (Vercel): set `VITE_WS_URL=wss://your-backend-domain` (no trailing slash). Without it, multiplayer is disabled in production.
- Run a single backend instance: rooms are held in memory.
