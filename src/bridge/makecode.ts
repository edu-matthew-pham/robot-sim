/**
 * Listens for robot messages from a MakeCode simulator on this page and
 * mirrors them onto robots in the simulation.
 *
 * Adapted from botsim's makecodeService (MIT, Microsoft). MakeCode's run page
 * (makecode.microbit.org/---run) forwards every "messagepacket" from its
 * simulator to the embedding page, so no approval is needed.
 */
import { Simulation } from "../engine/sim"
import * as Protocol from "../engine/external/protocol"
import { BotSpec } from "../engine/bots/specs"
import { drawArms, ArmSwing } from "../robot/arms"

export type RobotState = Protocol.robot.robots.RobotSimStateMessage & {
    arms?: number[]
    deviceId: number
}

export type BridgeOptions = {
    /** The simulation to drive; undefined if the stage failed to start */
    sim?: Simulation
    /** Robot models by product ID */
    bots: { [productId: number]: BotSpec }
    /** Model to use when a product ID is unknown */
    fallback: BotSpec
    /** Called with every robot state message (for the debug panel, arms, etc.) */
    onState?: (state: RobotState) => void
    /** How each arm swings (left, right) */
    armSwing?: () => ArmSwing[]
    /** Called when a new program run starts */
    onRestart?: () => void
}

let currRunId: string | undefined

export function init(opts: BridgeOptions) {
    window.addEventListener("message", (ev) => {
        const data = ev.data
        if (data?.type !== "messagepacket" || data.channel !== "robot") return
        try {
            const text = new TextDecoder().decode(new Uint8Array(data.data))
            const msg = JSON.parse(text)
            if (msg?.type !== "state") return
            handleState(msg as RobotState, (data.srcFrameIndex as number) ?? -1, opts)
        } catch (e) {
            console.error(e)
        }
    })
}

function handleState(state: RobotState, srcFrameIndex: number, opts: BridgeOptions) {
    // A new run id from the primary micro:bit means the program restarted
    if (srcFrameIndex <= 0 && currRunId !== state.id) {
        currRunId = state.id
        opts.onRestart?.()
    }
    opts.onState?.(state)
    if (!opts.sim) return
    const sim = opts.sim
    const spec = opts.bots[state.productId] ?? opts.fallback
    const bot = sim.bot(state.deviceId) ?? sim.spawnBot(state.deviceId, spec)
    if (!bot) return
    bot.setMotors(state.motorLeft, state.motorRight)
    bot.setColor("general", state.color)
    drawArms(bot, state.arms, opts.armSwing?.())
}
