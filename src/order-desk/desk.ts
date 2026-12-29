import type { Ai } from "./ai.ts";
import { findIds } from "./find-ids.ts";
import { gate } from "./gate.ts";
import type { Item, Order, Step } from "./types.ts";

export async function processEmail(item: Item, ai: Ai) {
  const { email } = item;
  let stepStarted = Date.now();
  const writeDown = (title: string, by: Step["by"], wentIn: unknown, cameOut: unknown) => {
    item.steps.push({ title, by, wentIn, cameOut, seconds: (Date.now() - stepStarted) / 1000 });
    stepStarted = Date.now();
  };

  try {
    writeDown("Receive it", "Code", email, email.text);

    const answer = await ai.isOrder(email);
    writeDown("Is it an order?", "AI", email.text, answer);
    if (!answer.isOrder) {
      item.status = "Not an order";
      return;
    }

    const form = await ai.readForm(email);
    writeDown("Read it", "AI", email.text, form);

    const { order, shortList } = await findIds(email, form, ai);
    writeDown("Find the IDs", "AI", form, { shortList, order });
    item.order = order;

    item.checks = gate(order, email.date);
    writeDown("Check it at the gate", "Code", order, item.checks);
  } catch (error) {
    item.error = String(error);
  }
  item.status = "Waiting for a person";
}

export function approve(item: Item, order: Order, orderNumber: number) {
  if (item.status !== "Waiting for a person") throw new Error("This email is not waiting for a person");

  const checks = gate(order, item.email.date);
  const [allFields, oneMatch] = checks;
  if (!allFields!.ok || !oneMatch!.ok) throw new Error("The order is not complete");

  item.steps.push({ title: "A person decides", by: "Person", wentIn: item.order, cameOut: order, seconds: 0 });
  item.steps.push({ title: "Enter the order", by: "Code", wentIn: order, cameOut: { orderNumber }, seconds: 0 });
  item.order = order;
  item.checks = checks;
  item.orderNumber = orderNumber;
  item.status = "Order created";
}

export function reject(item: Item) {
  if (item.status !== "Waiting for a person") throw new Error("This email is not waiting for a person");
  item.steps.push({ title: "A person decides", by: "Person", wentIn: item.order, cameOut: "Rejected", seconds: 0 });
  item.status = "Rejected";
}
