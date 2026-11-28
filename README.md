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

URL options: `?code=` (MakeCode JavaScript) and `?deps=` (extensions,
`name=source` comma separated).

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
