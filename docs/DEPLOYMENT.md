# Community Compass — Deployment Runbook

## Deployment Architecture

Community Compass uses separate staging and production environments.

| Component | Hosting Platform |
|---|---|
| Frontend | Vercel |
| Backend | Render |
| Source control | GitHub |
| Continuous integration | GitHub Actions |

## Environment Configuration

### Frontend

VITE_API_BASE_URL identifies the backend API associated
with the frontend deployment.

Preview deployments should target the staging backend.

Production deployments should target the production backend.

VITE-prefixed environment variables are exposed to the browser
and must not contain secrets.

Changes to frontend environment variables require a new build.

### Backend

CORS_ORIGINS contains comma-separated authorized frontend origins.

Each origin must match the frontend scheme, hostname and port,
where applicable.

Prefer explicit authorized origins rather than unrestricted
cross-origin access.

A stable preview branch URL is preferred for staging.

## Backend Build Command

```bash
pip install -r requirements.txt
```

## Backend Start Command

```bash
uvicorn app.main:app --host 0.0.0.0 --port $PORT --log-config logging.json
```

## Frontend Build

The frontend application is located in frontend/.

```bash
npm ci
npm run build
```

Production assets are generated in dist/.

## Pre-Deployment Quality Gates

Backend:

```bash
python -m pytest --cov=app --cov-report=term-missing
```

Frontend:

```bash
npm run typecheck
npm run lint
npm run test:coverage
npm run build
```

Both GitHub Actions quality gates must pass before release.

## Staging Acceptance

Verify:

- Correct deployed Git revision.
- Backend health endpoint.
- Geographic search endpoint.
- Cross-origin authorization.
- Community snapshot retrieval.
- Individual environmental availability states.
- Dashboard rendering.
- Recent search persistence.
- Geographic disambiguation.
- Fuzzy-search behaviour.
- Responsive layout.
- Browser console errors.

## CORS Diagnostics

Set API_URL and FRONTEND_ORIGIN to the intended environment.

```bash
curl -i --max-time 120 \
  -H "Origin: $FRONTEND_ORIGIN" \
  "$API_URL/health"
```

Expected:

- HTTP 200.
- Healthy response.
- Access-Control-Allow-Origin matching FRONTEND_ORIGIN.

An HTTP 200 response without the required CORS header may
still be rejected by the browser.

## Production Release Procedure

1. Complete staging acceptance.
2. Review documentation and attribution.
3. Confirm passing continuous integration checks.
4. Record existing production revisions and configuration.
5. Review and merge the release pull request.
6. Deploy the intended backend revision.
7. Verify backend health and API contracts.
8. Verify production CORS configuration.
9. Deploy the frontend with the production API URL.
10. Perform browser-based smoke testing.
11. Review application logs.
12. Create the release tag after successful acceptance.

## Production Smoke Testing

Verify backend health before requesting environmental data.

Confirm geographic search returns valid location identifiers.

Request a community snapshot and inspect the availability
of weather, air quality and forecast datasets.

Verify the production frontend communicates with the production
backend rather than staging.

## Rollback

If a deployment introduces a release-blocking regression:

1. Identify the affected component.
2. Review deployment logs and recent configuration changes.
3. Redeploy the previous known-good revision where supported.
4. Restore the previous environment configuration if necessary.
5. Verify frontend and backend compatibility.
6. Repeat smoke testing.
7. Document the incident and corrective actions.

Do not force-push the main branch to perform a rollback.

## Operational Troubleshooting

| Symptom | Initial Investigation |
|---|---|
| Load failed | Browser network errors and CORS configuration |
| HTTP 404 | Backend revision and endpoint compatibility |
| HTTP 429 | Upstream quota headers and cooldown events |
| Slow first request | Hosting cold-start behaviour |
| Partial dashboard | Individual dataset availability |
| Failed deployment | Build logs and dependency configuration |

## Rate-Limit Handling

Avoid repeatedly issuing weather requests during an active
upstream cooldown.

Inspect operational logs and respect the upstream reset time.

A healthy backend does not guarantee that every external
environmental service is currently available.
