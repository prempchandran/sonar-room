---
status: approved
---

# Design brief: Sonar Room

<!-- Filled in by plan-lens from the learner's interview. Use the learner's words. Mark any value they didn't choose as (default). -->

## The one spatial moment
Standing just inside the door of a living room, you pinch and a teal sonar pulse sweeps the floor and furniture. The gap between the armchair and the coffee table glows amber: "60 cm, too tight." You drag the armchair back, ping again, and the gap turns teal: "90 cm, clear." Now there's a wheelchair- or stroller-wide path from the door to the window.

## Why it belongs on glasses
- Uses: draws in the world (rings, outlines and distance labels sit on the real floor and furniture at real scale); leaves your body free (hands stay free to move furniture; no tape measure, no phone in hand).
- Why it's better than the phone or laptop version: today you guess with a tape measure. With Sonar Room you look around and instantly see how far things are and where the tight gaps are, right on the furniture, while your hands are busy rearranging.

## Product or overlay
- Type: overlay. It responds to the room's real surfaces and furniture.
- What the real version would sense: the room the glasses detect (floor, walls, furniture) and the real gaps between them.
- Stand-in for the preview: a built-in sample living room at real scale, about 4 m × 5 m. The Lens already knows every surface and piece of furniture as simple boxes, and measures distances and gaps from them. The pulse, rings, outlines, labels and gap warning are fully real on top of this room. The video and the description will say honestly that the preview uses this built-in sample room, and that on real Spectacles the same pulse would run on the room the glasses detect.
  - A door on one wall and a window on the opposite (far) wall.
  - Furniture: a 3-seat sofa, a coffee table in front of it, an armchair, a bookshelf against a wall, and a small desk with a chair.
  - Starting layout: the armchair leaves only about 60 cm between it and the coffee table. That gap is on the path from the door to the window.
  - Furniture sizes: typical real-world sizes, e.g. sofa ~210 × 90 × 85 cm, coffee table ~110 × 60 × 45 cm, armchair ~85 × 85 × 90 cm, bookshelf ~80 × 30 × 180 cm, desk ~110 × 55 × 75 cm (default).
  - Room height ~260 cm; walls and floor visible but subtle so the pulse glow reads clearly on them (default).

## Where things live
- Where the user is looking during the main task: straight ahead into the room from just inside the door, about 2.5 m from the armchair. The armchair, the coffee table and the 60 cm gap between them are near the centre of the view, so the tight gap is visible on the first pinch without turning the head. The window is behind them on the far wall.
- Everything is world-locked on surfaces at real scale. No floating panels in front of the face.
- Pulse origin: the user's head position, projected down to the floor for the wavefront (default).
- Wavefront ring: teal, expanding outward along the floor and walls at about 4 m/s, so it crosses the whole 5 m room in about 1.25 s, lighting up surfaces as it passes.
- Floor distance rings: on the floor around the user, every 0.5 m, labelled 1 m / 2 m / 3 m. Lines ~2 cm wide, labels lying near the floor and facing the user (default).
- Object outlines and distance labels: a glowing outline on each piece of furniture the pulse hits, plus a small floating label just above it with its distance in metres (e.g. "2.5 m"), measured from the user to the nearest point of the object (default).
- Gap warning: an amber outline/glow on the floor strip between the armchair and the coffee table, with a label floating just above the gap, e.g. "60 cm, too tight". Turns teal with "90 cm, clear" when the gap is at least 80 cm. The gap is the nearest horizontal distance between the two pieces' box bounds (default), rounded to the nearest 5 cm so the label doesn't jitter.
- First-run hint: one small label near the floor about 1 m in front of the user: "Pinch to ping."
- All labels face the user and are big enough to read from 2–3 m (text cap height ~6–8 cm, light colours) (default).
- Armchair hover hint: a soft white outline on the armchair and a small "Drag to move" label just above it.

## Hands and input
- Ping: pinch anywhere that isn't the armchair (empty space, floor, walls, other furniture) to fire a pulse. Either hand. Limited to one pulse per 0.5 s; a second pinch within 0.5 s is ignored.
- Move the armchair: pinch on the armchair to grab it, drag, release. Hovering shows the white outline and "Drag to move". The armchair is the only furniture you can drag; everything else is fixed.
  - It only slides along the floor (no lifting) and keeps its facing direction.
  - It's blocked by the walls and the other furniture using simple box bounds, so it can't pass through anything.
  - When released, it stays where it was dropped.
  - Grabbing, dragging and releasing the armchair never fires a ping. Only a fresh pinch away from the chair does.
- Targets are big and highlight when aimed at.
- Voice: none. No sound or mic needed.

## When things show
- "Pinch to ping" hint: shows at first run, hides after the first ping (default).
- Wavefront: travels at about 4 m/s and crosses the room in about 1.25 s.
- Surface glow: each surface glows for about 1.5 s from the moment the wave reaches it, then fades, like a real ping (surfaces don't all fade together).
- Floor distance rings: appear with the pulse, stay about 4 s, then fade.
- Furniture outlines and distance labels: appear as the pulse reaches each object, stay about 6 s, then fade.
- Gap warning (amber outline plus "60 cm, too tight"): stays until the next pinch, so it's still visible while dragging the armchair. While dragging, the label dims to about 50% and reads "Ping to re-check".
- On the next pinch, the gap is measured again: it turns teal and reads "90 cm, clear" if it's at least 80 cm, otherwise it stays amber with the new width.
- Passthrough stays clear (no darkening) so it's safe to walk.
- If something needs attention out of view: none. The key gap starts in the centre of view.

## Done criteria
Each one can be checked in Lens Studio's preview.
1. Pinching empty floor fires a teal pulse that sweeps the room's surfaces; distance rings (1 m, 2 m, 3 m) appear on the floor and fade after about 4 s.
2. On that first pulse, the gap between the armchair and the coffee table glows amber with the label "60 cm, too tight", in view from the start position.
3. Hovering over the armchair shows the white outline and "Drag to move"; pinching it and dragging slides it along the floor without firing a pulse, the gap label dims to "Ping to re-check", and the chair can't pass through the walls or other furniture.
4. After moving the chair back, pinching empty floor again re-measures the gap: it turns teal and reads "90 cm, clear" (or stays amber with the new width if it's under 80 cm).
5. A second pinch within 0.5 s of a pulse does nothing.

## Out of scope
- Scanning or recognizing the real room (the preview uses the built-in sample room).
- Moving any furniture other than the armchair; lifting or rotating the armchair.
- Sound, voice and microphone.
- Saving layouts between sessions.
- Any code from the learner's earlier Quest app, Sonar Strike (this is a new build of that concept).

## Risks and open questions
- Feel unproven: on real Spectacles, detecting real furniture as separate objects and measuring real gaps accurately would depend on what the glasses can sense; the preview only proves the logic on the sample room.
- Feel unproven: with SPECS' narrow view, a pulse sweeping a whole 4 × 5 m room is only partly visible at once; the demo keeps the key gap in the centre of view.
- Feel unproven: grabbing a chair about 2.5 m away with real hand tracking.

## Build notes for CLAD
- Build for SPECS so it runs and can be demonstrated in Lens Studio's preview. No SPECS device is available.
- Use Spectacles Interaction Kit (SIK) and UI Kit for all interactions, so they work with the mouse in Interactive Preview and with LEAF.
- Build any stand-in exactly as described above, and keep it obvious in the scene.
- Use real-world scale in centimeters. Keep content inside the user's view during the main task.
- The display is additive: black renders as transparent. Don't rely on black or very dark content to be seen; keep text light and readable from where the user stands.
- Get the basic flow working first, then add detail.
- Write LEAF scenarios for each done criterion, run them in preview, and report which pass. Say which criteria have no test.
- Don't record, identify, or follow people.

## After the build: judge it
This part is for you, after CLAD finishes.

1. **Does it work?** Ask your agent which LEAF tests passed and which done criteria have no test.
2. **Walk around it.** Open the preview in Interactive Preview. Use WASD to move, Q and E to go down and up, and right-drag (or hold Shift) to look around. Clicking acts as a pinch. Stand where a user would and look at the task.
3. **Ask the three questions.**
   - Does it use what I'm looking at?
   - Does it put something in my space, where it belongs?
   - Does it free my hands or let me keep my eyes up?
   - Would it be just as good on a phone? If so, what would make it need the glasses?
4. **Check comfort.**
   - Everything I need is in view while I do the task. Nothing sits at the edges, behind me, or stuck to my face.
   - Every control is within reach of someone standing there.
   - Text reads easily from where I stand. No dark UI disappearing.
   - Things show when needed and get out of the way.
5. **Label what you know.** Write "logic proven" next to anything the tests and preview show working, and "feel unproven" next to anything only real glasses could tell you (comfort over time, real hand tracking, real recognition).
6. **Fix with design notes, not code.** Tell your agent what to change in design terms, for example: "Move the step card 15 cm lower and next to the pan. Make the Next button twice as big. Re-run the tests." If a fix takes under a minute, like nudging a panel, do it yourself in the scene.
7. **Submit.** Record a video under 3 minutes of your Lens in the preview, public on YouTube. Make your repo public with your Lens Studio project and this `devpost/` folder. Details are on the hackathon site: https://learn-specs.devpost.com/resources

## After the build: what changed from this brief

Recorded after the CLAD build and polish passes on 2026-12-07. Everything below was checked in Lens Studio's preview only; no Specs device was available.

### Deviations from the brief (and why)
- **Room anchored to the wearer's start pose.** At launch the sample room is placed so the start point is just inside the door: the door wall is 50 cm behind, the floor is 150 cm below eye level, and the armchair/coffee-table gap is 2.5 m straight ahead. The brief assumed a fixed position. Without the anchor, the preview camera started past the gap. The anchor is translation only; it assumes the wearer faces into the room at start and does not re-anchor later.
- **Gap label raised.** "60 cm, too tight" floats about 60 cm above the floor, not "just above the gap". At real eye height the floor 2.5 m ahead falls below the Specs lower field-of-view edge.
- **Light curtain added (new, not in the brief).** A soft, semi-transparent curtain rises about 1 m from the gap strip between the armchair and the coffee table and fades upward. It is amber when the gap is tight and turns teal with the strip when it is clear. The floor strip alone sat mostly below the start view; the curtain puts the warning at eye level. The floor strip is kept.
- **"Pinch to ping" hint moved and reshaped.** The brief placed it near the floor about 1 m ahead. It is now two lines ("Pinch" / "to ping"), about 6 cm cap height and about 45-50 cm wide, placed left of the gap about 2 m ahead and 80 cm below eye level, so it never covers the gap before the first ping. It still hides after the first ping.
- **Armchair and coffee-table distance labels repositioned.** They are pulled inward to stay inside the start view (within about 14 degrees of centre) instead of sitting exactly above each object's centre. The coffee table's label is raised to about 1 m above the floor, 40 cm above the gap label, so it never overlaps the gap label or the curtain. Other furniture labels still sit just above their object.
- **Label text size.** The cap height is set by scaling the text: about 6.6 cm for the gap label (measured), about 6 cm for the hint, and about 5 cm for the distance, ring and "Drag to move" labels (estimated, not measured).
- **Ping targets.** "Pinch anywhere that isn't the armchair" is implemented as pinch targets on every fixed surface (floor, walls, ceiling and fixed furniture). The room surrounds the user, so any pinch lands on one of them.
- **Floor glow.** The floor has no separate per-surface glow, which would flash all at once. The expanding wavefront ring and the distance rings light it instead. Walls, ceiling and furniture glow as the wave reaches each one.
- **Coffee table orientation.** The table's long side runs toward the sofa, so the 60 cm gap lies straight across the door-to-window path.

### Test status (LEAF, preview)
All 6 scenarios pass (criteria 1-5, plus a scripted blocking cross-check). They now also check that the curtain is visible and coloured correctly (amber when tight, teal when clear, and in view at 50 cm height) and that both gap-pair distance labels are fully in the start view, clear of the gap label and curtain. Drags in the tests use a head-aimed ray rather than the simulated hand. Fades and glows are checked through component state, not screenshot comparison. The tests are in `Assets/Tests/`. The `LeafIndex` object is disabled for recording: re-enable it to run the tests again. The "LEAF Plugin Bridge" and "AiPreviewAgent Handler" scene objects are test tooling and draw nothing.

### Logic proven / feel unproven
- Logic proven (preview): the pulse and rings, the gap measurement and labels (60 cm tight, 90 cm clear, other widths stay amber), dragging and blocking the armchair, the 0.5 s cooldown, the light curtain colour change, and label placement in the start view.
- Feel unproven: real hand tracking for grabbing a chair about 2.5 m away, detecting real furniture and gaps, how the curtain and labels read on the additive display over time, and comfort with the narrow field of view.
