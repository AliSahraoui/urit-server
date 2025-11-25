# URIT

Java 21 + Undertow WebSocket server with a browser client for a multiplayer tag game. Features rooms with 4-letter codes, skins/avatars, obstacles, and an in-browser “shop” (local/simulated).

## Run
1) Requirements: JDK 21+; Gradle (wrapper included).  
2) From the project root:  
   - Windows PowerShell:  
     ```powershell
     $env:PATH += ";$HOME\scoop\shims"   # if using Scoop Gradle
     $env:PORT=8080                     # optional; defaults to 8080
     .\gradlew run
     ```
3) Open `http://localhost:<PORT>/` in your browser (open two tabs to test multiplayer).
4) Stop the server with `Ctrl+C`.

## Gameplay basics
- Movement: WASD; server runs a 20 Hz tick and is authoritative for positions/tagging.
- Rooms: 4-char codes (A-Z, 0-9). Leave blank to auto-generate; share the code to join.
- “It”: The tagged player turns into a red monster sprite; normal sprites/skins resume when not “it.”
- Obstacles: Static colliders on the map; server blocks movement through them.
- Shop/skins/avatars: Local-only (simulated purchases); unlocked/equipped stored in localStorage.
- Pings: Simple ping/pong; idle clients time out and are removed.

## Debug / dev tips
- Change port: set `PORT` env before `gradlew run` (e.g., `$env:PORT=9090`).
- Headless builds: `.\gradlew build` or `.\gradlew compileJava`.
- Restart stuck daemon: `.\gradlew --stop`.
- Live reload: none baked in—Ctrl+C, restart, hard refresh (Ctrl+F5) in browser to bypass cache.
- Logs: server logs to stdout; watch for Undertow startup and room/game log lines.

## Protocol (JSON over WebSocket)
- Client → Server:
  - `{"type":"join","name":"Name","room":"ABCD","skin":"aqua","avatar":"pikachu"}`
  - `{"type":"input","seq":1,"up":true,"down":false,"left":false,"right":true}`
  - `{"type":"ping","ts":<clientMs>}`
- Server → Client:
  - `{"type":"joined","playerId":"...","room":"ABCD","it":"player-id"}`  
  - `{"type":"state","room":"ABCD","tick":123,"it":"player-id","players":[{id,name,skin,avatar,x,y,vx,vy,isIt}], "obstacles":[{x,y,w,h}]}`  
  - `{"type":"error","message":"..."}`

## Project layout
- `src/main/java/com/urit/server`: server code (Undertow bootstrap, rooms, game loop).
- `src/main/resources/static`: browser client (HTML/CSS/JS, shop/skins UI).
- `build.gradle`, `settings.gradle`: Gradle config (main class `com.urit.server.ServerMain`).

## Testing locally
- Open multiple tabs/windows to move two players; confirm tagging switches “it.”
- Try custom room codes (4 chars) to ensure uppercase normalization works.
- Check obstacles block movement and stay visible.
- Pick different skins/avatars in the shop, ensure selection shows in-game.
