Drop these into your project (same paths):
- public/skins/cat0..cat7.png  (new)
- src/game/skins.ts            (replaced)
- src/components/SkinShape.tsx (replaced)
- src/components/NameGate.tsx  (replaced)
- styles-patch.css: swap the `.name-card .skin-slot svg` rule in src/styles.css for the `img` rule.
Skin order = id sent to the backend (0-7), so SKIN_COUNT = 8 stays correct.
