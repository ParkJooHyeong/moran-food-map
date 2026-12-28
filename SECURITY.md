# Security

## API keys and credentials

This project is a static GitHub Pages site. Anything placed in HTML, CSS, JavaScript, or a generated public asset can be read by every visitor. Do not put API keys, access tokens, passwords, or private credentials in the site source, even if they are stored in GitHub Actions secrets before being inserted into a public build.

The site does not call an external API and needs no API key. The map is a static image in the repository.

Use `.env` files only for local development when a future tool requires them. They are ignored by Git. Keep `.env.example` limited to variable names and safe placeholder values. Never paste credentials into issues, pull requests, logs, or screenshots.

## If a credential is exposed

1. Revoke or rotate it at the service that issued it immediately. Removing a value from a commit does not invalidate it.
2. Check the provider's usage and billing logs for unexpected activity.
3. Remove the credential from current files and any exposed branch or commit. If it was committed, review the repository history and coordinate a history cleanup after rotation.
4. Store any replacement only in the secret store appropriate for its runtime. A public static page cannot keep a client-side key secret.

Report suspected vulnerabilities privately to the repository owner rather than opening a public issue with the credential or exploit details.
