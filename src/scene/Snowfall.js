// Snow round Hui Sin while you talk to her: Arctic's own weather (scene/Weather.js) in a small box of
// its own, in the air between the camera and the igloo.
import { Weather } from './Weather.js'

export class Snowfall extends Weather {
  /** @param {{count?: number, box?: number[], floor?: number}} [o] see Weather: the kinds of snow and the breeze are Arctic's */
  constructor({ count = 700, box = [20, 9, 20], floor = -0.6 } = {}) { super({ count, box, floor }) }
}
