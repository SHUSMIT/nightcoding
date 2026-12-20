# FindTrainRealTime

Explore Indian Railways on an interactive map, follow live train movement, look up station boards, and take scenic routes in 3D.

This repository is the public project for the WeMakeDevs Night Shift hackathon. The overnight crew audits dependency updates with Omega, gets an independent review from a second Omega agent and Tirion, runs the project checks, and records the SonarQube Cloud status. It saves completed workflow steps to disk so a restart can continue from the next unfinished step.

## Local development

Requires Node.js 24 or later.

```powershell
npm ci
npm run setup:map
npm run dev
```

Build the site with `npm run build`. See [scripts/README.md](scripts/README.md) and the docs folder for data sources and project details.

## Night Shift dependency crew

The crew performs read-only dependency review and writes its findings to `runs/`. It does not edit dependencies, create pull requests, or merge changes. Tirion and Omega provider credentials remain in their own protected local stores; SonarQube credentials belong in machine environment variables or GitHub Actions secrets.

Install the Omega CLI and Tirion CLI using their official instructions, then sign in to GitHub Copilot in both tools. Omega uses the Copilot `gpt-4o` route; Tirion uses the configured Build model. On the remote machine, verify that each tool can make a small prompt before starting the unattended run.

```powershell
npm run nightwatch -- --duration-hours 6 --interval-minutes 60
```

Keep the machine awake. The append-only event log is written under `runs/`; checkpoint and Omega session data are kept in ignored local state. To test recovery, stop the process after a checkpoint and restart the same command. The log should show the resumed cycle and skip already completed steps. Commit the real run log after the run completes; never create or backdate evidence.

SonarQube Cloud is configured by importing this repository and setting `SONAR_TOKEN` as a GitHub Actions secret, plus `SONAR_PROJECT_KEY` and `SONAR_ORGANIZATION` as repository variables. The workflow generates the separately installed map layers before running the project checks and Sonar analysis. The local night watch reads the gate result from the latest workflow for the exact local `main` commit when no local Sonar token is set; verify the actual gate status in SonarQube Cloud before claiming it passed.

## Submission evidence

- [ ] Tirion used to build the project
- [ ] SonarQube Cloud quality gate passes on `main`
- [ ] Six-hour unattended run log saved in `runs/`
- [ ] Pull-the-plug restart demonstrated on video
- [ ] Demo video is three minutes or less
- [ ] Hackathon feedback form submitted

See [docs/OPERATIONS.md](docs/OPERATIONS.md) for setup and evidence handling.
