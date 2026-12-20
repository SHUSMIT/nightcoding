# Nightcoding: Dependency Night Watch

An overnight crew for dependency maintenance. Omega coordinates the audit and
review agents, checkpoints each completed step to disk, and resumes after a
process crash. Tirion reviews a proposed dependency update. A change is kept
only after the repository checks and SonarQube quality gate pass.

## Status

This is the hackathon project scaffold. A real run requires a configured model
provider, Tirion authentication, SonarQube Cloud project/token, and a six-hour
unattended execution on the remote PC. Run evidence belongs in `runs/`; never
hand-edit a log to imply a run occurred.

## Requirements

- Node.js 22.18+ (Node 24 recommended)
- Omega CLI (`npm i -g @future-agi/omega`) and a configured provider (`omega setup`)
- Tirion CLI installed from https://github.com/tirioncode/tirion and authenticated
- SonarQube Cloud project for this repository, with `SONAR_TOKEN` configured

## Install and configure

```powershell
npm ci
omega setup
tirion auth login
```

Import `SHUSMIT/nightcoding` into SonarQube Cloud, set the main branch to
`main`, and add `SONAR_TOKEN` as a local environment variable and GitHub
Actions secret. The workflow in `.github/workflows/sonar.yml` runs on pushes
and pull requests. Configure the Sonar project key and organization as the
`SONAR_PROJECT_KEY` and `SONAR_ORGANIZATION` repository variables.

## Run one cycle

```powershell
npm run nightwatch
```

The workflow reads `package.json` and lockfiles, asks the audit agent to
identify safe dependency updates, asks the review agent to check the evidence,
and invokes `tirion --prompt` for an isolated dependency-only proposal. It
does not merge or push changes automatically. Checks and Sonar gate must pass
before a proposed patch is marked ready for human review.

## Six-hour unattended run

On the remote PC, from a clean checkout of `main`:

```powershell
npm ci
npm run nightwatch -- --duration-hours 6 --interval-minutes 30
```

Keep the PC awake and the terminal open. The runner writes structured events
under `runs/` and checkpoints under `.nightwatch/`. To demonstrate recovery,
stop the process during an active cycle, then run the same command again. The
checkpoint and idempotency ledger prevent completed steps from being repeated.
After six hours, commit the generated run log (do not commit credentials or
checkpoint state).

## Evidence checklist

- [ ] Tirion used to build the project; retain a redacted session export
- [ ] Omega agents ran unattended for at least six hours; commit real `runs/` log
- [ ] Pull-the-plug test recorded; verify resumed step and no duplicate completion
- [ ] SonarQube Cloud gate passes on `main`
- [ ] Demo video is 3 minutes or less and shows Tirion, agents, restart and report
- [ ] Submit the feedback form and project links on the hackathon page

See [docs/OPERATIONS.md](docs/OPERATIONS.md) for setup and troubleshooting.
