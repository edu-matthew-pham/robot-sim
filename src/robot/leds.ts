import * as Pixi from "pixi.js"
import { Bot } from "../engine/sim/bot"
import { RENDER_SCALE } from "../engine/constants"

/**
 * The Move's four ZIP LEDs, set by `robot set color`. They sit underneath the
 * robot, so from above they show as a coloured glow on the floor around it.
 */
// LED positions from the chassis centre, cm (forward is -y); approximate
export const MOVE_LEDS = [
    { x: -2.8, y: -4.6 },
    { x: 2.8, y: -4.6 },
    { x: -2.8, y: 4.6 },
    { x: 2.8, y: 4.6 },
]

const drawn = new WeakMap<Bot, { glow: Pixi.Graphics; color: number }>()

export function drawLeds(bot: Bot, color: number) {
    let entry = drawn.get(bot)
    if (!entry) {
        const glow = new Pixi.Graphics()
        bot.entity.renderObj.handle.addChildAt(glow, 0) // under the chassis
        entry = { glow, color: -1 }
        drawn.set(bot, entry)
    }
    if (entry.color === color) return
    entry.color = color
    const g = entry.glow
    const s = RENDER_SCALE
    g.clear()
    if (!color) return // LEDs off
    // soft glow: a few layered circles, fainter further out
    for (const [r, a] of [
        [9, 0.12],
        [7.5, 0.18],
        [6, 0.25],
    ] as const) {
        g.beginFill(color, a).drawEllipse(0, 0, r * 0.8 * s, r * s).endFill()
    }
    for (const p of MOVE_LEDS) g.beginFill(color, 0.9).drawCircle(p.x * s, p.y * s, 0.9 * s).endFill()
}

/** Body colour of the robot (a setting, not something the code changes). */
export const DEFAULT_BODY_COLOR = 0x37474f
