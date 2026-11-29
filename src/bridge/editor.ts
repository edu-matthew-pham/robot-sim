/**
 * Hosts the full MakeCode editor in "controller" mode.
 *
 * In this mode the editor asks this page for its projects (workspacesync),
 * reports every change (workspacesave), and accepts commands such as
 * newproject and hidesimulator. tutorialview=old keeps MakeCode's tutorial
 * layout that lets the simulator collapse (the newer one gives it a fixed
 * column on wide screens). See pxt-core localtypings/pxteditor.d.ts.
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
    /**
     * Optional tutorial to open instead of the saved project:
     * "github:owner/repo/file" (MakeCode loads it) or a URL/path to a .md file (this page fetches it)
     */
    tutorial?: string
    /** Where projects are saved in this browser (default "robot-sim:projects"); a page with its own projects gives its own key */
    storeKey?: string
    /** Name of a new project (default "Dance robot") */
    projectName?: string
    /** Called whenever the project changes, with the project's id */
    onProject: (files: ProjectFiles, projectId: string) => void
}

let STORE_KEY = "robot-sim:projects"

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

/** A complete project the editor can open; blocks come from decompiling main.ts. */
function starterProject(opts: EditorOptions): Project {
    const id = (crypto as any).randomUUID?.() ?? `rs-${Date.now()}-${Math.round(Math.random() * 1e9)}`
    const now = Math.round(Date.now() / 1000)
    const files = ["main.blocks", "main.ts", "README.md"]
    return {
        header: {
            id,
            name: opts.projectName ?? "Dance robot",
            meta: {},
            editor: "blocksprj",
            pubId: "",
            pubCurrent: false,
            target: "microbit",
            recentUse: now,
            modificationTime: now,
            path: (opts.projectName ?? "Dance robot").toLowerCase().replace(/\W+/g, "-"),
            blobCurrent: false,
            isDeleted: false,
            githubCurrent: false,
        },
        text: {
            "pxt.json": JSON.stringify(
                {
                    name: opts.projectName ?? "Dance robot",
                    description: "",
                    dependencies: { core: "*", radio: "*", microphone: "*", ...opts.dependencies },
                    files,
                    preferredEditor: "blocksprj",
                },
                null,
                4
            ),
            "main.ts": opts.starterTs,
            "main.blocks": "",
            "README.md": " ",
        },
    }
}

export function init(opts: EditorOptions) {
    const { iframe } = opts
    if (opts.storeKey) STORE_KEY = opts.storeKey
    // ?reset=1 starts again from the starter project
    if (new URLSearchParams(location.search).get("reset") === "1") {
        try {
            localStorage.removeItem(STORE_KEY)
        } catch {}
    }
    let nextId = 1
    let current: Project | undefined

    const send = (msg: any) => iframe.contentWindow?.postMessage({ type: "pxteditor", id: `rs${nextId++}`, ...msg }, "*")
    const reply = (req: any, extra: any) =>
        iframe.contentWindow?.postMessage({ type: "pxthost", id: req.id, action: req.action, success: true, ...extra }, "*")

    async function openTutorial(tutorial: string) {
        if (tutorial.startsWith("github:")) {
            send({ action: "startactivity", activityType: "tutorial", path: tutorial })
            return
        }
        try {
            const res = await fetch(tutorial)
            if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)
            send({ action: "importtutorial", markdown: await res.text() })
        } catch (e) {
            console.error("could not load tutorial", tutorial, e)
        }
    }

    window.addEventListener("message", (ev) => {
        if (ev.source !== iframe.contentWindow) return
        const msg = ev.data
        if (msg?.type !== "pxthost") return
        switch (msg.action) {
            case "workspacesync": {
                let projects = loadProjects()
                if (!projects.length) {
                    projects = [starterProject(opts)]
                    saveProject(projects[0])
                }
                current = projects[0]
                reply(msg, { projects, editor: { searchBar: false } })
                break
            }
            case "workspaceloaded": {
                if (opts.tutorial) {
                    openTutorial(opts.tutorial)
                } else if (current) {
                    send({ action: "openheader", headerId: current.header.id })
                    // a new project has no main.blocks yet, so MakeCode opens it as
                    // JavaScript; ask for blocks once it has loaded
                    setTimeout(() => send({ action: "switchblocks" }), 1500)
                }
                if (msg.response) reply(msg, {})
                break
            }
            case "workspacesave": {
                const p = msg.project as Project
                current = p
                saveProject(p)
                opts.onProject(p.text, p.header?.id ?? "")
                // keep the editor's own simulator out of the way; ours is the one wired to the stage
                send({ action: "hidesimulator" })
                if (msg.response) reply(msg, {})
                break
            }
            case "simevent": {
                // the editor's own simulator isn't wired to the stage; if a student
                // opens it, collapse it again so only ours is in view
                // The editor runs its own copy of the program; our micro:bit
                // frame is the one that drives the stage, so stop this one.
                if (msg.subtype === "started") {
                    send({ action: "stopsimulator", unload: true })
                    send({ action: "hidesimulator" })
                }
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

    iframe.src = `${opts.editorUrl}/?controller=1&ws=iframe&tutorialview=old`
}
