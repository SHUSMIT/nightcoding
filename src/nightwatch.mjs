import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hasStepCompleted, loadState, markStepComplete, saveCheckpoint } from './workflow.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const eventsPath = join(root, 'runs', 'events.jsonl');
const hoursArg = process.argv.indexOf('--duration-hours');
const intervalArg = process.argv.indexOf('--interval-minutes');
const durationHours = hoursArg >= 0 ? Number(process.argv[hoursArg + 1]) : 1;
const intervalMinutes = intervalArg >= 0 ? Number(process.argv[intervalArg + 1]) : 30;

if (!Number.isFinite(durationHours) || durationHours <= 0 || !Number.isFinite(intervalMinutes) || intervalMinutes <= 0) {
  throw new Error('duration and interval must be positive numbers');
}

await mkdir(join(root, 'runs'), { recursive: true });
await appendEvent({ type: 'process.started', durationHours, intervalMinutes, pid: process.pid });

const deadline = Date.now() + durationHours * 60 * 60 * 1000;
let cycleNumber = 0;
while (Date.now() < deadline) {
  const state = await loadState(root);
  const cycleId = state.checkpoint?.activeCycleId ?? `${new Date().toISOString().replaceAll(':', '-')}-${randomUUID().slice(0, 8)}`;
  const remaining = deadline - Date.now();
  await saveCheckpoint(root, { activeCycleId: cycleId, cycleNumber, nextStep: 'audit', updatedAt: new Date().toISOString() });
  await appendEvent({ type: 'cycle.started', cycleId, resumed: Boolean(state.checkpoint), cycleNumber });

  for (const step of ['audit', 'review', 'checks', 'sonar']) {
    if (await hasStepCompleted(root, cycleId, step)) {
      await appendEvent({ type: 'step.skipped.completed', cycleId, step });
      continue;
    }
    await saveCheckpoint(root, { activeCycleId: cycleId, cycleNumber, nextStep: step, updatedAt: new Date().toISOString() });
    await appendEvent({ type: 'step.started', cycleId, step });
    const result = await executeStep(step, cycleId);
    await markStepComplete(root, cycleId, step, result);
    await appendEvent({ type: 'step.completed', cycleId, step, result });
  }

  await saveCheckpoint(root, { activeCycleId: null, cycleNumber: cycleNumber + 1, nextStep: null, updatedAt: new Date().toISOString() });
  await appendEvent({ type: 'cycle.completed', cycleId });
  cycleNumber += 1;
  if (Date.now() + intervalMinutes * 60_000 >= deadline) break;
  const wait = Math.min(intervalMinutes * 60_000, deadline - Date.now());
  await appendEvent({ type: 'cycle.waiting', cycleId, waitMs: wait });
  await new Promise((resolveWait) => setTimeout(resolveWait, wait));
}
await appendEvent({ type: 'process.finished', finishedAt: new Date().toISOString() });
await writeMorningReport();

async function executeStep(step, cycleId) {
  if (step === 'audit') {
    const manifest = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
    const lockExists = await readFile(join(root, 'package-lock.json'), 'utf8').then(() => true, () => false);
    const summary = { packageCount: Object.keys(manifest.dependencies ?? {}).length + Object.keys(manifest.devDependencies ?? {}).length, lockExists };
    const model = process.env.OMEGA_MODEL;
    if (model) {
      const output = await runCommand('omega', ['agents', 'run', 'Inspect package.json and package-lock.json. Identify only safe direct dependency updates. Do not modify files. Return findings and risk rationale.', '--model', model, '--workspace', root, '--session', `cycle_${cycleId.replace(/[^A-Za-z0-9_-]/g, '_')}`, '--approval', 'deny', '--json'], { cwd: root, timeout: 600_000 });
      await appendEvent({ type: 'omega.audit', cycleId, model, output: output.slice(-10000) });
      summary.omega = 'completed';
    } else {
      summary.omega = 'not-configured';
    }
    return summary;
  }
  if (step === 'review') {
    const tirion = process.env.TIRION_PATH ?? 'tirion';
    const prompt = `Review the dependencies in package.json and package-lock.json for safe updates. Do not edit files. Return JSON with keys: findings (array of {name,current,target,reason,risk}), recommendation (one of update, no-change, needs-human), and rationale. Cycle ${cycleId}.`;
    try {
      const output = await runCommand(tirion, ['--prompt', prompt, '--timeout', '300'], { timeout: 310_000 });
      await appendEvent({ type: 'tirion.review', cycleId, output: output.slice(-8000) });
      return { provider: 'tirion', status: 'completed', outputFile: 'runs/events.jsonl' };
    } catch (error) {
      await appendEvent({ type: 'tirion.review.unavailable', cycleId, message: error.message });
      return { provider: 'tirion', status: 'unavailable', reason: error.message };
    }
  }
  if (step === 'checks') {
    const output = await runCommand(process.execPath, ['--check', 'src/nightwatch.mjs'], { cwd: root, timeout: 30_000 });
    return { status: 'passed', command: 'node --check src/nightwatch.mjs', output: output.slice(-1000) };
  }
  if (step === 'sonar') {
    if (!process.env.SONAR_TOKEN || !process.env.SONAR_PROJECT_KEY || !process.env.SONAR_ORGANIZATION) {
      return { status: 'not-configured', qualityGate: 'unknown' };
    }
    try {
      await runCommand('npx', ['--yes', 'sonar-scanner', '-Dsonar.projectKey=' + process.env.SONAR_PROJECT_KEY, '-Dsonar.organization=' + process.env.SONAR_ORGANIZATION], { cwd: root, timeout: 300_000 });
      return { status: 'scanner-submitted', qualityGate: 'check-sonarcloud-before-claiming-pass' };
    } catch (error) {
      return { status: 'failed', qualityGate: 'failed-or-unavailable', message: error.message };
    }
  }
  throw new Error(`unknown workflow step: ${step}`);
}

function runCommand(command, args, { cwd = root, timeout = 120_000 } = {}) {
  return new Promise((resolvePromise, rejectPromise) => {
    const resolvedCommand = process.platform === 'win32' && ['npm', 'tirion', 'omega'].includes(command.toLowerCase()) ? `${command}.cmd` : command;
    const child = spawn(resolvedCommand, args, { cwd, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], shell: process.platform === 'win32' });
    let output = '';
    const collect = (chunk) => { output += chunk.toString(); if (output.length > 1_000_000) output = output.slice(-1_000_000); };
    child.stdout.on('data', collect);
    child.stderr.on('data', collect);
    const timer = setTimeout(() => child.kill(), timeout);
    child.on('error', (error) => { clearTimeout(timer); rejectPromise(error); });
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      if (code === 0) resolvePromise(output);
      else rejectPromise(new Error(`${command} exited ${code ?? signal}: ${output.slice(-2000)}`));
    });
  });
}

async function appendEvent(event) {
  await appendFile(eventsPath, `${JSON.stringify({ at: new Date().toISOString(), ...event })}\n`, 'utf8');
}

async function writeMorningReport() {
  const rows = (await readFile(eventsPath, 'utf8')).trim().split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line));
  const completed = rows.filter((row) => row.type === 'cycle.completed').length;
  const resumes = rows.filter((row) => row.type === 'cycle.started' && row.resumed).length;
  const failed = rows.filter((row) => row.type === 'step.completed' && row.result?.status === 'failed').length;
  const report = [`# Morning report`, ``, `Generated: ${new Date().toISOString()}`, ``, `- Completed cycles: ${completed}`, `- Recovery starts observed: ${resumes}`, `- Failed steps: ${failed}`, `- Sonar quality gate: see the latest step.completed event; missing credentials are reported as unknown.`, `- Tirion reviews: ${rows.filter((row) => row.type === 'tirion.review').length}`, `- Tirion unavailable events: ${rows.filter((row) => row.type === 'tirion.review.unavailable').length}`, ``, `This report is generated from the append-only event log; it does not infer success from missing data.`, ``].join('\n');
  await writeFile(join(root, 'runs', 'morning-report.md'), report, 'utf8');
}
