import { Simulation } from "./engine/sim"
import * as BeatBar from "./beatbar"
import * as Radio from "./radio"
import { Vec2 } from "./engine/types/vec2"
import * as Stage from "./maps/stage"
import kitronikMoveMotor from "./bots/kitronikmovemotor"
import * as MakeCode from "./bridge/makecode"
import * as Editor from "./bridge/editor"
import { ArmSwing, ARM_SWINGS } from "./robot/arms"
import { Crew, CrewSettings, defaultCrew, MAX_ROBOTS, ROLE_OPTIONS } from "./crew"
import * as Audience from "./views/audience"
import { STAGE } from "./maps/stage"
import { obstacle } from "./maps/obstacles"
import { Entity } from "./engine/sim/entity"

const EDITOR_URL = "https://makecode.microbit.org"
// single=1: no extra frames. Otherwise MakeCode adds Microsoft's robot simulator
// above the board (pushing it down, and replying with its own sensor readings).
const RUN_URL = `${EDITOR_URL}/---run?server=1&nofooter=1&single=1`
const ROBOT_EXTENSION = { "microbit-robot": "github:edu-matthew-pham/microbit-robot#v2.9.3" }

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
const microbit2 = $<HTMLIFrameElement>("microbit2") // second board, for radio programs
const boards = [microbit, microbit2]
/** Which board a message came from: 0, 1, or -1 for neither */
const boardOf = (w: MessageEventSource | null) => boards.findIndex((b) => b.contentWindow === w)
const editor = $<HTMLIFrameElement>("editor")
const statusEl = $("status")
const logEl = $("log")

// --- Stage --------------------------------------------------------------------

let sim: Simulation | undefined
let crew: Crew | undefined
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
    crew?.reset()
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

function toggleExpanded() {
    const on = app.classList.toggle("expanded")
    for (const id of ["expand", "expand-tool"]) {
        $(id).textContent = on ? "✕ Exit full screen" : "⛶"
        $(id).title = on ? "Exit full screen (Esc)" : "Full screen"
    }
}
$("expand").addEventListener("click", toggleExpanded)
$("expand-tool").addEventListener("click", toggleExpanded)
document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && app.classList.contains("expanded")) toggleExpanded()
})

// --- Crew: robots, copies and their settings ---------------------------------------

const microbitWindows = () => {
    const list: Window[] = []
    for (const b of boards) {
        const w = b.contentWindow
        if (!w) continue
        for (let i = 0; i < w.frames.length; i++) list.push(w.frames[i])
    }
    return list
}
const sensorReadings = new Map<number, { line: number[]; distance: number }>()
crew = new Crew(
    () => sim,
    () => Stage.create().spawns,
    () => kitronikMoveMotor, // only robot model for now
    microbitWindows,
    (slot, r) => sensorReadings.set(slot, r)
)

// Role dropdowns under the boards (made further down; loadCrew may run first)
let roleSels: { sel: HTMLSelectElement; label: HTMLLabelElement }[] = []

// Settings are saved per project, so a student's crew travels with their code
let projectId = ""
const crewKey = () => `robot-sim:crew:${projectId || "default"}`
function loadCrew() {
    let saved: CrewSettings | undefined
    try {
        saved = JSON.parse(localStorage.getItem(crewKey()) ?? "null") ?? undefined
    } catch {}
    const d = defaultCrew()
    crew!.settings = {
        robots: d.robots.map((r, i) => ({ ...r, ...(saved?.robots?.[i] ?? {}) })),
        copies: { ...d.copies, ...(saved?.copies ?? {}) },
        roles: saved?.roles,
    }
    renderCrewControls()
    renderRoles()
}
function saveCrew() {
    try {
        localStorage.setItem(crewKey(), JSON.stringify(crew!.settings))
    } catch {}
}

const copiesSel = $<HTMLSelectElement>("copies")
const sourceSel = $<HTMLSelectElement>("copy-source")
for (let i = 0; i <= MAX_ROBOTS - 2; i++) copiesSel.add(new Option(String(i), String(i)))
copiesSel.addEventListener("change", () => {
    crew!.settings.copies.count = Number(copiesSel.value)
    saveCrew()
    resetStage() // robots restart from their spots with the new crew
})
sourceSel.addEventListener("change", () => {
    crew!.settings.copies.source = Number(sourceSel.value)
    saveCrew()
    resetStage()
})

const crewBody = document.querySelector("#crew-list tbody") as HTMLTableSectionElement
let crewShown = ""
function renderCrewControls(force = true) {
    for (let i = 0; i < sourceSel.options.length; i++) sourceSel.options[i].text = crew!.name({ slot: i })
    copiesSel.value = String(crew!.settings.copies.count)
    sourceSel.value = String(crew!.settings.copies.source)
    const robots = crew!.list()
    const key = robots.map((r) => `${r.slot}:${r.copyOf ?? ""}`).join(",")
    if (!force && key === crewShown) return
    crewShown = key
    crewBody.innerHTML = ""
    if (!robots.length) {
        crewBody.innerHTML = `<tr class="empty"><td colspan="4">Robots appear here when the code starts them.</td></tr>`
        return
    }
    for (const r of robots) {
        const set = crew!.settings.robots[r.slot]
        const tr = document.createElement("tr")
        const name = document.createElement("td")
        name.textContent = crew!.name(r)
        const bodyTd = document.createElement("td")
        const body = document.createElement("input")
        body.type = "color"
        body.value = "#" + set.body.toString(16).padStart(6, "0")
        body.title = "Body colour"
        body.addEventListener("input", () => {
            set.body = parseInt(body.value.slice(1), 16)
            crew!.refresh()
            saveCrew()
        })
        bodyTd.append(body)
        tr.append(name, bodyTd)
        for (const i of [0, 1] as const) {
            const td = document.createElement("td")
            const sel = document.createElement("select")
            for (const o of ARM_SWINGS) sel.add(new Option(o.label, o.value))
            sel.value = set.arms[i]
            sel.addEventListener("change", () => {
                set.arms[i] = sel.value as ArmSwing
                crew!.refresh()
                saveCrew()
            })
            td.append(sel)
            tr.append(td)
        }
        crewBody.append(tr)
    }
}
loadCrew()

// --- Debug: ?debug=1 lists every message type arriving from MakeCode ----------

if (new URLSearchParams(location.search).get("debug") === "1") {
    const seen = new Map<string, number>()
    const last: string[] = []
    window.addEventListener("message", (ev) => {
        const d = ev.data
        const b = boardOf(ev.source)
        const from = b >= 0 ? `run${b + 1}` : ev.source === editor.contentWindow ? "editor" : "other"
        const key = `${from} ${d?.type ?? typeof d}${d?.channel ? ":" + d.channel : ""}${d?.action ? ":" + d.action : ""}${d?.subtype ? ":" + d.subtype : ""}`
        seen.set(key, (seen.get(key) ?? 0) + 1)
        if (d?.type !== "messagepacket" && d && typeof d === "object" && /error|exception|fail|diagnos/i.test(JSON.stringify(d).slice(0, 2000)))
            last.unshift(JSON.stringify(d).slice(0, 400))
        last.length = Math.min(last.length, 5)
    })
    const pre = document.createElement("pre")
    pre.id = "debug-log"
    pre.style.cssText = "font-size:10px;white-space:pre-wrap;background:#fff;padding:4px;max-height:12rem;overflow:auto"
    $("sim-panel").append(pre)
    setInterval(() => {
        pre.textContent =
            [...seen.entries()].map(([k, n]) => `${k} × ${n}`).join("\n") +
            "\nbeat gaps (ms): " + BeatBar.gaps.join(" ") +
            "\nradio program: " + crew!.radio + ", roles " + crew!.roleOf(0) + " " + crew!.roleOf(1) +
            (last.length ? "\n--- errors:\n" + last.join("\n") : "")
    }, 500)
}

// --- Beat bar: dance moves reported by the robot-dance extension -----------------

BeatBar.init($("beat-bar"))
window.addEventListener("message", (ev) => {
    if (boardOf(ev.source) < 0) return
    const d = ev.data
    if (d?.type !== "messagepacket" || d.channel !== "dance") return
    try {
        BeatBar.onMessage(JSON.parse(new TextDecoder().decode(new Uint8Array(d.data))))
    } catch (e) {
        console.error(e)
    }
})

// --- Roles: conductor or dancer number, per micro:bit -----------------------------

/**
 * Tells each micro:bit its dancer number (0 for the conductor), for the Dance
 * blocks' `dancer number`. Sent when a board's program first reports in, and
 * whenever a role changes.
 */
let roleSent = [false, false]
function sendRole(board: number) {
    const w = boards[board].contentWindow
    if (!w) return
    const data = new TextEncoder().encode(JSON.stringify({ type: "role", dancer: crew!.roleOf(board) }))
    for (let f = 0; f < w.frames.length; f++) w.frames[f].postMessage({ type: "messagepacket", channel: "dance", data }, "*")
    roleSent[board] = true
}
window.addEventListener("message", (ev) => {
    const b = boardOf(ev.source)
    if (b >= 0 && !roleSent[b] && ev.data?.type === "messagepacket") sendRole(b)
})

roleSels = [0, 1].map((i) => {
    const sel = document.createElement("select")
    sel.title = `Role of micro:bit ${i + 1}`
    for (const o of ROLE_OPTIONS) sel.add(new Option(o.label, String(o.value)))
    sel.addEventListener("change", () => {
        crew!.setRole(i, Number(sel.value))
        saveCrew()
        renderCrewControls()
        sendRole(i)
        resetStage() // the conductor leaves the stage, a dancer joins
    })
    const label = document.createElement("label")
    label.append(`micro:bit ${i + 1} `, sel)
    return { sel, label }
})
$("board-labels").replaceChildren(...roleSels.map((r) => r.label))
function renderRoles() {
    roleSels.forEach((r, i) => (r.sel.value = String(crew!.roleOf(i))))
}

// --- Robot messages from the micro:bit simulator --------------------------------

let messages = 0
MakeCode.init({
    board: boardOf,
    onRestart: () => {
        resetStage()
        BeatBar.reset()
    },
    onState: (s, frameIndex) => {
        messages++
        crew!.onState(s, frameIndex)
    },
})

Audience.init({
    canvas: $<HTMLCanvasElement>("audience"),
    stage: STAGE,
    robots: () =>
        crew!
            .list()
            .filter((r) => r.bot)
            .map((r) => ({
                bot: r.bot,
                color: r.state.color,
                arms: r.state.arms,
                body: crew!.settings.robots[r.slot].body,
                swing: crew!.settings.robots[r.slot].arms,
            })),
})

setInterval(() => {
    renderCrewControls(false)
    if (!messages) return
    const robots = crew!.list()
    statusEl.textContent = `${robots.length} robot(s) on stage` + (stageError ? " (stage not running)" : "")
    logEl.textContent = robots
        .map((r) => {
            const s = r.state
            return (
                `${crew!.name(r)}: motors ${Math.round(s.motorLeft)} / ${Math.round(s.motorRight)}, ` +
                `LEDs #${(s.color ?? 0).toString(16).padStart(6, "0")}, ` +
                `arms ${s.arms?.length ? s.arms.map((a) => Math.round(a) + "°").join(" ") : "–"}` +
                (r.copyOf === undefined ? sensorText(sensorReadings.get(r.slot), s.sensors ?? 0) : "")
            )
        })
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

let current: Editor.ProjectFiles | undefined // latest program from the editor
let stopped = false
let lastSent = ""
let toRun: (Editor.ProjectFiles | undefined)[] = [] // per board, sent once its run page has (re)loaded

Radio.init({ boards: () => boards, startSecond: startSecondBoard })

let secondTimer = 0
/** Brings in micro:bit 2, running the same program (first radio message) */
function startSecondBoard() {
    if (!current || stopped) return
    $("microbit-wrap").classList.add("two")
    toRun[1] = current
    microbit2.src = RUN_URL
    // fallback if its program never reports in
    clearTimeout(secondTimer)
    secondTimer = window.setTimeout(() => Radio.secondStarted(() => boards), 5000)
}
// micro:bit 2's program is running once it sends anything
window.addEventListener("message", (ev) => {
    if (ev.source === microbit2.contentWindow && ev.data?.type === "messagepacket") {
        // a short wait so its "on radio received" handlers are set up
        clearTimeout(secondTimer)
        secondTimer = window.setTimeout(() => Radio.secondStarted(() => boards), 300)
    }
})

/**
 * Runs a program on our micro:bit(s). The run page is reloaded every time: sending
 * a second program into an already-running page leaves an old simulator frame
 * behind, which pushes the board down. Programs that use radio get a second
 * board running the same code, like MakeCode's own simulator.
 */
function simulate(files: Editor.ProjectFiles, force = false) {
    if (stopped) return
    const key = (files["main.ts"] ?? "") + (files["pxt.json"] ?? "")
    if (key === lastSent && !force) return // e.g. only block positions changed
    lastSent = key
    messages = 0
    resetStage()
    BeatBar.reset()
    statusEl.textContent = "Starting…"
    // radio programs: micro:bit 2 joins with the first radio message (like MakeCode)
    crew!.radio = Radio.usesRadio(files["main.ts"])
    roleSent = [false, false]
    renderRoles()
    Radio.reset()
    clearTimeout(secondTimer)
    $("microbit-wrap").classList.remove("two")
    toRun = [files, undefined]
    microbit.src = RUN_URL
    microbit2.src = "about:blank"
}

boards.forEach((b, i) =>
    b.addEventListener("load", () => {
        const files = toRun[i]
        if (!files || stopped) return
        statusEl.textContent = "Running…"
        b.contentWindow?.postMessage({ type: "simulateproject", project: files }, "*")
        toRun[i] = undefined
    })
)

let debounce = 0
function onProject(files: Editor.ProjectFiles, id: string) {
    if (id && id !== projectId) {
        projectId = id
        loadCrew()
    }
    current = files
    clearTimeout(debounce)
    debounce = window.setTimeout(() => simulate(files), 400)
}

function setStopped(on: boolean) {
    stopped = on
    const btn = $("run-toggle")
    btn.textContent = on ? "▶" : "■"
    btn.title = on ? "Start" : "Stop"
    btn.setAttribute("aria-label", btn.title)
    btn.classList.toggle("stopped", on)
}

/** Stop: reload the micro:bit page empty so the program ends, and clear the stage */
function stopProgram() {
    setStopped(true)
    toRun = []
    lastSent = ""
    microbit.src = RUN_URL
    microbit2.src = "about:blank"
    $("microbit-wrap").classList.remove("two")
    Radio.reset()
    resetStage()
    BeatBar.reset()
    statusEl.textContent = "Stopped"
}

function startProgram() {
    setStopped(false)
    if (current) simulate(current, true)
}

$("run-toggle").addEventListener("click", () => (stopped ? startProgram() : stopProgram()))
$("restart").addEventListener("click", () => {
    setStopped(false)
    if (current) simulate(current, true)
})

// --- MakeCode editor -----------------------------------------------------------------

// MakeCode sizes the tutorial instructions when a step loads, sometimes before the
// layout has settled, leaving a box that scrolls when it needn't. Resizing the
// editor by a pixel makes it measure again, as resizing the window does.
let nudgeTimers: number[] = []
function nudgeEditor() {
    nudgeTimers.forEach(clearTimeout)
    // twice: once soon, once after MakeCode's step animation has finished
    nudgeTimers = [600, 1500].map((ms) =>
        window.setTimeout(() => {
            editor.style.marginRight = "1px"
            window.setTimeout(() => (editor.style.marginRight = ""), 120)
        }, ms)
    )
}
window.addEventListener("message", (ev) => {
    if (ev.source !== editor.contentWindow) return
    const d = ev.data
    if (d?.type === "pxthost" && (d.action === "tutorialevent" || d.action === "workspaceloaded")) nudgeEditor()
})

Editor.init({
    iframe: editor,
    editorUrl: EDITOR_URL,
    dependencies: ROBOT_EXTENSION,
    starterTs: STARTER_TS,
    tutorial: new URLSearchParams(location.search).get("tutorial") ?? undefined,
    onProject,
})
statusEl.textContent = "Loading MakeCode…"
