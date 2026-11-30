/**
 * Tutorials menu: the robot-dance tutorials, each opened in this page with
 * ?tutorial=github:… (see bridge/editor.ts). Edit the list to add or reorder.
 */
const REPO = "edu-matthew-pham/robot-dance/tutorials"

export const TUTORIALS: { slug: string; title: string; summary: string }[] = [
    { slug: "sample-routine", title: "Sample dance routine", summary: "Watch a finished routine and try changing it" },
    { slug: "robot-moves", title: "Robot moves", summary: "Drive, spin and find your full turn" },
    { slug: "moves-to-the-beat", title: "Moves to the beat", summary: "Tempo, counts and rests" },
    { slug: "arms-lights-own-moves", title: "Arms, lights and your own moves", summary: "Servo arms, lights and making a move" },
    { slug: "first-routine", title: "Your first routine", summary: "Put it together on your own" },
    { slug: "your-own-music", title: "Write your own music", summary: "A simplified version of your song, in time" },
    { slug: "conductor", title: "Conductor", summary: "Music and a start cue for a crew, by radio" },
]

export const tutorialLink = (slug: string) => `?tutorial=github:${REPO}/${slug}`

/** Fill the menu and mark the tutorial that is open, if any. */
export function renderTutorialMenu(menu: HTMLDetailsElement, current: string | null) {
    const list = menu.querySelector("ol") as HTMLOListElement
    const open = current?.replace(/^github:/, "").split("/").pop() ?? null
    list.replaceChildren(...TUTORIALS.map((t) => {
        const li = document.createElement("li")
        const a = document.createElement("a")
        a.href = tutorialLink(t.slug)
        a.textContent = t.title
        if (t.slug === open) a.setAttribute("aria-current", "page")
        const small = document.createElement("span")
        small.textContent = t.summary
        li.append(a, small)
        return li
    }))
    const own = menu.querySelector("#own-project") as HTMLAnchorElement | null
    if (own) own.hidden = !current
    // Open the menu on a fresh visit so students can find the tutorials
    menu.open = !current
}
