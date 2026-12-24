/** Colours a medieval glazier could get: metal oxides in potash glass, plus silver stain for yellow. */
export const C = {
  cobalt: "#1c3fae", deep: "#122a7a", night: "#0d1d58", azure: "#3f7fd0", sky: "#8dbbe4",
  ruby: "#c01526", wine: "#7d1030", rose: "#e06a7c", blush: "#f2b7b0",
  emerald: "#0f8a4d", moss: "#4f8f2c", olive: "#8d9a2b", sea: "#1c9c93",
  amber: "#f0a21a", gold: "#f7c948", straw: "#fbe39a", rust: "#c9541c", brown: "#8a4a22", tan: "#cf9a5b",
  violet: "#6b2fa0", plum: "#4a1f6e", lilac: "#b592dc",
  white: "#f6f3e6", milk: "#e6e6d8", grey: "#aeb6b4", slate: "#5d6a78", smoke: "#39414d",
  flesh: "#f3c9a5", tawny: "#d98f45",
} as const;

/** One colour per chair, chosen to stay apart from its neighbours. The last is the stranger's. */
export const CHAIRS: { name: string; pane: string; deep: string; spoon: string }[] = [
  { name: "ruby", pane: C.ruby, deep: C.wine, spoon: "#ff7a6e" },
  { name: "gold", pane: "#e79a12", deep: "#a85a10", spoon: "#ffd766" },
  { name: "green", pane: C.emerald, deep: "#0a5a3a", spoon: "#7be59a" },
  { name: "violet", pane: "#7a36b8", deep: C.plum, spoon: "#cda2ff" },
  { name: "sea", pane: "#1897a6", deep: "#0c5a6e", spoon: "#7de8ee" },
  { name: "rose", pane: "#d8507a", deep: "#8e2450", spoon: "#ffa9c4" },
  { name: "silver", pane: "#c9d3dc", deep: "#7d8ba0", spoon: "#ffffff" },
];
