import type { Check, Email, Item, Order, OrderForm, Step } from "../src/order-desk/types.ts";
import type { Everything } from "../src/server.ts";

const STEPS = [
  ["Receive it", "Code"],
  ["Is it an order?", "AI"],
  ["Read it", "AI"],
  ["Find the IDs", "AI"],
  ["Check it at the gate", "Code"],
  ["A person decides", "Person"],
  ["Enter the order", "Code"],
] as const;

let everything: Everything;
const customerName = (id: string | null) => everything.customers.find((c) => c.id === id)?.name ?? "";
const productName = (id: string | null) => everything.products.find((p) => p.id === id)?.name ?? "";

// emails are untrusted, so text only, no innerHTML
function make<Tag extends keyof HTMLElementTagNameMap>(tag: Tag, properties: object = {}, ...children: (Node | string)[]) {
  const element = Object.assign(document.createElement(tag), properties);
  element.append(...children);
  return element;
}
const panel = (title: string, ...children: (Node | string)[]) => make("section", { className: "panel" }, make("h3", {}, title), ...children);
const table = (rows: (Node | string | number | null)[][]) =>
  make("table", {}, ...rows.map((row) => make("tr", {}, ...row.map((cell) => make("td", {}, cell instanceof Node ? cell : String(cell ?? ""))))));

async function press(button: "send" | "approve" | "reject", body: object) {
  const response = await fetch(`/api/${button}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const answer = await response.json();
  document.getElementById("error")!.textContent = answer.id ? "" : answer.error;
  await refresh();
  return answer;
}

function statusOf(item: Item) {
  if (item.status !== "Waiting for a person") return item.status;
  return item.checks.length && item.checks.every((check) => check.ok) ? "Ready to approve" : "Needs a person";
}
const status = (item: Item) => make("b", { className: `status ${statusOf(item).replaceAll(" ", "-").toLowerCase()}` }, statusOf(item));

const inbox = (openId: string) => make("div", {},
  make("header", {}, make("h2", {}, "Inbox"), make("a", { href: "#inbox/new", className: "button main" }, "New email")),
  ...everything.items.toReversed().map((item) =>
    make("a", { href: `#inbox/${item.id}`, className: item.id === openId ? "mail current" : "mail" },
      make("b", {}, item.email.from), make("span", {}, item.email.subject), make("span", { className: "mute" }, item.email.text), status(item))));

function newEmail() {
  const from = make("input", { required: true });
  const date = make("input", { type: "date", required: true, value: new Date().toISOString().slice(0, 10) });
  const subject = make("input");
  const text = make("textarea", { required: true, rows: 7 });
  const useSample = (sample: Email) => {
    from.value = sample.from;
    date.value = sample.date;
    subject.value = sample.subject;
    text.value = sample.text;
  };
  const send = async (event: Event) => {
    event.preventDefault();
    const item = await press("send", { email: { from: from.value, date: date.value, subject: subject.value, text: text.value } });
    location.hash = `inbox/${item.id}`;
  };
  return make("div", {},
    make("h2", {}, "New email"),
    make("p", { className: "mute" }, "Pick a sample, or paste your own."),
    make("p", { className: "buttons" }, ...everything.sampleEmails.map((sample) =>
      make("button", { onclick: () => useSample(sample) }, everything.customers.find((c) => c.emails.includes(sample.from))!.name))),
    make("form", { className: "panel", onsubmit: send },
      make("label", {}, "From", from), make("label", {}, "Date", date), make("label", {}, "Subject", subject), make("label", {}, "Message", text),
      make("button", { className: "main" }, "Send")));
}

const emailPage = (item: Item) => make("div", {},
  make("header", {}, make("h2", {}, item.email.subject), status(item)),
  make("p", { className: "mute" }, `${item.email.from}, ${item.email.date}`),
  make("p", { className: "panel text" }, item.email.text),
  make("div", { className: "columns" }, whatHappened(item), orderPanel(item)));

function whatHappened(item: Item) {
  return panel("What happened", ...STEPS.map(([title, by], index) => {
    const step = item.steps[index];
    const isNext = index === item.steps.length;
    const isRunning = isNext && item.status === "Working on it";
    const failed = isNext && item.error;
    const words = step ? inWords(step) : isRunning ? "Working…" : failed ? item.error! : "";
    const line = [
      make("span", { className: `stamp ${by}` }, by),
      make("b", {}, title),
      make("span", { className: "mute" }, step && step.seconds > 0.1 ? `${step.seconds.toFixed(1)} s` : ""),
      make("span", { className: failed ? "words no" : "words mute" }, words),
    ];
    if (!step) return make("div", { className: isRunning ? "step running" : failed ? "step" : "step later" }, ...line);
    return make("details", {}, make("summary", { className: "step" }, ...line), "Went in", asBlock(step.wentIn), "Came out", asBlock(step.cameOut));
  }));
}
const asBlock = (value: unknown) => make("pre", {}, typeof value === "string" ? value : JSON.stringify(value, null, 2));

function inWords(step: Step): string {
  const out = step.cameOut as any;
  if (step.title === "Receive it") return `From ${(step.wentIn as Email).from}`;
  if (step.title === "Is it an order?") return `${out.isOrder ? "Yes" : "No"}. ${out.reason}`;
  if (step.title === "Read it") return formInWords(out);
  if (step.title === "Find the IDs") return orderInWords(out.order);
  if (step.title === "Check it at the gate") return `${out.filter((check: Check) => check.ok).length} of 4 checks passed`;
  if (step.title === "A person decides") return out === "Rejected" ? out : corrections(step) || "Approved";
  return `Order ${out.orderNumber} created`;
}
function formInWords(form: OrderForm) {
  const product = form.product ?? (form.sameAsLastTime ? "same as last time" : "no product");
  const amount = form.quantity === null ? "no amount" : form.quantityIsExtra ? `last time + ${form.quantity}` : form.quantity;
  return `${form.customer ?? "no customer"}, ${product}, ${amount}, ${form.deliveryDate ?? "no date"}`;
}
const orderInWords = (order: Order) =>
  `customer ${order.customerId ?? "empty"}, product ${order.productId ?? "empty"}, amount ${order.quantity ?? "empty"}, date ${order.deliveryDate ?? "empty"}`;

function corrections(step: Step) {
  const before = (step.wentIn ?? {}) as Order;
  const after = step.cameOut as Order;
  const names = { customerId: "customer", productId: "product", quantity: "amount", deliveryDate: "date" };
  const changed = (Object.keys(names) as (keyof Order)[]).filter((field) => before[field] !== after[field]);
  if (!changed.length) return "";
  return "Corrected by a person: " + changed.map((field) => `${names[field]} ${before[field] ?? "empty"} → ${after[field]}`).join(", ");
}

function orderPanel(item: Item) {
  if (item.status === "Working on it") return panel("Order", "The order appears here when the steps are done.");
  if (item.status === "Not an order") return panel("No order", "This email is not an order, so nothing is created. A person can answer it.");
  if (item.status === "Rejected") return panel("Rejected", "Nothing was created.");
  if (item.status === "Waiting for a person") return approvalForm(item);

  const order = item.order!;
  return panel(`Order ${item.orderNumber}`,
    table([["Customer", customerName(order.customerId)], ["Product", productName(order.productId)], ["Amount", order.quantity], ["Delivery date", order.deliveryDate]]),
    make("p", {}, corrections(item.steps.find((step) => step.title === "A person decides")!)),
    checksTable(item.checks));
}
const checksTable = (checks: Check[]) =>
  table(checks.map((check) => [make("b", { className: check.ok ? "yes" : "no" }, check.ok ? "Yes" : "No"), check.name, check.why]));

function approvalForm(item: Item) {
  const customer = dropdown(everything.customers, item.order?.customerId);
  const product = dropdown(everything.products, item.order?.productId);
  const amount = make("input", { type: "number", min: 1, value: item.order?.quantity ?? "" });
  const date = make("input", { type: "date", value: item.order?.deliveryDate ?? "" });
  const approve = (event: Event) => {
    event.preventDefault();
    void press("approve", { id: item.id, order: {
      customerId: customer.value || null, productId: product.value || null, quantity: Number(amount.value) || null, deliveryDate: date.value || null } });
  };
  return panel("Check the order",
    make("p", {}, statusOf(item) === "Ready to approve" ? "All checks passed. Compare it with the email, then approve." : "Something is missing, unusual, or went wrong."),
    make("form", { onsubmit: approve },
      make("div", { className: "fields" },
        make("label", {}, "Customer", customer), make("label", {}, "Product", product), make("label", {}, "Amount", amount), make("label", {}, "Delivery date", date)),
      checksTable(item.checks),
      make("p", { className: "buttons" },
        make("button", { className: "main" }, "Approve and create order"),
        make("button", { type: "button", onclick: () => press("reject", { id: item.id }) }, "Reject"))));
}
function dropdown(options: { id: string; name: string }[], chosen: string | null | undefined) {
  const select = make("select", {}, make("option", { value: "" }, "Choose one"), ...options.map((o) => make("option", { value: o.id }, `${o.name} (${o.id})`)));
  select.value = chosen ?? "";
  return select;
}

function ordersPage() {
  const created = everything.items.filter((item) => item.orderNumber)
    .map(({ orderNumber, order }) => [orderNumber, customerName(order!.customerId), productName(order!.productId), order!.quantity, order!.deliveryDate]);
  const earlier = everything.pastOrders.toSorted((a, b) => b.date.localeCompare(a.date))
    .map((past) => [past.date, customerName(past.customerId), productName(past.productId), past.quantity]);
  return make("div", {}, make("h2", {}, "Orders"),
    panel("Created here", created.length ? table(created) : "No orders yet. Approve an email to create one."),
    panel("Earlier orders", table(earlier)));
}
const customersPage = () => make("div", {}, make("h2", {}, "Customers"), panel("Name, number, email", table(everything.customers.map((c) => [c.name, c.id, c.emails.join(", ")]))));
const productsPage = () => make("div", {}, make("h2", {}, "Products"), panel("Name, number, in stock", table(everything.products.map((p) => [p.name, p.id, p.stock]))));

let lastDrawn = "";
function draw() {
  const [page = "", id = ""] = location.hash.slice(1).split("/");
  const isInbox = !["orders", "customers", "products"].includes(page);
  const item = everything.items.find((i) => i.id === id);

  for (const link of document.querySelectorAll("nav a")) link.classList.toggle("current", link.getAttribute("href") === `#${isInbox ? "inbox" : page}`);
  document.getElementById("list")!.replaceChildren(isInbox ? inbox(id) : "");

  // redrawing would wipe a half-typed form
  const now = JSON.stringify([page, id, isInbox ? item : everything]);
  if (now === lastDrawn) return;
  lastDrawn = now;
  const content = page === "orders" ? ordersPage() : page === "customers" ? customersPage() : page === "products" ? productsPage() : item ? emailPage(item) : newEmail();
  document.getElementById("page")!.replaceChildren(content);
}
async function refresh() {
  everything = await (await fetch("/api/everything")).json();
  draw();
}
addEventListener("hashchange", draw);
await refresh();
setInterval(refresh, 500);
