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
    color: number // LED colour (0 = off)
    arms?: number[]
    body: number // body colour
    swing: ArmSwing[]
}

export type AudienceOptions = {
    canvas: HTMLCanvasElement
    stage: { width: number; height: number } // cm
    robots: () => AudienceRobot[]
}

// Robot dimensions in cm (Kitronik :MOVE Motor, approximate)
const BODY_W = 6.6
const BODY_L = 11.0
const BODY_H = 3.0 // board height above the floor
const MOTOR_H = 2.2 // yellow gearmotors on top of the board
const WHEEL_R = 3.0
const WHEEL_X = 3.9
const YELLOW = "#fbc02d"
const YELLOW_DARK = "#c49000"
// Robots are tiny next to a 1.5 m stage, so draw them larger than life
const FIGURE_SCALE = 1.7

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
        for (const r of robots) drawRobot(r)

        function drawRobot(r: AudienceRobot) {
            const swing = r.swing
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
            const facing = toWorld(0, -1).y
            const cosT = Math.abs(Math.cos(theta))
            const sinT = Math.abs(Math.sin(theta))
            const bw = (BODY_W * cosT + BODY_L * sinT) * k // board, as wide as it looks from here
            const boardTop = gy - BODY_H * k
            const hex = (n: number) => "#" + n.toString(16).padStart(6, "0")
            const body = hex(r.body)
            const led = r.color ? hex(r.color) : "" // ZIP LEDs, off when 0

            // shadow, and the LEDs' glow on the floor underneath
            ctx.fillStyle = "rgba(0,0,0,0.12)"
            ctx.beginPath()
            ctx.ellipse(cx, gy, bw * 0.75, k * 1.4, 0, 0, Math.PI * 2)
            ctx.fill()
            if (led) {
                ctx.save()
                ctx.globalAlpha = 0.35
                ctx.fillStyle = led
                ctx.beginPath()
                ctx.ellipse(cx, gy - k * 0.3, bw, k * 2.4, 0, 0, Math.PI * 2)
                ctx.fill()
                ctx.restore()
            }

            // board and yellow gearmotors
            ctx.fillStyle = facing < -0.3 ? shade(body, 0.8) : body
            ctx.strokeStyle = "#000"
            ctx.lineWidth = 1
            roundRect(cx - bw / 2, boardTop, bw, BODY_H * k * 0.45, Math.min(3, k))
            ctx.fill()
            ctx.stroke()
            ctx.fillStyle = YELLOW
            roundRect(cx - bw * 0.42, boardTop - MOTOR_H * k, bw * 0.84, MOTOR_H * k, Math.min(3, k))
            ctx.fill()
            ctx.strokeStyle = YELLOW_DARK
            ctx.stroke()

            // mast and crossbar holding the servos (drawn before the wheels and face)
            const shoulderY = gy - MOVE_ARMS.height * k
            const shoulders = MOVE_ARMS.shoulders.map((sh) => ({ sh, w: toWorld(sh.x, sh.y) }))
            const mastX = cx + toWorld(0, MOVE_ARMS.shoulders[0].y).x * k
            ctx.strokeStyle = "#9e9e9e"
            ctx.lineWidth = Math.max(2, 0.8 * k)
            ctx.beginPath()
            ctx.moveTo(mastX, boardTop)
            ctx.lineTo(mastX, shoulderY)
            ctx.moveTo(cx + shoulders[0].w.x * k, shoulderY)
            ctx.lineTo(cx + shoulders[1].w.x * k, shoulderY)
            ctx.stroke()
            for (const { w } of shoulders) {
                ctx.fillStyle = "#1e63c8" // blue servo
                const sw = Math.max(4, 2.2 * k)
                ctx.fillRect(cx + w.x * k - sw / 2, shoulderY - sw / 2, sw, sw)
            }

            // wheels: yellow hubs in black tyres; edge-on from the front, round from the side
            for (const side of [-1, 1]) {
                const w = toWorld(side * WHEEL_X, 0.5)
                const wx = cx + w.x * k
                const behind = w.y < 0 // further from the audience than the board centre
                if (behind && facing > -0.3 && facing < 0.3) continue // hidden behind the robot side-on
                const rx = Math.max(1.2 * k * 0.5, WHEEL_R * k * sinT)
                const ry = WHEEL_R * k
                ctx.fillStyle = "#111"
                ctx.beginPath()
                ctx.ellipse(wx, gy - ry, Math.max(rx, 0.7 * k), ry, 0, 0, Math.PI * 2)
                ctx.fill()
                ctx.fillStyle = YELLOW
                ctx.beginPath()
                ctx.ellipse(wx, gy - ry, Math.max(rx * 0.75, 0.35 * k), ry * 0.78, 0, 0, Math.PI * 2)
                ctx.fill()
            }

            // front face: distance sensor eyes and LEDs 0 and 1 (grey when off)
            if (facing > 0.3) {
                const eyeY = boardTop - MOTOR_H * k * 0.2
                ctx.fillStyle = "#1565c0"
                ctx.fillRect(cx - 2.4 * k * cosT, eyeY - 0.7 * k, 4.8 * k * cosT, 1.4 * k)
                for (const side of [-1, 1]) {
                    ctx.fillStyle = "#cfd8dc"
                    ctx.strokeStyle = "#546e7a"
                    ctx.beginPath()
                    ctx.arc(cx + side * 1.3 * k * cosT, eyeY, Math.max(1.5, 0.85 * k), 0, Math.PI * 2)
                    ctx.fill()
                    ctx.stroke()
                    ctx.fillStyle = led || "#9e9e9e"
                    ctx.fillRect(cx + side * 2.7 * k * cosT - 0.5 * k, boardTop + 0.5 * k, Math.max(2, k), Math.max(1.5, 0.8 * k))
                }
            }

            // arms, from the servos on the crossbar
            if (r.arms?.length) {
                shoulders.forEach(({ sh, w }, i) => {
                    const a = r.arms![i]
                    if (a === undefined || a === null) return
                    const sx = cx + w.x * k
                    const sy = shoulderY
                    const L = MOVE_ARMS.length
                    let ex: number, ey: number
                    const mode = swing[i] ?? "lift"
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
                    ctx.strokeStyle = "#bdbdbd" // light grey LEGO beam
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
