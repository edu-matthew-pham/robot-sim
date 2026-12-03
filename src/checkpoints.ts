/**
 * Checkpoints page: reads each robot-dance tutorial from GitHub and lists the code at
 * every step, with a link that opens that code in the simulator (as a one-step
 * tutorial, passed as a data: URL that bridge/editor.ts fetches like any other).
 */
import { TUTORIALS } from "./tutorials"

const BASE = "https://raw.githubusercontent.com/edu-matthew-pham/robot-dance/main/tutorials"

interface Checkpoint { label: string; title: string; code: string }
interface Parsed { title: string; packages: string; checkpoints: Checkpoint[] }

const clean = (s: string) => s.replace(/\s@\w+(=\S+)?/g, "").trim()

export function parseTutorial(md: string): Parsed {
    const lines = md.replace(/\r/g, "").split("\n")
    let title = "", packages = "", template = ""
    const steps: { title: string; code: string }[] = []
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i]
        if (line.startsWith("# ") && !title) title = clean(line.slice(2))
        else if (line.startsWith("## ")) steps.push({ title: clean(line.slice(3)), code: "" })
        else if (/^```(blocks|template|package)\s*$/.test(line)) {
            const kind = line.slice(3).trim()
            const body: string[] = []
            while (++i < lines.length && !/^```\s*$/.test(lines[i])) body.push(lines[i])
            const text = body.join("\n").trim()
            if (kind === "package") packages = text
            else if (kind === "template") template = text
            else if (steps.length) steps[steps.length - 1].code = text
        }
    }
    const checkpoints: Checkpoint[] = []
    if (template) checkpoints.push({ label: "Start", title: "Starting code", code: template })
    steps.forEach((s, n) => { if (s.code) checkpoints.push({ label: `Step ${n + 1}`, title: s.title, code: s.code }) })
    return { title, packages, checkpoints }
}

/** A one-step tutorial whose starting code is the checkpoint's code */
export function checkpointLink(tutorial: string, cp: Checkpoint, packages: string) {
    const md = `# ${tutorial}: ${cp.label}\n\n## ${cp.title} @showdialog\n\n` +
        `This is the code at **${cp.label}** of *${tutorial}*. Press **Download** to try it on your robot.\n\n` +
        "```template\n" + cp.code + "\n```\n\n" + (packages ? "```package\n" + packages + "\n```\n" : "")
    return "./?tutorial=" + encodeURIComponent("data:text/markdown;charset=utf-8," + encodeURIComponent(md))
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, any> = {}, ...kids: (Node | string)[]) {
    const e = document.createElement(tag)
    for (const [k, v] of Object.entries(props)) (e as any)[k] = v
    e.append(...kids)
    return e
}

/** Paper steps that come before a tutorial: noted here, with answers kept in the teacher guide */
const PAPER_NOTES: Record<string, string> = {
    "moves-to-the-beat": "Paper warm-up first: act out a spin and its hold, then work out beat times on paper. Answers are in the teacher guide.",
}

async function main() {
    const list = document.getElementById("list")!
    const status = document.getElementById("status")!
    let failed = 0
    for (const t of TUTORIALS) {
        const section = el("section", {}, el("h2", {}, t.title, el("a", { href: `./?tutorial=${encodeURIComponent(`${BASE}/${t.slug}.md`)}` }, "open the tutorial")))
        list.append(section)
        const note = PAPER_NOTES[t.slug]
        if (note) section.append(el("p", { className: "cp-paper" }, note))
        try {
            const res = await fetch(`${BASE}/${t.slug}.md`, { cache: "no-store" })
            if (!res.ok) throw new Error(`${res.status}`)
            const p = parseTutorial(await res.text())
            if (!p.checkpoints.length) section.append(el("p", { className: "err" }, "No code found in this tutorial."))
            for (const cp of p.checkpoints) {
                const copy = el("button", { type: "button" }, "Copy code")
                copy.onclick = async () => { await navigator.clipboard.writeText(cp.code); copy.textContent = "Copied" }
                section.append(el("div", { className: "cp" },
                    el("div", { className: "cp-row" },
                        el("span", { className: "cp-name" }, el("small", {}, cp.label), cp.title),
                        copy,
                        el("a", { className: "open", href: checkpointLink(t.title, cp, p.packages), target: "_blank" }, "Open")),
                    el("details", {}, el("summary", {}, "Show code"), el("pre", {}, cp.code))))
            }
        } catch (e) {
            failed++
            section.append(el("p", { className: "err" }, `Couldn't load this tutorial (${e}).`))
        }
    }
    status.textContent = failed ? `${failed} tutorial(s) couldn't be loaded.` : ""
}

main()
