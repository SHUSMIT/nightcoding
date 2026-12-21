# Operator notes

## Credentials

Use protected provider credential storage (`omega login` / Tirion's auth
commands) or machine/user environment variables. Never commit `.env` files,
tokens, model output containing secrets, or Omega/Tirion local state.

The `GH_TOKEN` used for publishing should be a short-lived, least-privilege
credential. The GitHub credential pasted into the setup conversation should
be revoked and replaced.

## Restart demonstration

Start a six-hour run and wait until a cycle has written a checkpoint. Record
the active cycle ID and last completed step from the log, terminate the Node
process, then restart the exact command. Confirm the same cycle resumes from
the next unfinished step and the event log records the restart. Capture both
terminal sessions in the demo. Do not manufacture historical timestamps or
backfill events.

## SonarQube Cloud

Import the public repository in SonarQube Cloud, set `main` as the main branch,
and create a quality gate for new code. Add repository variables
`SONAR_PROJECT_KEY` and `SONAR_ORGANIZATION` and the secret `SONAR_TOKEN`.
The GitHub workflow runs the scanner after install and project checks. The
gate status must be confirmed in SonarQube Cloud; a workflow upload alone is
not evidence of a passing gate.

## Morning report

The final run report is generated from the append-only event log and includes
run duration, completed cycles, recoveries, latest-cycle audit and review
statuses, dependency proposals, project checks, Sonar gate conditions, failures,
and actions for the operator. Proposals are not applied automatically. A
missing Sonar result is reported as unavailable rather than borrowing an older
cycle's gate state.
