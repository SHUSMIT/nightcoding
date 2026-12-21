import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  calculateWaitMs,
  executeStep,
  findEvent,
  readSonarGate,
  runNightWatch,
} from '../src/nightwatch.mjs'
import { loadState, markStepComplete, saveCheckpoint } from '../src/workflow.mjs'

const eventsPath = new URL('../runs/events.jsonl', import.meta.url)

async function events() {
  return (await readFile(eventsPath, 'utf8'))
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => JSON.parse(line))
}

test('Night Watch caps waits at the remaining deadline', () => {
  assert.equal(calculateWaitMs(60, 10_000, 1_000), 9_000)
  assert.equal(calculateWaitMs(60, 100_000, 1_000), 99_000)
  assert.equal(calculateWaitMs(60, 1_000, 1_000), 0)
})

test('Night Watch resumes its checkpoint and skips completed steps', async (t) => {
  const rootDir = await mkdtemp(join(tmpdir(), 'nightwatch-test-'))
  t.after(() => rm(rootDir, { recursive: true, force: true }))
  const cycleId = 'resumed-cycle'
  const durationHours = 0.001
  const remainingMs = durationHours * 60 * 60 * 1000
  await saveCheckpoint(rootDir, { activeCycleId: cycleId, cycleNumber: 4, nextStep: 'review' })
  await markStepComplete(rootDir, cycleId, 'audit', { status: 'completed' })

  const executed = []
  const waits = []
  let currentTime = 0
  await runNightWatch({
    durationHours,
    intervalMinutes: 1,
    rootDir,
    runsDirectory: join(rootDir, 'runs'),
    now: () => currentTime,
    sleep: async (waitMs) => {
      waits.push(waitMs)
      currentTime += waitMs
    },
    execute: async (step, resumedCycleId) => {
      assert.equal(resumedCycleId, cycleId)
      executed.push(step)
      if (step === 'checks') throw new Error('expected test failure')
      return { status: 'passed' }
    },
  })

  assert.deepEqual(executed, ['review', 'checks', 'sonar'])
  assert.deepEqual(waits, [remainingMs])
  const { checkpoint, ledger } = await loadState(rootDir)
  assert.equal(checkpoint.activeCycleId, null)
  assert.equal(checkpoint.cycleNumber, 5)
  assert.equal(ledger.completed[`${cycleId}:checks`].result.status, 'failed')
  const runEvents = (await readFile(join(rootDir, 'runs', 'events.jsonl'), 'utf8'))
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => JSON.parse(line))
  assert.ok(runEvents.some((event) => event.type === 'cycle.started' && event.resumed))
  assert.ok(
    runEvents.some((event) => event.type === 'step.skipped.completed' && event.step === 'audit'),
  )
  assert.ok(runEvents.some((event) => event.type === 'step.failed' && event.step === 'checks'))
  assert.ok(
    runEvents.some((event) => event.type === 'cycle.waiting' && event.waitMs === remainingMs),
  )
  assert.ok(runEvents.some((event) => event.type === 'process.finished'))
})

test('Night Watch recovers saved Omega and Tirion substeps after restart', async () => {
  const rows = await events()
  const review = [...rows]
    .reverse()
    .find(
      (event) =>
        event.type === 'omega.review' &&
        rows.some(
          (candidate) => candidate.type === 'tirion.review' && candidate.cycleId === event.cycleId,
        ),
    )
  assert.ok(review, 'run log contains an Omega and Tirion review pair')

  const savedAudit = await findEvent('omega.audit', review.cycleId)
  assert.ok(savedAudit)
  const auditResult = await executeStep('audit', review.cycleId)
  assert.equal(auditResult.status, savedAudit.status)
  assert.equal(auditResult.packageCount, savedAudit.evidence.packages.length)
  assert.equal(auditResult.outdatedStatus, savedAudit.evidence.outdatedStatus)

  const reviewResult = await executeStep('review', review.cycleId)
  assert.equal(reviewResult.status, 'reviewed')
  assert.equal(reviewResult.omegaStatus, review.status)
  assert.equal(reviewResult.tirionStatus, 'completed')
})

test('Sonar gate statuses are mapped to run-log labels', async (t) => {
  const originalFetch = globalThis.fetch
  const originalToken = process.env.SONAR_TOKEN
  delete process.env.SONAR_TOKEN
  t.after(() => {
    globalThis.fetch = originalFetch
    if (originalToken === undefined) delete process.env.SONAR_TOKEN
    else process.env.SONAR_TOKEN = originalToken
  })

  globalThis.fetch = async () => ({
    ok: true,
    json: async () => ({
      projectStatus: { status: 'ERROR', conditions: [{ metricKey: 'new_coverage' }] },
    }),
  })
  assert.deepEqual(await readSonarGate(), {
    status: 'checked',
    qualityGate: 'failed',
    sonarStatus: 'ERROR',
    conditions: [{ metricKey: 'new_coverage' }],
  })
  globalThis.fetch = async () => ({
    ok: true,
    json: async () => ({ projectStatus: { status: 'NONE' } }),
  })
  assert.equal((await readSonarGate()).qualityGate, 'not-computed')
  globalThis.fetch = async () => ({ ok: false, status: 503 })
  assert.deepEqual(await readSonarGate(), {
    status: 'unavailable',
    qualityGate: 'unknown',
    httpStatus: 503,
  })
})
