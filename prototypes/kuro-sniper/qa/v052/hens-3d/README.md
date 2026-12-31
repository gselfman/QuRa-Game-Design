# Original QuRa 3D hens — 0.5.2

`CharacterRig` now builds genuine closed three-dimensional anatomy. Character bodies, heads, beaks, combs, wattles, eyes, wings, tails, legs and costumes are meshes; the rig does not render a character image on a plane. Every feather leaf has two curved surfaces joined at the rim, with a raised rachis and original procedural barb/vane maps. Vertex colours are converted to linear light before PBR shading.

The five costumes interpret the owner's existing canonical QuRa references: Ryaba's straw hat, spectacles, brown vest/bag and boots; Fool's bright turban and rainbow plumage; Professor's spectacles, white coat, pens, magnifier and mismatched footwear; Fighter's dark plumage, red bandana, green vest and colourful marker; Glamour's pink outfit, hat/bow, spectacles and bag. These are original stylized 3D interpretations, not scanned animals or exact photogrammetric replicas of the portrait images.

## Integration API

- Constructor remains `(scene, parent, code, recipe, textures)` for compatibility. Legacy recipe/texture arguments are unused.
- `root`, `body`, `head`, `wingL`, `wingR`, `legL`, `legR`, `meshes`, `materials`, `rest`, `animate(...)`, `dispose()` retain their roles.
- `ready` resolves after initial material compilation. A loading gate can await it.
- `setLowDetail(low)` removes fine surface/accessory groups while keeping genuine volumetric bodies/wings/heads/feet.
- `setFacing(direction, speed, dt)` turns an internal yaw pivot smoothly. Forward is local -Z; positive world-X travel turns the hen toward +X. Do not mirror the rig with a negative X scale or apply the old 2D turnScale squash.
- Feet anchor at Y=0, measured height 1.48–1.59 m, width 1.16–1.18 m, depth including tail 1.26–1.28 m. Body and head joints are suitable parents for armour and helmet props.
- World must keep the legacy `bird` card disabled in every graphics quality mode. CharacterRig itself has no card fallback.

## Rendering cost and lifecycle

Measured on the development Mac/Chrome: 25–31 merged meshes per model, 38,199–51,972 vertices. Normal view draws 24–30 anatomical/material groups (blink state adds its lid group briefly); low view draws 15–20. Meshes are merged per anatomical joint and material, not one draw call per feather. Two original 128²/256² micro/vane textures are shared per scene.

Merged geometry is retained in disabled geometry-master meshes once per character per scene; subsequent round instances share those exact GPU buffers. Masters are never rendered or shadow casters. Three actual spawn/dispose cycles confirmed geometry identity remains shared and active anatomy remains 3D. New instance materials can be disposed independently. Cached construction was 9.9–24.3 ms in this run versus 28.2–73.4 ms for first construction; this is a measured desktop proxy, not a weak-PC or physical-mobile performance certificate.

Legacy sprite-rig layer textures need not be fetched after world integration. Keep portrait artwork for menus as required.

## Evidence

`tools/hen-3d-qa.mjs` ran an actual Chrome/WebGL studio using the game's engine and HDR environment. It checks all five model bounds, 3D metadata, low-detail mode, heading signs, positive scale, nonempty rendered frames and shared geometry lifecycle. `report.json` records the successful run with zero JavaScript/HTTP errors. Real images include front/side/rear/three-quarter views and held fall/walk/peck/dance poses. The peck pose is sampled at its real peak; the beak reaches floor level through articulated body/head motion.

The isolated studio is development-only (`src/hen-3d-preview.ts` is not imported by the game and is absent from production bundles). Earlier room-based side/rear inspection was occluded by neighbouring hens and the booth wall and was replaced by the controlled studio views. An initial feather backface index bug and washed-out colour conversion were corrected before this final evidence. No claim is made that first drafts passed visual review.
# Visual gate: REJECTED

The user rejected this procedural candidate as unattractive and unlike the original characters. The PASS values below concern geometry/runtime checks only. They are not visual approval. Do not publish these characters. Image-conditioned reconstruction is pending; see AI_CHARACTER_RECONSTRUCTION_V052.md at the project root.

