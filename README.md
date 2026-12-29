# Nordwind

An order desk for a made-up company. An email goes in, a checked order comes out.

**AI reads, code decides, a person approves.**

| Step | Who | File in `src/order-desk` |
|---|---|---|
| Is it an order? | AI | `ai.ts` |
| Read it into a form | AI | `ai.ts`, the form is in `types.ts` |
| Find the IDs | code searches, AI chooses | `find-ids.ts` |
| The gate: four checks | code | `gate.ts` |
| Approve | a person | `desk.ts` |

Start reading in `desk.ts`. It runs the steps from top to bottom.

## Run it

You need Node.js 22.13 or later and a key from https://openrouter.ai/keys.

```bash
npm install
cp .env.example .env    # then paste your key into .env
npm start               # http://localhost:4000
npm test                # needs no key
```

`npm run video-3` starts it as in the video, with Weber's saved email in the inbox.

## Change the AI model

Set `MODEL` in `.env` and start the app again. The same key works for every model on OpenRouter, as long as the model supports structured outputs.

| `MODEL` | Cost |
|---|---|
| `openai/gpt-6-luna` | paid, needs credit on OpenRouter. The default |
| `google/gemini-3.5-flash-lite` | paid |
| `openrouter/free` | free, but slower, and the answers change more |

Free AI providers may keep what you send, so use made-up emails only.

## What it can't do yet

One product per email, no PDF orders, no login.
