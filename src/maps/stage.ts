import { MapSpec } from "../engine/maps/specs"

/** A plain stage: white floor, dark border (drawn by the engine's walls). In cm. */
export const STAGE = { width: 150, height: 100 }
const W = STAGE.width
const H = STAGE.height

export const create = (): MapSpec => ({
    name: "Stage",
    width: W,
    aspectRatio: W / H,
    color: "#ffffff",
    // Start spots, all facing the front of the stage (the bottom edge)
    spawns: [
        { pos: { x: W * 0.35, y: H * 0.5 }, angle: 180 },
        { pos: { x: W * 0.65, y: H * 0.5 }, angle: 180 },
        { pos: { x: W * 0.2, y: H * 0.5 }, angle: 180 },
        { pos: { x: W * 0.8, y: H * 0.5 }, angle: 180 },
        { pos: { x: W * 0.5, y: H * 0.3 }, angle: 180 },
        { pos: { x: W * 0.5, y: H * 0.7 }, angle: 180 },
    ],
    entities: [],
})
