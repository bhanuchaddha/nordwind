import { z } from "zod";

export type Email = { from: string; date: string; subject: string; text: string };

export const IsOrderAnswer = z.object({
  isOrder: z.boolean(),
  reason: z.string(),
});
export type IsOrderAnswer = z.infer<typeof IsOrderAnswer>;

export const OrderForm = z.object({
  customer: z.string().nullable(),
  product: z.string().nullable(),
  quantity: z.number().nullable(),
  deliveryDate: z.string().nullable(),
  sameAsLastTime: z.boolean(),
  quantityIsExtra: z.boolean(),
});
export type OrderForm = z.infer<typeof OrderForm>;

export const ProductChoice = z.object({
  productId: z.string().nullable(),
});
export type ProductChoice = z.infer<typeof ProductChoice>;

export type Order = {
  customerId: string | null;
  productId: string | null;
  quantity: number | null;
  deliveryDate: string | null;
};

export type Check = { name: string; ok: boolean; why: string };

export type Step = { title: string; by: "AI" | "Code" | "Person"; wentIn: unknown; cameOut: unknown; seconds: number };

export type Item = {
  id: string;
  email: Email;
  status: "Working on it" | "Waiting for a person" | "Not an order" | "Order created" | "Rejected";
  order: Order | null;
  checks: Check[];
  steps: Step[];
  orderNumber: number | null;
  error: string | null;
};
