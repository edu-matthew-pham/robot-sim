/**
 * Audience view: the stage seen from the front, as an audience would.
 *
 * A simple 2D drawing, not a 3D render. Robots further back are drawn smaller
 * and higher, nearer robots overlap them, and each robot shows its front, side
 * or back depending on which way it faces. Arms use the same angles and
 * sideways/up-down setting as the top-down view.
 */
import { Bot } from "../engine/sim/bot"
import { ArmSwing, MOVE_ARMS, elevation } from "../robot/arms"

export type AudienceRobot = {
    bot: Bot
    color: number
    arms?: number[]
}

export type AudienceOptions = {
    canvas: HTMLCanvasElement
    stage: { width: number; height: number } // cm
    robots: () => AudienceRobot[]
    armSwing: () => ArmSwing[]
    bodyColor?: number
}

// Robot dimensions in cm (Kitronik :MOVE Motor, approximate)
const BODY_W = 7.0
const BODY_L = 11.0
const BODY_H = 4.5
const WHEEL_R = 2.1
// Robots are tiny next to a 1.5 m stage, so draw them larger than life
const FIGURE_SCALE = 2.2

export function init(opts: AudienceOptions) {
    const { canvas } = opts
    const ctx = canvas.getContext("2d")!

    function frame() {
        draw()
        requestAnimationFrame(frame)
    }

    function draw() {
        // match the canvas to its displayed size (crisp on high-DPI screens)
        const dpr = window.devicePixelRatio || 1
        const cssW = canvas.clientWidth
        const cssH = canvas.clientHeight
        if (!cssW || !cssH) return
        if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
            canvas.width = Math.round(cssW * dpr)
            canvas.height = Math.round(cssH * dpr)
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

        const W = opts.stage.width
        const H = opts.stage.height
        const frontY = cssH * 0.9
        const backY = cssH * 0.42
        const frontW = cssW * 0.92
        const backW = cssW * 0.6
        // depth 0 = front edge (nearest the audience), 1 = back edge
        const depthOf = (y: number) => 1 - Math.min(Math.max(y / H, 0), 1)
        const lerp = (a: number, b: number, t: number) => a + (b - a) * t
        const groundY = (d: number) => lerp(frontY, backY, d)
        const widthAt = (d: number) => lerp(frontW, backW, d)
        const screenX = (x: number, d: number) => cssW / 2 + ((x - W / 2) / W) * widthAt(d)
        const pxPerCm = (d: number) => (widthAt(d) / W) * FIGURE_SCALE

        // backdrop and floor
        ctx.clearRect(0, 0, cssW, cssH)
        ctx.fillStyle = "#2b2533"
        ctx.fillRect(0, 0, cssW, backY + 2)
        ctx.fillStyle = "#3a3145"
        for (let i = 0; i < 9; i++) ctx.fillRect((i * cssW) / 9, 0, cssW / 18, backY + 2) // curtain folds
        ctx.beginPath()
        ctx.moveTo(screenX(0, 1), backY)
        ctx.lineTo(screenX(W, 1), backY)
        ctx.lineTo(screenX(W, 0), frontY)
        ctx.lineTo(screenX(0, 0), frontY)
        ctx.closePath()
        ctx.fillStyle = "#ffffff"
        ctx.fill()
        ctx.lineWidth = 1.5
        ctx.strokeStyle = "#333"
        ctx.stroke()
        ctx.fillStyle = "#1b1820"
        ctx.fillRect(0, frontY, cssW, cssH - frontY)

        // robots, back to front
        const robots = opts.robots().slice()
        robots.sort((a, b) => a.bot.pos.y - b.bot.pos.y)
        const swing = opts.armSwing()
        for (const r of robots) drawRobot(r, swing)

        function drawRobot(r: AudienceRobot, swing: ArmSwing[]) {
            const { x, y } = r.bot.pos
            const d = depthOf(y)
            const k = pxPerCm(d)
            const cx = screenX(x, d)
            const gy = groundY(d)
            const theta = (r.bot.angle * Math.PI) / 180
            // local (lx, ly) -> world offset; forward is -y at angle 0
            const toWorld = (lx: number, ly: number) => ({
                x: lx * Math.cos(theta) - ly * Math.sin(theta),
                y: lx * Math.sin(theta) + ly * Math.cos(theta),
            })
            // How much the robot faces the audience: +1 front, -1 back, 0 side-on
            const facing = toWorld(0, -1).y // forward pointing down the stage = towards the audience
            const across = Math.abs(BODY_W * Math.cos(theta)) + Math.abs(BODY_L * Math.sin(theta))
            const bw = across * k
            const bh = BODY_H * k
            const top = gy - WHEEL_R * k - bh * 0.6
            const hex = (n: number) => "#" + n.toString(16).padStart(6, "0")
            const color = hex(opts.bodyColor ?? 0x37474f) // body
            const led = r.color ? hex(r.color) : "" // ZIP LEDs, off when 0

            // shadow, and the LEDs' glow on the floor underneath
            ctx.fillStyle = "rgba(0,0,0,0.12)"
            ctx.beginPath()
            ctx.ellipse(cx, gy, bw * 0.6, k * 1.2, 0, 0, Math.PI * 2)
            ctx.fill()
            if (led) {
                ctx.save()
                ctx.globalAlpha = 0.35
                ctx.fillStyle = led
                ctx.beginPath()
                ctx.ellipse(cx, gy - k * 0.3, bw * 0.85, k * 2.2, 0, 0, Math.PI * 2)
                ctx.fill()
                ctx.restore()
            }

            // wheels: two at the sides when seen from the front or back, one when side-on
            ctx.fillStyle = "#222"
            const side = Math.abs(Math.sin(theta))
            if (side < 0.85) {
                const wx = (BODY_W / 2 + 0.5) * Math.abs(Math.cos(theta)) * k
                for (const sx of [-1, 1]) {
                    ctx.fillRect(cx + sx * wx - k * 0.6, gy - WHEEL_R * 2 * k, k * 1.2, WHEEL_R * 2 * k)
                }
            }
            if (side > 0.3) {
                ctx.beginPath()
                ctx.arc(cx + toWorld(0, 2.5).x * k, gy - WHEEL_R * k, WHEEL_R * k, 0, Math.PI * 2)
                ctx.fill()
            }

            // body
            ctx.fillStyle = facing < -0.3 ? shade(color, 0.7) : color
            ctx.strokeStyle = "#333"
            ctx.lineWidth = 1
            roundRect(cx - bw / 2, top, bw, bh, Math.min(4, k))
            ctx.fill()
            ctx.stroke()

            // ZIP LEDs along the bottom edge when facing the audience (grey when off)
            if (facing > 0.3) {
                const n = 4
                for (let i = 0; i < n; i++) {
                    const lx = cx - bw * 0.3 + (bw * 0.6 * i) / (n - 1)
                    ctx.fillStyle = "#fff"
                    ctx.beginPath()
                    ctx.arc(lx, top + bh * 0.72, Math.max(1.5, k * 0.45), 0, Math.PI * 2)
                    ctx.fill()
                    ctx.fillStyle = led || "#9e9e9e"
                    ctx.beginPath()
                    ctx.arc(lx, top + bh * 0.72, Math.max(1, k * 0.3), 0, Math.PI * 2)
                    ctx.fill()
                }
            }

            // arms
            if (r.arms?.length) {
                MOVE_ARMS.shoulders.forEach((sh, i) => {
                    const a = r.arms![i]
                    if (a === undefined || a === null) return
                    const shoulder = toWorld(sh.x, sh.y)
                    const sx = cx + shoulder.x * k
                    const sy = top + bh * 0.25
                    const L = MOVE_ARMS.length
                    let ex: number, ey: number
                    const mode = swing[i] ?? "flat"
                    if (mode === "flat") {
                        // flat swing: only the left-right part is visible from the front
                        const rad = (a * Math.PI) / 180
                        const tip = toWorld(-Math.cos(rad) * L, -Math.sin(rad) * L)
                        ex = sx + tip.x * k
                        ey = sy + tip.y * k * 0.25 // a little depth so it doesn't vanish
                    } else {
                        const elev = elevation(a, i)
                        // wave: reaches out to the side; lift: reaches forward
                        const dir = mode === "wave" ? toWorld(sh.x < 0 ? -1 : 1, 0) : toWorld(0, -1)
                        ex = sx + dir.x * Math.cos(elev) * L * k
                        ey = sy - Math.sin(elev) * L * k + dir.y * Math.cos(elev) * L * k * 0.25
                    }
                    ctx.lineCap = "round"
                    ctx.strokeStyle = "#222"
                    ctx.lineWidth = Math.max(3, (MOVE_ARMS.width + 0.4) * k)
                    ctx.beginPath()
                    ctx.moveTo(sx, sy)
                    ctx.lineTo(ex, ey)
                    ctx.stroke()
                    ctx.strokeStyle = "#8a8a8a"
                    ctx.lineWidth = Math.max(2, MOVE_ARMS.width * k)
                    ctx.beginPath()
                    ctx.moveTo(sx, sy)
                    ctx.lineTo(ex, ey)
                    ctx.stroke()
                })
            }
        }

        function roundRect(x: number, y: number, w: number, h: number, r: number) {
            ctx.beginPath()
            ctx.moveTo(x + r, y)
            ctx.arcTo(x + w, y, x + w, y + h, r)
            ctx.arcTo(x + w, y + h, x, y + h, r)
            ctx.arcTo(x, y + h, x, y, r)
            ctx.arcTo(x, y, x + w, y, r)
            ctx.closePath()
        }
    }

    requestAnimationFrame(frame)
}

function shade(hex: string, f: number) {
    const n = parseInt(hex.slice(1), 16)
    const r = Math.round(((n >> 16) & 255) * f)
    const g = Math.round(((n >> 8) & 255) * f)
    const b = Math.round((n & 255) * f)
    return `rgb(${r},${g},${b})`
}
