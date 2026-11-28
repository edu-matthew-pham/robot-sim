/**
 * Radio between our two micro:bits.
 *
 * robotsim runs each micro:bit in its own MakeCode run page, in "single" mode
 * (which stops MakeCode adding Microsoft's robot simulator, but also stops it
 * adding the second micro:bit that radio programs normally get). So robotsim
 * runs the second board itself and passes radio packets between them.
 *
 * Each run page passes its board's radio packets up to this page (twice, so
 * copies are dropped). Packets go to the other board's inner frames, which
 * accept messages from any page.
 */

/** True if the program uses radio, so it needs a second micro:bit */
export function usesRadio(mainTs: string | undefined): boolean {
    return !!mainTs && /\bradio\./.test(mainTs)
}

type Boards = () => (HTMLIFrameElement | null)[]

let lastKey = ""
let lastAt = 0
let queue: any[] = [] // packets for the second board while it starts
let secondReady = false

export type RadioOptions = {
    boards: Boards
    /** Start the second board (first radio packet from board 1) */
    startSecond: () => void
}

/** A new run: the second board isn't running yet */
export function reset() {
    queue = []
    secondReady = false
}

/** The second board's program is running: deliver anything held for it */
export function secondStarted(boards: Boards) {
    if (secondReady) return
    secondReady = true
    const held = queue
    queue = []
    for (const d of held) deliver(boards()[1], d)
}

function deliver(b: HTMLIFrameElement | null | undefined, d: any) {
    const w = b?.contentWindow
    if (!w) return
    for (let f = 0; f < w.frames.length; f++) w.frames[f].postMessage(d, "*")
}

export function init(opts: RadioOptions) {
    window.addEventListener("message", (ev) => {
        const d = ev.data
        if (d?.type !== "radiopacket") return
        const list = opts.boards()
        const from = list.findIndex((b) => b?.contentWindow === ev.source)
        if (from < 0) return
        // drop the duplicate copy the run page sends
        const key = from + JSON.stringify(d)
        const now = performance.now()
        if (key === lastKey && now - lastAt < 100) return
        lastKey = key
        lastAt = now
        if (from === 0 && !secondReady) {
            // like MakeCode: the first radio message brings in the second micro:bit,
            // and messages wait until its program is running
            if (!queue.length) opts.startSecond()
            queue.push(d)
            return
        }
        list.forEach((b, i) => {
            if (i !== from) deliver(b, d)
        })
    })
}
