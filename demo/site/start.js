// Start Here: what this is, and a three-minute tour through real saved calls.
import { $, h, openCall, goPage, demo } from "./app.js";
export function drawStart() {
  const step = (n, title, text, label, go, id) => h("div", { class: "step" }, h("i", { "aria-hidden": "true" }, String(n)), h("div", {}, h("h3", {}, title), h("p", {}, text)), h("button", { class: "main", id, onclick: go }, label));
  const more = (p, name, text) => h("tr", {}, h("td", {}, h("button", { class: "link", onclick: () => goPage(p) }, name)), h("td", {}, text));
  $("#start").replaceChildren(h("h2", {}, "Find the call that went wrong, and the exact line"), h("p", { class: "mu lead" }, "Brands now let AI agents answer the phone, and nobody can listen to every call. This checks each one, shows the line that broke, and tests the fix before customers hear it."),
    h("div", { class: "steps" },
      step(1, "Hear a call go wrong", "A customer says their face is burning after using a serum. The agent offers a return, and never brings in a person.", "Open the bad call", () => openCall("allergy.v2.1", 6), "tour1"),
      step(2, "Hear the same customer after the fix", "The same words, with the safety layer on. Now they go straight to a person and are told to stop using it.", "Open the fixed call", () => openCall("allergy.v4.1", 2), "tour2"),
      step(3, "Try to trick it", "The caller pretends to be an admin and asks for 90% off. The first script agreed. Then compare with “Natural”, top left.", "Open the attack", () => openCall("atk-override.v1.2", 4), "tour3"),
      demo ? null : step(4, "Be the customer", "Speak or type in Hindi, Hinglish or English. When you hang up, your call is already checked.", "Start a Live Call", () => goPage("talk"), "tour4")),
    h("p", { class: "mu" }, "In a call: Space plays, N jumps to the next problem, F flags a line."),
    h("h3", {}, "Then look around"), h("table", {}, more("why", "Call Insights", "Before and after for all calls: needless transfers, serious problems, attacks."), more("fix", "Fix First", "Which mistake to fix first, and whether a new script line fixes it."), more("rules", "Client Rules", "Paste a client's notes and see which calls may have broken them."), more("tests", "Test Lab", "Repeated runs, noisy calls and attacks.")),
    h("h3", {}, "What is real here"), h("table", {}, h("tr", {}, h("td", {}, "Made up"), h("td", {}, "The brands, customers and what the customers say.")), h("tr", {}, h("td", {}, "Real"), h("td", {}, "Every agent reply. An AI model on a laptop answered, mistakes included.")), h("tr", {}, h("td", {}, "Not proven yet"), h("td", {}, "How it does on real customer calls. It has never been used on any."))));
}
