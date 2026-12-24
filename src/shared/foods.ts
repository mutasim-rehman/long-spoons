export interface Food {
  id: string;
  name: string;
  /** 0 sticks to the spoon. 1 rolls off if you so much as breathe. */
  slip: number;
  /** How many mouths one spoonful can feed. */
  bites?: number;
}

/** The position in this list is the number sent over the network, so only ever add to the end. */
export const FOODS: readonly Food[] = [
  { id: "bread", name: "bread", slip: 0.2 },
  { id: "pear", name: "a pear", slip: 0.55 },
  { id: "egg", name: "an egg", slip: 0.95 },
  { id: "cherries", name: "cherries", slip: 0.7 },
  { id: "fish", name: "fish", slip: 0.62 },
  { id: "cheese", name: "cheese", slip: 0.22 },
  { id: "soup", name: "soup", slip: 0.8 },
  { id: "grapes", name: "grapes", slip: 0.45, bites: 3 },
  { id: "pie", name: "pie", slip: 0.3 },
  { id: "pepper", name: "a hot pepper", slip: 0.45 },
  { id: "honey", name: "honey", slip: 0 },
  { id: "mushroom", name: "a mushroom", slip: 0.5 },
  { id: "cake", name: "cake", slip: 0.5 },
  { id: "turnip", name: "a turnip", slip: 0.5 },
  { id: "pomegranate", name: "a pomegranate", slip: 0.4 },
];
export const NONE = 255;
export const foodIndex = (id: string) => FOODS.findIndex((f) => f.id === id);
