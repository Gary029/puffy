# What the 3D machine takes from a real one

Puffy is a made-up helper. The machine beside it follows a real 5 L/min oxygen concentrator. The source is the
manufacturer's [Perfecto2 service manual, part no. 1154245](https://www.dhcare.com/sites/eu/files/csv_migration/product_docs/technical_docs/DTEC003108_perfecto2servicemanual.pdf).
We copied facts, not drawings. This project is not connected to or endorsed by that manufacturer.

| In the 3D machine | In the manual | Page |
|---|---|---|
| Air goes: panel, inlet filter, pump, heat exchanger, sieve beds, oxygen tank, regulator, outlet | "Sequence of Operation" and the pneumatic diagram | 12, 15 |
| The filters are reached from the back | One cabinet filter on the back; the inlet filter is behind the filter access panel | 24, 26 |
| The inlet filter stands in a rubber seat; pull it out, push the new one down | "Replacing the Compressor Inlet HEPA Filter" | 26 |
| Twin-piston pump bolted to the base on springs | Piston compressor, "four screws and springs" | 12, 31 |
| Two sieve beds that take turns | 4-way valve feeds one bed, then the other | 12 |
| Outlet pressure 31 to 38 kPa | 34.5 kPa, give or take 3.45 | 8 |
| Oxygen below 85% is a fault | Green light above 85% (±2%) | 9 to 12 |
| After a repair: run 30 minutes, then measure the oxygen at the outlet | Warm-up of about 30 minutes; analyser at the oxygen outlet | 8, 19 |
| Low oxygen: check the filters first, then the flow setting and the tube, then hand it over | The "Low Concentration" list starts with dirty filters, then lists the compressor, leaks, fan, sieve beds, a kinked tube and the board. A flow set above the maximum is on the next page | 19, 20 |
| Wash the cabinet filter in warm soapy water, rinse it and dry it fully | "Cleaning the Cabinet Filter" | 24 |
| Does not turn on: look at the cord, try the socket, use no extension cord, press the reset button once. If it goes off again, an engineer | The "no power" list, and the electrical requirements | 8, 16 |
| After the reset button, run it for 2 hours. If the button pops out again, unplug it at once | "Run unit for approximately two hours"; disconnect before service | 16, 23 |
| Alarm: a short beep with no lights is lost power, a steady yellow light is low oxygen, a red light that does not stop means the machine shut itself down | The power loss alarm, the oxygen sensor and the status lights | 13, 14, 16 to 19 |
| Red light: cabinet filter and inlet filter first, then an engineer | Both the low pressure and the low oxygen list start with the filters | 18, 19 |
| After a repair the oxygen must reach 87% | 87 to 95.6% at 0.5 to 5 L/min | 8 |
| Weak air or low oxygen: plug it straight into the wall | Low voltage at the outlet is a listed cause, and extension cords are not allowed | 8, 18, 19 |
| Too hot: keep it 8 cm from walls and off thick carpet, and wash the cabinet filter. If it stays hot, an engineer | The "overheats" list. It says 7.62 cm; we round up. The fan, heat exchanger and compressor come next | 9, 21 |
| Low pressure: look at the inlet filter first, and suspect a leak only when the outside checks find nothing | The inlet filter is the first cause listed, then leaks | 18 |
| Weak air with a clean filter: look for a bend or water in the air tube, then try the knob | A kinked or blocked tube is a listed cause. The order, the knob and one more try are ours | 20 |
| A leak is an engineer's job | Leak test, and fittings behind the control panel | 53, 76 |
| A bent tube cuts the flow while the pressure stays normal | Our reasoning: the regulator holds the outlet pressure | 12 |

## What is simplified or made up

- The valves, muffler, circuit board, sound box and outlet filter are left out.
- This real model sounds an alarm and stops its pump when the pressure is low. Ours keeps running so you can see the readings.
- "Move the patient to another oxygen source" as the first step of every repair is ours. So is reading the flow meter before the machine is unplugged: it shows nothing on a machine that is off.
- The part numbers (OC-1010 and so on), the regular check every 180 days and all dates in the list of machines are made up.
- The case, the name OC-04 and the layout of the control panel are our own design. A flow meter, an outlet and a power switch on the front are common on this kind of machine.
- The two lamps are ours: green when it works, red for any fault.
- The flow knob as a separate part is made up. The manual replaces the whole flowmeter (page 63).
- Refusing workshop-made air parts is this project's own policy, not a law we are quoting.
- We moved the flow setting and the tube before the inside parts, because a technician can check them without removing the cabinet.
- Where to measure the heat (on the case, beside the air vent) is ours. The 45 °C heat limit and the "flow below 80%" limit are demo values.
- The parts are placed so you can see them. Sizes are not to scale.
- The colours are ours.

A technician should check this page before anyone uses Puffy for more than a demo.

## The suction pump

The second machine follows Medela Basic, instructions for use 200.6325, 2024 (one large sheet; everything is on side 1).
The words are ours, and SP-02 and its readings are made up.

| In Puffy | In the manual |
|---|---|
| Weak suction: regulator, tubing, connections, overflow valve, jar and lid, filter, in this order | "Insufficient vacuum" lists them in this order. We joined tubing and connections, and left out the disposable system |
| If nothing helps, hand it over | It says to contact the internal technical department |
| Does not start: button, plug, then an engineer for the fuse | "Motor not running" lists the button, the plug and the fuse |
| Last check: regulator to maximum, close the tube, read the gauge, 77 kPa or more | "Verify maximum vacuum": 90 kPa at sea level, 15% more or less. Higher up it is less, for example 70 kPa at 2000 m |
| Empty the safety jar before opening the overflow valve | Ours. The manual says to follow the service manual after an overflow |
| Gloves and the "do not use" tag | Gloves are in the manual. The tag is ours |

The 3D pump is put together from ready-made parts. It shows which part, not its exact shape or place.

"Do you have a working test tool?" is our question, on both machines. It is not in the manuals. A machine that nobody can measure stays out of use.
