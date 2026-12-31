# Location detail and atmosphere, candidate 0.5.2

This revision extends the existing farm props to outdoor stages 3–10. It remains a local testing candidate, not an accepted photorealistic release.

## Changes

- Every outdoor stage has a tractor, a four-wheel wooden cart and a haystack. Placement, tractor paint, parked/moving state, cart load and tools vary by stage. Moving vehicles keep separate wheel pivots and cloth animation.
- The cart has a plank floor, side rails, axles, spokes, iron bands, corner straps, draw shafts and a rope coil. Empty carts carry a pitchfork and folded canvas; loaded carts carry bound straw. Original wood and hay photo textures are retained.
- Static geometry is combined by parent and material. A tractor is 20 meshes including its contact shadow; 237–241 original static components of a farm set become 20 static material batches. Wheel and cloth joints are preserved.
- `setupAtmosphere(w, level)` in `src/atmosphere-v052.ts` returns `{root, update(dt), dispose()}`. Outdoors use four faint ground wisps outside the firing corridor and six small dust motes; indoors use eight motes. They do not change global fog, exposure or focus. World applies its separate distance haze. Low detail disables all these new atmospheric quads.
- The forest cover is a textured four-plank barricade with cap, posts and bolts. Its physical front is z=1.40, behind persistent paint at z=1.39. Its top is 1.09 m, leaving a clear observation lane even with the eye lowered. It remains present in low detail.

## Actual verification

`node tools/location-v052-qa.mjs` ran against the live Chrome game on port 5195. `qa/v052/location-atmosphere-runtime.json` reports all eight stages passing, zero JavaScript errors and zero failed HTTP requests.

The QA checked the tractor/cart/haystack meshes against each actual target ray at twelve vehicle phases, with no intersections; this is a geometric line-of-sight check, not a full gameplay difficulty test. The additional combine remains in its existing separate far-side lane. Farm dust, contact shadows and atmosphere total at most 23 effect planes; the new atmospheric effects have zero active planes in low detail. Motion, photo-texture reuse and wheel/cloth joints were also checked.

The actual game overviews for stages 3, 6 and 9 and three prop close-ups are saved under `qa/v052/`. They were visually inspected. The cart reads as textured wood and is recognizably three-dimensional. The haystack has a photo texture but still a simple sculpted outline. The existing tractor remains visibly blocky and its paint/glass are flat. Ground repetition and the photographic sky-card edge are visible in off-axis inspection views. These are known art limitations, not a photorealism pass.

The cover probe and its actual screenshot are saved as `qa/v052/cover-surface-runtime.json` and `forest-cover-paint.png`. It checks that a paint mark sits immediately in front of actual wood, and that cover does not intersect target sight lines while observing through optics.

`tsc --noEmit` passed after the module changes. No external model, image or audio generation was performed for this location revision. No public deployment was made by this agent.
