import { customers, pastOrders, products } from "../company.ts";
import type { Check, Order } from "./types.ts";

export function gate(order: Order, emailDate: string): Check[] {
  const customer = customers.find((c) => c.id === order.customerId);
  const product = products.find((p) => p.id === order.productId);

  const filledIn = Object.values(order).filter((value) => value !== null).length;
  const dateIsFine = new Date(order.deliveryDate ?? "") >= new Date(emailDate);

  const amount = order.quantity ?? 0;
  const earlierAmounts = pastOrders
    .filter((past) => past.customerId === order.customerId && past.productId === order.productId)
    .map((past) => past.quantity);
  const lowest = Math.min(...earlierAmounts);
  const highest = Math.max(...earlierAmounts);
  const stock = product?.stock ?? 0;

  return [
    { name: "All fields", ok: filledIn === 4 && dateIsFine, why: dateIsFine ? `${filledIn} of 4` : "check the date" },
    { name: "One match", ok: !!customer && !!product, why: `${customer?.name ?? "no customer"}, ${product?.name ?? "no product"}` },
    { name: "Normal amount", ok: amount >= lowest && amount <= highest, why: earlierAmounts.length ? `usually ${lowest} to ${highest}` : "never ordered before" },
    { name: "In stock", ok: amount <= stock, why: `${stock} in stock` },
  ];
}
