# Idlin: the art bible

This describes the earlier viewer. See [Orchard art direction](decisions/0080-orchard-lock.md)
and the [art catalogue](../orchard/CATALOGUE.md) for the redesign.

This is the standard every `look` change is drawn to and signed off against.
The art director owns it ([AGENTS.md](../AGENTS.md), section 2) and changes it
by pull request like any other doc.

**The landing is moving to a lit 3D scene** ([decision
0078](decisions/0078-a-lit-3d-landing-through-the-cabinet-projection.md),
the plan on #945). It is the viewer's default (#977), with the 2D landing
behind `?2d`, and this page is to be rewritten to the look as built.
Until then a look pass judges by the ten checks on #945 and the same-size
comparison with its three game-view references, not by section 13's
checklist. The rules every brief in the #945 plan carries (values, exposure
order, form, size, haze) stand over anything below that disagrees.

Retired now, by heading:

- The second paragraph of this opening, on the 2D redraw.
- Section 1's sentence on flat, saturated colour in three tones with a hard
  shadow.
- Section 2, The pen, all of it.
- In section 3, the flat three-tone fill rules and the horde's ink, paper
  and hatch rules.
- In section 4, under The projection, the bullets "Figures are full figures"
  (sheets set on the ground) and "Shadows fall east" (the flat hard-edged
  shape). What comes forward and Depth and cover, as drawing-order rules.
  The need behind them stays: a citizen is never lost behind something.
- In section 5, Construction, and the "What is drawn" column of the Sizes
  table with its rule on parts dropping in and out during a zoom.
- In section 6, the drawing rules for hides, and The raider rig.
- In section 8, the rules for stamped pieces and their flat shadows.
- In section 9, How ink moves and Drawings not on a sheet yet.
- Section 10's ink effects.
- Section 13, the checklist and What meets this today.

Kept until the rewrite: section 1's cabinet cutaway, the fixed bearing and
the 40 px citizen; the projection's numbers, the camera rule and Freedom in
section 4; the heights in section 5's Sizes, and Poses as what a pose has to
say; section 6's families, their three states and the elite's crest as a
silhouette; section 7's build, districts, winch, upgrades, growth and how
the shield behaves; section 8's biomes; section 9's On the tick; section 11,
lettering and the corners, apart from the plate paper's brightness; and the
base hues in section 3, with Light by phase as intent.

It is written for the game Idlin is becoming: a machine city that walks the
world on legs, stops at generated landings, and sends its citizens out to
farm and fight before a horde arrives (#331). A citizen is a chatter's
character and carries the chatter's username. Most of what is on screen today
was drawn before this page existed and does not meet it. Section 13 says what
does and what does not.

The viewer is being redrawn as a painted cutaway in one cabinet projection
([decision 0063](decisions/0063-painted-oblique-cutaway.md)), and its
palette, light and city were picked on #834. Sections 1 and 3 but for the
horde's ink, paper and hatch rules, section 4's Freedom, The projection and
Depth and cover, the citizen's heights in section 5's Sizes, the hides in
section 6, section 7 but for the shield, and the colours and shadows in
section 8 are written for that look. The horde's ink rules in section 3,
What comes forward in section 4, the shield in section 7, and the rest of
sections 2, 5, 6 and 8
to 12 still describe the engraved plate that came before it, and are
rewritten as their pieces go live. Where they disagree with the rewritten
parts or with decision 0063, the rewritten parts win.

Sizes are in frame pixels at 1920 by 1080. The viewer watches the stream on a
desktop at that size, and everything here is drawn and lettered to be seen
there. Every check on this page is made on the 1920 frame. A smaller window
shows the same frame scaled down, and nothing is sized for one.

## 1. The look

Idlin is a painted cutaway of a walking city and the country it has stopped
in, drawn in one parallel cabinet projection on a fixed bearing
([decision 0063](decisions/0063-painted-oblique-cutaway.md)). Colour is
flat and saturated, in three tones a material, under one warm light from
the west that throws a hard cool shadow east from everything that stands
(section 3). The city is the largest and most detailed thing in every
frame: a plated hull on heavy legs with its near side cut open to show two
floors of rooms, houses stacked on its deck, a lantern tower, stacks and
smoke (section 7).

A landing is a map to explore, seen from the south and above. The ground is
green meadow, sand paths, blue water, grey-lilac rock and wood. The city
stands inside it. Citizens go out in every direction, each one a full
figure about 40 px tall in its own dye, and there is a pack round every
place worth walking to. Monsters are dark hides told apart by family:
umber spiders, slate hounds and oxblood brutes. From the sighting the
city's lights come on, the land the horde holds goes to dusk from the land's
edge on every side, the horde stands on it as near-black bodies with orange
eyes, and by the march the lit city is the brightest thing left
(sections 3, 4 and 7).

What is lettered is plain: usernames, numbers, item names and a few labels,
on cream plates in dark ink (section 11).

A landing is drawn at two scales. The country and the city are drawn at the
tile's scale, which changes with the camera. Citizens, monsters, places,
trees and rocks are pieces set on the map at the figure's scale, and a
citizen out on a landing or aboard the parked city is 40 px at every
camera (section 5).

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
  - `bridge`: closes a gap for a ring grown round the body. The monsters
    of section 6 have no ring, so none of them carries one.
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

The palette and light were picked on #834 from four mockups of the live
landing. The values below are that mockup's and may shift a step when a
capture needs it. The rules do not.

### Standing rules

- **Three flat tones a material:** shade, base and lit. A face toward the
  light takes the lit tone and a face turned away takes the shade tone. No
  gradient runs across a face, and nothing has a soft edge but the three
  steps of the lit pool (Light by phase, below).
- **The ground sits in the middle values.** A dark outline and a bright dye
  both hold on it. Name plates are the lightest flat shapes on the map.
- **Dyes are the citizens'.** A citizen's dye is carried on its coat,
  sleeves and legs. The deck and the rooms of the cutaway are warm mid-dark
  wood so every dye reads against them. Roofs are red, teal and gold only
  and start above head height.
- **Dark hides are the monsters'.** A monster's hide is umber, slate or
  oxblood by family (Citizens and monsters, below), and no dye, roof,
  banner or ground colour is that dark. A pack's eyes and wounds are red
  (`#e0142d`), and nothing else on the map uses that red. The horde's eyes
  are red-orange (`#ff6a2a`, `#ff8a3a`).
- **Contrast.** Lettering on its plate: at least 7:1. A figure's outline
  against the ground under it: at least 4.5:1.
- **The thumbnail.** Scale a frame to 640 wide. The citizens out can be
  counted by dye and plate and the packs by their dark hides. A palette change
  that loses either is wrong, whatever it does at full size.
- Water is never the largest flat colour in a frame.

### The ground

| Part                         | Colour               |
| ---------------------------- | -------------------- |
| open meadow                  | `#93bf55`            |
| pockets                      | `#9cc65c`, `#89b64e` |
| ground outside the districts | `#77a646`            |
| deep grass                   | `#68a344`            |
| path                         | `#ead39a`            |
| shore                        | `#f0dca2`            |
| water, and its edge          | `#2f8fd2`, `#c6ecf7` |
| wood, dark wood              | `#4e8d3e`, `#3d7836` |
| ridge top, ridge fall        | `#cbbba2`, `#8a88a2` |
| den earth                    | `#9a6c48`            |

Standing things, as shade, base and lit:

| Thing | Tones                           |
| ----- | ------------------------------- |
| leaf  | `#2f7a34`, `#4ea544`, `#8fd46a` |
| pine  | `#1f5f3c`, `#2f8a52`, `#5cbf78` |
| rock  | `#7e7a86`, `#aaa6b0`, `#dcd8de` |

These are the first biome's. Another biome changes the ground table and
keeps the rules (section 8).

### Citizens and monsters

| Dye     | Shade, base, lit                |
| ------- | ------------------------------- |
| amber   | `#a8481a`, `#ee7a2c`, `#ffb062` |
| red     | `#8e1a26`, `#d8323a`, `#ff7a72` |
| mustard | `#a87c0c`, `#f2c133`, `#ffe27e` |
| green   | `#17704a`, `#2fae6e`, `#7ae0a6` |
| blue    | `#1d4ea6`, `#3a7ee8`, `#8cbcff` |
| plum    | `#5e2a86`, `#9a4fd0`, `#cf9cf5` |

A citizen's iron is `#3f5866`, `#7493a2`, `#bcd0d8`. Every dye stays
apart from every hide tone, and plum, once the dye nearest the monsters,
is checked against each one (`landing.test.ts`).

A monster's hide on the live landing, by family, from its darkest tone to
its top. A pack at rest or in a fight is drawn in these:

| Family       | Hide                                                  |
| ------------ | ----------------------------------------------------- |
| spider       | `#1e1614`, `#33241e`, `#4a362c`, `#5c4535`, `#6e5444` |
| hound        | `#141820`, `#262e3c`, `#3a4556`, `#475670`, `#566a90` |
| brute, elite | `#1e1216`, `#3a1e25`, `#552c36`, `#74404c`, `#9a5c68` |

The horde's hides are near-black, the family told by a tint. Their base
is spiders `#281c18`, hounds `#191f2a` and brutes `#2e1a1f`, over a shade
of `#141218`, with an outline of `#0e0c12`, a warm rim of `#a8723f` 2 px
wide on the west side, toward the light, and red-orange eyes (`#ff6a2a`
in a `#ff8a3a` rim) with a glow no wider than 2 px. A spider's one big eye
shows only its middle, in `#d8582a`, with no glow, so a swarm reads as
spiders and not as a string of beads. The spiders' and
hounds' bases are a step darker than the art brief's `#2a1e1a` and
`#1f2632`, so a body on the fen's or the pinewood's dusk woods is still
2.5 times darker than the ground under it.

The land the horde holds is the same land at dusk, with nothing laid over
it: the ground, the country and the scenery on it are drawn through one
colour matrix (`DUSK` in `palette.ts`) that cools, greys and darkens them,
and the trees lose their lit tone. On the meadow the open ground comes out
`#53604b`, woods `#35463b`, water `#284566`, paths `#656356` and the
ridge's top `#565652`, and the open meadow is about four times as bright
as the held. On held land the trees' ink line goes to `#253129`, near
the dusk woods, so a forest there is a quiet mass. At the front the land
steps down in two flat, hard bands
about a tile wide, a third and two thirds of the way to dusk, with no line
or glow. At the sighting the dusk doesn't fall on the held land all at
once. Ground of the map goes to dusk on the tick the black takes it, the
rim at the sighting. The country past the map is swept: the dusk comes in
from 34 tile widths out (as drawn) toward the open ground over 3.6
seconds, steps and all, and the country is drawn by day until the sweep
reaches it (`duskOf` in `landing/black.ts`).
The country the widest camera shows lies within about 30 tile widths of
the open ground, so in frame the sweep starts at the frame's edge. The
colour past the country's bitmap goes to dusk over the sweep's first
quarter. From there on the dusk is the black's own front. The lookdev scenes keep an opaque black of `#1c1626`. The
drawings in `lookdev/c-monster.ts` are made in a violet ramp, and baking
maps it to the hides above, so the monster sheet shows what the live
landing does ([decision 0076](decisions/0076-dusk-land-and-dark-horde.md)).

### The city

| Part        | Tones                           |
| ----------- | ------------------------------- |
| iron plate  | `#24485a`, `#356f86`, `#5aa0b8` |
| belly       | `#16242c`, `#22394a`, `#335166` |
| brass       | `#9a6a1c`, `#e0a53a`, `#ffd677` |
| planks      | `#8c5f34`, `#b9824a`, `#dcaa6c` |
| room wood   | `#5a3a26`, `#8a5a38`, `#c98d58` |
| strake      | `#c4532f`                       |
| roofs: red  | `#8f2d22`, `#cf4b34`, `#f0775a` |
| roofs: teal | `#1f6f6a`, `#35a597`, `#6fd2c2` |
| roofs: gold | `#a8721a`, `#e3a631`, `#ffd26a` |
| smoke       | `#a9a7b8`, `#e6e3dc`, `#ffffff` |
| window      | dark `#253645`, lit `#ffd77a`   |
| fire        | `#ff6a1a`, `#ffb43a`, `#fff1a8` |

Walls are cream, brick and timber. The city keeps these colours on every
landing and in transit.

### Light by phase

The light follows the landing's phase, which is the simulation's. Nothing
about it runs on a clock of its own.

- **Until the sighting: day.** One key light from the west, a little south.
  Shadows are as section 4 has them. Windows are dark.
- **From the sighting: the city's lights come on,** in a run from the stern
  to the prow over 5 seconds. Windows are lit, about two in three and the
  same ones each time for a seed. The knee lamps, the lamp strings and the
  lantern tower's glass take the brass lit tone, each with one flat
  hard-edged halo. The furnace doors and the forge show fire, and embers
  ride the smoke as dots that change with the smoke's drawing. The map
  keeps its day colours.
- **From the march: the pool.** The open ground inside the black's edge
  takes a warm wash centred on the city, in three flat steps with visible
  edges. It lies on the ground only, under figures and plates. Each citizen
  out has a disc of lamp colour about a tile across at its feet, and where
  several stand together the discs join into one shape. The lit city
  against the black is the strongest contrast in the frame.

A landing has no dusk or night grade. Both were mocked up on #834 and
turned down: a light map over the whole ground put monsters, figures and
terrain at the same value, and at night the pockets and packs could not be
seen. A night landing is not designed.

### The horde

The horde is the landing's clock. A landing has seven phases (#413 sets
their rules and times), and the plate is a different picture in each.
What each phase shows still holds. On the live landing "the black" is the
dusk land of Citizens and monsters, above, and the horde is drawn on it
as bodies in the horde's hides (`horde` in `landing/black.ts`). The ink,
paper and hatch rules in the list below the table describe the engraved
plate and wait on #779.

The horde thins with the distance behind the front, and the sim's front
and gather decide where it stands and how many there are. Bodies are
drawn at the figure's scale at every camera, so the groups are spaced and
sized on screen, at the camera of the moment, from each body's drawn
width (`horde` takes the tile's width in pixels):

- **Up to three tiles back, clumps** of 6 to 20 bodies, holding as many
  as fit, at most four and a half tiles wide on screen (or one body,
  where the ring runs aslant and a body is wider than that), with at
  least 52 px of bare ground between them, or four and a half tiles at
  the sighting and a tile and a half by the march if that is wider. As
  the ring closes, clumps drop out by halves, so the bare edge runs from
  its least to about twice that. No run of bodies along the front is
  longer than six tiles as drawn.
- **Behind the clumps' drawn back edge, packs** of 3 to 8 round a brute
  or a hound leader, standing on a loose spiral round it, at least eight
  tiles and 150 px apart. They are the gather's clock: three round the
  landing at the sighting, up to 24 by the march.
- **Further out, walkers**: one pack to a ray, ten rays, at least 15
  tiles apart, always walking in. Each comes in far out a body at a time
  and goes the same way as it nears the packs, and the next comes in
  behind it. Nothing out there stands still.

The mix is about six spiders to three hounds to one brute. Spiders go as
swarms of four to six, each drawn as one picture. Hounds come in their
three builds, which the hounds of a group take in turn, and brutes lead
packs; no body is scaled. Every body faces the city, give or take less
than half an octant, and walks on its own frame while the front moves;
while it holds, each stalks, stands or shifts its weight by its own hash. A frame draws at most 400 horde pictures, a swarm
counting as one.

Each body keeps to one line out from the city, set by its place in its
group against the map's border, and follows the front along it at no more
than 0.3 tiles a tick, never backing out. A group that is coming or going
gains or loses whole bodies, the middle of a clump and the leader of a
pack first, with only one body at a time part faded, and a body under
an eighth there is not drawn. At the sighting the
front walks in from two to eight tiles past the land's edge, so the
horde comes in on every side as an uneven front, and the camera has
already widened to the whole landing to show it. Each group comes in
behind the dusk's sweep, gaining a body at a time over two seconds from
when the sweep reaches its near edge, so the horde arrives as bodies
joining their groups, never as a ring of half-faded ones.

| Phase                | What the plate shows                                                                                                                                                                                                                  |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Peace             | No black. The map runs to the rule and stops as an unfinished drawing does: in its last two tiles the washes end and the lines trail off into bare paper. Packs are at rest in their pockets.                                         |
| 2. Scouts            | The same map with scouts on it, in ones to threes, coming in from the rim's gaps toward citizens.                                                                                                                                     |
| 3. The front gathers | Black comes in at the gaps and spreads along the land's edge on every side. It deepens from one tile to six (seven on the second city's landings) as the horde gathers, and its depth is how a viewer tells how near the march is.    |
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
  name tag there keeps its plate and its tab, and a tag at rest is
  set in paper at 60%.
- Citizens at the shield and running in keep their full colours. From the
  march on the city's lantern is at the accent at full strength.

## 4. Staging and the projection

### Freedom

A landing is a map to explore, with the city in the middle of it. Nothing on
it is staged as two sides facing each other across a line, and no frame has
the city at one end and the enemy at the other.

- **The city stands inside the map,** with 25 tiles or more of ground
  beyond its planted feet on every side, measured on the north from the
  end of the lee behind the houses, on every landing. The lee's two
  columns behind the lantern tower and the stacks run on into that
  ground, and citizens go round them. Section 7 has the sizes.
- **The ramp comes down east, west or south.** The generator picks the
  side. No drawing assumes one. The north side is behind the city
  (Depth and cover, below).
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
- **The horde is the clock** (section 3). It closes from the land's edge on
  every side. It is never the enemy line.
- **The shield is held in the round.** In the siege citizens fight at the
  shield's foot in ones to fives, on at least three sides of the city, with
  three tiles or more between one group and the next. No group stands in a
  row, and the groups never join into a line round the shield. Which side
  of the foot they stand on is the simulation's rule
  ([slice.md](slice.md), section 1).
- **The halves test.** Cut the frame in half through the city, across and
  then down. Each half has citizens, monsters and something to take. If one
  half is ours and the other is theirs, the frame is staged wrong.

### The projection

Everything is drawn in one parallel cabinet projection on a fixed bearing
(`landing/project.ts`): east to west is true, height is true, and a tile
north is 0.47 of a tile up the screen and 0.18 to the right. It is not an
isometric projection: there is no diamond and no grid turned on its corner.
The same projection runs from the transit deck to the widest landing. The
camera only moves and eases in or out; it never turns or tilts.

- **Figures are full figures.** Citizens, monsters, places, trees and rocks
  are sheets drawn for this bearing and set on the ground at their feet, at
  the figure's scale (sections 5, 6 and 8).
- **The city is built in the projection** from its plan and heights, at the
  tile's scale (section 7).
- **Shadows fall east.** Everything that stands casts one shadow along the
  ground, away from the light: a flat, hard-edged shape in `#1f2a4a` at
  30%, as long as the thing is tall. A wood casts one shadow for its mass.
  The city and each of its legs cast theirs. Shadows are drawn on the
  ground, under every figure. No blur.
- **The camera** keeps every citizen in frame with ground beyond them, and
  keeps the city's highest point and its outermost feet the same way. It
  has no fixed offset.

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
  have woken, standing with their red eyes open, strokes,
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

- Things lower on the screen are in front. Everything that stands is sorted
  by its ground anchor. The city is drawn whole, after the monsters and
  places that stand north of the hull and before everything else, so
  nothing of it is ever over a citizen. A figure aboard sorts with the
  ground at the hull's near edge.
- Until posts aboard (#842) keep citizens on the open deck, the live
  landing draws the simulation's eight deck rows over the open deck south
  of the houses, rows 3 to 8, and blends them back to the ground down an
  east or west ramp.
- **Nothing changes opacity, and nobody is redrawn as an outline** (decision
  0063). A citizen is drawn once, in full, where it stands.
- **Nobody stands behind the city.** The ground north of the hull that the
  drawn city covers on this bearing is the **lee**. It is closed ground and
  belongs to the city: nobody walks there and nothing is laid on it
  ([slice.md](slice.md), section 1). A thing h tiles high
  covers h / 0.47 rows north of its foot, so the lee is 16 rows deep behind
  the houses and runs on to 30 rows in two columns 3 or 4 tiles wide, behind
  the lantern tower and behind the stacks. Pockets north
  of the lee show above the skyline.
- On the one ground row behind the deck's far rim, and behind a room's wall
  or a leg aboard, a citizen may be covered up to the hip for the tile it
  takes to pass. Head, shoulders and plate stay clear.
- Trees and rocks stay inside their footprints where a citizen can walk, so
  they never cover one.
- A monster is never drawn over a citizen. Where the two overlap the
  monster is drawn first, wherever their feet are.
- A citizen standing or fighting on the ground stands clear of the bodies of
  the monsters round it, so its weapon reaches into what it strikes and both
  figures read. It is drawn up to 160 px off its place, out to the rim of a
  heap if it must, and within 12 px of what it strikes. Where nothing clear
  is in reach, as in a heap of mites, it wades in among the bodies behind
  it, with at most a quarter of its figure over nearer ones. No citizen's
  feet rest on a monster's back: one behind a body stands 10 px or more up
  from its back as drawn. Citizens round one monster or one heap each take a spot of their
  own, two thirds of a drawn figure (27 px) apart or one clear behind the
  other, and keep off workers, takers and the downed. One who falls lies
  where it fell, unless that is on a monster's body or another citizen,
  and then it is eased off to the nearest clear ground. A citizen walking
  past a heap steps round it and goes back to its path once that is clear. A spot holds
  while it stays clear and in reach, and a move to a new one is at most
  10 px a tick, drawn as walking, not sliding. A monster biting a citizen
  that stands off turns toward where that citizen is drawn. Name plates and
  blow numbers keep off each blow's striker and target
  (`landing/standoff.ts`).
- A swarm is one drawing. Where a citizen stands among it, all of it is
  drawn behind that citizen.
- A figure may cover up to a third of its neighbour. No citizen's head is
  covered by another citizen: two on a tile stand half a tile apart, east
  and west of each other.
- Smoke is drawn behind every figure and every plate.
- A thing in the air is drawn above its shadow, and the gap between the two
  is its height.

## 5. Figures

A citizen is an armed fighter in its chatter's colours. It stands upright with its weapon up. What it wears is what the simulation says it wears: its head is its Arms, its body is its coat and its weapon is the one it holds ([slice.md](slice.md), 3.1). The name picks only its colours, its hair and its crest. A look pass checks a citizen against this paragraph first, from the seat of a viewer who owns one, and against the measurements below second. A citizen that meets every measurement and still reads as a toy, a child or an old man has failed.

A citizen is a set of solids on one skeleton (`packages/client/src/citizen/`), turned to each of the eight facings and projected, so every facing, the back views included, is its own drawing. It is drawn at every size from that one model, with more of it shown the larger it is.

### Construction

Sizes are at 40 px, the landing size. The figure is 250 units on its model, 6.25 units a pixel at 40 px.

- 3.5 heads tall, from the feet to the top of the head. The head with its hair is 72 units, 11 to 12 px. Not a child: 2.5 heads is the limit this figure keeps away from. In mail and plate the head sits down between the pauldrons, so an armoured citizen is shorter (about 230 units in mail and 248 in plate, to the top of the helm) and its rank is carried by width.
- **The stance.** The legs stand apart by at least a leg's width in every coat and every facing, wider as the armour bulks up: the hips are 36 units apart in a tunic and 68 in plate, and the boots' outer edges 1.8 heads apart in mail and 2.2 in plate. Each leg is 4 px wide or more, with daylight between the two from the hip down. Fists are 4 px, closed round what they hold; mail's gloves and plate's gauntlets are a little bigger.
- **Tunic and jack.** No coat: a shirt in the first dye, belted, that ends at the hip with no flare and no hem band, over trousers two steps darker, with soft boots that have a toe, a heel and a cuff. The cape is cut to the small of the back and is narrower than the shoulders. A coat under item level 20: a padded jack in the first dye ending a little lower at the hip with a straight edge, over the same trousers, with a leather shoulder on each side and no cape. The second dye is the belt, and on the jack also the shoulders' rims. Shoulder joint to shoulder joint is 2 head widths in a tunic and 2.2 in the jack.
- **Mail and plate.** From item level 20 the body is heavy armour enamelled in the first dye. The breastplate is a block 2 heads wide and 1.2 deep in mail, 2.3 and 1.4 in plate, a little forward at the breast so its depth shows in E and W, with a stripe of the second dye down the front and a raised spine in it down the back. The pauldrons are flat-topped slabs 0.8 of a head across in mail and 1.1 in plate, 2.7 and 3.1 heads across the two, rimmed in the second dye in mail and brass in plate. They are shallower front to back than across and set back on the shoulder, so that in E and W the breastplate stands forward of the near one. Their tops come to the chin in mail and the eye slit in plate. A steel gorget rings the neck, its rim just under the pauldrons' tops, lower at the front in mail so the face shows. Below the belt, short tassets a step darker than the breastplate hang straight to mid-thigh, round the front and the hips in mail and over the front of each thigh in plate, where a tail of three lames covers the seat. Mail has steel arms and legs, a steel greave between the knee cop and a leather boot cut at the ankle, and leather gloves. Plate enamels every limb, the vambraces and greaves a step darker than the rerebraces and cuisses, with steel knee and elbow cops, steel gauntlets and sabatons in the darkest step on thick soles. No backpack, chest emblem, studs or skulls.
- **The head is Arms.** Under 15: hair, with a bandana in the second colour knotted at the back. From 15: an iron helm, its crown rounded and narrowing to the top, with a lip over the brow and cheek guards to the jaw, and one lame round the back over the neck. From 45 the lip and a band are brass. In plate the helm is closed, with a dark slit across the eyes and a brass lip; below plate it is open at the face. The helm that shows above the pauldrons is no taller than it is wide, and at most 9 px at 40 px. The crest sits on the crown with no post, on a comb that runs down the back of the helm to the neck guard. Its top stands at most 0.4 of a head over the crown, 0.6 in plate, and from the side it covers at most 0.6 of the helm's area, so steel shows round it. It is one of four shapes by id: 0 the comb raised into a low arch of horsehair along the crown, from over the brow to the back of the crown, tallest at the crown, its top cut into strands brushed back, 1 a brush across seen edge on, 2 a horsehair tail swept back, and 3 a pair of feathers. Each can be told from the others in black.
- **The hair is one of eight cuts**, picked by the name: crop, topknot, tail, spikes, bob, mohawk, braids and curls. Each is told apart from the others in black on a bare head at 40 px.
- **The face** is skin with the brow's shadow over two ink eyes and nothing else under 96 px. From 96 px a short stroke marks the nose. No beard, no bald head, no stoop, nothing old.
- **The weapon is its family and base**, three drawings a family. Blade: 1.4, 1.75 and 2.1 heads from the guard to the tip, with a small round shield, a larger one and a pointed one on the far arm. Maul: a wooden head 50, 62 and 70 units across, banded in leather, then iron, then brass. Spear: 1.2, 1.35 and 1.5 times the figure, with a pennon in the second colour from the second base and a winged head on the third. Bow: 2, 2.4 and 2.8 heads from tip to tip, with a quiver on the back. The third base has brass fittings on the guard, the bands and the ferrule.
- **The rarity is on the weapon's business end**: the blade's face, the maul head's faces, the spearhead and the bow's limbs, in three tones built from the loot colours (section 10). Magic `#24466e` `#3e70a2` `#7fa8d4`, rare `#9a6a0e` `#d79a1e` `#f5c95a`, unique `#93391a` `#d9622b` `#f59a62`. A common weapon is plain steel, or the maul's own wood. A unique also flies a streamer in its tones, 2 px wide and 6 px long, tied under the business end.
- **The carry: each family reads in black.** The blade points up and forward from a hilt at the chest, over a shield held low and forward on the far arm, so that in black the blade and the shield are two shapes. The maul's head is forward of the lead shoulder and above it, with the haft across the body from the low right hand to the left one; the head stands clear of the body's outline by 2 px, and it is never held flat across the chest. The spear stands upright with its butt by the right boot and its head above the crest. The bow is held out in the lead hand, its limbs clear of the body's outline above and below the hand and the string showing, with the quiver's fletching over the far shoulder. Every weapon is clear of the head and crest by 2 px in all eight facings, and no part of it is under the line of the feet. Where forward and sideways cancel on screen, in a three-quarter view, or sideways turns to depth, in a side view, the carry is moved for that facing (`CARRY_PLACES` in `pose.ts`). When both hands work, the weapon is slung across the back, the blade hilt up and the others head up.
- **Colour.** The name picks a pair from section 3's six dyes, never the same dye twice, and no two names of crowd-15 share both a first dye and a hair cut. The first dye fills the shirt, the jack, the cape and the enamel, a step darker the sleeves, the tassets and plate's vambraces and greaves, and two steps darker the trousers. The second fills the bandana, the crest, the belt, the rims, the stripe and spine of the breastplate, the shield's face and the pennon. Averaged over the eight facings at 40 px, the two dyes with their shades fill at least 40% of the figure at every coat step and grey metal at most 30%, with the weapon from the jack up a magic one, as every armoured citizen of `content/kits/mixed.txt` carries. One 2 px dark contour runs round the whole figure, weapon included. Each material has three flat tones, lit from the west.
- **Growth shows in black.** Filled black at 40 px, facing SE, S and N, the hour-1, hour-10 and hour-100 citizens of slice.md section 6 can be told apart, and each fills at least a fifth more than the one before. The citizen sheet's gear page counts it, and its `mock` page measures the heavy armour against the numbers above.
- From 96 px the face has its nose stroke and the kit has lines: the blade's fuller, the spear's ridge and the bow's bindings. The brow line, mouth, expressions and the mark (one of four shapes by id on the blade's shield) are not drawn yet. Plates carry their own line at every size they are drawn.

### Sizes

Height is from the feet to the top of the head or helm. The crest stands
above that.
The size goes by where a citizen is. The landing's size does not change it.
Body and weapon take zero random scale. The weapon grows with its earned
base, and a pose holds the weapon on its hand anchor.

| Size          | Where                                                                                                       | Height at 1920 | What is drawn                                                                                                                                                                                                                                                                                              |
| ------------- | ----------------------------------------------------------------------------------------------------------- | -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Landing (far) | out on a landing and aboard the parked city, at every camera; the widened transit frame with over 40 aboard | 40 px          | the body, the cape, the headgear with its crest, the coat's shoulders and plates as flat shapes, the weapon and the shield, in one 2 px contour. Both arms and both legs are filled shapes. The eyes and the brow shadow are drawn on a bare head and in an open helm, and the visor slit on a closed one. |
| Mid           | in transit: the deck when full, and the widened frame with 40 aboard or fewer                               | 54 to 80 px    | adds the weapon's fittings.                                                                                                                                                                                                                                                                                |
| Deck (near)   | the deck in ordinary transit with 40 aboard or fewer                                                        | 96 to 120 px   | adds form lines, the mark, death patches, kit detail, an expression.                                                                                                                                                                                                                                       |

- **Out on a landing or aboard the parked city a citizen is 40 px at every
  camera** (section 1), and always a whole figure. A tile on a landing is
  10 to 13 px with a whole landing in frame and about 32 px at the
  camera's usual closest (section 7), so a citizen there is 4 to 1.25
  tiles tall.
- **In transit its height comes from the camera.** Between two columns it
  is on the straight line between them, under the first it holds at 40 px,
  and past the last it stays at 120 px.

  | Px a tile       | 17  | 23  | 31  | 47  | 66  | 100 |
  | --------------- | --- | --- | --- | --- | --- | --- |
  | Citizen, px     | 40  | 46  | 58  | 76  | 96  | 120 |
  | The same, tiles | 2.4 | 2.0 | 1.9 | 1.6 | 1.5 | 1.2 |

  The one exception is a full deck in transit: with over 40 aboard a
  citizen is 0.85 of a tile tall, 40 px at least and 76 px at most.

- A citizen is never under 40 px at 1920. No landing is drawn at under 10
  px a tile, which holds the largest to 184 by 104 tiles.
- At far size a figure is its body, cape, headgear, coat and weapon.
  Pattern, mark and patches are not drawn smaller than the sizes in the
  table; they are left out.
- A viewer finds their own citizen on a landing by its name tag, or by
  calling it when the crowd is too thick for every name (section 11), then
  by its first dye, and by its crest's colour and shape.
- A change of size during a zoom adds or drops whole parts, each on a tick, with no fade: the nose stroke, the mark and the kit's lines at 96 px, and the cape's hatching at 100 px. Lines never thin, except the contour going from 3 px to 2 px between 100 and 60 px (section 2).

### Poses

Every state the simulation has gets a pose that reads in silhouette: standing,
walking, running, carrying (the bundle on the back grows with the haul),
gathering by trade, each kind of blow in its three beats (section 9), shooting,
hurt, downed, sitting, sleeping, and crewing a station aboard. A state shown
only by a label, a ring or a number is roughed in.

The citizen's model has these drawings, by name (section 9 says which one is
on screen on each tick), each in all eight facings unless it says otherwise,
and all but the blows and `guard` also with the haul's bundle on the back
(`carry-` before the name):

- `stand`, the family's carry;
- the walk: `walk-l-` and `walk-r-` with `contact`, `down`, `passing` and
  `up`, the weapon carried as standing. Both legs are in full ink below the
  hem. The body tips forward and rocks through the stride;
- each family's own blow, never another family's arc with its weapon in
  the hand: the blade's forehand `coil`, `contact` and `follow` and its
  backhand `back-coil`, `back-contact` and `back-follow`, taken by turns;
  the maul's `lift`, `top`, `contact` and `follow`, both hands on the haft;
  the spear's thrust, `coil`, `contact` and `follow`, both hands on the
  shaft; and the bow's `draw` and `loose`. A name from another family's
  blow gives the family's own drawing of the same beat: a bow asked for
  `coil` shows `draw`;
- `guard`, after any blow, the family's carry from a wider stance;
- `hit`; `fall`, `down` and `rise` on the diagonals, `down` lying on its
  back with its weapon beside it; and `kneel`, the aid, in the four
  directions a helper comes from;
- `take`, the pickup: bent a little at the waist toward the drop with the
  back straight and the head up, the near arm out and down to the drop and
  the weapon low in the far hand (section 10, Loot, rule 7);
- `pile-a` and `pile-b` lift scrap, `seam-a` and `seam-b` swing a pick, and
  `chest-a` and `chest-b` kneel at the lid, each in the four directions a
  worker stands from its site. The weapon is slung while both hands work.

The limp, the stoop, sitting, sleeping and crewing a station are not drawn
on this model yet.

A blow is a lunge. On the drawing it lands on and on the follow-through the
rear leg is straight and the chest is thrown forward, with the head up. The
coil leans back (section 9). No drawing has anything under the line of the
feet but its shadow, and every planted foot reaches the ground.

The haul bundle is a part of the model: a tied sack riding high on the back
and leaning out over the shoulder turned toward the viewer (the right in SE,
E and NE, the left otherwise), so it stands past that shoulder beside the
head. A maul's head and a bow are held on the left, so with either the
sack always takes the right, which hides most of it in S and SW. It comes in three sizes by how full the bag is: at
40 px one slot shows a hand's width over the shoulder, two stand to the ear,
and three to the crown, each step 4 px or more taller. Its pennants for unopened rares and uniques (section
10, Loot) are not drawn yet. The other states in the list above get
drawings as they are added.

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
simulation's: fodder, pack, brute, elite, boss. Each rank below boss is its
own animal, picked on #848 from the mockups for #847, and none is another
drawn at a different size.

| Rank   | Drawing                | Height on a landing (citizen 40 px)                 | Other                                                                                |
| ------ | ---------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Fodder | a one-eyed spider      | 20 px at most                                       | drawn as a swarm of 10 to 50, overlapping; the eye is what a viewer counts           |
| Pack   | a big-skulled hound    | about a citizen at the head, the ears a little over | three builds that differ in outline; a leader a head taller with a notched ridge     |
| Brute  | an upright horned hulk | 60 px to the skull, the horns curving up from it    | at least twice a citizen's width at the shoulder, a club in one hand                 |
| Elite  | the hound's elite      | 60 to 80 px                                         | its own drawing, heavier in the skull and shoulder, with the sail (An elite's crest) |
| Boss   | not drawn yet          | three or more citizens                              | its level lettered beside it; a solid ground shadow; stands on 2 tiles or more       |

The drawings are built in `lookdev/c-monster.ts` and baked for the live
landing by `landing/frames.ts` and `landing/page.ts`. The monster sheet is
in the viewer at `?landing=monsters` and the pages after it: every family
standing in eight facings, every drawing the live viewer uses, the groups,
the horde's ink and the silhouette row.

- **One manner at every size.** Flat hide in five tones, three of them a
  material lit from the west. `lookdev/c-monster.ts` draws in a violet
  ramp: shade `#433452`, base `#5c4872`, lit `#8a72a6`, the darkest,
  `#2a2036`, as the spot black, and `#b7a2cf` the lit edge of a top plane
  only. Baking a drawing for the landing or the monster sheet swaps those
  tones for its family's hide (section 3), tone for tone. Each body has one dark
  contour (`#1c1626`) round it, 2 px on a landing, and a 1 px inner line
  where a near limb crosses the body. The spider's legs are the one
  exception: on a landing each is a bare 2 px stroke, the near legs in the
  base and the far ones in the shade, left out of the contour, because a
  contour round every leg of a swarm turns it into one dark mass. A body is lit as one shape: its
  torso, neck and haunch share one lit edge, so no seam shows between them.
  There is no hatching, no grey wash and no second, paler manner.
- **Colour is the hide and four things more:** the eyes, teeth in paper
  (`#efe3c6`) in a dark mouth (`#2a1220`), the brute's club in wood
  (`#3e2c22`, `#5e4230`, `#7e5a40`), and the elite's sail (`#9c3b22`). There
  are no gill flaps, no ring round a body, and no wounds drawn on it.
- **Eyes are red `#e0142d` inside a pale rim**, `#fbf6ee`, 1 px round the
  red at landing size. They are set on whole pixels there, so the red never
  blurs into the rim: a hound's, brute's and elite's eye is 4 px across with
  2 px of red, and the spider's is 5 px across with 3 px of red, its pale
  disc the rim. Nothing else on a monster is as pale but its teeth. Every
  awake drawing turned toward the viewer shows its eyes, which is what lets
  a viewer find a monster from across the map, on meadow and on sand. The
  eyes are the only red on a monster.
- Each kind passes the silhouette test: filled solid black at 12 px tall,
  the spider, the hound, the brute and the elite can be told from each
  other, from a citizen, and from a den, a crag, a scrap heap and a
  standing stone. `lookdev/c-monster.test.ts` checks this facing east and
  south-east, and `?landing=monsters-black` shows the row on meadow and on
  sand.
- Monsters are drawn side-on or three-quarter, facing what they are after.
  Straight north is drawn turned 41 degrees toward north-east and straight
  south 41 degrees toward south-west, the two diagonals that lie flattest
  in this projection. No face is drawn front-on like a mascot, and no
  hound's body runs up the screen like a post.
- A monster's drawing shows its intent: stalking is low with the head
  forward, winding up is a coil away from the target, and contact is the
  whole body thrown at it.
- Rank sets the size and build sets the outline. There is no random scale.

### The four animals

- **The spider** has a round body 10 to 12 px across and one big eye that
  fills most of its front. Six jointed legs show, spread wider than the
  body. Awake, its body is in base, lit and top and its legs in base and
  shade, so a swarm reads as bodies and eyes. Asleep, its eye is shut, a
  pale lid with no red, its legs tuck in, and body and legs take lit and
  top, so a swarm at rest is one pale shape. Waking reads as the eyes
  opening.
  Dead, it lies on its back with its legs curled up. It has two walk
  drawings.
- **The hound** carries its head forward and low, the skull as big as its
  chest, with an open jaw, a row of paper teeth, pointed ears, two eyes and
  a tail. Its legs carry the spot black. Its three builds are lean (a
  narrow chest on longer legs), heavy in the shoulder (a deep chest, a
  bigger skull, a small rump), and long in the back (chest and rump far
  apart, low, with a long tail). The leader is the heavy build a head
  taller, with a notched ridge down its back. A pack's bodies take their
  builds by id, and the pack's leader takes the leader's drawing.
- **The brute** stands on two legs mid-stride, one foot forward, with ground
  and its own shadow between them. It is widest at the shoulder, twice a
  citizen across or more. Horns curve up and out from the skull, and the
  head hangs forward of the shoulders on a thick neck, below their line,
  the spine leaning 29 degrees standing. Its wide lower jaw is open, with
  five paper teeth round its rim, each 2 by 4 px on a landing and set on
  whole pixels like the eyes. Its arms reach its knees, and its right hand
  holds a club resting on the ground. Its black is on top, on the shoulders
  and forearms. Seen from behind it turns its head a little to the side the
  viewer sees, so the face shows past the shoulders. At rest it sits
  hunched with the club stood upright in its hand (rest and rest-up) or
  slumped with the club laid beside it (rest-low), the head out where the
  eyes and teeth show.
- **The elite** is the hound's elite, drawn on its own: heavier in the skull
  and the shoulder, standing half again a hound's height, with the sail.

### At rest, alert and awake

A monster's drawing says how awake it is. This is what lets a map of 600
monsters show where the fights are (section 4).

| State   | When                                                             | Drawing                                 | Eyes             |
| ------- | ---------------------------------------------------------------- | --------------------------------------- | ---------------- |
| At rest | no citizen within 15 tiles                                       | lying, in one of the four diagonals     | shut (none show) |
| Alert   | a citizen within 15 tiles; heads have turned                     | lying with the head up                  | open             |
| Awake   | stalking, fighting, or struck in the last two seconds; the horde | standing, walking, stalking or striking | open             |

The distances follow [slice.md](slice.md)'s wake, 9 tiles (section 1):
alert within 15 tiles and stalking within 9.

- The three states are three poses in one manner. A resting spider is
  drawn pale with its eye shut; every other body keeps its hide.
- A swarm at rest is one pale shape: its spiders heaped, each lying its own
  way, overlapped by a third to a half. It keeps to its post, three tiles
  across. The sim keeps a swarm's leader on the post in the middle of its
  spiders; while the swarm rests the leader is drawn at the heap's edge,
  to the east or west and a little toward the viewer, facing out, and it
  slides back to its own place over 8 ticks as it wakes.
- One of every pack at rest is its sentinel, drawn alert, so each pack
  shows one raised head with red eyes. A swarm has no sentinel up.
- **Waking is three drawings**, and each change is a new drawing on a tick
  (section 9). A monster's drawing is one of the three and never between.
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
  without the hold its bodies would blink between drawings.
- At rest nothing in a pack moves. A swarm's heap is
  one held drawing, and its bodies leave it as it wakes.
- A body lying dead keeps its outline and its hide, and shows no eyes.
- The horde's monsters, scouts included, are awake from the moment they
  appear. They are the same three animals drawn in the horde's ink
  (section 3): the near-black hide of their family, the outline `#0e0c12`
  with a warm rim on the west side, red-orange eyes, dull teeth and the club
  in hide tones, so each body is at least 2.5 times darker than the dusk
  ground under it and still reads as a body by its rim and eyes.

### Brutes and places

A brute and a den are both shapes a few tiles wide, and a brute drawn as a
slab with a dark cap is read as a den or a standing stone. These keep them
apart.

- **A brute stands on legs.** Ground and its own shadow show between its
  feet and under its hips. A den, a crag and a heap sit on the ground with
  nothing under them.
- **It is widest at the shoulder** and narrower at the feet. A mound is
  widest at its foot.
- **It is taller than it is wide.** A den is no taller than two thirds of
  its width.
- **Its head is carried forward of its shoulders**, low, with an open jaw
  and two eyes that show against the ground. It is never drawn square-on,
  and its spine leans 15 degrees or more.
- **Its black is on top**: the shoulders and the forearms. It has no round
  or arched black shape inside its outline. An arch of black with eyes in
  it is a den's mouth and nothing else.
- **It has company.** A brute leads a pack, and they lie round what it
  guards. A den has a letter and a level under its mouth (section 11), an
  earth wash and growth on top. A brute is oxblood and nothing lettered.
- **It raises the club to strike.** Winding up, its feet stay planted, its
  spine tips back past upright, and it holds the club overhead in both
  hands. On contact the club comes down to the ground ahead of it, the body
  bent over it.
- **Its teeth are a row** of five round an open lower jaw, in paper. Two
  tusks standing up from a flat face are read as the corners of a block.
- **It is never square.** Standing, it is mid-stride with one foot forward.
  In the horde it is drawn in the horde's ink (section 3).

### An elite's crest

A crest drawn as a row of separate points in red-brown is read as a row of
flames. Flames on this plate are the lamps' and the firepot's.

- **It is one shape:** a sail down the spine to the hips from behind the
  skull, tallest over the shoulder at about a third of the body's height,
  and two and a half times as long as it is tall or longer.
- Its torn top edge has three notches cut no deeper than a third of the
  sail. It is raked back 25 degrees from the head. Nothing on it points
  straight up.
- It is a flat red-brown (`#9c3b22`) inside the body's contour, with five
  ribs in ink running from the spine to the edge. It has no highlight, and
  it does not flicker or change shape while the elite stands.
- A banner or a broken horn, where a kind has one in its place, is likewise
  one shape and joined to the body's outline.

### Packs and swarms

A landing is full of monsters, and they are in groups.

- **Fodder is a swarm** of 10 to 50, drawn as one crawling heap wider than
  the citizen it is after. Each spider is drawn whole, far to near, with
  every eye that faces the viewer left showing.
- **Pack monsters come in packs** of three to six with a leader a head
  taller than the rest. A den's elite has its pack at the mouth.
- **Two packs never touch.** A pack at rest keeps within 2 tiles of its
  post, and a citizen's height of open ground, three tiles, lies between
  one pack at rest and the next ([slice.md](slice.md), section 1, Posts).
- **No two bodies of a pack are one drawing at one offset.** Each differs
  from the others in build or pose, and the gaps between them differ. No
  body of pack rank or above overlaps another of its pack by more than a
  third, and no body stands on another.
- **Every pocket has its pack** (section 8), and more packs walk the ground
  between pockets. On a landing with everyone out, a viewer sees monsters
  on every side of the city before seeing any single one.
- **A monster looks like a threat.** One that is not fighting is doing
  something a viewer reads as intent: a pack asleep with one head up, a
  pack pacing its ground, a swarm heaped at its post. When a citizen comes
  within 15 tiles, heads turn to it. Within 9 the pack is stalking: low,
  facing it, closing. No monster stands idle facing nothing, and no two of
  a pack share a pose.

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
  lets the widened frame stay close to the transit frame's scale.
- **The monsters' hides.** Plate takes the brutes' oxblood and hide the
  hounds' slate (`HIDES` in `landing/palette.ts`), in flat fills of three
  tones lit from the west, patched, with seams at form weight. A near side
  takes the darkest step for its whole depth. Its shadow falls east.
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
  and the red ring. Those waiting their turn on a line stand on its bed
  round the tower's foot, at most three to a tower (`knotAt` in
  `landing/rig.ts`). Each stands a hound's width clear of the next across
  the screen, so its outline shows on its own at the raid's frame, and
  each takes its own pose (standing, crouched or sitting up), build and
  facing toward the city, so no two wagons carry the same knot. A larger
  crew is a press, drawn as the horde's is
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

The horde comes with the dusk, and the one thing it cannot cross is the
light the city throws. So the city is a lamp first: one large lantern
carried high, the furnace that feeds it underneath, and legs to keep both
moving. It was never laid out as a town. People moved onto the lamp's
carriage because it was the safe place, and have built on it since with
what they carry up the ramp: ore beaten into plate, timber, salvage from
wrecks. No part is larger than a gang could haul. The oldest, heaviest work
is at the bottom and the newest timber and rope at the top and edges.

### Build

The 3D city is the Sitter (#983, the pick on #976): a round iron drum on six
spider legs, cut open on its near side, with a town on its dome and the
lantern on a flue tower. It sits on the ground at a landing and stands up to
walk. Its plan is `three/sitter.ts`. It is the same model in transit and on a
landing. Sizes are in tiles and are the first city's; the second city is the
first moved to its own hull's middle until it has a drawing of its own. The
2D renderer still draws the old long hull, and the sim still has the old
hull's footprint.

| Part          | Tiles                                                          |
| ------------- | -------------------------------------------------------------- |
| Drum          | round, 16 across, centred on (13, 4) of the hull               |
| Belly, parked | 0.5 above the ground, on two skids                             |
| Iron wall     | from 0.5 to 9.5, half a tile wider a side at 4                 |
| Floors        | at 0.6, 3.5 and 6.5, each about 2.7 high; the terrace at 9.5   |
| Dome          | from the rim at 9.5 to 12 at the crown                         |
| Town          | to 13.5 against the tower, 10.5 at the west rim                |
| Lantern       | gallery at 15, cap at 18, mast and flag to 20                  |
| Legs          | six, hips at 6, parked knees at 12.5, 11.5 and 8 front to back |
| Triangles     | about 74,000                                                   |

- **The drum.** Three courses of plate: the darkest iron low, the red
  strake at the waist with brass edges, patch plates above. Rivets and
  portholes; the ground under the belly is in its shadow.
- **The cut.** A chord at y 8, about 14 wide, cuts the drum open through all
  three floors. Rooms are 4, 5 and 6 wide, with no wall over a wall. The
  furnace hall is in the middle of the bottom floor, 5 wide and two floors
  high, with the lit furnace mouth and the flue's plated foot on its back
  wall and a stair up to the catwalk that crosses its front on the second
  floor, 2 deep. The vault is east of the hall and the largest lit room;
  the stores are west. Back walls stand 2.5 behind the cut, fixtures are at
  most 0.5 deep and 1.2 high, and the front 2 tiles of every floor are
  clear. Walls go by floor: iron and soot, sooty brick, then plaster and
  timber. One room on the second floor and one on the third jut a tile past
  the cut on brackets, with a rail. Ladders join the floors at different
  columns.
- **The terrace.** The dome stops on a chord 4.5 short of the cut. In front
  of it is a floor at 9.5, planking with a rail along the cut, and three
  cut-open houses of different widths with roofs in red, teal and gold and
  the bunks inside.
- **The town.** On the dome: houses with four kinds of roof, lean-tos, an
  open workshop, a water tank, stovepipes, balconies, awnings, washing,
  crates and pennants, each on stilts or brackets and turned a few degrees,
  no two neighbours alike. It piles against the west side of the tower and
  falls to the west rim. East of the tower stand only the water tank, the
  winch's drum and one lean-to.
- **The sides.** No gallery on the east or west. Houses and lean-tos are
  bracketed off the wall up to 1.5 past it, three on the east and two on
  the west, so neither end of the body is a straight line under the legs
  and the two ends differ. A gallery with two sheds is on the north face.
- **The lamp.** A banded iron flue tower at (15, 3), 3.5 across at the dome
  and 2.5 at the top, with hatches on its south face, and four smoking
  flues round its foot. The gallery at 15 has a rail; the lantern is 3
  across in brass and lit glass, with its cap at 18 and the mast and flag
  to 20. The winch is a drum under the gallery's east rail, its line over a
  sheave. Smoke rises from the flues.
- **Legs.** Six, thighs 2 thick in plate with a piston under each, a shin
  that is a plated sleeve with a ram sliding out of it, and a hex pad.
  Hips are at 70°, 105° and 150° from due south on each side. Parked, the
  knees stand 5 out (the back pair 4.2) and the feet 7 out; walking, the
  belly rises to 4, the feet come in to 5.5 out and every knee is at least
  4 above its hip, the thighs keeping their length. On the bearing no knee
  with its hub and lamp stands higher on screen than the lantern gallery's
  floor, parked or walking. No leg, piston or foot stands in front of the
  cut. Brass is on the knee hubs only. Far legs are a tone darker.
- **The ramp.** On the east or west a wall panel 4 wide is hinged at the
  bottom floor and drops to a gangway out to the sim's ramp. On the south a
  gangway runs from the cut. It is never on the north side.
- **The outline.** In black the lantern on its tower is the head, the town
  piles toward it, the knees stand clear of the roofs, and the houses off
  the sides break the drum's ends.

### On a landing

- The city stands on the sim's yard for the old hull until the footprint
  changes (#984).
- A planted foot has broken earth round its pad.
- Until the sim gives each citizen a place aboard (#987), a citizen the sim
  stands on the old deck is drawn on the Sitter by a fixed rule from its
  deck tile: the deck's rows two to a level, the north rows highest, and a
  row's columns across that level's front 2 tiles, half a tile a column, so
  a floor tile holds at most two deck tiles of the first city. The second
  city's 30 columns can put three on one floor tile. On the ramp a citizen
  walks the panel and the gangway, or the gangway from the cut. The crowd's
  spread along the deck carries along the floor. A floor's two rows are a
  tile apart in depth, so its citizens are drawn apart across the screen as
  one line, at least 0.55 of a figure's height apart (`APART`), inside the
  walls of both rows.
  Those on the floors and the terrace are named in the deck's column, whose
  one leader meets the terrace rim on its side.
- The rooms and the lantern are lit at every hour; lights by phase are not
  drawn yet.
- Parked, the city moves by itself only its smoke and its flag (Movement,
  below).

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

The city grows over many hours of play and its landings grow with it.
[slice.md](slice.md) section 1 has the simulation's sizes. A citizen is
40 px at every size (section 5).

| City | Hull, tiles | Legs | Lee, rows                          | Ground it needs | Landings                         |
| ---: | ----------- | ---: | ---------------------------------- | --------------- | -------------------------------- |
|    1 | 26 by 8     |    6 | 16, and 30 at the tower and stacks | 88 by 83        | 148 by 83, 160 by 90, 176 by 99  |
|    2 | 30 by 8     |    8 | 16, and 30 at the tower and stacks | 96 by 87        | 160 by 90, 176 by 99, 184 by 104 |

The third and fourth cities are #418's.

- **The ground it needs** is 25 tiles round the city's yard, which is 2
  or 4 tiles more than section 4's margin from the planted feet and the
  lee. The yard is the hull, the houses' lee and the planted feet,
  with 2 tiles clear round them for the first city and 4 for the second:
  38 by 33 and 46 by 37 ([slice.md](slice.md), section 1). The feet stand
  4 tiles out east and west of the hull and 5 out south, and the far feet
  stand inside the lee. So the first city needs 25 + 38 + 25 = 88 tiles
  east to west and 25 + 33 + 25 = 83 rows north to south, and its small
  landing is exactly 83 rows. The tower's and the stacks' columns end 30
  rows north of the hull, outside the yard, so packs and paths go round
  them.

- **On a landing** the camera holds every citizen out and the whole city.
  With 15 awake it is usually near its closest, 32 px a tile, where the
  hull is about 830 px long. With the whole of a 148 by 83 landing in frame
  a tile is 12.5 px and the hull about 325 px.
- **In transit** the hull fills about four fifths of the picture's width
  and the legs run out of the frame (section 12).
- **A deck and its rooms hold two citizens a tile and level** at most.
  Every hull berths 150.
- **Each size is a different drawing**, and between sizes upgrades add its
  parts one at a time, so the city is never redrawn whole between two
  landings.

Places and monsters keep their size against a citizen at every step
(sections 6 and 8). Lettering is in pixels and does not change.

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
  slide. Walking, the belly rides 1.9 tiles off the ground, 0.4 higher than
  parked.
- Hung things (lamps, washing, hammocks and pennants) swing on the three
  ticks after a footfall and hang still on every other tick.
- A footfall lays three low puffs of dust on the land ahead of the foot
  that struck the ground (section 12). The camera stays steady.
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

Colours come from section 3 and shadows from section 4. The line weights
and ink strengths below (contour and form weight, 45% ink) are still the
engraved plate's, and where they disagree with sections 3 and 4, those win.

### Rules

A landing is drawn at two scales (section 1). The country is at the tile's
scale and its rules are given in tiles. Places, like citizens and monsters,
are pieces at the figure's scale and are given in citizens.

- **A landing is pockets.** Woods, ridges and water divide the ground into
  pockets, with gaps, fords and worn paths between them. Each pocket has
  something to take that can be seen from the city (a den, a chest, a group
  of piles or seams, a wreck) and packs that hold it (section 6). A landing
  has about one pocket for every 600 tiles besides the yard and the rim, on
  every side of the city: 17, 21 and 24 on the first city's three
  landings and 18, 25 and 28 on the second's (medians over 100 seeds).
  The lee's columns count with the yard. A pocket with nothing in it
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
- **A wood** is one flat shape in the biome's wood colour, with trees
  standing on it in elevation. It is 20 to 45 tiles long and 6 to 15 deep.
  - It has no canopy outline, no crown arcs, no trunk ticks and no line
    round it. Its edge is the wash's own hard dried edge, in bays and
    points two to four tiles across. Scallops a tile across read as a cloud.
    Where wash pools along its low bank, the dark edge is at most 1 px
    wide (section 2).
  - It casts one shadow for its mass, east, as section 4 has it: a flat
    hard-edged shape in `#1f2a4a` at 30%, as long as its trees are tall,
    on the ground east of the wood. Its trees cast none of their own
    inside it.
  - Its trees stand in clumps of three to seven over the whole wash, and no
    row runs longer than four trees. A third to a half of the wash is bare,
    in three or more patches, none of them over half the bare area, so the
    bare ground is never one lawn. Trees stand on the far edge, so their
    tops break it. A third or more of the near edge has no tree within a
    tile of it. Neighbouring trees differ in build and crown. Space them
    unevenly within each clump and leave gaps between clumps.
  - A tree is drawn at its build's own height, 20 to 36 px at landing size,
    from its kind's sheet of eight builds, in its kind's three tones
    (section 3), lit on the west and in shade on the east.
  - Inside its shape a wood is the biome's wood and dark wood and its
    trees' tones, and nothing darker but their shade tones.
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
- **The land's edge** is where the open ground stops. The generator runs
  woods, water or rock in past the map's last two tiles (the rim) by up to
  16 tiles, in bays 20 tiles or more along between stretches of shore near
  the rim, so the open ground is never a rectangle. The map is drawn up to
  that edge, with no band or rule along it. Past it the rim and the woods,
  water and rock in from it are the country, one value darker, and the
  map's standing shapes stop at it. The country's rock is broken into
  masses about 7 tiles across, each raised half a tile to a tile and a
  bit, in the rock tones: the top in `#aaa6b0`, the face to the west lit in
  `#dcd8de` and the faces to the east and south in shade `#7e7a86`, with an
  outline and a cast shadow. A crag or three stand at each mass's high
  point and low boulders over the rest, so no top is bare for more than
  about 4 tiles, and a meadow hole of 60 tiles or less inside the rock is
  rock too. At peace it reads as crags, and at dusk as rock in shadow.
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
- **The ground keeps clear of the citizens' and the monsters' colours.**
  Ground colours are saturated and sit in the middle values (section 3).
  None of them, a seam's ore included, is one of the six dyes, as dark as a
  monster's hide, or the monsters' red, so a citizen, a monster and loot each still read
  against the ground at 640 wide.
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
  places worth going to, and thins toward the map's edge. Open ground is
  allowed, as long as it is bounded by something drawn.
- **Difficulty is visible before anyone leaves the city.** An easy stop is
  open, with low growth. A hard one carries more: longer and deeper
  masses, darker ground, bones and wrecks.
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

Meadow is section 3's ground. The others turn the meadow's greens round the
hue circle and move their value a little, at no less than the meadow's
saturation (`WASHES` in `ground.ts`), so a biome reads by its hue and value
and never as a duller meadow. Paths, shore, ridges and dens keep the
meadow's colours. Each is checked against section 3's rules on a capture
when it is first drawn. Standing things take section 3's leaf, pine and
rock tones, and dead and burnt trunks take the rock tones.

| Biome     | Ground    | Wood, dark wood      | Feature         | Accent                | Standing families    |
| --------- | --------- | -------------------- | --------------- | --------------------- | -------------------- |
| Meadow    | `#93bf55` | `#4e8d3e`, `#3d7836` | `#2f8fd2` water | `#d7e59a` flowers     | round trees, hedges  |
| Pinewood  | `#6cb645` | `#367b38`, `#2e6635` | `#aaa6b0` rock  | `#c9b48a` fungus      | pines, fallen trunks |
| Fen       | `#9ab243` | `#507835`, `#3d632d` | `#3f8fa8` pools | `#cfdc8a` marsh light | reeds, dead trees    |
| Crags     | `#bdc564` | `#739b44`, `#5d863c` | `#8a88a2` scree | `#8ab0bc` ore         | crags, cairns        |
| Ash waste | `#c7b06b` | `#96a247`, `#7b8d3f` | `#565049` burnt | `#ddd3b0` bone        | burnt trunks, wrecks |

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
  (Calm, below). In transit the city's walk does too: its legs, the
  hull's ride, the land under it and what runs alongside, eased between
  ticks (section 12). Nothing else does. At 60 frames a second each drawing is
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
  frame before, except in transit, where the walk moves on every frame.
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

A blade's blow is 2 ticks of wind-up and 2 of recovery
([slice.md](slice.md), section 3.1). Tick 0 is the tick it lands. The
recovery is ticks 0 and +1, so +2 is the next blow's `coil` when it swings
again.

| Tick      | Frames at 60 | The citizen                                                                   | The target                                                                                                       | Ink                                                            |
| --------- | -----------: | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| -2 and -1 |           12 | `coil`: spine back 15 degrees or more, blade raised overhead                  | as it was                                                                                                        | none                                                           |
| 0         |            6 | `contact`: at full reach, the blade not drawn, since the stroke stands for it | its hit drawing, in its own ink and wash: the spine bent away from the blow and at least two feet off their line | the stroke whole, hatching across the target, drops in the air |
| +1        |            6 | `follow`: arm low past the target, hem and crest a drawing behind the body    | recoiled, or a tile back with a skid line if it was knocked                                                      | the stroke broken into 3 to 5 drops, the thrown drops landed   |
| +2        |            6 | `guard`, or the next blow's `coil`                                            | its stance                                                                                                       | the hatching gone, the drops are blots                         |

- **The hold on the contact drawing is the hit-stop.** It is 1 tick, 2
  ticks (12 frames) for a crit or a kill of anything bigger than fodder,
  and 3 for a boss's blow or the blow that drops a unique. The bodies it
  struck hold their drawing of the contact tick for as long.
- **A hold never costs the follow-through.** The recovery's ticks are
  given out in this order: one to `contact`, one to `follow`, then the rest
  of the hold, and what is left to `guard`. On screen they run `contact`
  for its hold, `follow`, then `guard`. So a blade (2 and 2) is `contact` and
  `follow` whatever it lands, and its crit holds for 1 tick. A blade at
  Arms 30 (2 and 1) is `contact` alone. Only a recovery of 1 tick has no `follow`,
  and the next blow's coil comes straight after `contact`. Going from
  `contact`, the widest drawing of the blow, straight to `guard`, the
  narrowest, reads as a jump.
- A kill's drawings (section 10) run on their own count, whatever the
  recovery of the blow that made it.
- The anticipation is held for as long as the wind-up is. A blade at Arms
  60, with a wind-up of 1 tick, coils for 1. A maul (4 and 4) lifts for 1
  tick, holds at the top for 3, holds contact for 2 on every blow, follows
  through for 1 and stands for 1. A shorter wind-up comes off its lift
  first, and a shorter recovery off its stand. A spear (2 and 2) is drawn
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
The one meter is a name tag's gauge (On the map, Name tags), drawn as part
of its plate.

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

- **The face** is IBM Plex Sans Medium, one weight, on the live viewer
  (#753, decision 0063). An item's name is set in its rarity's colour,
  darkened until it holds 4.5:1 against the paper.
- **Sizes** come from one scale: 20, 24, 32, 48. They are set for a viewer
  at a desktop watching the 1920 frame, and a frame's lettering is checked
  at that size and no other. Nothing is set under 20 px.

  | Size  | In the corners                                                                   | On the map                                                                |
  | ----- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
  | 20 px | the label under the time or the shield, a landing's modifiers                    | a name tag, a den's lettering, a blow's number                            |
  | 24 px | the log line, the counts, a landing's size and levels, the shield's rate of loss | a called tag, the number of a kill above fodder, a fight's largest number |
  | 32 px | the time on the clock, the shield's lamps                                        | a crit                                                                    |
  | 48 px | nothing                                                                          | the frame's largest blow, one at a time                                   |

- **The halo.** Lettering on the map has a paper halo that knocks out what
  is under it: 3 px wide at 20 and 24 px, 4 px at 32 and 6 px at 48.
  Over a monster's red ring a tag's halo is laid solid and reaches form
  weight further, so no red shows among its letters. Lettering on a slip
  has none.
- **Hierarchy.** The largest thing on the plate is the drawing. In the
  corners the largest lettering is the time on the clock, or during the
  siege the shield's lamps. On the map only a crit is set as large, and
  only the frame's largest blow larger. Nothing is set smaller than a name
  tag. A den's lettering has no plate and its ink is at two thirds over its
  halo, so it weighs less than a name tag, and a citizen standing or lying
  on it is drawn over it, so it never covers one; of the rest, a tag at rest
  is the quietest lettering on the plate.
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
| Lower left  | The log: one line at 24 px. A username after a tab in its two dyes, a gap, then an item name in its rarity's colour or one label (`down`). Each line is up for two seconds. Up to four wait behind it (section 10, Loot, rule 5). It keeps no history.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Lower right | Counts at 24 px, each an icon and a number: citizens out (a cloaked figure), citizens aboard (the hull on its legs), kills (a blot), loot banked (a sack).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |

A card a chatter asks for ([chat.md](chat.md)) is a fifth slip beside the
log, laid out one fact a line in two columns, under the same rules.

### On the map

- **Name tags.** A username at 20 px on a plate: a flat fill of the plate
  colour, 28 px tall with its corners clipped 3 px, its contour in ink at
  body weight, and the hard shadow every standing thing casts. At its near
  end, the end facing its owner (or the city, in the deck's column), a tab
  10 px wide and the plate's inner height carries its owner's two dyes: the
  first over the top two thirds and the second under it, in their base
  tones. It is 20 px at every camera and however many are out, and never
  taller than the figure it names.
  - **Its state.** Every tag ends, at its far end, in a gauge: a 2 px ink
    line, then a channel 6 px wide and the plate's inner height in the plate
    colour, filled from the bottom, the share rounded up to a whole pixel and
    at least 2 px while there is any. Up, it shows life left, in ink, and in
    red-brown at a third of its life or less. A citizen that needs help also
    has a cap after the gauge: a block 24 px square past another 2 px ink
    line, holding one icon drawn with the pen in the plate colour. Down, the
    cap is red-brown with a cross and the gauge shows the time left before
    the winch comes, or before it gets up alone where none does, in
    red-brown, emptying; after the break nothing comes and the gauge is
    empty. Being aided, the cap is ink with a cross and the gauge fills in
    ink with the aid. On the winch line, the cap is ink with a hook and the
    gauge fills in ink as the rope winds in; on the line at lift-off both
    are red-brown. Ashore with under ten seconds to spare on the walk home
    before lift-off, or with the way home cut, the cap is red-brown with a
    sack; it goes only once there have been more than fifteen seconds to
    spare for three seconds. Resting aboard, the cap is the plate colour
    with a figure in ink lying on a bed line, its knees drawn up, and the
    gauge shows the rest left. A citizen
    whose chatter is away has no cap and its letters are at 60% at any
    crowd. The plate stays 28 px tall; it grows away from its owner when a
    cap comes, keeping its near end. A gauge turns red-brown at once and
    back to ink after two seconds above a third; a cap stays at least a
    second and changes kind at most once a second. Nothing on a tag blinks,
    pulses or fades in place.
  - **Its ink.** With 20 citizens or fewer out, every tag is at full ink.
    With more, a tag is at full ink only while its owner is in a fight
    (section 4), within a citizen's height of a drop's marker (section 10), named in
    the log, called, down, being aided, on the line at lift-off, or at risk
    of missing lift-off. Every other tag is at 60% ink, and so is its
    leader. The plate, its tab, its cap and a red-brown gauge keep full
    strength at either ink, because the colour is what ties a tag to its
    owner and says it needs help; an ink gauge and the rest cap's icon take
    the letters' ink. A tag goes
    to full ink in one drawing, on the tick its reason starts, holds it
    for two seconds after the reason has gone, and goes back to 60% in
    one drawing, so a tag does not flicker as a fight moves past its
    owner.
  - **A called tag.** When a chatter's command is accepted or they ask for
    their citizen ([chat.md](chat.md)), its tag is set at 24 px at full ink
    for six seconds, on a plate in ink with the letters in the plate colour
    and a tab 14 px wide, and, after its letters, the flask, an icon and
    the drinks left, and the haul, a sack and the number of things carried,
    both at 20 px in the plate colour (left off in the deck's column, where
    the haul is banked as it comes and the column must fit beside the
    city), and a ring at contour weight in its first dye
    round its feet, as wide as the citizen is
    tall. The counts follow the letters whichever end the tab is at, so the
    name is read first. Its gauge and caps are inverted with the plate: the
    channel is ink and fills in the plate colour, an ink cap is a block of
    the plate colour with its icon in ink, and the rest cap's figure is in
    the plate colour on the ink plate; red-brown stays red-brown. That holds wherever it is and however many are out. At most six
    tags are called at once; a seventh waits at its usual size. This is
    how a chatter spots their own citizen in a crowd.
  - **Where it sits.** Centred over the headgear, 6 px above it. When that spot
    is taken by another tag, a head or a corner, it goes beside its owner,
    to the right and then the left, with its near end 6 px from the figure
    and its baseline level with the head. When those are taken too it
    takes the nearest free spot of a fixed set, up to 100 px away, and a
    leader at form weight in ink over a casing of the plate colour joins it
    to its owner once its near end is more than 10 px from the figure. On the deck in transit a tag moved off its own spot
    keeps off the other owners' spots, and goes only where its middle is
    nearer its owner's hat than any other hat. Where no such spot is free
    and every name must show, it takes the spot that reads most clearly as
    its owner's: one with a leader, or just under its owner's feet.
    Away from its own spot over the hat, it keeps 10 px clear of another
    figure's head and shoulders where it can, so its near end does not
    start beside a neighbour.
  - It holds its spot. It moves with its owner, on the same tick and by
    the same distance. It is shown and taken away whole, with no fade. It
    changes spot only when it must and at most once a second. A move of
    120 px or less it glides, by no more than 24 px a tick against its
    owner, so a move of 72 px takes 3 ticks. A longer move is lifted: the
    tag fades out where it was over half a tick, under the other tags, and
    in at its new spot over the next half. Where another tag is drawn
    over any of the spot it leaves in that half tick, it goes from there
    at once instead, so no part of it shows beside that tag. On the deck
    in transit a figure that comes over a tag lifts it whole, in one
    drawing, to a spot that no figure moving past is heading for, where
    there is one. It holds that spot for at least three seconds unless a
    figure covers it again, and does not go back because the spot it left
    came free.
  - It never lies over another tag or over a citizen, its owner included.
    A citizen walking past a tag doesn't move it; one that stands under
    it for a second does, and one that has a quarter of its figure under
    it for three ticks does. Where a tag finds no spot clear of figures it
    may stand on the edge of one, never over a quarter of it, or it goes
    for a second. A tag that must move goes round a tag in
    its way where it can, and where it can't it passes behind it, so the
    name at rest stays whole. A number gives way to it, whatever the
    tag's ink (section 10).
  - **A bunch is named in a column.** A bunch is the citizens out whose
    figures are within 60 px of another's, chained. A bunch of three or
    more is named in one column beside it, not by a tag over each head. The
    names are flush on the edge toward the bunch, on lines 32 px apart, in
    the order the figures stand from the top of the plate down, each on its
    plate with its tab. The column's near edge is 12 px from the bunch's outline, on
    the right, then the left, then above, then below, at the first place
    clear of tags, citizens, den lettering and slips. One leader at form
    weight in ink over a casing of the plate colour runs from the column to
    the middle of the bunch. A bunch forms at 60 px
    and breaks at 90, changes no more than once a second, and its column
    steps as a tag does. A called citizen in a bunch keeps its called tag
    and ring and is left out of the column.
  - With 40 citizens or fewer out, every one is named. With more, at most
    24 tags are shown at once. They go first to a citizen in the log, then
    to one who is down, being aided or at risk of missing lift-off, then to
    one on a winch line, one carrying a pennant and one fighting a brute, an
    elite or a boss, then to whoever has gone longest without one. A tag is shown
    only where it has room, the set changes no faster than every five
    seconds, and every citizen is named for five seconds in each minute.
  - **Names aboard on a landing** sit in one column beside the city,
    outside its feet, on the side away from the ramp (the west side when
    the ramp is north or south), with its top level with the far rail, or
    as many lines lower as it takes to clear a den's lettering and the
    slips. When the camera has those feet too near the frame's edge, the
    column stands against the frame's edge on that side; failing that, it
    stands outside the feet on the ramp's side. A new place is taken clear
    of citizens standing ashore where there is one. It keeps its place
    while that stays clear, and goes back outside the feet once there is a
    line's room to spare. When it fits nowhere it comes down, and stays
    down for at least five seconds. While it is up no name rests over the
    hull, the deck, the houses or the legs; a tag going into the column or
    out of it glides across them when the trip is 120 px or less, and is
    lifted when it is longer. The names in it are those drawn standing on
    the deck, on lines filled from the top with none left empty: names
    keep their order, a new name goes under them, and when a name leaves,
    the names under it move up a line. Plates sit flush on the column's
    near edge, on lines 32 px apart. The column keeps clear of monsters as
    it does of citizens ashore, and moves for one only once a monster or a
    citizen ashore has stood under a plate for a second. Called names take the top lines, in
    the order with the least total leader length. The rim's leader leaves
    from the middle of the uncalled lines, and when it would cross a called
    leader the called names go under the others. No name in the column is
    lifted more than once a second, and none changes its place among the
    called more than once a second. Names moving from one line of the
    column to another glide a line a tick, so one that only moves up or
    down as names come and go above it glides; a new name waits, not
    drawn, until no plate still has to pass its line, and so does a name
    joining from beside its figure onto a line that a name lifted within
    the second still has to pass. A call on a name lifted within the last
    second starts or ends only once that second is up. A name newly called
    takes the place among the called whose leader crosses least, and the
    called are put back in the shortest order once each has held its
    place for a second. Two leaders cross only within a second of a change,
    while a name that has just moved keeps its place; those that have held
    theirs for a second swap to uncross them where they can. The block
    changes side only when no name in the column has been lifted within
    the last second, and over that second the column keeps its place
    while nothing meets its plates there. It takes a new place with a
    line's room to spare under it where there is one, so a name joining
    doesn't move it again. The deck is too
    small for every name: a citizen there is named while it is called, in
    the log or shooting from the rail or a gun post, and the rest take
    turns, four at a time, changing every five seconds, or up to a second
    later while a name in the column is still moving. One who comes
    aboard with a tag joins the turn even when it is full, up to eight, so
    the tag goes into the column rather than away. One that comes up the
    winch line with a tag joins it the same way and stays in the turn until
    its rest is over. A citizen resting after a down or the winch is named
    in the column with its rest cap. The column has one
    leader to the hull's rim, from the middle of its lines with a name at
    rest. A called citizen aboard has its own leader to its head and a ring
    20 px across round the head, at contour weight in its first dye. The count in the
    lower right says how many are aboard. Once the frame has closed for
    the siege, citizens aboard are figures again and are named as citizens
    out are; the column comes down and its tags leave it from where they
    stand.
- **Dens** are lettered `den`, a letter and their level (`den A 28`) at
  20 px under the mouth, with the halo and no plate, over the monsters and
  under any citizen on it (section 11, Hierarchy). The letter is what a
  chatter types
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

- **In transit** the frame is the walking machine whole, drawn by the
  landing's renderer in the landing's palette, light and lettering. Every
  foot pad at both ends of its stride, with a tile of ground beyond it, the
  tower's flag and the stacks' tops are inside the rule and clear of the
  corner slips, and the middle of the deck sits 24 px below the middle of
  the picture (`transitAim` in `landing/transit.ts`). That is 45.5 px a
  tile for the first city, whose hull is then about 1,180 px long, and
  41.4 for the second. Smoke may leave the frame. Citizens aboard are drawn
  at section 5's transit size for the camera: 76 px at 45 px a tile, and
  0.85 of a tile between 40 and 76 px with over 40 aboard. Tags aboard
  follow section 11's rules for citizens out: every one is named with 40
  aboard or fewer, and at most 24 at once with more.
- **The land** is drawn in plan in the landing's ground palette and terrain
  (sections 3 and 8): meadow, deep grass, sand paths, water with its shore,
  rock and woods, with trees and rocks standing on it. It is laid out from
  the landing ahead's seed by where it is on the land, and baked in columns
  16 tiles wide as each comes into frame, so two columns always meet. The
  rows the feet stand in, and the rows south of them a raid's rig runs on,
  are kept open with nothing standing on them, so no pad comes down in
  water, a wood or on rock and no wagon drives through one. While the rig
  is in frame, the trees and rocks south of it are drawn after it, since
  they stand nearer. The land moves west under the city 0.044 of a tile a
  tick. The hull's shadow and each leg's shadow fall east on it.
- **The legs walk.** A leg's cycle is 56 ticks, 39 planted and 17 in the
  air. The eight legs follow one another 7 ticks apart, so a foot comes
  down every 0.7 seconds and no two on the same tick. A planted foot plate
  is on its mark and moves with the land by the same distance, so it never
  slides on its ground. In the air the plate rises from its mark over 3
  ticks, is carried forward for 11, is held over its new mark for 2, and is
  down on the next. The carry is slow at its two ends and fast in the
  middle, where the plate moves about a fifth of a tile a tick. While it is
  held the plate moves with the land, so it stays over its mark. The knee
  is placed from the hip and the foot, keeping the thigh's and the shin's
  lengths. The far legs are drawn before the hull, a tone darker, and the
  near legs after it.
- **The walk is drawn on every frame.** The gait, the land and the hull's
  ride are a function of the tick and how far through it the frame is
  (`landing/walk.ts`). On each tick they are where this section puts them,
  and between ticks they ease. The tick is counted from the next plant, so
  the last step of every leg comes down on the plant's tick.
- **The footfall.** On the tick a foot plate is down, the plant's three low
  puffs of dust are laid on the land ahead of it, move with the land, and
  run their three drawings, three ticks each. On the next tick the hull is
  0.06 of a tile lower as seen on the screen (about 3 px at 45 px a tile),
  with everything on the deck and every tag aboard. On the tick after that
  it is 0.02 of a tile low, on the third 0.02 high, and on the fourth it is
  back on its line. Every footfall moves the hull the same. Hung things
  (the lantern's pennant, bunting, lamps, washing and hammocks) are to
  swing on the three ticks after a footfall, away from the foot that landed
  and back, by at least 4 px at the free end, and hang still on every other
  tick; they don't swing yet. The camera does not move for a footfall.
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
  which is 2 px at 45 px a tile.
- Section 9's test that 5 frames in every 6 are the same pixels does not
  hold in transit, where the walk moves on every frame.
- **When something runs alongside** (a raider rig, and later another
  city) the frame widens to hold the fight between the two machines, and
  no further. It holds the city on its legs, the other machine whole, and
  the ground the lines cross between them. What runs alongside is on the
  city's near side, lower on the plate, so none of it is behind the hull,
  and it runs as close outside the row of the city's near feet as it can.
  The frame opens downward to take it in: the lantern stays within 40 px
  of where it was (the lantern holds still as the scale changes round
  it), and the other machine stands on ground just inside the bottom
  rule, clear of the two lower slips. Every foot of the city is inside the
  rule and clear of the slips. With the rig's far wheels two tiles outside
  the near pads, that takes the first city from 45.5 px a tile to 39.7 and
  the second from 41.4 to 37.8 (`raidAim` in `landing/transit.ts`). The
  two machines and the lines between them fill the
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
  16% or 17% of the ground at the march and 47% to 52% fifteen seconds later), so there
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

Under `?3d` transit and the move are drawn in 3D (#953), and this section's
2D drawing of them stands only for the 2D viewer. The 3D city is the
landing's model on its legs, with each thigh, shin and foot turning about
its hip, knee and ankle as `landing/walk.ts` places them, and the hull
riding on the footfalls. The land under it is the landings themselves,
built as the 3D landing builds them: the one lifted off from lies behind,
and the one ahead lies where the plant will set the city down. They meet at
a seam fixed on the land, levelled to grass for 3 tiles either side and
eased over 4 more. The seam is laid once the walk after a lift-off is known,
west of the frame the camera holds on the plant's tick and east of the frame
then, and the land behind is levelled there out of view. The landing ahead is
made from the next cycle's 0:00, 1,800 ticks before the plant, and laid east
of the seam about 60 ticks later, while the seam is still more than 200
ticks of walking from the frame's east edge. So the land in view never
changes in one frame while the city walks, and on the plant's tick the land
in view is the landing ahead as the landing scene builds it. Only a walk too
short to cross the frame (a lift-off late in its cycle with a long boarding)
puts the seam inside the plant's frame, and then a strip at its west edge
changes on the plant's tick. The landing's packs appear on the plant's tick,
when the sim lays them. The night the city lifted off in stays over the land
for 10 seconds and lifts over 60, so lift-off is drawn at night and transit
is in day long before the plant. The broken earth round each pad shows on
the land once that leg's last step is down. The move is `blendAim` in
`landing/transit.ts`: the scale on a log curve and the middle on a straight
line, eased at both ends, over the times above, and back to the deck over 4
seconds at lift-off. Deck seats are kept across both. The 2D viewer still
cuts. `?3d=close` in transit puts the camera on a citizen at 100 px, the top
of section 5's transit sizes. Not drawn in 3D yet: the ramp in transit, the
raider rig (still the 2D drawing, over the 3D frame), transit on the first
cycle and on a page opened mid-transit until the landing ahead is 300 ticks
off (2D until then), and the packs coming up at the plant.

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
3. Fills are flat, in three tones a material. No gradient or soft edge
   outside the lit pool's three steps (section 3).
4. It reads at 1920: the full frame shows at a glance what the change is
   for, and its lettering is at the sizes of section 11, none of it under
   20 px.
5. The palette rules hold (section 3): the dyes are the citizens' and
   dark hides are the monsters', plates are the lightest flat shapes on the
   map, and at 640 wide the citizens out can be counted by dye and plate and
   the packs by their dark hides.
6. Lettering keeps to section 11: only what may be lettered, in the four
   corners and on the map as that section has it.
7. No edge follows the tile grid in steps.
8. It is staged in the round (section 4): on a landing the halves test
   passes, nothing is drawn side-on as a lane, and no rank, file or front
   is in frame.
9. Every citizen is in frame and drawn in full, with nothing of the city
   over it but the hip-high cover section 4 allows. Every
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

The live landing is drawn in the cabinet projection (#824) in the day
palette with its light and shadows (#839), on the simulation's larger
footprint with the lee (#840). On the 3D landing, the default, the parked
city is the Sitter of section 7 (#983): the drum with its cut of four
levels, the terrace houses and the town on the dome, the flue tower with
its lantern, gallery and winch, and six legs with their knees under the
gallery. The 2D renderer still draws the plated hull with three stacks and
a crane (#841). The rest of this section records the engraved
plate's sheets and is kept until they are replaced.

The citizen on the live landing and aboard the parked city was redrawn on
#853 to section 5 as it now reads: 3.5 heads tall, a model of solids turned
to each of the eight facings, its head read from Arms, its body from the worn
coat and its weapon from its family and base, with the rarity on the weapon.
The citizen sheet (`?citizen=<page>`) shows it page by page. The look pass on
#853's pull request decides it. The transit deck still draws the citizen of
#612 from `lookdev/citizen-sheet.ts` and `lookdev/citizen-rig.ts`, 4.5 heads
tall, whose standing drawings were signed on #612's pull request; that signing
does not carry over to the live figure. The monsters were redrawn on #854 as
four animals (section 6), and the signing of the engraved plate's monsters on
#583 does not carry over. The places, trees and rocks were checked on #580,
5 December 2026, at 240 px and at landing size, in colour and in black, drawn
from `lookdev/place-sheet.ts` at full ink. A place at rest is not signed yet
(#582).

| Drawing                                                                 | 240 px            | Landing size            | What decided it                                                                                                                                                                                   |
| ----------------------------------------------------------------------- | ----------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Live citizen standing, four families, three kits                        | not signed (#853) | not signed (#853)       | Redrawn on #853, and dressed again on #898 in tunic, jack, mail and plate; the look pass on #898's pull request decides.                                                                          |
| Live citizen's walk, blows, hit, fall, down, rise, kneel, take and work | not signed (#853) | not signed (#853)       | Redrawn on #853 in all the facings the live viewer draws, each family with its own blow.                                                                                                          |
| Live citizen's eight hair cuts and four crests, at both helm steps      | not signed (#853) | not signed (#853)       | Redrawn on #853.                                                                                                                                                                                  |
| Deck citizen standing, four families, three steps                       | signed (#612)     | signed (#612)           | The second look pass on #612's pull request, for the standing sheets and the growth steps. Still drawn in transit.                                                                                |
| Deck citizen's walk, blows, hit, fall and down set                      | not signed (#613) | not signed (#613)       | Redrawn on #613; the look pass on its pull request decides.                                                                                                                                       |
| Deck citizen's limp                                                     | not signed (#665) | not signed (#665)       | Two drawings with the weight on the near boot and the far boot trailing. Not drawn on the live landing since #853.                                                                                |
| Deck citizen's stoop                                                    | not signed (#665) | not signed (#665)       | The citizen bends at the waist with its weapon forward. Not drawn on the live landing since #853.                                                                                                 |
| Deck citizen's four crests, both helm steps                             | not signed (#612) | not signed (#612)       | Redrawn on #612.                                                                                                                                                                                  |
| Aboard: head, headgear and collar                                       | not signed (#612) | not signed (#612)       | Redrawn on #612, at all three head steps.                                                                                                                                                         |
| Citizen at deck size, 96 to 120 px                                      | not signed (#612) | not signed (#612)       | Redrawn on #612, with the brow and mouth on the helmed face and the mark on the shield.                                                                                                           |
| Spider: every drawing, the swarm                                        | not signed (#854) | not signed (#854)       | Redrawn on #854 to section 6; the look pass on its pull request decides. Drawn from `lookdev/c-monster.ts` on the `?landing=monsters` pages.                                                      |
| Hound: every drawing, three builds, leader                              | not signed (#854) | not signed (#854)       | Redrawn on #854.                                                                                                                                                                                  |
| Brute: every drawing                                                    | not signed (#854) | not signed (#854)       | Redrawn on #854, upright with a club.                                                                                                                                                             |
| Elite: every drawing, the sail                                          | not signed (#854) | not signed, 60 to 80 px | Redrawn on #854 as the hound's elite.                                                                                                                                                             |
| The kill's cut points                                                   | signed, as marks  | not drawn at this size  | Two cuts on a hound and three on a brute, each across the trunk, in every pose.                                                                                                                   |
| Dens, three builds                                                      | signed            | signed                  | Barrow, saddle and cliff differ in black. The mouth and its three pairs of eyes read on the earth wash, and stones, growth and the mouth break the foot.                                          |
| Piles, five builds                                                      | signed            | signed                  | A wheel, a crate, a pipe and a bent plate on rubble, each named at 60 px wide.                                                                                                                    |
| Seams, five builds                                                      | signed            | signed                  | Ore shards break the outcrop's top, so a seam is not a ridge rock in black. The vein's ink line and the shards are #581's.                                                                        |
| Chest, shut                                                             | signed            | signed                  | A banded box under a domed lid on a rise.                                                                                                                                                         |
| Chest, open                                                             | signed            | signed                  | The shut lid stood up over a dark opening the box's width. In black it is the shut chest with a dome above the box, 38 px tall against 30. The opening is narrower than the box's outline (#581). |
| Shrines, three builds                                                   | signed            | signed                  | Stele, house and capped post, each with a dark niche. The bowl reads as a stone (#581).                                                                                                           |
| Wrecks, three builds                                                    | signed            | signed                  | Leg, cabin and drum, with torn edges and a black hole in each.                                                                                                                                    |
| Pines, eight builds                                                     | signed            | signed, own height      | Three tiers, two that lean and one with a bare side. Each is drawn at its build's own height, 20 to 36 px, where its notches are 3 px or more.                                                    |
| Rocks, five builds                                                      | signed            | signed                  | Boulder, slab, crag, pair and tooth at 45% ink, with the crest drawn through them.                                                                                                                |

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
