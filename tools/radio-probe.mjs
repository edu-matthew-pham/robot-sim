// Opens robotsim with the radio probe and prints every radio packet it logs.
import puppeteer from "puppeteer-core"
const url = process.argv[2]
const b = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", args: ["--no-sandbox"] })
const p = await b.newPage()
const seen = []
p.on("console", (m) => { const t = m.text(); if (t.startsWith("radiopacket ")) seen.push(t.slice(12)) })
p.on("pageerror", (e) => console.log("pageerror:", e.message))
await p.goto(url, { waitUntil: "load" })
for (let i = 0; i < 24 && seen.length < 12; i++) await new Promise((r) => setTimeout(r, 5000))
console.log(`packets seen: ${seen.length}`)
for (const s of seen.slice(0, 12)) console.log(s)
await b.close()
