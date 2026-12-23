import { Store } from "./store.js";
/** Shows the stock. The assistant reads the same Store. */
export class App {
  static start() {
    for (const row of Store.list()) {
      const tr = document.createElement("tr");
      const cells = row.ok ? [row.part, row.days ? `In ${row.ready}` : "Today", row.total, row.terms] : [row.part, "No", "", row.reason];
      for (const text of cells) { const td = document.createElement("td"); td.textContent = text; tr.append(td); }
      document.querySelector("#stock").append(tr);
    }
  }
}
if (typeof document !== "undefined" && document.querySelector("#stock")) App.start();
