# Security

## API keys and credentials

This project is a static GitHub Pages site. Anything placed in HTML, CSS, JavaScript, or a generated public asset can be read by every visitor. Do not put API keys, access tokens, passwords, or private credentials in the site source, even if they are stored in GitHub Actions secrets before being inserted into a public build.

The currently deployed site does not call an external API and needs no API key.

### Planned exception: NAVER Maps client ID

The planned map version loads the NAVER Maps JavaScript SDK with a client ID (`ncpKeyId`). The browser sends this ID with every map request, so it is public by design and may appear in the site source. Before publishing it:

- Restrict the NAVER Cloud Maps application to the site's host (`https://parkjoohyeong.github.io`) and the local development host.
- Set usage limits and usage alerts in the NAVER Cloud console.
- Never commit or paste the matching Client Secret. The site does not need it.

Use `.env` files only for local development when a future tool requires them. They are ignored by Git. Keep `.env.example` limited to variable names and safe placeholder values. Never paste credentials into issues, pull requests, logs, or screenshots.

## If a credential is exposed

1. Revoke or rotate it at the service that issued it immediately. Removing a value from a commit does not invalidate it.
2. Check the provider's usage and billing logs for unexpected activity.
3. Remove the credential from current files and any exposed branch or commit. If it was committed, review the repository history and coordinate a history cleanup after rotation.
4. Store any replacement only in the secret store appropriate for its runtime. A public static page cannot keep a client-side key secret.

Report suspected vulnerabilities privately to the repository owner rather than opening a public issue with the credential or exploit details.
