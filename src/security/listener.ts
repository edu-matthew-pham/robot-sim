/**
 * The ready-made eavesdropper (decision 6): a micro:bit that listens on one
 * group and reports everything it hears, on its LEDs and as serial lines
 * ("heard ...") that the page lists. Students will later run their own code
 * on the eavesdropper instead; that goes through listenerFiles' caller, which
 * can pass any program.
 */
import type { ProjectFiles } from "../bridge/editor"

export function listenerTs(group: number) {
    return `radio.setGroup(${group | 0})
basic.showLeds(\`
    . # # # .
    # . . . #
    . . # # .
    . . # . .
    . . # . .
    \`)
radio.onReceivedString(function (receivedString) {
    serial.writeLine("heard text " + receivedString)
    basic.showString(receivedString)
})
radio.onReceivedNumber(function (receivedNumber) {
    serial.writeLine("heard number " + receivedNumber)
    basic.showNumber(receivedNumber)
})
radio.onReceivedValue(function (name, value) {
    serial.writeLine("heard value " + name + " = " + value)
    basic.showString(name)
})
`
}

/** A complete project for a board: the program plus a pxt.json with radio */
export function programFiles(mainTs: string, name = "eavesdropper"): ProjectFiles {
    return {
        "pxt.json": JSON.stringify({ name, dependencies: { core: "*", radio: "*" }, files: ["main.ts"] }),
        "main.ts": mainTs,
    }
}
