# Changing what Read the Game asks

Everything the player reads and is asked lives in `js/content/`, in plain
lists. The game code never needs to change to add, fix or replace a brief.

| File | What is in it |
|---|---|
| `d4.js`, `d3.js`, `d2.js`, `d1.js` | The briefs of the Fourth, Third, Second and First Division: seven league briefs and one cup final each |
| `clubs.js` | The divisions and their clubs (colors, jerseys, the results of their games against each other), the squad's starting names, stadium stages, manager ranks |
| `skills.js` | The six reading skills, with the coach's tips and the suggestions on the grown-ups page |
| `badges.js` | The badges |
| `index.js` | Gathers the four division files. Nothing to edit unless a file is added |

After any change:

```bash
node tools/validate-content.mjs --dict words.txt   # see "The checker" below
node tools/update-offline-list.mjs                 # refreshes the offline file list in sw.js
```

and make the voice again if a brief's wording changed (see the README).

## A brief

One brief is one match. The league briefs of a division are played in the
order of that division's clubs in `clubs.js`, so the first brief in `d4.js`
must name the first club of the Fourth Division, and so on. The checker
complains if they do not line up.

```js
{
  id: 'd4-2',                     // never change an id: saved progress refers to it
  club: 'millcreek',              // the opponent (an id from clubs.js)
  away: true,                     // optional: the game is at their stadium
  kind: 'Newspaper preview',      // shown above the title
  title: 'Nine and Counting: Nobody Wins at Mill Creek',
  by: 'Carla Benitez, The Touchline Times',
  purpose: 'Read to find out why visiting teams struggle at Mill Creek.',
  text: [ … ],                    // the paragraphs
  words: [ … ],                   // exactly three vocabulary words
  questions: [ … ],               // exactly six questions
}
```

A cup final also has `cup: true`, and its club is the division's cup opponent.

`purpose` matters more than it looks. A reader who knows what the reading is
*for* understands and remembers more, so every brief starts by saying it.

Two optional fields tie the match to what the brief says:

- `away: true` when the brief puts the game at the other club's stadium ("we
  look forward to welcoming you to the lake"). The match is then drawn there,
  with their fans in the seats.
- `lineup: { out: 'ST', num: 14, name: 'Delgado', say: '…' }` when the brief
  keeps one of the player's own men out (the team doctor's email about the
  Number 9). A substitute with that number and name takes his position for
  this match, and the commentator says the `say` line before kickoff.

### The text

`text` is a list of blocks. A plain string is a paragraph. The other kinds:

```js
{ as: 'heading', text: 'Where they are weak' }
{ as: 'who', name: 'Okoro', text: 'My family owns a bakery. …' }   // an interview, a forum post
{ as: 'step', n: 1, text: 'Place the ball yourself. …' }           // a numbered step
{ as: 'note', text: 'Clause 7.2: The Player shall not …' }         // a document inside the text
{ as: 'table', caption: 'The last three games', cols: ['Club', 'Won', 'Tied', 'Lost'], rows: [['Riverton Wanderers', 3, 0, 0], …] }
```

Inside any block, `*asterisks*` make italics. Use curly quotes and apostrophes
(“ ” ‘ ’), not straight ones.

The game cuts every paragraph into sentences. Sentences are what the player
taps in "find the proof" questions, what lights up when an answer is
explained, and what the voice reads one at a time. `node
tools/validate-content.mjs --units` shows exactly how a brief was cut. If a
sentence is split in a wrong place (after an unusual abbreviation, for
instance), reword it.

Write in American English, as the player's school does. A club with a singular name
takes a singular verb ("Pinecrest is the tallest team", "Copper Hill denies
it"); a plural name takes a plural one ("Mill Creek Rovers have not lost").
"They" and "their" in the next sentence are fine. Use *field*, *cleats*,
*jersey*, *stadium*, *team doctor*, and the serial comma.

### The three words

```js
{ word: 'streak', pos: 'noun', def: 'a run of the same result, again and again',
  ex: 'Her *streak* of perfect quiz scores ended at twelve.',
  wrong: ['altitude', 'surgeon', 'fatigue', 'proposal'] }
```

- The word must be in the text. If the text uses another form of it, say which
  with `in` (`word: 'deny', in: 'denies'`). The example sentence then has to
  use that form too.
- `pos` is `noun`, `verb`, `adjective` or `adverb`.
- `def` gives the meaning the word has *in this text*, in words easier than the
  word itself.
- `ex` is a new sentence, nothing to do with soccer, with the word between
  asterisks. In the shootout the word is blanked out of this sentence, so the
  rest of the sentence has to pin the word down.
- `wrong` lists three or four *other vocabulary words of the game* that plainly
  do not fit the example sentence and do not match the definition. The
  shootout offers two of them beside the right word. Choose words of the same
  kind and form where there are any (a past-tense verb beside a past-tense
  verb), and never a near-synonym: *disaster* and *tragedy*, *trigger* and
  *signal*, *furious* and *frustrated* must not stand beside each other.
- A word may be used by only one brief in the whole game.

Choose words a reader will meet again in school reading (*vulnerable*,
*confirm*, *deliberate*, *proposal*), not soccer terms.

While a question is asking what one of these words means, tapping the word in
the brief does not show its meaning. It comes back when the question is
settled.

## The six kinds of question

**The right answer always comes first.** The game shuffles the choices, so an
explanation must never say "the second choice" or "the last one".

```js
// pick one: three choices in the Fourth Division, four from then on
{ type: 'mc', skill: 'details',
  q: 'How has Pinecrest scored most of its recent goals?',
  choices: ['From corner kicks and long throws', 'From quick passes on the ground', 'From low shots at the keeper'],
  why: 'The report says six of their last eight goals came from corner kicks and long throws. …',
  evidence: ['Six of their last eight goals came from corner kicks and long throws.'] }

// pick two (or three): the right ones first, and say how many in the question
{ type: 'multi', skill: 'argument', pick: 2,
  q: 'Choose the TWO pieces of evidence that support Marlow’s “first crack.”',
  choices: ['right', 'right', 'wrong', 'wrong', 'wrong'], why: '…', evidence: ['…', '…'] }

// tap the sentence: list every sentence that is a fair answer
{ type: 'evidence', skill: 'details',
  q: 'Tap a sentence that tells you which side of the field to attack.',
  answer: ['Attack down our right side and exploit the space behind Number 3.', 'That makes their left side vulnerable.'], why: '…' }

// put in order: three to five items, written in the right order
{ type: 'order', skill: 'details', q: 'Put these events in order.', items: ['first', 'second', 'third', 'fourth'], why: '…' }

// sort into two or three groups
{ type: 'sort', skill: 'argument', q: 'Who makes each point?', bins: ['Benitez (for)', 'Brandt (against)'],
  items: [{ t: 'Correct decisions matter more than quick ones.', bin: 0 }, { t: 'Review takes the joy out of scoring.', bin: 1 }, …], why: '…' }

// fill the gaps in a summary: [1], [2], … and at least two words too many
{ type: 'cloze', skill: 'main', q: 'Finish the summary of the article.',
  text: 'The body runs on a daily [1] … it adjusts by about one [2] a day.',
  blanks: ['rhythm', 'hour'], extra: ['meal', 'minute'], why: '…' }
```

`skill` is one of `details`, `main`, `inference`, `words`, `craft`, `argument`
(see `skills.js`).

`why` is shown after the question is settled, right or wrong. It should say
where in the text the answer comes from and, when it helps, why the tempting
wrong answer is wrong. Keep it under about 65 words.

`evidence` is a list of sentences copied exactly from the text (a part of a
sentence is enough, as long as it is found in only one sentence). They light
up when the answer is explained, and they are what the player has to find in a
**video review**. Give every `mc` and `multi` question its evidence unless the
answer comes from the text as a whole (most `main` and `craft` questions). If
several sentences each prove the answer, list them all: in a review, any one
of them is accepted, and a sentence that proves the answer but is missing from
the list would be marked wrong. Two extra switches: `review: false` keeps a
question out of video reviews, and `table: true` says the answer is in a
table, which has no sentence to point at.

## What makes a fair question

The player sees the question beside the open text, and the game punishes a
wrong answer with a goal. So a question must have one right answer that a
careful adult would defend, and the text must settle it. Before a brief goes
in, give it to someone who has not seen the answers and have them answer all
six. For the 32 briefs here, readers who had never seen the key did that
twice, before and after a full review.

The traps we fell into, and that review caught:

- **The right answer was the longest choice.** In the first draft it was the
  longest in three questions out of four, because a right answer gets
  qualified ("but", "and then") and wrong ones get dashed off. A reader who
  notices can score well without reading. Now it is the longest about as often
  as chance would have it. The checker reports the share for each division and
  warns about single questions.
- **Wrong choices nobody would pick.** "Argue with the referee after each
  call" is a joke, not a choice. A wrong answer should be a misreading someone
  could actually make: true of another paragraph, the opposite of what the
  text says, or what a reader who skimmed would assume.
- **A wrong choice that is true in real life.** "A goalkeeper may not pick up
  a back pass" is a real rule, so a player who knows soccer picks it. If such a
  choice stays, the explanation has to say why it does not answer *this*
  question.
- **A question that can be answered without the text.** "Which poster backs
  up his point with numbers?" when one poster is called StatsSteve. Or
  "choose the two words that describe him" when the right two are the only
  kind ones.
- **A proof sentence missing from the list.** For every "tap the sentence"
  question and every `evidence` list, read the whole text again and ask of each
  sentence: would it be unfair to mark this one wrong?
- **An item that sorts both ways.** "I will not miss the ice baths" is said to
  get a laugh, and he also means it.
- **Arithmetic and days.** If an answer has to be worked out (thirteen minutes
  after the sixty-sixth minute; forty-eight hours before Saturday at three;
  day eleven after an injury on a Tuesday), work it out twice, and say in `why`
  how it is done.
- **Evidence that does not show what it is used to show.** "Fourteen of their
  nineteen goals came against teams that sat back" proves little if most
  teams sit back. A rate does: four goals a game against those teams, three
  in the two games against the others.
- **Real facts.** A brief about real science or history has to be right, and
  careful where the evidence is uncertain ("tend to", "several suggest").
- **Numbers that disagree with the game.** A season here is seven games, and
  the league table is on screen. A brief must not say that a striker has
  scored fourteen goals after two games, or that a club is "sixth in the
  table" when that depends on the player's own results. See "Clubs" below.

Use at most four plain pick-one questions in a brief, and tag the six questions
with at least three different skills.

## How hard a brief should be

| Division | Words | Flesch-Kincaid grade |
|---|---|---|
| Fourth | 120 to 200 | 1.8 to 5.5 |
| Third | 170 to 260 | 3 to 7 |
| Second | 220 to 330 | 4 to 8.5 |
| First | 270 to 420 | 5 to 10.5 |

The checker measures both and warns outside these ranges. Stories, memoirs and
speeches are let off the lower end of the grade range: they are written in
short sentences, and what makes them hard is under the words. The grade is a
rough guide (it only counts the length of sentences and words). What should
rise from division to division is what the *questions* ask for: from finding
facts, to connecting them, to judging how well a writer has made a case.

## Clubs

In `clubs.js`, each division lists its seven clubs in the order they are
played, and one cup opponent.

`games` holds the results of the rivals' games against each other, one line
for each matchday, home club first:

```js
'millcreek 2-0 foxhollow, hollowell 2-1 baypoint, cedarridge 1-1 dunmoor',   // matchday 1, while you play Pinecrest
```

On each matchday you play one rival and the other six play each other, and
every pair of rivals meets exactly once. The league table and the results
lists are built from these lines and from the player's own results. As the
divisions stand, promotion (a place in the top two) takes about eleven to
fourteen points from the seven games, and the First Division title fifteen or
more.

Several briefs talk about these results, and the player can look them up, so
they have to agree. Fox Hollow's fans say they "have lost three of our last
five"; the form guide in the Third Division gives four clubs' last three
games; Port Calder has lost five of six, the last one four to nothing at
Kestrel Bay; Windmere is unbeaten, with nineteen goals scored and six let in.
A brief may only state what the rivals' own games settle. Anything that also
depends on the player's results (a place in the table, who is the division's
top scorer) will be wrong for somebody.

`cast` puts a player the brief names into that club's team for the match:
`cast: { ST: 'Tanner' }`. The positions are GK, LB, LCB, RCB, RB, CDM, LCM,
RCM, LW, ST and RW, and their numbers are 1, 3, 5, 4, 2, 6, 8, 10, 11, 9 and
7. If a brief says "their Number 6", the CDM is the player it means.

## The checker

`node tools/validate-content.mjs` stops on anything the game could not recover
from: a proof sentence that is not in the text or is in it twice, a vocabulary
word that is missing from the text or used by two briefs, a brief with the
wrong number of questions, a game list in which two rivals meet twice. It
warns about the things listed above, and prints each brief's length and
reading grade and each division's mix of skills and kinds of question.

- `--dict words.txt` also spell-checks against a word list (one word per
  line; any English word list will do). Names are skipped.
- `--list` prints every brief with its questions, answers and explanations,
  for proofreading on paper.
- `--units` shows how each brief is cut into sentences.
