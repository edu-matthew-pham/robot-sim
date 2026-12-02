/**
 * Beat bar and score.
 *
 * Beat bar: the tempo, the count within each bar of 4, and the dance move that is
 * running. The robot-dance extension sends a "move" message at the start of every
 * move, a "beat" tick every count, and a "hold" message when a spin's turn ends
 * (only in the simulator).
 *
 * Score: the routine as it ran, one row per bar of 4, recorded from those messages.
 * Each move is a span across its counts; a spin is split into its turn and its
 * hold; a move that ran over is shown in red. The last run stays on screen, so the
 * next run plays through it with a playhead. Recorded, not predicted: it shows
 * what the code did, which is what testing is.
 *
 * Turn maths: how many counts each spin needs at this tempo, worked out with the
 * student's own tempo and full-turn time ("setup" message). When a spin or box
 * doesn't have enough counts, the extension cuts the turn short to stay on the
 * beat ("turn" message tells us in advance); the beat bar warns with the sum.
 */

import * as TurnMaths from "./turnmaths"

type MoveMessage = { type: "move"; move: string; counts: number; bpm: number }

/** One move in the score. Positions are in beats from the first beat of the run. */
type Entry = {
    name: string
    counts: number
    start: number
    /** where a spin's turn ended and its hold began, if it did */
    hold?: number
    /** where the next move started (set when it does) */
    next?: number
    /** the turn was cut short to stay on the beat */
    cut?: boolean
    /** for a turn cut short: how many beats the whole turn needed */
    needBeats?: number
    /** for a spin: its numbers, so clicking it in the Score loads it onto Turn maths */
    spin?: TurnMaths.Spin
}

let el: HTMLElement
let dots: HTMLElement[] = []
let textEl: HTMLElement
let toggleEl: HTMLButtonElement
let scoreEl: HTMLElement

let move: MoveMessage | undefined
let beats = 0 // beat ticks received from the micro:bit this run
let lastTick = 0 // performance.now() of the last tick
let moveStartBeat = 0 // value of `beats` just before the current move's first beat
let lastKey = ""
let lastKeyAt = 0
/** Gaps between recent beat ticks in ms, for ?debug=1 */
export const gaps: number[] = []

/** The board whose moves the score records (the first to send a move this run) */
let scoreBoard = -1
let score: Entry[] = [] // this run
let previous: Entry[] = [] // the last run, shown until this run gets there
let bpm = 120
let open = false
let frame = 0

let setup: { bpm: number; fullTurnMs: number; spinSpeed?: number } | undefined
let warning = "" // for the move that is running
let lastWarning = ""
let lastPlayBar = -1 // the bar the playhead was last in, for auto-scrolling
let cutSpin: { turns: number; counts: number } | undefined // the last spin cut short, shown on the board
let mathsEl: HTMLDetailsElement
let mathsBody: HTMLElement

const MAX_BARS = 32

export function init(container: HTMLElement) {
    el = container
    el.innerHTML = ""
    const dotsEl = document.createElement("div")
    dotsEl.className = "beat-dots"
    dots = [1, 2, 3, 4].map((n) => {
        const d = document.createElement("span")
        d.textContent = String(n)
        dotsEl.append(d)
        return d
    })
    textEl = document.createElement("div")
    textEl.className = "beat-text"
    toggleEl = document.createElement("button")
    toggleEl.className = "score-toggle"
    toggleEl.type = "button"
    toggleEl.addEventListener("click", () => setOpen(!open))
    el.append(dotsEl, textEl, toggleEl)

    scoreEl = document.createElement("div")
    scoreEl.id = "score"
    scoreEl.setAttribute("aria-label", "Score: the routine as it ran, one row per bar of 4 counts")
    el.after(scoreEl)
    // click a spin in the Score: show its numbers on Turn maths (trying things there never changes the program)
    scoreEl.addEventListener("click", (ev) => {
        const span = (ev.target as HTMLElement).closest(".score-span") as any
        if (!span?.spin) return
        TurnMaths.show(span.spin)
        mathsEl.open = true
        mathsEl.scrollIntoView({ block: "nearest" })
    })

    mathsEl = document.createElement("details")
    mathsEl.id = "turn-maths"
    const sum = document.createElement("summary")
    sum.textContent = "Turn maths"
    mathsBody = document.createElement("div")
    mathsEl.append(sum, mathsBody)
    TurnMaths.init(mathsBody)
    mathsEl.addEventListener("toggle", () => {
        if (mathsEl.open) mathsEl.classList.remove("warn")
    })
    scoreEl.after(mathsEl)

    try {
        open = localStorage.getItem("robotsim.score") === "open"
    } catch {}
    setOpen(open)
    reset(true)
}

function setOpen(v: boolean) {
    open = v
    toggleEl.textContent = open ? "Score ▴" : "Score ▾"
    toggleEl.title = open ? "Hide the score" : "Show the score: every count of the routine, one row per bar"
    toggleEl.setAttribute("aria-expanded", String(open))
    scoreEl.hidden = !open
    try {
        localStorage.setItem("robotsim.score", open ? "open" : "closed")
    } catch {}
    renderScore()
    tick()
}

/**
 * A new program run. `newCode`: the code changed, so the last run's score no
 * longer applies; otherwise (restart) it stays on screen until this run replaces it.
 */
export function reset(newCode = false) {
    if (score.length) previous = score
    if (newCode) previous = []
    score = []
    scoreBoard = -1
    move = undefined
    warning = ""
    lastPlayBar = -1
    if (newCode) {
        setup = undefined
        lastWarning = ""
        mathsEl?.classList.remove("warn")
    }
    beats = 0
    lastTick = 0
    moveStartBeat = 0
    if (el) el.classList.add("idle")
    render()
    renderScore()
    renderMaths()
}

/** Where we are now, in beats from the first beat of the run */
function position(now: number) {
    if (beats <= 0) return 0
    const beatMs = 60000 / bpm
    return beats - 1 + Math.min(1, Math.max(0, (now - lastTick) / beatMs))
}

/**
 * Handles a message from the micro:bit on the "dance" channel. The micro:bit
 * sends a "beat" tick on every beat (timed by its own clock, so it keeps step
 * with the moves), a "move" message when each move starts, and a "hold" message
 * when a spin's turn ends.
 * @param board which micro:bit sent it
 */
export function onMessage(msg: any, board = 0) {
    const now = performance.now()
    // MakeCode's run page passes each message on twice: drop the copy
    const key = board + JSON.stringify(msg)
    if (key === lastKey && now - lastKeyAt < 100) return
    lastKey = key
    lastKeyAt = now
    if (msg?.type === "beat") {
        if (scoreBoard >= 0 && board !== scoreBoard) return
        if (lastTick) gaps.push(Math.round(now - lastTick))
        if (gaps.length > 16) gaps.shift()
        beats++
        lastTick = now
    } else if (msg?.type === "move") {
        if (scoreBoard < 0) scoreBoard = board
        if (board !== scoreBoard) return
        move = msg as MoveMessage
        bpm = move.bpm || bpm
        // a move and its first beat happen together; the tick may arrive first
        moveStartBeat = beats > 0 && now - lastTick < 150 ? beats - 1 : beats
        record(move)
        warning = ""
        el.classList.remove("idle")
    } else if (msg?.type === "setup") {
        setup = { bpm: msg.bpm, fullTurnMs: msg.fullTurnMs, spinSpeed: msg.spinSpeed }
        bpm = msg.bpm || bpm
        renderMaths()
        return
    } else if (msg?.type === "turn") {
        if (scoreBoard >= 0 && board !== scoreBoard) return
        setup = { ...(setup ?? {}), bpm: msg.bpm, fullTurnMs: msg.fullTurnMs } as any
        const last = score[score.length - 1]
        if (last && msg.turns !== 0.25)
            last.spin = { turns: msg.turns, counts: msg.counts, bpm: msg.bpm, fullTurnMs: msg.fullTurnMs }
        const w = turnWarning(msg)
        if (w) {
            warning = w
            lastWarning = w
            cutSpin = { turns: msg.turns, counts: msg.counts }
            const cur = score[score.length - 1]
            if (cur) {
                cur.cut = true
                if (msg.turns !== 0.25) cur.needBeats = Math.round(msg.turns * msg.fullTurnMs) / countMs(msg.bpm)
            }
            if (!mathsEl.open) mathsEl.classList.add("warn")
        }
        renderMaths()
        render()
        renderScore()
        return
    } else if (msg?.type === "hold") {
        if (board !== scoreBoard) return
        const cur = score[score.length - 1]
        if (cur && cur.hold === undefined) cur.hold = Math.max(cur.start, position(now))
        renderScore()
        return
    } else return
    render()
    renderScore()
}

function record(m: MoveMessage) {
    const start = moveStartBeat
    const prev = score[score.length - 1]
    if (prev) prev.next = start
    if (start >= MAX_BARS * 4) return
    score.push({ name: m.move, counts: Math.max(1, Math.round(m.counts)), start })
}

function render() {
    if (!el) return
    dots.forEach((d, i) => d.classList.toggle("on", beats > 0 && i === (beats - 1) % 4))
    if (!move) {
        textEl.textContent = "Beat: starts with the first Dance block"
        return
    }
    const counts = Math.max(1, Math.round(move.counts))
    const n = Math.max(1, beats - moveStartBeat)
    // Dance moves never run past their counts (robot-dance v0.6.0 cuts a turn short
    // instead; older versions let spins run over by up to 2 counts)
    const overrun = !setup && move.move.startsWith("spin") && n <= counts + 2
    if (n > counts && !overrun) {
        // nothing new for a while after the last move: the routine has finished
        dots.forEach((d) => d.classList.remove("on"))
        textEl.textContent = `${move.bpm} bpm · end of routine`
        el.classList.add("idle")
        return
    }
    if (warning && n <= counts) {
        textEl.textContent = `${move.bpm} bpm · ⚠ ${warning}`
        return
    }
    textEl.textContent =
        n > counts
            ? `${move.bpm} bpm · ${move.move} · running over (${counts} counts)`
            : `${move.bpm} bpm · ${move.move} · count ${n} of ${counts}`
}

// --- score ----------------------------------------------------------------------

/** A steady colour per move name, so the same move looks the same everywhere */
function hue(name: string) {
    if (name === "rest") return -1
    let h = 0
    for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360
    return h
}

type Piece = { from: number; to: number; kind: "turn" | "cut" | "missing" | "move" | "hold" | "over" | "rest"; label?: string; title: string; ghost: boolean; h: number; spin?: TurnMaths.Spin }

/** Splits the entries into pieces: turn, hold, the rest of the move, and running over */
function pieces(entries: Entry[], ghost: boolean, upTo: number): Piece[] {
    const out: Piece[] = []
    entries.forEach((e, i) => {
        const end = e.start + e.counts
        // where it really ended: the next move's start; for a spin still going, its
        // turn or now (spins finish the turn even past their counts)
        const spinning = !ghost && !setup && e.next === undefined && e.name.startsWith("spin")
        const actualEnd = e.next ?? (spinning ? Math.max(end, e.hold ?? upTo) : end)
        const prevName = entries[i - 1]?.name
        const label = e.name !== prevName || entries[i - 1]?.next !== e.start ? e.name : undefined
        const title = `${e.name}: ${e.counts} count${e.counts === 1 ? "" : "s"}`
        const h = hue(e.name)
        const base = { ghost, h, title, spin: e.spin }
        if (e.name === "rest") {
            out.push({ ...base, from: e.start, to: Math.min(end, actualEnd), kind: "rest", label })
        } else if (e.hold !== undefined) {
            const turnEnd = Math.min(e.hold, end, actualEnd)
            out.push({ ...base, from: e.start, to: turnEnd, kind: e.cut ? "cut" : "turn", label, title: title + (e.cut ? " (turn cut short)" : " (turn)") })
            if (turnEnd < Math.min(end, actualEnd)) out.push({ ...base, from: turnEnd, to: Math.min(end, actualEnd), kind: "hold", title: title + " (hold)" })
        } else {
            out.push({ ...base, from: e.start, to: Math.min(end, actualEnd), kind: e.cut ? "cut" : "move", label, title: title + (e.cut ? " (turn cut short)" : "") })
        }
        // a turn cut short: the part it didn't get to do, as an outline past its last beat
        if (e.cut && e.needBeats && e.needBeats > e.counts + 0.05)
            out.push({ ...base, from: end, to: e.start + e.needBeats, kind: "missing", title: `${e.name}: the turn needed until here (${Math.ceil(e.needBeats - 1e-9)} counts)` })
        if (actualEnd > end + 0.05) out.push({ ...base, from: end, to: actualEnd, kind: "over", title: `${e.name}: ran over its ${e.counts} counts` })
    })
    return out
}

function renderScore() {
    if (!scoreEl || !open) return
    const now = position(performance.now())
    const live = pieces(score, false, now)
    // the last run, from where this run has got to
    const reached = score.length ? Math.max(now, score[score.length - 1].start) : 0
    const ghost = pieces(previous, true, Infinity)
        .filter((p) => p.to > reached)
        .map((p) => ({ ...p, from: Math.max(p.from, reached), label: p.from >= reached ? p.label : undefined }))
    const all = live.concat(ghost)
    const lastBeat = all.reduce((m, p) => Math.max(m, p.to), 0)
    const bars = Math.min(MAX_BARS, Math.max(2, Math.ceil(lastBeat / 4)))

    // rebuilding empties the box for a moment, which would reset its scroll position
    const keepScroll = scoreEl.scrollTop
    scoreEl.innerHTML = ""
    let playRow: HTMLElement | undefined
    let playBar = -1
    if (!all.length) {
        const empty = document.createElement("div")
        empty.className = "score-empty"
        empty.textContent = "Run your dance: the score fills in as it plays, one row per bar of 4 counts."
        scoreEl.append(empty)
        return
    }
    const head = document.createElement("div")
    head.className = "score-row score-head"
    head.innerHTML = `<span class="score-bar">bar</span><div class="score-cells">${[1, 2, 3, 4].map((n) => `<span>${n}</span>`).join("")}</div>`
    scoreEl.append(head)
    for (let b = 0; b < bars; b++) {
        const row = document.createElement("div")
        row.className = "score-row" + (b % 2 === 1 ? " phrase-end" : "")
        const num = document.createElement("span")
        num.className = "score-bar"
        // dancers count in 8s: odd bars are 1–4, even bars 5–8
        num.textContent = String(b + 1)
        num.title = b % 2 === 0 ? `bar ${b + 1}: counts 1–4 of phrase ${b / 2 + 1}` : `bar ${b + 1}: counts 5–8 of phrase ${(b + 1) / 2}`
        const cells = document.createElement("div")
        cells.className = "score-cells"
        for (let c = 0; c < 4; c++) cells.append(document.createElement("span"))
        const lo = b * 4
        const hi = lo + 4
        for (const p of all) {
            if (p.to <= lo || p.from >= hi) continue
            const from = Math.max(p.from, lo)
            const to = Math.min(p.to, hi)
            if (to - from < 0.01) continue
            const s = document.createElement("div")
            // the red "cut short" edge only where the turn actually stopped
            const kind = p.kind === "cut" && to < p.to ? "turn" : p.kind
            s.className = `score-span ${kind}${p.ghost ? " ghost" : ""}`
            s.style.left = `${((from - lo) / 4) * 100}%`
            s.style.width = `${((to - from) / 4) * 100}%`
            if (p.h >= 0) s.style.setProperty("--h", String(p.h))
            s.title = p.spin ? `${p.title}. Click for its turn maths` : p.title
            if (p.spin) {
                s.classList.add("clickable")
                ;(s as any).spin = p.spin
            }
            if (p.label && from === p.from) s.textContent = p.label
            cells.append(s)
        }
        if (score.length && now >= lo && now < hi && beats > 0 && !el.classList.contains("idle")) {
            const ph = document.createElement("div")
            ph.className = "score-playhead"
            playRow = row
            playBar = b
            ph.style.left = `${((now - lo) / 4) * 100}%`
            cells.append(ph)
        }
        row.append(num, cells)
        scoreEl.append(row)
    }
    const key = document.createElement("div")
    key.className = "score-key"
    key.innerHTML =
        '<span><i class="k turn"></i>move or turn</span><span><i class="k hold"></i>hold</span>' +
        '<span><i class="k cut"></i>turn cut short</span><span><i class="k missing"></i>turn still to go</span><span><i class="k over"></i>ran over</span><span><i class="k ghost"></i>last run</span>'
    scoreEl.append(key)
    scoreEl.scrollTop = keepScroll
    // like a playback cursor: when the playhead moves to a bar that's out of view,
    // scroll so it's near the top (only on a new bar, so students can still scroll)
    if (playRow && playBar !== lastPlayBar) {
        const top = playRow.offsetTop
        const view = scoreEl.clientHeight
        if (top < scoreEl.scrollTop || top + playRow.offsetHeight > scoreEl.scrollTop + view)
            scoreEl.scrollTop = Math.max(0, top - playRow.offsetHeight)
    }
    if (playBar >= 0) lastPlayBar = playBar
}

/** Moves the playhead smoothly while the score is open and a dance is running */
function tick() {
    cancelAnimationFrame(frame)
    if (!open) return
    let last = 0
    const step = (t: number) => {
        if (!open) return
        if (t - last > 100 && beats > 0 && move && !el.classList.contains("idle")) {
            last = t
            renderScore()
        }
        frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
}

// --- turn maths -------------------------------------------------------------------

const countMs = TurnMaths.countMs

function num(x: number) {
    return (Math.round(x * 10) / 10).toString()
}

/** The warning for a turn that won't fit its counts, or "" if it fits */
function turnWarning(m: { turns: number; counts: number; bpm: number; fullTurnMs: number }): string {
    const c = countMs(m.bpm)
    const need = Math.round(m.turns * m.fullTurnMs)
    const have = Math.round(m.counts * c)
    if (need <= have) return ""
    const name = move?.move ?? "turn"
    if (m.turns === 0.25) return `${name}: turns cut short. Give the box more counts`
    const needCounts = Math.ceil(need / c - 1e-9)
    return `${name} cut short: needs ${needCounts} counts`
}

function renderMaths() {
    TurnMaths.update(setup, lastWarning, cutSpin)
    cutSpin = undefined
}
