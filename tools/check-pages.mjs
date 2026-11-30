// Branch checks for the security-sim work, run in CI with MakeCode online:
//  1. robotsim, a non-radio dance tutorial: one board, robot messages, no second board
//  2. robotsim, a radio program: the second board appears, packets are relayed
//  3. security page, the same radio program + an eavesdropper on its group:
//     traffic rows with who heard them, and the eavesdropper's "heard" list
//  4. security page, replay and tamper (radio-rx-probe: boards report what they
//     receive on the "probe" sim channel): a replayed text is received again,
//     a tampered number and a tampered text arrive changed, and the rows say so
// Prints a summary and exits 1 if a check fails.
import puppeteer from "puppeteer-core"
const base = process.argv[2] ?? "http://localhost:4173"
const DANCE = "https://raw.githubusercontent.com/edu-matthew-pham/robot-dance/main/tutorials/moves-to-the-beat.md"
const PROBE = `${base}/tutorials/radio-probe.md`
const RX_PROBE = `${base}/tutorials/radio-rx-probe.md`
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
    // the eavesdropper is the last heard column, just before the Replay button
    check("security: eavesdropper heard on group 7", s.rows.some((r) => r.split(" | ").at(-2) === "✓"))
    check("security: eavesdropper's own list", s.heard.length >= 3, `${s.heard.length}`)
    check("security: no page errors", errs.length === 0, errs.join("; "))
    await p.close()
}
// 4. security page: replay and tamper
{
    const { p, errs } = await open(`${base}/security.html?debug=1&reset=1&tutorial=${encodeURIComponent(RX_PROBE)}`)
    // collect what the boards report receiving: "serial count text|number value"
    await p.evaluate(() => {
        window.__rx = new Set()
        window.addEventListener("message", (ev) => {
            const d = ev.data
            if (d?.type === "messagepacket" && d.channel === "probe") window.__rx.add(new TextDecoder().decode(new Uint8Array(d.data)))
        })
    })
    const rx = () => p.evaluate(() => [...window.__rx])
    const rowsText = (sel) => p.evaluate((sel) => [...document.querySelectorAll(sel)].map((tr) => [...tr.children].map((td) => td.textContent).join(" | ")), sel)
    const until = async (fn, tries = 24, ms = 2500) => { let v; for (let i = 0; i < tries; i++) { v = await fn(); if (v) return v; await wait(ms) } return v }

    // wait until a text has been received, then replay its row
    const target = await until(async () => {
        const got = await rx()
        const t = got.map((r) => r.split(" ")).find((r) => r[2] === "text")
        if (!t) return undefined
        const text = t[3]
        // only the row's own text, so a later restart doesn't confuse it
        const clicked = await p.evaluate((text) => {
            const tr = [...document.querySelectorAll("#traffic-body tr:not(.replay):not(.tampered)")].find((tr) => tr.children[4]?.textContent === `"${text}"`)
            const btn = tr?.querySelector("td.act button")
            if (!btn) return false
            btn.click()
            return true
        }, text)
        return clicked ? text : undefined
    }, 30, 3000)
    check("security replay: clicked Replay on a text row", !!target, target ?? "")
    if (target) {
        // a board received that text twice (once from the other board, once replayed)
        const twice = await until(async () => {
            const got = (await rx()).map((r) => r.split(" ")).filter((r) => r[2] === "text" && r[3] === target)
            const per = new Map()
            for (const r of got) per.set(r[0], (per.get(r[0]) ?? 0) + 1)
            return [...per.values()].some((n) => n >= 2)
        }, 8, 1000)
        check("security replay: replayed text received again", twice)
        const rep = await rowsText("#traffic-body tr.replay")
        console.log("replay rows:\n  " + rep.join("\n  "))
        check("security replay: replay row shown and heard", rep.some((r) => r.includes("Replay") && r.includes(`"${target}"`) && r.includes("✓")))
    }

    // tamper the next number to 999
    await p.select("#tamper-field", "number")
    await p.$eval("#tamper-value", (el) => (el.value = "999"))
    await p.click("#tamper-arm")
    const num = await until(async () => (await rx()).some((r) => r.endsWith(" number 999")), 10, 1000)
    check("security tamper: changed number received", num)
    const tn = await rowsText("#traffic-body tr.tampered")
    console.log("tampered rows:\n  " + tn.join("\n  "))
    check("security tamper: row shows old → 999", tn.some((r) => /→ 999/.test(r) && r.includes("tampered")))
    const disarmed = await p.$eval("#tamper-arm", (el) => el.textContent)
    check("security tamper: disarmed after one packet", disarmed === "Arm", disarmed)
    const once = (await rx()).filter((r) => r.endsWith(" number 999")).length
    await wait(4000)
    const later = (await rx()).filter((r) => r.endsWith(" number 999")).length
    check("security tamper: only one packet changed", once === later && tn.length === 1, `${once} ${later} rows ${tn.length}`)

    // tamper the next text to "zz"
    await p.select("#tamper-field", "text")
    await p.$eval("#tamper-value", (el) => (el.value = "zz"))
    await p.click("#tamper-arm")
    const txt = await until(async () => (await rx()).some((r) => r.endsWith(" text zz")), 10, 1000)
    check("security tamper: changed text received", txt)

    await p.setViewport({ width: 1400, height: 900 })
    await wait(1000)
    await p.screenshot({ path: "security-stage2.png" })
    console.log("debug:\n" + (await p.$eval("#debug", (el) => el.textContent).catch(() => "")))
    check("security stage 2: no page errors", errs.length === 0, errs.join("; "))
    await p.close()
}
await b.close()
console.log(failed ? `${failed} check(s) failed` : "all checks passed")
process.exit(failed ? 1 : 0)
