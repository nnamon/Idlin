const { names } = require("./crew.cjs").readCrew();
module.exports = (run) => {
  const who = "joshyboy88";
  for (const spend of [false, true]) {
    const trip = run(names, who);
    trip.advance(20070);
    if (spend) {
      trip.shot(20070, "recipe-before", 12, /!temper 12 4.*\+1 fire T6 → \+2 T6/s);
      trip.order("temper 12 4");
      trip.restart();
      trip.shot(20071, "spent", 12, /1 glass available/);
    } else trip.advance(20071);
    trip.order("wear 12");
    for (let i = 0; i < 3; i++) trip.order("trail");
    if (spend) trip.shot(20072, "equipped", 12, /worn/i);
    trip.shot(21018, spend ? "raised" : "base", [spend ? "−10" : "−9"]);
    trip.shot(21031, spend ? "early" : "alive", [spend ? "Kill −9" : "−9"]);
  }
  const tier = run(names, who);
  tier.shot(21570, "recipe-tier", 44, /3 glass.*\+2 fire T6 → \+4 T5/s);
  tier.order("temper 44 1");
  tier.shot(21571, "upgraded", 44, /T5/);
};
