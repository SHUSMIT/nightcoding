import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

const checkpointPath = (root) => join(root, '.nightwatch', 'checkpoint.json');
const ledgerPath = (root) => join(root, '.nightwatch', 'ledger.json');

async function atomicJson(path, value) {
  await mkdir(dirname(path), { recursive: true });
  const temporary = `${path}.tmp`;
  await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, { flag: 'w' });
  await rename(temporary, path);
}

async function readJson(path, fallback) {
  try { return JSON.parse(await readFile(path, 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return fallback; throw error; }
}

export async function loadState(root) {
  return {
    checkpoint: await readJson(checkpointPath(root), null),
    ledger: await readJson(ledgerPath(root), { completed: {}, cycles: {} }),
  };
}

export async function saveCheckpoint(root, checkpoint) {
  await atomicJson(checkpointPath(root), checkpoint);
}

export async function markStepComplete(root, cycleId, step, result) {
  const ledger = await readJson(ledgerPath(root), { completed: {}, cycles: {} });
  ledger.completed[`${cycleId}:${step}`] = { at: new Date().toISOString(), result };
  ledger.cycles[cycleId] ??= { startedAt: new Date().toISOString(), completedSteps: [] };
  if (!ledger.cycles[cycleId].completedSteps.includes(step)) ledger.cycles[cycleId].completedSteps.push(step);
  await atomicJson(ledgerPath(root), ledger);
}

export async function hasStepCompleted(root, cycleId, step) {
  const ledger = await readJson(ledgerPath(root), { completed: {}, cycles: {} });
  return Object.hasOwn(ledger.completed, `${cycleId}:${step}`);
}

export function checkpointSaver(root) {
  return async (event) => {
    if (event.kind === 'workflow.checkpointed') {
      await saveCheckpoint(root, { workflowRunId: event.workflowRunId, checkpoint: event.checkpoint });
    }
  };
}

export async function resumeWorkflow({ root, workflow, runner, input }) {
  const saved = (await loadState(root)).checkpoint;
  if (!saved?.checkpoint) return runner.run(workflow, { input });
  return runner.resume(workflow, { input: saved.checkpoint.state.input ?? input }, { checkpoint: saved.checkpoint });
}
