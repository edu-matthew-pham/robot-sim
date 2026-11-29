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
