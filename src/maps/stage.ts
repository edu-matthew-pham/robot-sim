import {
    defaultBoxShape,
    defaultCircleShape,
    defaultColorBrush,
    defaultEntity,
    defaultEntityShape,
    defaultShapePhysics,
    defaultStaticPhysics,
    EntityShapeSpec,
} from "../engine/sim/specs"
import { MapSpec } from "../engine/maps/specs"

/** A plain dance floor, in cm. */
export const STAGE = { width: 150, height: 100 }
const W = STAGE.width
const H = STAGE.height

// Paint only: sensor shapes with no roles, so nothing collides with them
const spot = (x: number, y: number): EntityShapeSpec => ({
    ...defaultEntityShape(),
    ...defaultCircleShape(),
    offset: { x, y },
    angle: 0,
    radius: 9,
    roles: [],
    brush: { ...defaultColorBrush(), fillColor: "#3a3140", borderColor: "#6b5b7a", borderWidth: 0.4, zIndex: -9 },
    physics: { ...defaultShapePhysics(), sensor: true },
})

export const create = (): MapSpec => ({
    name: "Stage",
    width: W,
    aspectRatio: W / H,
    color: "#2a2430",
    // Robots start on marked spots along the front of the stage, facing the audience (down)
    spawns: [
        { pos: { x: W * 0.35, y: H * 0.5 }, angle: 180 },
        { pos: { x: W * 0.65, y: H * 0.5 }, angle: 180 },
        { pos: { x: W * 0.2, y: H * 0.5 }, angle: 180 },
        { pos: { x: W * 0.8, y: H * 0.5 }, angle: 180 },
        { pos: { x: W * 0.5, y: H * 0.3 }, angle: 180 },
        { pos: { x: W * 0.5, y: H * 0.7 }, angle: 180 },
    ],
    entities: [
        {
            ...defaultEntity(),
            label: "floor",
            pos: { x: 0, y: 0 },
            angle: 0,
            physics: defaultStaticPhysics(),
            shapes: [
                {
                    ...defaultEntityShape(),
                    ...defaultBoxShape(),
                    offset: { x: W / 2, y: H - 2.5 },
                    angle: 0,
                    size: { x: W, y: 5 },
                    roles: [],
                    brush: { ...defaultColorBrush(), fillColor: "#5b2333", borderColor: "transparent", zIndex: -10 },
                    physics: { ...defaultShapePhysics(), sensor: true },
                },
                spot(W * 0.2, H * 0.5),
                spot(W * 0.35, H * 0.5),
                spot(W * 0.5, H * 0.3),
                spot(W * 0.5, H * 0.7),
                spot(W * 0.65, H * 0.5),
                spot(W * 0.8, H * 0.5),
            ],
        },
    ],
})
