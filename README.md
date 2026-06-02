# WA Gateway Suite

A self-hosted, open-source WhatsApp HTTP API gateway. Connect your apps, automations, and workflows to WhatsApp without paying for a third-party service. Your data stays on your own server.

---

## What is this project?

WA Gateway Suite lets you control one or more WhatsApp accounts through a standard REST API. It wraps the WhatsApp Web protocol inside a headless browser, exposes clean HTTP endpoints, and pushes incoming events to your systems via webhooks. A React dashboard and optional n8n automation nodes ship in the same repository.

It is a free, self-hosted alternative to WAHA Plus, Whapi.cloud, and similar paid services.

---

## Repository layout

```
wagateway-suite/
├── gateway/          # NestJS backend API + React dashboard
│   ├── src/          # TypeScript source
│   ├── dashboard/    # React + Vite frontend
│   ├── sdk/          # JavaScript and Python client SDKs
│   └── docs/         # Full technical documentation
└── n8n-nodes/        # n8n community nodes package
```

---

## How the system works

### End-to-end flow

```
Your App / n8n / Dashboard
        │
        │  HTTP REST  (API key auth)
        ▼
┌──────────────────────────────────────────────┐
│              WA Gateway API (NestJS)          │
│                                              │
│  Auth → Rate Limit → Controller → Service   │
│                                              │
│  Session Manager   Message Manager          │
│  Webhook Manager   Queue (Bull/Redis)        │
└──────────────┬───────────────────────────────┘
               │
               │  Puppeteer / whatsapp-web.js
               ▼
        WhatsApp Web Servers
               │
               │  Incoming events
               ▼
┌──────────────────────────────────────────────┐
│           Your Webhook Endpoint(s)            │
│  (message received, message ack, QR code…)  │
└──────────────────────────────────────────────┘
```

### Step-by-step session lifecycle

1. **Create a session** — `POST /api/sessions` with a session name.
2. **Scan the QR code** — the API returns a QR code. Scan it with your WhatsApp phone.
3. **Session goes Ready** — the engine connects to WhatsApp Web and the session status becomes `READY`.
4. **Send messages** — `POST /api/sessions/:id/messages/send-text` (or send-image, send-document, send-location…).
5. **Receive messages** — WhatsApp events fire webhooks to any URL you register. Each delivery is signed, queued, and retried on failure.
6. **Manage everything from the dashboard** — sessions, API keys, webhook history, stats, and audit logs are all available in the built-in React dashboard.

### Inbound message delivery

```
WhatsApp → whatsapp-web.js engine event
         → Message stored in database
         → Queued for webhook delivery
         → POST to your registered URL (signed + retried up to 3×)
```

### Outbound message delivery

```
POST /api/sessions/:id/messages/…
  → Input validation
  → Session ready check
  → Queued job (Bull) if Redis is enabled, or direct call
  → whatsapp-web.js sends to WhatsApp
  → Message status stored in database
  → Response returned to caller
```

---

## Key features

| Feature | Details |
|---|---|
| Multi-session | Manage multiple WhatsApp numbers from one server |
| Send & receive | Text, images, documents, audio, video, location, contacts |
| Webhooks | Per-session webhooks with HMAC signing and automatic retries |
| Dashboard | React UI for sessions, API keys, stats, and webhook history |
| API key auth | Per-key scopes with expiry; master key for admin access |
| Plugin system | Drop `.js` plugins into the plugins directory to extend the gateway |
| Swagger docs | Interactive API docs at `/api/docs` |
| SDKs | JavaScript and Python client libraries in `gateway/sdk/` |
| n8n nodes | Official community nodes to wire WhatsApp into n8n workflows |
| Groups | Create groups, manage participants |
| Channels | WhatsApp Channel / Newsletter support |
| Status/Stories | Post WhatsApp Status updates |
| Bulk messaging | Send to multiple recipients via a single API call |
| Audit log | All API calls recorded for compliance |

---

## Technology stack

| Layer | Technology |
|---|---|
| Runtime | Node.js 20 LTS, TypeScript |
| Framework | NestJS (modular, dependency-injected) |
| WhatsApp engine | whatsapp-web.js via Puppeteer/Chromium |
| Dashboard | React 18, Vite, Tailwind CSS, shadcn/ui |
| Database | SQLite (default) or PostgreSQL |
| Cache / Queue | In-memory (default) or Redis + Bull |
| Media storage | Local filesystem (default) or S3 / MinIO |
| Container | Docker + Docker Compose (optional Traefik proxy) |

All infrastructure components are pluggable via environment variables — switch databases, storage backends, or cache layers by changing `.env` and restarting, with no code changes.

---

## Quick start (local)

### Prerequisites

- Node.js 20+
- Chrome/Chromium installed (or use Docker)

### Run without Docker

```bash
# 1. Copy the minimal env file
cp gateway/.env.minimal gateway/.env

# 2. Install dependencies and start the API
cd gateway
npm install
npm run dev
```

The API starts at `http://localhost:2785`. Swagger docs are at `http://localhost:2785/api/docs`.

### Run with Docker

```bash
cd gateway
cp .env.example .env   # edit as needed
docker compose up -d
```

| Service | URL |
|---|---|
| API | http://localhost:2785 |
| Dashboard | http://localhost:2886 |
| Swagger | http://localhost:2785/api/docs |

---

## Deployment profiles

| Profile | Database | Storage | Cache | Sessions | RAM | Best for |
|---|---|---|---|---|---|---|
| Minimal | SQLite | Local | Memory | 1–3 | 512 MB | Personal bot, dev |
| Standard | PostgreSQL | Local | Redis | 5–10 | 2 GB | Small business |
| Enterprise | PostgreSQL | S3/MinIO | Redis | 10+ | 4 GB+ | Agency, high volume |

Configure the profile in `.env`:

```bash
# Minimal (defaults)
DATABASE_TYPE=sqlite
STORAGE_TYPE=local
CACHE_TYPE=memory

# Standard
DATABASE_TYPE=postgres
DATABASE_URL=postgresql://user:pass@localhost:5432/wagateway
REDIS_ENABLED=true
REDIS_HOST=localhost
```

---

## Core API endpoints

All endpoints require `x-api-key: <your-key>` or `Authorization: Bearer <your-key>` header.

```
POST   /api/sessions                          Create a session
GET    /api/sessions                          List all sessions
GET    /api/sessions/:id                      Get session status + QR
DELETE /api/sessions/:id                      Delete a session

POST   /api/sessions/:id/messages/send-text   Send text message
POST   /api/sessions/:id/messages/send-image  Send image
POST   /api/sessions/:id/messages/send-document Send document
POST   /api/sessions/:id/messages/send-location Send location

GET    /api/sessions/:id/contacts             List contacts
GET    /api/sessions/:id/contacts/check/:num  Check if number is on WhatsApp

POST   /api/sessions/:id/webhooks             Register a webhook URL
GET    /api/sessions/:id/webhooks             List webhooks
DELETE /api/sessions/:id/webhooks/:wid        Remove a webhook

GET    /api/sessions/:id/groups               List groups
POST   /api/sessions/:id/groups               Create a group

GET    /health                                Health check
```

---

## Webhook events

When you register a webhook URL, the gateway posts signed JSON to it for each event:

| Event | Trigger |
|---|---|
| `message.received` | Incoming WhatsApp message |
| `message.sent` | Message sent successfully |
| `message.ack` | Delivery / read receipt |
| `session.connected` | Session authenticated and ready |
| `session.disconnected` | Session lost connection |
| `qr.updated` | New QR code generated |

Each payload includes an `X-Webhook-Signature` HMAC-SHA256 header for verification.

---

## n8n integration

Install the community node package to use WA Gateway directly in n8n workflows:

```
Settings > Community Nodes > Install > @harishboke/n8n-nodes-wagateway
```

Two nodes are available:

- **WA Gateway** — execute operations (send messages, manage sessions, create webhooks)
- **WA Gateway Trigger** — start a workflow when a WhatsApp event fires (new message, session connected, etc.)

Both use an API key credential that points to your self-hosted gateway server.

---

## Configuration reference

Key environment variables (full list in `gateway/.env.example`):

```bash
# Core
NODE_ENV=production
API_PORT=2785
API_MASTER_KEY=your-secret-master-key

# Engine
ENGINE_TYPE=whatsapp-web.js

# Database
DATABASE_TYPE=sqlite          # or postgres
DATABASE_URL=                 # PostgreSQL connection string

# Redis
REDIS_ENABLED=false
REDIS_HOST=localhost

# Storage
STORAGE_TYPE=local            # or s3
STORAGE_LOCAL_PATH=./data/media

# Webhooks
WEBHOOK_TIMEOUT=10000
WEBHOOK_MAX_RETRIES=3

# Dashboard
DASHBOARD_ENABLED=true
DASHBOARD_PORT=2886

# Swagger
ENABLE_SWAGGER=true
```

---

## Building the n8n nodes

```bash
cd n8n-nodes
npm install
npm run build
```

The compiled package outputs to `n8n-nodes/dist/` and can be published to npm or installed manually into any n8n instance.

---

## Project structure (gateway/src)

```
src/
├── main.ts                   Application entry point
├── app.module.ts             Root NestJS module
├── engine/                   WhatsApp engine abstraction (factory + adapters)
├── modules/
│   ├── session/              Session lifecycle management
│   ├── message/              Send & receive messages, bulk messaging
│   ├── webhook/              Webhook CRUD and delivery queue
│   ├── auth/                 API key creation and guard
│   ├── contact/              Contact lookup
│   ├── group/                Group management
│   ├── channel/              WhatsApp Channels
│   ├── status/               WhatsApp Status / Stories
│   ├── catalog/              Product catalog
│   ├── label/                Chat labels
│   ├── stats/                Usage statistics
│   ├── audit/                Audit log
│   ├── plugins/              Plugin management API
│   ├── queue/                Bull queue processors
│   ├── events/               WebSocket real-time events
│   └── health/               Health check endpoint
├── core/
│   ├── hooks/                Lifecycle hook manager
│   └── plugins/              Plugin loader
├── common/
│   ├── cache/                Cache adapter
│   ├── storage/              Storage adapter
│   ├── filters/              Global exception filter
│   └── interceptors/         Response format interceptor
└── database/                 TypeORM config and migrations
```

---

## License

MIT. Legal attribution for upstream libraries is in `NOTICE.md`.
