import { Simulation } from "./engine/sim"
import { Vec2 } from "./engine/types/vec2"
import * as Stage from "./maps/stage"
import kitronikMoveMotor from "./bots/kitronikmovemotor"
import * as MakeCode from "./bridge/makecode"
import * as Editor from "./bridge/editor"
import { ArmSwing, ARM_SWINGS } from "./robot/arms"
import * as Audience from "./views/audience"
import { STAGE } from "./maps/stage"
import { obstacle } from "./maps/obstacles"
import { Entity } from "./engine/sim/entity"

const EDITOR_URL = "https://makecode.microbit.org"
const RUN_URL = `${EDITOR_URL}/---run?server=1&nofooter=1`
const ROBOT_EXTENSION = { "microbit-robot": "github:edu-matthew-pham/microbit-robot#v2.9.1" }

const STARTER_TS = `robot.kitronikMoveMotor.start()
robot.setColor(0xff00ff)
basic.forever(function () {
    robot.motorTank(60, 60, 1000)
    robot.armAngle(0, 30)
    robot.armAngle(1, 150)
    robot.motorTank(60, -60, 700)
    robot.armAngle(0, 150)
    robot.armAngle(1, 30)
    robot.motorTank(-60, -60, 1000)
    robot.motorStop()
    basic.pause(500)
})
`

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const app = $("app")
const stageEl = $("stage")
const microbit = $<HTMLIFrameElement>("microbit")
const editor = $<HTMLIFrameElement>("editor")
const statusEl = $("status")
const logEl = $("log")

// --- Stage --------------------------------------------------------------------

let sim: Simulation | undefined
let stageError = ""
// Obstacles stay where students put them when the code restarts
let obstacles: Entity[] = []
let obstacleSpots: { x: number; y: number; angle: number }[] = []

function resetStage() {
    if (!sim) return
    obstacleSpots = obstacles.map((o) => ({ x: o.pos.x, y: o.pos.y, angle: o.angle }))
    sim.stop()
    sim.clear()
    sim.loadMap(Stage.create())
    obstacles = obstacleSpots.map((p) => sim!.createEntity(obstacle({ x: p.x, y: p.y }, p.angle)))
    sim.start()
}
try {
    sim = Simulation.instance
    resetStage()
    const canvas = sim.renderer.handle as HTMLCanvasElement
    stageEl.append(canvas)
    const s = sim
    canvas.addEventListener("mousedown", (e) => e.button === 0 && s.mouseDown(Vec2.like(e.offsetX, e.offsetY)))
    canvas.addEventListener("mousemove", (e) => s.mouseMove(Vec2.like(e.offsetX, e.offsetY)))
    canvas.addEventListener("mouseup", (e) => e.button === 0 && s.mouseUp(Vec2.like(e.offsetX, e.offsetY)))
} catch (e: any) {
    sim = undefined
    stageError = `Stage could not start (${e?.message ?? e}). This browser may not support WebGL.`
    stageEl.textContent = stageError
    console.error(e)
}

$("add-obstacle").addEventListener("click", () => {
    if (!sim) return
    // in front of the robots' starting line, nudged so several don't stack exactly
    const n = obstacles.length
    obstacles.push(sim.createEntity(obstacle({ x: STAGE.width * (0.35 + 0.1 * (n % 4)), y: STAGE.height * 0.78 })))
})
$("clear-obstacles").addEventListener("click", () => {
    if (!sim) return
    obstacles.forEach((o) => sim!.removeEntity(o))
    obstacles = []
})

$("expand").addEventListener("click", () => {
    const on = app.classList.toggle("expanded")
    $("expand").textContent = on ? "✕" : "⛶"
    $("expand").title = on ? "Exit full screen" : "Full screen"
})
document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && app.classList.contains("expanded")) $("expand").click()
})

// --- Robot messages from the micro:bit simulator --------------------------------

// Arm setup: sideways or up-down for each arm, remembered in this browser
const armSelects = [$<HTMLSelectElement>("arm0"), $<HTMLSelectElement>("arm1")]
let armSwing: ArmSwing[] = ["flat", "flat"]
try {
    const saved = JSON.parse(localStorage.getItem("robot-sim:arms") ?? "null")
    if (Array.isArray(saved) && saved.every((v) => ARM_SWINGS.some((o) => o.value === v))) armSwing = saved
} catch {}
armSelects.forEach((sel, i) => {
    for (const o of ARM_SWINGS) sel.add(new Option(o.label, o.value))
    sel.value = armSwing[i]
    sel.addEventListener("change", () => {
        armSwing[i] = sel.value as ArmSwing
        try {
            localStorage.setItem("robot-sim:arms", JSON.stringify(armSwing))
        } catch {}
    })
})

let messages = 0
const latest = new Map<number, MakeCode.RobotState>()
const sensorReadings = new Map<number, { line: number[]; distance: number }>()
MakeCode.init({
    sim,
    bots: { [kitronikMoveMotor.productId]: kitronikMoveMotor },
    fallback: kitronikMoveMotor,
    armSwing: () => armSwing,
    simWindows: () => {
        const w = microbit.contentWindow
        if (!w) return []
        const list: Window[] = []
        for (let i = 0; i < w.frames.length; i++) list.push(w.frames[i])
        return list
    },
    onSensors: (id, reading) => sensorReadings.set(id, reading),
    onRestart: resetStage,
    onState: (s) => {
        messages++
        latest.set(s.deviceId, s)
    },
})

Audience.init({
    canvas: $<HTMLCanvasElement>("audience"),
    stage: STAGE,
    armSwing: () => armSwing,
    robots: () => {
        if (!sim) return []
        const list: Audience.AudienceRobot[] = []
        for (const s of latest.values()) {
            const bot = sim.bot(s.deviceId)
            if (bot) list.push({ bot, color: s.color, arms: s.arms })
        }
        return list
    },
})

setInterval(() => {
    if (!messages) return
    statusEl.textContent = `${latest.size} robot(s) connected` + (stageError ? " (stage not running)" : "")
    logEl.textContent = [...latest.values()]
        .map(
            (s) =>
                `robot ${s.deviceId.toString(16)}: motors ${Math.round(s.motorLeft)} / ${Math.round(s.motorRight)}, ` +
                `colour #${(s.color ?? 0).toString(16).padStart(6, "0")}, ` +
                `arms ${s.arms?.length ? s.arms.map((a) => Math.round(a) + "°").join(" ") : "–"}` +
                sensorText(sensorReadings.get(s.deviceId), s.sensors ?? 0)
        )
        .join("\n")
}, 250)

function sensorText(r: { line: number[]; distance: number } | undefined, used: number) {
    if (!r || !used) return ""
    const parts: string[] = []
    if (used & 2) parts.push(`distance ${r.distance < 0 ? "–" : Math.round(r.distance) + " cm"}`)
    if (used & 1) parts.push(`line L ${r.line[1]} R ${r.line[3]}`)
    return ", " + parts.join(", ")
}

// --- Our micro:bit simulator (MakeCode run page, server mode) -------------------

let runnerReady = false
let pendingFiles: Editor.ProjectFiles | undefined
let lastSent = ""

function simulate(files: Editor.ProjectFiles) {
    const key = (files["main.ts"] ?? "") + (files["pxt.json"] ?? "")
    if (key === lastSent) return // e.g. only block positions changed
    lastSent = key
    messages = 0
    latest.clear()
    resetStage()
    statusEl.textContent = "Running…"
    microbit.contentWindow?.postMessage({ type: "simulateproject", project: files }, "*")
}

let debounce = 0
function onProject(files: Editor.ProjectFiles) {
    if (!runnerReady) {
        pendingFiles = files
        return
    }
    clearTimeout(debounce)
    debounce = window.setTimeout(() => simulate(files), 400)
}

microbit.addEventListener("load", () => {
    runnerReady = true
    if (pendingFiles) simulate(pendingFiles)
})
microbit.src = RUN_URL

// --- MakeCode editor -----------------------------------------------------------------

Editor.init({
    iframe: editor,
    editorUrl: EDITOR_URL,
    dependencies: ROBOT_EXTENSION,
    starterTs: STARTER_TS,
    tutorial: new URLSearchParams(location.search).get("tutorial") ?? undefined,
    onProject,
})
statusEl.textContent = "Loading MakeCode…"
