# ToyLoop

Play more. Own less.

A local toy-rental marketplace demo with a Next.js storefront, SQLite inventory, a Groq feedback classifier, a Telegram admin bot and error monitoring.

## Start locally

Requirements are Node.js 24 and npm. From the project root, run

```powershell
npm ci
if (-not (Test-Path .env.local)) { Copy-Item .env.example .env.local }
npm run setup
npm run dev:all
```

Open http://localhost:3000. The setup command generates the Prisma client, applies the checked-in initial migration and seeds the database. The worker runs alongside Next.js and processes feedback and Telegram updates. You can also run `npm run dev` and `npm run worker` in separate terminals.

## Configuration

Edit `.env.local` for local secrets. The checked-in `.env.example` contains placeholders. This workspace already has a randomly generated admin password and session secret in `.env.local`. Set both if you create a fresh local configuration.

For live AI, set `GROQ_API_KEY` and `GROQ_MODEL` to a model available to your Groq account. The default is `openai/gpt-oss-20b`. Without a key, feedback uses a labeled rules-based fallback. Check the analysis source in the dashboard to confirm live model use. Create a key at https://console.groq.com/keys.

For Telegram, create a bot with BotFather, start a private chat with it, and set `TELEGRAM_BOT_TOKEN`, `TELEGRAM_ADMIN_CHAT_ID` and `TELEGRAM_ADMIN_USER_ID`. Use a bot without a configured webhook because this worker uses polling. Never commit credentials or share them in chat.

The Telegram `/start` or `/menu` command opens the button menu. Open issues have individual Resolve buttons. Both the chat ID and user ID must match for commands and buttons to work.

## Optional Codex chat

Set `CODEX_TELEGRAM_ENABLED="true"` in `.env.local` to enable the Codex chat button. The worker uses the locally installed and signed-in Codex CLI. If it is not on PATH, set `CODEX_CLI_PATH` to its executable path. Restart `npm run dev:all` after changing configuration.

Choose Codex chat, send a request, then tap Run Codex task to authorize that task. The bridge resumes its own project session across requests. It can edit the project using the Codex workspace-write sandbox. It cannot approve interactive prompts. Review changes locally. Do not enable this for a shared or untrusted Telegram account.

## Demo workflow

1. Browse the catalog and book a toy for 7, 15 or 30 days.
2. Submit a feedback post describing a damaged toy.
3. Open the admin dashboard and inspect its classification and suggested action.
4. With Telegram configured, inspect the alert and send `/resolve ID`.
5. Use `/toys`, `/update_toy ID PRICE` or `/availability ID false` to manage inventory.
6. Use the dashboard's simulated error control to exercise monitoring.

Prices are stored in cents. The Telegram price command accepts USD, for example `/update_toy 3 59.95`, and updates the 7-day price. Bookings begin immediately, and each toy represents one rentable unit. Payments and shipping are simulated.

## Verification

```powershell
npm run typecheck
npm test
npm run build
npm run smoke
```

The smoke test starts a temporary local server and worker against an isolated database. It verifies the booking, admin and fallback automation flow without contacting Groq or Telegram.

## Architecture

Next.js route handlers and the worker share Prisma services and a local SQLite database. Feedback submission enqueues analysis; the worker persists results and queues alerts. Telegram commands operate on the same database. Client errors are grouped by fingerprint with a notification cooldown.

This is a single-machine demo. Use a persistent host, managed secrets, stronger user authentication, external uptime monitoring and a production database before deploying a public marketplace. An application that is entirely offline cannot send its own alerts.
