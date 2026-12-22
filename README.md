<img src="public/brand/crest-192.png" alt="" width="85" align="right">

# Guild Bound

Explore a multiplayer fantasy world with meme cats, pixel gear and cooperative boss raids.

## Garden and Guild Market

Start in the peaceful garden. Tap the magical door, select **Enter Guild Market** or walk to its steps. Everyone enters as a guest. No sign-in or setup is required.

- Use WASD, the arrow keys, the joystick or a tap on the ground to walk. You can explore the white space around the island too. Garden visitors see one another as Visitor. Skills, duels and raids start in Guild Market.
- Use **Wardrobe** to choose a public nickname, gender, cat, hair and accessory. Your guest profile and market XP are saved in this browser. Other players in the market see your nickname, appearance and movement.
- Visit **Class guide** for the eight cats and their ultimates. **Raid board** lists the three market bosses. Select **Boss raid** to join a raid.
- Walk into the blue portal east of the stalls or follow the south path between the lamps to enter **Campus Commons**. Tap the signs or use the **Campus Commons** shortcut for automatic walking. To return, walk to the east side of the Commons and press E or tap **Enter Guild Market**. The travel selector also works outside combat and the chase.

The compass plaza marks the center of Campus Commons. Follow the paths north through the UMTC gate to Underground Dungeon, west through the golden fields to Volcano Kingdom, south to Ice Palace or east past the lavender beds to Guild Market. There are 28 roaming monsters across the meadow.

## Explore and equip

The follow camera, tilt-shift scenery and landscape phone layout cover the Garden, Guild Market, Campus Commons, Underground Dungeon, Volcano Kingdom and Ice Palace. Open **Edit cat** in the market or **Wardrobe** on the level badge. Each cat has a fixed role and gear.

| Role | Gear | Cats and ultimates |
| --- | --- | --- |
| Fighter | Knight armor and sword | Ginger · Kamehameha, Kitten · Heaven Strike |
| Tank | Knight armor and tower shield | Tuxedo and Patch · Earth Strike |
| Mage | Magic gown and crystal staff | Alien · Meteor fall, Tabby · Star crash |
| Healer | Trail scarf and dawn wand | Happy · Dawn chorus, Teary · Moon rain |

In the Commons and three realms, wild Dewdrops, Puffcaps and Duskwings give 30, 45 and 65 XP. Attack or assist to earn XP. Each level restores outdoor HP and increases its maximum by 10. A knockout returns you to spawn. Market XP, outdoor leveling and raid health are separate.

## Combat

Tuxedo and Patch have 160 base HP and lighter attacks. **Earth Strike** raises three stone pillars around the tank, dealing a single 28-damage area hit. A boss inside the ring falls for three seconds, cancelling its current attack and clearing its orbs. Another hit refreshes that timer. Tuxedo keeps a short stun against ordinary enemies and duel rivals. Patch shields nearby teammates.

Use the six action buttons or **U** for primary, **I** for ranged, **O** for the class skill, **J** to guard, **Space** to blink and **L** for the ultimate. Two blinks recharge together after half a second. A blink cancels an ultimate during windup. The ultimate stays on cooldown. Skill tuning lives in `backend/app/kits.json`.

- **Duel** pairs two volunteers in the same lobby. Other players are safe. Land basic attacks within 220 ms of each other to lock weapons. Tap **Clash** or press **U** repeatedly. Keep tapping through the launch and both circling passes. The cats switch sides at the first return, then rush back along opposite arcs. A six-input lead lands one 30 HP breakthrough and resets pressure. The clash has no time limit, and tied exchanges deal no damage.
- At 0 HP, the winner has 15 seconds to tap **Execute** or press **L**. Both duelists see the winner’s signature ultimate from behind their cat. This works even if the ultimate is cooling down. The KO resolves after the scene, or automatically if the winner skips it. The defeated player respawns three seconds later.
- In raids, counter a guardian’s sweep with a basic attack during its last 450 ms of windup. Beat its score before the 2.6-second clash ends to knock it down.
- **Boss raid** enters the shared raid in that lobby. Wave 1 starts with two monsters. Each wave adds one more, up to 16. Defeat all monsters and any guardian to advance. Survivors recover 20 HP between waves.
- Guardians join on waves 5, 10 and 15 with 950, 1,400 and 1,950 HP. They move faster and hit harder at each tier. Dodge the red warnings and the blast after three seconds of exhaustion.
- You have one raid life. Fallen teammates can spectate or leave. The anonymous browser key locks re-entry until victory, a wipe or the last survivor leaving. Players sharing a browser profile share an entry.
- **Leave** returns to free movement and travel. The objectives panel in the four exploration areas includes the solo Campus Chase.

## Music and sound

Tap, click or press a key to start audio. **Daylight** plays while exploring and farming. Joining a boss raid brings in **Last Bell** until the fight ends or you leave. Music dips while you hear nearby players.

Open **😹 Emotes** to adjust **Music** and **Skill FX** separately. Set a slider to zero to mute it. The browser remembers both levels. The emote sound toggle and proximity voice chat work independently.

The two original tracks are included in `public/music`. Run `node scripts/score.mjs` with FFmpeg installed to render them again. Web Audio generates combat sounds as skills fire.

## Deployment

Deploy the frontend and FastAPI server together. Set `VITE_WS_URL` to the server WebSocket origin without a trailing slash and include your frontend origin in `ALLOWED_ORIGINS`. Use one backend worker and instance for in-memory presence and raids. The garden socket only relays movement and appearance. Market and realm sockets also support combat.

For development, install `backend/requirements.txt` and run `PYTHONPATH=backend uvicorn app.main:app --port 8000`. In a second terminal run `npm ci` and `npm run dev`. To check the frontend run `npm run build` and `node --test scripts/*.test.mjs`. For server tests install `httpx` and run `PYTHONPATH=backend python -m unittest discover -s backend/tests`.
