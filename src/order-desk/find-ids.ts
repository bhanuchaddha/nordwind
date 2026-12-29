import { customers, pastOrders, products } from "../company.ts";
import type { Ai } from "./ai.ts";
import type { Email, Order, OrderForm } from "./types.ts";

export async function findIds(email: Email, form: OrderForm, ai: Ai) {
  const order: Order = {
    customerId: findCustomerId(email, form),
    productId: null,
    quantity: form.quantity,
    deliveryDate: form.deliveryDate,
  };
  let shortList: string[] = [];

  if (form.sameAsLastTime || form.quantityIsExtra) {
    const lastOrder = pastOrders.findLast((past) => past.customerId === order.customerId);
    order.productId = lastOrder?.productId ?? null;
    order.quantity = lastOrder?.quantity ?? null;
    if (lastOrder && form.quantity) {
      order.quantity = form.quantityIsExtra ? lastOrder.quantity + form.quantity : form.quantity;
    }
  }

  if (form.product) {
    const found = searchProducts(form.product);
    shortList = found.map((product) => `${product.id}: ${product.name}`);
    const choice = await ai.chooseProduct(form.product, shortList);
    const isOnTheList = found.some((product) => product.id === choice.productId);
    order.productId = isOnTheList ? choice.productId : null;
  }

  return { order, shortList };
}

function findCustomerId(email: Email, form: OrderForm) {
  const found = customers.filter((customer) => customer.emails.includes(email.from) || customer.name === form.customer);
  return found.length === 1 ? found[0]!.id : null;
}

export function searchProducts(customerWords: string) {
  const wanted = letterPairs(customerWords);
  const score = (product: { id: string; name: string }) =>
    letterPairs(product.id + product.name).filter((pair) => wanted.includes(pair)).length;
  return products.toSorted((a, b) => score(b) - score(a)).slice(0, 3);
}

// "blue" -> "bl", "lu", "ue"
function letterPairs(text: string) {
  const letters = text.toLowerCase().replace(/[^a-z0-9]/g, "");
  const pairs: string[] = [];
  for (let i = 0; i < letters.length - 1; i++) pairs.push(letters.slice(i, i + 2));
  return pairs;
}
