# FixMaster AI — Global GSM Repair Assistant

**Built & maintained by GSMHTEAM.**

## Quick start

1. Install Node.js 20+.
2. Install Git if you want source control.
3. Install Ollama from its official installer and pull a model, for example:
   `ollama pull llama3.2`
4. In this folder run:
   `npm install`
5. Start:
   `npm start`

The application creates its SQLite database inside Electron's user-data directory.

## Default local account

- Username: `admin`
- Password: `admin123`

**Change the password before real deployment.**

## Production payment setup

The UI already separates Nigerian, international and crypto payment categories, but the sample single-file build deliberately uses a **local test credit ledger**. Before accepting real money, connect verified merchant accounts and server-side webhook handling for the providers you choose. Never put secret payment keys in the renderer or hard-code them into the application.

Recommended architecture for the production payment service:

- Nigeria: Paystack / Flutterwave / bank-transfer reconciliation / other licensed gateway
- International: Stripe / PayPal / other PCI-compliant processor
- Crypto: a regulated exchange/payment processor that provides hosted checkout or payment APIs

## Security

The renderer has Node integration disabled and communicates with the main process through `contextBridge`/IPC. Passwords are stored with Node's `scrypt` password hashing rather than plain SHA-256. For a public release, add signed installers, automatic updates, code signing, stronger account/session management, remote backend authentication, provider webhooks, audit logging and a production server for cloud payments/API access.

## Build installers

Windows:
`npm run build:win`

macOS:
`npm run build:mac`

Linux:
`npm run build:linux`

### AI Assistant Branding

The in-app AI assistant is branded **GSMHTEAM ai** (lowercase “ai”), while **FixMaster AI** remains the product name and **GSMHTEAM** remains the builder identity.
