# An orthographic Top view while a drawing tool is on (TASKS.csv #4262)

**Status:** design note, no code. Sized by side 5 on 2026-11-30, at Main's request.

## Why

The perspective-picking family (#3838, #3839, #4171, #4173, #4236) shares one cause. In a perspective view, a click lands where the ray meets
something at its own depth. So a point drawn "on the map" moves with the camera's height and tilt. #4236's shared no-terrain ground removed
the reported 87 m miss. But a perspective ray still meets a raised object (a hole label, a collar marker, a terrain bump) before the ground
under the cursor. In an orthographic Top view every ray is vertical: the point under the cursor is the point at that easting and northing.

## What it touches (measured on master 4890c67ac)

- **The camera.** The live camera is one `THREE.PerspectiveCamera`, driven by `camState` (theta, phi, radius, target). `cameraRef.current` is
  read in 30 places in `ViewerModule.jsx` and in 9 files under `modules/viewer`, `lib/viewer` and `components`.
- **Already orthographic-aware, nothing to do:**
  - `metresPerPixel` (lib/viewer/symbolScale.js)
  - `fitScreenLabels` (lib/viewer/textSprite.js)
  - the collar-marker and tube shaders' pixel floors (#3855)
  - `lodDrape` (lib/viewer/lodDrape.js)
  - `interpretSnap` (lib/viewer/interpretSnap.js)
  - `raycaster.setFromCamera`
  - The Layout capture already builds a top-down `OrthographicCamera` from `camState` (`doCaptureViewportRender`, #69 / #981). That frustum
    code can be shared rather than written again.
- **Perspective-only today, to adapt:**
  - `wheelZoom` and the keyboard zoom change `camState.radius`. With an orthographic camera the visible height follows
    `halfH = radius * tan(fov / 2)`, so radius can stay the one zoom state and the frustum is derived from it each frame. Switching back
    then keeps the framing exactly.
  - The orbit drag must not tilt out of Top while a drawing tool holds the view. Panning keeps working.
  - The label declutter caches on `camera.matrixWorldInverse` and `camera.zoom`. Both cameras would need the same key, or the cache
    resets on every switch (harmless).
  - The compass and axis gizmo read the live camera's quaternion. Top is the same for both cameras.
  - The section-window overview and `pickGround` take the camera they are given. They need the active one passed, not `cameraRef.current`.

## Proposal

1. Add `activeCamera()` in ViewerModule. It returns an `OrthographicCamera` kept in step with `camState` (position straight above
   `target`, up = the Top view's screen up, frustum from `radius` and `fov`) while a drawing tool is on and the view is at Top. At any other
   time it returns the perspective camera.
2. Render, raycast and capture with `activeCamera()`. Replace the 30 reads of `cameraRef.current` that are about the projection, not
   about where the camera sits.
3. A drawing tool that starts in an oblique view offers "Draw on a flat map view (Top)" and does not force it. The view goes back to
   perspective when the tool closes.
4. Tests: one per adapted reader (zoom keeps the same metres per pixel across the switch; a click at a pixel gives the same E/N whatever
   the radius; labels keep their size), plus a live check of #3838's and #4236's steps.

## Also here: labels cut by the 3D slice (#4227 (5), left over)

The 3D slice is applied as the renderer's global clipping planes (`renderer.clippingPlanes = slicePlanesRef.current`). three.js has no way
to spare one material from global planes, so a label sprite whose quad crosses a slice plane is cut in half. The fix belongs to the same
render-loop work:

- Put the label groups on their own layer.
- Draw them in a second pass with no clipping planes. Hide the labels whose anchor lies outside the slab first, which the clipping used to
  do for them.
- Give the Layout capture the same two passes.

Picking that relies on hitting a label sprite would need the label layer enabled on the raycaster.

## Size

About 2 days and Medium risk. The reads of `cameraRef.current` are spread across the viewer, and three of the five family rows were
regressions from that same area. It wants its own row and a strong-model session, not a Low slot.
