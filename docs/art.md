# Idlin: the art bible

This is the standard every `look` change is drawn to and signed off against.
The art director owns it ([AGENTS.md](../AGENTS.md), section 2) and changes it
by pull request like any other doc.

It is written for the game Idlin is becoming: a machine city that walks the
world on legs, stops at generated landings, and sends its citizens out to
farm and fight before a horde arrives (#331). A citizen is a chatter's
character and carries the chatter's username. Most of what is on screen today
was drawn before this page existed and does not meet it. Section 13 says what
does and what does not.

Sizes are in frame pixels at 1920 by 1080. The viewer watches the stream on a
desktop at that size, and everything here is drawn and lettered to be seen
there. Every check on this page is made on the 1920 frame. A smaller window
shows the same frame scaled down, and nothing is sized for one.

## 1. The look

Idlin is one engraved plate from an expedition's account of a walking city,
tinted by hand and still being drawn. The paper is cream. Everything on it is
laid with one pen in sepia ink, then tinted with a few thin washes that meet
their outlines. The city is the largest and darkest drawing on the plate.
The citizens are the only things on it filled with strong colour. A
monster is grey and black, and from the moment it has seen a citizen it is
ringed in a red that nothing else on the plate uses. When one dies the ink it
was drawn with spills on the ground and stays there. What is lettered on the
plate is plain: usernames, numbers, item names and a few labels, in the same
ink (section 11).

A landing is a hand-drawn adventure map seen from a little above. The ground
is in plan. The city stands in the middle of it on splayed legs with its deck
open to the viewer. Citizens are out in every direction and there is a pack
round every place worth walking to. Late in the landing the horde's black
comes in from the rim and piles up against the city's shield (sections 3, 4
and 7).

A landing is drawn at two scales. The country (the ground, woods, ridges,
water and paths) is drawn at the tile's scale, and so is the city.
Citizens, monsters, the places they fight over and the trees and rocks
standing on the country are pieces set on that map at the figure's scale.
A citizen out on a landing is 40 px at every
size of landing (section 5). Growth is read from the country: as the city
and its landings grow, the frame holds more of it and the city is smaller
against it (section 7).

Where it comes from, in spirit. None of these is to be copied.

- Engraved atlas and natural-history plates of the seventeenth and eighteenth
  centuries: ground in plan with towns and trees standing in elevation, and
  shade built from hatching.
- The map at the front of an adventure book: places a reader can point at and
  wants to go and see.
- Moebius: a clean contour that carries the form, a small number of flat
  colours, and large quiet areas that make the busy ones read.
- Tove Jansson's ink drawings: night as solid black masses with a little light
  cut out of them, and small figures that are clear at any size.
- The castle in "Howl's Moving Castle": a city as a heap of rooms and chimneys
  that sways when it walks.
- Brush calligraphy: a blow as one stroke that starts wet and ends dry.

## 2. The pen

A drawing on the plate is made one of two ways, and both go through the same
drawing calls, so a figure never looks pasted onto the map.

- **Computed** with the pen, from the world's data each time it is drawn:
  the country (washes, the river, paths, hachures, the rim), the paper, the
  city and its legs, effects and lettering ornaments. These are generated
  for each landing or are machinery.
- **Composed** once on a model sheet, looked at and stored: citizens, every
  monster, dens, chests, shrines, wrecks, piles, seams, and the trees and
  rocks that stand on the country (Composed drawings, below).

A shape stroked with a plain canvas `stroke()` at constant width is roughed
in, whatever else is right about it. A composed drawing under 60 px is the
one place a line is laid at a constant width, and it is laid by the sheet
renderer, not by `stroke()`.

### Weights

Five weights, and nothing in between.

| Weight  | Width   | Used for                                                             |
| ------- | ------- | -------------------------------------------------------------------- |
| Heavy   | 5 px    | the city's hull and legs, a boss's contour, the horde's leading edge |
| Contour | 3 px    | the outer silhouette of anything that acts or stands up              |
| Body    | 2 px    | the contour of a composed drawing under 60 px                        |
| Form    | 1.5 px  | structure inside a silhouette: folds, planks, joints, a face         |
| Hair    | 0.75 px | hatching and texture, which read as tone                             |

- Anything a viewer must see at a glance is a contour, a heavy line or a
  filled shape. Form and hair lines may only add to a drawing that already
  reads without them.
- Line width is set in screen pixels. It does not scale with the camera. When
  the view zooms out, drawings get smaller and their lines stay the same
  weight, so detail has to be dropped (section 5), never thinned. The one
  exception is a composed drawing's contour, which goes by the drawing's
  size: 2 px under 60 px, 3 px from 100 px, and a width between those two
  weights between those two sizes (Composed drawings, below). No other
  line is drawn between two weights.
- Nothing on a body under 60 px is thinner than 2 px. A form line on a
  composed drawing is 2 px wide under 100 px.
- Bigger and more dangerous things get heavier lines. Nothing friendly is
  drawn heavier than the city.
- One line an edge. Nothing is stroked twice to make it look drawn.

### How a stroke is laid

- The pen lays strokes as filled ribbons. An open mark at least 24 px long
  tapers over its final 15% where it leaves a fold, grass blade or ridge.
  Load-bearing contours keep at least 80% of their nominal width. Closed
  contours, joints and strokes under 24 px start at full weight.
- Mechanical edges, frame rules, text slips and shared joints have zero
  wander. An organic contour over 60 px long may wander by up to 0.2 of
  its line width, capped at 0.6 px, with at least 24 px between changes
  of direction. The seed stays fixed while the geometry holds. A sheet
  body under 60 px tall keeps its flat 2 px contour.
- Close a filled silhouette exactly and ink a shared edge once. An open
  line may end early or run out by up to 1 px where the material frays.
- Curves are drawn as curves. No run of straight segments where a bank, a
  back or a blade should bend, and nothing that follows the tile grid in
  steps.

The city uses registered pen strokes. Its rails and seams meet their
joints at full width, and its closed curves share their points with the
wash. The paper frame uses straight rules.

### Fills

Three, and no others.

- **Wash.** A flat, transparent tint with a hard dried edge. Lay it on
  its own points, with 0 px displacement on figures and kit at every size
  and on the city. Keep shade as a separate flat shape. A large lit plane
  may carry one drawn highlight up to 1 px wide that ends before the
  corner. A broad terrain wash may carry a darker pooled edge up to 1 px
  wide along its low bank. No radial gradients or soft airbrushed edges.
- **Spot black.** Solid ink: the shade side of the city, the mass of a wood at
  night, a boss's mane, the horde. It is what gives a frame its darkest values,
  so it is spent on purpose (section 3).
- **Paper.** Left blank. Faces, highlights, the lit side of things, open
  ground.

### Hatching and texture

- Shade hatch falls from upper right to lower left at about 60 degrees
  before it bends with the form. By day the light comes from
  the upper left, so shade sits on the lower right of everything. At night
  shade sits on the side away from the city's lantern.
- Three tones only: open (strokes 6 px apart), close (3 px), and crossed (a
  second set at right angles). Crossed sets show a true underside or a
  monster's rank.
- Hatch where shade turns a plane. The strokes bend with a trunk or hull
  and stop where a machine changes plane. A broad flat panel carries its
  wash alone. A body under 60 px has flat shade and zero hatch.
- Day terrain has zero tone hatch. Ridge hachures show the fall of the
  ground (section 8). The only hatched cast shadow on the ground is under
  the near hull (section 4). No dot screen anywhere on the plate.
- The red-brown hatch (`#9c3b22`) means "a blow lands here" and nothing else.
- Paper grain is made of fibres and blotches at least 6 px across, with
  blank fields between them. Use half the pale-fibre contrast and half as
  many conspicuous foxing spots as in the #674 audit frames. At full size
  paper marks disappear before route marks.
- Ground marks come in clumps with bare paper between them, at most 45%
  ink. Secondary grass is 25–35% ink. Put grass at banks, ridge feet and
  disturbed sites, with the quiet stretches of section 4 between them.
  Keep orange flecks off ordinary ground so loot keeps its colour read.

### Composed drawings

A body is not computed from pose numbers. A rig of strokes at 40 px reads as
a stick figure however many parts it has. Each kind of body or place has a
model sheet: its drawings, composed once, rendered large, looked at,
corrected and stored in the repo as vector path data.

- **The sheet.** Each drawing is path data in a box 240 units tall (one unit
  is one pixel at the sheet's 240 px), with its feet at the origin, facing
  right. It is a short list of shapes, closed but for a `form` line, and
  each shape has a role:
  - `fill`: a colour slot, such as a citizen's cloak or a monster's grey;
  - `spot`: solid ink;
  - `eye`: ink, and the monsters' red once the monster is alert;
  - `form`: an open line inside the silhouette;
  - `shadow`: the one flat shadow on the ground at its feet (section 4). It
    is no wider than the body and has no contour, it falls to the lower
    right whichever way the body faces, and it is left out of the drawing
    in black;
  - `bridge`: closes a gap for the ring only (section 6).
- **Anchors.** Headgear sits on a `head` anchor and weapons on a `hand`
  anchor, so one headgear or weapon drawing serves every pose.
- **One set of shapes a kind.** Every pose of a kind has the same shapes,
  with the same roles and point counts. A pose is named (`stand`, `coil`,
  `walkContact`), and a drawing on screen is one named drawing from its
  sheet.
- **No images.** The renderer draws a sheet through the same drawing calls
  as the pen, so both renderers draw it and nothing is loaded. Raster
  sprites are not used: three figure sizes, a zooming camera and each
  citizen's own colours would each need their own set.
- **Signed.** A drawing goes on screen once the art director has signed it
  in colour and in black, at 240 px and at landing size (section 13).

How a composed drawing is laid goes by its height on the frame.

- **Under 60 px.** Fills first: every `fill` is grown by a 2 px contour in
  ink before any fill is laid, then the fills are laid exactly on their
  points. That gives one closed contour of one width round the whole
  silhouette. No wobble, overshoot, wash offset or hatching. Shade is a
  second flat shape a step darker, on the lower right. Nothing on the body
  is thinner than 2 px, and no limb is a single stroke.
- **From 100 px.** The contour is 3 px. The pressure and wander limits
  above apply, with a stable seed from the drawing's id and pose name.
  Lay the flat tint and flat shade on their own points. Hatch only where
  the shade turns a plane (sections 5 and 6).
- **Between 60 and 100 px** the contour width and any permitted pressure
  and wander go along the straight line between the two sizes. The wash
  stays at 0 px displacement throughout. Hatching comes in at 100 px as a
  whole part (section 5).
- **Light** comes from the upper left whichever way a body faces. A turn
  mirrors the whole drawing, and its shade stays on the lower right.

The citizen sheet renderer still interpolates the old wash displacement
and leaves a paper sliver on each large part. #672 brings the sheet to the
live viewer with the wash laid on its points.

## 3. Palette

A frame is paper, ink, at most three ground washes and one accent, plus the
citizens' own colours and the monsters' red.

### Standing rules

- **Citizens own saturated fills.** A citizen's two colours are the only fills
  above 45% saturation on the plate, with two exceptions: lamp flame and loot.
  Terrain washes stay under 35%, monster washes under 20%.
- **Monsters own black, and one red.** Rank for rank a monster carries more
  spot black and closer hatching than a citizen. It takes its black as it
  wakes: one at rest is drawn pale (section 6). The red is `#e0142d`. A
  monster that is awake and drawn singly has a ring of it round its whole
  outline, outside its ink contour, and eyes of it. An
  awake swarm has one ring round its shared outline, and each body in it
  keeps its red eyes. An alert one has the eyes and no ring. One at rest
  has neither, so a pack at rest shows its sentinel's eyes and no other
  red (section 6). The ring is 2 px of red with 1 px of paper inside it,
  on a swarm as on a single body (section 6). The red is a line
  and a pair of eyes. It is never a fill, a wash, a halo, a shadow or
  hatching, and nothing else on the plate is drawn in it. A viewer tells the
  sides apart by a coloured figure against a grey one ringed in red, before
  reading any shape. The horde is drawn in its own ink and takes no ring
  (The horde, below).
- **The darkest tenth.** Squint at a 1920 frame in greyscale. The darkest
  shapes should be, in order of area: the city, the horde or the monsters
  that are awake, then lettering. A den's black mouth may be among them. If
  a bar, a border, a river, a route line or a pack at rest is among them,
  the frame is wrong.
- **Contrast.** A contour against the ground under it: at least 7:1. Lettering
  that carries information: at least 4.5:1, and never under 3:1 while a
  palette is changing. A name tag at rest is the one exception: it is set at
  60% ink (section 11) and holds at least 3:1 on every paper, the sky's cast
  included. That is 3.75:1 on the day paper, about 3.4:1 on the fen's and
  4.7:1 on the night paper. A wash never brings ink on it below 7:1.
- **One accent a phase**, used on less than 2% of the frame. A wash or halo
  of the accent counts at its strength: a 35% wash over 1,000 px² counts
  as 350. The shield may take it to 5% during the siege (section 7). The
  monsters' red is not the phase's accent and is not counted in it.
- Water is a ground wash like any other. It is never the most saturated or
  the largest flat colour in a frame, and its banks are at 45% ink.

### The city in transit

Warm wood and lamplight against a cool, pale land going by.

| Role            | Colour    |
| --------------- | --------- |
| paper           | `#f1e6cd` |
| ink             | `#2f2621` |
| timber          | `#c9a36b` |
| canvas and rope | `#e7dcc0` |
| iron and soot   | `#5b5048` |
| brass           | `#d2a24c` |
| oxide strake    | `#a8644a` |
| the land beyond | `#a9b4b0` |
| accent: lamp    | `#f6cf6a` |
| lamp ink        | `#aa8f4e` |

A line in the lamp accent does not hold against paper. So the accent is kept
for fills, and hatching or a ray in the lamp's colour is stroked in lamp
ink, which is the accent mixed 38% toward ink. Lamp ink is about 2.5:1 on
paper, so it is never a contour: an edge in the lamp's colour is drawn in ink.

The land the city walks over is drawn in plan under it, in ink at 40%
strength with the one cool wash. It has no contour weight lines and nothing
on it stands taller than half a tile, so the city always sits in front of it
and nothing going by covers the deck.

### A landing by day

Each biome has a paper tint, three washes and one accent (section 8 lists
them). The city keeps its transit colours wherever it parks, so it is the warm
spot on every map. The sky still lends its colour by the hour (rose at dawn,
amber toward dusk) as a thin cast over the whole plate, at most 25% strong, and
it never lies over spot black.

### Night

Night is drawn in masses. It is not the day drawing with its colours swapped.

| Role                       | Colour    |
| -------------------------- | --------- |
| night paper                | `#1d2742` |
| mass (woods, crags, hulls) | `#111a30` |
| rim and lettering          | `#cfd8ea` |
| lamplight wash             | `#f3d9a0` |
| accent: eyes in the dark   | `#e9c46a` |

- Anything standing is a solid mass a step darker than the night paper, with a
  pale rim only on the side facing the city's lantern. No white outline
  drawings of trees.
- Lamplight is a wash laid in three flat steps with visible edges, like three
  passes of a brush, warm at the centre. Inside the first step the day colours
  show. Draw the source and clip the wash to what it lights. A wall stops
  the wash.
- A halo belongs to a light or a mark with a rule of its own, such as a
  lettering knockout (section 11). Leave intact objects free of cracks.
- The city's lantern is the one large light. A citizen's carried light
  reaches about one tile, enough to show its colours and no more. When many
  stand together their lights join into one shape with one edge.
- Monsters in the dark are a mass and two eyes in the accent colour until they
  come into the light.

### The horde

The horde is the landing's clock. A landing has seven phases (#413 sets
their rules and times), and the plate is a different picture in each.

| Phase                | What the plate shows                                                                                                                                                                                                                  |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Peace             | No black. The map runs to the rule and stops as an unfinished drawing does: in its last two tiles the washes end and the lines trail off into bare paper. Packs are at rest in their pockets.                                         |
| 2. Scouts            | The same map with scouts on it, in ones to threes, coming in from the rim's gaps toward citizens.                                                                                                                                     |
| 3. The front gathers | Black comes in at the gaps and spreads along the rim on every side. It deepens from one tile to six (seven on the second city's landings) as the horde gathers, and its depth is how a viewer tells how near the march is.            |
| 4. The march         | The black moves. It takes the ground with the longest walk to the ramp first, on every side at once, so the pale ground shrinks to one shape round the city. The frame closes with it (section 12).                                   |
| 5. The siege         | The horde meets the city's shield (section 7) and throws itself on it. Citizens fight at its foot. This is the late picture: a lit oblong with the city in it, a wall of light on lamp posts round it, and bodies heaped on the wall. |
| 6. The break         | The shield goes all at once, the heap falls inward and the black takes the ground inside. Citizens run for the ramp from every side with the horde two or three tiles behind them.                                                    |
| 7. Lift-off          | The black reaches the hull. The legs lift out of it and the frame closes on the city (section 12).                                                                                                                                    |

- It is spot black on the ground, a tide of ink. It is never a front that
  crosses the plate from one side: it gathers, marches and piles up on every
  side at once, and until it marches no side shows more than half again as
  much black as another.
- **Scouts** are the horde's, and are drawn in its ink: a lean, long-legged
  body in spot black with paper eyes, running low. A scout is black from the
  moment it appears, which is how it is told from a pack at rest
  (section 6). It leaves a dashed track in ink behind it a citizen's height
  long.
- **It is bodies wherever it is near anything.** Within a citizen and a
  half (60 px) of its edge, and wherever it stands against the shield, the
  horde is drawn as whole bodies in spot black, overlapping, each with a
  paper line along the side that faces the city's lantern. From there to
  four citizens (160 px) back it is a mass with heads and backs in paper
  line and eyes in clusters. Beyond that it is black with eyes. No stretch
  of black more than five citizens (200 px) across has nothing drawn in
  it.
- **Everything in it is black.** A brute or an elite of the horde carries no
  wash paler than the bodies round it. A grey one in the black is read as a
  boulder. Its shape is the paper line along its lantern side at contour
  weight, its eyes and its teeth, and it stands a head or more above the
  mass (section 6). An elite's sail is the only colour in the black.
- Its edge is one curved line at heavy weight, crowded with heads, backs and
  reaching limbs, uneven along its length. For half a citizen to a citizen
  (20 to 40 px) ahead of the edge the ground is hatched in the red-brown of
  a blow about to land. Ahead of that a bruise wash (`#5a2a3a`) lies in two
  flat steps, 12% then 9%, out to about two and a half citizens (100 px).
- Inside the black there are eyes and teeth in paper colour, thick near the
  edge, in unevenly spaced clusters of five to twelve with black between
  them. Space the eyes and teeth unevenly within each cluster. Gather the
  backs in groups with gaps as well. Anything taller than a citizen
  that the black has covered still shows the top of its outline as a paper
  line at form weight, so the map can be read under the ink.
- It is the only large black thing on a daytime plate, which is how a viewer
  reads the time at a glance: none, a rim, a closing shape, a pile against
  the shield. The dial in the corner (section 11) says the same in numbers.
- Lettering that lies over the black is set in paper colour with no halo. A
  name tag there keeps its rule in the cloak colour, and a tag at rest is
  set in paper at 60%.
- Citizens at the shield and running in keep their full colours. From the
  march on the city's lantern is at the accent at full strength.

## 4. Staging and the lean

### Freedom

A landing is a map to explore, with the city in the middle of it. Nothing on
it is staged as two sides facing each other across a line, and no frame has
the city at one end and the enemy at the other.

- **The city stands inside the map.** Its hull is in the middle third of the
  frame both ways, with 25 tiles or more of ground from its planted feet to
  the rule on every side, on every landing (section 7 has the sizes).
- **The ramp comes down on any side.** The generator picks the side. No
  drawing assumes one.
- **Pockets lie on every side** (section 8), each with something to take and
  a pack that holds it.
- **Citizens go out in every direction**, in ones to fours when 15 are awake
  and in groups of up to eight when 150 are. No pocket holds more than a
  third of the citizens who are out. Nobody stands in a rank or a file, and
  no group faces one way in a line.
- **Several fights at once.** With 15 awake, at least four places are being
  fought over or worked at any moment of the expedition, on at least three
  sides of the city. With 150, at least twelve.
- **Blows go every way.** Swings, shots, knockback and thrown ink are drawn
  in the direction the simulation gives them, which is one of eight. A figure
  or a beast faces left or right, toward what it is after. A blow up or down
  the plate is told by its arc, by the lean of the spine and by where the
  target goes.
- **The horde is the clock** (section 3). It closes from the rim on every
  side. It is never the enemy line.
- **The shield is held in the round.** In the siege citizens fight at the
  shield's foot in ones to fives, on at least three sides of the city, with
  three tiles or more between one group and the next. No group stands in a
  row, and the groups never join into a line round the shield. Which side
  of the foot they stand on is the simulation's rule
  ([slice.md](slice.md), section 1).
- **The halves test.** Cut the frame in half through the city, across and
  then down. Each half has citizens, monsters and something to take. If one
  half is ours and the other is theirs, the frame is staged wrong.

### The lean

The map is drawn as a hand-drawn adventure map is: the ground in plan, and
everything on it standing up and tipped back a little, as if seen from the
south and above. There is no projection: no diamond, no vanishing point, no
grid turned on its corner. The ground keeps the frame's 16:9 shape and north
is up.

- **Ground is plan.** A tile is as wide on screen as it is deep. Rivers,
  paths, washes and the black are drawn in plan.
- **Up is 1.4.** Height is drawn at 1.4 times the plan scale: a thing one
  tile high stands 1.4 tile-widths up the plate from its foot. Masts and
  the city's legs get their height from this. Figures, beasts and the other
  composed drawings (section 2: places, trees, rocks) are not stretched to
  it. They are drawn in their own proportions at the sizes sections 5, 6
  and 8 give.
- **Back is 0.8.** A flat shape lying on the ground or on top of something is
  drawn at 0.8 of its depth: a den's rim, a foot plate, a shadow, the ring of
  a telegraph, a firepot's burn, the top of a mound, the city's deck.
- **Wide things show their top.** Anything wider than two tiles shows its top
  face above its front. A den is a mound with grass on top and a mouth in its
  face. A crag has a flat. A chest has a lid. The city has a deck.
- **Shadows fall to the lower right.** Everything that stands throws one
  shadow: a flat, hard-edged wash of `#4a4038` at 24%, about a quarter as
  long as the thing is tall. A crag throws its shadow at 18%, and a wood
  throws none. A place has its one shadow and no stain or soft patch under
  it. The city's is at 28%. Under the near hull only, add open hatch with
  shorter marks fading over the inner third of the shadow. No blur.

The lean is the same for every thing on the plate and does not change with
the camera.

### What comes forward

A landing holds hundreds of monsters, and a viewer has to find the few
places where something is happening. So a landing is drawn in three planes
of value, and a thing changes plane when it wakes.

- **The map sits back.** Ground, terrain, paths, places nobody is at, and
  every monster at rest (section 6). Nothing here is spot black but a den's
  mouth, and a monster's line here is at 45% ink. A place with nobody
  within the alert distance of it (section 6) is drawn with the map: its
  line at 45% ink and its wash at half strength. A den keeps its black
  mouth and its lettering.
- **The city stands.** It is at full strength in every phase.
- **A fight comes forward.** Citizens in their colours, the monsters they
  have woken in full ink, with their black and their red ring, strokes,
  shots, thrown bodies,
  spilt ink and numbers. On a daytime plate before the horde moves, these
  and the city are the only dark things.
- **Every fight has a focus.** A fight is a citizen or a group and what it
  is fighting, within two citizens' height (80 px). At any moment one mark in it is the
  largest, and the eye lands there first. In order: a rare's or a unique's
  pole going up, an elite's telegraph, the fight's largest number, the
  longest stroke. Section 10 has their sizes. A fight where every mark is
  the same size is a blot.
- **The frame has a lead.** One fight in frame carries the frame's largest
  mark: the one number at 48 px, or a unique's pole and slip. Every other
  fight is a size below it.
- **Quiet ground.** At least a third of a landing's ground is quiet, in
  stretches 240 px (six citizens) wide or more. A quiet stretch has no
  mass, place, pack or path in it, and at most one clump of ground marks
  in any 100×100 px square.
- **The check.** Put a peace-phase frame in greyscale and squint at it.
  The dark knots are the city and the fights, and they can be counted. If
  the dark is spread evenly over the map, the frame is wrong.

### Depth and cover

- Things lower on the plate are in front. Everything that stands is sorted
  by its feet. The city's far legs are drawn before its hull and its near
  legs after everything aboard.
- A monster is never drawn over a citizen. Where the two overlap, the
  monster is drawn first, wherever their feet are, and its ring with it.
  So no citizen is redrawn as an outline over a monster.
- Out on a landing a citizen and what it fights stand two tiles apart or
  more ([slice.md](slice.md), 3.1, standing off): 21 to 33 px on the
  slice's landings, so a fight there is two figures with ground between
  them. On the strip at the shield and on the deck in a raid they stand
  side by side, and the rules above keep each citizen in front.
- A citizen is never hidden. Where the hull, a leg, a post or a den's
  mound is drawn over its head, or over more than a third of its figure, the
  citizen is drawn again on top as an outline at contour weight in its
  cloak colour, with its cape and its head in paper and its crest in its own
  colour. Trees and rocks are drawn with the ground, before any body, so
  they never cover one (section 8). A monster is not drawn again over
  what covers it. Its ring is part of its body: it lies over what the body
  lies over and is covered with it.
- A swarm is one drawing. Where a citizen stands among it, all of it is
  drawn behind that citizen.
- In a press of the horde no body is drawn over a citizen's head, or over
  more than a third of its figure. A citizen fighting at the shield has
  a quarter of a citizen's height of open ground on the side toward the
  viewer.
- The shield's wall is sorted behind everything that stands (section 7).
- A figure may cover up to a third of its neighbour. At 1920 no citizen's
  head or headgear is covered by another citizen, except heads aboard on the
  wide frame (section 5): two 9 px heads to a tile of 10.5 to 16.5 px
  overlap, the nearer drawn over the farther, and #531's still of 150
  aboard is where that is judged.
- A thing in the air is drawn above its shadow, and the gap between the two
  is its height.

## 5. Figures

A citizen is an armed fighter in its chatter's colours. It stands upright with its weapon up. What it wears is what it has earned: its helm is its level, its armour is its coat and its weapon is the one it holds ([slice.md](slice.md), 3.1). A look pass checks a citizen against this paragraph first, from the seat of a viewer who owns one, and against the measurements below second. A citizen that meets every measurement and still reads as a toy, a child or an old man has failed.

A citizen is drawn from its model sheet (section 2) at every size, with more of it shown the larger it is.

### Construction

- 4.5 heads tall, from the feet to the top of the head. On the sheet the head is 53 units of the 240, the shoulders are at 180 and the crotch is at 110. A helm stands about 7 units over the 240 and the crest above that. At 40 px the head is 9 px.
- The head is no wider than it is tall. A helm, crest aside, is at most 1.15 times as wide as it is tall.
- Shoulder joint to shoulder joint is 1.6 head widths with no coat, 1.7 in the jack, 1.8 in mail and 2 in plate. The tunic or surcoat is as broad as the joints at the shoulder and narrows to the waist.
- Standing ready it is upright: knees bent 15 degrees at most, chest over the hips, feet a head apart with the lead foot toward what it faces, and daylight between the legs from the hem down. It tips 10 degrees into a walk and 20 into a run, coils back before a blow and is thrown forward after it.
- At every step 30% of the height or more shows as leg under the hem, up the lead leg on the black. The surcoat opens at the front from the belt, so the lead leg shows to mid-thigh with its greave and tasset. The cape hangs behind the rear leg and never fills the space between the legs.
- Two arms and two legs, each a filled shape 3 px wide or more at 40 px. A limb tapers by a quarter from joint to joint and breaks at the elbow or the knee. A hand is a fist or a gauntlet closed round what it holds. A boot has a toe, a heel and a cuff. No limb is a single stroke or a tube of one width.
- The face is paper with an ink eye no taller than a sixth of the face, and its profile has a nose and a chin at every size. On a bare head the eye is drawn from 40 px. A helm is open at the face, and its opening is a paper shape 3 px wide or more at 40 px. No helm is closed, and no face is a dark shape with eyes in it. Nothing on a citizen reads as old: no beard, no bald head, no stoop.
- **The head is the level.** Under 15: a bare head with hair and a bandana knotted at the back. From 15 to 44: an iron helm with a lip standing out over the brow, a neck guard that flares at the nape and a cheek guard down to the jaw, and a crest half a head tall. From 45: the same helm trimmed in brass, with a crest a head tall. Nothing hangs down the helm's back but crest 2's own tail, so no helm reads as a bonnet. The crest is one of four shapes by id: 0 a comb fore and aft standing off the helm on a short post, 1 a comb across seen edge on (a narrow upright brush, the tallest), 2 a horsehair tail swept back and down past the neck guard, and 3 a pair of feathers. Each can be told from the others in black at 40 px. Headgear sits on the `head` anchor and leans with it.
- **The body is the coat.** With no coat: a tunic, a belt, wrapped forearms and soft boots, with a cape to the hip. A coat under item level 20: a padded jack, one leather shoulder and bracers, with a cape to the knee. From 20 to 44: mail under a surcoat open at the front, steel shoulders and greaves, with a cape to mid-shin. From 45: plate shoulders two head widths across, gauntlets, brass vambraces, tassets and greaves under the surcoat, with a cape to the ankle. Sleeves and hose are the first colour a step and two steps darker. The shoulder plate sits below the chin. The cape hangs from the shoulders behind the body, clear of the far arm, and its hem trails behind the body's movement.
- **The weapon is the base.** Each family's three bases are three drawings. Blade: 1.5, 2 and 2.5 heads long, with a buckler, a round shield and a tall shield on the other arm. Maul: a wooden head as big as the citizen's bound in iron straps, then a third bigger in dark wood with iron faces, then banded in brass and spiked. Spear: 1.3 times the citizen's height, then 1.5 with a pennon, then a winged head. Bow: 2, 2.5 and 3.2 heads long. The third base has brass fittings.
- **A weapon in the hand is up.** Its point or head is above the hand that holds it, standing, walking and aboard. Ready, the blade is point up and forward with its hilt at the chest, over the shield held low and forward on the far arm, so that in black the blade and the shield are two shapes. The maul is at port across the chest with its head forward of the lead shoulder. The spear is upright, its butt on the ground standing and 4 px off it at 40 px walking or limping, and is levelled only for a blow. The bow is upright in the lead hand with an arrow nocked and a quiver over the shoulder. A weapon is clear of the head and the crest by 2 px at 40 px, and no part of it is under the line of the feet. Crewing a station, the blade is in a scabbard at the hip and the others are slung across the back, head up.
- **Colour.** The chatter's first colour fills the cape, the tunic or surcoat, and, darker, the sleeves and hose. The second fills the bandana or crest, the shield's face, the spear's pennon, and a hem band 2 px deep at 40 px along the cape and the tunic or surcoat, so a citizen in a grey or near-black colour still reads as a coloured figure. At 40 px the two together, with their shades, fill at least 40% of the figure at every step, and grey metal (steel and iron together) at most 30%. Steel is a cool grey under 20% saturation, leather is timber a step darker, and brass is the city's (`#d2a24c`). The flat tint and flat shade sit on their own points at every size, including on faces, feet and grips. The cape's shade is a step darker, on its lower right in both facings. From 100 px close hatching turns the shaded folds of the cape and surcoat, and open hatching turns the shaded planes of the helm and mail (section 2).
- **Growth shows in black.** Filled black at 40 px, the hour-1, hour-10 and hour-100 citizens of slice.md section 6 can be told apart, and each fills at least a fifth more than the one before.
- From 96 px a citizen has a brow, a jaw line and a mouth, in three drawings: calm on the idle drawings, the walk and stoop, set on a blow and a shot, and hurt on hit and down. It has a mark, one of four shapes by id (diamond, disc, cross, chevron) in the second colour, on the blade's shield (the buckler included) and on the chest of the surcoat for the other families. Its kit has lines: the blade's fuller, the spear's ridge and the bow's bindings. Plates (the shoulders, tassets, the near greave, and from 60 px the helm's brow band and cheek guard) carry their own line at every size they are drawn.

### Sizes

Height is from the feet to the top of the head or helm. The crest stands
above that.
The size goes by where a citizen is. The landing's size does not change it.
Body and weapon take zero random scale. The weapon grows with its earned
base, and a pose holds the weapon on its hand anchor.

| Size           | Where                                                                                           | Height at 1920                      | What is drawn                                                                                                                                                                                                                                                |
| -------------- | ----------------------------------------------------------------------------------------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Landing (far)  | out on any landing, from the reveal to the march; the widened transit frame with over 40 aboard | 40 px                               | the body, the cape, the headgear with its crest, the coat's shoulders and surcoat as flat shapes, the weapon and the shield, in one 2 px contour. Both arms and both legs are filled shapes. The eye is drawn on a bare head and the face opening on a helm. |
| Siege (mid)    | the frame closed on the shield; the deck when full; the widened frame, 40 aboard or fewer       | 54 to 80 px (59 to 68 in the siege) | adds the surcoat's pattern and the weapon's fittings.                                                                                                                                                                                                        |
| Deck (near)    | the deck in ordinary transit with 40 aboard or fewer                                            | 96 to 120 px                        | adds form lines, the mark, death patches, kit detail, an expression.                                                                                                                                                                                         |
| Aboard, landed | on the deck while the frame holds the whole landing                                             | a head 9 px across                  | a paper head 9 px across with its contour, its eye or face opening, its bandana or helm with the crest in its colour, and a collar 4 px deep in the cape's colour. No body, arms or weapon. It stands where the simulation has it, two to a tile at most.    |

- **A citizen's height comes from the camera** while the frame moves and
  wherever the frame is not holding a whole landing. Between two columns it
  is on the straight line between them, under the first it holds at 40 px,
  and past the last it stays at 120 px.

  | Px a tile       | 17  | 23  | 31  | 47  | 66  | 100 |
  | --------------- | --- | --- | --- | --- | --- | --- |
  | Citizen, px     | 40  | 46  | 58  | 76  | 96  | 120 |
  | The same, tiles | 2.4 | 2.0 | 1.9 | 1.6 | 1.5 | 1.2 |

  On the slice's landings a tile is 10.5 to 16.5 px, so a citizen out on
  one is 40 px and 2.4 to 3.8 tiles tall. It is a figure standing on a
  map, as the lean has it (section 4). In the siege's frame, 32 to 40 px a
  tile, it is 59 to 68 px. The one exception is a full deck in transit:
  with over 40 aboard a citizen is 0.85 of a tile tall, 40 px at least and
  76 px at most.

- A citizen is never under 40 px at 1920. No landing is drawn at under 10
  px a tile, which holds the largest to 184 by 104 tiles.
- When the frame closes for the siege a citizen aboard gains its body, as
  any figure gains parts in a zoom (below).
- At far size a figure is its body, cape, headgear, coat and weapon.
  Pattern, mark and patches are not drawn smaller than the sizes in the
  table; they are left out.
- A viewer finds their own citizen on a landing by its name tag, or by
  calling it when the crowd is too thick for every name (section 11), then
  by cape colour, and by its crest's colour and shape.
- A change of size during a zoom adds or drops whole parts, each on a tick, with no fade: the face, the mark and the kit's lines at 96 px, and the cape's hatching at 100 px. Lines never thin, except the contour going from 3 px to 2 px between 100 and 60 px (section 2).

### Poses

Every state the simulation has gets a pose that reads in silhouette: standing,
walking, running, carrying (the bundle on the back grows with the haul),
gathering by trade, each kind of blow in its three beats (section 9), shooting,
hurt, downed, sitting, sleeping, and crewing a station aboard. A state shown
only by a label, a ring or a number is roughed in.

The citizen's sheet has these drawings, by name (section 9 says which one is
on screen on each tick):

- idle: `stand`, `shift` and `rest`;
- the walk: `walkContact`, `walkDown`, `walkPassing` and `walkUp`, with the
  weapon carried up, as Construction has it for its family. While a citizen walks or runs both legs
  are in full ink below the hem, and they are never thinned. On contact the
  feet are at least 8 px apart at 40 px. The body tips 10 degrees on
  average, rocking between 8 and 12 through the stride;
- the limp: `limpContact` and `limpPassing`, with the shoulder dropped over
  the planted boot and the other boot dragging on its toe. The head and
  the weapon stay up;
- each family's own blow, never another family's arc with its weapon in
  the hand: the blade's forehand `coil`, `contact` and `follow` and its
  backhand `backCoil`, `backContact` and `backFollow`; the maul's
  `maulLift`, `maulTop`, `maulContact` and `maulFollow`, both hands on the
  haft; the spear's `thrustCoil`, `thrustContact` and `thrustFollow`, both
  hands on the shaft; and the bow's `draw` and `loose`. A name from another
  family's blow gives the family's own drawing of the same beat: a maul
  asked for `contact` shows `maulContact`, a bow asked for `coil` shows
  `draw`;
- `guard`, after any blow, the family's carry from a wider stance;
- `hit`, `fall`, `stoop` and `down`, each with the family's own weapon
  where its carry has it: `stoop` is a hurt fighter bent over the wound
  with the weapon still forward, never leant on, and `down` lies on its
  back on the ground with its weapon beside it. At 96 px and up,
  `deckDown` bends one knee, lowers the near arm and turns the cheek down;
- `take`, the pickup, one drawing for every family: bent a little at the
  waist toward the drop with the back straight and the head up, so it does
  not read as `stoop`, the near arm out and down to the drop and the weapon
  low in the far hand, the blade and bow hanging point down and the maul
  and spear trailing up behind (section 10, Loot, rule 7);
- `workPile` bends to lift scrap, `workSeam` swings a pick, and `workChest`
  kneels at the lid. The weapon is stowed while both hands work;
- the head, headgear and collar, for a citizen aboard on the wide frame.

A blow is a lunge. On the drawing it lands on and on the follow-through the
rear leg is straight, the crotch stays at 96 units or higher and the chest
is thrown forward 25 degrees at most, with the head up. The coil leans back
15 degrees or more (section 9). The walk has a real stride: on
`walkContact` the feet are 15 px apart or more at 40 px and both legs are
long, and on `walkPassing` the swing knee is lifted. No drawing has
anything under the line of the feet but its shadow, and every planted foot
reaches the ground: building the sheet fails on a frame whose foot can't.

The haul bundle is a part on the sheet, on the `pack` anchor, drawn none,
part full or full with its pennants (section 10, Loot). Ore breaks its
outline with blue-grey facets like those on the seam. The other states in
the list above get drawings on the sheet as they are added.

### Crowds

- Pick stable poses and lead feet by id. Neighbours facing the same way
  stand in different poses (section 9).
- Draw citizens at their footing in play and sort them by their feet.
  Vary the spacing where their footing allows it. Bodies can overlap by
  up to a third. A resting foot and a held weapon anchor each take 0 px
  of random travel.
- In a crowd at far size every figure keeps its own 2 px contour, whole,
  and the nearer figure is drawn over the farther. The line between two
  capes of one colour is not thinned or left out.

## 6. Monsters

Rank is the first thing a monster's drawing says. The ranks are the
simulation's: fodder, pack, brute, elite, boss.

| Rank   | Height against a citizen | Line             | Tone                                    | Other                                                                            |
| ------ | ------------------------ | ---------------- | --------------------------------------- | -------------------------------------------------------------------------------- |
| Fodder | a half or less           | contour only     | one grey wash                           | drawn as a swarm: overlapping bodies share one outline, with many heads and legs |
| Pack   | about the same           | contour and form | wash and open hatching                  | each drawn singly, from three builds on its sheet that differ in outline         |
| Brute  | one and a half           | contour and form | close hatching, one area of spot black  | at least twice a citizen's width at the shoulder, standing on legs (see below)   |
| Elite  | one and a half to two    | contour and form | crossed hatching, spot black, an accent | one feature no lesser monster of its kind has: a crest, a banner, a broken horn  |
| Boss   | three or more            | heavy contour    | crossed hatching and large spot black   | its level lettered beside it; a solid ground shadow; stands on 2 tiles or more   |

- **One manner at landing size.** Every kind is drawn from its model sheet
  (section 2), and under 100 px tall in one manner: flat greys in one
  closed contour, with spot black on the legs, the mane and the forearm,
  and shade as a second flat shape. The contour's width goes by the body's
  height (section 2): 2 px up to 60 px, which on a landing is fodder, a
  pack monster and a brute, and up to 2.5 px on an elite 80 px tall. The
  hatching in the table is drawn at 100 px and over only.
- An elite is on its kind's sheet. Its crest is a part built on each pose's
  own back, so its foot follows the spine in every pose and it has its own
  line where it meets the back.

- Each kind passes the silhouette test: filled solid black at 12 px tall, it
  can be told from every other kind and from a citizen. A brute and an
  elite can also be told from a den, a crag, a scrap heap and a standing
  stone.
- Monsters are drawn in the same manner as each other and as the citizens:
  side or three-quarter view, facing what they are after. No kind is drawn
  front-on like a mascot.
- Washes are greys and earths. The colour on a monster is the red of its
  ring and eyes (section 3), and one accent on an elite or boss.
- A monster's drawing shows its intent: stalking is low with the head down,
  winding up is a coil away from the target, fleeing is stretched out.
- A wounded monster loses ink, so a nearly dead one is visibly lighter. No
  ring or bar is needed for that. From 100 px its hatching thins and breaks
  as its hitpoints go. Under 100 px it has no hatching, so it loses whole
  parts: its shade shape under two thirds of its hitpoints, and its spot
  black, which is then drawn in its grey, under a third. Its contour and
  its ring do not thin.

### At rest, alert and awake

A monster's ink says how awake it is. This is what lets a map of 600
monsters show where the fights are (section 4).

| State   | When                                                             | Line     | Fill                         | Black                 | Red                                                                                                                    |
| ------- | ---------------------------------------------------------------- | -------- | ---------------------------- | --------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| At rest | no citizen within 15 tiles                                       | 45% ink  | its wash at half strength    | none, and no hatching | none                                                                                                                   |
| Alert   | a citizen within 15 tiles; heads have turned                     | 70% ink  | its wash, with open hatching | none                  | the eyes                                                                                                               |
| Awake   | stalking, fighting, or struck in the last two seconds; the horde | full ink | its rank's wash and hatching | its rank's spot black | the eyes on every body; the ring at full strength round each body drawn singly, and one round a swarm's shared outline |

The distances follow [slice.md](slice.md)'s wake, 9 tiles (section 1):
alert within 15 tiles and stalking within 9.

- The three states are three poses in three inks: lying at rest, head up
  when alert, standing when awake. Each is the same manner of drawing,
  with its contour at the width its height gives it (section 2). There is
  no second, paler manner for a monster at rest. Hatching in the table is
  drawn at 100 px and over only.

- A swarm at rest is one pale shape: one shared outline, one wash, heads as
  dots. It keeps to its post, three tiles across, with its bodies
  overlapped by a third to a half.
- One of every pack at rest is its sentinel, drawn alert, so each pack
  shows one darker head with red eyes.
- **Waking is three drawings.** Rest, alert and awake are the sheet's lying,
  head-up and standing drawings (#551), each in its own ink. A monster's ink
  is one of those three values and never between, and each change is a new
  drawing on a tick (section 9). Its ring is whole from the tick it is
  awake.
- Every monster holds its alert drawing for at least 2 ticks between rest
  and awake, in both directions, the sentinel included. None goes from
  lying to standing, or back, in one drawing.
- A pack wakes in order: the sentinel changes first and the others follow
  one a tick, nearest the quarry first.
- A pack that loses its quarry stays up for at least 20 ticks. Then it
  lies down one every 3 ticks, each through its alert drawing, sentinel
  last, and the sentinel stops at its alert drawing, as it is drawn at
  rest. A pack can gain and lose its quarry several times in ten seconds
  (pack 9 did nine times between ticks 2054 and 2160 on seed 1), and
  without the hold its ring would blink.
- At rest the sentinel turns its head once every 4 to 8 seconds, by its id,
  and nothing else in the pack moves. A swarm's heap is one held drawing,
  and its bodies leave it two a tick as it wakes.
- The ring is its own path on the sheet. The body's shapes and its `bridge`
  shapes are grown in red, then in paper, then the body is laid over them,
  which leaves 2 px of red with 1 px of paper inside it. No wash shows in a
  gap in the body under 6 px. Between a hound's legs, which are spot black,
  a `bridge` fills the gap with paper, so the ring never goes into it. A
  brute's legs are wash, and its `bridge` covers only where they overlap or
  touch, so in a gap between them the red from each side meets and closes
  it. A `bridge` covers a gap under 6 px and nothing else. It stays inside
  the body's shapes and the gap between them, because the paper laid over
  it shows as a pale patch on any wash. It is the one line on a monster that is not ink, and
  it adds to a body whose contour already carries it (section 2). It holds still. It is drawn with its body,
  so a nearer body covers the ring of the one behind it and a citizen
  standing in front covers both. It stays on the hit drawing. In a kill it
  is cut with the contour on the drawing after the hold, and it is gone on
  the drawing where the pieces have fallen (section 10). Nothing red is left on the
  ground. A body lying dead keeps its outline and its
  wash. It has no ring and no red eyes.
- **The ring on a swarm** is grown the same way from the heap's own shapes
  on its sheet: 2 px of red with 1 px of paper inside, round the shared
  outline and following every head and leg of it. It takes in nothing
  that is not the swarm, a citizen standing in it included. A swarm that
  has split into two shapes has two rings.
- A leader is a head taller than its pack and has a notched ridge down its
  back in ink, a part on its kind's sheet. It carries no colour but its
  ring. The red-brown accent is an elite's alone.
- The horde's monsters, scouts included, are awake from the moment they
  appear. They are drawn in the horde's ink (section 3) and take no ring.

### Brutes and places

A brute and a den are both grey shapes a few tiles wide, and a brute drawn
as a slab with a dark cap is read as a den or a standing stone. These keep
them apart.

- **A brute stands on legs.** Ground and its own shadow show under its
  belly, between forelimbs that reach the ground. A den, a crag and a heap
  sit on the ground with nothing under them.
- **It is widest at the shoulder** and narrower at the feet. A mound is
  widest at its foot.
- **It is taller than it is wide**, or as tall. A den is no taller than
  two thirds of its width.
- **Its head is carried forward of its body**, low, with a jaw and two eyes
  that show against the ground. It is never drawn square-on, and its spine
  leans 15 degrees or more.
- **Its black is on top**: the mane and the forearms. It has no round or
  arched black shape inside its outline. An arch of black with eyes in it
  is a den's mouth and nothing else.
- **It has company.** A brute leads a pack or has fodder at its feet, and
  they lie round what it guards. A den has a letter and a level under its
  mouth (section 11), an earth wash and growth on top. A brute has grey
  and nothing lettered.
- **No part of it is a slab.** Its forelimbs are longer than its hind legs
  and it walks on its knuckles. A forelimb bends at the elbow and narrows
  from the shoulder to the wrist by half, with the fist wider again. Its
  underside is not a flat line: the belly is a fifth of its height off the
  ground between the limbs, and what is behind it shows through the gap.
- **It rears to strike.** Winding up, its hind legs stay planted, its spine
  tips back by 50 degrees or more from where it stands, which takes it past
  upright, and both forelimbs come up over its head, bent, with paper
  between them and between each and the head. One limb held straight up
  beside the body is read as a standing stone.
- **Its teeth are a row** of four to six along an open lower jaw, in paper.
  Two tusks standing up from a flat face are read as the corners of a
  block.
- **It is never square.** Standing, one forelimb is off the ground or it is
  turned in mid-stride. In the horde it is drawn in the horde's black
  (section 3).

### An elite's crest

A crest drawn as a row of separate points in red-brown is read as a row of
flames. Flames on this plate are the lamps' and the firepot's.

- **It is one shape:** a sail down the spine to the hips, from the skull
  or, on a kind with a mane, from behind the mane, tallest over the
  shoulder at a quarter of the body's height, and two and a half times as
  long as it is tall or longer.
- Its torn top edge is drawn on the sheet with three to five notches cut
  no deeper than a third of the sail. It is raked back 25 degrees from the
  head. Nothing on it points straight up.
- It is a flat red-brown wash (`#9c3b22`) inside an ink contour, with four
  to six ribs in ink running from the spine to the edge. A rib is 2 px wide
  under 100 px, as a form line on a sheet is (section 2), and form weight
  from there. It has no highlight, and it does not flicker or change shape
  while the elite stands.
- A banner or a broken horn, where a kind has one in its place, is likewise
  one shape and joined to the body's outline.

### Packs and swarms

A landing is full of monsters, and they are in groups.

- **Fodder is a swarm** of 10 to 50, drawn as one crawling shape wider than
  the citizen it is after. It flows round what is in its way and closes as
  one mass.
- **Pack monsters come in packs** of three to six with a leader a head
  taller than the rest. A brute has fodder round its feet. A den's elite has
  its pack at the mouth.
- **Two packs never touch.** A pack at rest keeps within 2 tiles of its
  post, and a citizen's height of open ground, three tiles, lies between
  one pack at rest and the next ([slice.md](slice.md), section 1, Posts).
- **No two bodies of a pack are one drawing at one offset.** Each differs
  from the others in build or pose, and the gaps between them differ. The
  sheet's three builds differ in outline. Rank sets the size, with zero
  random scale and 0 px of random travel at a resting foot. No body of
  pack rank or above overlaps another of its pack by more than a third,
  and no body stands on another. The live viewer draws resting and alert
  hounds, brutes and elites from their sheets. It still uses the legacy
  beasts for movement and combat. Resting pairs can still overlap (#492, #537).
- **Every pocket has its pack** (section 8), and more packs walk the ground
  between pockets. On a landing with everyone out, a viewer sees monsters
  on every side of the city before seeing any single one.
- **A monster looks like a threat.** One that is not fighting is doing
  something a viewer reads as intent: a pack asleep in a heap with one
  awake, a pack pacing its ground or gnawing at a kill, a swarm heaped at
  its post. When a citizen comes within 15 tiles, heads turn to it.
  Within 9 the pack is stalking: low, facing it, closing. No monster
  stands idle facing nothing, and no two of a pack share a pose.

### The raider rig

In transit the raiders come alongside on a machine of their own, and the
frame widens to hold it (section 12). It is the monsters' machine and is
drawn as theirs. The brief on #445 has the drawing in full.

- **It rolls.** It is a train of low wagons on solid wheels behind a
  horned, armoured head. Nothing on it walks, and it has no mast and no
  lamp. Filled black at 12 px tall it is a low bar on discs, with horns
  at one end and a tower standing on it for each line. It cannot be taken
  for the city, or for another city.
- **It is low and narrow.** A bed is under a tile off the ground and
  under four tiles wide, and its wheels stand close against it. So it
  runs about two tiles outside the city's near feet, and that is what
  lets the widened frame stay at 50 px a tile.
- **Grey and black.** Plate and hide take iron and soot (`#5b5048`) at
  40% or under, patched, with seams at form weight. A bed's top and a
  tower's open face, where the crew stand, take it at 25% or under. A near
  side is spot black for its whole depth, with a paper line along the rim.
  Bone, horn and rope are the canvas colour (`#e7dcc0`). It has no timber,
  brass, oxide or flame of its own. The colour on it is the red round its
  crew, a captain's sail (An
  elite's crest, above) and the crates it has taken, which keep the
  city's timber, so a viewer sees on the rig what the city has lost.
- **A tower for each line.** A tower stands on the far side of its
  wagon, the side toward the city, and its head is higher than the city's
  rail. Its face toward the city is hung with hide. Its near face is
  open, with the ladder the boarders climb. The line leaves from its
  head. A wagon carries one tower when there are three lines and two when
  there are more.
- **A line is a rope**, 9 px wide: the canvas colour between two lines
  at contour weight, with twist marks at form weight. So it holds over
  the hull's near side and over paper alike. Lines fan out and never
  cross.
- **Its crew is awake** from the sighting: full ink, their rank's black
  and the red ring. Up to about forty on its beds are drawn singly, in knots at the
  towers' feet. A larger crew is a press, drawn as the horde's is
  (section 3). A boarder over the hull's near side, its shadow or a
  tower's hide has a paper line along its back.
- **No two wagons are one drawing.** Each has its own build of bed and
  its own wheels, and each yaws a few degrees on its coupling as it
  rolls, so the train is never a ruled line. Its track is two bands of
  churned ground, broken and wandering. It is never a pair of rails.
- **The fight is aboard the city, in the round** (section 4). Boarders
  get inboard. With 15 aboard citizens fight them in ones to threes, at
  four places or more. With 150 they fight in groups of up to eight, at
  twelve places or more. Nobody stands in a row along the rail. The
  longest strokes and the largest number in the frame are at those
  fights (section 10), so the first glance lands there.

## 7. The city

The city is the main character and is on screen in every frame. It gets the
most drawing time of anything in the game.

### Build

The city is one machine, drawn one way at every scale: from the south and
above, by the lean of section 4, with its deck open to the viewer. It is not
drawn side-on in any frame. The close-up in transit and the city on a landing
are the same drawing at two sizes.

The numbers in this list are the second city's. Growth, below, has the
first city's and the landings of both.

- **Hull.** Long and plated, pointed at the prow and blunt at the stern, 15
  tiles by 6. Its near side shows below the deck's rim: riveted plate in
  heavy contour with close hatching, a strake of oxide red (`#a8644a`) under
  the rim, and spot black where the plate turns under. With its shadow it is
  the darkest large shape on a daytime plate until the horde moves.
- **Deck.** Planked, drawn at 0.8 of its depth, with the districts on it as
  rooms that have no roofs. A room's far wall stands up, with what hangs on
  it drawn in elevation. Its side walls are low and its near wall is a sill.
  Nothing a citizen can stand under is roofed. An awning is a frame of lines.
- **Legs.** Eight, four a side, splayed. Each rises from a hip under the rim
  to a brass-pinned knee above the deck and comes down to a foot plate about
  seven tiles across from the hull's middle line and up to ten and a half
  along from its middle. Near-side legs are in heavy contour and
  cross in front of the deck's edge. Far-side legs are in contour weight
  with a 55% wash and are drawn before the hull, so the pairs separate. A
  foot plate lies on the ground at 0.8 with its own shadow. A leg is drawn
  as machinery: plate seams, rivets, a piston at the knee, and hatching
  where its shade side turns. Repeated fittings and plates take zero random
  scale. In transit the knees are the part of a leg in frame (section 12),
  so the knee carries the most drawing.
- **The lantern mast.** It stands three and a half tiles high from the middle
  of the deck and its head is the highest thing on the plate, with the
  lantern there, a crow's nest below it and stays to the deck's corners in
  hair weight. It is the
  anchor of the zoom (section 12) and the source of light at night.
- **The rail.** It runs round the deck, with gun posts fore and aft. This is
  where citizens fight in transit. Gun posts and mounted weapons are drawn
  large enough to read at mid size. The shield's posts ride in a rack along
  the hull's near side under the rim, so a shield level the works have
  built is seen aboard before the next landing.
- **The ramp.** Timber, three tiles wide. It comes down through a gap in the
  rail to the ground on whichever side the landing puts it. Stowed, it is
  folded up against the rail.
- **The outline.** From above it is not a clean boat. The stack, chimneys, a
  crane, awning frames, stores and lines break it, and the two ends differ.

### On a landing

- The city stands inside the map (section 4) with its legs planted wide.
  With them it covers about 20 tiles by 14. The ground under the hull and
  between the feet is still map: citizens walk out between the legs.
- Its hull is a tenth of the frame's width on a medium landing, a step
  more on a small one and a step less on a large one (Growth, below).
- Parked, the belly is half a tile off the ground. Its shadow under the hull
  is what lifts it off the map.
- Citizens aboard are heads and headgear (section 5), standing where the
  simulation has them on the deck, and are named in the column beside the
  city (section 11). Whether anyone aboard may shoot on a landing is
  [slice.md](slice.md)'s rule. Where they may, they shoot from the rail
  outward in any direction.
- A citizen behind the hull or a leg is drawn as an outline (section 4).

**The deck on the wide frame.** While the frame holds the whole landing
the hull is 158 to 215 px long and its deck 50 to 79 px deep, too small for
its rooms to be told apart, so the deck is drawn plainer than in transit.
Each district is its floor wash, with form-weight lines between the washes
and no walls, furniture, rail posts, stays, bunting or lantern glass. Each
district has one landmark that stands above the far rail and breaks the
hull's outline: the stack with its smoke, the lantern mast, the crane's jib,
the wheelhouse. The mast's head is the highest point of the city, a tile or
more above the highest knee. The hull's near side keeps its heavy contour,
its strake and its black. The rooms are transit's to show, and as the frame
closes for the siege the deck gains its parts back by whole parts, as a
figure does (section 5).

### Districts

Each district aboard is told apart by three things and no label is needed:
a far wall whose outline no other district has, one wash from the transit
palette on its floor, and one working part (a bellows, a steaming pot, a
crane, hammocks). A working part moves only for a reason the simulation
gives. A bellows, a crane, a wheel or a winch has two or three drawings, and
changes drawing on the ticks the citizen working it does. With nobody at it,
it is one held drawing. A pot's steam is smoke: three drawings changed every
5 ticks. Hammocks are hung things and swing after a footfall (section 12). A
district that is only a labelled box is roughed in.

### The winch

The rope runs from the drum on the hull to the citizen's waist, with a
little sag. Draw it end to end in the city's ink at contour weight. It
can cross pockets. The body travels up the line to the hull. At lift-off
each citizen left out has its own line as the camera closes on the deck.

### Upgrades

An upgrade always adds or replaces something drawn. It is never only a
recolour, a number or a badge.

- Size upgrades add structure: another deck plate, a longer leg segment, a
  taller mast, another chimney.
- Quality shows in a fixed order of materials, so a glance ranks any part:
  bare timber and rope, then iron banding and rivets, then brass fittings and
  pennants, then carved and painted work.
- Damage and upkeep show the same way in reverse: missing planks, patched
  plate, a leg that drags, soot.
- A shield level adds two posts to the shield, and every third level
  rebuilds them all in the next material (The shield, below).

### Growth

The city grows over many hours of play and its landings grow with it, and
the landings grow faster. The frame does not grow, so growth is read from
the country: a bigger city is built of more parts and stands on more ground,
and the city is a smaller part of the frame. A citizen out on a landing is
40 px at every size (section 5).

These are [slice.md](slice.md)'s city sizes and landings (section 1). The
slice builds the first two cities. How the third and fourth cities'
landings grow is #418's, after a still mockup of each at 1920 has been
looked at; no landing is larger than 184 by 104, where a tile is 10 px, and
at that size their hulls of 17 and 19 tiles are 9% and 10% of the frame's
width.

| City | Hull, tiles | Legs | Landing           | Px a tile, landed | Hull, px | Hull, of the frame's width | City on its legs, of the frame | Under its feet, of the map | The yard, of the map |
| ---: | ----------- | ---: | ----------------- | ----------------: | -------: | -------------------------: | ------------------------------ | -------------------------: | -------------------: |
|    1 | 13 by 6     |    6 | small, 112 by 63  |              16.5 |      215 |                      11.4% | 17% by 19%                     |                       3.2% |                 5.2% |
|    1 | 13 by 6     |    6 | medium, 128 by 72 |              14.4 |      188 |                      10.0% | 15% by 17%                     |                       2.5% |                 4.0% |
|    1 | 13 by 6     |    6 | large, 144 by 81  |              12.8 |      167 |                       8.9% | 13% by 15%                     |                       2.0% |                 3.2% |
|    2 | 15 by 6     |    8 | small, 144 by 81  |              12.8 |      193 |                      10.2% | 14% by 17%                     |                       2.5% |                 5.5% |
|    2 | 15 by 6     |    8 | medium, 160 by 90 |              11.6 |      173 |                       9.2% | 13% by 16%                     |                       2.0% |                 4.4% |
|    2 | 15 by 6     |    8 | large, 176 by 99  |              10.5 |      158 |                       8.4% | 12% by 14%                     |                       1.7% |                 3.7% |

- **The whole landing is in frame** from the reveal until the march
  (section 12), so the landed camera is 1880 px over the landing's width, or
  1040 over its height if that is less.
- **In transit** the hull is about 1,500 px long whatever the city's size,
  four fifths of the picture's width, and the legs run out of the frame
  (section 12): 115 px a tile for the first city and 100 for the second. A
  citizen's height comes from the camera at both ends (section 5).
- **The city's share of the frame falls** as both grow: its hull from 11.4%
  of the frame's width to 8.4% across the slice's two cities, and the ground
  under its feet from 3.2% of the map to 1.7%. On the wide frame the deck
  is washes and landmarks (On a landing, above), so its rooms need not be
  told apart there.
- **A deck holds two citizens a tile** at most: 156, 180, 238 and 304 on
  the four hulls. Every hull berths 150 ([slice.md](slice.md), section 1).
- **Each size is a different drawing**, and between sizes upgrades add its
  parts one at a time, so the city is never redrawn whole between two
  landings.

| City | Mast, tiles            | What the drawing has                                                                                                                      |
| ---: | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
|    1 | 3                      | Timber and rope, with iron banding. Engine, open deck with the bench, galley, wheel, forge and bunks. A gun post at the prow and one aft. |
|    2 | 3.5                    | Brass fittings. Engine room, forge, bunks, open deck, galley, chart room, wheelhouse, two gun posts, crow's nest.                         |
|    3 | 4.5, and a lesser mast | A deck raised one step (0.8 of a tile) at the stern, a second stack, gun posts along both sides.                                          |
|    4 | 5.5, and two lesser    | Raised decks fore and aft, carved and painted work, pennants on the stays.                                                                |

A raised deck has no roof and is set back from the rail, so the deck below
shows on its near side. A citizen behind its step is drawn as an outline
(section 4).

Places and monsters keep their size against a citizen at every step, so
they are given in citizens (sections 6 and 8). Lettering and line weights
are in pixels and do not change. Effects are sized against a citizen
(section 10).

### The shield

The city has a shield, and the horde has to break it before it can reach
the hull. The simulation gives its foot, its level and its strength
([slice.md](slice.md), section 1). It is drawn as a dome of light standing
on lamp posts. The posts are what the city has built, the lamps show which
stretches of it still hold well, and the dome is what the horde throws
itself on. It is drawn with the pen like everything else: hatching and
flat wash, no glow and no blur.

- **It is one shield.** It has one pool of strength, and the whole dome
  goes at once when the pool runs out. Nothing gets through it before
  that, on any side. So no stretch of it is ever drawn open, torn away or
  missing: a gap on screen would read as a way in that the horde is not
  using.
- **Its foot** is one closed curve on the ground round the city, drawn in
  plan through the tiles the simulation gives, with bends no tighter than
  two tiles. The planted feet and the ramp's foot are inside it. It is a
  heavy line in ink with a band 6 px wide along its inner side, so it
  holds against pale ground and against the black. The band is the lamp
  accent on a lit post's arc and the unlit wash on a dark post's (The
  wall, below). The ink line stays closed until the break.
- **Its posts.** Lamp posts stand on the foot at even spacing by its
  length, with the way out from the ramp's foot passing midway between two
  of them. A shield has ten before any upgrade and two more for each level
  the works have built, to thirty at level 10. They are the city's work and
  are drawn in its colours (section 3), each with a paper line down its
  lantern side. No post is drawn in black or in ink alone, lit or dark.

  | Shield level | Posts      | Built of                                 | Height, to the lamp | The lamp                  |
  | ------------ | ---------- | ---------------------------------------- | ------------------- | ------------------------- |
  | 0 to 2       | 10, 12, 14 | timber and rope                          | 1.25 citizens       | an open flame in a cup    |
  | 3 to 5       | 16, 18, 20 | timber with iron bands                   | 1.5                 | a caged lamp              |
  | 6 to 8       | 22, 24, 26 | brass fittings, a pennant under the lamp | 1.75                | a glass lantern           |
  | 9 and 10     | 28, 30     | carved and painted                       | 2                   | a lantern with two flames |

  A shaft is 8 px wide at contour weight. A lamp is a disc of the accent
  14 px across in an ink ring. Lit, it has one flat halo of the accent at
  30%, 40 px across, with a hard edge. Clip the light to what it reaches.
- **A lamp for each arc.** Each post holds the stretch of the foot nearest
  it, its arc, and its lamp is lit while the post is sound. Blows on an
  arc wear its post down, and when the post gives out its lamp goes dark.
  It is not relit during a siege. A blow on a dark post's arc takes three
  times as much from the pool as one on a lit post's
  ([slice.md](slice.md), section 1). Posts
  go dark on the sides where nobody is fighting the horde off, so where
  some sides are held dark posts come in runs and a viewer sees which
  side is going. The shield can break with lamps still lit. No bar, and no number on the map: the count
  is in the corner (section 11).
- **A dark post** keeps its wash and loses its flame. It leans up to 20
  degrees toward the city and smokes: two loops at contour weight, in paper
  colour where they lie over the black. With a quarter of the lamps or
  fewer lit, one dark post in three is snapped at half its height.
- **The wall.** The dome's skin stands on every arc until the break, at
  the same height whether its post is lit or dark. On the far side it
  stands from the foot to a quarter of a post above the lamps. Toward the
  two ends it narrows to nothing. On the near side it is a strip half a
  tile deep lying on the ground outside the foot, so nothing of it stands
  between a citizen and the viewer.
  - **On a lit post's arc** it is a wash of the accent at 35%, with open
    hatching in lamp ink that leans in toward the lantern and a top edge
    at contour weight in ink.
  - **On a dark post's arc** it stands unlit and cracked. The wash is iron
    and soot (`#5b5048`) at 40%, the hatching is in ink, the top edge is
    ragged, and its cracks stay (A blow on it, below). It is not torn
    down and nothing shows through it.
  - **The strip and the foot's band follow their arc:** the accent where
    the post is lit, the unlit wash with ink hatching where it is dark.
    At the ends and on the near side there is no standing wall, so this
    is what tells a lit stretch from a dark one there.
  - The change from lit to unlit falls midway between two posts, as a
    hard edge.
- **The crown is not drawn.** Nothing of the wall lies over the hull, the
  deck, the mast or the ground inside the foot.
- **The wall is a backdrop.** It is drawn after the ground and the black
  and before everything that stands, on every side. The horde on it is
  black on gold where it is lit, and a citizen beyond the far wall keeps
  its full colours. Nothing is seen through it.
- **A blow on it** is 5 to 9 drops of the accent thrown inward from that
  place in a 60 degree fan, laid on the tick it lands, and a crack: a
  jagged line in ink at form weight that runs up the wall from the place.
  Each blow there adds a third of the wall's height to it, and it stays
  until the break, through its post going dark. Cracks are on the standing
  wall only. On the near side's strip, and where the wall has narrowed to
  nothing, a blow is the drops alone.
- **Before the march** the posts stand unlit and are drawn at rest, as a
  pack is (section 6): line at 45% ink and wash at half strength. The foot
  and the wall are not drawn. When the march starts the lamps light in a
  run round the foot both ways from the ramp's side, a tenth of a second a
  post, the foot is inked behind the run and the wall is hatched up from it
  over half a second. So a viewer sees the shield come up as the horde
  starts to walk.
- **Inside it** the ground keeps its day colours under lamplight's three
  flat steps (section 3), centred on the lantern. This is the lightest
  large shape on the plate during the siege. It takes no wash of the accent:
  a lit disc in the accent takes the colour from the
  citizens standing on it.
- **The heap on it.** Where the horde is striking, its bodies are on the
  wall (section 3). On the far side and at the two ends the heap climbs as
  high as the lamps and leans in over the wall's top, which with the wall
  is what makes the shield read as a bubble. On the near side it stays
  under one tile, so no citizen there is covered. Ground the simulation
  leaves between the foot and the black is drawn trodden: the ground wash
  greyed by a third, with no ground marks.
- **The break.** The pool runs out. In that frame every lamp still lit
  goes out, and the wall and the foot, lit and unlit, break into drops
  along their whole length and the drops fall inward. The posts go down
  inward in a run both ways round from the ramp's side, in 0.6 seconds.
  The heap falls inward as one held drawing and the black
  follows it across the foot. Nothing of the shield is drawn after that.

### Movement

Section 12 has the walk in ticks: the legs, the footfall and the land.

- A leg is in the air for 17 ticks a step. The foot lifts, is carried,
  is held over its mark and comes down. The hull answers only a footfall:
  it drops on the tick after one and comes back over the next three. It
  does not dip toward a leg in the air.
- A planted foot stays on its ground and moves with the land. Feet do not
  slide. Walking, the belly rides 0.9 tile off the ground, 0.4 higher than
  parked.
- Hung things (lamps, washing, hammocks and pennants) swing on the three
  ticks after a footfall and hang still on every other tick.
- A footfall sends a ring of ink strokes and two or three puffs of dust
  outward from the foot that struck the ground (section 12). The camera
  stays steady.
- Parking, the hull settles between its knees over about two seconds.
  Parked, the city moves by itself only its smoke, three drawings changed
  every 5 ticks, and its pennant, two drawings changed every 7. Nothing on
  it breathes or sways on the clock. A part a citizen is working moves
  with that citizen (Districts, above).
- Before the first step of a lift-off the hull sinks for 5 ticks and
  rises.

## 8. Terrain and biomes

Landings are generated, so these are rules for a generator's drawing, with a
first set of biomes.

### Rules

A landing is drawn at two scales (section 1). The country is at the tile's
scale and its rules are given in tiles. Places, like citizens and monsters,
are pieces at the figure's scale and are given in citizens.

- **A landing is pockets.** Woods, ridges and water divide the ground into
  pockets, with gaps, fords and worn paths between them. Each pocket has
  something to take that can be seen from the city (a den, a chest, a group
  of piles or seams, a wreck) and packs that hold it (section 6). A landing
  has about one pocket for every 600 tiles besides the yard and the rim, on
  every side of the city: about 11, 13 and 17 on the first city's three
  landings and 17, 21 and 25 on the second's. A pocket with nothing in it
  is a mistake unless it is only a way through.
- **A pocket has edges a viewer can see.** Each is bounded on two sides or
  more by a wood, a ridge, water or the map's edge, and a viewer can point
  to where one pocket stops and the next starts. Packs spread over open
  ground with no masses between them are not pockets.
- **Masses come from the generator.** Woods, ridges and water are drawn
  along the borders between the generator's districts and nowhere else, and
  a passage is a gap in the mass. Masses take a fifth to a quarter of the
  ground. On every landing at least two run 40 tiles or more, about a third
  of the picture's width.
- **A wood** is one flat wash of the biome's growth with trees standing on
  it in elevation. It is 20 to 45 tiles long and 6 to 15 deep.
  - It has no canopy outline, no crown arcs, no trunk ticks and no line
    round it. Its edge is the wash's own hard dried edge, in bays and
    points two to four tiles across. Scallops a tile across read as a cloud.
    Where wash pools along its low bank, the dark edge is at most 1 px
    wide (section 2).
  - It throws no shadow.
  - Its trees stand in clumps of three to seven over the whole wash, and no
    row runs longer than four trees. A third to a half of the wash is bare,
    in three or more patches, none of them over half the bare area, so the
    bare ground is never one lawn. Trees stand on the far edge, so their
    tops break it. A third or more of the near edge has no tree within a
    tile of it. Neighbouring trees differ in build and crown. Space them
    unevenly within each clump and leave gaps between clumps.
  - A tree is drawn at its build's own height, 20 to 36 px at landing size,
    from its kind's sheet of eight builds, at 40% ink.
  - Inside its wash a wood counts under 15% dark: pixels under 170 of 255
    by luma.
- **Trees and rocks** are part of the ground. They are drawn with it,
  before any body, and never cover a body. Outside the woods, trees stand
  only in copses of three to seven, up to two to a wood, within three tiles
  of its wash, and no single tree stands anywhere else. Rocks stand at a
  ridge's high points. One placement function places every tree and rock,
  for the live viewer and for lookdev alike.
- **A ridge** is a curved crest 30 to 60 tiles long at contour weight and
  the full 45% ink, one line with no double stroke.
  - Hachures lie on its fall at form weight and 45% ink, 1 to 1.5 tiles
    long. Each starts on the crest and leaves in a flick. They lean with
    the fall and fan round a bend, 3 to 7 px apart and never even, in runs
    of five to twelve. Between runs the crest goes on alone for one to
    three tiles.
  - The fall is on one side for the ridge's whole length. It has no wash
    band and no shadow.
  - Three to six rocks from the rock sheet stand at its high points, and
    the crest is drawn through them.
- **A river** is 2 to 3 tiles wide, and its width changes along its length
  by no more than half a tile in any four tiles.
  - It is one flat wash. Its two banks are at contour weight and 45% ink,
    each its own stroke, so one is not a copy of the other moved across.
  - Flow marks are two to four short strokes at form weight and 45% ink, in
    groups 4 to 10 tiles apart, unevenly. There are none in a ford.
- **A ford** is where a passage crosses the river.
  - It is three to four tiles of the river's length, where the river is at
    its full three tiles.
  - Both bank lines stop for its length, and the wash across it is at half
    strength.
  - Four to seven flat stones cross from bank to bank, in paper with a
    form-weight line at 45% ink, in plan at 0.8 of their depth, uneven in
    size and spacing.
  - A path meets it on both banks. It has no bridge and no lettering.
- **The rim** is the map's last two tiles. Washes and lines run out into
  bare paper there. Trees, crags and other standing shapes stop before
  those last two tiles.
- **Places stand out from scenery.** What can be taken or fought is drawn
  with more contour than what is only terrain. Each is drawn from its model
  sheet (section 2). Sizes are against a citizen, so they hold at every
  size of landing: a den's mound is 80 to 100 px wide (two to two and a half
  citizens) and no taller than two thirds of its width, a chest sits on a
  rise with its lid showing, and a pile or a seam is no taller than a
  citizen and no wider than one and a half, in five builds each that
  differ in outline, standing in groups of two to four. A pile is a heap of
  things a citizen would carry off, wider than it is tall. A viewer can
  count the dens at a glance.
- **A den** keeps its black mouth at rest. Its growth is a ragged top edge,
  and it has no ruled base line. It has three builds that differ in
  outline; a mirrored copy does not count.
- **A place has one hard-edged shadow** (section 4), and no stain, soft
  patch or clearing under it.
- **Nothing on the ground is strongly coloured** but a citizen and loot.
  Every wash on the ground, a seam's ore included, is under 35% saturation.
- **Ground marks** gather within four tiles of a mass's edge, a place or
  water. Put grass at banks, ridge feet and disturbed sites. Elsewhere
  use section 4's quiet-ground limit. Section 2 gives the ink strengths.
  Ordinary ground carries no orange flecks.
- **Sizes about bodies are given against the citizen.** A drawing size this
  page gives in tiles that is about bodies or effects is read as half a
  citizen's height for each tile, which is what a tile was on the look
  target. Sizes that are the simulation's stay in tiles: the city, the
  shield's foot and the camera's five tiles of horde.
- **Edges are curves.** Banks, coasts, treelines and crest lines are fitted
  through the tile data with bends no tighter than two tiles. A staircase of
  tile edges is a hard miss at sign-off.
- **Masses before pieces.** A wood shares one wash and a ridge has one
  continuous crest. Trees stand in clumps and rocks mark the high points.
  Both river banks follow the water tiles and leave the real ford open.
  The live viewer still draws some short masses as individual stamps and
  draws rock along the rim (#482, #535). A bridge passage carries a short
  plank deck between its two path approaches.
- **Variation by build.** Each standing family (a kind of tree, rock, ruin)
  has at least five builds that differ in outline: height, lean, crown,
  missing limbs. A family of trees has eight. Changing only the size of one
  drawing does not count.
- **Density has a shape.** Detail is thickest round the city and round the
  places worth going to, and thins toward the plate's edge. Open paper is
  allowed, as long as it is bounded by something drawn.
- **Difficulty is visible before anyone leaves the city.** An easy stop is
  open and pale, with low growth. A hard one carries more: longer and
  deeper masses, darker washes, bones and wrecks.
- **Resources read as things to take.** Each kind of node has its own
  silhouette and a small spot of its own wash, and a worked-out node is
  drawn as worked out: a stump, an empty seam, a trampled bed.
- **Paths are worn ground**: a pale band a tile and a half wide with no edge
  lines and a few stones, bending, with no straight run over ten tiles. A
  path runs from the yard to a passage. Five at most leave the yard, and
  the others fork off eight tiles or more out. A path passes a mass only at
  a passage and the river only at a ford, and ends on the open ground
  round a pocket's place. It is never a pair of dashes or a row of circles.
- **The land is not named.** No river, wood or hill carries lettering. A den
  is lettered `den`, its letter and its level (`den A 28`), and nothing
  else on the ground has a label (section 11).

### First biomes

Each takes the day paper tinted 6% toward its ground wash.

| Biome     | Ground    | Growth    | Feature         | Accent                | Standing families    |
| --------- | --------- | --------- | --------------- | --------------------- | -------------------- |
| Meadow    | `#d9dcae` | `#a9c08a` | `#a8c3c9` water | `#d98f3e` flowers     | round trees, hedges  |
| Pinewood  | `#bccb9f` | `#6f8f78` | `#bfae9f` rock  | `#b5562f` fungus      | pines, fallen trunks |
| Fen       | `#c9cfb4` | `#8e9c74` | `#8fb0b4` pools | `#d7c56a` marsh light | reeds, dead trees    |
| Crags     | `#d8cdb8` | `#a39a86` | `#8c8378` scree | `#7fa6b0` ore         | crags, cairns        |
| Ash waste | `#d6d0c6` | `#8d8780` | `#4a4440` burnt | `#c8502e` embers      | burnt trunks, wrecks |

## 9. Animation

The plate is redrawn on the simulation's tick, ten drawings a second, and
only the camera moves on every frame. On a plate drawn by hand every pose is
a separate drawing and there are few of them, so nothing on this one is
tweened: a figure is a small set of whole drawings, and each is held until
the next replaces it whole. Times below are stream time. A tick is 100 ms.

### On the tick

- Figures, monsters, tags, numbers and ink change only on the simulation's
  tick. The camera moves on every frame: the move between deck and
  landing, the frame widening for what runs alongside and the frame
  closing with the horde (section 12), and a boss's blow
  (Calm, below). Nothing else does. At 60 frames a second each drawing is
  held for 6 frames, and on a 30 frame stream for 3.
- Every drawing is a state the simulation was in. A body's place is where
  the simulation has it on that tick, with nothing between two ticks. A
  citizen walking 4 ticks a tile at 14.4 px a tile moves 3.6 px a drawing.
  Two things are drawn behind the simulation, each as a state it was in. A
  body in a blow's hold, knocked, in the air or in its kill's drawings is
  where the blow left it until those drawings are done (A blow, below, and
  section 10). A body on a held walk drawing holds its place with the
  drawing (The walk, below).
- A resting foot and a held weapon anchor have 0 px random travel. A foot
  lifts on a step or when a blow moves the body. Recoil comes from a shot
  or a hit. The live viewer still draws the old citizen's idle motion from
  the clock (#672, #564–#566). Grounding the city's feet is on #679 and
  #568.
- Drawings change at even intervals of 100 ms. A message that arrives late
  does not make one drawing long and the next short. How the viewer buffers
  ticks to get that is the builder's to choose.
- A body on screen is one named drawing from its sheet (section 2).
  `blend()` is never called at draw time, and no pose number from the
  simulation reaches a path. A drawing worked out from a lean or a clock is
  a rig and a tween again.
- The simulation's state and the tick of the blow give the pose name. The
  walk and the blow below, section 6's three states and section 10's kills
  are that table. Where two of its rows apply on one tick, the first of
  these wins: a kill's or a downing's drawings, the contact drawing of the
  body's own blow, its hit drawing on the tick it is struck, `take` on the
  tick it picks up a rare, a unique, an Add or an Acid (section 10, Loot,
  rule 7), the rest of its own blow, the walk, its stance. Of a blow's
  drawings `take` replaces `guard` only.
- An in-between may be made by blending two signed poses at a fixed share.
  It is then corrected by hand, named, stored on the sheet and signed like
  any other drawing. The walk's `walkDown` and `walkUp` can start that way.
- **Nothing is redrawn that has not changed.** A figure gets a new drawing
  when its pose, facing or place changes. Otherwise it keeps its pixels. An
  awake monster waiting its turn is a held drawing. Under 60 px a sheet
  drawing has no pen seed, so a pose that has not changed is the same
  pixels. From 100 px its seed is the id and the pose's name (section 2), so
  going back to a pose gives the same drawing.
- What is acting changes on the tick: a citizen walking, working or
  fighting, an awake monster, the horde's edge, the city's legs, anything in
  the air. Everything else holds still.
- Nothing appears or leaves by opacity, and no drawing is scaled or sheared
  to show force. A squash is a crouched drawing.
- Nothing loops on the clock but the city's smoke and, parked, its pennant
  (section 7). Nothing breathes.

The viewer's tests for these:

- With the camera still, 5 frames in every 6 are the same pixels as the
  frame before.
- A figure whose pose, facing and place did not change is the same pixels
  across a tick.
- A citizen with nothing to do is the same pixels for 3 seconds at a time.
- Drawings change at even intervals of 100 ms, with messages arriving late.

### How a body moves

- **Anticipation.** Every blow is read before it lands. The body coils away
  from the target: the spine bends back at least 15 degrees and the weapon
  is raised over or behind the head, 2 px clear of the head and crest at
  40 px. A maul's lift leans back the same way; at its top the maul is
  raised over the head in front with the spine upright, since the far hand
  can't reach a haft raised in front of a body leant back. The coil is held for as long as the blow's
  wind-up is, in ticks (A blow, below). The harder the blow, the longer and
  deeper the coil. A lean of a few pixels is not anticipation.
- **Impact.** One held drawing at contact: the weapon at full reach, the
  target in its hit drawing, bent round the point it was hit, in its own
  ink and wash. Nothing is filled with paper.
- **Hit-stop.** The hold on the contact drawing: 1, 2 or 3 ticks (A blow,
  below). Only the two bodies in the blow hold. The world never does, since
  a hundred others are on the same screen.
- **Reaction.** The target is thrown along the blow's direction by a
  distance that fits the blow, from an eighth of a citizen's height to a
  citizen's height. A body is never scaled: the landing and the overshoot
  are each a drawing.
- **Follow-through.** The weapon carries past the target on its arc. The
  cape's hem, the crest's tip and anything tied to a tool arrive one drawing
  after the body.
- **Spacing.** Limbs and weapons are on arcs from one drawing to the next.
  A blow has no drawing between the coil and the contact, and holds do the
  easing.
- **Weight.** Big things move slowly and move other things. A city leg is
  in the air for 1.7 seconds and the hull drops the tick after a foot lands
  (section 12); a boss turns in half a second; fodder skitters. A walking
  figure's feet do not slide on the ground.
- **Idle.** A held drawing (Idle, below).
- **Calm.** No whole-frame flash and no whole-frame shake. A boss's blow may
  move the frame 2 px, twice. Everything else is local. Nothing fades and
  nothing scales.

### Idle

- A standing citizen is one drawing. Every 3 to 7 seconds, by its id, it
  changes to another of `stand`, `shift` and `rest` and holds that for a
  second or more. Neighbours change on different ticks (section 5).
- A pack at rest moves only its sentinel's head, and a swarm's heap is one
  held drawing (section 6).
- A parked city moves only its smoke and its pennant (section 7).

### The walk

- A walk is four drawings a step, one a tick at 4 ticks a tile:
  `walkContact` (legs apart, the body 2 px low at 40 px), `walkDown`,
  `walkPassing` (legs together, full height) and `walkUp`. Eight make a
  stride of two tiles in 800 ms. Both legs are in full ink below the hem
  (section 5).
- The drawing comes from how far along its step the tick is. On tick k of a
  step of n ticks it is drawing 4k/n, rounded down, where `walkContact` is
  0 and tick 0 has the body on the tile's point. The leading foot of
  `walkContact` is on that point. A 2 tick step shows `walkContact` and
  `walkPassing`, and a 3 tick step leaves out `walkUp`.
- A step longer than 4 ticks holds drawings by the same count. A 5 tick
  step holds `walkContact` for 2 ticks, a 6 tick step holds `walkContact`
  and `walkPassing` for 2 each, and an 8 tick step holds all four for 2.
  A held drawing holds its place: the body moves a quarter of its step each
  time its drawing changes and not between, so no foot slips under a held
  drawing. On a step of 4 ticks or fewer it moves on every tick.
- Which foot leads is offset by id, so two citizens walking side by side
  are not on the same drawing.
- A turn is the next drawing facing the new way. The whole drawing is
  mirrored on a tick and its shade stays on the lower right (section 2).
- A citizen under 30% of its life limps: two drawings, `limpContact` and
  `limpPassing`, each held for half its step. Its position follows the
  current tile step as the drawings change. Standing, it is on `stoop`.
  Other actions keep their own drawings.
- Monsters walk on drawings too. Anything bigger than fodder has four,
  chosen and held the same way. Fodder has two and changes from one to the
  other on every tick it moves, whatever its step. No body changes place
  without changing drawing.
- A body that covers more than its own length in one tick (a thrown body, a
  shot, a charge) is drawn with a streak or a skid over that tick's travel.

### A blow

A blade's blow is 2 ticks of wind-up and 3 of recovery
([slice.md](slice.md), section 3.1). Tick 0 is the tick it lands.

| Tick      | Frames at 60 | The citizen                                                                   | The target                                                                                                       | Ink                                                            |
| --------- | -----------: | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| -2 and -1 |           12 | `coil`: spine back 15 degrees or more, blade raised overhead                  | as it was                                                                                                        | none                                                           |
| 0         |            6 | `contact`: at full reach, the blade not drawn, since the stroke stands for it | its hit drawing, in its own ink and wash: the spine bent away from the blow and at least two feet off their line | the stroke whole, hatching across the target, drops in the air |
| +1        |            6 | `follow`: arm low past the target, hem and crest a drawing behind the body    | recoiled, or a tile back with a skid line if it was knocked                                                      | the stroke broken into 3 to 5 drops, the thrown drops landed   |
| +2        |            6 | `guard`                                                                       | its stance                                                                                                       | the hatching gone, the drops are blots                         |

- **The hold on the contact drawing is the hit-stop.** It is 1 tick, 2
  ticks (12 frames) for a crit or a kill of anything bigger than fodder,
  and 3 for a boss's blow or the blow that drops a unique. The bodies it
  struck hold their drawing of the contact tick for as long.
- **A hold never costs the follow-through.** The recovery's ticks are
  given out in this order: one to `contact`, one to `follow`, then the rest
  of the hold, and what is left to `guard`. On screen they run `contact`
  for its hold, `follow`, then `guard`. So a blade (2 and 3) is `contact`,
  `follow`, `guard`, and its crit is `contact`, `contact`, `follow`. A
  blade at Arms 30 (2 and 2) is `contact` and `follow` whatever it lands,
  and its crit holds for 1 tick. Only a recovery of 1 tick has no `follow`,
  and the next blow's coil comes straight after `contact`. Going from
  `contact`, the widest drawing of the blow, straight to `guard`, the
  narrowest, reads as a jump.
- A kill's drawings (section 10) run on their own count, whatever the
  recovery of the blow that made it.
- The anticipation is held for as long as the wind-up is. A blade at Arms
  60, with a wind-up of 1 tick, coils for 1. A maul (5 and 5) lifts for 2
  ticks, holds at the top for 3, holds contact for 2 on every blow, follows
  through for 1 and stands for 2. A shorter wind-up comes off its lift
  first, and a shorter recovery off its stand. A spear (3 and 3) is drawn
  back for its wind-up and thrusts, and its stroke is a straight line as
  long as its reach.
- A blade's blows alternate forehand and backhand, so two running never
  use the same drawings and the stroke changes side. The backhand has its
  own coil, contact and follow-through, and `guard` serves both. The maul,
  the spear, the bow and the thrower have one set each.
- The stroke, the hit drawing, the hatching and the number first appear in
  the same frame.
- The bow holds `draw` and the thrower `wind` for the wind-up, and each
  changes to `loose` or `throw` on the tick the shot leaves.
- A monster holds its wind-up for as many ticks as [slice.md](slice.md)
  gives it (section 1, Packs, shares and dens): fodder 3, pack 4, brute 6,
  elite 5. A brute holds its rear (section 6) and lands on its contact
  drawing. A hound lands on its lunge.

### How ink moves

Ink is the game's one material for effects, and it behaves like a liquid.

- It has three states. **Wet**: solid, at full strength, just laid.
  **Spreading**: its edge crawls outward and slows, and drops separate from
  it. **Dry**: it has stopped and lightens to a brown stain at 22%. At the
  end of its minute a dry stain soaks into the paper in three steps of
  tone, 2 seconds apart. A dry stain is always paler than a living monster.
  After a fodder kill the blot is wet for 3 ticks, spreading until tick 10
  and dry by tick 15.
- A mark is laid whole, or a stroke at a time, on the tick. Each step of its
  spreading is a new drawing on a tick. It leaves by breaking into drops and
  drying.
- Wet ink never fades by transparency. It runs, breaks into drops, or soaks
  in.
- Ink is thrown along the direction of the blow that spilt it, in a fan
  about 60 degrees wide, and lands where a thrown liquid would.

### Not shown yet

The art director picked these rules from mockup clips on #530: one citizen
in a fight on a landing, and six seconds of transit. These have not been
shown in any clip.

- **The walk at speed.** Whether a 40 px figure stepping 3.6 px ten times
  a second plays as a walk or as a stutter. The clips' walk drawings had
  their legs too thin to see, so no clip showed a walk.
- **A crowd** of 15 or 150 changing place on the same tick.
- **Shooting.** Shots get the streak rule (The walk, above).
- **Night.**
- **The horde's edge.**
- **Transit's land** at 4.4 px a tick (section 12): whether it plays as
  travel or as a stutter.

The captures that answer these:

- The first build of the tick clock is captured as a clip with the
  15-chatter crowd walking out, with a sheet of the walk, and six seconds
  of transit are added to both. Its walkers are on the sheet's four walk
  drawings, since a walk with no legs to see can't answer the first item.
  The art director looks at it before more is built on it.
- The art director looks at the first capture of shooting, of night and of
  the horde's edge.

### Drawings not on a sheet yet

Each is drawn and signed on its sheet before the build that needs it shows
it. Until then that build holds the nearest signed drawing and lists the
stand-in on its pull request.

- **The monsters'** (#551): the hound's `crouch`, which is its wind-up and
  the drawing it lands on when thrown; `recoil`, the drawing after `hit`,
  for the hound and the brute; the brute's `crouch`, to land on; the mite's
  `coil`, which it holds for its wind-up, `bite`, which it lands on, and
  `hit`; and `headTurned`, the alert drawing with the head turned back, for
  a hound or a brute that is its pack's sentinel. A mite has no `recoil`
  and goes from `hit` back to its walk.

## 10. Effects, projectiles and kills

All of it is stroke, blot or wash. No glow, no blur, no additive light, no
soft-edged particle, no drop shadow.

- **Swings.** One dry-brush stroke along the weapon's path in the citizen's
  cloak colour, wet and dark at the leading end. It tapers from its wet end
  to under 3 px, drying over the last third with paper showing through.
  Its length and width fit the weapon (Sized against the figure, below).
  It is laid whole on the contact tick, is 3 to 5 drops on the next and is
  gone on the third (section 9, A blow).
- **A hit** is marked by the red-brown hatch, which means "a blow lands
  here": 3 to 5 strokes across the struck body along the blow, as wide as
  the body, held for 2 ticks. A struck monster also throws 5 to 9 drops of
  its ink beyond itself in the 60 degree fan. The struck body is in its hit
  drawing in its own colours. There is no contact star and no paper fill.
- **Telegraphs.** The shape of the coming blow fills with red-brown hatching
  a stroke at a time, so its fullness says how soon. One shape for one blow,
  with a curved edge where the blow has one.
- **How much of it.** A fight is found by what is in the air round it.
  Where a citizen is fighting, a still shows at least one of: a swing's
  stroke, a shot in flight, a body thrown, a burst of drops.
- **Sized against the figure.** On a landing an effect's size comes from
  the citizen's height, whatever the size of the tile. A swing's stroke is
  two and a half citizens long at least and 14 px wide at its wet end: 100
  px long out on a landing. The mark of a hit is the hatch across the
  struck body, as wide as the body. An elite's telegraph is two and a half
  citizens wide. What a blow covers in the simulation is still shown
  true: a stroke may be longer than its reach, and the bodies it throws are
  the ones it hit.
- **Arrows and spears.** A shaft at contour weight half a citizen long, with
  a streak behind it three times its length and 6 px wide, in the shooter's
  cloak colour. On a hit it stays in the target for a moment.
- **Sling stones.** An 8 px dot on a visible arc with its shadow running
  along the ground beneath.
- **Firepots.** A 12 px dot trailing loops of smoke at contour weight. Where
  it lands, an amber wash spreads in a ring a citizen and a half across with a hatched
  edge and burns down over its time, leaving a scorch in the burnt wash.
- **Boulders.** A hatched round at contour weight that turns as it rolls,
  with a flattened track behind it and dust at its foot.
- **Knockback.** A body knocked a tile is drawn a tile back on the tick
  after the blow, with a skid line and two or three dust strokes at its
  feet. The skid and the dust are half a citizen long or more, sized
  against the figure, so they can be found beside a 55 px hound. A body
  thrown two tiles or more leaves the ground: it is drawn above its shadow
  for at most 3 drawings and lands on a crouched drawing. Fodder caught in
  one blow is thrown together, as a fan of bodies along the blow. Any body
  that travels more than its own length in a tick is drawn with a streak or
  a skid over that tick's travel (section 9).
- **Kills**, by rank. Each row is drawings on the tick, starting on the
  contact tick.

  | Rank   | Drawings |   Time | What they are                                                                                                                                                                                                        |
  | ------ | -------: | -----: | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | Fodder |        2 | 200 ms | on the contact tick the bodies struck are drawn outside the swarm's ring, thrown as a fan along the blow, with streaks and their drops in the air; on the next tick they are blots where they landed                 |
  | Pack   |        4 | 500 ms | the hit drawing held 2 ticks; the body's own contour and ring at their weight and in place, cut into 6 to 9 pieces that have started to part; the pieces fallen along the blow; one pool at least half the body long |
  | Brute  |        5 | 700 ms | as a pack monster, with the pieces held apart for 2 ticks and falling over two drawings                                                                                                                              |
  | Elite  |        8 |    1 s | the same at its size, a piece leaving each tick                                                                                                                                                                      |
  | Boss   |       15 |  1.5 s | it empties: ink runs out of it to the ground and leaves a stain large enough to be a landmark until the city leaves                                                                                                  |
  - The pieces are the sheet's contour cut at points marked on the sheet
    (#551), so the first drawing after the hold is still the monster. A
    handful of short strokes in its place reads as the body vanishing.
  - A kill of fodder can be counted: each body struck is thrown clear of
    the ring on the contact tick. Blots left beside a shrinking ring can't
    be counted.
  - The body stays on the plate for its kill's drawings after the tick the
    simulation removes it.
  - The kill that drops a unique holds its first drawing one tick longer
    than its row has, at every rank ([slice.md](slice.md), section 3.3).
- **Stains.** They build up, so the ground shows where the fighting was.
  Stains that touch merge into one pool with one edge. Together they cover no
  more than 8% of the frame; past that the oldest dry out.
- **A citizen downed** takes `hit`, `fall` and then `down`. It lies in
  its own colours with its weapon beside it, on the tile where it fell.
  A helper walks there and holds the `kneel` drawing beside the body for
  four seconds, with its rear knee on the ground. Draw the pair in front
  of the fight and keep their names on their own figures through the rise.
  The body stands when the helper gets it up, or stays down as the rope
  draws it to the hull (section 7). When the haul is left behind, draw its
  sack where the citizen fell, with its rare and unique pennants and the
  owner's name at 20 px. Sacks on one tile stand apart around the drop
  point. Den lettering drops below any sack or pennant it would cover.
  A sack goes when the last of its haul is taken, the black covers it, or
  the city lifts.
- At lift-off each straggler keeps its name at full ink on its line.
  The log gives its name and what it lost.
- **Loot.** Drawn in colour, as citizens are: magic `#3e70a2`, rare
  `#d79a1e`, unique `#d9622b`. On a landing a drop is a marker. Magic is a
  peg half a citizen tall with a ringed bundle. A rare is a pole one and a
  half citizens tall with a swallowtail in its colour. A unique is a pole
  two and a half citizens tall with a slip that carries its name. An Add is
  a pole one and a half citizens tall with a paper disc, and an Acid the
  same with a black disc. Salvage is a small heap in ink, and a Reroll the
  same with a disc; neither is drawn at far size. Magic is drawn at far
  size only while fewer than 30 pegs are in frame (slice.md, 3.4). The
  marks follow seven rules:
  1. A drop lands where the monster died, on the tick it died, as a
     planted mark by rarity: the peg or pole struck in at a lean with two
     dust ticks, then upright on the next tick. A rare's swallowtail opens
     over the two drawings after that, half then whole, and a unique's name
     is lettered over ten. Nothing scales in. A rare or a unique has a
     marker that reads from the whole frame, taller than any figure; a
     common drop is ground level and quiet.
     A chest share stands beside its owner's boots on the opening tick.
     Its swallowtail starts half open and points away from the owner.
  2. A citizen going for its drop is the one case of a walk with a visible
     end on open ground: the marker is the end. Nothing else is added for
     it, and no route line (section 11: routes are for a called citizen
     only).
  3. The bundle on a citizen's back shows how much it carries at 40 px:
     none with an empty bag, a tied sack for 1 to 3 slots, and for 4 or
     more a sack twice that size with a bedroll across its top, standing
     over the shoulder line and out behind the cape. It has a pennant on a
     short staff for each unopened rare or unique, four at most, in the
     rarity's colour, its flag at helm height behind the head. A full
     bundle changes the silhouette. The bundle is a part of the citizen's
     sheet on its `pack` anchor, over the tunic's back.
  4. A citizen walking home loaded reads as that, by its bundle and its
     slower step, with no label: its walk's cycle runs at the step the
     simulation gives a full bag (slice.md, 3.5).
  5. The log names every unique, and every rare while it can keep up
     (`joshyboy88  Nine Lives`): its owner's name and then the item's in
     the rarity's colour (section 11). Lines wait their turn in the order
     they came, four at most, each up for two seconds. A unique goes ahead
     of every rare and `down` waiting. A rare or a `down` that comes while
     four wait is not named; a unique that comes then takes the place of
     the newest of them. `down` no longer has the log to itself.
  6. The sack in the corner counts up as hauls are banked at the ramp.
  7. A marker stands in the ground for as long as its drop lies there and
     no longer. On the tick a citizen takes a rare, a unique, an Add or an
     Acid, the pole is gone from the ground, with two dust ticks where its
     foot was for that one drawing, and it is raised: the same pole at the
     same length, drawn on its taker. On that tick the taker is on `take`,
     turned to the drop's tile, with the pole upright in its reaching
     hand, in front of the face and behind the fist (tipped back over the
     shoulder it crosses the face or is lost behind the body). `take`
     stands in for the walk, a stance or `guard` only;
     a citizen on any other drawing of a blow, on `hit` or going down has
     no `take`, and the pole goes straight to its back. For the next nine
     drawings the pole stands upright on the `pack` anchor, behind the
     figure, its flag trailing away from the way the citizen faces, and it
     moves with the citizen. The marker's drawings keep their count from
     the tick the drop fell, in the ground or raised: no flag on the first
     two, the swallowtail half on the third and whole from the fourth, and
     a unique's name lettered over ten. On the eleventh drawing the pole
     is gone and the bundle has its pennant (rule 3); an Add or an Acid
     goes into the sack. A unique is raised for twenty drawings, with its
     slip. While a pole is raised the bundle shows no pennant for that
     item, so nothing is drawn twice. A drop taken on the tick it fell was
     never in the ground: its place gets the dust ticks alone and the
     raise starts on that tick. A citizen has one raised pole. A newer one
     sends the older to its pennant at once, except that a rare never ends
     a unique's raise and goes straight to its own pennant. The raise ends
     early, in one drawing, when the item leaves the bag or the citizen is
     down or thrown. Magic, salvage and Rerolls are not raised. A citizen
     aboard is not raised yet, since the deck does not draw a pole (#659).
     A raised
     pole counts as a marker for a tag's ink (section 11), and a tag's
     halo knocks the pole out where they cross.

     | Tick       | Ground                                                  | The taker                                                     |
     | ---------- | ------------------------------------------------------- | ------------------------------------------------------------- |
     | F          | pole struck in at a lean, two dust ticks (rule 1)       | as the pose table has it                                      |
     | F+1 to P-1 | upright at F+1, swallowtail half at F+2, whole from F+3 | as the pose table has it; walking to it if it is not in reach |
     | P          | no pole; two dust ticks                                 | `take`, pole in hand, its flag as its count from F has it     |
     | P+1 to P+9 | nothing                                                 | pole on the back; flag half at F+2, whole from F+3            |
     | P+10       | nothing                                                 | pole gone, pennant in the bundle                              |

     F is the tick the drop falls and P the tick it is taken; a drawing
     is a tick. A rare taken at F+1 has no flag
     at P, half at P+1 and whole from P+2 through P+9. A unique is on the
     back from P+1 to P+19, with its pennant at P+20. When P = F the place
     gets its dust ticks on F, the taker is on `take` on F and the pole is
     on the back from F+1. The sack grows on P, since the slot is full from
     then; only the pennant waits for the pole.
- **Numbers.** One number a blow: the damage it did to everything it hit,
  added up. It is lettered in roman at full ink, at 20 px, or 24 px for a
  blow that kills something bigger than fodder. It is set on the contact
  tick, steps 4 px up on each of the next 3 ticks, and is lifted whole
  after half a second. A crit is 32 px italic in the red-brown with a stroke
  under it. The largest blow in frame may be set at 48 px, one at a time.
  In each fight the largest number of the last second is set at 24 px at
  least, so a fight's numbers have one that leads (section 4). A
  number has the paper halo of its size (section 11), so the halos of its
  digits join into one paper shape that knocks out what is under it. Over the
  horde's black a number is in paper colour with no halo. A number starts
  over what was struck. It never lies over a
  citizen's head, over more than a third of a figure, over a name tag at
  either ink or over another number, and that comes before showing it. The
  one 48 px number is the exception for tags: it is set first, within a
  citizen's height of what was struck, and the tags are laid out round it. When
  its spot is taken it steps on along the blow by half its own height, up to
  three citizens away, and a 20 px number with nowhere free is left out. A crit,
  a 24 px number and the 48 px one try the other directions too and reach
  twice as far, and one of them is left out only when it still has no free
  spot. At most 24 are in frame; past that the smallest are left out first,
  and the count never takes a crit.
- **Hitpoints.** On a body they are shown by the drawing where possible (a
  stoop, a torn hem, thinned hatching). Where a measure is needed it is an
  arc of ink strokes at the feet, never a filled bar.

## 11. Lettering and the corners

The lettering is part of the plate: the same ink, the same pen for its
frames and icons. A filled rectangle used as a meter, a solid line in a pure
hue, a rounded chip, a thumbnail pasted in a box: none of those are drawn.

### What is lettered

These, and nothing else:

- usernames, as typed and whole, from 3 to 25 characters;
- numbers, and a count out of a total as two numbers with a stroke between
  them (`15/28`);
- item names, as the game generates them;
- plain game nouns used as labels: `den` with its letter, `shield`,
  `packs`, `rares`, `down`, a landing's size;
- the clock's label, which names what its number counts to: `to landing`,
  `to the march`, `to lift-off`;
- icons drawn with the pen, each with a number beside it.

### What is not

- A sentence or a clause. Nothing on the plate says what is happening in
  words: no "Legs planted", no "ramp coming down", no "is nearest".
- Facts chained on one line with dots, dashes or commas. One fact a line.
  Two things that belong together sit in two columns with a gap between
  them: `joshyboy88   Nine Lives`.
- A caption, a title, a plate number, an hour of the day, or an invented
  name for a place or a person.
- A line written to sound good. If it would not be on a scoreboard, it is
  not on the plate.
- An ellipsis. A name or a number is shown whole or not shown.

The check: read every word in a frame aloud. Each one is a username, a
number, an item or a label a player already knows.

### Face, sizes and the frame

- **The face** is IM Fell English, in roman. Italic is for a crit's number
  only. An item's name is set in its rarity's colour, darkened until it
  holds 4.5:1 against the paper.
- **Sizes** come from one scale: 20, 24, 32, 48. They are set for a viewer
  at a desktop watching the 1920 frame, and a frame's lettering is checked
  at that size and no other. Nothing is set under 20 px, because Fell runs
  small for its size.

  | Size  | In the corners                                                                   | On the map                                                                                   |
  | ----- | -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
  | 20 px | the label under the time or the shield, a landing's modifiers                    | a name tag, a blow's number                                                                  |
  | 24 px | the log line, the counts, a landing's size and levels, the shield's rate of loss | a called tag, a den's lettering, the number of a kill above fodder, a fight's largest number |
  | 32 px | the time on the clock, the shield's lamps                                        | a crit                                                                                       |
  | 48 px | nothing                                                                          | the frame's largest blow, one at a time                                                      |

- **The halo.** Lettering on the map has a paper halo that knocks out what
  is under it: 3 px wide at 20 and 24 px, 4 px at 32 and 6 px at 48.
  Over a monster's red ring a tag's halo is laid solid and reaches form
  weight further, so no red shows among its letters. Lettering on a slip
  has none.
- **Hierarchy.** The largest thing on the plate is the drawing. In the
  corners the largest lettering is the time on the clock, or during the
  siege the shield's lamps. On the map only a crit is set as large, and
  only the frame's largest blow larger. Nothing is set smaller than a name
  tag, and a tag at rest is the quietest lettering on the plate.
- **One rule** at contour weight runs round the picture, 20 px in from the
  frame's edge. There is no strip under it and no second sheet beside it.

### The corners

Four slips of paper, one in each corner, 18 px inside the rule. A slip is a
paper fill with a frame at form weight and clipped corners, as small as what
it holds. Together they cover under 6% of the frame. Nothing else on the
plate is boxed.

| Corner      | Holds                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Upper left  | The clock, then the shield. In transit, a dial 60 px across and the time to the landing at 32 px, with `to landing` under the number at 20 px. On a landing until the march, the time to the march by the calls made so far, with `to the march` under it. The label under the number always names what the number counts to, never the beat on screen. The dial's wedge is the time gone. From the march to the break the clock is not drawn, and the slip holds the shield in its place: a ring 60 px across of one dot for each post, in the order they stand round the foot with the far side at the top, the lit ones filled in the accent and the dark ones in ink; the lamps lit and the posts at 32 px (`9/18`); beside them at 24 px in red-brown, the part of its full strength the shield is losing a minute at its present rate, as a negative whole percent (`–12%`); and `shield` under that at 20 px. Nothing in the slip counts to lift-off before the break, because when that is depends on how long the shield holds. At the break the shield row goes and the clock comes back with the time to lift-off and `to lift-off` under it, the wedge and the number in red-brown. |
| Upper right | The landing: its size and level range at 24 px (`Medium 23–68`), then its modifiers at 20 px, one a line (`packs ×2`, `rares +40%`). In transit it shows the landing ahead.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Lower left  | The log: one line at 24 px. A username ruled under in its cloak colour, a gap, then an item name in its rarity's colour or one label (`down`). Each line is up for two seconds. Up to four wait behind it (section 10, Loot, rule 5). It keeps no history.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Lower right | Counts at 24 px, each an icon and a number: citizens out (a cloaked figure), citizens aboard (the hull on its legs), kills (a blot), loot banked (a sack).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |

A card a chatter asks for ([chat.md](chat.md)) is a fifth slip beside the
log, laid out one fact a line in two columns, under the same rules.

### On the map

- **Name tags.** A username in roman at 20 px with a paper halo 3 px wide,
  ruled under at form weight in its owner's cloak colour. No banner and no
  box. It is 20 px at every camera and however many are out. Fell has one
  weight, so a tag is kept light by its size, its halo and its rule, and
  nothing is stroked round its letters to thicken them. It is never taller
  than the figure it names: the smallest citizen is 40 px (section 5),
  twice a tag's size.
  - **Its ink.** With 20 citizens or fewer out, every tag is at full ink.
    With more, a tag is at full ink only while its owner is in a fight
    (section 4), within a citizen's height of a drop's marker (section 10), named in
    the log, or called. Every other tag is at 60% ink, and so is its
    leader. The rule keeps its cloak colour at full strength at either
    ink, because the colour is what ties a tag to its owner. A tag goes
    to full ink in one drawing, on the tick its reason starts, holds it
    for two seconds after the reason has gone, and goes back to 60% in
    one drawing, so a tag does not flicker as a fight moves past its
    owner.
  - **A called tag.** When a chatter's command is accepted or they ask for
    their citizen ([chat.md](chat.md)), its tag is set at 24 px at full ink
    for six seconds, with its rule at contour weight and a ring at contour
    weight in its cloak colour round its feet, as wide as the citizen is
    tall. That holds wherever it is and however many are out. At most six
    tags are called at once; a seventh waits at its usual size. This is
    how a chatter spots their own citizen in a crowd.
  - **Where it sits.** Centred over the headgear, 6 px above it. When that spot
    is taken by another tag, a head or a corner, it goes beside its owner,
    to the right and then the left, with its near end 6 px from the figure
    and its baseline level with the head. When those are taken too it
    takes the nearest free spot of a fixed set, up to 100 px away, and a
    hair-line joins it to its owner once its near end is more than 10 px
    from the figure. On the deck in transit a tag moved off its own spot
    keeps off the other owners' spots, and goes only where its middle is
    nearer its owner's hat than any other hat. Where no such spot is free
    and every name must show, it takes the spot that reads most clearly as
    its owner's: one with a hair-line, or just under its owner's feet.
    Away from its own spot over the hat, it keeps 10 px clear of another
    figure's head and shoulders where it can, so its near end does not
    start beside a neighbour.
  - It holds its spot. It moves with its owner, on the same tick and by
    the same distance. It is set and lifted whole, with no fade. It
    changes spot only when it must and at most once a second, and steps
    there on the tick by no more than 24 px a tick against its owner, so a
    move of 72 px takes 3 ticks and a longer one takes longer. On the deck
    in transit a figure that comes over a tag lifts it whole, in one
    drawing, to a spot that no figure moving past is heading for, where
    there is one. It holds that spot for at least three seconds unless a
    figure covers it again, and does not go back because the spot it left
    came free.
  - It never lies over another tag or over a citizen, its owner included.
    A number gives way to it, whatever the tag's ink (section 10).
  - **A bunch is named in a column.** A bunch is the citizens out whose
    figures are within 60 px of another's, chained. A bunch of three or
    more is named in one column beside it, not by a tag over each head. The
    names are left-aligned on lines 24 px apart, in the order the figures
    stand from the top of the plate down, each with its rule in its cloak's
    colour. The column's near edge is 12 px from the bunch's outline, on
    the right, then the left, then above, then below, at the first place
    clear of tags, citizens, den lettering and slips. One hair-line leader
    runs from the column to the middle of the bunch. A bunch forms at 60 px
    and breaks at 90, changes no more than once a second, and its column
    steps as a tag does. A called citizen in a bunch keeps its called tag
    and ring and is left out of the column.
  - With 40 citizens or fewer out, every one is named. With more, at most
    24 tags are shown at once. They go first to a citizen in the log, one
    carrying a pennant, one who is down and one fighting a brute, an elite
    or a boss, then to whoever has gone longest without one. A tag is shown
    only where it has room, the set changes no faster than every five
    seconds, and every citizen is named for five seconds in each minute.
  - **Names aboard on a landing** sit in one column beside the city,
    outside its feet, on the side away from the ramp (the west side when
    the ramp is north or south), with its top level with the far rail. No
    name is drawn over the hull, the deck or the legs. The deck is too
    small for every name: a citizen there is named while it is called, in
    the log or shooting from the rail or a gun post, and the rest take
    turns, four at a time, changing every five seconds. The column has one
    leader to the hull's rim. A called citizen aboard has its own leader to
    its head and a ring 20 px across round the head, at contour weight in its
    cloak colour. The count in the lower right says how many are aboard.
    Once the frame has closed for the siege, citizens aboard are figures
    again and are named as citizens out are.
- **Dens** are lettered `den`, a letter and their level (`den A 28`) at
  24 px under the mouth, with the halo. The letter is what a chatter types
  to send a citizen there. A number never lies over a den's lettering. A
  unique's marker carries its name on a slip (section 10).
- **Routes and intentions** are drawn for a called citizen only, while its
  tag is called, as an engraver marks a march: a hair-line of dashes in ink
  along its path as the simulation has it, with only the end cross in the
  walker's colour.
- Damage numbers are section 10's. Nothing else is lettered on the map.

## 12. The zoom between city and landing

The change between transit and landing is one camera move, composed at both
ends. It is the shot that sells the game, and it happens two or three times
an hour.

- **In transit** the frame is the deck. The hull's length is four fifths of
  the picture's width: 115 px a tile for the first city and 100 for the
  second, whose hulls are then 1,495 and 1,500 px long. The deck's floor and the walls
  of its rooms take a little over half the picture's height. The middle of
  the deck sits just below the picture's middle, so the lantern is inside
  the rule and clear of the slips, and the hull's near side shows whole
  under the rim. Every citizen aboard is in frame, at near or mid size.
  Tags aboard follow section 11's rules for citizens out: every one is
  named with 40 aboard or fewer, and at most 24 at once with more.
- **The legs are not framed in transit.** No leg is moved or shortened to
  fit, and the frame is not widened to hold a foot. What falls inside the
  picture is drawn in full: the near knees along the rim, with their shins
  running out under the bottom rule; the far legs rising behind the far
  walls to knees along the top; and any far foot that comes down in the
  strip of land above the far walls. A slip lies over whatever leg is
  under it.
- **The land** is drawn in plan and moves the opposite way to the walk. It
  moves on the tick, by as far as the city walked in that tick: 0.044 of a
  tile, which is 4.4 px at 100 px a tile. Between ticks it is the same
  pixels. In transit the frame is held on the deck and no camera move is
  under way, so the land takes the tick like every other drawing that
  changes place. It shows in four places: above the far walls, beyond the
  stern, beyond the prow, and in the hull's shadow under the keel.
- **The legs walk on the tick.** A leg's cycle is 56 ticks, 39 planted and
  17 in the air. The eight legs follow one another 7 ticks apart, so a foot
  comes down every 0.7 seconds and no two on the same tick. A planted foot
  plate is on its mark and moves with the land, on the same tick and by
  the same distance, so it never slides on its ground. In the air the plate
  rises from its mark over 3 ticks, is carried forward for 11, is held over
  its new mark for 2, and is down on the next. The carry's drawings are
  close together at its two ends and far apart in the middle, where the
  plate moves about a fifth of a tile a tick. While it is held the plate
  moves with the land, so it stays over its mark and its shadow lies on the
  mark. The knee and the hip are placed from the foot on each tick. A leg
  whose foot is out of frame walks the same.
- **The footfall.** On the tick a foot plate is down, a ring of ink strokes
  is laid whole round it, outside its edge: 8 to 12 strokes in contour
  weight, each at least a fifth as long as the plate is wide, with two or
  three puffs of dust ahead of the plate. The ring and the dust lie on the
  land and move with it. On the next tick the hull is 0.06 of a tile lower
  as seen on the screen (6 px at 100 px a tile), with everything on the
  deck and every tag aboard; half the ring's strokes are left, and the
  puffs are drawn once more, further out and no larger. On the tick after
  that the hull is 2 px low, the ring is a few dots and the puffs are gone.
  On the third the hull is 2 px high. On the fourth it is back on its line
  and nothing of the footfall is left. The ring does not widen and no part
  of it fades. Every footfall moves the hull the same, whether the foot is
  in frame or not. Hung things (the lantern's pennant, bunting, lamps,
  washing and hammocks) swing on the three ticks after a footfall, away
  from the foot that landed and back, by at least 4 px at the free end, and
  hang still on every other tick. The camera does not move for a footfall.
- These three give the second city's eight legs. The first city walks on
  six (section 7, Growth), on a cycle of 54 ticks, 37 planted and 17 in the
  air. Its legs follow one another 9 ticks apart, so a foot comes down
  every 0.9 seconds. A leg in the air is drawn as the second city's is: 3
  ticks up, 11 carried, 2 held and down on the next. The feet come down in
  this order: near stern, far middle, near prow, far stern, near middle,
  far prow. So footfalls change sides each time, a leg and the leg across
  the hull from it are half a cycle apart, two legs next to each other on
  one side are never in the air together, and four feet or more are on the
  ground on every tick. The land moves the same 0.044 of a tile a tick,
  which is 5.1 px at 115 px a tile.
- With the frame held on the deck, section 9's test holds in transit as it
  does on a landing: 5 frames in every 6 are the same pixels as the frame
  before.
- **When something runs alongside** (a raider rig, and later another
  city) the frame widens to hold the fight between the two machines, and
  no further. It holds the city on its legs, the other machine whole, and
  the ground the lines cross between them. What runs alongside is on the
  city's near side, lower on the plate, so none of it is behind the hull,
  and it runs as close outside the row of the city's near feet as it can.
  The frame opens downward to take it in: the lantern stays within 40 px
  of where it was, the hull keeps to the upper half of the picture, and
  the other machine stands on ground just inside the bottom rule, clear
  of the two lower slips. Every foot of the city is inside the rule and
  clear of the slips. For the second city and a raider rig (section 6) that
  is 50 px a tile, where the hull is 750 px long, two fifths of the
  picture's width, and a citizen is 79 px, or 43 px with over 40 aboard
  (section 5). The two machines and the lines between them fill the
  middle of the picture from the lantern to the bottom rule, and every
  ninth of the picture has part of one of them in it. The widening takes
  6 to 8 seconds from the sighting, eased at both ends, and what is
  coming enters the frame as it opens. Names aboard are then shown as
  on a landing (section 11): in one column beside the city, outside its
  feet, on the side away from the stowed ramp, with one leader to the
  hull's rim. No tag sits over a head or beside a figure on the deck.
  Anyone in a fight aboard or at a gun post counts as shooting from the
  rail, so they are named in the column first, and the rest take turns,
  four at a time. With over 40 aboard the column holds at most 24 names
  at once, and when more than 24 are fighting they take turns too,
  changing every five seconds. A called citizen aboard has its own leader
  to its head. It is a whole figure here, so its ring is the called tag's,
  round its feet and as wide as the citizen is tall (section 11).
  When the other machine has gone the
  frame closes on the deck again in about 4 seconds. Nothing else widens
  the frame in transit.
- **Landed** the city stands inside the map (section 4), with ground and
  pockets on every side, and the frame holds the whole landing. Its hull is
  a tenth of the frame's width on a medium landing (section 7).
- **The move** is the camera's, so it is on every frame (section 9). It
  takes 8 seconds for the first city and 9 for the second, which is the
  same pace: the scale doubles in about 2.7 seconds. It is eased at both
  ends, with no cut and no cross-fade of the whole frame, and at 60 frames
  a second the scale changes by less than 1% from one frame to the next.
  It goes from 115 px a tile to 14.4 on the
  first city's medium landing, eight times, and from 100 to 10.5 on the
  second city's large, nine and a half times. It starts on the deck as the legs plant.
  The land stops, the far feet in frame come down in the strip above the
  far walls, and the frame pulls back fast enough that each near foot is
  inside the rule and clear of the slips when it comes down. By the time
  the last foot is down the frame holds the whole machine on its legs, and
  from there it opens onto the land. The lantern mast is the anchor: it
  travels on one smooth curve
  from where it is over the deck to where it is on the landing, and
  everything else scales round it. The city is the same drawing at both
  ends and loses detail on the way by whole parts.
- **The land is drawn as it is revealed.** Pulling back, the ground's
  contours are inked outward from the city in every direction, on the tick,
  just inside the edge of the frame as it widens. Each thing is laid as its
  contour, then its form lines, then its wash, 2 ticks apart, nearest
  first, and packs with them, drawn at rest (section 6). Nothing rises by
  scale and nothing fades in. No black comes with it: a landing begins in
  peace, and its edge is where the drawing stops (section 3). A viewer
  watches the map being drawn.
- **The frame closes with the horde.** From the march on, the frame holds
  the ground the horde has not taken, with five tiles of the horde beyond
  it above and below, and every citizen who is still out. It closes as that
  ground shrinks, eased, and in no second of the move by more than half a
  tile on each side of its depth (across the width the same close is 16/9
  as much), and it never cuts. It stops when it holds the shield's foot
  with those five tiles: 40 px a tile on the first city's landings, for a
  foot 16 tiles deep, where a citizen is 68 px and the hull 520 px long,
  and 32 px a tile on the second's, for a foot 22 tiles deep, where a
  citizen is 59 px. The black's
  edge comes in at a quarter to two fifths of a tile a second on each side
  during the march (the frame goes from 66 tiles deep to 26 on the first
  city's medium landing and from 91 to 32 on the second's large in its 75
  seconds), so on average the half tile a second keeps the frame on the
  black. The black is faster in the first seconds (on 160 by 90 it holds
  25% of the ground at the march and 47% fifteen seconds later), so there
  the frame falls behind it and shows more of the horde for a few seconds,
  and catches up as the black slows. So the
  siege is seen nearer than the expedition, and the horde is never more
  than about 70% of a frame.
- **Leaving** runs the reveal backward and shorter, in about 4 seconds from
  wherever the frame is: it closes on the deck as the horde's black reaches
  the ground the city stood on. Before the first step the hull sinks for 5
  ticks and rises (section 7).
- **During the move** line weights hold (a composed drawing's contour goes
  by its size, section 2), and figures add and drop parts whole, on a tick
  (section 5). Lettering is lifted in one drawing at the start and set in
  one at the end, at its proper size, and is never scaled. No more than 5%
  of the screen changes brightness sharply between two frames.

## 13. Finished, and where the screen is today

"Roughed in" means the thing is on screen and tells the truth about the
world. "Finished" means the art director has signed the checklist below
against a capture. A roughed-in drawing may merge when its issue says that is
its scope; it stays on the art backlog until it is finished.

### The checklist

Hard items hold a `look` pull request. The others become follow-up issues.

Hard:

1. Nothing stands in for art: no plain geometric shape where a drawing
   belongs.
2. Every new stroke comes from the pen or a signed sheet, at one of the
   five weights. A sheet's contour between 60 and 100 px tall is between
   two of them (section 2).
3. Fills are wash, spot black or paper. No gradient or soft edge outside
   lamplight's three steps.
4. It reads at 1920: the full frame shows at a glance what the change is
   for, and its lettering is at the sizes of section 11, none of it under
   20 px.
5. The palette rules hold: citizens own saturated fills, the monsters' red
   is on every alert and awake monster drawn singly and on nothing else, and
   the darkest tenth of the frame is the city, the horde or monsters that
   are awake, a den's mouth, and lettering. Packs at rest are drawn at rest
   (section 6).
6. Lettering keeps to section 11: only what may be lettered, in the four
   corners and on the map as that section has it.
7. No edge follows the tile grid in steps.
8. It is staged in the round (section 4): on a landing the halves test
   passes, nothing is drawn side-on as a lane, and no rank, file or front
   is in frame.
9. Every citizen in frame can be found, in full or as an outline. Every
   awake monster drawn singly can be picked out at 1920 without a crop,
   from what is behind it and from its neighbours, the smallest included.
10. The first glance at 1920 lands on the fights, the citizens and the
    monsters coming for them, and on lettering last. No lettering outweighs what it labels: a tag is never
    taller than its figure, and labels or empty ground never take more of
    the frame than the drawing they belong to. A frame that fails this
    fails the look pass, whatever else holds.
11. The map sits back. Places at rest have their 45% ink outlines. Terrain
    follows the weights and ink strengths in section 8. Ground marks stay
    at or below 45% ink (section 2). In
    the squint of a peace frame (section 4) the dark knots are the city and
    the fights.
12. No two bodies of a pack are one drawing at one offset (section 6).
13. Every body and place in frame is drawn from a model sheet signed in
    colour and in black, at 240 px and at landing size (section 2).
14. Nothing on a body under 60 px is thinner than 2 px. A swarm's heap is
    measured on its shared outline.
15. A citizen reads as an armed fighter its owner would be glad to have, at
    40 px and at 240 px.

Soft:

16. The silhouette test passes for any new body, at 12 px in solid black.
    No brute or elite can be taken for a den, a crag, a heap or a standing
    stone, and no crest for a flame (section 6).
17. A new state has a pose, and a new blow has all its beats: coil, contact,
    hit-stop, follow-through.
18. Variation: no stamp repeated with only its size changed, and no crowd in
    step or in a grid.
19. Ink behaves as ink: thrown along the blow, wet then spreading then dry.
20. Night is drawn in masses with rims toward the lantern.
21. The frame has one lead and every fight in it has a focus (section 4),
    and a squint finds them.
22. The capture was looked at in day and night, at 1920.
23. Monsters are in packs and swarms, every pocket in frame has one, and
    none stands idle facing nothing (section 6).
24. A third of a landing's ground is quiet, in stretches 240 px wide or
    more with no mass, place, pack or path in them, and its pockets have
    edges a viewer can point to (sections 4 and 8).

### What meets this today

The citizen was redrawn on #612 to section 5 as it now reads: 4.5 heads tall,
its head, coat and weapon in three steps each, four families and four crests,
in the drawings section 5 lists, drawn from `lookdev/citizen-sheet.ts` and
`lookdev/citizen-rig.ts`. Its standing drawings were signed on #612's pull
request. Its blows, walk, limp and hurt drawings were redrawn on #613, and
the look pass on that pull request decides them. The citizen it replaced, with a cloak and four hats, was
signed on #557, #578 and #590, and that signing does not carry over. The
monsters were checked on #583, the same day, at 240 px and at landing size,
in colour and in black and in rest, alert and awake ink, drawn from
`lookdev/monster-sheet.ts`. The places, trees and rocks were checked on #580,
5 December 2026, the same way, drawn from `lookdev/place-sheet.ts` at full
ink. A place at rest is not signed yet (#582). The live deck and landing draw
citizens from their sheet, including the heads aboard and the figures redrawn
over cover. The live figures use registered fills. The world supplies the
weapon family and the levels of the worn coat and weapon. The headgear
follows Hitpoints level. An empty coat slot draws the tunic, and an empty
weapon slot draws the family's starting weapon.

| Drawing                                       | 240 px            | Landing size            | What decided it                                                                                                                                                                                   |
| --------------------------------------------- | ----------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Citizen standing, four families, three steps  | signed (#612)     | signed (#612)           | The second look pass on #612's pull request, for the standing sheets and the growth steps.                                                                                                        |
| Citizen's walk, blows, hit, fall and down set | not signed (#613) | not signed (#613)       | Redrawn on #613; the look pass on its pull request decides. `take` (#658) is with them: its frame moved on #613 so it passes the same checks, and the maul and spear trail up behind on it.       |
| Citizen's limp                                | not signed (#665) | not signed (#665)       | Two drawings with the weight on the near boot and the far boot trailing. Drawn on the live landing below 30% life while stepping.                                                                 |
| Citizen's stoop                               | not signed (#665) | not signed (#665)       | The citizen bends at the waist with its weapon forward. Drawn on the live landing below 30% life while idle.                                                                                      |
| The four crests, at both helm steps           | not signed (#612) | not signed (#612)       | Redrawn on #612.                                                                                                                                                                                  |
| Aboard: head, headgear and collar             | not signed (#612) | not signed (#612)       | Redrawn on #612, at all three head steps.                                                                                                                                                         |
| Citizen at deck size, 96 to 120 px            | not signed (#612) | not signed (#612)       | Redrawn on #612, with the brow and mouth on the helmed face and the mark on the shield or the surcoat.                                                                                            |
| Hound: lying, head up, stand, stalk           | signed            | signed                  | A dog at 25 px in all three inks. Lying is one low shape with the head down, and stalk is low and long.                                                                                           |
| Hound: lunge                                  | signed            | signed                  | Forelegs together reaching and hind legs together trailing, with paper in the open jaw.                                                                                                           |
| Hound: the four walk drawings, hit            | signed            | signed                  | Diagonal pairs. On hit the head is thrown up and back and one foreleg is off the ground.                                                                                                          |
| Hound: three builds, the leader               | signed            | signed                  | At 25 px in black the tail tells the builds apart in every pose. The ridge's teeth show in black on a leader a head taller.                                                                       |
| Brute: lying, head up, stand                  | signed            | signed                  | Belly off the ground, the forearm in black, a row of teeth. Lying is a wedge with the shoulders high, and it holds in rest ink.                                                                   |
| Brute: rear, the blow's contact               | signed            | signed                  | The spine is tipped back past upright, with both arms bent over the head and paper round each. On contact both fists are on the ground ahead of the head.                                         |
| Brute: the four walk drawings, hit            | signed            | signed                  | A knuckle walk. On hit the body is thrown back onto one foot.                                                                                                                                     |
| Mite: two walk drawings, three builds         | signed            | signed                  | A beetle at 21 px, with its shell in black when awake.                                                                                                                                            |
| Swarm heap of nine                            | signed            | signed, as a heap       | One ring round the shared outline, and the citizen inside can be found. Its inside is not held to 2 px (item 14).                                                                                 |
| Elites: the crest on hound and brute          | signed            | signed, at 60 and 80 px | One ribbed sail in red-brown that follows the back in every pose. At 80 px the brute elite is past the size the 2 px rule covers.                                                                 |
| The kill's cut points                         | signed, as marks  | not drawn at this size  | Two cuts on a hound and three on a brute, each across the trunk, in every pose.                                                                                                                   |
| Dens, three builds                            | signed            | signed                  | Barrow, saddle and cliff differ in black. The mouth and its three pairs of eyes read on the earth wash, and stones, growth and the mouth break the foot.                                          |
| Piles, five builds                            | signed            | signed                  | A wheel, a crate, a pipe and a bent plate on rubble, each named at 60 px wide.                                                                                                                    |
| Seams, five builds                            | signed            | signed                  | Ore shards break the outcrop's top, so a seam is not a ridge rock in black. The vein's ink line and the shards are #581's.                                                                        |
| Chest, shut                                   | signed            | signed                  | A banded box under a domed lid on a rise.                                                                                                                                                         |
| Chest, open                                   | signed            | signed                  | The shut lid stood up over a dark opening the box's width. In black it is the shut chest with a dome above the box, 38 px tall against 30. The opening is narrower than the box's outline (#581). |
| Shrines, three builds                         | signed            | signed                  | Stele, house and capped post, each with a dark niche. The bowl reads as a stone (#581).                                                                                                           |
| Wrecks, three builds                          | signed            | signed                  | Leg, cabin and drum, with torn edges and a black hole in each.                                                                                                                                    |
| Pines, eight builds                           | signed            | signed, own height      | Three tiers, two that lean and one with a bare side. Each is drawn at its build's own height, 20 to 36 px, where its notches are 3 px or more.                                                    |
| Rocks, five builds                            | signed            | signed                  | Boulder, slab, crag, pair and tooth at 45% ink, with the crest drawn through them.                                                                                                                |

On the same round's still of the whole landing, the rest of the plate:

| Part                                    | State                                                                                                                                                                                |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Paper, lettering, the corners, the city | Pass. The paper's pale fibre streaks want half their strength.                                                                                                                       |
| Ground                                  | Roughed in. Ridges are faint combs, paths are ruled dashes, the river is one width and the ford is not drawn. #531.                                                                  |
| Woods                                   | Roughed in. A row of trees along the near edge with a lawn behind reads as a paddock. #531 and #535, to section 8.                                                                   |
| Elites, nests, seams, chests            | Roughed in on the still. Old pen drawings beside sheet bodies, two manners on one plate. The elites are on the monster sheet now (#583), and the rest are on the place sheet (#580). |
| Fights                                  | Roughed in. The first read is names and numbers over the bodies (#538), with the old thorns and hatch patches (#530).                                                                |
| Night, the horde, 150 citizens, motion  | Not looked at on the sheets.                                                                                                                                                         |
| Motion on `main`                        | Roughed in. Bodies, tags and numbers move on every frame and ink 12 times a second. #564 to #570.                                                                                    |
