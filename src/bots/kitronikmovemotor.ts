import { BotSpec, toWheels } from "../engine/bots/specs"

/**
 * Kitronik :MOVE Motor.
 *
 * Kitronik lists it as 110 mm long and 90 mm wide (with wheels).
 * Wheel size, wheel position and sensor positions are estimates until
 * measured on a real robot. Same productId as the robot class in
 * edu-matthew-pham/microbit-robot, so MakeCode programs map to this model.
 */
const spec: BotSpec = {
    name: "Kitronik :MOVE Motor",
    productId: 0x3a4b4d4f,
    mass: 1,
    silkColor: "#1a1a1a",
    chassis: {
        shape: "box",
        size: { x: 6.6, y: 11.0 }, // cm, board without wheels
    },
    // separation = gap between the inner faces of the wheels (90 mm wide overall)
    // Motor speed matched to a real Move on a wooden floor (28 Nov 2026):
    // tank 100% -100% for 1 s turned about 300-320 degrees (sim was ~350 at 100).
    // On carpet/towel the real robot turned only ~190 degrees.
    wheels: toWheels({ separation: 6.6, diameter: 6.0, width: 1.2, y: 0.5 }).map((w) => ({ ...w, maxSpeed: 88 })),
    rangeSensor: {
        beamAngle: 25,
        maxRange: 40,
        pos: { x: 0, y: -5.4 },
    },
    lineSensors: [
        { name: "left", pos: { x: -1.0, y: -4.6 } },
        { name: "right", pos: { x: 1.0, y: -4.6 } },
    ],
    leds: [{ name: "general", pos: { x: 0, y: 0 }, radius: 0 }],
    // 4 x AA battery pack between the wheels
    ballast: {
        pos: { x: 0, y: 2.0 },
        size: { x: 5.0, y: 3.0 },
        mass: 10,
    },
}

export default spec
