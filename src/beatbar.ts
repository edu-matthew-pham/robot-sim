/**
 * Beat bar: shows the tempo, the count within each bar of 4, and the dance move
 * that is running. The robot-dance extension sends a "dance" message at the start
 * of every move (only in the simulator).
 */

type MoveMessage = { type: "move"; move: string; counts: number; bpm: number }

let el: HTMLElement
let dots: HTMLElement[] = []
let textEl: HTMLElement

let move: MoveMessage | undefined
let moveStart = 0 // ms (performance.now) when the current move began
let countsBefore = 0 // counts in all earlier moves, to place this move in the bar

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
    el.append(dotsEl, textEl)
    reset()
    const tick = () => {
        render()
        requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
}

/** A new program run: forget the old dance */
export function reset() {
    move = undefined
    countsBefore = 0
    if (el) el.classList.add("idle")
}

/** Handles a message from the micro:bit on the "dance" channel */
export function onMessage(msg: any) {
    if (msg?.type !== "move") return
    if (move) countsBefore += Math.max(1, Math.round(move.counts))
    move = msg as MoveMessage
    moveStart = performance.now()
    el.classList.remove("idle")
}

function render() {
    if (!el) return
    if (!move) {
        dots.forEach((d) => d.classList.remove("on"))
        textEl.textContent = "Beat: starts with the first Dance block"
        return
    }
    const counts = Math.max(1, Math.round(move.counts))
    const beatMs = 60000 / Math.max(1, move.bpm)
    // count within this move, held on the last count if the move runs over
    const n = Math.min(counts, Math.floor((performance.now() - moveStart) / beatMs) + 1)
    const total = countsBefore + n
    dots.forEach((d, i) => d.classList.toggle("on", i === (total - 1) % 4))
    textEl.textContent = `${move.bpm} bpm · ${move.move} · count ${n} of ${counts}`
}
