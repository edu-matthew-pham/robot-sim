import * as Pixi from "pixi.js"
import { Bot } from "../engine/sim/bot"
import { RENDER_SCALE } from "../engine/constants"

/**
 * Top-down details that make the robot look like a Kitronik :MOVE Motor:
 * yellow wheels and gearmotors on a black board, and the distance sensor's
 * two "eyes" at the front. Drawn over the engine's plain shapes. (cm, forward is -y)
 */
export const MOVE_LOOK = {
    wheel: { x: 3.9, y: 0.5, length: 6.0, width: 1.2 },
    motor: { x: 1.9, y: 1.0, length: 5.0, width: 2.4 },
    sonar: { y: -4.7, eyeX: 1.3, eyeR: 0.85 },
}

const YELLOW = 0xfbc02d
const YELLOW_DARK = 0xc49000

const skinned = new WeakSet<Bot>()

export function drawSkin(bot: Bot) {
    if (skinned.has(bot)) return
    skinned.add(bot)
    const g = new Pixi.Graphics()
    const s = RENDER_SCALE
    const { wheel, motor, sonar } = MOVE_LOOK
    for (const side of [-1, 1]) {
        // gearmotor
        g.lineStyle(0.15 * s, YELLOW_DARK)
            .beginFill(YELLOW)
            .drawRoundedRect((side * motor.x - motor.width / 2) * s, (motor.y - motor.length / 2) * s, motor.width * s, motor.length * s, 0.4 * s)
            .endFill()
        // wheel: black tyre round a yellow hub, seen edge-on from above
        g.lineStyle(0)
            .beginFill(0x111111)
            .drawRoundedRect((side * wheel.x - wheel.width / 2) * s, (wheel.y - wheel.length / 2) * s, wheel.width * s, wheel.length * s, 0.5 * s)
            .endFill()
            .beginFill(YELLOW)
            .drawRect((side * wheel.x - wheel.width / 2 + 0.25) * s, (wheel.y - wheel.length / 2 + 0.5) * s, (wheel.width - 0.5) * s, (wheel.length - 1) * s)
            .endFill()
    }
    // distance sensor: blue board with two silver eyes
    g.lineStyle(0)
        .beginFill(0x1565c0)
        .drawRect(-2.4 * s, (sonar.y - 0.6) * s, 4.8 * s, 1.2 * s)
        .endFill()
    for (const side of [-1, 1]) {
        g.lineStyle(0.12 * s, 0x546e7a)
            .beginFill(0xcfd8dc)
            .drawCircle(side * sonar.eyeX * s, sonar.y * s, sonar.eyeR * s)
            .endFill()
    }
    bot.entity.renderObj.handle.addChild(g)
}
