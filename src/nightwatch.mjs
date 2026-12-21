import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hasStepCompleted, loadState, markStepComplete, saveCheckpoint } from './workflow.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const runsDir = join(root, 'runs');
const eventsPath = join(runsDir, 'events.jsonl');
const workflowSteps = ['audit', 'review', 'checks', 'sonar'];

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();

export async function main(options = {}) {
  const durationHours = options.durationHours ?? numberFlag('--duration-hours', 1);
  const intervalMinutes = options.intervalMinutes ?? numberFlag('--interval-minutes', 60);
  await runNightWatch({
    ...options,
    durationHours,
    intervalMinutes,
  });
}

export async function runNightWatch({
  durationHours,
  intervalMinutes,
  execute = executeStep,
  rootDir = root,
  runsDirectory = runsDir,
  now = Date.now,
  sleep = (waitMs) => new Promise((resolveWait) => setTimeout(resolveWait, waitMs)),
}) {
  if (durationHours <= 0 || intervalMinutes <= 0) {
    throw new Error('--duration-hours and --interval-minutes must be positive numbers');
  }

  const eventLogPath = join(runsDirectory, 'events.jsonl');
  let cycleNumber = 0;
  await mkdir(runsDirectory, { recursive: true });
  await appendEvent({ type: 'process.started', durationHours, intervalMinutes, pid: process.pid }, eventLogPath);

  const deadline = now() + durationHours * 60 * 60 * 1000;

  while (now() < deadline) {
    const saved = await loadState(rootDir);
    const checkpoint = saved.checkpoint;
    const resumed = Boolean(checkpoint?.activeCycleId);
    if (resumed) cycleNumber = checkpoint.cycleNumber ?? cycleNumber;
    else cycleNumber = checkpoint?.cycleNumber ?? cycleNumber;

    const cycleId = resumed
      ? checkpoint.activeCycleId
      : `${new Date().toISOString().replaceAll(':', '-')}-${randomUUID().slice(0, 8)}`;
    await saveCheckpoint(rootDir, { activeCycleId: cycleId, cycleNumber, nextStep: workflowSteps[0], updatedAt: new Date().toISOString() });
    await appendEvent({ type: 'cycle.started', cycleId, resumed, cycleNumber }, eventLogPath);

    for (const step of workflowSteps) {
      if (await hasStepCompleted(rootDir, cycleId, step)) {
        await appendEvent({ type: 'step.skipped.completed', cycleId, step }, eventLogPath);
        continue;
      }

      await saveCheckpoint(rootDir, { activeCycleId: cycleId, cycleNumber, nextStep: step, updatedAt: new Date().toISOString() });
      await appendEvent({ type: 'step.started', cycleId, step }, eventLogPath);
      let result;
      try {
        result = await execute(step, cycleId, cycleNumber);
      } catch (error) {
        result = { status: 'failed', message: error.message };
        await appendEvent({ type: 'step.failed', cycleId, step, message: error.message }, eventLogPath);
      }
      await markStepComplete(rootDir, cycleId, step, result);
      await appendEvent({ type: 'step.completed', cycleId, step, result }, eventLogPath);
    }

    await saveCheckpoint(rootDir, { activeCycleId: null, cycleNumber: cycleNumber + 1, nextStep: null, updatedAt: new Date().toISOString() });
    await appendEvent({ type: 'cycle.completed', cycleId }, eventLogPath);
    cycleNumber += 1;
    const waitMs = calculateWaitMs(intervalMinutes, deadline, now());
    if (waitMs <= 0) break;
    await appendEvent({ type: 'cycle.waiting', cycleId, waitMs }, eventLogPath);
    await sleep(waitMs);
  }

  await appendEvent({ type: 'process.finished', finishedAt: new Date().toISOString() }, eventLogPath);
  await writeMorningReport(eventLogPath, runsDirectory);
}

export function calculateWaitMs(intervalMinutes, deadline, now = Date.now()) {
  return Math.min(intervalMinutes * 60_000, Math.max(0, deadline - now));
}

export async function executeStep(step, cycleId, cycleNumber = 0, services = {}) {
  const rootDir = services.rootDir ?? root;
  const eventLogPath = services.eventLogPath ?? eventsPath;
  const getDependencyEvidence = services.dependencyEvidence ?? dependencyEvidence;
  const runOmega = services.safeOmegaRun ?? safeOmegaRun;
  const findSavedEvent = services.findEvent ?? findEvent;
  const recordEvent = services.appendEvent ?? ((event) => appendEvent(event, eventLogPath));
  const run = services.runCommand ?? runCommand;

  if (step === 'audit') {
    const spec = process.env.OMEGA_AUDIT_SPEC ?? 'omega/audit-dependencies.spec.json';
    const previous = await findSavedEvent('omega.audit', cycleId);
    const evidence = previous?.evidence ?? await getDependencyEvidence();
    const omega = previous
      ? { status: previous.status, output: previous.output, error: previous.error }
      : await runOmega({ spec, cycleId, evidence });
    const result = { status: omega.status, packageCount: evidence.packages.length, outdatedStatus: evidence.outdatedStatus, omegaSpec: spec, omegaOutput: omega.output, omegaError: omega.error };
    if (!previous) await recordEvent({ type: 'omega.audit', cycleId, spec, model: omegaModel(), status: omega.status, output: omega.output, error: omega.error, evidence });
    return result;
  }

  if (step === 'review') {
    const state = await loadState(rootDir);
    const audit = state.ledger.completed[`${cycleId}:audit`]?.result ?? null;
    const spec = process.env.OMEGA_REVIEW_SPEC ?? 'omega/review-dependencies.spec.json';
    let evidence;
    let omega = state.ledger.completed[`${cycleId}:review.omega`]?.result;
    if (!omega) {
      const previous = await findSavedEvent('omega.review', cycleId);
      if (previous) {
        omega = { status: previous.status, output: previous.output, error: previous.error };
      } else {
        evidence = await getDependencyEvidence();
        await saveCheckpoint(rootDir, { activeCycleId: cycleId, cycleNumber, nextStep: 'review.omega', updatedAt: new Date().toISOString() });
        omega = await runOmega({ spec, cycleId, evidence: { ...evidence, audit } });
        await recordEvent({ type: 'omega.review', cycleId, spec, model: omegaModel(), status: omega.status, output: omega.output, error: omega.error, evidence });
      }
      await markStepComplete(rootDir, cycleId, 'review.omega', omega);
    }

    let tirion = state.ledger.completed[`${cycleId}:review.tirion`]?.result;
    if (!tirion) {
      const previous = await findSavedEvent('tirion.review', cycleId) ?? await findSavedEvent('tirion.review.unavailable', cycleId);
      if (previous?.type === 'tirion.review') {
        tirion = { status: 'completed' };
      } else if (previous) {
        tirion = { status: 'unavailable', message: previous.message };
      } else {
        evidence ??= await getDependencyEvidence();
        await saveCheckpoint(rootDir, { activeCycleId: cycleId, cycleNumber, nextStep: 'review.tirion', updatedAt: new Date().toISOString() });
        const tirionPath = process.env.TIRION_PATH ?? defaultTirionPath();
        const reviewInput = JSON.stringify({ cycleId, dependencyEvidence: evidence, omegaAudit: audit, omegaReview: omega.output });
        const prompt = [
          'Review dependency update candidates for the FindTrainRealTime repository.',
          'Read-only task: do not edit, install, commit, push, or merge anything.',
          'Use only the evidence below. Do not invent versions or claim the Sonar gate passed.',
          'Return JSON with recommendation (update, no-change, needs-human), findings, risk, and evidence.',
          reviewInput,
        ].join('\n\n');

        try {
          const output = await run(tirionPath, ['--prompt', prompt, '--timeout', '300'], { timeout: 310_000 });
          await recordEvent({ type: 'tirion.review', cycleId, model: 'configured-build-model', output: output.slice(-8_000) });
          tirion = { status: 'completed' };
        } catch (error) {
          await recordEvent({ type: 'tirion.review.unavailable', cycleId, message: error.message });
          tirion = { status: 'unavailable', message: error.message };
        }
      }
      await markStepComplete(rootDir, cycleId, 'review.tirion', tirion);
    }
    return { status: 'reviewed', omegaStatus: omega.status, tirionStatus: tirion.status, message: tirion.message };
  }

  if (step === 'checks') {
    const output = await runCommand('npm', ['run', 'typecheck'], { cwd: root, timeout: 180_000 });
    return { status: 'passed', command: 'npm run typecheck', output: output.slice(-2_000) };
  }

  if (step === 'sonar') return readSonarGate();
  throw new Error(`Unknown workflow step: ${step}`);
}

async function dependencyEvidence() {
  const manifest = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
  const packages = [
    ...Object.entries(manifest.dependencies ?? {}).map(([name, declared]) => ({ name, declared, kind: 'dependency' })),
    ...Object.entries(manifest.devDependencies ?? {}).map(([name, declared]) => ({ name, declared, kind: 'devDependency' })),
  ];

  let outdated = {};
  let outdatedStatus = 'available';
  try {
    const output = await runCommand('npm', ['outdated', '--json'], { cwd: root, timeout: 90_000 });
    outdated = parseJsonOrEmpty(output);
  } catch (error) {
    if (error.output) {
      outdated = parseJsonOrEmpty(error.output);
      outdatedStatus = Object.keys(outdated).length ? 'outdated-found' : 'registry-unavailable';
    } else {
      outdatedStatus = 'registry-unavailable';
    }
  }

  return {
    packageCount: packages.length,
    packages,
    outdated,
    outdatedStatus,
    lockfilePresent: await readFile(join(root, 'package-lock.json'), 'utf8').then(() => true, () => false),
  };
}

async function safeOmegaRun({ spec, cycleId, evidence }) {
  try {
    const output = await runCommand('omega', [
      'run', '--spec', spec,
      '--input', JSON.stringify({ cycleId, evidence }),
      '--backend', process.env.OMEGA_BACKEND ?? 'github-copilot',
      '--model', omegaModel(),
      '--no-mcp',
    ], { cwd: root, timeout: 600_000 });
    return { status: 'completed', output: output.slice(-10_000) };
  } catch (error) {
    return { status: 'unavailable', error: error.message };
  }
}

export async function readSonarGate() {
  const token = process.env.SONAR_TOKEN;
  const projectKey = process.env.SONAR_PROJECT_KEY ?? 'SHUSMIT_nightcoding';

  const url = new URL('https://sonarcloud.io/api/qualitygates/project_status');
  url.searchParams.set('projectKey', projectKey);
  url.searchParams.set('branch', 'main');
  const headers = token ? { authorization: `Basic ${Buffer.from(`${token}:`).toString('base64')}` } : {};
  const response = await fetch(url, { headers });
  if (!response.ok) return { status: 'unavailable', qualityGate: 'unknown', httpStatus: response.status };
  const body = await response.json();
  const sonarStatus = body.projectStatus?.status ?? 'NONE';
  const qualityGate = { OK: 'passed', ERROR: 'failed', WARN: 'warning', NONE: 'not-computed' }[sonarStatus] ?? sonarStatus;
  return { status: 'checked', qualityGate, sonarStatus, conditions: body.projectStatus?.conditions ?? [] };
}

function runCommand(command, args, { cwd = root, timeout = 120_000 } = {}) {
  return new Promise((resolvePromise, rejectPromise) => {
    const isWindows = process.platform === 'win32';
    let executable = command;
    let commandArgs = args;
    let useShell = false;
    if (isWindows && command.toLowerCase() === 'omega') {
      executable = process.execPath;
      commandArgs = [join(process.env.APPDATA ?? '', 'npm', 'node_modules', '@future-agi', 'omega', 'omega-launch.cjs'), ...args];
    } else if (isWindows && command.toLowerCase() === 'npm') {
      executable = 'npm.cmd';
      useShell = true;
    }
    const child = spawn(executable, commandArgs, { cwd, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], shell: useShell });
    let output = '';
    const collect = (chunk) => { output += chunk.toString(); if (output.length > 1_000_000) output = output.slice(-1_000_000); };
    child.stdout.on('data', collect);
    child.stderr.on('data', collect);
    const timer = setTimeout(() => child.kill(), timeout);
    child.on('error', (error) => { clearTimeout(timer); rejectPromise(error); });
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      if (code === 0) resolvePromise(output);
      else {
        const error = new Error(`${command} exited ${code ?? signal}: ${output.slice(-2_000)}`);
        error.output = output;
        rejectPromise(error);
      }
    });
  });
}

function parseJsonOrEmpty(value) {
  try { return JSON.parse(value || '{}'); }
  catch { return {}; }
}

function omegaModel() {
  return process.env.OMEGA_MODEL ?? 'gpt-4o';
}

function defaultTirionPath() {
  if (process.platform !== 'win32') return 'tirion';
  return join(process.env.LOCALAPPDATA ?? '', 'Programs', 'tirion', 'tirion.exe');
}

function numberFlag(name, fallback) {
  const index = process.argv.indexOf(name);
  if (index < 0) return fallback;
  const value = Number(process.argv[index + 1]);
  if (!Number.isFinite(value)) throw new Error(`${name} must be a number`);
  return value;
}

async function appendEvent(event, path = eventsPath) {
  await appendFile(path, `${JSON.stringify({ at: new Date().toISOString(), ...event })}\n`, 'utf8');
}

export async function findEvent(type, cycleId) {
  const lines = (await readFile(eventsPath, 'utf8')).split(/\r?\n/).filter(Boolean);
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const event = JSON.parse(lines[index]);
    if (event.type === type && event.cycleId === cycleId) return event;
  }
  return null;
}

async function writeMorningReport(eventLogPath, runsDirectory) {
  const raw = (await readFile(eventLogPath, 'utf8')).trim();
  const rows = raw ? raw.split(/\r?\n/).map((line) => JSON.parse(line)) : [];
  const last = (predicate, source = rows) =>
    [...source].reverse().find((row) => predicate(row)) ?? null;
  const timestamp = (value) => {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : null;
  };
  const firstProcessStart = rows.find((row) => row.type === 'process.started');
  const lastProcessFinish = last((row) => row.type === 'process.finished');
  const startMs = timestamp(firstProcessStart?.at);
  const endMs = timestamp(lastProcessFinish?.at ?? lastProcessFinish?.finishedAt);
  const elapsedMs = startMs != null && endMs != null && endMs >= startMs ? endMs - startMs : null;
  const latestCycle =
    last((row) => row.type === 'cycle.started') ?? last((row) => row.type === 'cycle.completed');
  const cycleId = latestCycle?.cycleId;
  const inLatestCycle = (row) => !cycleId || row.cycleId === cycleId;
  const latestEvent = (type, step) =>
    last(
      (row) => row.type === type && (step == null || row.step === step) && inLatestCycle(row),
    );
  const latestSonar = latestEvent('step.completed', 'sonar');
  const latestChecks = latestEvent('step.completed', 'checks');
  const latestAudit = latestEvent('omega.audit');
  const latestOmegaReview = latestEvent('omega.review');
  const latestTirionReview = last(
    (row) =>
      (row.type === 'tirion.review' || row.type === 'tirion.review.unavailable') &&
      inLatestCycle(row),
  );
  const sonarResult = latestSonar?.result;
  const sonarGate = sonarResult?.qualityGate;
  const conditions = Array.isArray(sonarResult?.conditions) ? sonarResult.conditions : [];
  const conditionLines = conditions.length
    ? conditions.map((condition) => {
        const values = [
          condition.actualValue == null ? null : `actual: ${condition.actualValue}`,
          condition.errorThreshold == null ? null : `threshold: ${condition.errorThreshold}`,
        ]
          .filter(Boolean)
          .join(', ');
        return `- ${condition.metricKey ?? 'metric'}${condition.status ? `: ${condition.status}` : ''}${values ? ` (${values})` : ''}`;
      })
    : ['- No condition details recorded'];

  let tirionDecision = 'unavailable';
  if (latestTirionReview?.type === 'tirion.review') {
    tirionDecision = 'unparsed';
    const output = latestTirionReview.output;
    if (typeof output === 'string') {
      const candidates = [output.trim()];
      let openingFence = output.indexOf('```');
      while (openingFence !== -1) {
        const contentStart = output.indexOf('\n', openingFence + 3);
        if (contentStart === -1) break;
        const closingFence = output.indexOf('```', contentStart + 1);
        if (closingFence === -1) break;
        candidates.push(output.slice(contentStart + 1, closingFence).trim());
        openingFence = output.indexOf('```', closingFence + 3);
      }
      for (const candidate of candidates) {
        try {
          const parsed = JSON.parse(candidate);
          const decision = parsed?.recommendation ?? parsed?.decision;
          if (typeof decision === 'string' && decision.trim()) {
            tirionDecision = decision.trim();
            break;
          }
        } catch {
          // Non-JSON CLI output is expected; keep the decision explicitly unparsed.
        }
      }
    }
  }

  const outdated = latestAudit?.evidence?.outdated;
  const candidates =
    outdated && typeof outdated === 'object'
      ? Object.entries(outdated).flatMap(([name, version]) => {
          const current = version?.current ?? version?.from;
          const latest = version?.latest ?? version?.to;
          return current && latest ? [`- ${name}: ${current} -> ${latest} (proposal)`] : [];
        })
      : [];
  const failures = rows.filter((row) => row.type === 'step.failed');
  const formatDuration = (milliseconds) => {
    if (milliseconds == null) return 'unknown';
    const totalSeconds = Math.floor(milliseconds / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    return hours ? `${hours}h ${minutes}m ${seconds}s` : `${minutes}m ${seconds}s`;
  };
  const sonarLine = !latestSonar
    ? 'unavailable (no Sonar result recorded for the latest cycle)'
    : sonarResult?.status === 'unavailable'
      ? 'unavailable'
      : ['passed', 'failed', 'not-computed', 'warning'].includes(sonarGate)
        ? sonarGate
        : `unavailable (${sonarGate ?? 'unknown'})`;
  const needs = [];
  if (candidates.length) needs.push('Review the dependency proposals; no upgrades were applied automatically.');
  if (sonarLine.startsWith('failed')) needs.push('Investigate the Sonar quality gate failure and its conditions.');
  if (sonarLine.startsWith('not-computed')) needs.push('Run or verify Sonar analysis for the latest cycle.');
  if (sonarLine.startsWith('unavailable') || sonarLine === 'warning') {
    needs.push('Confirm the latest Sonar quality-gate status.');
  }
  if (failures.length) needs.push('Review the failed steps listed below.');
  if (tirionDecision === 'unavailable' || tirionDecision === 'unparsed') {
    needs.push('Review Tirion output manually; no structured decision was recorded.');
  }
  if (!needs.length) needs.push('No urgent actions detected from the recorded evidence.');

  const report = [
    '# Morning report', '',
    `Generated: ${new Date().toISOString()}`, '',
    '## Run summary',
    `- Started: ${startMs == null ? 'unknown' : new Date(startMs).toISOString()}`,
    `- Ended: ${endMs == null ? 'unknown' : new Date(endMs).toISOString()}`,
    `- Elapsed: ${formatDuration(elapsedMs)}`,
    `- Completed cycles: ${rows.filter((row) => row.type === 'cycle.completed').length}`,
    `- Recovery starts observed: ${rows.filter((row) => row.type === 'cycle.started' && row.resumed).length}`,
    `- Failed steps: ${failures.length}`,
    `- Changes applied / PRs opened: none recorded; this workflow is advisory and read-only.`,
    '',
    '## Latest cycle',
    `- Cycle: ${cycleId ?? 'unknown'}`,
    `- Omega audit: ${latestAudit?.status ?? 'unavailable'}`,
    `- Omega review: ${latestOmegaReview?.status ?? 'unavailable'}`,
    `- Tirion review: ${latestTirionReview ? `${latestTirionReview.type === 'tirion.review' ? 'completed' : 'unavailable'}; decision: ${tirionDecision}` : 'unavailable'}`,
    `- Project checks: ${latestChecks?.result?.status ?? 'unavailable'}`,
    `- SonarQube quality gate: ${sonarLine}`,
    '- Sonar conditions:',
    ...conditionLines,
    '',
    '## Outdated dependency candidates (proposals)',
    ...(candidates.length ? candidates.slice(0, 10) : ['- None recorded in the latest Omega audit evidence']),
    ...(failures.length
      ? ['', '## Recent failures', ...failures.slice(-5).map((row) => `- ${row.step} (cycle ${row.cycleId ?? 'unknown'}): ${row.message ?? 'failed'}`)]
      : []),
    '',
    '## Needs you',
    ...needs.map((item) => `- ${item}`),
    '',
    'Generated from the append-only event log; missing data is reported as unknown.', '',
  ].join('\n');
  await writeFile(join(runsDirectory, 'morning-report.md'), report, 'utf8');
}
