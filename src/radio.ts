/**
 * Radio between our two micro:bits.
 *
 * robotsim runs each micro:bit in its own MakeCode run page, in "single" mode
 * (which stops MakeCode adding Microsoft's robot simulator, but also stops it
 * adding the second micro:bit that radio programs normally get). So robotsim
 * runs the second board itself and passes radio packets between them.
 *
 * Radio programs start both boards straight away (so the receiver is ready),
 * but micro:bit 2 is only shown once the first radio message is sent, like
 * MakeCode. Each run page passes its board's radio packets up to this page
 * (twice, so copies are dropped). Packets go to the other board's inner
 * frames, which accept messages from any page.
 */

/** True if the program uses radio, so it needs a second micro:bit */
export function usesRadio(mainTs: string | undefined): boolean {
    return !!mainTs && /\bradio\./.test(mainTs)
}

import { decode } from "./radiopacket"

const DEBUG = new URLSearchParams(location.search).get("debug") === "1"

type Boards = () => (HTMLIFrameElement | null)[]

let lastKey = ""
let lastAt = 0

export type RadioOptions = {
    boards: Boards
    /** Called on every radio packet from a board (e.g. to show micro:bit 2) */
    onPacket?: (from: number) => void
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
        if (DEBUG) {
            const raw = d.payload?.bufferData
            console.log("radiopacket " + JSON.stringify({ from, keys: Object.keys(d), payloadKeys: Object.keys(d.payload ?? {}),
                rawType: d.payload?.type, bufferIsUint8: raw instanceof Uint8Array, buffer: raw ? [...new Uint8Array(raw)] : null,
                rssi: d.rssi, serial: d.serial, time: d.time, decoded: decode(d) }))
        }
        opts.onPacket?.(from)
        list.forEach((b, i) => {
            if (i !== from) deliver(b, d)
        })
    })
}
