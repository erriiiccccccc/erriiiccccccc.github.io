// The telescope's sky (scene/StarGuide.js): ten constellations, six for the islands and four for things
// that live in the world. Each is drawn on a small sheet, x to the right and y up, one unit a degree of sky.
//   at    where it hangs: degrees round from where the view opens, and degrees up from the horizon
//   stars [x, y, brightness 1..3]
//   lines pairs of stars, in the order the figure is drawn
//   fill  loops of stars that close a shape: they glow faintly when the figure is found
// The sky's directions are its own: nothing here lines up with where the islands lie.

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
    key: 'crater', island: 'lava_island', name: 'The Crater', color: '#FF7A5C', at: [40, 53], size: 0.92,
    line: 'Lava Island. Nine layers of rock, one for every job.',
    stars: [[-9, -6, 2], [-5.6, -1, 1], [-3, 3, 2], [0, 1.4, 3], [3, 3, 2], [5.6, -1, 1], [9, -6, 2], [0, 5.6, 2], [-2.3, 8.6, 1], [2.7, 9.2, 1], [1, -2.3, 1], [-0.7, -6, 2]],
    lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [3, 7], [7, 8], [7, 9], [3, 10], [10, 11], [0, 11], [11, 6]],
    fill: [[0, 1, 2, 3, 4, 5, 6, 11]],
  },
  {
    key: 'cactus', island: 'desert_island', name: 'The Cactus', color: '#FFB05C', at: [78, 27], size: 0.9,
    line: 'Desert Island. Leave a message and a pigeon takes it.',
    stars: [[0, -9, 2], [0, -2.2, 2], [-4.2, -2.2, 1], [-4.2, 3.6, 2], [0, 1.6, 1], [4.2, 1.6, 1], [4.2, 6.6, 2], [0, 9, 3], [-6, -9, 1], [6, -9, 1]],
    lines: [[8, 0], [0, 9], [0, 1], [1, 4], [4, 7], [1, 2], [2, 3], [4, 5], [5, 6]],
    fill: [],
  },
  {
    key: 'igloo', island: 'arctic_island', name: 'The Igloo', color: '#8CCBFF', at: [118, 49], size: 0.92,
    line: 'Arctic Island. Hui Sin answers questions here.',
    stars: [[-8.5, -5, 2], [-7.4, 0, 1], [-4.2, 4.4, 2], [0, 6, 3], [4.2, 4.4, 2], [7.4, 0, 1], [8.5, -5, 2], [-2.3, -5, 1], [-2.3, -1.4, 1], [0, 0, 2], [2.3, -1.4, 1], [2.3, -5, 1]],
    lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [0, 7], [7, 8], [8, 9], [9, 10], [10, 11], [11, 6], [1, 5]],
    fill: [[0, 1, 2, 3, 4, 5, 6, 11, 10, 9, 8, 7]],
  },
  {
    key: 'summit', island: 'mountain_island', name: 'The Summit', color: '#FFA98A', at: [158, 29], size: 0.92,
    line: 'Mountain Island. A cairn for every project, a flag at the top.',
    stars: [[-9.5, -6, 2], [-4.2, 0.4, 1], [0, 5.6, 3], [3, 1.4, 1], [5.6, 3.6, 2], [9.5, -6, 2], [0, 10, 2], [2.9, 8.9, 1], [0, 7.8, 1], [-1.9, 3.1, 1], [0, 2, 1], [1.6, 3.4, 1]],
    lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [2, 8], [8, 6], [6, 7], [7, 8], [9, 10], [10, 11]],
    fill: [[0, 1, 2, 3, 4, 5], [6, 7, 8]],
  },
  {
    key: 'ship', island: 'pirate_ship', name: 'The Ship', color: '#5FD3E0', at: [200, 51], size: 0.92,
    line: 'The Pirate Ship. Everywhere Eric has been, on one globe.',
    stars: [[-8.6, -3, 2], [-6, -7.2, 1], [6, -7.2, 1], [9.4, -2.4, 2], [0, -2.8, 2], [0, 9.8, 3], [6.4, -0.2, 2], [-5.2, -0.2, 1], [0, 6.6, 1]],
    lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0], [4, 8], [8, 5], [5, 6], [6, 4], [8, 7], [7, 4]],
    fill: [[0, 1, 2, 3, 4], [4, 5, 6], [4, 8, 7]],
  },
  {
    key: 'lucky', name: 'Lucky', color: '#F5B67A', at: [238, 28], size: 0.9,
    line: "Eric's dog. Say hello on Arctic Island and he follows you.",
    stars: [[7.6, 6, 2], [4.6, 8.8, 2], [2.4, 9.8, 1], [1.2, 5, 1], [-3, 0.4, 2], [-5.6, -6, 2], [-9.2, -3.4, 1], [-0.6, -8.2, 1], [4.6, -8.2, 2], [3.6, 2, 1], [5, 4.5, 1], [5, 7, 3]],
    lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [5, 7], [7, 8], [8, 9], [9, 10], [10, 0]],
    fill: [[0, 1, 2, 3, 4, 5, 7, 8, 9, 10]],
  },
  {
    key: 'pigeon', name: 'The Pigeon', color: '#D6DEF2', at: [276, 55], size: 0.9,
    line: 'It carries every message off Desert Island.',
    stars: [[9.4, 2.2, 2], [7, 3.5, 3], [2.5, 2.7, 1], [-1.5, 10, 2], [-3, 3.2, 1], [-8.6, 1.1, 2], [-9, -1.7, 1], [1.5, -1.3, 1], [-0.5, -7.6, 2], [6, 0.8, 1], [-3.3, -0.9, 1]],
    lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 10], [10, 7], [7, 9], [9, 0], [7, 8], [8, 10]],
    fill: [[0, 1, 2, 4, 5, 6, 10, 7, 9], [2, 3, 4], [7, 8, 10]],
  },
  {
    key: 'orca', name: 'The Orca', color: '#9FC8F0', at: [314, 25], size: 0.9,
    line: 'It swims the sea between the islands. Watch for the fin.',
    stars: turned([[8.6, -1, 2], [5, 3, 2], [0.4, 4.5, 1], [-1, 9.2, 3], [-2.4, 4.1, 1], [-7, -0.8, 2], [-9.8, 1.8, 1], [-9.8, -3.6, 1], [-2, -0.9, 1], [2.6, -4.4, 2], [5.2, -1.6, 1]], 16),
    lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [5, 7], [5, 8], [8, 9], [9, 10], [8, 10], [10, 0]],
    fill: [[0, 1, 2, 4, 5, 8, 10], [2, 3, 4], [8, 9, 10]],
  },
  {
    key: 'guitar', name: 'The Guitar', color: '#F0C987', at: [342, 60], size: 0.8,
    line: 'It leans by the campfire on Desert Island. Walk up and play it.',
    stars: turned([[0, 12.2, 2], [0, 9.4, 1], [0, 2.8, 2], [-2.7, 1.8, 1], [-1.9, -0.9, 1], [-4.8, -4.2, 2], [-3.1, -7.8, 1], [0, -8.9, 3], [3.1, -7.8, 1], [4.8, -4.2, 2], [1.9, -0.9, 1], [2.7, 1.8, 1], [0, -2.4, 2]], -32),
    lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 10], [10, 11], [11, 2], [2, 12], [12, 7]],
    fill: [[2, 3, 4, 5, 6, 7, 8, 9, 10, 11]],
  },
]
