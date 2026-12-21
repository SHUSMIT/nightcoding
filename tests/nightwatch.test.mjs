import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  calculateWaitMs,
  executeStep,
  findEvent,
  main,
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

async function generateMorningReport(t, recordedEvents) {
  const rootDir = await mkdtemp(join(tmpdir(), 'nightwatch-report-test-'))
  t.after(() => rm(rootDir, { recursive: true, force: true }))
  const runsDirectory = join(rootDir, 'runs')
  await mkdir(runsDirectory, { recursive: true })
  await writeFile(
    join(runsDirectory, 'events.jsonl'),
    `${recordedEvents.map((event) => JSON.stringify(event)).join('\n')}\n`,
    'utf8',
  )

  let nowCalls = 0
  await main({
    durationHours: 0.00001,
    intervalMinutes: 1,
    rootDir,
    runsDirectory,
    now: () => (nowCalls++ === 0 ? 0 : 100),
    sleep: async () => {},
    execute: async () => ({ status: 'passed' }),
  })

  return readFile(join(runsDirectory, 'morning-report.md'), 'utf8')
}

test('Night Watch caps waits at the remaining deadline', () => {
  assert.equal(calculateWaitMs(60, 10_000, 1_000), 9_000)
  assert.equal(calculateWaitMs(60, 100_000, 1_000), 99_000)
  assert.equal(calculateWaitMs(60, 1_000, 1_000), 0)
})

test('Night Watch rejects invalid run durations', async () => {
  await assert.rejects(
    runNightWatch({ durationHours: 0, intervalMinutes: 1 }),
    /must be positive numbers/,
  )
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
  await main({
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

  currentTime = 0
  const nextExecuted = []
  await runNightWatch({
    durationHours,
    intervalMinutes: 1,
    rootDir,
    runsDirectory: join(rootDir, 'runs'),
    now: () => currentTime,
    sleep: async (waitMs) => {
      currentTime += waitMs
    },
    execute: async (step) => {
      nextExecuted.push(step)
      return { status: 'passed' }
    },
  })
  assert.deepEqual(nextExecuted, ['audit', 'review', 'checks', 'sonar'])
  const nextState = await loadState(rootDir)
  assert.equal(nextState.checkpoint.cycleNumber, 6)
  const allEvents = (await readFile(join(rootDir, 'runs', 'events.jsonl'), 'utf8'))
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => JSON.parse(line))
  assert.ok(
    allEvents.some(
      (event) => event.type === 'cycle.started' && !event.resumed && event.cycleNumber === 5,
    ),
  )
})

test('Night Watch records fresh audit and review substeps', async (t) => {
  const rootDir = await mkdtemp(join(tmpdir(), 'nightwatch-test-'))
  t.after(() => rm(rootDir, { recursive: true, force: true }))
  const cycleId = 'fresh-cycle'
  const evidence = {
    packages: [{ name: 'example', declared: '1.0.0', kind: 'dependency' }],
    outdatedStatus: 'available',
  }
  const savedEvents = []
  const omegaRuns = []
  const services = {
    rootDir,
    dependencyEvidence: async () => evidence,
    safeOmegaRun: async (input) => {
      omegaRuns.push(input)
      return { status: 'completed', output: 'review output' }
    },
    findEvent: async () => null,
    appendEvent: async (event) => savedEvents.push(event),
    runCommand: async () => 'Tirion review output',
  }

  const audit = await executeStep('audit', cycleId, 7, services)
  await markStepComplete(rootDir, cycleId, 'audit', audit)
  const review = await executeStep('review', cycleId, 7, services)

  assert.equal(audit.status, 'completed')
  assert.equal(audit.packageCount, 1)
  assert.equal(review.status, 'reviewed')
  assert.equal(review.omegaStatus, 'completed')
  assert.equal(review.tirionStatus, 'completed')
  assert.equal(omegaRuns.length, 2)
  assert.deepEqual(
    savedEvents.map((event) => event.type),
    ['omega.audit', 'omega.review', 'tirion.review'],
  )
  const { ledger } = await loadState(rootDir)
  assert.equal(ledger.completed[`${cycleId}:review.omega`].result.status, 'completed')
  assert.equal(ledger.completed[`${cycleId}:review.tirion`].result.status, 'completed')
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
  assert.equal(await findEvent('missing.event', review.cycleId), null)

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
  globalThis.fetch = async () => ({ ok: true, json: async () => ({}) })
  assert.deepEqual(await readSonarGate(), {
    status: 'checked',
    qualityGate: 'not-computed',
    sonarStatus: 'NONE',
    conditions: [],
  })
  globalThis.fetch = async () => ({ ok: false, status: 503 })
  assert.deepEqual(await readSonarGate(), {
    status: 'unavailable',
    qualityGate: 'unknown',
    httpStatus: 503,
  })
})

test('Morning report includes the latest cycle evidence and labels dependency updates as proposals', async (t) => {
  const startedAt = new Date(Date.now() - 60_000).toISOString()
  const report = await generateMorningReport(t, [
    { type: 'process.started', at: startedAt },
    { type: 'cycle.started', at: startedAt, cycleId: 'cycle-1', resumed: false },
    {
      type: 'omega.audit',
      cycleId: 'cycle-1',
      status: 'completed',
      evidence: { outdated: { example: { current: '1.0.0', latest: '2.0.0' } } },
    },
    { type: 'omega.review', cycleId: 'cycle-1', status: 'completed' },
    {
      type: 'tirion.review',
      cycleId: 'cycle-1',
      output: `Tirion result:\n\`\`\`json\n${JSON.stringify({ recommendation: 'update' })}\n\`\`\``,
    },
    {
      type: 'step.completed',
      cycleId: 'cycle-1',
      step: 'checks',
      result: { status: 'passed' },
    },
    {
      type: 'step.completed',
      cycleId: 'cycle-1',
      step: 'sonar',
      result: {
        status: 'checked',
        qualityGate: 'passed',
        conditions: [
          { metricKey: 'new_coverage', status: 'OK', actualValue: '91.3', errorThreshold: '80' },
        ],
      },
    },
    { type: 'cycle.completed', at: startedAt, cycleId: 'cycle-1' },
  ])

  assert.match(report, /- Cycle: cycle-1/)
  assert.match(report, /- Omega audit: completed/)
  assert.match(report, /- Omega review: completed/)
  assert.match(report, /- Tirion review: completed; decision: update/)
  assert.match(report, /- Project checks: passed/)
  assert.match(report, /- SonarQube quality gate: passed/)
  assert.match(report, /new_coverage: OK \(actual: 91\.3, threshold: 80\)/)
  assert.match(report, /example: 1\.0\.0 -> 2\.0\.0 \(proposal\)/)
  assert.match(report, /none recorded; this workflow is advisory and read-only/)
})

test('Morning report reports not-computed Sonar for the latest cycle instead of an older pass', async (t) => {
  const report = await generateMorningReport(t, [
    { type: 'cycle.started', cycleId: 'cycle-1' },
    {
      type: 'step.completed',
      cycleId: 'cycle-1',
      step: 'sonar',
      result: { status: 'checked', qualityGate: 'passed' },
    },
    { type: 'cycle.completed', cycleId: 'cycle-1' },
    { type: 'cycle.started', cycleId: 'cycle-2' },
    {
      type: 'step.completed',
      cycleId: 'cycle-2',
      step: 'sonar',
      result: { status: 'checked', qualityGate: 'not-computed', sonarStatus: 'NONE' },
    },
    { type: 'cycle.completed', cycleId: 'cycle-2' },
  ])

  assert.match(report, /- Cycle: cycle-2/)
  assert.match(report, /- SonarQube quality gate: not-computed/)
  assert.doesNotMatch(report, /SonarQube quality gate: passed/)
})

test('Morning report does not reuse an older Sonar result when the latest cycle has none', async (t) => {
  const report = await generateMorningReport(t, [
    { type: 'cycle.started', cycleId: 'cycle-1' },
    {
      type: 'step.completed',
      cycleId: 'cycle-1',
      step: 'sonar',
      result: { status: 'checked', qualityGate: 'passed' },
    },
    { type: 'cycle.completed', cycleId: 'cycle-1' },
    { type: 'cycle.started', cycleId: 'cycle-2' },
    { type: 'cycle.completed', cycleId: 'cycle-2' },
  ])

  assert.match(
    report,
    /- SonarQube quality gate: unavailable \(no Sonar result recorded for the latest cycle\)/,
  )
})

test('Morning report shows failed steps and does not infer a Tirion decision from malformed output', async (t) => {
  const report = await generateMorningReport(t, [
    { type: 'cycle.started', cycleId: 'cycle-1' },
    { type: 'tirion.review', cycleId: 'cycle-1', output: 'recommendation: update {broken json' },
    { type: 'step.failed', cycleId: 'cycle-1', step: 'checks', message: 'typecheck failed' },
    { type: 'cycle.completed', cycleId: 'cycle-1' },
  ])

  assert.match(report, /- Tirion review: completed; decision: unparsed/)
  assert.match(report, /checks \(cycle cycle-1\): typecheck failed/)
  assert.match(report, /Review the failed steps listed below/)
})
