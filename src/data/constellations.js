// The telescope's sky (scene/StarGuide.js): fourteen constellations. Seven are this world's (the six islands,
// and Lucky) and seven are real ones, mixed in between them, so the sky is not all about Eric.
// Each is drawn on a small sheet, x to the right and y up, one unit a degree of sky.
//   at    where it hangs: degrees round from where the view opens, and degrees up from the horizon
//   stars [x, y, brightness 1..3, its own colour if it has one (Betelgeuse and Antares are red giants)]
//   lines pairs of stars, in the order the figure is drawn
//   fill  loops of stars that close a shape: they glow faintly when the figure is found
// The sky's directions are its own: nothing here lines up with where the islands lie, and the real ones do
// not hang where they do in the real sky. What is true of a real one is its shape and how bright each star
// is: its stars are at their catalogue places (checked against d3-celestial's table of constellation lines,
// all within a hundredth of a degree), laid flat with north up as seen from the ground, and then sized to
// fit (`size`): the Southern Cross is drawn much larger than it is, the Scorpion a little smaller.

const turned = (stars, deg) => {
  const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a)
  return stars.map(([x, y, m]) => [x * c - y * s, x * s + y * c, m])
}

export const CONSTELLATIONS = [
  {
    key: 'leaf', island: 'meadow_island', name: 'The Leaf', color: '#7BD88A', at: [0, 33], size: 0.92,
    line: 'Meadow Island. Every visit starts on its grass.',
    stars: turned([[0, -10, 2], [0, -6, 2], [-4.2, -2.5, 1], [-5, 2.5, 2], [-2.8, 7, 1], [0, 9.8, 3], [2.8, 7, 1], [5, 2.5, 2], [4.2, -2.5, 1], [0, 1.5, 2]], -24),
    lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 1], [1, 9], [9, 5], [9, 3], [9, 7]],
    fill: [[1, 2, 3, 4, 5, 6, 7, 8]],
  },
  {
    key: 'orion', real: true, name: 'Orion', color: '#DCE6FF', at: [26,56], size: 0.95,
    line: 'The hunter. Three stars in a row make his belt.',
    stars: [[-4.89, 7.06, 3, '#FFB48C'], [4.89, -8.08, 3], [2.33, 6.01, 2], [-3.12, -9.5, 2], [-1.43, -1.98, 2], [-0.33, -1.27, 2], [0.68, -0.4, 2], [-0.07, 9.5, 1]],
    lines: [[7, 0], [7, 2], [0, 4], [2, 6], [6, 5], [5, 4], [4, 3], [6, 1]],
    fill: [],
  },
  {
    key: 'crater', island: 'lava_island', name: 'The Crater', color: '#FF7A5C', at: [51, 30], size: 0.92,
    line: 'Lava Island. Nine layers of rock, one for every job.',
    stars: [[-9, -6, 2], [-5.6, -1, 1], [-3, 3, 2], [0, 1.4, 3], [3, 3, 2], [5.6, -1, 1], [9, -6, 2], [0, 5.6, 2], [-2.3, 8.6, 1], [2.7, 9.2, 1], [1, -2.3, 1], [-0.7, -6, 2]],
    lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [3, 7], [7, 8], [7, 9], [3, 10], [10, 11], [0, 11], [11, 6]],
    fill: [[0, 1, 2, 3, 4, 5, 6, 11]],
  },
  {
    key: 'dipper', real: true, name: 'The Big Dipper', color: '#DCE6FF', at: [77,55], size: 1,
    line: 'Seven stars of the Great Bear. The two at its front point to the North Star.',
    stars: [[7.68, 4.32, 2], [9.02, 0.62, 2], [4.07, -2.37, 2], [1.7, -0.13, 1], [-2.16, -0.75, 2], [-5.32, -0.99, 2], [-9.02, -4.32, 2]],
    lines: [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [4, 5], [5, 6]],
    fill: [],
  },
  {
    key: 'cactus', island: 'desert_island', name: 'The Cactus', color: '#FFB05C', at: [103, 27], size: 0.9,
    line: 'Desert Island. Leave a message and a pigeon takes it.',
    stars: [[0, -9, 2], [0, -2.2, 2], [-4.2, -2.2, 1], [-4.2, 3.6, 2], [0, 1.6, 1], [4.2, 1.6, 1], [4.2, 6.6, 2], [0, 9, 3], [-6, -9, 1], [6, -9, 1]],
    lines: [[8, 0], [0, 9], [0, 1], [1, 4], [4, 7], [1, 2], [2, 3], [4, 5], [5, 6]],
    fill: [],
  },
  {
    key: 'cassiopeia', real: true, name: 'Cassiopeia', color: '#DCE6FF', at: [129,54], size: 0.72,
    line: 'A queen on her throne, drawn as a W.',
    stars: [[8.51, -0.98, 2], [3.32, -5.25, 2], [0.22, 0.33, 2], [-4.68, -0.1, 1], [-8.51, 5.25, 1]],
    lines: [[0, 1], [1, 2], [2, 3], [3, 4]],
    fill: [],
  },
  {
    key: 'igloo', island: 'arctic_island', name: 'The Igloo', color: '#8CCBFF', at: [154, 30], size: 0.92,
    line: 'Arctic Island. Hui Sin answers questions here.',
    stars: [[-8.5, -5, 2], [-7.4, 0, 1], [-4.2, 4.4, 2], [0, 6, 3], [4.2, 4.4, 2], [7.4, 0, 1], [8.5, -5, 2], [-2.3, -5, 1], [-2.3, -1.4, 1], [0, 0, 2], [2.3, -1.4, 1], [2.3, -5, 1]],
    lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [0, 7], [7, 8], [8, 9], [9, 10], [10, 11], [11, 6], [1, 5]],
    fill: [[0, 1, 2, 3, 4, 5, 6, 11, 10, 9, 8, 7]],
  },
  {
    key: 'scorpius', real: true, name: 'Scorpius', color: '#DCE6FF', at: [180,56], size: 1.12,
    line: 'The scorpion. The red star at its heart is Antares.',
    stars: [[2.72, 3.35, 3, '#FF9478'], [6.62, 7.49, 1], [7.2, 5.56, 2], [7.13, 3.26, 1], [3.93, 3.84, 1], [1.76, 2.25, 1], [-0.21, -1.55, 2], [-0.41, -3.92, 1], [-0.71, -6.67, 1], [-2.74, -7.32, 1], [-5.7, -7.49, 2], [-7.2, -5.84, 1], [-6.66, -5.03, 2], [-5.68, -3.66, 2]],
    lines: [[1, 2], [2, 3], [2, 4], [4, 0], [0, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 10], [10, 11], [11, 12], [12, 13]],
    fill: [],
  },
  {
    key: 'summit', island: 'mountain_island', name: 'The Summit', color: '#FFA98A', at: [206, 29], size: 0.92,
    line: 'Mountain Island. A cairn for every project, a flag at the top.',
    stars: [[-9.5, -6, 2], [-4.2, 0.4, 1], [0, 5.6, 3], [3, 1.4, 1], [5.6, 3.6, 2], [9.5, -6, 2], [0, 10, 2], [2.9, 8.9, 1], [0, 7.8, 1], [-1.9, 3.1, 1], [0, 2, 1], [1.6, 3.4, 1]],
    lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [2, 8], [8, 6], [6, 7], [7, 8], [9, 10], [10, 11]],
    fill: [[0, 1, 2, 3, 4, 5], [6, 7, 8]],
  },
  {
    key: 'crux', real: true, name: 'The Southern Cross', color: '#DCE6FF', at: [231,52], size: 0.5,
    line: "Sailors found south by it. It is on five countries' flags.",
    stars: [[1.83, -9.83, 3], [-6.82, 1.08, 3], [-0.08, 9.83, 2], [6.82, 4.31, 1], [4, -1, 1]],
    lines: [[2, 0], [1, 3]],
    fill: [],
  },
  {
    key: 'ship', island: 'pirate_ship', name: 'The Ship', color: '#5FD3E0', at: [257, 31], size: 0.92,
    line: 'The Pirate Ship. Everywhere Eric has been, on one globe.',
    stars: [[-8.6, -3, 2], [-6, -7.2, 1], [6, -7.2, 1], [9.4, -2.4, 2], [0, -2.8, 2], [0, 9.8, 3], [6.4, -0.2, 2], [-5.2, -0.2, 1], [0, 6.6, 1]],
    lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0], [4, 8], [8, 5], [5, 6], [6, 4], [8, 7], [7, 4]],
    fill: [[0, 1, 2, 3, 4], [4, 5, 6], [4, 8, 7]],
  },
  {
    key: 'leo', real: true, name: 'Leo', color: '#DCE6FF', at: [283,56], size: 1.08,
    line: 'The lion. The hook of stars is his mane.',
    stars: [[6.42, -4.54, 3], [6.48, -1.47, 1], [4.51, 0.43, 2], [4.95, 2.71, 1], [8.37, 4.54, 1], [9.48, 3.18, 1], [-3.55, 1.04, 2], [-3.76, -2.22, 1], [-9.48, -2.41, 2]],
    lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [2, 6], [6, 8], [8, 7], [7, 0], [6, 7]],
    fill: [],
  },
  {
    key: 'lucky', name: 'Lucky', color: '#F5B67A', at: [309, 28], size: 0.9,
    line: "Eric's dog. Say hello on Arctic Island and he follows you.",
    stars: [[7.6, 6, 2], [4.6, 8.8, 2], [2.4, 9.8, 1], [1.2, 5, 1], [-3, 0.4, 2], [-5.6, -6, 2], [-9.2, -3.4, 1], [-0.6, -8.2, 1], [4.6, -8.2, 2], [3.6, 2, 1], [5, 4.5, 1], [5, 7, 3]],
    lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [5, 7], [7, 8], [8, 9], [9, 10], [10, 0]],
    fill: [[0, 1, 2, 3, 4, 5, 7, 8, 9, 10]],
  },
  {
    key: 'cygnus', real: true, name: 'Cygnus', color: '#DCE6FF', at: [334,55], size: 1.05,
    line: 'The swan, flying down the Milky Way.',
    stars: [[-1.84, 2.37, 3], [0.04, -0.64, 2], [6.56, -7.55, 1], [-2.93, -4.11, 2], [3.9, 2.28, 1], [3.02, -3.59, 1], [-6.56, -5.95, 1], [6, 7.55, 1]],
    lines: [[0, 1], [1, 5], [5, 2], [6, 3], [3, 1], [1, 4], [4, 7]],
    fill: [],
  },
]
