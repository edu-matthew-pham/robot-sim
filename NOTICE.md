# Third-party code

`src/engine/` is adapted from **botsim**, the simulator in
[microsoft/microbit-robot](https://github.com/microsoft/microbit-robot)
(`botsim/src`), Copyright (c) Microsoft Corporation, MIT licence.
The licence text is in [`third_party/botsim/LICENSE`](third_party/botsim/LICENSE).

Changes from the original:

- `sim/index.ts`: an `onStep` hook, `spawnBot` can take a chosen spawn point, darker walls, and a near-solid chassis colour.
- `external/protocol.ts`: robot state includes `arms` (degrees), matching
  edu-matthew-pham/microbit-robot v2.9.0.

`src/bridge/makecode.ts` is adapted from botsim's `services/makecodeService.ts`.

This project is not affiliated with or endorsed by Microsoft or MakeCode.
