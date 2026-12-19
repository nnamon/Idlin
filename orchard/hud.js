// One drawing per fact. The same paths are used at both broadcast sizes.
const hudInk = {
  loom: "M3 3V21M21 3V21M3 5H21M3 19H21M7 5V19M12 5V19M17 5V19M2 14L19 9L22 11L5 16Z",
  covered: "M2 8L12 3L22 8L12 13ZM2 12L12 17L22 12M2 16L12 21L22 16",
  time: "M5 2H19M5 22H19M7 2Q6 9 12 12Q18 15 17 22M17 2Q18 9 12 12Q6 15 7 22M9 6H15M9 19H15",
  shield: "M12 2L21 5Q21 17 12 22Q3 17 3 5Z M12 5V18",
  glass: "M4 7L13 2L20 7L17 19L10 22L4 15Z M4 7L11 10L20 7M11 10L10 22M13 2L11 10",
  bag: "M8 3L16 3L14 7Q25 22 12 21Q-1 22 10 7ZM7 7H17M12 7L15 13",
  fuel: "M12 2Q13 7 8 11L7 7Q-1 23 13 22Q24 19 17 9L15 13Q16 6 12 2ZM10 19L13 14L14 19",
  fitting: "M7 3H17L22 12L17 21H7L2 12ZM8 12A4 4 0 1 0 16 12A4 4 0 1 0 8 12",
  gear: "M4 7L9 3Q12 7 15 3L20 7L22 13L17 14L18 21H6L7 14L2 13ZM12 8V20",
  moth: "M12 8Q8 2 1 4L4 13L9 14L5 17L8 21L12 16L16 21L19 17L15 14L20 13L23 4Q16 2 12 8V17M12 8L9 3M12 8L15 3",
  flood: "M12 2V10M12 13V14M2 16Q5 13 9 16T16 16T23 16M2 21Q5 18 9 21T16 21T23 21",
  lift: "M3 20H21M6 20V4H18V20M9 11L12 8L15 11M12 9V16",
  crew: "M12 3A4 4 0 1 0 12 11A4 4 0 1 0 12 3M4 21Q5 13 12 13T20 21Z",
  fight:
    "M4 3L8 4L18 16L16 18L4 7ZM13 19L19 13M17 17L21 21M15 8L20 3L19 8L17 10M9 14L3 21M5 13L11 19",
  back: "M4 11L11 4M4 11L11 18M4 11H16Q21 11 21 20",
  delivery: "M3 4V17H20M7 6H18V14H7ZM12 6V10M6 20H8M16 20H18",
  bow: "M3 3Q20 3 21 21ZM5 19L21 3M15 3H21V9",
  sword: "M4 21L9 16M4 12L12 20M7 15L17 3L21 2L20 7L10 17Z",
  musket: "M2 18L9 12L12 12L21 3L23 5L13 15L10 15L5 22ZM10 16Q16 19 15 14",
  briar: "M5 21L17 4M11 13Q3 7 6 5Q11 5 11 13M14 9Q22 10 22 5Q17 4 14 9",
  crit: "M10 2H18L13 10H20L6 23L10 14H4Z",
  sites: "M2 6L8 3L16 6L22 3V18L16 21L8 18L2 21ZM8 3V18M16 6V21",
  zoom: "M10 3A7 7 0 1 0 10 17A7 7 0 1 0 10 3M15 15L22 22M6 10H14M10 6V14",
  feather: "M3 22L16 7M7 17Q4 4 21 2L19 10L14 11L17 12Q13 18 7 17Z",
  tool: "M5 22L15 9M6 4L12 2L22 10L19 14L9 6Z",
};
function glyph(key) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("glyph");
  const path = document.createElementNS(svg.namespaceURI, "path");
  path.setAttribute("d", hudInk[key]);
  svg.append(path);
  return svg;
}

function counter(id, ...facts) {
  const node = get(id);
  const key = JSON.stringify(facts);
  if (node.dataset.facts === key) return;
  node.dataset.facts = key;
  const description = [];
  node.replaceChildren();
  for (const [icon, amount, label] of facts) {
    const item = document.createElement("em");
    if (icon) item.append(glyph(icon));
    item.append(String(amount));
    node.append(item);
    description.push((label ?? icon ?? "") + " " + amount);
  }
  node.setAttribute("aria-label", description.join(", "));
}

function clockSlip(place, state, millis) {
  const seconds = millis == null ? null : Math.ceil(millis / 1000);
  get("miles").classList.toggle("timer", seconds !== null);
  if (get("place").textContent !== place) get("place").textContent = place;
  if (seconds === null)
    counter("miles", [state === "Lift" ? "lift" : "crew", state === "Lift" ? "Down" : state]);
  else
    counter("miles", [
      state === "Flood" ? "flood" : "time",
      Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0"),
      state,
    ]);
}

function roadCounters(world, risk) {
  switch (world.phase) {
    case "travel":
      clockSlip(
        "The High Road",
        "Landing",
        (journeyTicks - world.travel) * orchardRules.deck.stepMillis(world),
      );
      break;
    case "boarding":
      clockSlip(
        regionNames[regionIndex(world)],
        world.crew.filter((m) => m.action === "Aboard").length +
          "/" +
          world.crew.length +
          " aboard",
      );
      break;
    case "unloading":
      clockSlip(regionNames[regionIndex(world)], "Ashore");
      break;
    default:
      if (orchardRules.deck.safeAtQuay(world)) {
        clockSlip(regionNames[regionIndex(world)], "Scouts home");
        break;
      }
      clockSlip(
        regionNames[regionIndex(world)],
        world.open ? "Flood" : "Lift",
        world.open ? orchardRules.deck.floodMillis(world) : null,
      );
  }
  get("shield-status").hidden = true;
  if (risk && risk.crew.length) {
    counter("tank", ["flood", "At risk " + risk.crew.length, "Flood"]);
    const costs = [
      ["glass", risk.glass],
      ["fitting", risk.scrap],
      ["gear", risk.rewards],
      ["feather", risk.quills],
      [null, risk.finds + (risk.finds === 1 ? " jewel" : " jewels")],
      [null, risk.pelts + " pelts"],
    ];
    counter("cost", ...costs.filter(([, n]) => parseInt(n, 10) > 0));
  } else {
    counter("tank", ["glass", world.glass - world.setGlass, "Banked glass"]);
    if (world.phase === "travel") counter("cost", ["gear", world.setGlass, "Glass in gear"]);
    else if (voyageMode && world.phase === "boarding" && basinDue(world))
      counter("cost", ["sites", "Alder Basin", "Next"]);
    else counter("cost", ["fuel", world.fuel], ["fitting", world.parts]);
  }
}

function fieldCounters(world, carried) {
  const end = world.tick === basinDeadline;
  clockSlip(
    "Alder Basin",
    end ? "Ended" : "Departure",
    end ? null : (basinDeadline - world.tick) * 100,
  );
  const { charge, capacity, workers, spoiled, spent, reserve } = world.siege;
  const shield = get("shield-status");
  const rush = orchardRules.ward.rushWarning(world.siege.flight, world.tick);
  const ward = [];
  if (showWardCharge(world))
    ward.push(["shield", charge + "/" + capacity, "Shield"], ["crew", workers, "Tending"]);
  if (rush) ward.push(["moth", rush, "Nightwings"]);
  shield.hidden = !ward.length;
  if (ward.length) counter("shield-status", ...ward);
  counter("tank", ["glass", wardStock(world), "Banked"]);
  const facts = end ? [["bag", world.lost + " lost"]] : [["bag", carried, "Carried"]];
  if (reserve != null)
    facts.push([
      "fitting",
      reserve + "/" + wheelSlots(town),
      town.flywheel === 5 ? "Copper winding" : town.flywheel === 4 ? "Split clutch" : "Reserve",
    ]);
  if (spoiled) facts.push([null, spoiled + " spoiled"]);
  if (spent) facts.push([null, spent + " spent"]);
  counter("cost", ...facts);
}

function fieldControls(world) {
  const keys = [];
  const button = (key, icon, text) => keys.push([icon, key + " " + text]);
  if (world.tick === basinDeadline) button("", null, voyageMode ? "Returning" : "Reload");
  else if (!orders.hidden) button("I", "bag", "Close");
  else if (showingSites) button("Esc", "sites", "Close");
  else if (selected) {
    if (!stream && selected.state !== "fallen") {
      if (canPush(selected) && selected.wounds >= 2)
        button(
          "D",
          "fight",
          selected.push ? "Limit 4" : "Risk +" + orchardRules.progression.riskXP + " XP",
        );
      else if (canMill(world, selected))
        button(
          "M",
          "delivery",
          selected.millOrder
            ? "Bank barley"
            : "8 → " +
                orchardRules.progression.flourYield(
                  voyageMode ? town.crew[selected.index] : undefined,
                  8,
                ) +
                " flour",
        );
      else if (canEquip(selected)) {
        for (const [i, style] of ["Sword", "Musket", "Bow", "Briar"].entries())
          button(i + 1, style.toLowerCase(), style);
      } else button("H", "back", "Recall");
      if (selected.madderEarned)
        button("Y", "gear", selected.look.floweringHem ? "Original" : "Madder");
    }
    button("I", "bag", "");
    button("O", "sites", "");
  } else {
    button("F", "crew", "Follow");
    button("Wheel", "zoom", "");
  }
  const city = [];
  if (!stream && world.tick < basinDeadline) {
    if ((world.siege.lens || world.tick >= wardStart - 200) && lensAvailable(world))
      city.push(["shield", world.siege.lens ? "B Cancel" : "B +4  1 amber  2 silver"]);
    else if (voyageMode && wheelAvailable(town)) {
      const { name, cost, tier } = orchardRules.ward.nextWheel(town);
      city.push([
        "fitting",
        world.siege.ordered
          ? "Q Cancel"
          : "Q " +
            name +
            (tier === 5
              ? " · " + orchardRules.ward.windingEffect
              : tier === 4
                ? " · 1 stroke per heavy"
                : "") +
            "  " +
            Object.entries(cost)
              .map(([key, n]) => n + " " + (key === "Bog oak" ? "oak" : key.toLowerCase()))
              .join("  "),
      ]);
    } else if (!selected) city.push([null, playing ? "Space Pause" : "Space Play"]);
  }
  counter("subject", ...city);
  counter("job", ...keys);
}

const workTags = [
  [/^Ice tow/, "Towing"],
  [/^Finishing/, "Finishing"],
  [/^Pumping/, "Pumping"],
  [/^Breaking/, "Breaking"],
  [/^Unloading/, "Unloading"],
  [/^First tracks|^Following the lights|^Taking the ice/, "Ice crossing"],
  [/^Held the ice|^Cleats/, "Cleats"],
  [/^Crossing closed/, "Closed"],
  [/^Crossing open/, "Open"],
  [/^Resuming/, "Resumed"],
  [/^Shut the discharge/, "Valve closed"],
  [/^Drive supplied/, "Drive ready"],
  [/^Trained/, "Courier ready"],
  [/^Hung/, "Colours raised"],
  [/^Winter tusk/, "Winter tusk"],
  [/^Otter fang/, "Otter fang"],

  [/^Fuel and fittings? ready/, "Lift ready"],
  [/^Waiting for (?:the )?(stairs|gangway|heavy crossing|lift)/, "Queued"],
  [/^Waiting for (?:fuel and fittings|parts)/, "Supplies"],
  [/^Waiting for fuel/, "Fuel needed"],
  [/^Waiting for fittings/, "Fittings needed"],
  [
    /^(?:Waiting|Oil ready|Iron ready|Hunt complete|Hawk ready|Aboard|Boarding|Unloading|Recovering|Store full|Crossing|Returning)$/,
    "",
  ],
  [/^Fuel store/, "Fuel full"],
  [/^Fittings store/, "Fittings full"],
  [/^Going ashore/, "Ashore"],
  [/^Skirting/, "Detour"],
  [/^Crossing/, "Crossing"],
  [/^On the cable|^To the ferry/, "Ferry"],
  [/^Winching/, "Winching"],
  [/^Back (?:to|at)/, "Quay"],
  [/^Tending the forge/, "Forge"],
  [/^Tending the still/, "Still"],
  [/^Tending the lock/, "Lock"],
  [/^Forging/, "Forging"],
  [/^Refining/, "Refining"],
  [/^Priming|^Raising/, "Lifting"],
  [/^Saving/, "Reserving"],
  [/^Tracking|^Reading/, "Tracking"],
  [/^Hunting/, "Hunting"],
  [/^Facing|^Engaging/, "Fighting"],
  [/^Collecting|^Picking/, "Gathering"],
  [/^Pressing|^Turning/, "Pressing"],
  [/^Carrying|^Bringing|^Hauling|^Taking|^Drawing/, "Hauling"],
  [/^Packing/, "Packing"],
  [/^Handed/, "Delivered"],
  [/^Riveting/, "Riveting"],
  [/^Sewing|^Embroidering/, "Sewing"],
  [/^Waxing/, "Waxing"],
  [/^Binding/, "Binding"],
  [/^Fitting|^Setting|^Clasping/, "Fitting"],
  [/^Winding/, "Winding"],
  [/^Climbing/, "Climbing"],
  [/^Preparing/, "Preparing"],
  [/^Building/, "Building"],
  [/^Guarding|^Watching/, "Guarding"],
  [/^Testing|^Checking/, "Testing"],
  [/^Receiving/, "Receiving"],
  [/^Calling/, "Calling"],
  [/^Opening/, "Opening"],
  [/^Closing/, "Closing"],
  [/^Raised/, "Raised"],
  [/^Lost/, "Lost cargo"],
  [/^Heading|^Going/, "Outbound"],
  [/^Leaving|^Returning/, "Returning"],
  [/^Securing|^Locking/, "Securing"],
  [/^Hoisting/, "Hoisting"],
  [/^Cutting/, "Cutting"],
  [/^Sorting/, "Sorting"],
  [/^Hanging/, "Hanging"],
  [/^Stripping|^Recovering/, "Salvaging"],
  [/^Weaving/, "Weaving"],
  [/^Rang/, "Bell"],
];
function roadTag(action) {
  if (!action) return "Waiting";
  if (returnReasons[action]) return "Returning";
  const need = /^Waiting for (?:(\d+) (?:more )?)?(iron|oil)/.exec(action);
  if (need) return "Need " + (need[1] ?? 1) + " " + need[2];
  for (const [pattern, tag] of workTags) if (pattern.test(action)) return tag || action;
  return "Working";
}
function actionGlyph(tag) {
  if (/^(Fighting|Incoming|Hit|Targeted|Staggered|Wounded|Hunting|Fallen|Fleeing)/.test(tag))
    return "fight";
  if (
    /^(Rule|Wound|Fast recall|Fast delivery|Recalled|Rerouting|Returning|Site empty|Changing)/.test(
      tag,
    )
  )
    return "back";
  if (/^(Deliver|Hauling|Banked|Carrying|Gathering|Collecting)/.test(tag)) return "delivery";
  if (/^(Flood|Lost|Left behind)/.test(tag)) return "flood";
  if (/^(Queued|Wait|Need)/.test(tag)) return "time";
  if (/^(Lifting|Lift|Crossing)/.test(tag)) return "lift";
  if (/^(Aboard|Ashore|Boarding|Quay|Outbound)/.test(tag)) return "crew";
  if (tag === "Shield") return "shield";
  return "tool";
}
function activityTag(node, text, icon = actionGlyph(text)) {
  if (node.dataset.icon === icon && node.textContent === text) return;
  node.dataset.icon = icon;
  node.replaceChildren();
  if (text) node.append(glyph(icon), text);
}
function tickerTag(text) {
  if (text === "Fallen" || text === "The trails are open") return ["fight", text];
  if (text.startsWith("Chain blast · ")) return ["fight", text];
  if (text.startsWith("Powder burst")) return ["fight", "Powder burst"];
  if (text === "Hunt rule" || text.startsWith("Stay if ")) return ["fight", "Hunt rule"];
  const crossing = /^Reached the arch with (\d+)/.exec(text);
  if (crossing) return ["glass", crossing[1] + " carried"];
  const gained = /^Sluice open · (\d+)/.exec(text);
  if (gained) return ["time", "+" + gained[1] + " s"];
  const tracking = /^(\d+) tracking the (\w+)/.exec(text);
  if (tracking) return ["fight", tracking[2] + "  ×" + tracking[1]];
  const recipient = /^(?:Bottled pear cordial for|Wove a .+ for|Repaid one glass to) (.+)$/.exec(
    text,
  );
  if (recipient) return [text.startsWith("Repaid") ? "glass" : "gear", "→ " + recipient[1]];
  if (text.startsWith("Sent one flask")) return ["fuel", "+1 oil"];
  if (text.startsWith("Sent two flasks")) return ["fuel", "+2 oil"];
  if (text.startsWith("Loaded iron")) return ["tool", "Iron"];
  if (text.startsWith("Found 1 extra")) return ["glass", "+1"];
  const bank = /^Banked (\d+) (glass|lamp oil|iron)/.exec(text);
  if (bank)
    return [
      bank[2] === "glass" ? "glass" : bank[2] === "iron" ? "tool" : "fuel",
      "+" + bank[1] + " " + bank[2],
    ];
  const used = /^(Used|Spent) .* · (\d+) extra damage/.exec(text);
  if (used) return ["fight", "+" + used[2]];
  const named = /^(?:Broke the \w+ for|Turned the \w+ away from) (.+)$/.exec(text);
  if (named) return ["shield", named[1]];
  if (text.startsWith("Spent one glass")) return ["glass", "−1"];
  if (text.startsWith("Fitted "))
    return [
      "gear",
      text
        .slice(7)
        .replace(/^(a|the) /, "")
        .split(" to ")[0],
    ];
  if (text.startsWith("Recovered ")) return ["tool", text.slice(10)];
  // The departure notice is part of the saved voyage.
  if (text === "On the high road" || text === "Crossing the viaduct") return ["back", "highlands"];
  if (text.startsWith("Crossing the ")) return ["back", text.slice(13)];
  if (text.startsWith("Forged ")) return ["fitting", "+1"];
  if (text.startsWith("Refined ")) return ["fuel", "+1"];
  if (text.startsWith("Started the lift")) return ["lift", "Rising"];
  if (text.startsWith("All hands")) return ["crew", "Aboard"];
  if (text.startsWith("Lowering")) return ["lift", "Lowering"];
  if (text.includes("hawk")) return ["feather", "Hawk"];
  if (text.includes("inlay")) return ["gear", "Inlay"];
  const tag = roadTag(text);
  return [actionGlyph(tag), tag];
}
