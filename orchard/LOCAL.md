# Idlin local broadcast

The unpacked folder needs Node.js 24 and desktop Chromium. There are no
packages to install. Keep the folder writable and use one process per save.

In a terminal in this folder, run

```sh
node orchard/owner.cjs data/voyage.json --voyage --viewer
```

The owner loads browser scripts and styles at startup. After an update,
restart the owner and reload the broadcast and any open chat windows.

Open http://127.0.0.1:4320/ on this computer. Press S in the broadcast to toggle sound.
Hits and musket shots are quiet. A double chime marks a hunt drop and a
horn calls the crew to the shield. Sound starts off on each page load.

Choose Find citizen or
press / to search current names, then use the arrows and Enter. Escape
closes search. F follows the next citizen. A chevron marks danger
and the card shows attack warnings. When your followed citizen hits an
enemy, a number above the target shows how much health that blow removed.
Crit marks a critical hit. Kill marks the finishing blow, and Break marks
the first stage of a machine going down.

Hover over a citizen or follow them to see their name. Send `!where` to
highlight your citizen briefly. The broadcast shows up to four recent
public chat lines, including accepted orders such as `!bow` and `!trail`.
Each fades within eight seconds at normal speed. The viewer reads these
lines from `/room`. Saves and replays omit the feed. Private replies,
Tactics rules and rejected orders stay off the broadcast.

I opens their inventory. Choose Skills beside their name to see levels
and progress toward the next level. A pushed delivery at four wounds
shows 1200 Hunting XP pending until the city leaves the Basin. Kit returns to equipment. These
controls affect only your view. Escape closes the panel or clears Following.
In the Basin, I shows the citizen’s plan, cargo and gear. O or the
portrait opens the site map. Banked goods count toward the citizen’s
deliveries even when the city later spends them or the cargo spoils.
After a Basin trip, Last Basin lists what that citizen delivered before
the city's spending and spoilage. Scroll to City stores to see the remaining
stock across all expeditions. The browser cannot issue orders or pause
the city. The simulation keeps running while the terminal stays open,
even if the browser closes.

By default the roster comes from the bundled fifteen-person chat fixture. To try
an order, paste this line into the terminal and press Enter.

```json
{ "sender": "LuckyLuka_", "message": "!trail" }
```

## Use your own crew

For a new save, put 1 to 100 citizens in data/crew.json. Keep this
file private. Give each citizen a distinct local ID and a unique display
name up to 25 characters long. The streamer must be in the list.

```json
{
  "streamer": "local:1",
  "citizens": [{ "id": "local:1", "name": "Elspeth" }, { "id": "local:2", "name": "Hazel" }]
}
```

```sh
node orchard/owner.cjs data/custom.json --crew data/crew.json --voyage --viewer
```

Send orders with the account ID. The owner ignores any sender name in
this mode. Only the streamer can order the lens or flywheel.

```json
{ "senderId": "local:2", "message": "!trail" }
```

The terminal trusts whoever writes to it. IDs are identifiers, never
passwords or tokens. The viewer receives the display names. Keep the crew
file with your save. You can reorder its entries. Changes to IDs, membership
or the streamer still require a new save.

To rename a citizen, stop the owner, change only their name in the crew
file and restart. Keep their account ID. The viewer reads the new name
on connection. Items, appearance and Following stay with the same citizen.
The original name remains in the save and local frame data as a permanent
key. Older activity messages can still include it.

For an older custom save, first run the owner with the original crew names.
It keeps a copy beside the save with the suffix `.v1` before writing version
2. If a different backup already exists, the owner stops without replacing
either file. Keep the original crew file with that backup.

### Local chat adapter

With `--crew`, a trusted adapter can also write one message event per line.
For the crew above, this requests a trail for Hazel.

```json
{
  "type": "message",
  "id": "m42",
  "account": "local:2",
  "login": "hazel",
  "display": "Hazel",
  "role": "viewer",
  "text": "!trail",
  "emotes": []
}
```

Send the example as a single line of at most 512 characters. The adapter
must authenticate accounts and handle moderation before forwarding orders.
The owner uses the configured account for both citizen and streamer rights.
Changes to login or display leave the saved name alone. The owner ignores unknown
event types. During a session it rejects duplicate IDs among each known
account’s last 128 command attempts.

Read-only `!hero`, `!risk`, `!status`, `!skills`, `!stock`, `!bag`, `!item`, `!rules` and `!help` requests count toward the session window only. They
can be repeated after restart and never displace saved order receipts.

The first accepted order upgrades older custom saves to at least version 4. The owner
saves a digest of the message ID with the order. The last 128 accepted
order IDs per citizen survive a restart, including a display name change.
Earlier saves have no delivery history. Keep a cursor in the adapter for
older messages and rejected attempts. Plain terminal orders have no ID.

To add a citizen, send this line through the same trusted input with
`--crew`. Leave the original crew file unchanged.

```json
{ "type": "join", "account": "arriving:1", "name": "Ada" }
```

The owner saves the request immediately. Ada joins when unloading starts
at the next ordinary landing, even if she arrived during an expedition.
She can send orders from that point on. Above 20 citizens, new arrivals
walk in from the quay. At any crew size, send `!where` to show your name
above your citizen for six seconds. Up to four calls can appear together.
Further calls wait in order. Repeated calls share one turn. Move the
pointer over a figure for a local label. Use / to find a citizen by name. Once following, F or Tab moves to
the next seat when the game has focus. The 100 places include pending
requests. Each account gets one place. Current names and pending names
are reserved regardless of case. After a citizen changes name,
a new account can take the old name without inheriting orders or gear.
Use the current name for gifts. The viewer receives display names and
stable citizen keys. Account IDs stay private.

A trusted adapter can rename a queued or boarded arrival. For example,

```json
{ "type": "rename", "account": "arriving:1", "name": "Iris", "revision": 1 }
```

Keep a positive, increasing safe integer revision per account across
reconnects. The owner saves the last accepted revision from version 5 onward and
rejects repeats, older revisions and names held by anyone else. Use an
authoritative account update for this event. Ordinary chat messages never
change names. A boarded citizen keeps the same seat and equipment. The
viewer reconnects automatically and restores Following. For starting
citizens, continue to edit the crew file while the owner is stopped.

### Disconnect and return

With `--crew`, the adapter can stop accepting orders for an account while
its citizen keeps working. Send one event per line. The same protocol
applies to the streamer and to queued arrivals.

```jsonl
{"type":"leave","account":"arriving:1","revision":7}
{"type":"rejoin","account":"arriving:1","revision":8}
{"type":"message","account":"arriving:1","session":8,"id":"chat-101","text":"!trail"}
```

Keep a separate increasing positive safe integer for connection events
per account. A reconnect can start with `rejoin` if the adapter missed the
disconnect. Only the adapter assigns this number. Stamp orders with the
session in which they arrived, even if forwarding them later. After a
rejoin, both message events and terminal orders with `senderId` must carry
the latest rejoin revision as `session`. For an account with no connection
events, omit `session`. A leave blocks all orders until a newer rejoin.

The first connection event upgrades the private save to version 6.
A restart keeps the last revision, connection state and message receipts.
Citizens aboard keep working and can lose gear while away. Their places
are permanent. Pending arrivals board on schedule unless the roster fills
and someone else joins. Then the newest offline reservation goes to the
new arrival. A displaced account keeps its name and can chat and use
`!help`. Disconnect and rejoin to try for another offline reservation
before boarding. These accounts show as **no seat** in local chat.
The owner keeps up to 100 extra registrations, then refuses new accounts.
The first replacement saves the boarding order in version 7. The adapter must stay running or keep the
owner’s input open. Closing standard input stops the owner.

### Connect a chat adapter

A trusted adapter authenticates each account and handles moderation.
Use the same account key across display name changes. For example, with
a bound crew and its open owner:

```js
const { orderInput } = require("./input.cjs");
const dispatch = orderInput(crew, owner, {
  publicMessage: (event) => room.send(event),
  privateReply: (account, result) => inbox.send(account, result),
});
dispatch({ type: "message", account: "local:1", id: "m1", text: "Hello" });
dispatch({ type: "message", account: "local:1", id: "m2", text: "!help" });
```

Send the join, rename, leave and rejoin events above through the same
function. Queued citizens can chat and ask for help. Orders wait for
boarding and must be sent again. Dispatch returns a boolean immediately.
A true result means the owner accepted the event. Delivery is best effort.

- Public messages are `{type:"chat",name,text}` for ordinary conversation
  and `{type:"game",text}` for successful lens and flywheel orders.
  Render both as plain text. The owner supplies the name.
- Lines beginning with `!` are commands. Keep the original line and
  result private. Only send replies to the account supplied to
  `privateReply`. A disconnected recipient or missing private channel
  gets no fallback in the room.
- Each callback can return a promise. Each channel admits up to 32
  outstanding sends, then drops new output until a slot opens.
  A delivery error leaves the order in place. Owner errors still throw.
- Use unique message IDs of at most 64 characters. Conversation accepts
  280 UTF-16 units per line, commands 48. Control and format characters
  are refused. Chat has its own 128-ID window per account in memory.
  Keep your own cursor across restarts. Conversation never enters a save
  or replay and cannot evict an accepted order receipt.

The terminal keeps its existing Tactics reply format and accepts orders
only. The read-only Twitch adapter supplies neither output.

### Twitch chat

Start with a separate save and a private data/twitch-crew.json. Replace
123 in both places with the streamer's numeric Twitch user ID and use
the channel login for the name.

```json
{
  "streamer": "twitch:123",
  "citizens": [{ "id": "twitch:123", "name": "actual_login" }]
}
```

Use a [registered Twitch application](https://dev.twitch.tv/docs/authentication/register-app/)
and [user authorization](https://dev.twitch.tv/docs/authentication/getting-tokens-oauth/)
as the streamer. Grant only `user:read:chat`. Supply the raw user access
token without a prefix in the owner's process environment as
`IDLIN_TWITCH_TOKEN`. Keep it out of files, shell history and chat.
The reader needs no client secret. In the unpacked folder run

```sh
node orchard/owner.cjs data/twitch.json --crew data/twitch-crew.json --voyage --viewer --twitch
```

Wait for “Twitch chat connected.” Use chat for commands. The owner
ignores terminal input in this mode and never posts to chat. Stop with
Ctrl+C. The reader checks the account and scope at startup and at least
hourly. On expiry or revocation the city keeps running. Stop the owner,
replace the token and restart. Network failures retry after 1 to 60 seconds.
Messages during outages can be lost.

The first message from a new account requests a place at the next
ordinary landing. Resend any order after boarding. The 100 places include
the streamer and pending arrivals. The reader ignores messages from
other channels in shared chat and skips a short list of common bots.
The account ID stays private. The reader keeps the first login,
using the display name’s capitalization when the two match. Later chat
messages never rename a citizen. Twitch chat supplies no leave or rejoin
events here. Keep saves with explicit local session numbers separate.

The reader remembers 4,096 message IDs and admits up to five messages
per second per sender across the last 10,000 senders. These limits reset
on restart. The owner's saved command receipts still apply. There is no
chat history recovery or handling of bans, timeouts or deleted messages.
Tests use simulated EventSub traffic. Live channel operation is unverified.

## Orders

Above 20 citizens the city usually keeps twelve people on the quay.
If you prefer quay work, you keep that preference even in a larger crew.
Each trail sends its own party out in order. If too many people request
the same trail, you can be waiting on the quay when the hunt ends.
New hunters get an early turn until their first damage bonus. After that,
the longer since your last hit, the earlier you go among volunteers.
On a crowded glass run, the crew with less Engineering gets first turn.

### Ordered Tactics

With private replies, send `!bag` for the first three pieces you own,
including worn and stashed gear. Use `!bag 2` for the next page.
Send `!status` for a private update on your current work and incoming attacks.
In the Basin it includes wounds, cargo and banked deliveries.

Send `!skills` for your three trade levels and XP. Use `!skills hunting`,
`!skills engineering` or `!skills hauling` for your bonuses and the XP
remaining to the next unlock. These replies go only to your account.

Send `!item 43` to read #43 and its numbered rolls before choosing
a line to temper, reforge or keep. Stored magic gear lists matching
travel recipes and cost checks. For example, if only line two on charm
#57 is a resistance, the reply shows `!reel 57 keep 2` and `!stock reel`.
Crafting removes the other line. Inspect a unique to see its effect.
Gear lost in the Basin drops out
of the list immediately.

In a voyage, send `!hero` to see your equipped skill and rank. Choose
`!hero sun` to cleave nearby enemies, `!hero storm` to chain lightning
or `!hero frost` to delay attacks. Each school keeps its own practice.

In the live preview, each region lasts 150 seconds. The city walks for
20 seconds between regions. Send `!home` to return and bank early.
A full bag turns further pickups into cloth on your next return. Worn
gear and unbanked loot are lost if you miss lift-off.
Send `!risk` to check your current hunt before you change orders.
`!risk edge` skips regional leaders. On live hunts and in Alder Basin, `!risk keep` and
`!risk titan` put worn gear at stake. Changing orders after the fight
starts leaves that wager in place. To guard warnings at 35 HP or less,
send `!rule defence guard if hp<=35`. Check it with `!rules defence`.

At Calder Works the Furnace Reaper patrols down from the rail yard.
Step across the narrow side of its fire warning. The second phase
turns the strike lengthwise down the yard. The last phase widens it
across the tracks and fires more often. Guard rules steer the dodge.

With a private reply adapter, send `!help` for the decision names and
`!help recipes` for crafting commands.
Send `!help style` to see the available actions and sensors and get
an example you can paste, such as `!rule style match if level>=1`.
Use `!rules style` to see what you have set.

Send one command per message. Each citizen can keep four conditions and
a fallback for each decision. Rules run from top to bottom. The first
true condition with an available action wins. For example, these orders
send a hunter home with 15 seconds or less to spare, even in a group.

```text
!rule hunt leave if ticks<=150
!rule hunt stay if friends>=1
!else hunt leave
!rules hunt
```

`!move hunt 2 1` puts the group rule first. With one companion and
100 ticks left, the hunter now stays. `!set hunt 2 180` changes the time
threshold on the second line. `!remove hunt 1` deletes the group rule.
Use `!clear hunt` to restore the previous hunt plan or `!clear all` to
remove all eight ordered programs. Existing single orders stay in place.

| Decision | When it runs                                   | Read                                         | Choose                            |
| -------- | ---------------------------------------------- | -------------------------------------------- | --------------------------------- |
| job      | Next landing assignment                        | glass, fuel, parts                           | quay, scout, first, second, third |
| work     | Assigning quay jobs in crews of six or more    | glass, fuel, parts                           | oil, iron, still, forge, lift     |
| lift     | Opening the lift                               | glass, level                                 | brace                             |
| haul     | Picking up a numbered hunt drop                | ticks, glass, level                          | dash                              |
| hunt     | First quarry falls                             | ticks, friends, load                         | stay, leave, snare                |
| bench    | Eligible for a fitting                         | glass, held, fur                             | bank, fit                         |
| make     | After bench and freight bookings at departure  | held, orders, iron                           | glass, weave                      |
| style    | Combat assignment, new pack or Basin departure | destination, friends, level and checks below | sword, bow, musket, briar, match  |
| site     | Leaving for the Basin or starting another trip | ticks, saved, wounds, stock                  | site ID                           |
| cargo    | Picking up Basin goods or leaving the mill     | ticks, load, saved, level                    | recall                            |
| hurt     | Recovering from a hit in the Basin             | hp, friends, ticks                           | return, resume                    |

Use `<`, `<=`, `==`, `!=`, `>=` or `>` and a whole number from 0 to 9999.
Write the comparison without spaces. Each message can have up to 48
characters. A rejected edit leaves the previous program intact.
Every decision accepts `default` to use the ordinary plan. This is the
initial fallback. If the chosen fallback is unavailable, the ordinary
plan runs.

- Glass is your stash. Fuel and parts belong to the city. The three
  trail choices request a scouting place on that road. The city fills
  essential jobs first. A trail request can win and still leave you on
  the quay. Compare the requested trail in `last.action` with the station
  in `last.applied`. The next job row does not run.
  `!else job quay` and `!rule work forge if parts<2`
  request the forge when parts run low. If someone has claimed it,
  the next eligible rule gets a turn.
- At Engineering 2, `!rule lift brace if glass>=2` spends one of your
  banked glass to keep the crossing open for three extra seconds. Only
  the operator can pay. Here `level` is your Engineering level before
  the lift awards XP. Use `!else lift brace` to spend even your last
  glass. If you lack the level or the glass, the next rule gets a turn.
  You can ask for the lever with `!else job quay` and `!else work lift`.
- At Hauling 25, `!rule pack stash if bag>=6` moves one stored magic
  drop into your shipboard stash before an ordinary trail fight. The lowest
  eligible serial goes first. Worn gear, offers, tempered or reforged pieces
  and drops from saves made before Pack stay put. Use `bag` for occupied
  bag slots, `room` for free stash slots and `level` for Hauling.
  `!rules pack` shows the last decision and the serial moved.
- At Hauling 2, `!rule haul dash if ticks<=150` spends one banked glass
  to run 25% faster with a new hunt drop when at most 15 seconds remain.
  Here `level` is Hauling, `glass` counts your stash and `ticks` is 9999
  before the lift opens. A full bag means no drop and no charge. Dash
  lasts until you reach the quay or the flood takes you. The ferry still
  costs you the drop. Use `!help haul` for the rule.
- At Hunting 20, `!rule hunt snare if friends>=1` keeps you fighting
  alongside a companion and spends your first kill’s glass to delay
  the leader’s charge by three seconds. The rest of your rewards stay
  with you. Use `!else hunt snare` to try it whenever earlier rows miss.
  You can write the rule before reaching 20. The kill that earns level
  20 can trigger it. One hunter per pack sets a snare, in crew order.
  If you’re below 20 or someone else got there first, the next rule
  gets a turn. Snare only works on trails. Look below Find citizen
  for the hunter’s name, glass spent and seconds left.
  At Hunting 30 your Bow hits deal 4 extra damage during those three
  seconds, even if another hunter set the snare. The arrow must land
  before the timer runs out. Briar cannot extend the bonus.
  At Hunting 35 a Musket hit deals 6 extra damage in the last second
  of a trail charge. The shot must land while the charge is counting down.
  Snare and Briar pause the countdown and the bonus.
- Friends counts others in the fight before anyone changes direction.
  Load is cargo before the first kill pays out. Ticks run at ten per
  second. Held counts fitted glass even in a stored kit, and fur is the mantle material rank.
  `!rule bench bank if glass<2` holds off fitting until you have a spare.
- `!rule make weave if orders>0` asks for a paid loom shift.
  Add `!rule make glass if held<3` to try the kiln if you miss the loom.
  Orders counts paid garments still waiting for a weaver. Iron is the
  city's stock after reserving freight. These values are read when the
  crew boards, even if a Basin stop comes before work starts. Editing a
  rule after booking leaves the job in place until the next crossing.
  The kiln needs two oil and one iron. You must prefer quay work, have
  fewer than three glass fittings and be free of bench, freight and press
  reservations. Fewest previous castings wins, then crew order.
  The loom takes the oldest orders first, breaking ties by client seat.
  You need time to walk there, sew and return. Bench, freight, garden,
  mews and glass loan work rule you out. The regular oil and iron hands
  keep their posts, except a lone smith when the forge has no work.
  The east loom normally starts 47 ticks after the west loom. A long
  walk back can bring either start forward.
  Volunteers come first at each shop. The west loom goes first when
  both sides volunteer for one order. On each side, fewer honours wins,
  then the nearer berth, then crew order. A lost place lets the next
  legal row run. `!rules make` shows the winning row and actual job.
  A result of `default` means you took neither paid weaving nor casting.
- `!rule style match if level>=1` uses the worn weapon’s style.
  A stored or offered weapon counts as level 0. Without a worn weapon,
  `match` skips to the next row. Try `!else style bow` for a fallback.
  `destination` is 1 or 3 for a combat trail and 0 for the Basin.
  `friends` counts other hunters on that trail or other scouts assigned
  to the same Basin site, excluding those heading home, home or fallen.
  For example, `!rule style briar if friends==0` picks Briar when alone.
  Use `!help packs` for trail hazards. On the trail, `nova` (Frost Nova harts),
  `carts` (powder carts), `drones` (shock drones), `ward` (frost spirits),
  `brood` (fire-spitting drakes), `leech` (healing lynx), `haste` (charging herd or diving herons) and `thorns` (Pale Mere ice spines) read 1 if that group
  is alive on your trail. In the Basin, `brood`, `ward`, `drones` and `carts` apply. Drakes at sites with
  four or more assigned scouts have two hatchlings. Each spits fire at the first
  scout to shoot it. Use `!rule style sword if brood==1` to avoid the wound.
  At the same party size, keepers have two moths. Each bolt wounds one scout.
  Use `!rule style briar if ward==1` to delay their casts.
  Reapers with four or more assigned scouts have two shock drones. Try
  `!rule style musket if drones==1` to shoot them before they fire.
  At busy sower sites, try `!rule style bow if carts==1`. A Sword killing blow
  blows up the cart and wounds the attacker.
  On trails, `!rule style bow if rare==1` keeps you outside the gold shockwave
  from the Sun Steps keeper or any leader with four or more escorts.
  The condition reads 0 in the Basin.
  For trail fights, put
  `!rule style musket if nova==1` above `!rule style bow if carts==1`
  and use `!else style match` to follow your weapon elsewhere.
  From Basin visit six, `!rule style sword if drill==1` sends a Sword
  escort when at least one companion is assigned to the same live seed
  drill before its second swing. It checks the site at departure. Solo
  scouts and trail parties see zero.
  From visit seven, `!rule style musket if reaper==1` picks Musket
  when you leave alone for a live reaper. The row checks assignments
  at departure, even before the first swing. Relief arriving later
  slows the reaper without changing your weapon.
  From visit eight, two Opal scouts can each set `!rule style musket if sweep==2`
  and `!else style bow` to split styles. At departure, `sweep` is one plus
  the number already assigned and still out, with simultaneous departures
  ordered by crew number. Positions stay fixed for that trip. Outside a
  live Opal fight or its approach the value is zero.
  When the lift reopens with a new pack, hunters ready at the quay
  recheck style plans that use any of the seven pack conditions. Only
  ready hunters on that trail count as friends then. Other style plans
  keep their original assignment.
  Edits wait for the next outing. A manual style order overrides the
  choice for the current outing.
  `default` keeps your current style. Quay and waterworks jobs skip this decision.
- Try `!rule site reeds if stock<4` then `!rule site copper if stock<2`
  to gather for Bindweed. Each row counts its own material in city
  stores plus deliveries already banked by the crew this visit, before
  spoilage and spending. Loads still on the road do not count. Two
  gatherers can set out for the same shortfall. Use a named site for
  stock. An unmatched plan keeps the usual route unless you set an
  alternative such as `!else site salt`.
- `!rule site silver if ticks>900` and `!else site iron` try Silver while
  there is time. Empty sites and trips that cannot fit before departure
  are skipped. Use a lowercase site name with hyphens, such as `bog-oak`
  or `river-glass`. Saved counts goods delivered in this expedition.
  Wounds are read before healing on return. A direct recall or site
  order takes precedence for that trip. The program chooses again on
  the next one. `!rule hurt return if hp<=2` turns back early.
  Resume cannot override a recall or the normal wound limit. A return
  chosen by a row reads “Rule return” until the trip ends or a
  different action takes over. The card keeps the condition private.

Use `!rules site` or another decision name to inspect the current rows
and fallback. After a decision, `last` shows the winning row, requested
action, applied order and voyage tick. The row after the last condition
is the fallback. Zero means the ordinary plan ran because no option
was available. Edits clear that decision's trace.

The local owner writes a JSON reply to standard error with the account
and result. Rejected Tactics edits and inspections include a short
`hint` alongside `"accepted":false`. For example, `!rule style bow if hp<3`
lists the sensors available to style rules. A trusted local adapter
can pass a callback to `orderInput` and deliver the result to that account
alone. Keep standard error private. The read-only Twitch reader does
not send or print these replies.

Each account gets four private replies in any ten simulation ticks.
Help and inspections share this limit and leave the save unchanged. Edits still take effect when valid, even
when the reply limit is reached. Restarting the adapter resets the limit.
Public frames omit the rows, trace and retreat condition. The viewer gets
a flag for the retreat warning and the reason for the return.

### Hunt plans

Send a plan before the first quarry falls. It stays with your citizen
across ordinary landings. Inventory shows the plan under Plan. For a
custom `!stay` condition the inventory and ticker say `Hunt rule`.
Only the owner saves the expression. The Basin uses its own orders and
keeps the hunt plan for later.

- `!hunt first` brings the first drop home. `!hunt second` stays for the leader.
- `!hunt timed 180` stays only with more than 18 seconds before the flood.
  Before the lift opens on early ice, `lift_eta` reads 9999 ticks.
- `!hunt pair 180` also needs another hunter who will stay. Two hunters
  using this plan can stay together. The margin is in tenths of a second,
  from 0 to 600. Omit it for 150.

For a different rule, send a Tactics condition of up to 42 characters.

```json
{ "sender": "SirNapsAlot", "message": "!stay lift_eta > 120 and friends_near(1)>0" }
```

Here `lift_eta` counts ticks until the crossing floods, with ten ticks
per second. `friends_near(1)` counts the other hunters fighting this pack
before they decide whether to leave. Use `!hunt pair` when you need a
companion who will stay. A false condition or a calculation fault sends
you home. Invalid syntax leaves your previous plan in place. The margin
is a departure decision and cannot guarantee a safe crossing.

### Fitting rules

Send `!fit banked(glass) > 1` to wait until you have a spare river glass
before taking a fitting. Press I and look under Plan for the last decision.
The rule applies to your own bench work, including mantle fittings and
changes of kit. Lending glass and taking other jobs are separate choices.

The city checks the rule when it books the benches at departure, before
any Basin detour. A new rule shows **pending** until you qualify for a
fitting. **Accepted** means you took a place in the queue. You can still
lose your trade-in in the Basin. **Held** means you skipped the appointment.
A calculation fault also skips it. Changing the rule leaves an existing
appointment alone.

Use up to 43 characters after `!fit `. The only sensor is `banked(glass)`,
your stored river glass. Invalid orders leave your rule alone. Send
`!fit default` to resume automatic fittings. Send these orders outside
the Basin.

### Reforging resistance

Send `!stock reel`, `!stock starch`, `!stock bind` or `!stock hoist` to compare your
glass and city stores with the recipe cost. The reply is private.
For one material, try `!stock river-glass` or `!stock flour`. During a
Basin visit the total includes banked deliveries, as in a site rule.
Those deliveries can still spoil or be spent before the city leaves.
Only stored goods can pay for crafting. If the crew still needs an ingredient,
the reply suggests a gathering rule or a trip to the mill. It never changes your rules.

During travel, open a stored coat or charm in Loot and expand Reforge.
For example, `!reforge 1 1 fire` changes the first line of #1 to fire
resistance. You keep its tier and percentage and lose the previous
resistance. Fire helps against the drake, cold against the lynx and
lightning against machines. You can’t add the same resistance twice.

Each change spends one of your banked glass and two units from city
stores. Fire uses Copper, cold uses River glass and lightning uses Lead.
Numbers in parentheses show your glass and the city's stock. Send `!else site copper`
to seek Copper in the Basin. Chat spends immediately. The local card
asks you to confirm. The same locks apply as for Temper. Send `!help reforge` for the prices.

During regional hunts, boarding or travel, rig a stored level 10 or higher magic padded coat with
`!hoist 43 keep 1`. Replace 43 with its number and choose the line to keep.
The other line is lost. Hoist costs 3 personal glass, 4 city Hemp and 2 city
Wool. Finish any booking or commission first. Loot shows both choices before
you pay. Send `!help hoist` for the recipe.

During travel, use `!reel 45 keep 1` on a stored level 10+ magic charm
whose first line is a resistance. Use `keep 2` if the resistance is on
line two. The Field reel keeps that line and the item number. You lose
the other line and pay 3 glass, 4 Tin and 6 Flax. Wear it alongside a
charm to gather at Basin deposits in 1.4 seconds instead of 2.6.
The mill runs at its usual speed. Check the cost with `!stock reel`.

For shorter trail staggers, make Buckram instead. During travel,
`!starch 43 keep 2` keeps line two of a stored level 10+ magic padded
coat. It uses three personal glass, eight Flour and two Wool from city
stores. Mill barley on a previous visit for the flour. Wear the coat
to cut three ticks off trail stagger, down to three ticks. It gives
no protection from a lethal Basin hit. Send `!help starch` for the cost.

Wear Hoist into the Basin. On a lethal hit it tears back to a magic coat
with the same number and the line you kept. In a breach you keep fighting
at 1 HP. Finish the fight before the next hit.

During a regional hunt, boarding or travel, `!salvage 17` permanently dismantles your stored or stashed
drop #17. The city gets 4 Hemp and 2 Wool, enough cloth for one Hoist.
Check the number with `!bag` first. Worn gear, offers and queued swaps are
protected. Finish any booking before salvaging. You can rig a stored Hoist
in the same window. Rig it before you send `!ready` or cancel the queued
swap first. The coat stays in storage until departure.

On a gathering expedition the fifth wound sends you home at 1 HP even
if you chose Push. You can rig the coat again during travel.

### Hunt loot and crafted clothing

Send `!bag` to find a piece and `!item 12` to inspect #12. During a regional
hunt or boarding, `!ready 12` reserves a stored hunt item for departure.
You can also choose a stashed item if you wear something in that slot.
The two pieces swap places, even with a full bag. A new choice replaces
the previous one. Send `!ready cancel` to keep your current equipment.
The swap happens before the next Basin visit, so a wager can cost you
the new piece. Check `!risk` for your orders and any shortage of reward space.

Press I and open Loot to read a piece’s number and modifiers. The local
broadcast shows equipment changes as the owner receives orders. Send
these during travel between landings, outside the Basin.

- `!wear 1` puts on stored piece #1 and stores the previous piece in that slot.
- `!store 1` removes it and keeps it safe aboard.
- `!give 1 Rowan` offers a stored piece to the citizen currently named Rowan.
  Rowan sends `!accept 1` before unloading starts. The sender keeps the
  piece until then. Wearing it cancels the offer. A new offer replaces it.
- `!discard 1` permanently removes a stored piece.

You can wear a coat, a charm, a tool, one weapon, a mantle, a sash, a cloak and a jewel.
During travel, `!fletch 53 keep 2` turns a stored level 10+ magic Bow
into Kestrel. It keeps line 2 and removes line 1. Check `!stock fletch`
for the three glass, four Flax and six Salt. Wear the bow and use Bow
style. If a Basin enemy targets another fighter when you loose an arrow,
it deals six extra damage, even if that fighter recalls before impact.
The bonus applies after critical damage and only in the Basin.

During travel, `!bind 53 keep 1` turns stored magic Briar weapon #53
(level 10 or higher) into Bindweed. Keep the chosen line and lose the
other. This costs 3 personal glass, 4 city Reeds and 2 Copper. Equip it
and choose Briar to hold a charging enemy for 18 ticks on trails and in
the Basin. A hit during an existing hold does not extend it.

Choose `!sword` for blades, `!bow` for bows, `!musket` for guns or
`!briar` for thorn switches and staves while style changes are available. A mismatched piece stays worn and can still be lost in the
Basin. Its modifiers are inactive until the style matches.

Bring a lynx pelt home from Rimewater to have a mantle fitted at the
bench. The first fitting costs one stored river glass. Wear your tawny
mantle to upgrade it with silver fur for free. It keeps its number.
A tawny mantle cuts two ticks from road stagger and a silver one cuts
four. Both shorten a boar knock-down from twelve ticks to seven.
M or `!mantle` switches between the full cloak and the collar. Your
choice stays with you when you trade the mantle.

Only the mantle you wear counts at the hunt and the bench. Store it
to collect pelts for another mantle to trade. Even during a booked
upgrade, taking off the tawny mantle before the clasp closes makes
a separate silver mantle for one glass. Without glass, you keep the
fur for a later crossing.

Regional drops need bag space. When the bag fills, check `!bag` for a
spare you can move. During hunts, boarding or travel, `!stash 39` moves
a stored hunt item to one of twelve places aboard. Offered and queued
pieces stay put. Use `!store 39` during travel first if you wear it.
A stashed piece keeps its number and rolls through a fall or missed
departure. It gives no bonuses.
Use `!take 39` to put it back in a free bag place before wearing,
giving or discarding it. The Loot card shows both counts.

**The Rattle** is a charm with Fortune. From item level 10, one hunt
roll in 100 gives this charm. Wear it to draw the next trail charge.
It can't turn a charge that's already moving. If several hunters wear
one, the first in crew order draws the attack.

If the wearer is the last target and still fighting when the second
rank falls, each fighter with bag space gets another chance at rare
gear. A failed rare roll gets one retry. You still receive one piece.
There’s no second chance at a unique. The charm’s lure only works on
trails. You can trade it or lose it with the rest of your worn kit.

**The Blot** can drop from item level 10 onward. One hunt roll in
a hundred gives this unique blade in place of a rare item. Wear it
and use Sword to land the killing blow on a trail’s first rank. The
burst takes half the next rank’s starting health, rounded down.
For example, **Kill −8 · Burst −13** means you dealt the last 8 damage
and the next rank starts with 14 health instead of 27. Only the blow
earns hunting XP. The burst has no target at a Basin site.

You can trade, stash or lose the blade like other hunt weapons.
Unique items cannot be tempered.

During travel, open **Temper** on a stored hunt item to see which
lines you can improve. For example, `!temper 12 4` spends your own river
glass on line 4 of #12. The command spends immediately. In the local
viewer, pick a line and confirm the price. One glass adds one point.
At the top of a tier, three glass buys the first value of the next tier
if the item's level allows it. A level 10 charm can go from +2 fire
(T6) to +4 (T5). A level 2 charm stops at +2.

At Engineering 30, add `silver` when crossing a tier to get its highest
roll. For example, `!temper 44 1 silver` takes +2 fire to +6 instead of
+4. It spends three of your glass and four each of the city's Silver
and Salt. Send `!help temper` for the prices.

Take the item out of the shipboard stash first. You can't temper an
offered item, during a Basin trip, or while booked for work or a loan.
The improvement stays on the item when you give it away.

You have six bag places for hunt items, including worn gear. One mantle
fits alongside them, as do one sash, one cloak and one jewel of each
family. A second mantle takes a regular place. A glass kit uses no place.
For gifts other than jewels, the recipient must have fewer than six
pieces at both offer and acceptance. Leave jewels, glass kits and stashed items out of that count.
Gifts Full still lets you accept a missing jewel family.
A stored or offered mantle gives no protection. It stays aboard if
you fall or miss the departure in Alder Basin. A worn mantle is lost
in either case, but survives an ordinary flood rescue.

Your first glass fitting or loan gives you a numbered kit. A Glass blade
can take three inlays. A Runner’s kit gets ice cleats first, then a pack
harness and finally one inlay. Each inlay adds one damage per hunt hit.
Cleats open the ice shelf, halve the slowdown on ice and shorten a lynx
stagger by four ticks. The harness speeds a loaded return by 20%.
Use `!kit` to switch patterns at the next fitting. A refit costs nothing
unless you add another glass. The number stays the same.

Send `!store 5` to leave kit #5 aboard or `!wear 5` to put it back on.
Both work during travel outside the Basin, unless you have a bench
booking or either part in a glass loan handoff. You can’t give away or
discard a kit. Stored glass gives no benefits and the bench leaves it
alone. Stored glass still counts towards your three fittings. You owe
borrowed glass until you repay it, even if you store or lose the kit.
Worn inlays count when assigning hunters, so storing a blade can change
who joins your party. Use `!trail` to request a trail.

A worn kit survives the flood ferry. If you fall or miss the lift in
the Basin, you lose the entire worn kit. The next fitting gets a new
number. A stored kit survives both losses. Decide before the landing
that leads to the Basin. The inlay helps in the hunt on that landing
but adds no damage in the Basin.

The private checkpoint counts item numbers and hunt rolls separately.
Both start at one. Only a hunt item that enters a bag advances `nextRoll`.
A full bag skips the roll. A transfer, loss or discard leaves both
counters alone. Public frames omit `nextRoll`, including older graph frames.

For an older save, subtract the lifetime mantle, court and jewel counts
(`tailored`, `woven`, `jeweled`) from `nextLoot` once on load. Missing
counts mean zero. The result must match any saved `nextRoll`. It ranges
from one through `nextLoot`, which must be a safe integer below
`Number.MAX_SAFE_INTEGER`. The number of rolls must cover all hunt gear still owned.
Once a glass kit has been numbered, the save carries its own roll count
even before the first drop. Lost kits leave gaps in the serials.

### City work and expeditions

At Pale Mere, send `!tow` from the belfry worker to toggle the bell
order before winding finishes. Ringing costs one glass. After 1.4 seconds
the lights mark the ice crossing and the fog lifts from the widow trail.

At Calder Works, send `!valve` from a scout on the upper haul line
before reaching the pipe. Repeat to cancel before the final approach.
One scout can stop for 1.8 seconds to close the discharge. After another
0.9 seconds the far party can cross the ford at full pace until departure.
A recall during the turn takes effect once the valve shuts.

During travel after a Basin harvest, send `!cordial` while a grower has
a free bottling shift. It costs three pears, one salt and two reeds.
Repeat before bottling starts to cancel and recover the ingredients.
The next time that citizen walks a load back to the quay, they move
20% faster for that return. A rescue ends the effect.

After the first return from the Basin, send `!sash` to commission a
silver sash for three flax and two silver. Repeat to cancel before a
weaver takes the order. Inspect the citizen to check progress. Once
finished, the same order stores or wears it.

Send `!laurel` to reserve four wool and two hemp for a green cloak. The
same cancellation and wear controls apply. A citizen can wear both
garments and can have one unfinished order at a time. The order holds
a place until the weaver finishes, even if all six hunt places fill up.
You cannot accept another piece of a kind you own or have on order.

A commission arrives worn. A gift arrives stored. Find its number and
maker under Loot. Use the same store, wear and trade orders as for a
mantle. A worn sash cuts road stagger by one tick, down to the three-tick
minimum. The card compares a nine-tick fire hit with and without the sash.
A cloak covers a mantle without changing its protection. A fall or missed
departure costs both layers if worn. Stored pieces survive.

### Guard jewels

Bring a guard find back to the city to give it a number. A better find
of the same family raises its rank and keeps the number, the setting and
the original finder's name. You can keep one scale, one pearl and one
keeper piece alongside the six hunt places. Only one goes on the clasp.
Use `!storeJewel` to take it off and `!jewel` to wear it again or cycle
through your pieces in the order you got them.

During travel, use the numbered Loot orders to wear, store, discard or
trade a jewel. The recipient needs room for that family even when they
accept a pending offer. A gift arrives stored with its setting intact.
Falling or missing departure costs the worn piece. Stored pieces survive.

Each rank on the clasp cuts road stagger by one tick. During travel,
choose one permanent setting for the worn piece.

- `!setOpal` costs six opal and two silver. Each rank cuts Basin stagger
  by one tick.
- `!setAmber` costs two amber and one silver. Each rank adds one damage
  against elites on a scale, one glass per elite on a keeper piece or
  another tick of road stagger reduction on a pearl.

Send `!help city` for a private report on the order window and queued fittings.
Each material shows stock over cost. The flywheel draws on the hold and
the lens uses deliveries from this visit. Only the streamer can order.
Repeat the command before the deadline to cancel.

On a later Basin stop the fixture streamer can spend six tin, five
quartz and four bog oak from previous trips on a permanent flywheel.
Send the same order again to cancel before the last 72 seconds.
On later visits, use the same command to upgrade once per stop. Tier II
costs 12 tin, 10 quartz and 8 bog oak. Tier III costs 6 tin, 18 quartz
and 12 bog oak. The reserve holds 6, 9 or 12 strokes.
From the first fitting, each shield stroke earns its worker 60 Engineering
XP. Each unit banked on that visit earns its carrier 80 Hauling XP on
departure, up from 3. Tier IV fits a split clutch for 24 silver, 12 amber and 32 bog oak.
It keeps 12 slots. With the shield empty, a heavy nightwing takes one
stored stroke instead of two.
Tier V winds copper around the hub for 28 Copper, 10 Quartz and 32 Hemp.
Use `!rule site copper if stock<28` to gather the copper on an earlier visit.
With at least 12 shield charges, a heavy nightwing takes one charge
instead of two. Below 12 the usual cost returns. The split clutch stays fitted.
At Engineering 25 a stroke gives two charges below eight shield charges
with no reserve left. At Engineering 35, a fitted lens doubles shield strokes
even above that threshold or with a reserve. Each stroke stops at capacity.
At Engineering 40, a stroke gives four charges when the shield and fitted
flywheel are both empty. This also works on the first stroke of the siege.
A full shield still banks one stroke. Each earns 60 XP with a flywheel. From visit six,
watch for Wave 3 rush on even visits and Wave 2 rush on odd ones. On visits
9, 12, 15 and every third visit after that, Wave 1 rushes instead. Its hits
land in the first six seconds of the attack. Gather Amber and Silver early
so the streamer can order a lens before the shield goes up.

Use `!rule cargo recall if ticks<=700` to finish your Basin route after
a pickup in the last 70 seconds. Load counts the new bundle. Saved counts
earlier deliveries this visit. Level is Hauling. A mill order waits until
the flour is ready before checking the rule. A new site order takes priority.
With no matching rule, the carrier can leave again after delivery.

At Hauling 35, take the Barley route and send `!mill` before reaching
the quay with your load. Eight barley makes 16 flour instead of 12.
Only one carrier can reserve the mill. Send `!recall` before milling
finishes to keep the barley. After milling, `!rule cargo recall if load>=16`
brings the flour back at full pace.

At Hauling 30, send `!recall` while bringing a load back to walk at full
speed instead of 85%. You keep the load and stay aboard after delivery.
Ordering another site cancels recall. Queues still apply.

At Hauling 40, send `!gather Iron` while bringing back Salt. You keep
the Salt and walk at full pace while Iron has stock. At the quay you
bank the Salt before heading out for Iron if time allows. This works
with any two different sites. If someone empties the next site before
you get back, you slow down again. Use `!recall` to cancel the trip.

With more than 20 citizens, **Wave 1 · both banks** means some of the west
flight will hit midway through the opening rush. Send `!recall` while
there's still time to reach a winch. Anyone who stays out can keep hauling,
but fewer hands will be there to recharge the shield.

```json
{ "sender": "joshyboy88", "message": "!flywheel" }
```

A gather order from a shield winch can wait for people coming up the ramp.
If the trip looked safe when you ordered it, the worker checks again before
leaving the winch and at the foot of the ramp. If the queue used up the
return time, the worker stays to tend the shield. Orders already too late
when sent still go ahead. The estimate allows for walking and gathering.
A fight can still cost you the trip.

During a Basin stop, citizens can send `!gather Pears` (or any site name),
`!recall`, `!mill`, `!madder`, `!push`, `!withdraw`, or a combat style
(`!sword`, `!musket`, `!bow`, `!briar`). Once one amber and two silver are
banked, the streamer can toggle the shield lens with `!lens` before the last
72 seconds. The terminal trusts the supplied name or ID. Never pipe public
messages into it directly. The read-only feed exposes the full game state to
local processes on the same computer.

At Silver, Tin and Quartz, a scout fighting with a sword draws the
aqueduct keeper’s next blow away from ranged companions. The keeper
can turn on them while the sword scout is staggered or heading home.
Watch the chevron before contact. If several sword scouts are fighting,
the keeper rotates among them in crew order.

From visit nine, the Quartz keeper reaches for the farthest fighter on
its second swing and every other swing after that. **Quartz · Back line**
marks the target on Follow. A Musket scout can draw the blow away from
a Bow. If the escort recalls before impact, watch the chevron switch.
When everyone fights at the same range, the keeper rotates as usual.

From the sixth Basin visit, seed drills at Bog oak, Resin and Pitch
guard against groups of ranged fighters for the first two swings.
**Guard −2** takes two damage off each shot, down to one. Send a
Sword scout to the same site. While they’re fighting, the guard opens
even for shots already in flight. A lone fighter faces no guard.

At Copper, Slate and Lead, the reaper aims at the closest fighter when
it starts a swing. Send `!sword` before setting out to stand in front.
At Amber, River glass and Opal, the drake dives at the farthest fighter.
Send `!musket` to draw its dive away from a companion at the deposit.
From visit eight, the Opal drake sweeps a second fighter using the
target’s style. The first matching companion in crew order sees
**Sweep · Mix styles**. Mix Bow and Musket to keep apart, or send `!recall`
before the dive lands. A pursuit against a runner cannot sweep.
Equal distances rotate by hit count in crew order. A scout who has just
been struck is staggered and cannot be picked for the next swing, so
two scouts take the hits in turn after the first. With three or more
at different distances, the two that rank first share the hits.

From the seventh Basin visit, a reaper speeds up after its second hit.
**Fast swing** means a lone fighter has 1.9 seconds instead of 2.8
for a full swing. Send another scout to the deposit. While both are
fighting, the windup runs at normal speed. A Briar hold pauses it.

At Hunting 40, wear a blade and choose Sword to parry the reaper’s
third swing from visit seven. The targeted scout sees **Parry ready**
and takes no wound or stagger. The next swing lands normally. The
count belongs to the reaper, even if it changes targets. Try
`!rule style sword if reaper==1` for solo trips.

Watch for the gold chevron. It turns red for the last ten ticks.
Joining a fight leaves a reaper or drake locked on its scout. If that
scout leaves the fight, the next target gets a fresh warning. At Opal
the drake can pursue a runner for 72 road units. A fighter can draw it
off a runner until the last five ticks, when the leap is committed.

### Retreat rules

During a Basin stop, send `!retreat hp <= 3` to head home after the
second wound. The scout checks the condition when the stagger ends,
even if a companion defeated the guard during that time.
A false condition lets the scout resume. A calculation fault sends
the scout home. A recall, change of destination or retreat already
underway takes priority.

Use up to 39 characters after `!retreat `. Health (`hp`) starts at five.
`friends_near(1)` counts other fighters at the same site, including those
still staggered. Scouts already heading home do not count.
`lift_eta` counts ticks to departure, ten per second.
For example, `!retreat hp <= 3 and friends_near(1)==0` leaves earlier
when fighting alone.

The rule lasts for this expedition. Send `!retreat default` to clear it.
Invalid input keeps the current rule. The usual four-wound retreat still
applies unless you send `!push`. Even then, a true condition brings you
home. A pursuing drake can still catch you on the way back.

Use Ctrl+C to save and stop. Run the same command to resume. Keep the
data folder when replacing the game files. The owner saves every ten
seconds and on accepted orders. It does not advance while stopped.

For a separate browser game, open `orchard/index.html` (or
`orchard/index.html?voyage` for Basin detours) directly. Its save
stays in that browser profile. It cannot resume the terminal's voyage.

In Alder Basin a fifth wound or missing departure costs your carried
load and equipped rewards. Banked deliveries and stored items survive.
Inspect Lost gear after the city leaves. A fallen citizen recovers
aboard after eight seconds or at departure, whichever comes first.
