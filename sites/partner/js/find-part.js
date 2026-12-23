import { Store } from "./store.js";
export const partInput = {
  type: "object", additionalProperties: false, required: ["partId", "quantity"],
  properties: {
    partId: { type: "string", enum: Store.partIds(), description: "The part." },
    quantity: { type: "integer", minimum: 1, maximum: 20, description: "How many. Use 1 when not told." },
  },
};
export const findPart = (extra = {}) => ({
  name: "find_part", effect: "read", inputSchema: partInput,
  description: "Check whether this site can supply a part, how soon, the price and the terms, or why it cannot. Call it before answering about any part. Changes nothing.",
  execute: ({ partId, quantity }) => Store.find(partId, quantity), ...extra,
});
