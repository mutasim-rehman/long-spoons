/** Who might knock. The last chair is always kept free for one of them. */
export type StrangerId = "moon" | "wolf" | "ghost" | "king" | "wind" | "death" | "baby" | "mouse" | "sun";

export interface Stranger {
  id: StrangerId;
  name: string;
  /** Said when they arrive. */
  arrive: string;
  /** What to do about it, in as few words as possible. */
  hint: string;
  /** Said once they are full. */
  full: string;
  /** Said if they leave hungry. */
  sad: string;
  /** Mouthfuls needed. */
  bites: number;
  /** Foods they ask for. Empty means anything on the table. */
  likes: string[];
}

export const STRANGERS: Record<StrangerId, Stranger> = {
  moon: {
    id: "moon", name: "The Moon", bites: 9, likes: ["egg", "cheese", "bread", "turnip"],
    arrive: "The Moon is at the door. She looks thin.",
    hint: "Fill her up.",
    full: "The Moon is full.",
    sad: "The Moon goes home half empty.",
  },
  wolf: {
    id: "wolf", name: "The Wolf", bites: 9, likes: [],
    arrive: "There is a wolf at the door. Let him in.",
    hint: "He eats anything. Don't keep him waiting.",
    full: "The wolf is asleep on your feet.",
    sad: "The wolf leaves. You count the spoons.",
  },
  ghost: {
    id: "ghost", name: "The Ghost", bites: 8, likes: [],
    arrive: "A ghost is here. She walked through the door.",
    hint: "Food falls through her. Feed her two spoons at once.",
    full: "The ghost feels almost solid.",
    sad: "The ghost fades, still hungry.",
  },
  king: {
    id: "king", name: "The King", bites: 6, likes: [],
    arrive: "The King has come to supper.",
    hint: "Nobody eats until he does. Bring him what he wants.",
    full: "The King says thank you. He has never said that before.",
    sad: "The King leaves in a sulk.",
  },
  wind: {
    id: "wind", name: "The Wind", bites: 8, likes: ["soup", "pie", "bread", "pepper"],
    arrive: "Somebody let the wind in.",
    hint: "Hold on to your spoons. He calms down as he eats.",
    full: "The wind drops.",
    sad: "The wind slams the door behind him.",
  },
  death: {
    id: "death", name: "Death", bites: 6, likes: ["cake", "honey", "cherries", "pomegranate"],
    arrive: "Death is here. He says he's off duty.",
    hint: "He has a sweet tooth. Sitting near him is draining.",
    full: "Death says he'll see you later. Much later.",
    sad: "Death checks his list and leaves.",
  },
  baby: {
    id: "baby", name: "The Baby", bites: 7, likes: [],
    arrive: "Somebody has left a baby.",
    hint: "She won't open up. Wiggle the spoon.",
    full: "The baby is asleep. Nobody move.",
    sad: "The baby is taken home, screaming.",
  },
  mouse: {
    id: "mouse", name: "The Mouse", bites: 12, likes: [],
    arrive: "The Mouse has been given a chair.",
    hint: "He only eats what falls. Spill something!",
    full: "The Mouse says this is the best night of his life.",
    sad: "The Mouse goes back under the table.",
  },
  sun: {
    id: "sun", name: "The Sun", bites: 21, likes: [],
    arrive: "The Sun hasn't come up. She hasn't eaten all night.",
    hint: "Everyone, feed the Sun!",
    full: "Good morning.",
    sad: "A grey morning. But it is morning.",
  },
};

/** The two in the middle of the night are drawn from these. The Mouse has to be asked, or feel brave. */
export const WANDERERS: StrangerId[] = ["wolf", "ghost", "king", "wind", "death", "baby"];
