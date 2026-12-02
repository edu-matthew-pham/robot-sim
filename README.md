# Robot Sim (prototype)

A browser simulator for micro:bit robots, driven by students' MakeCode code.
First target: the Kitronik :MOVE Motor and dance-robot lessons.

## How it works

- The page embeds MakeCode's run page (`makecode.microbit.org/---run`) with the
  student's code and the robot extension
  ([edu-matthew-pham/microbit-robot](https://github.com/edu-matthew-pham/microbit-robot)).
- MakeCode's run page passes every robot message up to this page, so the robots
  on the stage copy what the code does. No MakeCode approval is needed.
- Physics and drawing use botsim's engine (see [NOTICE.md](NOTICE.md)).

URL options:

- `?tutorial=` opens a MakeCode tutorial (a URL to its markdown, or a GitHub tutorial path);
- `?debug=1` shows message counts and logs radio packets;
- `?reset=1` clears the saved project and starts fresh.

`?code=` and `?deps=` (loading a student's own code and extensions) aren't
supported yet.

The beat bar's **Score** button opens the routine as it ran: one row per bar of 4
counts, each Dance move as a span, spins split into turn and hold, moves that ran
over in red. It records from the robot-dance extension's messages (v0.6.0+ for
turn and hold); the last run stays faded until the next run replaces it.

**Turn maths** (under the score) is a small board: the beats as boxes, the turn as a
bar over them (same length at any tempo), the hold or the cut-short part, and the sum
beside it, with sliders for tempo, counts and the kind of spin. It starts from the
code's own tempo and full-turn time. When a spin doesn't have enough counts,
robot-dance v0.6.0 cuts the turn short to stay on the beat; the beat bar warns with
the sum, the score marks the turn with a red edge, and Turn maths is flagged.

`security.html` (Radio x-ray) is a second page for the Secret messages course:
the student's radio program on two micro:bits, an optional eavesdropper, every
radio message with who heard it, and replay and tamper. It takes the same URL
options.

## Develop

```
npm install
npm run dev
```

## Status

Prototype. Robots drive and change colour. Arms are reported but not drawn yet.

## Licence

- This project's own code: [PolyForm Noncommercial 1.0.0](LICENSE.md). Free for any non-commercial use, including schools and teachers; ask for commercial use.
- `src/engine/` and `src/bridge/makecode.ts` are adapted from Microsoft's botsim and stay under the MIT licence ([NOTICE.md](NOTICE.md), [third_party/botsim/LICENSE](third_party/botsim/LICENSE)).
