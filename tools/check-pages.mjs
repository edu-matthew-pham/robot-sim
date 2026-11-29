// Branch checks for the security-sim work, run in CI with MakeCode online:
//  1. robotsim, a non-radio dance tutorial: one board, robot messages, no second board
//  2. robotsim, a radio program: the second board appears, packets are relayed
//  3. security page, the same radio program + an eavesdropper on its group:
//     traffic rows with who heard them, and the eavesdropper's "heard" list
// Prints a summary and exits 1 if a check fails.
import puppeteer from "puppeteer-core"
const base = process.argv[2] ?? "http://localhost:4173"
const DANCE = "https://raw.githubusercontent.com/edu-matthew-pham/robot-dance/main/tutorials/moves-to-the-beat.md"
const PROBE = `${base}/tutorials/radio-probe.md`
const b = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", args: ["--no-sandbox"] })
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
let failed = 0
const check = (name, ok, info = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${name} ${info}`); if (!ok) failed++ }

async function open(url) {
    const p = await b.newPage()
    const errs = []
    p.on("pageerror", (e) => errs.push(e.message))
    await p.goto(url, { waitUntil: "load" })
    return { p, errs }
}

// 1. robotsim, dance tutorial without radio
{
    const { p, errs } = await open(`${base}/?debug=1&reset=1&tutorial=${encodeURIComponent(DANCE)}`)
    let s
    for (let i = 0; i < 24; i++) {
        await wait(5000)
        s = await p.evaluate(() => ({ dbg: document.getElementById("debug-log")?.textContent ?? "", two: document.getElementById("microbit-wrap").classList.contains("two"), status: document.getElementById("status").textContent }))
        if (/run1 messagepacket:robot/.test(s.dbg)) break
    }
    check("robotsim dance: robot messages from board 1", /run1 messagepacket:robot/.test(s.dbg))
    check("robotsim dance: no second board", !s.two && !/run2 messagepacket/.test(s.dbg))
    check("robotsim dance: no page errors", errs.length === 0, errs.join("; "))
    await p.close()
}

// 2. robotsim, radio program
{
    const { p, errs } = await open(`${base}/?debug=1&reset=1&tutorial=${encodeURIComponent(PROBE)}`)
    let s
    for (let i = 0; i < 24; i++) {
        await wait(5000)
        s = await p.evaluate(() => ({ dbg: document.getElementById("debug-log")?.textContent ?? "", two: document.getElementById("microbit-wrap").classList.contains("two") }))
        if (s.two && /run2 radiopacket/.test(s.dbg)) break
    }
    check("robotsim radio: second board shown after first packet", s.two)
    check("robotsim radio: packets from both boards", /run1 radiopacket/.test(s.dbg) && /run2 radiopacket/.test(s.dbg))
    check("robotsim radio: roles conductor/dancer", /roles 0 1/.test(s.dbg), (s.dbg.match(/roles.*/) ?? [""])[0])
    check("robotsim radio: no page errors", errs.length === 0, errs.join("; "))
    await p.close()
}

// 3. security page
{
    const { p, errs } = await open(`${base}/security.html?debug=1&reset=1&tutorial=${encodeURIComponent(PROBE)}`)
    // eavesdropper on the probe's group (7)
    await p.evaluate(() => { const g = document.getElementById("eve-group"); g.value = "7" })
    await p.click("#eve-toggle")
    let s
    for (let i = 0; i < 24; i++) {
        await wait(5000)
        s = await p.evaluate(() => ({
            rows: [...document.querySelectorAll("#traffic-body tr:not(.empty)")].slice(0, 6).map((tr) => [...tr.children].map((td) => td.textContent).join(" | ")),
            count: document.querySelectorAll("#traffic-body tr:not(.empty)").length,
            heard: [...document.querySelectorAll("#heard-list li")].slice(0, 6).map((li) => li.textContent),
            captions: [...document.querySelectorAll("#boards figcaption")].map((c) => c.textContent),
            dbg: document.getElementById("debug")?.textContent ?? "",
        }))
        if (s.count >= 10 && s.heard.length >= 3) break
    }
    await p.setViewport({ width: 1400, height: 900 })
    await wait(1500)
    await p.screenshot({ path: "security.png" })
    console.log("captions:", s.captions.join(" / "))
    console.log("rows:\n  " + s.rows.join("\n  "))
    console.log("heard:", s.heard.join(" / "))
    console.log("debug:\n" + s.dbg)
    check("security: traffic rows", s.count >= 10, `${s.count}`)
    check("security: all kinds decoded", ["number", "text", "value"].every((k) => s.rows.some((r) => r.includes(` ${k} `))))
    check("security: eavesdropper heard on group 7", s.rows.some((r) => r.endsWith("✓")))
    check("security: eavesdropper's own list", s.heard.length >= 3, `${s.heard.length}`)
    check("security: no page errors", errs.length === 0, errs.join("; "))
    await p.close()
}
await b.close()
console.log(failed ? `${failed} check(s) failed` : "all checks passed")
process.exit(failed ? 1 : 0)
