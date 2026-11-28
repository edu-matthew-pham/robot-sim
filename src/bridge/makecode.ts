/**
 * Listens for robot messages from the MakeCode simulator on this page.
 *
 * Adapted from botsim's makecodeService (MIT, Microsoft). MakeCode's run page
 * (makecode.microbit.org/---run) forwards every "messagepacket" from its
 * simulator to the embedding page, so no approval is needed.
 */
import * as Protocol from "../engine/external/protocol"

export type RobotState = Protocol.robot.robots.RobotSimStateMessage & {
    arms?: number[]
    deviceId: number
}

export type BridgeOptions = {
    /**
     * Called with every robot state message. frameIndex says which micro:bit
     * sent it: 0 is the first board, 1 the second (MakeCode adds it for radio).
     */
    onState: (state: RobotState, frameIndex: number) => void
    /** Called when a new program run starts */
    onRestart?: () => void
    /**
     * Only messages from this window are used. The editor runs its own hidden
     * copy of the program, which must not drive the stage too.
     */
    source?: () => Window | null | undefined
}

let currRunId: string | undefined

export function init(opts: BridgeOptions) {
    window.addEventListener("message", (ev) => {
        const data = ev.data
        if (data?.type !== "messagepacket" || data.channel !== "robot") return
        if (opts.source && ev.source !== opts.source()) return
        try {
            const msg = JSON.parse(new TextDecoder().decode(new Uint8Array(data.data)))
            if (msg?.type !== "state") return
            const frameIndex = Math.max(0, (data.srcFrameIndex as number) ?? 0)
            // A new run id from the first micro:bit means the program restarted
            if (frameIndex === 0 && currRunId !== msg.id) {
                currRunId = msg.id
                opts.onRestart?.()
            }
            opts.onState(msg as RobotState, frameIndex)
        } catch (e) {
            console.error(e)
        }
    })
}

/**
 * Sends a robot's sensor readings back to its micro:bit. MakeCode's run page
 * only accepts messages from its own address, but the micro:bit frames inside
 * it accept them from anywhere, so readings go to them directly. Each robot
 * checks the device id, so every micro:bit can be sent every reply.
 */
export function sendSensors(
    windows: Window[],
    state: RobotState,
    readings: { line: number[]; distance: number }
) {
    const reply = {
        type: "sensors",
        id: state.id,
        deviceId: state.deviceId,
        lineDetectors: readings.line,
        obstacleDistance: readings.distance,
    }
    const packet = { type: "messagepacket", channel: "robot", data: new TextEncoder().encode(JSON.stringify(reply)) }
    for (const w of windows) w.postMessage(packet, "*")
}
