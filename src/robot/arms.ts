import * as Pixi from "pixi.js"
import { Bot } from "../engine/sim/bot"
import { RENDER_SCALE } from "../engine/constants"

/**
 * Draws a robot's servo arms from the angles its program reports.
 *
 * Angles are real servo angles (0 to 180). The two servos face opposite ways,
 * so the same angle points both arms the same way across the robot, and
 * mirrored angles (e.g. 30 and 150) give a symmetrical pose, as on the Move:
 *   0° points out to the left, 90° points forward, 180° points out to the right.
 */
export type ArmLayout = {
    /** shoulder position of each arm, cm from the chassis centre (forward is -y) */
    shoulders: { x: number; y: number }[]
    length: number // cm
    width: number // cm
}

export const MOVE_ARMS: ArmLayout = {
    shoulders: [
        { x: -4.0, y: -2.0 }, // arm 0, P15, left side
        { x: 4.0, y: -2.0 }, // arm 1, P16, right side
    ],
    length: 5.5,
    width: 1.1,
}

const drawn = new WeakMap<Bot, { gfx: Pixi.Graphics; key: string }>()

export function drawArms(bot: Bot, angles: number[] | undefined, layout: ArmLayout = MOVE_ARMS) {
    if (!angles?.length) return
    const key = angles.map((a) => Math.round(a)).join(",")
    let entry = drawn.get(bot)
    if (!entry) {
        const gfx = new Pixi.Graphics()
        gfx.zIndex = 10
        bot.entity.renderObj.handle.addChild(gfx)
        entry = { gfx, key: "" }
        drawn.set(bot, entry)
    }
    if (entry.key === key) return
    entry.key = key

    const g = entry.gfx
    const s = RENDER_SCALE
    g.clear()
    layout.shoulders.forEach((sh, i) => {
        const a = angles[i]
        if (a === undefined || a === null) return
        const rad = (a * Math.PI) / 180
        const end = { x: sh.x - Math.cos(rad) * layout.length, y: sh.y - Math.sin(rad) * layout.length }
        // outline, then the arm, then the servo hub
        g.lineStyle({ width: (layout.width + 0.4) * s, color: 0x222222, cap: Pixi.LINE_CAP.ROUND })
        g.moveTo(sh.x * s, sh.y * s).lineTo(end.x * s, end.y * s)
        g.lineStyle({ width: layout.width * s, color: 0xf2f2f2, cap: Pixi.LINE_CAP.ROUND })
        g.moveTo(sh.x * s, sh.y * s).lineTo(end.x * s, end.y * s)
        g.lineStyle(0)
        g.beginFill(0x3a7bd5).drawCircle(sh.x * s, sh.y * s, 0.7 * s).endFill()
    })
}
