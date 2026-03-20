# Julius - Chatbot IA avec Mémorisation

Application Next.js minimaliste pour un chatbot IA qui utilise OpenRouter, stream les réponses et mémorise les informations utilisateur.

## Installation

1. Installez les dépendances:

```bash
npm install
```

2. Démarrez le serveur de développement:

```bash
npm run dev
```

L'application s'exécute à l'adresse http://localhost:3000

## Notes

- La clé API OpenRouter est lue depuis `.env.local` via la variable `OPENROUTER_API_KEY`.
- `.env.local` est ignoré par git via `.gitignore` pour la sécurité.
- Les informations utilisateur sont mémorisées dans le localStorage du navigateur.
- Le chatbot extrait automatiquement les informations personnelles (prénom, âge, ville, emploi, etc.) à partir des messages de l'utilisateur.
