// What bites on Arctic (scene/Catches.js has the models), and what is said when it comes up.
export const CATCHES = {
  char:     { name: 'An Arctic char',        says: 'Red belly, cold feet.' },
  cod:      { name: 'A cod',                 says: 'One whisker. Very wise.' },
  halibut:  { name: 'A halibut',             says: 'Flat, and fine with it.' },
  lumpfish: { name: 'A lumpfish',            says: 'It has seen things.' },
  herring:  { name: 'A very small herring',  says: 'Back you go, little one.' },
  boot:       { name: 'A boot',              says: 'Left foot.' },
  boot_right: { name: 'The other boot',      says: 'Now they are a pair.' },
}
// One round of the bag: every fish, the good ones twice, and one boot (the left first, then the right, then no more).
export const BAG = ['char', 'cod', 'halibut', 'lumpfish', 'herring', 'char', 'lumpfish', 'cod', 'boot']
