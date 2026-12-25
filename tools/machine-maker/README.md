# Machine Maker

**Your agent describes a machine as a short list of parts. Machine Maker draws it in 3D in the visitor's browser, opens it, and points at the part that matters.**

It is the part of [Puffy](../../README.md) that is useful to other sites: repair shops, appliance makers, schools, spare part stores.
There is no server, no 3D file to make and no AI key. Licence: Apache 2.0.

What you get:

- **A 3D view.** 18 ready-made parts (pump, motor, fan, filter, tank, jar, coil, board, battery, box, tube, valve, gauge, knob, switch, screen, lamp, port) in 3 housings. The machine builds itself, comes apart, and marks one part.
- **Two actions for your agent**, `draw_machine` and `point_at_part`, for sites built with the [agentic-web toolkit](https://github.com/cognizant-ai-labs/agentic-web).
- **A checker** that compares a repair guide an AI drafted with the manual's own words. It refuses lines and numbers the manual does not have, and lists warnings the draft left out.

## Try the example

You need Node 22 or newer.

```
npm install
npm run build:tool
python -m http.server 8086 --directory dist-tool/machine-maker
```

Open http://127.0.0.1:8086/example/. The last line needs Python; any other static file server works too.

## Add it to your site

1. Copy the folder `dist-tool/machine-maker` into your site.
2. Tell the page where three.js is:

```html
<script type="importmap">{"imports":{"three":"./machine-maker/vendor/three/three.module.js","three/addons/":"./machine-maker/vendor/three/addons/"}}</script>
```

3. Draw something in any element that has a size:

```js
import { MachineView } from "./machine-maker/js/index.js";

const view = new MachineView(document.querySelector("#stage"), { onPart: (part) => console.log(part.name) });
view.show({
  machine: "Coffee machine",
  look: { case: "box", wheels: false, handle: false },
  parts: [
    { id: "pump", name: "Pump", shape: "pump", place: "inside" },
    { id: "power", name: "Power switch", shape: "switch", place: "front" },
  ],
});
view.point("pump"); // opens the machine and marks the pump
```

`case` is `tall`, `box` or `flat`. `place` is `inside`, `front`, `side` or `top`. At most 10 parts are drawn.

## Let your agent use it

In the `site-actions.js` of a site built with the toolkit:

```js
import { drawMachineAction, pointAtPartAction } from "./machine-maker/js/index.js";

actions.register(drawMachineAction(() => view));
actions.register(pointAtPartAction(() => view));
```

Then add `draw_machine` and `point_at_part` to `actions.agentTools` in `agent-manifest.json`, add `website_draw_machine` and
`website_point_at_part` to your agent's `tools`, and build the network again.

## Check a guide against a manual

```js
import { checkGuide, Manual } from "./machine-maker/js/index.js";

const manual = await Manual.open(file); // a PDF the visitor chose. It stays in the browser
const { guide, refused, leftOut } = checkGuide(draft, manual.pages);
```

`example/example.js` holds a full draft. Every line needs a word-for-word quote and its page.

## Know the limits

- The 3D machine shows what is where. It is not to scale and not a copy of a real model. Say so on your page.
- The checker compares words. It can miss a mistake, so a person must still approve every line.
- It marks work on mains power or inside the housing as work for an engineer. Those rules were written for hospital equipment.
- The canvas is hidden from screen readers. Give people a list of the parts too, as the example does.
- We tested the two actions with the toolkit's own action code, not yet with a live AI model.

## Tests

`npm run build && npm run build:tool && npm test && npm run test:tool`
