/**
 * The dance crew: which robot is which, each robot's settings, and copies.
 *
 * - Each micro:bit has a role: conductor, dancer 1 or dancer 2. Every board
 *   runs the same program (like MakeCode and real robots), and the Dance
 *   blocks' `dancer number` tells the code which dancer it is. The conductor
 *   is just a micro:bit in someone's hand, so it never appears on stage.
 *   Radio programs get a second micro:bit (micro:bit 1 conductor, micro:bit 2
 *   dancer 1 by default); other programs have one board, dancer 1.
 * - Copies repeat one robot's moves from other start spots, so a class sees a
 *   synchronised group. They move but don't sense; only real robots do.
 * - Each robot (real or copy) has its own body colour and arm mountings.
 */
import { Simulation } from "./engine/sim"
import { Bot } from "./engine/sim/bot"
import { BotSpec } from "./engine/bots/specs"
import { SpawnSpec } from "./engine/maps/specs"
import * as Protocol from "./engine/external/protocol"
import { RobotState, sendSensors as sendSensorsTo } from "./bridge/makecode"
import { ArmSwing, drawArms } from "./robot/arms"
import { drawLeds, DEFAULT_BODY_COLOR } from "./robot/leds"
import { drawSkin } from "./robot/skin"

export const MAX_ROBOTS = 6
const REAL_SLOTS = 2 // MakeCode's simulator runs at most two micro:bits

export type RobotSettings = { body: number; arms: [ArmSwing, ArmSwing] }
/** 0 = conductor, 1 or 2 = dancer number */
export type Role = number
export const ROLE_OPTIONS: { value: Role; label: string }[] = [
    { value: 0, label: "Conductor" },
    { value: 1, label: "Dancer 1" },
    { value: 2, label: "Dancer 2" },
]

export type CrewSettings = {
    robots: RobotSettings[]
    /** role per micro:bit; missing means the default for the program */
    roles?: Role[]
    copies: { count: number; source: number } // source is a real robot's slot
}

export const defaultCrew = (): CrewSettings => ({
    robots: Array.from({ length: MAX_ROBOTS }, () => ({ body: DEFAULT_BODY_COLOR, arms: ["lift", "lift"] })),
    copies: { count: 0, source: 0 },
})

export type CrewRobot = { slot: number; bot: Bot; state: RobotState; copyOf?: number }

export class Crew {
    settings: CrewSettings = defaultCrew()
    private slotByDevice = new Map<number, number>()
    private robots = new Map<number, CrewRobot>() // by slot
    /** The program uses radio (so there are two micro:bits) */
    radio = false

    /** Role of a micro:bit (board 0 or 1) */
    roleOf(board: number): Role {
        const saved = this.settings.roles?.[board]
        if (saved !== undefined) return saved
        return this.radio ? [0, 1][board] ?? 1 : 1
    }

    setRole(board: number, role: Role) {
        const roles = [this.roleOf(0), this.roleOf(1)]
        roles[board] = role
        this.settings.roles = roles
    }

    /** Display name: Dancer n, or Copy of Dancer n */
    name(r: { slot: number; copyOf?: number }) {
        const who = (board: number) => (this.roleOf(board) === 0 ? "Conductor" : `Dancer ${this.roleOf(board)}`)
        return r.copyOf === undefined ? who(r.slot) : `Copy of ${who(r.copyOf)}`
    }

    constructor(
        private getSim: () => Simulation | undefined,
        private spawns: () => SpawnSpec[],
        private spec: (productId: number) => BotSpec,
        private simWindows: () => Window[],
        private onSensors?: (slot: number, r: { line: number[]; distance: number }) => void
    ) {}

    /** Robots currently on the stage, by slot */
    list(): CrewRobot[] {
        return [...this.robots.values()].sort((a, b) => a.slot - b.slot)
    }

    /** Forget robots after the stage is cleared */
    reset() {
        this.slotByDevice.clear()
        this.robots.clear()
    }

    onState(state: RobotState, frameIndex: number) {
        // the conductor is a micro:bit in someone's hand, not a robot
        if (this.roleOf(Math.min(frameIndex, REAL_SLOTS - 1)) === 0) return
        const sim = this.getSim()
        let slot = this.slotByDevice.get(state.deviceId)
        if (slot === undefined) {
            slot = Math.min(frameIndex, REAL_SLOTS - 1)
            this.slotByDevice.set(state.deviceId, slot)
        }
        if (!sim) {
            this.robots.set(slot, { slot, bot: undefined as any, state })
            return
        }
        const bot = this.ensure(sim, state.deviceId, slot, state.productId)
        if (!bot) return
        this.apply(bot, state, slot)
        this.robots.set(slot, { slot, bot, state })
        this.sense(bot, state, slot)

        // copies follow this robot from their own start spots
        const { count, source } = this.settings.copies
        if (source === slot) {
            for (let i = 0; i < count; i++) {
                const copySlot = REAL_SLOTS + i
                const copy = this.ensure(sim, -(copySlot + 1), copySlot, state.productId)
                if (!copy) continue
                this.apply(copy, state, copySlot)
                this.robots.set(copySlot, { slot: copySlot, bot: copy, state, copyOf: slot })
            }
        }
    }

    /** Re-apply settings (e.g. after a body colour change) */
    refresh() {
        for (const r of this.robots.values()) {
            if (!r.bot) continue
            r.bot.setColor("general", this.settings.robots[r.slot].body)
            this.apply(r.bot, r.state, r.slot)
        }
    }

    private ensure(sim: Simulation, id: number, slot: number, productId: number) {
        let bot = sim.bot(id)
        if (!bot) {
            bot = sim.spawnBot(id, this.spec(productId), this.spawns()[slot % this.spawns().length])
            // the body keeps its own colour; `robot set color` lights the LEDs
            bot?.setColor("general", this.settings.robots[slot].body)
            if (bot) drawSkin(bot)
        }
        return bot
    }

    private apply(bot: Bot, state: RobotState, slot: number) {
        bot.setMotors(state.motorLeft, state.motorRight)
        drawLeds(bot, state.color ?? 0)
        drawArms(bot, state.arms, this.settings.robots[slot].arms)
    }

    // Sensors: only simulate the ones the program uses (as Microsoft's botsim does)
    private sense(bot: Bot, state: RobotState, slot: number) {
        const used = state.sensors ?? 0
        bot.setLineSensorUsed(!!(used & Protocol.robot.robots.Sensors.LineDetector))
        bot.setRangeSensorUsed(!!(used & Protocol.robot.robots.Sensors.Sonar))
        const l = bot.readLineSensors()
        const readings = {
            line: [l["outer-left"], l["left"], l["middle"], l["right"], l["outer-right"]],
            distance: bot.readRangeSensor(),
        }
        this.onSensors?.(slot, readings)
        sendSensorsTo(this.simWindows(), state, readings)
    }
}


export function robotName(r: { slot: number; copyOf?: number }) {
    return r.copyOf === undefined ? `Dancer ${r.slot + 1}` : `Copy of Dancer ${r.copyOf + 1}`
}
