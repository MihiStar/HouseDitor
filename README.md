# HouseDitor

A house editor for the browser: floor plans in 2D, the same house in 3D, and the sloping ground around it. The family house, digitised from pencil drawings, is included only in encrypted form: it opens with a password. Anyone can use the editor without it.

## Start
Online: https://mihistar.github.io/HouseDitor/. On this PC: double-click `Start HouseDitor.cmd`, which opens `http://127.0.0.1:8780/` (only this PC can reach it). The 3D view loads three.js from the internet (jsDelivr).

## Use
- **Levels**: the buttons at the top of the plan. **Views**: 2D, 2D + 3D, or 3D.
- **Edit in 2D**: click to select, drag to move. Round handles change the length of a wall. Floor slabs, floor openings, objects and ramps have square handles on every corner and side; edges snap to wall faces (Alt: no snapping).
- **Select several**: drag a box over empty space (only what is completely inside), Ctrl-click to add or take out one element. Drag one of them or use the arrows to move them together. Right-drag pans the plan.
- **Recalculate rooms and areas** (Edit tab, level section, nothing selected): finds every space enclosed by walls on this level (from 0.8 m²). A space without a name gets one, guessed from the objects in it (bath / toilet / basin: Bathroom, or Toilet when small with only a toilet; kitchen counter: Kitchen; bed: Bedroom; sofa or fireplace: Living room; stairs: Stairs; table: Dining room; otherwise Room 1, Room 2…), placed near its middle. Every name gets its measured area as its area (replacing the number from the drawing). Names stay where they are. The message lists new rooms, one space with two names, and names not enclosed by walls (doors do not break a room; a gap between walls does). One Ctrl+Z undoes all of it.
- **Copy attributes** (A, or "Copy attributes to others…" under a selected element): click the one to copy from, then click the others that should be made the same: size, height, sill, type settings, thickness, outer wall, steps, material… Their place stays (wall, position, centre, turn). Only onto the same kind: window to window, door to door, wardrobe to wardrobe, stairs to stairs. Shift-click copies from another one; each click is one undo step; Esc ends. Rooms have nothing to copy.
- **Door, Window and Panorama tools**: clicking an existing door or window selects it (drag to slide it along the wall) instead of adding a new one.
- **Edit several together**: with several selected, the Edit tab shows the fields they share (for example thickness, height and outer wall for walls). A value shows when they all agree, otherwise the box says "different"; whatever you type or tick goes to all of them, in one undo step. With different kinds selected (say 6 walls and 3 wardrobes), "Which ones" picks the group to edit: each kind on its own, or all objects (all kinds) together. "Keep only these" narrows the selection to that group.
- **Copy, cut, paste**: Ctrl+C, Ctrl+X, Ctrl+V (or the buttons in the Edit tab). Doors and windows go with their wall. On the same level the copy is shifted by 50 cm; on another level it lands in the same place.
- **Layers** (2D, bottom left): tick other levels to show them over the one you edit, each with its own opacity. Only the level you edit reacts to clicks.
- **Edit in 3D**: click once to select, then drag. Box selection and the corner, side and turn handles work here too. Tick "Only up to this level" to look inside.
- **3D navigation, like Blender**: middle-drag orbits, Shift+middle-drag pans, Ctrl+middle-drag or the wheel zooms, right-drag pans. Alt+left-drag orbits (for touchpads); one finger orbits on touch. Number keys (numpad or top row): 1 front (street), 3 right, 7 top, Ctrl+1/3/7 the opposite side, 2 4 6 8 turn by 15°, 9 turns around, 5 perspective / orthographic (or the Ortho button), . zooms to the selection, Home shows the whole house.
- **G / R / S**: move, rotate (objects) and scale (floors, objects, ramps) with the mouse. X or Y locks the direction (Z after S: height only), typing a number gives an exact value (cm, degrees, or a factor), click or Enter confirms, Esc or right-click cancels. Alt: no snapping.
- **Units**: every length is shown and typed in centimetres (fields, plan labels, previews, G moves, tables). Areas are in m², volumes in m³, order quantities (boards, railing) in m, and height marks keep the ±0.00 style of the drawings (+1.20).
- **Floating windows**: the ⧉ button next to the panel tabs opens the current panel in a window you can drag by its title and resize from the corner; several can be open and their places are remembered. An Edit window opened with something selected is pinned (📌) to it and keeps showing it while you select other things; click 📌 to unpin (it then follows the selection) or pin again. The Layers buttons (2D and 3D) open their own windows; on the Site tab ⧉ opens "Site data".
- **Site tab** (left of the level tabs, or press L): the whole lot from above, with the ground, every level faded, and the outdoor parts. Tools: Lot boundary (L), Path / driveway, Terrain.
  - **Lot**: draw it corner by corner, or start with "Rectangle around the house (+500 cm)". Area, side lengths and every corner angle are shown. The sides table edits all sides at once: length (cm; its end corner moves along it), the inside angle where the side starts (that side turns, lengths stay, the last side closes the lot; at the first and last corner the side before closes instead), and what stands on it. Click a side number (or a side in the plan) for its height, gates and car gates.
  - **Placement**: corner 1 and the direction of side 1 hold the lot in place. Typing lengths and angles never moves corner 1 or turns side 1: a new length pushes the corners after it along (no other side turns), and only the last side closes the lot. With a side selected, the ✛ handle in the middle moves the whole lot (5 cm steps) and the round handle turns it (1° steps, Alt: free). The Placement section shows corner 1's position (cm) and side 1's direction (0° = to the right in the plan, 90° = towards the street) and lets you type them; "Turn the lot 90°"; "Pin the lot" hides the move / turn handles and locks corner 1.
  - **Adding and removing corners**: in the sides table, ＋ adds a corner in the middle of that side and － removes the corner where the side starts (a lot keeps at least 3). A selected side also has "Add a corner in the middle" and "Remove corner N" buttons; gates move with their part of the side. Paths and drawn outdoor floors have the same ＋ / － table. The Delete key does not remove the lot boundary (use "Remove the lot boundary").
  - **House on this tab**: Outline (default: outer walls only), Faded plans, or Hidden. Drag a square corner to move it, drag the round handle in the middle of a side to add a corner, drop a corner on its neighbour to remove it.
  - **Setback**: the dashed line at the distance you set (3 m to start). House walls, pools and gazebos that cross it are marked red and listed.
  - **Paths and driveways**: any outline, gravel, concrete or pavers, lying on the ground.
  - **The ground grows by itself** to cover the lot plus 600 cm (the slope continues outward). To resize it yourself, click the edge of the green area (or "Edit the ground area", or the ground in 3D) and drag one of its 8 square handles: out continues the slope, in cuts the ground back. Edges move in steps of the height grid (300 cm). The Terrain panel also has Make the ground bigger, Smaller, and Fit to the lot (+600 cm).
- **Roof tab** (next to Site, or click the roof in 3D): the roof from above over the faded walls of the top level, with sizes, pitch and heights. Square handles resize it (the overhang stays, edges snap to the walls), ✛ moves it, the round handle shifts the ridge off the middle. In 3D, cones set the ridge and eaves height. Shapes: gable, hip, single slope (choose the high side), flat. The panel also shows the roof surface in m².
- **Roof cutouts**: Cut (C) on the Roof tab draws one of any shape, in 2D or straight on the roof in 3D; Roof window (K) places a glazed one with one click. "Filled with" switches between open and a roof window. They move, resize and get extra corners like floor slabs.
- **Draw floor** (B): a floor slab of any shape, corner by corner. Lines run level, upright or at 45° (Shift: any angle) and snap to walls (ends and faces) and to the corners of other slabs. Type a length in cm and press Enter for an exact side. Click the first corner, double-click or press Enter to finish. Typed lengths and 45° also work for the outdoor floor, lot and path tools.
- **Change a shape**: a slab, floor opening or roof cutout has square handles on its corners and round ones in the middle of its sides (drag = new corner), and a table of side lengths with ＋ / －. A plain rectangle gets these with "Change its shape (add corners)".
- **Cut** (C) on a level: draw a closed shape to cut it out of the floor slabs, or click on one side and double-click on the other to split along that line. A line right across a slab or drawn outdoor floor splits the floor only; a line that crosses no floor completely splits the walls it crosses (doors and windows go with their part; it does not cut through one).
- **Outdoor floor** (O): click corner by corner to draw a terrace, deck or paving of any outline (Shift: any angle); click the first corner, double-click or press Enter to finish, Backspace takes a corner back. Wooden boards (on posts where the ground is lower), stone tiles, concrete or grass pavers (on a solid base down to the ground), optional railing. Drag a corner to move it. The area (m²) is written in the middle and the length along every side (zoom in to see the lengths); decks show their area too.
- **Quantities**: House tab > "Terrace, pool and garden": every outdoor floor, deck and pool with its area and height (click a row to select it), totals per surface with posts and railing, and an estimate of what to order (boards, joists, tiles, concrete, pavers, base fill, posts, railing) with a waste percentage you can set. A rough estimate, not a quote.
- **Panorama** (P): press on a wall and drag along it to make floor-to-ceiling glass; a click glazes the whole wall (between the walls at its ends). Windows in that part are replaced, doors become terrace doors.
- **Terrace door**: a door placed on a panorama window becomes a terrace door, sliding by default; choose Sliding or Swinging in the Edit tab.
- **Outdoor…** (toolbar list): terrace / deck (wood or stone, railing, steps down on any side, posts to the ground), pool (sunk into the ground, or raised), gazebo / pergola (slats or a solid roof), outdoor kitchen, lounge sofa, sun lounger, dining set, umbrella, fire pit. They belong to the level you draw them on. By themselves they sit on what is below: a deck on the sloping ground or a floor slab, furniture on a deck; untick "Sits on … by itself" to type a height from ±0.00. Handles, turning, G / R / S, copy and paste work as for objects.
- **Object height**: every object has its own height (Edit tab). In 3D, drag the cone on top of the selected object up or down (5 cm steps, Alt: 1 cm), or press S then Z to scale only the height.
- **Turning objects**: drag the round handle (15° steps, Alt: any angle), type an angle in the Edit tab, or use R.
- **Roof covering and cladding** (Roof tab): red tiles or dark slate; the covering can go on down around the top floor to a height you type, open at windows and doors. The cutaway view hides the cladding.
- **Layers in 3D**: hide or see through any level, the roof and the ground. See-through parts cannot be clicked. "Walls between the top level and the roof" has its own tick: without it the top level's walls end at its room height, so with the roof hidden you look straight into the rooms.
- **Cut away front walls** (3D, or the X key): like in the Sims, for every room the wall between it and the camera is built only 80 cm high, so you can look inside. Back walls stay. The cut walls change as you turn the view; from straight above nothing is cut.
- **Terrain**: pick the Terrain tool on the Site tab (or press T anywhere) and drag the orange points, or set an even slope in the House tab. Drag a box over several points (in 2D, or across the ground in 3D) or Ctrl-click them; drag one and they all go up or down together (the arrow keys too). The panel then has their lowest and highest point, one height for all, Raise or lower all by, and Level them at the average.
- **To check**: everything that is an estimate. It is amber in the plan.
- **My houses**: presets, stored in this browser only. Overwrite puts the open house in place of a saved one; saving under a name that is already used offers Overwrite or Save as new. The family house is listed there with an Unlock button.
- **Light / dark**: the ☾ / ☀ button at the top right, next to the language. Until it is used, the app follows the computer's setting; then the choice is remembered in this browser.
- **Language**: EN / HU at the top right (English or Hungarian). The choice is remembered in this browser; the first time, a Hungarian browser starts in Hungarian. Switching saves the house and reloads the page. Everything on screen is translated (buttons, panels, hints, messages, tooltips); names from the house (rooms, levels, the house) and the notes on estimates stay as written. New room names (Recalculate, Room name tool) and new levels are named in the chosen language. Translations are in `js/i18n.js`.
- **Share**: a code (`HDH1.…`) or a file that contains the whole house. The other person opens it, edits their own copy, and sends a new code back. A shared code or link contains the house unencrypted, so send it only to people who may see the plans.
- **QR code** (to carry a house to another device with a phone): Share > "QR code" encrypts the house in the browser with a new random key (AES-GCM) and uploads only the scrambled text to dpaste.com, which deletes it after 1 day. The QR code holds a short link (about 80 characters) with the key after the #, which browsers never send to a server, so dpaste.com cannot read the house. A phone's normal camera opens the link and the house straight away; on a PC, Share > "Scan QR code" (camera or "Take a photo") does the same. Anyone who has the QR code or link can open the house during that day. After a day: share again. dpaste.com allows only a few uploads per minute.
- **Without internet upload**: if the upload fails, "Show N QR codes instead" splits the code into several numbered QR codes (no upload). "Scan QR code" collects them in any order and shows how many there are and which are still missing; the QR maker and reader (qrcode-generator, jsQR) load from jsDelivr when first used.
- Keys: V, W, D, N, P (panorama), M (room name), B (draw floor), C (cut), F and T pick tools, K places a roof window on the Roof tab; G, R, S move, rotate, scale; arrows move 5 cm; Delete; Ctrl+Z and Ctrl+Y; Ctrl+C, Ctrl+X, Ctrl+V; X cuts away front walls; Esc. While drawing, Shift allows any angle and Alt turns snapping off.

## Files
| File | Role |
|---|---|
| `js/core.js` | State, undo, module registry, geometry, room areas, share code, storage. `HD.normalise()` checks everything that is loaded |
| `js/shapes.js` | Outlines with any number of corners: cutting, joining and splitting them |
| `js/i18n.js` | Hungarian dictionary and the on-screen translation (English is written in the code) |
| `js/modules/*.js` | One file per feature: structure, rooms, objects, outdoor, roof, terrain, site (lot, fences, paths) |
| `js/presets/family-house.locked.js` | The digitised house, encrypted (AES-GCM, key from the password with PBKDF2) |
| `tools/lock-house.cjs` | Makes the encrypted file from `private/family-house.js` with the password in `.env` |
| `js/plan2d.js`, `js/view3d.js` | The two views. They only draw what the modules give them |
| `js/tools.js` | Editing tools, shared by both views |
| `js/ui.js` | Toolbar, side panel, library, sharing |
| `tests/` | Run with `node --test tests/core.test.cjs` |

## Kept out of git
`.env` (the password), `private/` (the readable house and the tests that contain its measurements) and `WORKLOG.md` are listed in `.gitignore` and stay on this PC only. After changing `private/family-house.js`, run `node tools/lock-house.cjs`, then `node --test tests/core.test.cjs private/house.test.cjs`. Changes made in the app are saved in the browser, not in these files.

## Data model
Whole millimetres. x goes right, y goes from the back wall to the street, z is the height from the ±0.00 mark.

`house = { name, levels: [{ z, h, slab, walls, openings, rooms, items, zones }], roof, terrain }`

`est: true` marks an estimate and `note` says why.

## Add a module
Create `js/modules/name.js`, add it to `index.html` before `plan2d.js`, and call:

```js
HD.register({
  id: 'name', title: 'Shown in the House tab',
  types: ['thing'],            // element types this module owns
  normalise(house, source) {}, // check and copy its data from a loaded house
  draw2d(ctx) {},              // push SVG strings to ctx.bottom / ctx.out / ctx.top
  build3d(ctx) {},             // const g = ctx.solid(); g.box(...); ctx.add(g, 'plaster', ref)
  fields(ref, element, form) {}, // form.num / text / select / check / button
  groupFields(refs, form) {},     // optional: extra fields when several of its elements are selected
  find(ref) {}, remove(ref) {},  // only for data stored outside the levels
  global: true,                // set when it belongs to the whole house, not to one level
});
```

## Updating the website
After changing files, raise the `?v=` number on the script and style links in `index.html`, so browsers load the new files instead of old cached ones.
