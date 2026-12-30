---
name: Puffy
description: A real-looking oxygen machine, and a small balloon helper that shows how it is doing.
colors:
  ward-mint: "#b9e0d5"
  paper: "#f3f8f6"
  ink: "#12312d"
  deep-teal: "#0d625a"
  soft-teal: "#2c4a45"
  alarm: "#a62512"
  puffy-cream: "#ffefcf"
typography:
  headline:
    fontFamily: "Nunito Sans, sans-serif"
    fontSize: "clamp(2rem, 3.4vw, 3rem)"
    fontWeight: 800
    lineHeight: 1.12
  body:
    fontFamily: "Nunito Sans, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 400
    lineHeight: 1.5
rounded:
  control: "28px"
  field: "14px"
  dialog: "24px"
components:
  button-main:
    backgroundColor: "{colors.deep-teal}"
    textColor: "#ffffff"
    rounded: "{rounded.control}"
    padding: "0 32px"
    height: "56px"
  button-main-hover:
    backgroundColor: "{colors.ink}"
  button-plain:
    textColor: "{colors.deep-teal}"
    rounded: "{rounded.control}"
    height: "48px"
  part-label:
    backgroundColor: "{colors.alarm}"
    textColor: "#ffffff"
---

# Design System: Puffy

## Overview

**Two things on screen, never mixed.** The machine is a tool and looks like one: a box on wheels with a control
panel a technician knows. Puffy is the small balloon beside it. Puffy is flat and sad when the machine is broken,
listens during the repair, and is round and happy when the machine works.

The machine never gets a face, and Puffy never opens or carries machine parts.

## Colors

- **Ward mint:** the whole page. There are no bands or panels behind the text.
- **Deep teal:** every control, Puffy's tube and the flow knob.
- **Alarm red:** a fault, and nothing else: the broken part, its label, a bad reading and "Out of use".
  The focus ring also uses it.
- **Cream:** Puffy's body only. The machine's case is a cooler off-white, so the two stay apart.

Partner sites keep the type, grid and controls, and swap the colours in their own `theme.css`.

## Typography

Nunito Sans everywhere. Baloo (Baloo 2) is only for a site's name at the top. Five sizes: 48, 32, 24, 18 and 16px.
Nothing is smaller than 16px, including the toolkit's chat, except a few labels the toolkit draws itself.
Numbers use tabular figures.

## Layout

One 1,312px grid of four columns with 64px margins, 24px on phones. The machine takes the left two columns, with
Puffy in their bottom right corner, and the job takes the right two. The four readings sit below on the same columns. Every section starts on the same left edge.

The first screen asks "What do you see?", with one button for each problem. No reading is shown before someone chooses or measures. After that it
holds one headline, one short reason, one main button, Puffy's chat and the readings.
The rule behind the fault, the safety note and the other faults come after it.

## Shapes and depth

Buttons are full pills, fields have 14px corners and dialogs 24px. The page has no shadows. Only the 3D scene
has light.

## Components

- **Puffy:** a round body, two eyes, a mouth and a tube on top. Do not add cheeks, brows, arms or props. Only the other agents wear costumes, one for each job.
- **The machine:** its flow meter shows the real flow, and one lamp is lit: red for a fault, green when it works. The
  knob slips when it is broken, and the tube has a sharp bend when that is the fault. No brand names or logos.
- **The chat:** a white speech bubble that points at Puffy, with five ready questions and "Try to trick Puffy". Without an AI key they are answered below the buttons, with the words "No AI used". It is small until someone
  talks, then it grows. When Puffy explains the fault, the machine opens. Without an AI key, one line says so. Below it, a row
  of small portraits, each in its own costume, shows which agent or partner site is working. A portrait hops
  while its agent works, then keeps a teal ring and shows its name. "Who does what" opens all the names.
- **All machines:** plain rows with thin lines, worst first: the unit, what to do, 30 days of readings as a small line, and the dates. Only a machine
  that is out of use or has a warning gets red.
- **Saved repairs:** one line each. It opens to the full record, with failed checks and who measured.
- **A refused offer:** what the site said is struck through, Puffy's reason is bold, and there is no button.
- **The puff:** the body springs, then three soft rings leave the tube. It plays when a repair is finished or
  when someone taps Puffy. Nothing else on the site celebrates.
- **Look inside:** the case opens front and back. The parts stay where they belong. Air
  beads follow the path and stop at the fault. A dashed line shows where a filter or knob
  came from. The machine closes again for the last check, because it has to run.
- **Reduced motion:** no breathing, puff or beads. Every state is still readable.
- **Slow computers:** without a graphics card the 3D becomes still pictures, drawn only when something changes.

## Do's and Don'ts

- Do write short, plain sentences, one action at a time.
- Do say what is made up.
- Don't make Puffy cute about danger. Steps that need an engineer stay plain.
- Don't add gradients, glow, card grids, labels above headings, side stripes or emoji as icons.

## More than one machine

- **Machine names** sit beside the brand as plain words. The current one is underlined. On a phone they get their own row.
- **A machine from a manual** uses the same white, teal and steel as the oxygen machine, and always says "Simple model, not to scale".
- **Comparing with the manual:** the page on the left with the quoted words marked in yellow, one line on the right, two buttons. On a phone the page is above. The yellow is used only on manual pages.
- **Left out sentences** use the same review window, after the drafted lines. The buttons are "Add it" and "Not needed", with neither chosen in advance.
- **A manual's warning in a step** is a bold list under the step, with its page number. It is not red: red is only for faults and focus.
- **No test tool:** the last step shows no form, only what is missing and one button, "I have a tool now".
