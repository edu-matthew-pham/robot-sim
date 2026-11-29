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
    /** Called on every radio packet from a board (e.g. to show micro:bit 2), with the packet as sent */
    onPacket?: (from: number, packet: any) => void
    /**
     * Hook for the security page's replay and tamper (stage 2; not used yet).
     * Return the packet to deliver (the same one, or a changed copy), or
     * undefined to hold it back. Without it, every packet is delivered as sent.
     */
    intercept?: (from: number, packet: any) => any | undefined
}

let current: RadioOptions | undefined

function deliver(b: HTMLIFrameElement | null | undefined, d: any) {
    const w = b?.contentWindow
    if (!w) return
    for (let f = 0; f < w.frames.length; f++) w.frames[f].postMessage(d, "*")
}

/**
 * Sends a packet to every board except `from` (use -1 to send to all), as if a
 * board had sent it. For the security page's replay (stage 2; not used yet).
 */
export function resend(packet: any, from = -1) {
    current?.boards().forEach((b, i) => {
        if (i !== from) deliver(b, packet)
    })
}

export function init(opts: RadioOptions) {
    current = opts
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
        opts.onPacket?.(from, d)
        const out = opts.intercept ? opts.intercept(from, d) : d
        if (!out) return
        list.forEach((b, i) => {
            if (i !== from) deliver(b, out)
        })
    })
}
