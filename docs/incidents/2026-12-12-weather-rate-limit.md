# Incident Report: Upstream Weather Rate Limiting

## Incident Summary

Date: December 12–13, 2026 (UTC)

Environment: Staging

Affected component: Weather and forecast retrieval

Classification: External dependency rate limiting

Status: Recovery observed

## Impact

The upstream weather provider returned HTTP 429 responses.

Current weather and forecast information became unavailable.

Independent air-quality retrieval remained available during
observed partial-service responses.

The community snapshot endpoint continued returning structured
responses rather than failing the entire environmental workflow.

## Investigation

Direct local requests to the weather provider succeeded while
requests originating from the deployed staging environment
experienced rate limiting.

The initial evidence suggested an environment-dependent
upstream quota restriction.

Targeted weather-client observability was implemented to
distinguish actual upstream HTTP 429 responses from locally
suppressed requests.

## Observed Upstream Evidence

| Header or Measurement | Observed Value |
|---|---|
| HTTP status | 429 |
| Retry-After | 786 seconds |
| Rate-limit limit | 10000.0 |
| Rate-limit remaining | 0.0 |
| Rate-limit window | 86400 seconds |
| Rate-limit reset | 1797120041 |
| Rate-limit cost | Not supplied |

The reported quota window corresponds to 24 hours.

## Incident Timeline

All timestamps are UTC.

| Timestamp | Event |
|---|---|
| 2026-12-12 23:47:35 | Upstream HTTP 429 received |
| 2026-12-12 23:47:35 | Cooldown activated for 786 seconds |
| 2026-12-12 23:57:34 | Request suppressed with 187 seconds remaining |
| 2026-12-13 00:00:41 | Calculated cooldown expiry |
| 2026-12-13 00:01:06 | Successful upstream HTTP 200 observed |

## Recovery Verification

A subsequent Vancouver community snapshot returned:

- HTTP 200.
- Correct geographic identity.
- Available current weather.
- Available air-quality measurements.
- Available seven-day forecast.
- Three of three environmental datasets available.
- Concurrent execution duration of 1.872 seconds.
- Total client-observed request time of approximately 2.003 seconds.

Recovery occurred without an additional deployment or manual
reset of the application cooldown state.

## Root Cause Assessment

The immediate failure was upstream quota exhaustion, as
reported by the weather provider's rate-limit headers.

The underlying reason for quota consumption was not conclusively
established.

Shared cloud egress quota consumption remains a plausible
contributing factor rather than a confirmed root cause.

## Implemented Mitigations

- Combined weather and forecast retrieval.
- Upstream-aware cooldown protection.
- Suppression of requests during active cooldown.
- Independent environmental availability reporting.
- Targeted operational logging.
- Automated regression tests for rate-limit behaviour.

## Lessons Learned

HTTP 200 from an aggregation endpoint does not guarantee
complete upstream service availability.

Operational logging must distinguish external failures from
intentional local request suppression.

Provider rate-limit headers provide stronger diagnostic evidence
than assumptions about application request volume.

Reducing physical HTTP requests does not necessarily produce
an equivalent reduction in provider-weighted quota consumption.

## Follow-Up Opportunities

- Time-to-live caching.
- Request coalescing.
- Shared HTTP connection pooling.
- Distributed rate-limit coordination.
- Data freshness indicators.
- Provider subscription review if commercial use is introduced.

These improvements are deferred to subsequent development phases.
