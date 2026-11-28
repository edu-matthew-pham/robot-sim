/**
 * Hosts the full MakeCode editor in "controller" mode.
 *
 * In this mode the editor asks this page for its projects (workspacesync),
 * reports every change (workspacesave), and accepts commands such as
 * newproject and hidesimulator. See pxt-core localtypings/pxteditor.d.ts.
 */

export type ProjectFiles = { [file: string]: string }
type Project = { header: any; text: ProjectFiles }

export type EditorOptions = {
    iframe: HTMLIFrameElement
    /** e.g. https://makecode.microbit.org */
    editorUrl: string
    /** Extensions every new project starts with */
    dependencies: { [name: string]: string }
    /** Starter code for a new project */
    starterTs: string
    /** Called whenever the project changes */
    onProject: (files: ProjectFiles) => void
}

const STORE_KEY = "robot-sim:projects"

function loadProjects(): Project[] {
    try {
        return JSON.parse(localStorage.getItem(STORE_KEY) ?? "[]")
    } catch {
        return []
    }
}

function saveProject(p: Project) {
    try {
        const all = loadProjects().filter((x) => x.header?.id !== p.header?.id)
        all.unshift(p)
        localStorage.setItem(STORE_KEY, JSON.stringify(all.slice(0, 20)))
    } catch {
        // storage may be unavailable (private mode, embedded); work without it
    }
}

export function init(opts: EditorOptions) {
    const { iframe } = opts
    let nextId = 1
    let current: Project | undefined

    const send = (msg: any) => iframe.contentWindow?.postMessage({ type: "pxteditor", id: `rs${nextId++}`, ...msg }, "*")
    const reply = (req: any, extra: any) =>
        iframe.contentWindow?.postMessage({ type: "pxthost", id: req.id, action: req.action, success: true, ...extra }, "*")

    window.addEventListener("message", (ev) => {
        if (ev.source !== iframe.contentWindow) return
        const msg = ev.data
        if (msg?.type !== "pxthost") return
        switch (msg.action) {
            case "workspacesync": {
                const projects = loadProjects()
                current = projects[0]
                reply(msg, { projects, editor: { searchBar: false } })
                break
            }
            case "workspaceloaded": {
                if (current) send({ action: "openheader", headerId: current.header.id })
                else
                    send({
                        action: "newproject",
                        options: {
                            name: "Dance robot",
                            dependencies: opts.dependencies,
                            filesOverride: { "main.ts": opts.starterTs },
                            preferredEditor: "blocksprj",
                        },
                    })
                if (msg.response) reply(msg, {})
                break
            }
            case "workspacesave": {
                const p = msg.project as Project
                current = p
                saveProject(p)
                opts.onProject(p.text)
                // keep the editor's own simulator out of the way; ours is the one wired to the stage
                send({ action: "hidesimulator" })
                if (msg.response) reply(msg, {})
                break
            }
            case "workspacereset": {
                try {
                    localStorage.removeItem(STORE_KEY)
                } catch {}
                if (msg.response) reply(msg, {})
                break
            }
            default:
                if (msg.response) reply(msg, {})
        }
    })

    iframe.src = `${opts.editorUrl}/?controller=1&ws=browser&nocookiebanner=1`
}
