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
 */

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
    beats = 0
    lastTick = 0
    moveStartBeat = 0
    if (el) el.classList.add("idle")
    render()
    renderScore()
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
        el.classList.remove("idle")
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
    // only spins can run past their counts (they always finish the turn);
    // anything else past its counts means the routine has finished
    const overrun = move.move.startsWith("spin") && n <= counts + 2
    if (n > counts && !overrun) {
        // nothing new for a while after the last move: the routine has finished
        dots.forEach((d) => d.classList.remove("on"))
        textEl.textContent = `${move.bpm} bpm · end of routine`
        el.classList.add("idle")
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

type Piece = { from: number; to: number; kind: "turn" | "move" | "hold" | "over" | "rest"; label?: string; title: string; ghost: boolean; h: number }

/** Splits the entries into pieces: turn, hold, the rest of the move, and running over */
function pieces(entries: Entry[], ghost: boolean, upTo: number): Piece[] {
    const out: Piece[] = []
    entries.forEach((e, i) => {
        const end = e.start + e.counts
        // where it really ended: the next move's start; for a spin still going, its
        // turn or now (spins finish the turn even past their counts)
        const spinning = !ghost && e.next === undefined && e.name.startsWith("spin")
        const actualEnd = e.next ?? (spinning ? Math.max(end, e.hold ?? upTo) : end)
        const prevName = entries[i - 1]?.name
        const label = e.name !== prevName || entries[i - 1]?.next !== e.start ? e.name : undefined
        const title = `${e.name}: ${e.counts} count${e.counts === 1 ? "" : "s"}`
        const h = hue(e.name)
        const base = { ghost, h, title }
        if (e.name === "rest") {
            out.push({ ...base, from: e.start, to: Math.min(end, actualEnd), kind: "rest", label })
        } else if (e.hold !== undefined) {
            const turnEnd = Math.min(e.hold, end, actualEnd)
            out.push({ ...base, from: e.start, to: turnEnd, kind: "turn", label, title: title + " (turn)" })
            if (turnEnd < Math.min(end, actualEnd)) out.push({ ...base, from: turnEnd, to: Math.min(end, actualEnd), kind: "hold", title: title + " (hold)" })
        } else {
            out.push({ ...base, from: e.start, to: Math.min(end, actualEnd), kind: "move", label })
        }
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

    scoreEl.innerHTML = ""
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
            s.className = `score-span ${p.kind}${p.ghost ? " ghost" : ""}`
            s.style.left = `${((from - lo) / 4) * 100}%`
            s.style.width = `${((to - from) / 4) * 100}%`
            if (p.h >= 0) s.style.setProperty("--h", String(p.h))
            s.title = p.title
            if (p.label && from === p.from) s.textContent = p.label
            cells.append(s)
        }
        if (score.length && now >= lo && now < hi && beats > 0 && !el.classList.contains("idle")) {
            const ph = document.createElement("div")
            ph.className = "score-playhead"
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
        '<span><i class="k over"></i>ran over</span><span><i class="k ghost"></i>last run</span>'
    scoreEl.append(key)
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
