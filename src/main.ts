import { Simulation } from "./engine/sim"
import { Vec2 } from "./engine/types/vec2"
import * as Stage from "./maps/stage"
import kitronikMoveMotor from "./bots/kitronikmovemotor"
import * as MakeCode from "./bridge/makecode"

const MAKECODE_RUN = "https://makecode.microbit.org/---run"
const DEFAULT_DEPS = "microbit-robot=github:edu-matthew-pham/microbit-robot#v2.9.0"

const DEFAULT_CODE = `robot.kitronikMoveMotor.start()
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
const stageEl = $("stage")
const codeEl = $<HTMLTextAreaElement>("code")
const depsEl = $<HTMLInputElement>("deps")
const frame = $<HTMLIFrameElement>("makecode")
const statusEl = $("status")
const logEl = $("log")

// --- Simulation -----------------------------------------------------------

let sim: Simulation | undefined
let stageError = ""
function resetStage() {
    if (!sim) return
    sim.stop()
    sim.clear()
    sim.loadMap(Stage.create())
    sim.start()
}
try {
    sim = Simulation.instance
    resetStage()
    const canvas = sim.renderer.handle as HTMLCanvasElement
    stageEl.append(canvas)
    // Drag robots around with the mouse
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

// --- MakeCode bridge --------------------------------------------------------

let messages = 0
const latest = new Map<number, MakeCode.RobotState>()
MakeCode.init({
    sim,
    bots: { [kitronikMoveMotor.productId]: kitronikMoveMotor },
    fallback: kitronikMoveMotor,
    onRestart: resetStage,
    onState: (s) => {
        messages++
        latest.set(s.deviceId, s)
    },
})

// Refresh the debug log a few times a second, not on every message
setInterval(() => {
    if (!messages) return
    statusEl.textContent = `Connected: ${latest.size} robot(s), ${messages} messages` + (stageError ? " (stage not running)" : "")
    logEl.textContent = [...latest.values()]
        .map(
            (s) =>
                `robot ${s.deviceId.toString(16)}  product ${s.productId?.toString(16)}  ` +
                `motors L ${Math.round(s.motorLeft)} R ${Math.round(s.motorRight)}  ` +
                `colour #${(s.color ?? 0).toString(16).padStart(6, "0")}  ` +
                `arms ${s.arms ? s.arms.map((a) => Math.round(a) + "°").join(" ") : "(not sent)"}`
        )
        .join("\n")
}, 250)

// --- Code runner ------------------------------------------------------------

function run() {
    messages = 0
    latest.clear()
    statusEl.textContent = "Loading MakeCode…"
    logEl.textContent = ""
    resetStage()
    const url =
        `${MAKECODE_RUN}?nofooter=1&code=${encodeURIComponent(codeEl.value)}` +
        `&deps=${encodeURIComponent(depsEl.value)}`
    frame.src = url
}

const params = new URLSearchParams(location.search)
codeEl.value = params.get("code") ?? DEFAULT_CODE
depsEl.value = params.get("deps") ?? DEFAULT_DEPS
$("run").addEventListener("click", run)
run()
