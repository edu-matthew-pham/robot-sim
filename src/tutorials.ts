/**
 * Tutorials menu: the robot-dance tutorials, each opened in this page with
 * ?tutorial=<raw GitHub URL>, which this page fetches and imports (see bridge/editor.ts).
 * The github: form goes through MakeCode's GitHub service, which 404s on these files.
 * Edit the list to add or reorder.
 */
const BASE = "https://raw.githubusercontent.com/edu-matthew-pham/robot-dance/main/tutorials"

export const TUTORIALS: { slug: string; title: string; summary: string }[] = [
    { slug: "sample-routine", title: "Sample dance routine", summary: "Watch a finished routine and try changing it" },
    { slug: "robot-moves", title: "Robot moves", summary: "Drive, spin and find your full turn" },
    { slug: "moves-to-the-beat", title: "Moves to the beat", summary: "Time moves to a beat by hand" },
    { slug: "dance-blocks", title: "The Dance blocks", summary: "Moves in counts, the Score and turn maths" },
    { slug: "conductor", title: "Conductor", summary: "Music and a start cue, by radio" },
    { slug: "your-own-music", title: "Write your own music", summary: "Your own tune, with moves for each phrase" },
    { slug: "arms-lights-own-moves", title: "Arms, lights and custom moves", summary: "Servo arms, lights, changing and combining moves" },
    { slug: "move-from-scratch", title: "A move from scratch", summary: "Rebuild a move by hand, then make it yours" },
    { slug: "first-routine", title: "Your first routine", summary: "Put it together on your own" },
]

export const tutorialLink = (slug: string) => `?tutorial=${encodeURIComponent(`${BASE}/${slug}.md`)}`

/** Fill the menu and mark the tutorial that is open, if any. */
export function renderTutorialMenu(menu: HTMLDetailsElement, current: string | null) {
    const list = menu.querySelector("ol") as HTMLOListElement
    const open = current?.split("/").pop()?.replace(/\.md$/, "") ?? null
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
