# Sonar Room

**See the space before you move it.** An AR Lens for Snap Spectacles, built for *Learn AR with SPECS* (Devpost x Snap), Round 2.

Demo video: https://youtu.be/eS2Ukd2NSUE (the stroller scenes at the start and end are AI-generated illustrations; the Lens demo is a screen recording of the Lens Studio preview)

## What it does
Rearranging a room? The real question is whether a wheelchair or a stroller can still get through. Sonar Room answers it hands free:

1. **Ping.** Pinch, and a teal sonar pulse sweeps the room. Distance rings (1 m, 2 m, 3 m) land on the floor and each piece of furniture shows how far away it is.
2. **Spot the squeeze.** Any gap on the path narrower than 80 cm glows amber, with a light curtain at eye level: "60 cm, too tight".
3. **Move and re-check.** Pinch and drag the armchair along the floor (it can't pass through walls or other furniture). The warning dims to "Ping to re-check". Ping again and the gap turns teal: "80 cm, clear".

One pulse per 0.5 s, passthrough never darkened, everything world-locked at real scale.

## How it was built
- **Planned** with the Devpost Learn skill pack (`plan-lens`). The approved design brief, including an "After the build" section listing every change from the plan, is in [`devpost/design-brief.md`](devpost/design-brief.md).
- **Built** by Snap's CLAD agents in Lens Studio 5.25 through the Lens Studio MCP, driven from Claude Code.
- **Tested** with 6 automated LEAF scenarios, one per done criterion plus a scripted blocking check, in `Assets/Tests/`. All pass. To run them, enable the `LeafIndex` object at the scene root.

## Run it
1. Open `Lenstudio_1.esproj` in Lens Studio 5.25 (Spectacles).
2. In **Preview**, choose the Spectacles interactive preview and restart it.
3. Press and hold briefly on the floor to pinch (ping). Press and hold on the armchair and drag to move it.

## A note on the room
Lens Studio's preview can't scan a real room, so the Lens uses a built-in 4 x 5 m sample living room (door, window, sofa, coffee table, armchair, bookshelf, desk) that it knows as simple boxes. The pulse, rings, labels and gap measurement run on top of it. On real Spectacles the same pulse would run on the room the glasses detect.

By Prem Chandran.
