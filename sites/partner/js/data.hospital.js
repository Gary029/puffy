// Synthetic demo data, and the words that are only this shop's.
export const SITE = {
  name: "Melati Hospital", prefix: "MH", kind: "lender",
  offers: {
    "inlet-filter": { stock: 3, days: 0, price: 0, terms: "On loan. Send us a new one within 30 days.", returnDays: 30 },
    "suction-filter": { stock: 4, days: 0, price: 0, terms: "On loan. Send us a new one within 30 days.", returnDays: 30 },
    "outlet-fitting": { stock: 1, days: 0, price: 0, terms: "On loan. Send us a new one within 30 days.", returnDays: 30 },
  },
  title: "On our shelf now",
  none: (part) => `We have no ${part} left to lend.`,
  left: (n, stock) => ["On the shelf", `${n} of ${stock}`], ready: "Ready", price: "Cost",
  cannot: { title: "What we do not have", text: "We can ask the shops that may have it." },
  how: [
    ["Look at the shelf", "The list shows how many we can lend now."],
    ["Request the part", "Type your name and your hospital. You get a reference. Bring it when you collect the part."],
    ["Send us a new one", "Buy a new part with the same number and send it to us within 30 days."],
  ],
  next: () => "It is ready today. Bring the reference when you collect it. Then send us a new one within 30 days.",
  questions: [
    { ask: "Can you lend us an inlet filter today?", parts: ["inlet-filter"] },
    { ask: "When do we have to give it back?", text: "You keep the part we lend you. Send us a new one with the same number within 30 days." },
    { ask: "Do you have a suction filter?", parts: ["suction-filter"] },
    { ask: "Who sells a flow knob?", text: "We do not have flow knobs. Tiga Workshop makes them and Airwell Devices sells the original. We can ask them for you.", others: "flow-knob" },
  ],
};
/** The day a part borrowed today must be replaced. */
export const backBy = (now = new Date()) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + 30).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
