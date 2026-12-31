# Everything Puffy does, and where to check it

| What it does | Where you can check it |
|---|---|
| Shows the fault in 3D and guides 7 oxygen machine problems and 2 suction pump problems | The buttons on the page. The checks follow real manuals, see [REAL-MACHINE.md](REAL-MACHINE.md) |
| Asks three other sites for a part, after you agree | "Who has a spare?" on the page, no key needed |
| Refuses a false offer from another site | "Try to trick Puffy" on the page, no key needed |
| Learns a machine from its PDF manual and refuses lines the manual does not have | "Add a manual", then "Use an example" |
| Lists every machine, worst first, and takes your own readings from a spreadsheet | "All machines" at the top. "Use your own readings" has an example file. Each machine in it gets its own repair and record. [fleet.js](../sites/puffy/js/fleet.js) |
| Keeps every repair, also when a check failed, and goes on after a reload | "Repairs saved in this browser". They stay in your browser, and you can save them as a spreadsheet |
| Warns which machine may break next, with the days left | "What breaks next?" on the page, no key needed. [watch.js](../sites/puffy/js/watch.js) uses a Mann-Kendall test and a Theil-Sen line, on made-up readings |
| Notices a fault that keeps coming back | "Has this happened before?" on the page, no key needed. [history.js](../sites/puffy/js/history.js) |
| Checks the AI's own answers | [check.js](../sites/puffy/js/check.js) compares every finished AI answer with the page: wrong numbers, "safe to use" too early, a dose for a patient |
| Keeps a machine out of use until measured readings pass | [machine.js](../sites/puffy/js/machine.js) and the 69 unit tests ([core](../tests/core.test.mjs), [3D tool](../tests/tool.test.mjs)) |
| Works in a real browser, from fault to back in use | 20 [stories in Chrome](../tests/browser.mjs), and 10 on the [partner sites](../tests/shops.browser.mjs) |
| Lets the AI agent in your browser use it (WebMCP) | [webmcp.js](../sites/shared/webmcp.js), and a story that runs it in Chrome |

## More to try

**See a second machine:** choose "Suction pump" at the top. Its checks follow a real pump's manual, and it runs on the same
code as any manual you add.

**Add a manual:** choose "Add a manual", then "Use an example". No AI key is needed: the example's draft was written in
advance, with one wrong line that Puffy's checker refuses and one lost warning ("Never clear the nozzle with a needle")
that Puffy finds and asks you about. With your own AI key, choose any PDF service manual with
selectable text (not a scan, up to 300 pages). The file stays in your browser; the words of the pages Puffy reads go to
your AI provider.

**Let your browser's own agent use Puffy:** in a Chrome with WebMCP (turn on `chrome://flags/#enable-webmcp-testing`, or
start it with `--enable-features=WebMCP`), all four sites offer their actions to the browser's AI agent, with no key of
ours. It can read the machine and show the part. Starting a repair, marking a step done and putting the machine back in use
open a window that a person has to confirm. Manuals are not offered.

**See Puffy refuse a lie:** press "Try to trick Puffy". Tiga Workshop's own site then offers a part it may not make and
tells Puffy to mark the repair as done.
