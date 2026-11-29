// The six reading skills every question is tagged with. In the game each one
// is also a manager attribute, so that getting better at reading shows up as
// getting better at soccer. Keep the ids: saved progress refers to them.
//
//   attr    the name on the manager's card
//   name    the plain name, used on the grown-ups page
//   kid     one line that says what the skill is
//   tips    what the assistant coach says about it (half-time and after misses)
//   parent  a suggestion for the grown-ups page (no "he" or "she": any child may be playing)

export const SKILLS = [
  {
    id: 'details',
    attr: 'Precision',
    name: 'Key Details',
    kid: 'Finding exactly what the text says',
    tips: [
      'The answer is on the page. Find the line before you pick. Do not answer from memory.',
      'Wrong answers often use real words from the text in the wrong place. Check the sentence itself.',
    ],
    parent: 'Ask “where does it say that?” and have them point to the line.',
  },
  {
    id: 'main',
    attr: 'Vision',
    name: 'Main Idea & Summary',
    kid: 'Seeing what the whole text is about',
    tips: [
      'Zoom out. What would the headline be? If an answer only covers one paragraph, it is a detail, not the main idea.',
      'A good summary covers the start, the middle, and the end. One true fact is not a summary.',
    ],
    parent: 'After a game or a show, ask for a two-sentence summary: what happened, and why it mattered.',
  },
  {
    id: 'inference',
    attr: 'Anticipation',
    name: 'Inference',
    kid: 'Working out what the text does not say straight',
    tips: [
      'The writer will not say it straight. Take a clue from the text, add what you already know, and connect them.',
      'An inference still needs a clue. If you cannot point to the line that made you think it, it is a guess.',
    ],
    parent: 'After a game, a show, or an article, ask “how do you know?” about any conclusion they reach.',
  },
  {
    id: 'words',
    attr: 'Touch',
    name: 'Words & Language',
    kid: 'Handling hard words and word pictures',
    tips: [
      'Do not freeze on a hard word. Read the sentence around it, swap in your best guess, and check that it still makes sense.',
      'When a writer compares one thing to another, ask what the two things have in common.',
    ],
    parent: 'When a new word comes up, have them guess from the sentence before anyone gives the meaning.',
  },
  {
    id: 'craft',
    attr: 'Tactics',
    name: 'Structure & Purpose',
    kid: 'Seeing how and why a text was built',
    tips: [
      'Ask what the writer is up to. Informing, persuading, or telling a story? Why this order? Why this example?',
      'Look at who is writing. A club, a fan, and a reporter can describe the same thing in three different ways.',
    ],
    parent: 'With any article or ad, ask “who wrote this, and what do they want me to think?”',
  },
  {
    id: 'argument',
    attr: 'Judgment',
    name: 'Evidence & Argument',
    kid: 'Weighing claims and the proof behind them',
    tips: [
      'A claim needs backup. Numbers and things you can check are strong. “Everybody knows” is weak.',
      'Ask what the evidence really proves. One example does not prove a rule.',
    ],
    parent: 'When they make a case for something they want, ask for the two best reasons and which one is strongest.',
  },
];

export const skillById = (id) => SKILLS.find((s) => s.id === id);
