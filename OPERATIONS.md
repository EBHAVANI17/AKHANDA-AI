# Running Akhanda in production

For whoever deploys and looks after the app. First-time set-up is in the README under "Put it online".

## Alerts

`.github/workflows/uptime.yml` checks the live site every hour, and GitHub emails the repository owner when a check fails. Turn it on by adding two repository variables (Settings > Secrets and variables > Actions > Variables):

- `BACKEND_URL`, for example `https://akhanda-ai-backend.onrender.com`
- `FRONTEND_URL`, for example `https://your-app.vercel.app`

GitHub stops scheduled checks after 60 days without activity in a public repository. It emails first; press "Enable" to continue.

| `/ready` answers | Meaning | What to do |
| --- | --- | --- |
| `ok` | Everything works | Nothing |
| `database unavailable` | Scanning works, but accounts, history and reviews do not | Check the Neon status page and `DATABASE_URL` |
| `ai unavailable` | The last five AI questions within an hour all failed; reports use rules only | Check Sarvam credits and `SARVAM_API_KEY`, then the Groq backup |
| No answer | The server is down | Read the Render logs |

## Google sign-in: use your own keys before the public launch

The app now uses Neon's shared Google keys. They are only for development, and Google's page says "Neon Auth" instead of Akhanda.

1. In Google Cloud Console, set up the consent screen: app name, support email and your domain.
2. Create an OAuth client of type **Web application**. As the authorised redirect URI, enter your `NEON_AUTH_BASE_URL` followed by `/callback/google`, with no slash at the end.
3. In the Neon console, open Settings > Auth > OAuth providers on the main branch. Remove Google, then add it again with your client ID and secret. Google sign-in does not work between those two steps.
4. Add the live website address (with `https://`, no slash at the end) to Neon's trusted domains, and to `ALLOWED_ORIGINS` on the server.
5. Publish the Google app. While it is in "Testing", only the test users you list can sign in.
6. Turn off "Allow Localhost" in Neon Auth on the main branch.

## Looking into a problem

- **Photos fail with "The service is busy":** check the Sarvam credit first. The Render log then says `PaymentRequiredError`.

- **Admin page, "Health, last 24 hours":** calls, failures and speed for every address and AI provider. Kept for 30 days in `scanner.metrics`.
- **Render logs:** every error reply carries a `request_id`. Search the logs for it to find the full error.
- **Costs:** the admin page shows AI units used today against the daily cap (`GLOBAL_UNITS_PER_DAY`, 5000 unless changed). At the cap, scanning stops until midnight UTC.

## Staging: try a change before users see it

1. In Neon, create a branch named `staging` from the main branch. It has its own copy of the data and its own login address.
2. In Render, create a second web service from the same repository, choose the git branch to test, and give it the staging `DATABASE_URL`, `NEON_AUTH_BASE_URL` and `NEON_AUTH_JWKS_URL`.
3. Vercel makes a preview site for every git branch. For the Preview environment, set `NEXT_PUBLIC_API_BASE_URL` to the staging server and `NEON_AUTH_BASE_URL` to the staging login address.
4. Add the preview address to `ALLOWED_ORIGINS` on the staging server, and to Neon Auth on the staging branch.
5. A staging branch copies real users' data. Delete it when the test is over.

## Undo a bad release

- **Website:** Vercel > Deployments > the last good one > Promote to Production.
- **Server:** Render > the service > Events > the last good deploy > Rollback.
- Database changes only ever add tables or columns, so the previous version keeps working after a rollback.

## Restore the database

**Fastest:** use Restore in the Neon console to go back to a moment before the mistake. How far back it reaches depends on your Neon plan.

**A copy you keep yourself:** run this every week, and before risky changes. It saves the app's data (history, reviews, caches), but not the login accounts, which Neon keeps. The file holds personal data, so store it encrypted and delete old copies.

```bash
docker run --rm -e DATABASE_URL -v "$PWD:/out" postgres:18-alpine \
  sh -c 'pg_dump "$DATABASE_URL" --schema=scanner --format=custom --no-owner --no-privileges --file=/out/akhanda.dump'
```

To put the app's data into an empty database, set `TARGET_URL` to that database and run:

```bash
docker run --rm -e TARGET_URL -v "$PWD:/out" postgres:18-alpine \
  sh -c 'pg_restore --dbname "$TARGET_URL" --no-owner --no-privileges --exit-on-error /out/akhanda.dump'
```

Then point a staging server at it and check that history opens before you switch users over.

## Keep it healthy

- Dependabot opens one grouped update a month for Python and for the website. Merge it when the checks are green.
- Every pull request fails if a package has a known serious security problem.
- After changing label reading or the rules, run `python eval/evaluate.py --dataset eval/real_packs_eval.json --photos` and compare it with the README.
