import type { StrangerId } from "../../shared/strangers.ts";
import type { World } from "../game/world.ts";

/** Everything you hear. Silent for now. */
export class Sound {
  quiet = false;
  /** Browsers keep pages silent until somebody touches them. */
  wake() {}
  hush(_quiet: boolean) { this.quiet = _quiet; }
  /** The lights go down at the end of the night. */
  curtain() {}
  /** Another few panes go into the window. */
  pane(_guest: number, _along: number) {}
  sunrise(_fed: boolean) {}
  mood(_w: World, _dawn: number, _playing: boolean) {}
  begin() {}
  nibble() {}
  scoop(_food: number) {}
  spill(_gain = 1) {}
  eat(_slot: number, _good: boolean, _mine: boolean, _byMe: boolean) {}
  refuse() {}
  tooLong() {}
  half() {}
  howl() {}
  heart(_mine: boolean) {}
  beg(_slot: number) {}
  knock() {}
  arrive(_who: StrangerId) {}
  sated(_sun: boolean) {}
  leave() {}
}
