import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { stripTypeScriptTypes } from "node:module";
import sampleEmails from "../data/emails.json" with { type: "json" };
import { customers, pastOrders, products } from "./company.ts";
import { ai } from "./order-desk/ai.ts";
import { approve, processEmail, reject } from "./order-desk/desk.ts";
import type { Email, Item, Order } from "./order-desk/types.ts";

const savedFile = process.env.SAVED_FILE || "saved-emails.json";
const items: Item[] = existsSync(savedFile) ? JSON.parse(readFileSync(savedFile, "utf8")) : [];
const save = () => writeFileSync(savedFile, JSON.stringify(items, null, 2));

const everything = () => ({ items, sampleEmails, customers, products, pastOrders });
export type Everything = ReturnType<typeof everything>;

function pressButton(name: string, body: { id: string; email: Email; order: Order }) {
  if (name === "send") {
    const item: Item = { id: `mail-${items.length + 1}`, email: body.email, status: "Working on it", order: null, checks: [], steps: [], orderNumber: null, error: null };
    items.push(item);
    processEmail(item, ai).then(save);
    return item;
  }
  const item = items.find((i) => i.id === body.id);
  if (!item) throw new Error("Unknown email");
  if (name === "approve") approve(item, body.order, 5001 + items.filter((i) => i.orderNumber).length);
  if (name === "reject") reject(item);
  save();
  return item;
}

const readScreenFile = (name: string) => readFileSync(new URL(`../ui/${name}`, import.meta.url), "utf8");

const server = createServer(async (request, response) => {
  const answer = (type: string, body: string, status = 200) => response.writeHead(status, { "content-type": `${type}; charset=utf-8` }).end(body);
  const url = request.url!;

  if (url === "/") return answer("text/html", readScreenFile("index.html"));
  if (url === "/style.css") return answer("text/css", readScreenFile("style.css"));
  if (url === "/app.ts") return answer("text/javascript", stripTypeScriptTypes(readScreenFile("app.ts")));
  if (url === "/api/everything") return answer("application/json", JSON.stringify(everything()));

  // JSON only, so other sites can't post here
  if (request.method !== "POST" || request.headers["content-type"] !== "application/json") return answer("text/plain", "Not found", 404);
  try {
    let body = "";
    for await (const part of request) body += part;
    answer("application/json", JSON.stringify(pressButton(url.replace("/api/", ""), JSON.parse(body))));
  } catch (error) {
    answer("application/json", JSON.stringify({ error: (error as Error).message }), 400);
  }
});

const port = Number(process.env.PORT) || 4000;
server.listen(port, "127.0.0.1", () => console.log(`Nordwind: http://localhost:${port}`));
