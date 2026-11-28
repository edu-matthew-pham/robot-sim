import * as Pixi from "pixi.js"
import { Bot } from "../engine/sim/bot"
import { RENDER_SCALE } from "../engine/constants"

/**
 * The Move's four ZIP LEDs, set by `robot set color`. They sit underneath the
 * robot, so from above they show as a coloured glow on the floor around it.
 */
// LED positions from the chassis centre, cm (forward is -y): LED 0 and 1 at the
// front corners (as printed on the board), 2 and 3 at the back; approximate
export const MOVE_LEDS = [
    { x: 2.7, y: -5.0 },
    { x: -2.7, y: -5.0 },
    { x: -2.7, y: 5.0 },
    { x: 2.7, y: 5.0 },
]

const drawn = new WeakMap<Bot, { glow: Pixi.Graphics; dots: Pixi.Graphics; color: number }>()

export function drawLeds(bot: Bot, color: number) {
    let entry = drawn.get(bot)
    if (!entry) {
        const glow = new Pixi.Graphics()
        bot.entity.renderObj.handle.addChildAt(glow, 0) // under the chassis
        const dots = new Pixi.Graphics()
        bot.entity.renderObj.handle.addChild(dots) // the LEDs themselves, on top
        entry = { glow, dots, color: -1 }
        drawn.set(bot, entry)
    }
    if (entry.color === color) return
    entry.color = color
    const g = entry.glow
    const s = RENDER_SCALE
    g.clear()
    entry.dots.clear()
    for (const p of MOVE_LEDS)
        entry.dots
            .lineStyle(0.12 * s, 0x000000)
            .beginFill(color || 0x9e9e9e)
            .drawRect((p.x - 0.5) * s, (p.y - 0.4) * s, 1.0 * s, 0.8 * s)
            .endFill()
    if (!color) return // LEDs off
    // soft glow: a few layered circles, fainter further out
    for (const [r, a] of [
        [9, 0.12],
        [7.5, 0.18],
        [6, 0.25],
    ] as const) {
        g.beginFill(color, a).drawEllipse(0, 0, r * 0.8 * s, r * s).endFill()
    }
}

/** Body colour of the robot (a setting, not something the code changes). */
export const DEFAULT_BODY_COLOR = 0x1e1e1e // the black board of the Move
