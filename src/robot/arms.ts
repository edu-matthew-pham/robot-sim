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
/**
 * How an arm is mounted, by which way the servo shaft points:
 * - flat:  shaft up; the arm swings flat, seen from above
 * - wave:  shaft forward; the arm waves out to the side and up (like jumping jacks)
 * - lift:  shaft outward; the arm lifts forward and up (like raising arms in front)
 */
export type ArmSwing = "flat" | "wave" | "lift"
export const ARM_SWINGS: { value: ArmSwing; label: string }[] = [
    { value: "flat", label: "flat swing" },
    { value: "wave", label: "wave to side" },
    { value: "lift", label: "lift forward" },
]

/** Raise angle for wave/lift: mirrored servos, so arm 0 at 30° and arm 1 at 150° are both raised 60°; 90° is level. */
export function elevation(a: number, index: number) {
    return ((index === 0 ? 90 - a : a - 90) * Math.PI) / 180
}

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

export function drawArms(
    bot: Bot,
    angles: number[] | undefined,
    swing: ArmSwing[] = ["flat", "flat"],
    layout: ArmLayout = MOVE_ARMS
) {
    if (!angles?.length) return
    const key = angles.map((a) => Math.round(a)).join(",") + swing.join(",")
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
        const end = armEnd(sh, a, i, swing[i] ?? "flat", layout.length)
        // outline, then the arm, then the servo hub
        g.lineStyle({ width: (layout.width + 0.4) * s, color: 0x222222, cap: Pixi.LINE_CAP.ROUND })
        g.moveTo(sh.x * s, sh.y * s).lineTo(end.x * s, end.y * s)
        g.lineStyle({ width: layout.width * s, color: 0x8a8a8a, cap: Pixi.LINE_CAP.ROUND })
        g.moveTo(sh.x * s, sh.y * s).lineTo(end.x * s, end.y * s)
        g.lineStyle(0)
        g.beginFill(0x3a7bd5).drawCircle(sh.x * s, sh.y * s, 0.7 * s).endFill()
    })
}

/**
 * Where the arm's tip appears from above.
 * flat: 0° out to the left, 90° forward, 180° out to the right.
 * wave/lift: a raised arm looks shorter from above.
 */
function armEnd(sh: { x: number; y: number }, a: number, index: number, swing: ArmSwing, length: number) {
    if (swing === "flat") {
        const rad = (a * Math.PI) / 180
        return { x: sh.x - Math.cos(rad) * length, y: sh.y - Math.sin(rad) * length }
    }
    const reach = Math.cos(elevation(a, index)) * length // shortens as the arm rises or drops
    if (swing === "wave") {
        const side = sh.x < 0 ? -1 : 1
        return { x: sh.x + side * reach, y: sh.y }
    }
    return { x: sh.x, y: sh.y - reach } // lift: forward is -y
}
