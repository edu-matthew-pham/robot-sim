/**
 * Turn maths board: how many counts a spin needs, as a picture.
 *
 * Inspired by the maths boards on tutorials.learningwaypoints.com: the model, the
 * picture and the sum are shown together and change together.
 *  - the beats are boxes (wider at slow tempos, narrower at fast ones)
 *  - the turn is a bar over them, the same length at any tempo (it depends on the
 *    robot, not the music); what's left is the hold, and a bar that sticks out
 *    past the last box is a turn cut short
 *  - the sum is written beside it
 * Sliders for tempo, counts and the kind of turn start at the student's own
 * numbers (from the code's "setup" message) so they can try "what if" without
 * changing their code. The full-turn time always comes from the code.
 */

type Setup = { bpm: number; fullTurnMs: number; spinSpeed?: number }

const TURNS: { name: string; short: string; turns: number }[] = [
    { name: "pivot (½ turn)", short: "pivot", turns: 0.5 },
    { name: "full turn", short: "full turn", turns: 1 },
    { name: "twirl (2 turns)", short: "twirl", turns: 2 },
]

let root: HTMLElement
let code: Setup | undefined // the numbers from the student's code
let bpm = 120
let counts = 2
let turnIndex = 0
let touched = false // the student has moved a slider since the code last ran

let bpmIn: HTMLInputElement, countsIn: HTMLInputElement
let bpmOut: HTMLElement, countsOut: HTMLElement
let turnBtns: HTMLButtonElement[] = []
let svg: SVGSVGElement
let sumEl: HTMLElement
let noteEl: HTMLElement
let resetBtn: HTMLButtonElement
let warnEl: HTMLElement

/** One count in ms, the way the extension works it out (whole ms) */
export const countMs = (b: number) => Math.floor(60000 / b)
const num = (x: number) => (Math.round(x * 10) / 10).toString()
const SVGNS = "http://www.w3.org/2000/svg"

export function init(container: HTMLElement) {
    root = container
    root.innerHTML = ""
    root.classList.add("tm")

    const empty = document.createElement("p")
    empty.className = "maths-empty"
    empty.textContent = "Run your code to start from your own tempo and full-turn time. Until then: 120 bpm and a 1200 ms full turn."

    const controls = document.createElement("div")
    controls.className = "tm-controls"
    const slider = (label: string, min: number, max: number, step: number, onInput: (v: number) => void) => {
        const wrap = document.createElement("label")
        const name = document.createElement("span")
        name.textContent = label
        const input = document.createElement("input")
        input.type = "range"
        input.min = String(min)
        input.max = String(max)
        input.step = String(step)
        const out = document.createElement("b")
        input.addEventListener("input", () => {
            touched = true
            onInput(Number(input.value))
            draw()
        })
        wrap.append(name, input, out)
        controls.append(wrap)
        return [input, out] as const
    }
    ;[bpmIn, bpmOut] = slider("Tempo", 40, 200, 1, (v) => (bpm = v))
    ;[countsIn, countsOut] = slider("Counts", 1, 8, 1, (v) => (counts = v))

    const turnRow = document.createElement("div")
    turnRow.className = "tm-turns"
    const turnLabel = document.createElement("span")
    turnLabel.textContent = "Spin"
    turnRow.append(turnLabel)
    turnBtns = TURNS.map((t, i) => {
        const b = document.createElement("button")
        b.type = "button"
        b.textContent = t.short
        b.addEventListener("click", () => {
            touched = true
            turnIndex = i
            draw()
        })
        turnRow.append(b)
        return b
    })
    controls.append(turnRow)

    svg = document.createElementNS(SVGNS, "svg")
    svg.setAttribute("class", "tm-picture")
    svg.setAttribute("role", "img")

    sumEl = document.createElement("div")
    sumEl.className = "tm-sum"
    noteEl = document.createElement("p")
    noteEl.className = "maths-note"
    warnEl = document.createElement("p")
    warnEl.className = "maths-warn"
    resetBtn = document.createElement("button")
    resetBtn.type = "button"
    resetBtn.className = "tm-reset"
    resetBtn.textContent = "Back to my code's numbers"
    resetBtn.addEventListener("click", () => {
        touched = false
        fromCode()
        draw()
    })

    root.append(empty, controls, svg, sumEl, noteEl, resetBtn, warnEl)
    draw()
}

function fromCode() {
    if (code?.bpm) bpm = code.bpm
}

/**
 * New numbers from the code (a "setup" message), or a spin that was cut short
 * ("turn" message): show that spin. Sliders the student moved are kept until the
 * code changes the numbers again.
 */
export function update(setup: Setup | undefined, lastWarning: string, spin?: { turns: number; counts: number }) {
    if (!root) return
    const changed = !code || !setup || setup.bpm !== code.bpm || setup.fullTurnMs !== code.fullTurnMs
    code = setup ? { ...setup } : undefined
    if (changed) touched = false
    if (!touched) fromCode()
    if (spin) {
        const i = TURNS.findIndex((t) => t.turns === spin.turns)
        if (i >= 0) {
            turnIndex = i
            counts = Math.max(1, Math.min(8, Math.round(spin.counts)))
        }
    }
    root.classList.toggle("has-code", !!code)
    warnEl.textContent = lastWarning ? `⚠ Last warning: ${lastWarning}` : ""
    draw()
}

function draw() {
    if (!root) return
    const full = code?.fullTurnMs || 1200
    const turn = TURNS[turnIndex]
    const c = countMs(bpm)
    const need = Math.round(turn.turns * full)
    const have = counts * c
    const needCounts = Math.ceil(need / c - 1e-9)
    const fits = need <= have

    bpmIn.value = String(bpm)
    bpmOut.textContent = `${bpm} bpm`
    countsIn.value = String(counts)
    countsOut.textContent = String(counts)
    turnBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(i === turnIndex)))
    resetBtn.hidden = !code || !touched

    // --- the picture -----------------------------------------------------------
    const W = 340
    const left = 4
    // a scale that doesn't change with tempo (down to 60 bpm), so sliding the tempo
    // shows the beats stretching while the turn stays the same length
    const span = Math.max(have, need, counts * countMs(60)) * 1.05
    const px = (ms: number) => left + (ms / span) * (W - left * 2)
    const H = 92
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`)
    svg.setAttribute("aria-label", fits
        ? `${counts} counts of ${c} ms hold a ${turn.short} of ${need} ms, then ${have - need} ms of hold`
        : `${counts} counts of ${c} ms are too short for a ${turn.short} of ${need} ms: it is cut short by ${need - have} ms`)
    const parts: string[] = []
    // beats
    parts.push(`<text x="${left}" y="11" class="tm-label">beats</text>`)
    for (let i = 0; i < counts; i++) {
        const x0 = px(i * c), x1 = px((i + 1) * c)
        parts.push(`<rect x="${x0}" y="16" width="${Math.max(1, x1 - x0 - 2)}" height="22" rx="3" class="tm-beat${i % 4 === 0 ? " one" : ""}"/>`)
        if (x1 - x0 > 26) parts.push(`<text x="${(x0 + x1) / 2 - 1}" y="31" class="tm-beat-text">${(i % 4) + 1} · ${c} ms</text>`)
        else if (x1 - x0 > 10) parts.push(`<text x="${(x0 + x1) / 2 - 1}" y="31" class="tm-beat-text">${(i % 4) + 1}</text>`)
    }
    // end of the counts
    parts.push(`<line x1="${px(have)}" y1="12" x2="${px(have)}" y2="${H - 6}" class="tm-end"/>`)
    // turn and hold
    parts.push(`<text x="${left}" y="54" class="tm-label">${turn.short}</text>`)
    if (fits) {
        parts.push(`<rect x="${px(0)}" y="58" width="${px(need) - px(0)}" height="22" rx="3" class="tm-turn"/>`)
        parts.push(`<rect x="${px(need)}" y="58" width="${Math.max(0, px(have) - px(need))}" height="22" rx="3" class="tm-hold"/>`)
        if (px(need) - px(0) > 70) parts.push(`<text x="${px(0) + 6}" y="73" class="tm-bar-text">turn ${need} ms</text>`)
        if (px(have) - px(need) > 64) parts.push(`<text x="${px(need) + 6}" y="73" class="tm-hold-text">hold ${have - need} ms</text>`)
    } else {
        parts.push(`<rect x="${px(0)}" y="58" width="${px(have) - px(0)}" height="22" rx="3" class="tm-turn"/>`)
        parts.push(`<rect x="${px(have)}" y="58" width="${px(need) - px(have)}" height="22" class="tm-cut"/>`)
        if (px(have) - px(0) > 70) parts.push(`<text x="${px(0) + 6}" y="73" class="tm-bar-text">turn needs ${need} ms</text>`)
        if (px(need) - px(have) > 50) parts.push(`<text x="${px(have) + 4}" y="73" class="tm-bar-text">cut short</text>`)
    }
    svg.innerHTML = parts.join("")

    // --- the sum ---------------------------------------------------------------
    const turnSum = turn.turns === 1 ? `${full} ms` : `${turn.turns === 0.5 ? "½" : turn.turns} × ${full} = ${need} ms`
    sumEl.innerHTML =
        `<div>1 count = 60000 ÷ ${bpm} = <b>${c} ms</b></div>` +
        `<div>${turn.short} = ${turnSum}</div>` +
        `<div>${need} ÷ ${c} = ${num(need / c)} → needs <b>${needCounts} count${needCounts === 1 ? "" : "s"}</b></div>` +
        (fits
            ? `<div class="tm-ok">✓ ${counts} count${counts === 1 ? "" : "s"} = ${have} ms: turn ${need} + hold ${have - need}</div>`
            : `<div class="tm-bad">✗ ${counts} count${counts === 1 ? "" : "s"} = ${have} ms: cut short by ${need - have} ms</div>`)
    noteEl.innerHTML = `Round <b>up</b>: a turn that doesn't fit is cut short. Full turn ${full} ms${code?.spinSpeed ? ` at ${code.spinSpeed}%` : ""}${code ? ", from your code" : ""}.`
}
