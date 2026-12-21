<img src="public/brand/crest-192.png" alt="" width="85" align="right">

# Guild Bound

An unofficial, fictional multiplayer meme-cat simulation inspired by UM Tagum Visayan Campus. Explore sunlit university grounds with pixel cats, then take on the after-dark boss arenas. Gusts carry leaves, embers and graded exam sheets through the campus.

## Garden and LDSeven market

Visitors can roam the entire garden, including the white space on either side of the island. Tap anywhere to move or use WASD, the arrow keys or the joystick. Tap the door from anywhere to walk to it. Sign in with a verified LDSeven customer account or register with an email address and the six-digit email code. Password recovery also goes through LDSeven.

- Choose a public cat nickname, gender, cat, hair and accessory. The cat menu opens the editor and **Explore campus & boss raids**.
- Walk into the blue portal east of the stalls or follow the south path between the lamps to enter **Campus Commons**. Tap the signs or use the **Campus Commons** shortcut for automatic walking. To return, walk to the east side of the Commons and press E or tap **Enter Guild Market**. The campus travel selector also works outside combat and the chase.
- Tap a stall sign or the next-step button to walk there. Shop for ready-made clothing or visit Customize to choose a fabric and describe the fit. At Pay & orders, review the estimate and accept the shop terms to place a **real pickup order**. Delivery remains available through [LDSeven](https://bbs-primo-it14.onrender.com/).
- Wait for staff confirmation, then follow the GCash instructions at the cashier. An uploaded receipt still requires staff review. The cart carries draft items and unpaid active orders until the balance reaches zero. Use Refresh or wait for the next check while the market is open.
- The browser saves your look, market XP and draft cart per customer on this device. LDSeven holds account, order and payment records. Market creatures give local XP, separate from campus combat. Other players see your public nickname, appearance, movement and cart state. The garden shows everyone as Visitor.

## Explore and equip

The close follow camera and landscape phone layout cover the Garden, Guild Market, Campus Commons, Underground Dungeon, Volcano Kingdom and Ice Palace. Open **Edit cat** in the market or **Wardrobe** on the level badge. Each cat has a fixed role and gear.

| Role | Gear | Cats and ultimates |
| --- | --- | --- |
| Fighter | Knight armor and sword | Ginger · Kamehameha, Kitten · Heaven Strike |
| Tank | Knight armor and tower shield | Tuxedo · Fault line, Patch · Ice citadel |
| Mage | Magic gown and crystal staff | Alien · Meteor fall, Tabby · Star crash |
| Healer | Trail scarf and dawn wand | Happy · Dawn chorus, Teary · Moon rain |

Outside the two shop lobbies, wild Dewdrops, Puffcaps and Duskwings give 30, 45 and 65 XP. Attack or assist to earn XP. Each level restores outdoor HP and increases its maximum by 10. A knockout returns you to spawn. Market XP, outdoor leveling and raid health are separate.

## Combat

Use the six action buttons or **U** for primary, **I** for ranged, **O** for the class skill, **J** to guard, **Space** to blink and **L** for the ultimate. Two blinks recharge together after half a second. A blink cancels an ultimate during windup. The ultimate stays on cooldown. Skill tuning lives in `backend/app/kits.json`.

- **Duel** pairs two volunteers in the same lobby. Other players are safe. Knocked-out duelists respawn after three seconds.
- **Boss raid** enters the shared raid in that lobby. Wave 1 starts with two monsters. Each wave adds one more, up to 16. Defeat all monsters and any guardian to advance. Survivors recover 20 HP between waves.
- Guardians join on waves 5, 10 and 15 with 950, 1,400 and 1,950 HP. They move faster and hit harder at each tier. Dodge the red warnings and the blast after three seconds of exhaustion.
- You have one raid life. Fallen teammates can spectate or leave. The anonymous browser key locks re-entry until victory, a wipe or the last survivor leaving. Players sharing a browser profile share an entry.
- **Leave** returns to free movement, shopping and travel. The objectives panel in the four exploration areas includes the solo Campus Chase.

## Music and sound

Tap, click or press a key to start audio. **Daylight** plays while exploring and farming. Joining a boss raid brings in **Last Bell** until the fight ends or you leave. Music dips while you hear nearby players.

Open **😹 Emotes** to adjust **Music** and **Skill FX** separately. Set a slider to zero to mute it. The browser remembers both levels. The emote sound toggle and proximity voice chat work independently.

The two original tracks are included in `public/music`. Run `node scripts/score.mjs` with FFmpeg installed to render them again. Web Audio generates combat sounds as skills fire.

## Deployment

Deploy the frontend and FastAPI server together. Set `VITE_WS_URL` to the server WebSocket origin without a trailing slash and include your frontend origin in `ALLOWED_ORIGINS`. Vercel rewrites `/api/market/*` to the multiplayer server. Update `vercel.json` when changing deployments. Keep one backend worker and instance for in-memory presence, short-lived entry tickets and raids. The campus rooms retain their existing voice signaling.

Guild Bound uses the existing LDSeven service for customer authentication and transactions. The backend defaults to the live service at `https://ldseventailoring.onrender.com`. The game holds the shop token in a session-only HttpOnly cookie scoped to the market API. The market socket uses a single-use ticket. No additional user database or Google credentials are required.

For development, use a separate LDSeven test instance, set `LDSEVEN_API` to its root URL without `/api` and configure a test mail inbox there. Never place test orders against the live shop. Install `backend/requirements.txt` and run `PYTHONPATH=backend uvicorn app.main:app --port 8000`. In a second terminal run `npm ci` and `npm run dev`. Vite proxies market requests to port 8000. The offline unit tests mock the shop service.
