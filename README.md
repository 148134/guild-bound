<img src="public/brand/crest-192.png" alt="" width="85" align="right">

# Guild Bound

An unofficial, fictional multiplayer meme-cat simulation inspired by UM Tagum Visayan Campus. Explore sunlit university grounds with pixel cats, then take on the after-dark boss arenas. Gusts carry leaves, embers and graded exam sheets through the campus.

## Garden and LDSeven market

Visitors can roam the entire garden, including the white space on either side of the island. Tap anywhere to move or use WASD, the arrow keys or the joystick. Tap the door from anywhere to walk to it. Sign in with a verified LDSeven customer account or register with an email address and the six-digit email code. Password recovery also goes through LDSeven.

- Choose a public cat nickname, gender, fur, outfit, hair and accessory. The cat menu opens the editor and **Explore campus & boss raids**.
- Walk into the blue portal east of the stalls or follow the south path between the lamps to enter **Campus Commons**. Tap the signs or use the **Campus Commons** shortcut for automatic walking. To return, walk to the east side of the Commons and press E or tap **Enter Guild Market**. The campus travel selector also works outside combat and the chase.
- Tap a stall sign or the next-step button to walk there. Shop for ready-made clothing or visit Customize to choose a fabric and describe the fit. At Pay & orders, review the estimate and accept the shop terms to place a **real pickup order**. Delivery remains available through [LDSeven](https://bbs-primo-it14.onrender.com/).
- Wait for staff confirmation, then follow the GCash instructions at the cashier. An uploaded receipt still requires staff review. The cart carries draft items and unpaid active orders until the balance reaches zero. Use Refresh or wait for the next check while the market is open.
- The browser saves your look, market XP and draft cart per customer on this device. LDSeven holds account, order and payment records. Market creatures give local XP, separate from campus combat. Other players see your public nickname, appearance, movement and cart state. The garden shows everyone as Visitor.

## Explore

- Campus Commons (starting area), Landmark Plaza, Canteen and Campus Court.
- Walk with WASD/arrows, click/tap the floor, or use the mobile joystick. Use E or the interaction prompt to travel and complete objectives. The location selector also supports quick travel outside combat and the solo chase.
- Meme cat skins, multiplayer emotes, proximity WebRTC voice chat and voice effects remain available.
- The previous neighborhood and classroom interface/API have been removed. Existing cat profiles and local quest stats remain; missions and shared events are now campus-themed.
- The camera follows the player as before. All four maps are original generated campus-inspired artwork, not exact architectural representations.

## Wardrobe and outdoor combat

Choose a cat and outfit after signing in. Open **Wardrobe** on the level badge during exploration to rotate the preview or change your look. The cat determines your class. The scarf, knight armor and magic gown are cosmetic. Changes sync over the room connection. The client uses eight directions with pre-rendered orthographic sprites, a follow camera and layered, windblown scenery.

In Campus Commons and Landmark Plaza, use **U** for a basic attack, **I** for a ranged attack and **Space** to dash. On touchscreens, tap a monster or use the action buttons. Step outside red rings to dodge counters. Dewdrops, Puffcaps and Duskwings award 30, 45 and 65 XP. Monsters reappear after 11.5 seconds. The server tracks shared HP and assists. A disconnected player can fight solo until multiplayer connects, when the shared population takes over.

Each level restores your outdoor HP and raises its maximum by 10. Outdoor knockouts return you to spawn. XP stays with the player name in this browser across outfit and class changes. Arena HP and the one-life raid rule are separate.

The original meme photos provide the front and rear views. Matching side profiles turn with each cat. The head and pixel gear follow the same eight-frame walk cycle.

Both builds use `backend/app/field.json` for patrols and balance. The sprite sheets are included. To rebake them from source, run `node scripts/render-cats.mjs` and `node scripts/render-grove.mjs` with ImageMagick's `convert` installed.

## Music and sound

Tap, click or press a key to start audio. **Daylight** plays while exploring and farming. Joining a boss raid brings in **Last Bell** until the fight ends or you leave. Music dips while you hear nearby players.

Open **😹 Emotes** to adjust **Music** and **Skill FX** separately. Set a slider to zero to mute it. The browser remembers both levels. The emote sound toggle and proximity voice chat work independently.

The two original tracks are included in `public/music`. Run `node scripts/score.mjs` with FFmpeg installed to render them again. Web Audio generates combat sounds as skills fire.

## Bardagulan at Campus Court

Pick a combat avatar at the court before joining either opt-in mode. Leaving restores your exploration skin. Use **U / I / O** for the three avatar skills, **J** to block, **Space** to dash and **L** for your ultimate. Hold U to repeat the basic attack. The caster gets a short character close-up, then the camera pulls back 350 ms before release. Other players keep their view of the warning area. Enable reduced motion on your device to skip the close-up. Touch controls use the same six skills. Blink twice before both dashes recharge together in 0.5 seconds. Holding the joystick doesn't block a second finger.

| Avatar | Class | U / I / O | Ultimate |
| --- | --- | --- | --- |
| Ginger | Fighter | Jab / Ki shot / Flash | Kamehameha · piercing beam |
| Tuxedo | Tank | Bash / Boulder / Fortify | Fault line · stun nearby enemies |
| Alien | Mage | Ember / Fireball / Hex | Meteor fall · targeted blast |
| Happy | Healer | Spark / Sun ray / Mend | Dawn chorus · area heal and damage |
| Patch | Tank | Maul / Hail / Frost | Ice citadel · quake and group shield |
| Kitten | Fighter | Flurry / Kunai / Pounce | Solar beam · quick narrow beam |
| Teary | Healer | Bubble / Tide / Veil | Moon rain · heal and shield |
| Tabby | Mage | Bolt / Comet / Warp | Star crash · meteor and stun |

Beams and meteors lock onto the nearest enemy in reach, or aim along your last movement direction. Step out of the marked area before impact. Charging roots you. A dash cancels your charge and the ultimate stays on cooldown. Tanks block more damage. Healers target the lowest-HP nearby raid member or themselves. In free-for-all PvP, support skills only help the caster. Tuning lives in `backend/app/kits.json` and is shared by both builds.

The server owns HP, cooldowns, targeting and knockout outcomes. Movement uses client-reported positions. After a PvP KO, cats respawn with brief protection. PvP is exclusive to Campus Court. The Canteen offers a separate opt-in co-op raid.

Combat uses 37 animated effects rendered from [Patch's MIT-licensed PixelFX](https://github.com/patch-gg/pixelfx) at commit `5294518ce7c72e48b6100a744596e0acf57f2826`. The transparent atlas is baked from original effects, with outcome-driven visual variants for claw swipes, impacts, cartoon POW, dust and sparks, meme shockwaves, shields and dodges, stuns, KO fireworks and victory confetti. Effects are visual only; no extra damage or scoring. Reduced-motion users receive static frames and no combat camera shake. License and attribution are included in [public/fx/NOTICE.txt](public/fx/NOTICE.txt).

## Campus objectives

Complete campus missions (Campus Rush, Deadline Dash, Canteen Rush, Campus Hoops, Lost & Found, Meme Squad and critter roundup). Shared events rotate every ten minutes; the campus chase remains a solo survival mode. Local fun points and achievements are separate from external business XP.

## Deployment

Deploy the frontend and FastAPI server together. Set `VITE_WS_URL` to the server WebSocket origin without a trailing slash and include your frontend origin in `ALLOWED_ORIGINS`. Vercel rewrites `/api/market/*` to the multiplayer server. Update `vercel.json` when changing deployments. Keep one backend worker and instance for in-memory presence, short-lived entry tickets and raids. The campus rooms retain their existing voice signaling.

Guild Bound uses the existing LDSeven service for customer authentication and transactions. The backend defaults to the live service at `https://ldseventailoring.onrender.com`. The game holds the shop token in a session-only HttpOnly cookie scoped to the market API. The market socket uses a single-use ticket. No additional user database or Google credentials are required.

For development, use a separate LDSeven test instance, set `LDSEVEN_API` to its root URL without `/api` and configure a test mail inbox there. Never place test orders against the live shop. Install `backend/requirements.txt` and run `PYTHONPATH=backend uvicorn app.main:app --port 8000`. In a second terminal run `npm ci` and `npm run dev`. Vite proxies market requests to port 8000. The offline unit tests mock the shop service.

### One life per boss raid

At zero HP, you get Game Over and the camera follows a surviving teammate. You can watch or leave to explore. Defeated players cannot heal, attack or rejoin the current fight. Once the team wins or the last survivor falls or leaves, everyone can opt into a fresh round. The two bosses have separate rosters.

Each browser gets one entry per encounter. The game stores an anonymous ID locally so changing avatars, refreshing or leaving and coming back cannot give a player another life. Guests who share a browser profile share a raid entry.

### Campus Court · Prof. El Jay boss raid

Choose **Boss raid** on the Campus Court to join the shared Pop Quiz
encounter (solo or co-op). Regular Bardagulan PvP runs separately.
Step out of the warning circle,
dodge spreading quiz orbs, and attack during the recovery window for bonus
damage. After each sweep and orb cycle, El Jay stops for three seconds.
Watch the countdown and escape the red ring before the knockback blast.
Blocking reduces both the damage and the push distance. Prof. El Jay has two phases and clears at zero power. Players can
leave at any time. Leaving uses your entry for this round.
The user-supplied portrait inspired an eight-frame character sheet. Walk frames advance with travel distance, and the swing and warning poses follow the shared server clock.

### Canteen · Miming Hitler boss raid

Choose a combat cat and **Miming Hitler · Boss raid** in the Canteen. The 950 HP
boss stalks the nearest raider. When the paw mark appears, dash away before
the jump lands. Weave through the flying fish in Sardine Storm. The three-second
nap grants bonus damage, then ends in a knockback blast. The cat speeds up
at half health. The eight-frame sheet covers walking, crouching, jumping and
sleeping. The Canteen and Court run independent encounters. Visitors can
still complete objectives and play Campus Chase without joining.

Run the server tests with `PYTHONPATH=backend python -m unittest discover -s backend/tests -v`.
Run the movement and multiplayer coordinate tests with `node --test scripts/playfield.test.mjs` on Node 24.
