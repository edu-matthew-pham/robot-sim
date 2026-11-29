/**
 * Reads a MakeCode micro:bit radio packet, as the simulator sends it:
 *   { type: "radiopacket", rssi, serial, time, payload: { type, groupId, bufferData } }
 *
 * bufferData layout (pxt-common-packages libs/radio/radio.ts):
 *   0      packet type (0 number, 1 value, 2 string, 3 buffer, 4 decimal number, 5 decimal value)
 *   1..4   sender's running time (ms, int32)
 *   5..8   sender's serial number (0 unless "radio set transmit serial number" is on)
 *   9..    number (int32, or float64 for 4/5); name length + name after the number for values;
 *          string length + string for strings; buffer length + bytes for buffers
 */
export type PacketKind = "number" | "value" | "string" | "buffer" | "unknown"

export type DecodedPacket = {
    group: number
    kind: PacketKind
    rawType: number
    time?: number
    serial?: number
    name?: string
    text?: string
    number?: number
    bytes?: number[]
}

const KIND: Record<number, PacketKind> = { 0: "number", 1: "value", 2: "string", 3: "buffer", 4: "number", 5: "value" }

function str(b: Uint8Array, lenAt: number): string {
    const n = b[lenAt] ?? 0
    return new TextDecoder().decode(b.slice(lenAt + 1, lenAt + 1 + n))
}

export function decode(msg: any): DecodedPacket | undefined {
    const p = msg?.payload
    if (!p) return undefined
    const raw = p.bufferData
    const b = raw instanceof Uint8Array ? raw : raw ? new Uint8Array(Object.values(raw) as number[]) : undefined
    const group = p.groupId
    if (!b || b.length < 9) return { group, kind: "unknown", rawType: p.type }
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
    const t = b[0]
    const out: DecodedPacket = { group, kind: KIND[t] ?? "unknown", rawType: t, time: v.getInt32(1, true), serial: v.getInt32(5, true) }
    switch (t) {
        case 0: out.number = v.getInt32(9, true); break
        case 1: out.number = v.getInt32(9, true); out.name = str(b, 13); break
        case 2: out.text = str(b, 9); break
        case 3: out.bytes = [...b.slice(10, 10 + b[9])]; break
        case 4: out.number = v.getFloat64(9, true); break
        case 5: out.number = v.getFloat64(9, true); out.name = str(b, 17); break
    }
    return out
}

// --- Changing a packet (the security page's tamper) ----------------------------------------

/** Longest value name MakeCode sends (sendValue cuts names to 8 characters) */
export const MAX_NAME = 8
/** Longest string MakeCode sends, in bytes */
export const MAX_TEXT = 19

/** The text cut to fit in `max` bytes of UTF-8, without splitting a character */
export function fit(text: string, max: number): string {
    const enc = new TextEncoder()
    let out = ""
    for (const ch of text) {
        if (enc.encode(out + ch).length > max) break
        out += ch
    }
    return out
}

function writeStr(b: Uint8Array, lenAt: number, text: string, max: number) {
    const bytes = new TextEncoder().encode(fit(text, max))
    b[lenAt] = bytes.length
    b.set(bytes, lenAt + 1)
}

/**
 * A copy of a radio packet message with a new number, or new text (a string's
 * text, or a value's name). The sender's time and serial number are kept, so
 * the copy looks just like the original apart from the change. A whole number
 * is sent as int32 and anything else as a decimal, like MakeCode does.
 * Returns undefined for packets that can't be changed (buffers, unknown types).
 */
export function changed(msg: any, change: { number?: number; text?: string }): any | undefined {
    const p = decode(msg)
    if (!p || (p.kind !== "number" && p.kind !== "value" && p.kind !== "string")) return undefined
    const raw = msg.payload.bufferData
    const old = raw instanceof Uint8Array ? raw : new Uint8Array(Object.values(raw) as number[])
    const b = new Uint8Array(Math.max(36, old.length))
    b.set(old.slice(1, 9), 1) // sender's time and serial number
    const v = new DataView(b.buffer)
    if (p.kind === "string") {
        b[0] = 2
        writeStr(b, 9, change.text ?? p.text ?? "", MAX_TEXT)
    } else {
        const n = change.number ?? p.number ?? 0
        const whole = Number.isInteger(n) && n >= -0x80000000 && n <= 0x7fffffff
        if (whole) v.setInt32(9, n, true)
        else v.setFloat64(9, n, true)
        if (p.kind === "number") b[0] = whole ? 0 : 4
        else {
            b[0] = whole ? 1 : 5
            writeStr(b, whole ? 13 : 17, change.text ?? p.name ?? "", MAX_NAME)
        }
    }
    return { ...msg, payload: { ...msg.payload, bufferData: b } }
}
