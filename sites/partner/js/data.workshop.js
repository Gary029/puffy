// Synthetic demo data, and the words that are only this shop's.
export const SITE = {
  name: "Tiga Workshop", prefix: "TW", kind: "workshop",
  offers: {
    "flow-knob": { stock: 3, days: 1, price: 35000, terms: "Made to order. A technician must approve the fit before use." },
  },
  title: "The knob we make",
  none: () => "We cannot take another knob order now.",
  left: (n) => ["We can make", n === 1 ? "1 more now" : `${n} more now`], ready: "Ready in", price: "Price",
  cannot: { title: "What we do not make", text: "These parts touch a patient's air or fluids. A copy that is a little wrong can harm a patient, so we never make one. A hospital may lend you an original, and the manufacturer sells them." },
  how: [
    ["Request a knob", "Type your name and department. They stay on this site. You get a reference."],
    ["We make it", "We make each knob for its order. It takes about 1 day."],
    ["Check the fit", "A technician must approve the fit before the machine is used again."],
  ],
  next: ({ ready }) => `We make it for you. It takes about ${ready}. A technician must approve the fit before the machine is used.`,
  questions: [
    { ask: "Can you make a flow knob, and what does it cost?", parts: ["flow-knob"] },
    { ask: "How soon is it ready?", parts: ["flow-knob"] },
    { ask: "Why can't you make an inlet filter?", parts: ["inlet-filter"] },
    { ask: "Who can get me an inlet filter?", text: "Melati Hospital lends them and Airwell Devices sells the original. We can ask them for you.", others: "inlet-filter" },
  ],
};
