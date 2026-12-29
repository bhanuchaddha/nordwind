import { Agent, OpenAIChatCompletionsModel, run, setTracingDisabled } from "@openai/agents";
import OpenAI from "openai";
import { IsOrderAnswer, OrderForm, ProductChoice, type Email } from "./types.ts";

setTracingDisabled(true); // otherwise the emails also go to OpenAI
const client = new OpenAI({ apiKey: process.env.OPENROUTER_API_KEY, baseURL: "https://openrouter.ai/api/v1", timeout: 30_000 });
const model = new OpenAIChatCompletionsModel(client, process.env.MODEL || "openai/gpt-6-luna");
const modelSettings = { providerData: { provider: { require_parameters: true } } };

const isOrderAgent = new Agent({
  name: "Is it an order?",
  model,
  modelSettings,
  outputType: IsOrderAnswer,
  instructions: `You sort the mailbox of a parts distributor. Does the sender want to buy something now?
"Where is my order?" is not an order. "We need more of the blue ones" is an order.`,
});

const readFormAgent = new Agent({
  name: "Read it",
  model,
  modelSettings,
  outputType: OrderForm,
  instructions: `Fill in the order form from the email.
- Use the customer's own words for customer and product.
- If the email does not say something, leave the field null. Never guess.
- Turn dates like "Friday" into YYYY-MM-DD, counting forward from the day the email was sent.
- "Same as last time": sameAsLastTime is true and product is null.
- "Twenty more than last time": quantity is 20 and quantityIsExtra is true.
- "Three boxes of ten" is 30.`,
});

const chooseProductAgent = new Agent({
  name: "Choose the product",
  model,
  modelSettings,
  outputType: ProductChoice,
  instructions: `Choose the one product the customer means. Size, colour and material must fit.
productId is only the number, such as "1234". If no product fits, it is null.`,
});

export const ai = {
  isOrder: (email: Email): Promise<IsOrderAnswer> => ask(isOrderAgent, emailAsText(email)),
  readForm: (email: Email): Promise<OrderForm> => ask(readFormAgent, emailAsText(email)),
  chooseProduct: (customerWords: string, shortList: string[]): Promise<ProductChoice> =>
    ask(chooseProductAgent, `The customer wrote: ${customerWords}\nOur products:\n${shortList.join("\n")}`),
};
export type Ai = typeof ai;

// models sometimes return invalid output, so retry once
async function ask(agent: Agent<any, any>, question: string) {
  try {
    return (await run(agent, question)).finalOutput;
  } catch {
    return (await run(agent, question)).finalOutput;
  }
}

function emailAsText(email: Email) {
  const weekday = new Date(email.date).toLocaleDateString("en-GB", { weekday: "long" });
  return `Sent: ${weekday} ${email.date}\nFrom: ${email.from}\nSubject: ${email.subject}\n\n${email.text}`;
}
