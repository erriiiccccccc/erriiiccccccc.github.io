// What the phone in Desert's dunes says when somebody picks it up. Eerie, a little funny, never horror. Take
// any out, or add one: the game picks at random and says each once before it says any again. The first call
// of a visit is always FIRST.
//
// `when` keeps a line for the right moment; `say` makes one out of what is so. `now`: { dog, found, left }
// (is Lucky with him, how many islands he has found, and how many are left).
const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six']

export const FIRST = 'You took your time.'
export const PHONE_LINES = [
  { say: "Don't look at the tent." },
  { say: 'I can see your dog.', when: (now) => now.dog },
  { say: (now) => `${WORDS[now.found]} ${now.found === 1 ? 'island' : 'islands'}. ${WORDS[now.left]} to go.`, when: (now) => now.left > 0 },
  { say: "Six islands. We didn't think you would.", when: (now) => now.left === 0 },
  { say: 'He left the fire burning for you.' },
  { say: 'Wrong number. Sorry. ...Eric?' },
  { say: 'The sand was lower yesterday.' },
  { say: 'We heard the guitar. Play the second one again.' },
  { say: 'Is that the desert? ...It was a sea when I dialled.' },
  { say: 'Please insert ten pence. We have been very patient.' },
  { say: "If it rings again, don't pick up. ...You will, though." },
  { say: 'Stop waving. We can see you.' },
]
/** When it is not ringing. */
export const DEAD = 'The line has been dead for years.'
