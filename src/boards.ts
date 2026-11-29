/**
 * Our micro:bit boards: MakeCode run pages in server mode, one iframe per board.
 *
 * Each board runs its own program (its own files), or none. The run page is
 * reloaded every time: sending a second program into an already-running page
 * leaves an old simulator frame behind, which pushes the board down. The
 * program is posted once the page has loaded.
 *
 * Boards are told apart by which iframe a message came from (boardOf). Used by
 * robotsim (two boards, same files) and the security page (student boards plus
 * an eavesdropper running its own program).
 */
import type { ProjectFiles } from "./bridge/editor"

export const EDITOR_URL = "https://makecode.microbit.org"
// single=1: no extra frames. Otherwise MakeCode adds Microsoft's robot simulator
// above the board (pushing it down, and replying with its own sensor readings).
export const RUN_URL = `${EDITOR_URL}/---run?server=1&nofooter=1&single=1`

export type RunnerOptions = {
    /** Called when a board's page has loaded and its program has been sent */
    onStarted?: (board: number) => void
}

export class BoardRunner {
    readonly boards: HTMLIFrameElement[]
    private toRun: (ProjectFiles | undefined)[] = [] // per board, sent once its run page has (re)loaded
    private halted = false

    constructor(boards: HTMLIFrameElement[], private opts: RunnerOptions = {}) {
        this.boards = []
        boards.forEach((b) => this.add(b))
    }

    /** Adds a board (an iframe already in the page); returns its index */
    add(b: HTMLIFrameElement): number {
        const i = this.boards.length
        this.boards.push(b)
        b.addEventListener("load", () => {
            const files = this.toRun[i]
            if (!files || this.halted) return
            b.contentWindow?.postMessage({ type: "simulateproject", project: files }, "*")
            this.toRun[i] = undefined
            this.opts.onStarted?.(i)
        })
        return i
    }

    /** Removes the last board (its iframe is left for the caller to remove) */
    removeLast() {
        this.boards.pop()
        this.toRun.length = this.boards.length
    }

    /** Which board a message came from, or -1 */
    boardOf = (w: MessageEventSource | null) => this.boards.findIndex((b) => b.contentWindow === w)

    /** Runs a program per board; a board with no program is blanked */
    run(programs: (ProjectFiles | undefined)[]) {
        this.halted = false
        this.toRun = this.boards.map((_, i) => programs[i])
        this.boards.forEach((b, i) => (b.src = programs[i] ? RUN_URL : "about:blank"))
    }

    /** Stops every board: the first shows an empty board, the rest are blanked */
    stop() {
        this.halted = true
        this.toRun = []
        this.boards.forEach((b, i) => (b.src = i === 0 ? RUN_URL : "about:blank"))
    }
}

/** A board iframe with the sandbox the run page needs */
export function makeBoard(title: string): HTMLIFrameElement {
    const b = document.createElement("iframe")
    b.title = title
    b.setAttribute("scrolling", "no")
    b.setAttribute("sandbox", "allow-scripts allow-same-origin allow-popups")
    return b
}
