import {
    defaultBoxShape,
    defaultColorBrush,
    defaultDynamicPhysics,
    defaultEntity,
    defaultEntityShape,
    defaultShapePhysics,
    EntitySpec,
} from "../engine/sim/specs"
import { Vec2Like } from "../engine/types/vec2"

/** A block that robots' distance sensors can see; drag it with the mouse. */
export const obstacle = (pos: Vec2Like, angle = 0): EntitySpec => ({
    ...defaultEntity(),
    label: "obstacle",
    pos: { ...pos },
    angle,
    physics: { ...defaultDynamicPhysics(), linearDamping: 10, angularDamping: 10 },
    shapes: [
        {
            ...defaultEntityShape(),
            ...defaultBoxShape(),
            offset: { x: 0, y: 0 },
            angle: 0,
            size: { x: 12, y: 6 },
            roles: ["obstacle", "mouse-target"],
            brush: { ...defaultColorBrush(), fillColor: "#ffb300", borderColor: "#5d4037", borderWidth: 0.4 },
            physics: { ...defaultShapePhysics(), friction: 0.3, restitution: 0.2, density: 3 },
        },
    ],
})
