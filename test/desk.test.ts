import { expect, test } from "vitest";
import sampleEmails from "../data/emails.json" with { type: "json" };
import type { Ai } from "../src/order-desk/ai.ts";
import { approve, processEmail } from "../src/order-desk/desk.ts";
import { searchProducts } from "../src/order-desk/find-ids.ts";
import { gate } from "../src/order-desk/gate.ts";
import type { Email, Item, OrderForm } from "../src/order-desk/types.ts";

const [miller, weber, jensen] = sampleEmails as [Email, Email, Email];
const millerForm: OrderForm = { customer: "Miller", product: "blue M8 bolts", quantity: 30, deliveryDate: "2027-01-15", sameAsLastTime: false, quantityIsExtra: false };
const weberForm: OrderForm = { customer: "Weber", product: null, quantity: 20, deliveryDate: null, sameAsLastTime: true, quantityIsExtra: true };
const millerOrder = { customerId: "1042", productId: "7310", quantity: 30, deliveryDate: "2027-01-15" };

const pretendAi: Ai = {
  isOrder: async () => ({ isOrder: true, reason: "" }),
  readForm: async () => millerForm,
  chooseProduct: async () => ({ productId: "7310" }),
};
async function run(email: Email, changes: Partial<Ai> = {}) {
  const item: Item = { id: "mail-1", email, status: "Working on it", order: null, checks: [], steps: [], orderNumber: null, error: null };
  await processEmail(item, { ...pretendAi, ...changes });
  return item;
}
const failedChecks = (item: { checks: Item["checks"] }) => item.checks.filter((check) => !check.ok).map((check) => check.name);

test("Miller: all checks pass, but there is no order until a person says yes", async () => {
  const item = await run(miller);
  expect(item.order).toEqual(millerOrder);
  expect(failedChecks(item)).toEqual([]);
  expect(item).toMatchObject({ status: "Waiting for a person", orderNumber: null });
  approve(item, millerOrder, 5001);
  expect(item).toMatchObject({ status: "Order created", orderNumber: 5001 });
});

test("Weber: last time plus twenty is 100, and a person fills in the missing date", async () => {
  const item = await run(weber, { readForm: async () => weberForm });
  expect(item.order).toEqual({ customerId: "2077", productId: "7310", quantity: 100, deliveryDate: null });
  expect(failedChecks(item)).toEqual(["All fields"]);
  expect(() => approve(item, item.order!, 5001)).toThrow("not complete");
  approve(item, { ...item.order!, deliveryDate: "2027-01-15" }, 5001);
  expect(item.status).toBe("Order created");
});

test("Jensen: a question is not an order, so nothing after it runs", async () => {
  const item = await run(jensen, { isOrder: async () => ({ isOrder: false, reason: "" }) });
  expect(item.status).toBe("Not an order");
  expect(item.steps).toHaveLength(2);
});

test("one email can't become two orders", async () => {
  const item = await run(miller);
  approve(item, millerOrder, 5001);
  expect(() => approve(item, millerOrder, 5002)).toThrow("not waiting");
});

test("when the AI fails, a person gets the email", async () => {
  const item = await run(miller, { readForm: async () => { throw new Error("timeout"); } });
  expect(item).toMatchObject({ status: "Waiting for a person", error: "Error: timeout" });
});

test("the AI can't choose a product that is not on the short list", async () => {
  const item = await run(miller, { chooseProduct: async () => ({ productId: "9999" }) });
  expect(item.order!.productId).toBeNull();
});

test("a sender who writes another customer's name goes to a person", async () => {
  const item = await run(miller, { readForm: async () => ({ ...millerForm, customer: "Weber" }) });
  expect(item.order!.customerId).toBeNull();
});

test.each(["blue M8 bolts", "bleu M8 blots", "blue screws size 8", "blaue Schrauben M8", "blå skruer 8 mm", "item 7310"])("the search finds the blue M8 bolt: %s", (words) => {
  expect(searchProducts(words).map((product) => product.id)).toContain("7310");
});

test.each([
  ["All fields", { ...millerOrder, deliveryDate: null }],
  ["All fields", { ...millerOrder, deliveryDate: "2027-01-01" }],
  ["One match", { ...millerOrder, customerId: "9999" }],
  ["Normal amount", { ...millerOrder, quantity: 60 }],
  ["In stock", { ...millerOrder, quantity: 501 }],
])("the gate says no: %s", (name, order) => {
  expect(failedChecks({ checks: gate(order, "2027-01-11") })).toContain(name);
});
