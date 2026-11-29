/**
 * Radio x-ray (security.html): the student's radio program on two micro:bits,
 * an optional eavesdropper, and a list of every radio packet with who heard it.
 *
 * No stage, robots or physics: it shares only the editor bridge, the board
 * runner and the radio relay with robotsim. Packets are read with
 * radiopacket.decode; a board "heard" a packet if it is on the packet's group
 * (MakeCode's receivers filter by group themselves, so the relay delivers to all).
 */
import "./security.css"
import * as Editor from "../bridge/editor"
import * as Radio from "../radio"
import { changed, decode, MAX_NAME, MAX_TEXT, type DecodedPacket } from "../radiopacket"
import { BoardRunner, EDITOR_URL, makeBoard } from "../boards"
import { listenerTs, programFiles } from "./listener"

const STUDENT_BOARDS = 2
const STARTER_TS = `radio.setGroup(1)
input.onButtonPressed(Button.A, function () {
    radio.sendString("open")
})
input.onButtonPressed(Button.B, function () {
    radio.sendValue("code", 1234)
})
radio.onReceivedString(function (receivedString) {
    basic.showString(receivedString)
})
radio.onReceivedValue(function (name, value) {
    basic.showNumber(value)
})
`

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const params = new URLSearchParams(location.search)
const statusEl = $("status")
const boardsEl = $("boards")
const editor = $<HTMLIFrameElement>("editor")

// --- Boards ------------------------------------------------------------------------------

type Board = { figure: HTMLElement; caption: HTMLElement }
const shown: Board[] = []

function addBoardFigure(title: string, eve = false): HTMLIFrameElement {
    const figure = document.createElement("figure")
    if (eve) figure.className = "eve"
    const iframe = makeBoard(title)
    const caption = document.createElement("figcaption")
    figure.append(iframe, caption)
    boardsEl.append(figure)
    shown.push({ figure, caption })
    return iframe
}

const runner = new BoardRunner(
    Array.from({ length: STUDENT_BOARDS }, (_, i) => addBoardFigure(`micro:bit ${i + 1}`)),
    { onStarted: () => (statusEl.textContent = "Running") }
)

/** The eavesdropper, when added: always the last board */
let eve: { index: number; group: number } | undefined
/** Each board's radio group: from the code, then from what it sends */
let groups: (number | undefined)[] = []

const isEve = (i: number) => eve?.index === i
const boardName = (i: number) => (isEve(i) ? "Eavesdropper" : `micro:bit ${i + 1}`)
const shortName = (i: number) => (isEve(i) ? "Eve" : `mb ${i + 1}`)

function renderCaptions() {
    shown.forEach((b, i) => {
        const g = groups[i]
        b.caption.textContent = `${boardName(i)} · group ${g ?? "?"}`
    })
}

/** The group a program sets with radio.setGroup(n), if it's a plain number */
function groupInCode(ts: string | undefined): number | undefined {
    const m = ts?.match(/radio\.setGroup\(\s*(\d+)\s*\)/)
    return m ? Number(m[1]) & 0xff : undefined
}

// --- Running the program ----------------------------------------------------------------

let current: Editor.ProjectFiles | undefined
let stopped = false
let lastSent = ""
let t0 = performance.now()

function programs(files: Editor.ProjectFiles) {
    const list: (Editor.ProjectFiles | undefined)[] = Array.from({ length: STUDENT_BOARDS }, () => files)
    if (eve) list[eve.index] = programFiles(listenerTs(eve.group))
    return list
}

function simulate(files: Editor.ProjectFiles, force = false) {
    if (stopped) return
    const key = (files["main.ts"] ?? "") + (files["pxt.json"] ?? "")
    if (key === lastSent && !force) return // e.g. only block positions changed
    lastSent = key
    const g = groupInCode(files["main.ts"])
    groups = runner.boards.map((_, i) => (isEve(i) ? eve!.group : g))
    renderCaptions()
    clearTraffic()
    statusEl.textContent = "Starting…"
    runner.run(programs(files))
}

let debounce = 0
function onProject(files: Editor.ProjectFiles) {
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
}

$("run-toggle").addEventListener("click", () => {
    if (stopped) {
        setStopped(false)
        if (current) simulate(current, true)
    } else {
        setStopped(true)
        lastSent = ""
        runner.stop()
        statusEl.textContent = "Stopped"
    }
})
$("restart").addEventListener("click", () => {
    setStopped(false)
    if (current) simulate(current, true)
})

// --- Eavesdropper ---------------------------------------------------------------------------

const eveGroup = $<HTMLInputElement>("eve-group")
const eveToggle = $<HTMLButtonElement>("eve-toggle")

function readEveGroup() {
    const n = Math.round(Number(eveGroup.value))
    return Number.isFinite(n) ? Math.max(0, Math.min(255, n)) : 0
}

eveToggle.addEventListener("click", () => {
    if (eve) {
        runner.removeLast()
        shown.pop()?.figure.remove()
        eve = undefined
        eveToggle.textContent = "Add eavesdropper"
        $("heard").hidden = true
    } else {
        const index = runner.add(addBoardFigure("eavesdropper", true))
        eve = { index, group: readEveGroup() }
        groups[index] = eve.group
        eveToggle.textContent = "Remove eavesdropper"
        $("heard").hidden = false
        $("heard-list").replaceChildren()
    }
    renderHead()
    renderCaptions()
    setStopped(false)
    if (current) simulate(current, true)
})
eveGroup.addEventListener("change", () => {
    if (!eve) return
    eve.group = readEveGroup()
    groups[eve.index] = eve.group
    renderCaptions()
    $("heard-list").replaceChildren()
    if (current) simulate(current, true)
})

// The eavesdropper's listener reports each thing it hears on the "eve" sim channel
let lastHeard = ""
let lastHeardAt = 0
window.addEventListener("message", (ev) => {
    const d = ev.data
    if (d?.type !== "messagepacket" || d.channel !== "eve" || !eve || runner.boardOf(ev.source) !== eve.index) return
    const text = new TextDecoder().decode(new Uint8Array(d.data))
    // the run page passes each message up twice; drop the copy
    const now = performance.now()
    if (text === lastHeard && now - lastHeardAt < 100) return
    lastHeard = text
    lastHeardAt = now
    const list = $("heard-list")
    const li = document.createElement("li")
    li.textContent = text
    list.append(li)
    if (list.children.length > 200) list.firstElementChild?.remove()
    li.scrollIntoView({ block: "nearest" })
})

// --- Traffic panel --------------------------------------------------------------------------

const head = $("traffic-head")
const body = $("traffic-body")
const MAX_ROWS = 500
let rows = 0
let replays = 0
let tampers = 0
/** What each row's Replay button sends: the packet as the receivers got it */
const sentOf = new WeakMap<HTMLTableRowElement, { msg: any; from: number }>()

/** Columns before the heard-by columns */
const COLS = ["Time (s)", "From", "Group", "Type", "Name or text", "Number"]

function renderHead() {
    head.replaceChildren(
        ...COLS.map((c) => Object.assign(document.createElement("th"), { textContent: c })),
        ...runner.boards.map((_, i) =>
            Object.assign(document.createElement("th"), { textContent: shortName(i), title: `Heard by ${boardName(i)}` })
        ),
        document.createElement("th")
    )
}

function clearTraffic() {
    rows = 0
    t0 = performance.now()
    body.innerHTML = `<tr class="empty"><td colspan="${COLS.length + 1 + runner.boards.length}">Radio messages appear here when a micro:bit sends one.</td></tr>`
    $("traffic-count").textContent = ""
}

function cell(text: string, cls = "") {
    const td = document.createElement("td")
    td.textContent = text
    if (cls) td.className = cls
    return td
}

function tag(text: string) {
    return Object.assign(document.createElement("span"), { className: "tag", textContent: text })
}

/** A cell showing a value, or the old value struck out and the new one, if it was changed */
function valueCell(before: string, after: string) {
    const td = document.createElement("td")
    if (before === after) td.textContent = after
    else {
        td.className = "changed"
        td.append(Object.assign(document.createElement("s"), { textContent: before }), " → ",
        Object.assign(document.createElement("span"), { className: "new", textContent: after }))
    }
    return td
}

const nameOrText = (p: DecodedPacket) =>
    p.kind === "value" ? p.name ?? "" : p.kind === "string" ? `"${p.text}"` : p.kind === "buffer" ? `[${p.bytes?.join(" ")}]` : ""
const numberOf = (p: DecodedPacket) => (p.number === undefined ? "" : String(p.number))

/**
 * Adds a row for a packet. `from` is the sending board, or -1 for a replay
 * (then `replayOf` is the board that first sent it). `before` is the packet as
 * sent, if it was changed on the way.
 */
function addRow(msg: any, from: number, opts: { before?: any; replayOf?: number } = {}) {
    const p = decode(msg)
    if (!p) return
    const was = opts.before ? decode(opts.before) ?? p : p
    if (rows === 0) body.replaceChildren()
    const tr = document.createElement("tr")
    const replay = from < 0
    const fromCell = cell(replay ? "Replay" : boardName(from), replay ? "from" : isEve(from) ? "from eve" : "from")
    if (replay) {
        tr.className = "replay"
        fromCell.title = `A copy of a message ${opts.replayOf !== undefined ? boardName(opts.replayOf) : "a board"} sent, played back`
    }
    if (opts.before) {
        tr.className = "tampered"
        fromCell.append(tag("tampered"))
        fromCell.title = "Changed on its way: the receivers got the new value"
    }
    const btn = Object.assign(document.createElement("button"), { textContent: "Replay", title: "Send this exact message again" })
    btn.addEventListener("click", () => replay_(tr))
    const act = document.createElement("td")
    act.className = "act"
    act.append(btn)
    tr.append(
        cell(((performance.now() - t0) / 1000).toFixed(1)),
        fromCell,
        cell(String(p.group)),
        cell(p.kind === "string" ? "text" : p.kind),
        valueCell(nameOrText(was), nameOrText(p)),
        valueCell(numberOf(was), numberOf(p)),
        ...runner.boards.map((_, i) => {
            if (i === from) return cell("sent", "no")
            const g = groups[i]
            if (g === undefined) return cell("?", "no")
            return g === p.group ? cell("✓", isEve(i) ? "yes eve" : "yes") : cell("–", "no")
        }),
        act
    )
    sentOf.set(tr, { msg, from: replay ? opts.replayOf ?? -1 : from })
    body.append(tr)
    rows++
    if (rows > MAX_ROWS) body.firstElementChild?.remove()
    $("traffic-count").textContent = `${rows} message${rows === 1 ? "" : "s"}`
    // scroll down only (scrollIntoView would also scroll sideways in the narrow panel)
    const scroll = body.closest(".scroll")!
    scroll.scrollTop = scroll.scrollHeight
}

// Replay: the same bytes on the same group, to every board (the sender too, as
// a real board would hear a replay of its own message)
function replay_(tr: HTMLTableRowElement) {
    const sent = sentOf.get(tr)
    if (!sent || stopped) return
    Radio.resend(sent.msg, -1)
    replays++
    addRow(sent.msg, -1, { replayOf: sent.from })
}

// --- Tamper: change the next matching packet on its way ---------------------------------

const tamperBar = $("tamper")
const tamperField = $<HTMLSelectElement>("tamper-field")
const tamperValue = $<HTMLInputElement>("tamper-value")
const tamperArm = $<HTMLButtonElement>("tamper-arm")
const tamperStatus = $("tamper-status")
let armed: { field: "number"; number: number } | { field: "text"; text: string } | undefined

function setArmed(a: typeof armed, status = "") {
    armed = a
    tamperBar.classList.toggle("armed", !!a)
    tamperArm.textContent = a ? "Disarm" : "Arm"
    tamperField.disabled = tamperValue.disabled = !!a
    tamperStatus.textContent = status
}

tamperField.addEventListener("change", () => {
    tamperValue.placeholder = tamperField.value === "number" ? "e.g. 999" : "e.g. hi"
})
tamperField.dispatchEvent(new Event("change"))

tamperArm.addEventListener("click", () => {
    if (armed) return setArmed(undefined, "Disarmed.")
    const raw = tamperValue.value.trim()
    if (tamperField.value === "number") {
        const n = Number(raw)
        if (raw === "" || !Number.isFinite(n)) return void (tamperStatus.textContent = "Type a number first.")
        setArmed({ field: "number", number: n }, "Armed: waiting for the next message with a number…")
    } else {
        if (raw === "") return void (tamperStatus.textContent = "Type the new text first.")
        setArmed({ field: "text", text: raw }, "Armed: waiting for the next message with text or a name…")
    }
})

/** The armed change applied to this packet, if it matches; otherwise undefined */
function tamper(msg: any): any | undefined {
    if (!armed) return undefined
    const p = decode(msg)
    if (!p) return undefined
    if (armed.field === "number" && (p.kind === "number" || p.kind === "value")) return changed(msg, { number: armed.number })
    if (armed.field === "text" && (p.kind === "string" || p.kind === "value")) return changed(msg, { text: armed.text })
    return undefined
}

Radio.init({
    boards: () => runner.boards,
    intercept: (from, d) => {
        const p = decode(d)
        if (!p) return d
        groups[from] = p.group // a board's real group shows in what it sends
        renderCaptions()
        const out = tamper(d)
        if (out && armed) {
            const a = armed
            const q = decode(out)!
            const trimmed = a.field === "text" && (p.kind === "value" ? q.name : q.text) !== a.text
            tampers++
            setArmed(undefined, `Changed one message from ${boardName(from)}.` +
                (trimmed ? ` It was cut to fit (${p.kind === "value" ? `names have ${MAX_NAME} letters at most` : `text has ${MAX_TEXT} at most`}).` : ""))
            addRow(out, from, { before: d })
            return out
        }
        addRow(d, from)
        return d
    },
})

$("clear").addEventListener("click", clearTraffic)

// --- Debug view (?debug=1): message counts per board -----------------------------------

if (params.get("debug") === "1") {
    const counts = new Map<string, number>()
    const pre = document.createElement("pre")
    pre.id = "debug"
    $("side").append(pre)
    window.addEventListener("message", (ev) => {
        const b = runner.boardOf(ev.source)
        const from = b >= 0 ? shortName(b) : ev.source === editor.contentWindow ? "editor" : "other"
        const t = ev.data?.type ?? typeof ev.data
        const k = `${from} ${t}${ev.data?.channel ? ":" + ev.data.channel : ""}`
        counts.set(k, (counts.get(k) ?? 0) + 1)
    })
    setInterval(() => {
        pre.textContent =
            [...counts].map(([k, n]) => `${k} × ${n}`).join("\n") +
            `\ngroups: ${groups.map((g) => g ?? "?").join(" ")}; eavesdropper: ${eve ? `board ${eve.index + 1}, group ${eve.group}` : "none"}; rows: ${rows}; replays: ${replays}; tampers: ${tampers}; armed: ${armed ? armed.field : "no"}`
    }, 500)
}

// --- MakeCode editor -----------------------------------------------------------------------

// MakeCode sizes the tutorial instructions when a step loads, sometimes before the
// layout has settled; resizing the editor by a pixel makes it measure again.
let nudgeTimers: number[] = []
function nudgeEditor() {
    nudgeTimers.forEach(clearTimeout)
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

renderHead()
renderCaptions()
clearTraffic()
Editor.init({
    iframe: editor,
    editorUrl: EDITOR_URL,
    dependencies: {},
    starterTs: STARTER_TS,
    storeKey: "robot-sim:security-projects",
    projectName: "Secret messages",
    tutorial: params.get("tutorial") ?? undefined,
    onProject,
})
statusEl.textContent = "Loading MakeCode…"
