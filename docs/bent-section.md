# Section along a bent line (TASKS.csv #3678): design note

User-sourced. No code yet: this starts after the next release.

## Shape
A section gets `vertices` (3 or more plan points); `ax..by` stay the two ends. The window draws it unrolled: distance is the length along
the legs. Each bend is a dashed vertical line with the next leg's azimuth, so nobody reads across it without knowing. The line is made by
clicking points on the plan (through chosen holes later, if asked for). An older GeoStrix must not list such a section (it would draw the
straight chord between the ends without saying so): keep bent sections apart from the old list.

## Which side at a bend
Every point (trace, interval, pick) belongs to its nearest leg; a tie goes to the earlier one. "In the buffer" means within that distance of
the polyline, so nothing is missed or drawn twice.
- Outside the bend, the wedge of ground nearest the corner lands on the bend line; the hover says the offset.
- Inside the bend, a trace crossing to the next leg jumps along the section by 2 × offset × tan(turn / 2). The trace is broken there, never
  joined by a false line.

## Models, ground, rasters, voxels
Sampled along the line, so exact and continuous. Model grid nodes are built along the legs (`sectionGrid` takes a path instead of A and B;
to confirm first: the solve accepts any node list). A voxel cell takes its own leg's direction for its width.

## Drawing, contacts and picks near a bend
- A point drawn at (distance, elevation) is one world point on the line. The saved point carries world x, y, z and its distance, as now; it
  carries no azimuth, and modelling reads the points only. The leg is found from the distance; a point exactly on a bend belongs to the
  earlier leg.
- A drawn segment that spans a bend gets a point at the bend (marked as such), made when the line is finished or a point is moved and remade
  on each edit. Without it the segment would cut the corner in 3D. What is on screen is what is saved.
- Undo and "Save contacts" are unchanged: same message, same history step.
- A structure pick keeps its own dip and azimuth; its apparent dip uses its own leg's azimuth.
- Closed outlines stay within one leg (the DXF bodies assume a plane).

## Off on a bent line, first release
Plan a hole (aiming), the move steps and series, the Length box, georeferenced section images, dragging on the overview. The single azimuth
and "looking N" become per leg.

## Projects in feet
The #5362 rule: nothing is solved. `sectionPath` takes plan points and gives distances in the plan's own unit only; the window converts with
`section.unitM`, as for a straight section.

## Sharp turns and short legs
A curved road digitised with many short legs is a normal case, so a short leg alone is not a fault. Proposal:
- Refuse a turn over 90°: the line doubles back and one piece of ground sits at two far-apart distances. "Split it into two sections."
- Warn when the bends at a leg's two ends use it up, that is, the leg is shorter than buffer × (tan(turn1 / 2) + tan(turn2 / 2)) for turns to
  the same side: most of its ground then lands on a bend. "Legs too short for this buffer."

## Numbers and DXF
- #5356 numbers follow the traces; each piece of a broken trace is its own run, and the other-hole-in-the-way rule is unchanged.
- #5357 flat DXF needs no change (distance, elevation). DXF 3D maps distance to its leg and adds points at bends to anything spanning one;
  that mapping stays in one function of `sectionDxf.js`.

## Files
New `lib/sectionPath.js` (distance and plan, nearest leg, split at bends). Then `sectionCorridor`, `sectionHoles`, `sectionReadout`,
`viewer/sectionPayload`, `SectionWindow`, `sectionStructures`, `sectionGround`, `sectionMaps`, `sectionMapsBuild`, `sectionScatter`,
`sectionOverview`, `modelSection` with `modellingRuns`, `projectReproject` (vertices too). Every reader of `ax..by` must use the path or say it
uses the ends: `explicitDxf`, `atlas`, `projectKmz`, `projectFields` (`relinkPoints`), `sectionDigitise` (`onSectionPlane`), `mcpTools`, the lines in the 3D
view and Maps.

## Slices
1. View. 2. Drawing and the model grid. 3. Exports.

## Slice 1 test, by number
Line: A (0, 0), bend V (100, 0), B (186.603, 50): a 30° turn to the left. Buffer 25.

Plane z = 100 − 0.2 x:

| distance | 0 | 50 | 100 | 150 | 200 |
|---|---|---|---|---|---|
| elevation | 100 | 90 | 80 | 71.340 | 62.679 |

Apparent dip: 11.31° on leg 1, 9.83° on leg 2.

Hole: collar (80, 10, 100), azimuth 090, dip −45. With h the horizontal run (h = depth × 0.707107): x = 80 + h, y = 10, z = 100 − h.

| point | depth | leg | distance | elevation | offset (+ left) |
|---|---|---|---|---|---|
| collar | 0 | 1 | 80 | 100 | +10 |
| break, leg 1 side | 24.495 | 1 | 97.321 | 82.679 | +10 |
| break, leg 2 side | 24.495 | 2 | 102.679 | 82.679 | +10 |
| crosses the plane | 28.284 | 2 | 105 | 80 | +8.660 |
| h = 40 | 56.569 | 2 | 122.321 | 60 | −1.340 |

The jump is 5.359 = 2 × 10 × tan 15°. At distance 105 the plane's line on the section is at 79.134: the hole's mark sits 0.866 above it
because the hole is 8.66 off the line. That difference is projection, not an error.
