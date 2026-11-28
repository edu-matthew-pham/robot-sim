/**
 * The dance crew: which robot is which, each robot's settings, and copies.
 *
 * - Robots are numbered by micro:bit: Robot 1 is the first board, Robot 2 the
 *   second (robotsim adds it when the code uses radio). In radio programs a
 *   robot only appears once it moves, so the conductor doesn't stand on stage.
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
export type CrewSettings = {
    robots: RobotSettings[]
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
    private active = new Set<number>() // device ids that have moved
    private firstColor = new Map<number, number>() // light colour when first seen
    /**
     * Radio programs: a robot only appears once it moves or lights up. The same
     * program runs on every micro:bit, so the conductor's robot would otherwise
     * stand on the stage doing nothing.
     */
    onlyWhenActive = false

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
        this.active.clear()
        this.firstColor.clear()
    }

    onState(state: RobotState, frameIndex: number) {
        if (this.onlyWhenActive && !this.active.has(state.deviceId)) {
            // `robot start` turns the lights blue, so only a later change counts
            const first = this.firstColor.get(state.deviceId)
            if (first === undefined) this.firstColor.set(state.deviceId, state.color ?? 0)
            const relit = first !== undefined && (state.color ?? 0) !== first
            const moved = !!state.motorLeft || !!state.motorRight || relit
            if (!moved) return
            this.active.add(state.deviceId)
        }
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
    return r.copyOf === undefined ? `Robot ${r.slot + 1}` : `Copy of Robot ${r.copyOf + 1}`
}
