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
let beats = 0 // beat ticks received from the micro:bit this run
let lastTick = 0 // performance.now() of the last tick
let moveStartBeat = 0
let lastKey = ""
let lastKeyAt = 0
/** Gaps between recent beat ticks in ms, for ?debug=1 */
export const gaps: number[] = [] // value of `beats` just before the current move's first beat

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
}

/** A new program run: forget the old dance */
export function reset() {
    move = undefined
    beats = 0
    moveStartBeat = 0
    if (el) el.classList.add("idle")
    render()
}

/**
 * Handles a message from the micro:bit on the "dance" channel. The micro:bit
 * sends a "beat" tick on every beat (timed by its own clock, so it keeps step
 * with the moves) and a "move" message when each move starts.
 */
export function onMessage(msg: any) {
    const now = performance.now()
    // MakeCode's run page passes each message on twice: drop the copy
    const key = JSON.stringify(msg)
    if (key === lastKey && now - lastKeyAt < 100) return
    lastKey = key
    lastKeyAt = now
    if (msg?.type === "beat") {
        if (lastTick) gaps.push(Math.round(now - lastTick))
        if (gaps.length > 16) gaps.shift()
        beats++
        lastTick = now
    } else if (msg?.type === "move") {
        move = msg as MoveMessage
        // a move and its first beat happen together; the tick may arrive first
        moveStartBeat = beats > 0 && now - lastTick < 150 ? beats - 1 : beats
        el.classList.remove("idle")
    } else return
    render()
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
