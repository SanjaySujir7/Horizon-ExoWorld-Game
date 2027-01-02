# Horizon: Exoworld — Future Improvements

Remaining items from the codebase audit after completing **Batch 1** (saves, placed blocks, inventory, day/night persistence, dropped items, dev/pause menu conflict, generator version guard, GLSL `pow()` safety, hotbar dialog guard, Shift/C descent) and **Batch 2** (worker error recovery, per-chunk flora caching, in-place GPU thin-instance updates, spawn voxel clearance, Save & Quit resume guard, dynamic player collider check, loaded-chunk counter).

## Performance (Do When Profiling Shows Need)

- **Chunk processing budgets (`2.1`)** — `game/src/session/startWorld.ts`
  - Tune `MAX_PROCESSING_PER_TICK` (`20ms`), `MAX_PROCESSING_PER_RENDER` (`8ms`), and `MAX_CHUNKS_PENDING` (`300`) only if exploration causes frame stutter.
- **Bake black hole to a static PNG (`2.4`)** — `game/src/world/objects/sky/blackHoleTexture.ts`
  - Bake the `512 × 384` Schwarzschild black hole once during development and ship it as a static asset instead of running the WebGL2 bake + `gl.readPixels` on every startup.
- **Sky shader quality presets (`2.5`)** — `game/src/world/objects/sky/index.ts`
  - Add Low / Medium / High presets for integrated or weaker GPUs.
- **Lazy-load chunk edits from IndexedDB (`2.7`)** — `game/src/saves/worldSave.ts`
  - Load edits on demand as chunks stream in, cache nearby chunks, and flush/evict distant ones instead of loading every modified chunk at launch.
- **Worker job cancellation & reprioritization (`2.8`)** — `game/src/world/worldgenPool.ts`
  - Prioritize chunks closest to the player and drop obsolete jobs during fast creative flight.
- **Pre-generate audio SFX (`2.9`)** — `game/src/audio/sfx.ts`, `game/src/audio/synth.ts`
  - Pre-build common surface sound variants during loading or idle time to avoid any first-use synthesis spike.

## Robustness & Edge Cases

- **Cross-tab save locking (`1.9`)** — `game/src/saves/worldSave.ts`
  - Enforce one active tab per saved world (e.g. Web Locks API) so two open tabs cannot overwrite each other's chunk edits or race with world deletion.
- **Dropped item cap (`32/type`)** — `game/src/player/droppedItems.ts`
  - Currently silently drops the oldest item when more than 32 of the same block type are on the ground (consider merging nearby stacks instead).

## Maintenance & Long-Term Architecture

- **Centralized block definitions** — `game/src/world/blocks.ts`, `blockTextures.ts`, `player/digging.ts`, `audio/sfx.ts`
  - Unify block metadata (`id`, `name`, `solid`, `hardness`, `sound`, `textures`) into one source of truth before adding many more blocks.
- **Shared hashing / RNG utility** — `worldgen.ts`, `biomeFeatures.ts`, `luminousGrass.ts`, `lumoraTree/`
  - Extract identical seeded hash helpers without changing existing world seed outputs.
- **Typed NOA integration layer**
  - Replace repeated `noa as unknown as { ... }` casts and internal `_renderPosition` access with a small centralized typed wrapper.
- **Lifecycle cleanup (`dispose()`)**
  - Expose cleanup functions across systems (listeners, intervals, workers, Babylon meshes/materials/textures) if switching worlds without a full page reload is added later.
- **Automated regression tests**
  - Add unit tests for `dugBlocks`, `worldSave` validation/migration, `hotbar` stacking/full rejection, `gameMode` flight input, and `generator` version compatibility.
- **Bundle-size warning limit** — `game/vite.config.ts`
  - Review raised chunk warning threshold and consider code splitting if bundle size grows.
