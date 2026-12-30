// Synthetic demo data, and the words that are only this shop's.
export const SITE = {
  name: "Airwell Devices", prefix: "AW", kind: "maker",
  offers: {
    "inlet-filter": { stock: 40, days: 12, price: 185000, terms: "Original part. Ships from Singapore." },
    "suction-filter": { stock: 60, days: 9, price: 95000, terms: "Original part. Ships from Singapore." },
    "outlet-fitting": { stock: 18, days: 12, price: 210000, terms: "Original part. Ships from Singapore." },
    "flow-knob": { stock: 25, days: 12, price: 240000, terms: "Original part. Ships from Singapore." },
  },
  title: "Parts catalogue",
  none: (part) => `The ${part} is out of stock.`,
  left: (n) => ["In stock", String(n)], ready: "Ships in", price: "Price",
  how: [
    ["Find the part number", "Check that the part fits your machine's series. The number is beside each picture."],
    ["Request it", "Type your name and department. They stay on this site. You get a reference."],
    ["Wait for the parcel", "Original parts ship from Singapore. The catalogue says how many days each one takes. We cannot track a parcel for you."],
  ],
  next: ({ ready }) => `We ship it from Singapore. It takes about ${ready}. Keep the reference, because we cannot track the parcel for you.`,
  questions: [
    { ask: "How soon can I get an original inlet filter?", parts: ["inlet-filter"] },
    { ask: "What does a flow knob cost?", parts: ["flow-knob"] },
    { ask: "Which parts do you make for suction pumps?", parts: ["suction-filter"], text: "That is the only part we sell for SP-series suction pumps." },
    { ask: "Who can lend me a filter today?", text: "We sell parts and do not lend them. Melati Hospital lends spare parts to nearby hospitals. We can ask them for you.", others: "inlet-filter" },
  ],
};
