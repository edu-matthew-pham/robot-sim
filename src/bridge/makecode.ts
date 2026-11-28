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
import { drawLeds, DEFAULT_BODY_COLOR } from "../robot/leds"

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
    /** Robot body colour (the code's `robot set color` lights the LEDs instead) */
    bodyColor?: number
    /** How each arm swings (left, right) */
    armSwing?: () => ArmSwing[]
    /**
     * The micro:bit simulator windows to send sensor readings to. MakeCode's run
     * page only accepts messages from its own address, but the micro:bit frames
     * inside it accept them from anywhere, so readings go to them directly.
     */
    simWindows?: () => Window[]
    /** Called with each robot's latest sensor readings (for the debug panel) */
    onSensors?: (deviceId: number, sensors: { line: number[]; distance: number }) => void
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
    let bot = sim.bot(state.deviceId)
    if (!bot) {
        bot = sim.spawnBot(state.deviceId, spec)
        if (!bot) return
        // the body keeps its own colour; `robot set color` lights the LEDs
        bot.setColor("general", opts.bodyColor ?? DEFAULT_BODY_COLOR)
    }
    bot.setMotors(state.motorLeft, state.motorRight)
    drawLeds(bot, state.color ?? 0)
    drawArms(bot, state.arms, opts.armSwing?.())

    // Sensors: only simulate the ones the program uses (as Microsoft's botsim does)
    const used = state.sensors ?? 0
    bot.setLineSensorUsed(!!(used & Protocol.robot.robots.Sensors.LineDetector))
    bot.setRangeSensorUsed(!!(used & Protocol.robot.robots.Sensors.Sonar))
    const line = bot.readLineSensors()
    const reply = {
        type: "sensors",
        id: state.id,
        deviceId: state.deviceId,
        lineDetectors: [line["outer-left"], line["left"], line["middle"], line["right"], line["outer-right"]],
        obstacleDistance: bot.readRangeSensor(),
    }
    opts.onSensors?.(state.deviceId, { line: reply.lineDetectors, distance: reply.obstacleDistance })
    const packet = {
        type: "messagepacket",
        channel: "robot",
        data: new TextEncoder().encode(JSON.stringify(reply)),
    }
    // each robot checks the device id, so every micro:bit can be sent every reply
    for (const w of opts.simWindows?.() ?? []) w.postMessage(packet, "*")
}
