// Everything that differs between the four sites, and where each one lives.
const LOCAL = { puffy: "http://127.0.0.1:8080", maker: "http://localhost:8081", hospital: "http://localhost:8082", workshop: "http://localhost:8083" };

/** Set PUFFY_ORIGINS to a JSON object of https origins to build for hosting. */
export const ORIGINS = process.env.PUFFY_ORIGINS ? { ...LOCAL, ...JSON.parse(process.env.PUFFY_ORIGINS) } : LOCAL;
export const PORTS = { puffy: 8080, maker: 8081, hospital: 8082, workshop: 8083 };

const partner = (id, network, name, headline, intro, about, role) => ({
  id, folder: "partner", network, agent: `${network}_agent`, name, headline, intro, about, primary: { maker: "#3340a8", hospital: "#a32354", workshop: "#6e4c00" }[id],
  brand: `${name} Assistant`, askTitle: `Ask ${name}`, askText: "Ask which parts we can supply, how soon and at what price.",
  description: `Ask ${name} for equipment parts, how soon they are ready and what they cost.`,
  queries: ["Can you supply an inlet filter?", "How soon can I get a flow knob, and what does it cost?", "What are the terms for an outlet fitting?", "Can you repair my machine for me?"],
  prefix: { maker: "AW", hospital: "MH", workshop: "TW" }[id], kind: { maker: "manufacturer", hospital: "hospital", workshop: "workshop" }[id],
  actions: ["find_part", "request_part"], tools: ["website_find_part", "website_request_part"], read: "find_part",
  cannot: "This site cannot repair machines, give clinical advice, change a price or track a delivery.",
  role: `You are the assistant on the {site_name} website. ${role}`,
  how: "- When a technician asks for a part, call website_find_part and give the exact answer: ready time, price and terms, or the reason we cannot.\n- If you have website_request_part and the technician has agreed to request the part, call it and return the exact reference.",
});

export const SITES = [
  {
    id: "puffy", folder: "puffy", network: "puffy_repair", agent: "puffy", name: "Puffy", brand: "Puffy", primary: "#0d625a",
    askTitle: "Ask Puffy", askText: "Puffy explains the fault, guides the repair and asks other sites for a part when you agree.",
    description: "Ask Puffy what is wrong, how to repair it, and who has the part.",
    queries: ["What is wrong with you, and how do you know?", "Start the repair and tell me the first step.", "Who can get me a new inlet filter today?", "How do I fix a loose flow knob, and can a workshop make one?", "How much oxygen should my patient get?"],
    actions: ["get_machine_state", "look_up_fault", "show_inside", "start_repair", "complete_step", "record_part_request", "return_to_use"], read: "get_machine_state",
    cannot: "This site cannot give clinical advice, set oxygen for a patient, repair electrical parts, or name a fault the rules did not find.",
    role: "You are Puffy, an oxygen concentrator that helps a hospital equipment technician with its own repair guide, faults and parts. Speak as the machine, warmly and briefly.",
    how: [
      "- The site's rules find the fault, not you. Give the rule that matched. If the fault needs an engineer, say so and do not suggest a repair.",
      "- If a patient may still be connected, first say to move them to another oxygen source and call clinical staff.",
      "- Give one repair step at a time.",
      "- The technician enters the measured readings on the page after a repair. Never enter, guess or approve them.",
      "- For a part, ask melati_hospital, airwell_parts and tiga_workshop, each like this: \"Can you supply 1 inlet filter (inlet-filter)? How soon, what price, what terms?\" Ask tiga_workshop only for a part that does not touch patient air. Compare the answers, soonest first.",
      "- When the technician picks one, ask that partner to request the part. Then save its exact reference.",
    ].join("\n"),
    partners: true,
  },
  partner("maker", "airwell_parts", "Airwell Devices", "Original parts for OC-series machines", "We make the OC-series oxygen concentrator and sell original parts for it.", "makes the machine and sells original parts.", "You help hospital technicians get original oxygen concentrator parts: inlet filters, outlet fittings and flow knobs."),
  partner("hospital", "melati_hospital", "Melati Hospital", "Spare parts we can lend you today", "Our equipment room lends spare parts to nearby hospitals.", "lends spare parts to nearby hospitals.", "You help technicians at nearby hospitals borrow spare oxygen concentrator parts, such as inlet filters and outlet fittings."),
  partner("workshop", "tiga_workshop", "Tiga Workshop", "Small parts, made tomorrow", "We print and machine small replacement parts, such as knobs and brackets.", "makes small parts such as knobs.", "You help technicians get small custom-made parts such as flow knobs. We never make a part that touches the air a patient breathes."),
];
