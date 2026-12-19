Drop these into your project (same paths):
- public/skins/cat0..cat7.png  (new)
- src/game/skins.ts            (replaced)
- src/components/SkinShape.tsx (replaced)
- src/components/NameGate.tsx  (replaced)
- styles-patch.css: swap the `.name-card .skin-slot svg` rule in src/styles.css for the `img` rule.
Skin order = id sent to the backend (0-7), so SKIN_COUNT = 8 stays correct.


## Barangay objectives

Open the Objectives panel inside the neighborhood. Select a mission and walk to its gold marker; press E (or the interaction button). Basketball shots use a timing meter, and the distraction mission uses the emote menu. Curfew Chase remains the solo survival mode.

A neighborhood-wide event changes every 10 minutes (brownout, chicken uprising, or sardinas emergency). Purple markers are shared across world rooms when connected to the updated WebSocket backend; offline players can collect their own copies. Fun points and achievements are stored per local cat profile and are separate from external business activity XP. The shared event is in memory on one backend instance and resets if that server restarts.

## Bardagulan Arena

The basketball court is an opt-in cartoon PvP arena. Join Bardagulan to fight other opted-in players. Use F (slap), G (tsinelas), Q (meme stun), R (block), and Space (dodge), or tap the five combat buttons. Attacks automatically target the nearest eligible player in range. The server owns HP, cooldowns, damage and knockout outcomes; positioning still uses the game's existing client-reported movement. After a knockout, cats respawn at full health with brief protection. Leave Bardagulan to return to missions; classrooms and all other areas are safe. Knockouts award local fun points and achievements. Combat requires the updated multiplayer backend.

## UMTC Visayan Campus

The UMTC Campus exit at the east end of The Kanto leads to an original, fictionalized campus-inspired background with mature tropical trees, red-roofed covered walkways, and shaded paths, inspired by the [UM Tagum Visayan Campus location and photos](https://maps.app.goo.gl/iFMMRt2Ejz7Asq9m8) (not an exact architectural rendering or an official university game). Explore the student commons, talk to the Campus Guide and Class Rep, or take the covered walkway to UMTC Landmark Plaza, a separate walkable multiplayer room using an original wide‑angle game recreation inspired by the supplied real UMTC landmark photograph. Cats can explore the plaza, emote and talk using the existing multiplayer system, enter Classrooms from the paved path on the right, or return to campus. The game's Classrooms toolbar shortcuts to the landmark before opening the lobby there. The new room requires the updated multiplayer backend. The Campus Rush personal mission awards 90 fun points. Room movement, voice and emotes use the same multiplayer connection as the other maps; PvP remains restricted to the basketball court.
