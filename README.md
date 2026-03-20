# Next.js OpenRouter Chat

Minimal Next.js chat app that proxies to OpenRouter and streams responses (gpt-5.4-nano).

Setup

1. Install dependencies:

```bash
npm install
```

2. Start development server:

```bash
npm run dev
```

The app runs at http://localhost:3000

Notes

- The OpenRouter API key is read from `.env.local` via `OPENROUTER_API_KEY`.
- `.env.local` is included locally in this workspace but is ignored by git via `.gitignore`.
