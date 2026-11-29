// The plays. Each one is a chance for whichever team is attacking, written in
// the attacking frame (see pitch.js): x from 0 (own goal) to 1 (their goal),
// y from 0 (the attackers' left) to 1 (their right).
//
//   about(d)           one line that sets the scene for the key moment
//   setup(d)           the build-up, which ends with the picture frozen
//   finish(d, result)  what happens next: 'goal', 'near' (saved, or off the
//                      post) or 'stopped' (the defense wins). Returns the scorer.
//
// `d` is a director from pitch.js. d.us is true when the player's own club is
// the one attacking, so the commentary can take sides.

const n = (d, p) => d.name(p);
// A club is one thing ("Pinecrest Athletic has") unless its name is plural ("Mill Creek Rovers have").
const v = (club, one, many) => (/s$/i.test(String(club).trim()) || club === 'They' ? many : one);

export const SCENES = [
  {
    id: 'through',
    about: (d) => (d.us ? `${n(d, d.me('RCM'))} has time on the ball, and ${n(d, d.me('ST'))} is on the move.` : `${d.club} ${v(d.club, 'has', 'have')} time on the ball in midfield, and their striker is on the move.`),
    async setup(d) {
      const cdm = d.me('CDM');
      const cm = d.me('RCM');
      const st = d.me('ST');
      d.shape(0.5, 0.52);
      d.put(cdm, 0.45, 0.48);
      d.put(cm, 0.55, 0.6);
      d.put(st, 0.75, 0.5);
      d.give(cdm);
      d.say(d.us ? `${n(d, cdm)} wins it in midfield.` : `${d.club} ${v(d.club, 'wins', 'win')} it in midfield.`);
      await d.wait(0.5);
      await d.pass(cm);
      d.run(st, 0.79, 0.47, 3);
      await d.carry(cm, 0.62, 0.58, 4.5);
      d.say(d.us ? `${n(d, cm)} looks up…` : `${n(d, cm)} looks for the pass…`);
      await d.wait(0.3);
    },
    async finish(d, result) {
      const cm = d.me('RCM');
      const st = d.me('ST');
      const gk = d.them('GK');
      const cb = d.them('LCB');
      d.give(cm);
      if (result === 'stopped') {
        d.say(`${n(d, cm)} tries to thread it through…`);
        d.run(cb, 0.76, 0.53, 8.5);
        d.run(st, 0.86, 0.48, 8);
        await d.pass(null, { lead: [0.765, 0.53] });
        d.give(cb);
        d.say(d.us ? `Cut out by ${n(d, cb)}. The chance is gone.` : `${n(d, cb)} reads it and steps in!`);
        d.free(st);
        await d.wait(0.35);
        await d.clear(cb, 0.4, 0.3);
        return null;
      }
      d.say(`${n(d, cm)} slides it through…`);
      d.run(st, 0.9, 0.48, 8.6);
      await d.pass(st, { lead: [0.88, 0.49], pace: 19 });
      d.rush(0.945, 0.5);
      d.say(`${n(d, st)} is in behind!`);
      await d.wait(0.28);
      if (result === 'goal') {
        await d.shot(st, { side: 1, result: 'goal' });
        d.say(d.us ? `GOAL! ${n(d, st)} slots it past the keeper!` : `Goal. ${n(d, st)} finishes for ${d.club}.`);
        return st;
      }
      await d.shot(st, { side: 1, result: 'save' });
      d.say(d.us ? `Saved! ${n(d, gk)} spreads himself and keeps it out.` : `SAVED! ${n(d, gk)} stands tall and keeps it out!`);
      return null;
    },
  },

  {
    id: 'cross',
    about: (d) => (d.us ? `${n(d, d.me('RW'))} is free down the ${d.wing('right')} with teammates arriving in the box.` : `${d.club} ${v(d.club, 'has', 'have')} a man free down the ${d.wing('right')}, and the box is filling up.`),
    async setup(d) {
      const rb = d.me('RB');
      const rw = d.me('RW');
      const st = d.me('ST');
      const lw = d.me('LW');
      d.shape(0.6, 0.84);
      d.put(rb, 0.55, 0.9);
      d.put(rw, 0.71, 0.93);
      d.put(st, 0.82, 0.54);
      d.put(lw, 0.8, 0.3);
      d.give(rb);
      d.say(d.us ? `${n(d, rb)} pushes up the ${d.wing('right')}.` : `${d.club} ${v(d.club, 'works', 'work')} it down the ${d.wing('right')}.`);
      await d.wait(0.45);
      d.run(st, 0.88, 0.52, 4);
      d.run(lw, 0.87, 0.36, 4);
      await d.pass(rw);
      await d.carry(rw, 0.9, 0.915, 6.6);
      d.say(`${n(d, rw)} gets to the end line…`);
      await d.wait(0.25);
    },
    async finish(d, result) {
      const rw = d.me('RW');
      const st = d.me('ST');
      const gk = d.them('GK');
      const lb = d.them('LB');
      d.give(rw);
      if (result === 'stopped') {
        d.run(lb, 0.915, 0.88, 8.5);
        await d.wait(0.3);
        await d.pass(null, { lead: [0.918, 0.875], pace: 16 });
        d.give(lb);
        d.say(d.us ? `Blocked by ${n(d, lb)}. Nothing doing.` : `${n(d, lb)} gets across and blocks the cross!`);
        await d.wait(0.3);
        await d.clear(lb, 0.55, 0.8);
        return null;
      }
      d.say(`${n(d, rw)} whips it in…`);
      d.run(st, 0.925, 0.47, 7.5);
      await d.pass(st, { lead: [0.93, 0.475], air: 3.4, pace: 17, volley: true });
      if (result === 'goal') {
        await d.shot(st, { side: -1, result: 'goal', header: true, pace: 21 });
        d.say(d.us ? `GOAL! ${n(d, st)} rises and heads it in!` : `Goal. ${n(d, st)} heads it in for ${d.club}.`);
        return st;
      }
      await d.shot(st, { side: -1, result: 'save', header: true, high: true, pace: 21 });
      d.say(d.us ? `What a save! ${n(d, gk)} tips the header away.` : `${n(d, gk)} claws the header away! Brilliant!`);
      return null;
    },
  },

  {
    id: 'cutin',
    about: (d) => (d.us ? `${n(d, d.me('LW'))} cuts in from the ${d.wing('left')} with the goal in his sights.` : `Their winger cuts in from the ${d.wing('left')} with the goal in his sights.`),
    async setup(d) {
      const cm = d.me('LCM');
      const lw = d.me('LW');
      d.shape(0.62, 0.22);
      d.put(cm, 0.56, 0.3);
      d.put(lw, 0.71, 0.11);
      d.give(cm);
      await d.wait(0.4);
      await d.pass(lw);
      d.say(d.us ? `${n(d, lw)} takes it on the ${d.wing('left')}.` : `${n(d, lw)} picks it up on the ${d.wing('left')}.`);
      await d.carry(lw, 0.8, 0.29, 5.6);
      d.say('He cuts inside…');
      await d.wait(0.2);
    },
    async finish(d, result) {
      const lw = d.me('LW');
      const rb = d.them('RB');
      d.give(lw);
      if (result === 'stopped') {
        await d.tackle(rb, lw);
        d.say(d.us ? `${n(d, rb)} gets a foot in. The move breaks down.` : `What a tackle by ${n(d, rb)}!`);
        await d.wait(0.3);
        await d.clear(rb, 0.5, 0.15);
        return null;
      }
      d.say(`${n(d, lw)} shoots!`);
      await d.wait(0.15);
      if (result === 'goal') {
        await d.shot(lw, { side: 1, result: 'goal', high: true, pace: 25 });
        d.say(d.us ? `GOAL! ${n(d, lw)} bends it into the far corner!` : `Goal. ${n(d, lw)} curls it in for ${d.club}.`);
        return lw;
      }
      await d.shot(lw, { side: 1, result: 'post', pace: 25 });
      d.say(d.us ? 'Off the post! So close.' : 'Off the post! What a let-off.');
      return null;
    },
  },

  {
    id: 'freekick',
    about: (d) => (d.us ? `Free kick, twenty-five yards out. ${n(d, d.me('RCM'))} stands over it.` : `${d.club} ${v(d.club, 'has', 'have')} a free kick, twenty-five yards from your goal.`),
    async setup(d) {
      const taker = d.me('RCM');
      d.shape(0.775, 0.45);
      d.put(taker, 0.745, 0.44);
      d.put(d.me('ST'), 0.87, 0.6);
      d.put(d.me('LW'), 0.86, 0.3);
      d.put(d.me('LCB'), 0.85, 0.68);
      ['CDM', 'LCM', 'RCM', 'ST'].forEach((r, i) => d.put(d.them(r), 0.862, 0.425 + i * 0.037));
      d.face(taker, 1, 0.5);
      d.sound('whistle');
      d.say(d.us ? 'Free kick in a dangerous spot.' : `Free kick to ${d.club}. This is a dangerous spot.`);
      await d.wait(1.1);
    },
    async finish(d, result) {
      const taker = d.me('RCM');
      d.run(taker, 0.768, 0.447, 5);
      d.say(`${n(d, taker)} steps up…`);
      await d.wait(0.5);
      if (result === 'goal') {
        await d.shot(taker, { side: -1, result: 'goal', high: true, pace: 23 });
        d.say(d.us ? `GOAL! Over the wall and in! ${n(d, taker)}!` : `Goal. ${n(d, taker)} lifts it over the wall.`);
        return taker;
      }
      if (result === 'near') {
        await d.shot(taker, { side: -1, result: 'post', high: true, pace: 23 });
        d.say(d.us ? 'Off the crossbar! Inches away.' : 'It hits the bar! You got away with that one.');
        return null;
      }
      await d.shot(taker, { side: 0, result: 'block', pace: 23 });
      d.say(d.us ? 'Straight into the wall.' : 'The wall does its job.');
      return null;
    },
  },

  {
    id: 'corner',
    about: (d) => (d.us ? `Corner kick. The big defenders have come up for it.` : `Corner to ${d.club}. Their big men are in your box.`),
    async setup(d) {
      const taker = d.me('RW');
      d.shape(0.992, 0.992);
      d.put(taker, 0.997, 1.0);
      d.put(d.me('LCB'), 0.89, 0.4);
      d.put(d.me('RCB'), 0.885, 0.56);
      d.put(d.me('ST'), 0.925, 0.52);
      d.put(d.me('LW'), 0.87, 0.33);
      d.put(d.them('LCB'), 0.915, 0.56);
      d.put(d.them('RCB'), 0.915, 0.43);
      d.put(d.them('CDM'), 0.895, 0.49);
      d.put(d.them('LB'), 0.985, 0.555);
      d.put(d.them('RB'), 0.985, 0.445);
      d.face(taker, 0.93, 0.5);
      d.say(d.us ? 'Corner kick. Everyone is up.' : `Corner to ${d.club}.`);
      await d.wait(1.0);
    },
    async finish(d, result) {
      const taker = d.me('RW');
      const cb = d.me('LCB');
      const gk = d.them('GK');
      d.give(taker);
      d.say(`${n(d, taker)} swings it in…`);
      await d.wait(0.2);
      if (result === 'stopped') {
        d.rush(0.945, 0.51, 8);
        await d.pass(null, { lead: [0.942, 0.515], air: 3.6, pace: 18 });
        d.sound('save');
        d.say(d.us ? `${n(d, gk)} comes and punches it clear.` : `${n(d, gk)} comes through the crowd and punches clear!`);
        await d.clear(gk, 0.6, 0.35);
        return null;
      }
      d.run(cb, 0.925, 0.455, 7.5);
      await d.pass(cb, { lead: [0.928, 0.46], air: 3.6, pace: 17, volley: true });
      if (result === 'goal') {
        await d.shot(cb, { side: -1, result: 'goal', header: true, pace: 20 });
        d.say(d.us ? `GOAL! ${n(d, cb)} powers the header in!` : `Goal. ${n(d, cb)} heads in the corner.`);
        return cb;
      }
      await d.shot(cb, { side: 0, result: 'over', header: true, pace: 20 });
      d.say(d.us ? 'Headed over! He had to score.' : 'Headed over the bar. A big chance wasted.');
      return null;
    },
  },

  {
    id: 'counter',
    about: (d) => (d.us ? `You have won the ball back, and ${d.rival} ${v(d.rival, 'is', 'are')} stretched. It is three against two.` : `${d.club} ${v(d.club, 'breaks', 'break')} at speed. It is three against two.`),
    async setup(d) {
      const cdm = d.me('CDM');
      const lw = d.me('LW');
      const st = d.me('ST');
      d.shape(0.38, 0.46);
      d.put(cdm, 0.36, 0.5);
      d.put(lw, 0.5, 0.18);
      d.put(st, 0.52, 0.52);
      d.put(d.me('RW'), 0.5, 0.8);
      d.put(d.them('LCB'), 0.63, 0.6);
      d.put(d.them('RCB'), 0.61, 0.4);
      d.put(d.them('LB'), 0.5, 0.86);
      d.put(d.them('RB'), 0.47, 0.14);
      d.give(cdm);
      d.say(d.us ? 'We win it back, and they are stretched!' : `${d.club} ${v(d.club, 'breaks', 'break')} at speed!`);
      await d.wait(0.4);
      d.run(st, 0.74, 0.52, 7.6);
      d.run(d.me('RW'), 0.72, 0.78, 7.4);
      d.run(d.them('LCB'), 0.84, 0.57, 6.4);
      d.run(d.them('RCB'), 0.8, 0.36, 6.7);
      await d.pass(lw, { lead: [0.64, 0.2], pace: 25 });
      await d.carry(lw, 0.77, 0.27, 7.6);
      d.run(st, 0.82, 0.5, 5);
      d.say(`${n(d, lw)} drives forward…`);
      await d.wait(0.15);
    },
    async finish(d, result) {
      const lw = d.me('LW');
      const st = d.me('ST');
      const gk = d.them('GK');
      const cb = d.them('RCB');
      d.give(lw);
      if (result === 'stopped') {
        await d.tackle(cb, lw);
        d.say(d.us ? `${n(d, cb)} slides in. The break is over.` : `${n(d, cb)} slides in and wins it! The break is over.`);
        await d.wait(0.3);
        await d.clear(cb, 0.45, 0.2);
        return null;
      }
      d.say(`${n(d, lw)} squares it…`);
      d.run(st, 0.905, 0.5, 8.5);
      await d.pass(st, { lead: [0.9, 0.5], pace: 20 });
      if (result === 'goal') {
        await d.shot(st, { side: -1, result: 'goal', pace: 24 });
        d.say(d.us ? `GOAL! ${n(d, st)} taps it in. A perfect break!` : `Goal. ${n(d, st)} taps it in.`);
        return st;
      }
      await d.shot(st, { side: -1, result: 'save', pace: 24 });
      d.say(d.us ? `Saved by ${n(d, gk)}! How did he stop that?` : `${n(d, gk)} saves! What a stop!`);
      return null;
    },
  },

  {
    id: 'penalty',
    about: (d) => (d.us ? `${n(d, d.me('ST'))} is brought down in the box. Penalty kick!` : `Penalty to ${d.club}. Everything rests on your goalkeeper.`),
    async setup(d) {
      const st = d.me('ST');
      const cb = d.them('LCB');
      const gk = d.them('GK');
      d.shape(0.8, 0.5);
      d.put(st, 0.8, 0.49);
      d.give(st);
      d.say(`${n(d, st)} drives into the box…`);
      d.run(cb, 0.875, 0.5, 8);
      await d.carry(st, 0.875, 0.495, 6.5);
      d.sound('whistle');
      d.say('He is brought down! Penalty!');
      await d.wait(0.9);
      await d.cut(() => {
        d.shape(0.895, 0.5);
        d.outOfBox(st);
        d.put(st, 0.868, 0.5);
        d.put(gk, 0.993, 0.5);
        d.face(st, 1, 0.5);
      });
      d.say(d.us ? `${n(d, st)} places the ball on the spot.` : `${n(d, st)} against ${n(d, gk)}.`);
      await d.wait(0.7);
    },
    async finish(d, result) {
      const st = d.me('ST');
      const gk = d.them('GK');
      d.run(st, 0.888, 0.5, 5.5);
      await d.wait(0.45);
      if (result === 'goal') {
        await d.shot(st, { side: 1, result: 'goal', pace: 26 });
        d.say(d.us ? `GOAL! ${n(d, st)} sends the keeper the wrong way!` : `Goal. ${n(d, st)} scores from the spot.`);
        return st;
      }
      if (result === 'near') {
        await d.shot(st, { side: 1, result: 'post', pace: 26 });
        d.say(d.us ? 'Off the post! He cannot believe it.' : 'Off the post! He cannot believe it!');
        return null;
      }
      await d.shot(st, { side: -1, result: 'save', pace: 26 });
      d.say(d.us ? `Saved! ${n(d, gk)} guesses right.` : `SAVED! ${n(d, gk)} guesses right!`);
      return null;
    },
  },
];

export const sceneById = (id) => SCENES.find((s) => s.id === id);

// The first whistle.
export async function kickoff(d) {
  const st = d.me('ST');
  const cm = d.me('RCM');
  d.shape(0.5, 0.5);
  d.put(st, 0.492, 0.5);
  d.put(cm, 0.46, 0.57);
  d.face(st, 0.4, 0.57);
  await d.wait(0.5);
  d.sound('whistle');
  await d.wait(0.5);
  d.give(st);
  await d.pass(cm);
  await d.wait(0.5);
}
