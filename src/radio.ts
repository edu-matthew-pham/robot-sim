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

export function init(boards: Boards) {
    window.addEventListener("message", (ev) => {
        const d = ev.data
        if (d?.type !== "radiopacket") return
        const list = boards()
        const from = list.findIndex((b) => b?.contentWindow === ev.source)
        if (from < 0) return
        // drop the duplicate copy the run page sends
        const key = from + JSON.stringify(d)
        const now = performance.now()
        if (key === lastKey && now - lastAt < 100) return
        lastKey = key
        lastAt = now
        list.forEach((b, i) => {
            if (i === from || !b?.contentWindow) return
            const w = b.contentWindow
            for (let f = 0; f < w.frames.length; f++) w.frames[f].postMessage(d, "*")
        })
    })
}
