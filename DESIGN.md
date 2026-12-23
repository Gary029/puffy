---
name: Puffy
description: A sick oxygen machine that shows you what hurts and helps you fix it.
colors:
  ward-mint: "#b9e0d5"
  page: "#f3f8f6"
  ink: "#12312d"
  deep-teal: "#0d625a"
  soft-teal: "#48645f"
  line: "#c6d9d3"
  alarm: "#c8351d"
  puffy-cream: "#fff3dc"
typography:
  headline:
    fontFamily: "Baloo 2, sans-serif"
    fontSize: "clamp(2rem, 3.1vw, 3rem)"
    fontWeight: 700
    lineHeight: 1.08
  body:
    fontFamily: "Nunito Sans, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1.55
rounded:
  control: "14px"
  dialog: "16px"
components:
  button-main:
    backgroundColor: "{colors.deep-teal}"
    textColor: "#ffffff"
    rounded: "{rounded.control}"
    padding: "0 28px"
    height: "52px"
  button-main-hover:
    backgroundColor: "{colors.ink}"
  button-plain:
    textColor: "{colors.deep-teal}"
    rounded: "{rounded.control}"
    height: "44px"
  part-label:
    backgroundColor: "{colors.alarm}"
    textColor: "#ffffff"
    rounded: "{rounded.control}"
---

# Design System: Puffy

## Overview

**Creative North Star: "A vinyl toy on a clean workbench"**

Puffy is the interface. A technician looks at the machine first, then reads one instruction beside it.
The page stays flat and quiet so that the only glossy, moving, rounded thing on screen is Puffy.

## Colors

- **Ward mint:** the bench Puffy stands on. Only the 3D side and the top bar use it.
- **Deep teal:** every control, and Puffy's own base, knob and handle.
- **Alarm red:** a fault, and nothing else. The broken part, its label, a bad reading and the
  "Out of use" status share it. The focus ring also uses it.
- **Cream:** Puffy's body. The page never uses it.

Partner sites keep the type and controls and swap the band colour in their own `theme.css`.

## Typography

Baloo 2 is round like Puffy and carries headlines and the name. Nunito Sans carries everything else.
Readings use tabular figures. Text keeps to about 46 characters a line beside the machine.

## Layout

Machine on the left, one job on the right. Below 960px the machine sits on top. One main button per
state. Readings are a plain row, not cards. Things a judge may want, such as other faults, stay folded.

## Elevation & Depth

The page has no shadows. Only the 3D scene has light: three soft panels, one key light, a soft shadow
on the floor and a darker patch under the wheels.

## Shapes

Controls have 14px corners and dialogs 16px. Only the status pill is fully round.

## Components

- **Puffy:** big, low, shiny eyes; a flow knob for a nose; a plaster; pink cheeks. Moods are sick, busy and happy.
- **The puff:** cheeks fill, the body squashes, three soft rings leave the nose. It plays when a repair
  is finished or when someone taps Puffy. Nothing else on the site celebrates.
- **Coming apart:** covers first, then the parts, along the line a technician would pull them. Air beads
  follow the real path and stop at the fault. A dashed line shows where the part belongs.
- **Reduced motion:** no breathing, puff or beads. Every state is still readable.

## Do's and Don'ts

- Do write as Puffy's helper: short, plain, one action at a time.
- Do say what is made up.
- Don't make Puffy cute about danger. Steps that need an engineer stay plain.
- Don't add gradients, glow, card grids, labels above headings, side stripes or emoji as icons.
