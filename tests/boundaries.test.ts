import { fileURLToPath } from 'node:url'
import { ESLint } from 'eslint'
import { beforeAll, describe, expect, it } from 'vitest'

/**
 * The lint rules that guard P2, P4, P7, P8, P10 and P11 really fire. A rule that silently stops
 * matching after a config change is worse than none: the principle looks guarded while it
 * isn't. So each rule is tested against a planted violation, and against code it must allow.
 */

const repoRoot = fileURLToPath(new URL('..', import.meta.url))
let eslint: ESLint

beforeAll(() => {
  eslint = new ESLint({ cwd: repoRoot })
})

/** Lints `code` as if it lived at `filePath`, so the config's `files` globs apply. */
async function lintAs(filePath: string, code: string): Promise<string> {
  const [result] = await eslint.lintText(code, { filePath, warnIgnored: false })
  return (result?.messages ?? []).map((m) => `${m.ruleId ?? 'parse'}: ${m.message}`).join('\n')
}

const ENGINE = 'packages/engine/src'

describe('P2: the engine is deterministic', () => {
  it.each([
    ['Math.random', 'export const x = Math.random()'],
    ['Math.sin', 'export const x = Math.sin(1)'],
    ['Math.atan2', 'export const x = Math.atan2(1, 2)'],
    ['Math.pow', 'export const x = Math.pow(2, 3)'],
    ['Math.exp', 'export const x = Math.exp(1)'],
    ['Math.hypot', 'export const x = Math.hypot(3, 4)'],
  ])('rejects %s', async (_name, code) => {
    expect(await lintAs(`${ENGINE}/systems/physics/probe.ts`, code)).toMatch(
      /no-restricted-properties.*ADR-0007/,
    )
  })

  it.each([
    ['Date.now()', 'export const x = Date.now()'],
    ['new Date()', 'export const x = new Date()'],
    ['performance.now()', 'export const x = performance.now()'],
  ])('rejects wall-clock time: %s', async (_name, code) => {
    expect(await lintAs(`${ENGINE}/model/probe.ts`, code)).toMatch(/no-restricted-globals.*P2/)
  })

  it('allows the exact helpers: sqrt, abs, min, max, floor, round, sign, imul', async () => {
    const code =
      'export const x = Math.sqrt(4) + Math.abs(-1) + Math.min(1, 2) + Math.max(1, 2) + ' +
      'Math.floor(1.5) + Math.round(1.5) + Math.sign(-2) + Math.imul(3, 4)'
    expect(await lintAs(`${ENGINE}/math/probe.ts`, code)).toBe('')
  })

  it('lets engine tests compare against Math.sin', async () => {
    expect(await lintAs(`${ENGINE}/math/probe.test.ts`, 'export const x = Math.sin(1)')).toBe('')
  })

  it('does not apply to the client, which may use the wall clock', async () => {
    expect(await lintAs('packages/client/src/probe.ts', 'export const x = performance.now()')).toBe(
      '',
    )
  })
})

describe('P7: packages import only demo → client → engine → contract', () => {
  it.each([
    ['contract', 'packages/contract/src/probe.ts', '@aftertouch/engine'],
    ['contract', 'packages/contract/src/probe.ts', '@aftertouch/client'],
    ['engine', `${ENGINE}/model/probe.ts`, '@aftertouch/client'],
    ['engine', `${ENGINE}/model/probe.ts`, '@aftertouch/demo'],
    ['client', 'packages/client/src/probe.ts', '@aftertouch/demo'],
    ['client', 'packages/client/src/probe.ts', '@aftertouch/engine/src/model/state.ts'],
    ['client', 'packages/client/src/probe.ts', '@aftertouch/engine/testing'],
    ['client', 'packages/client/src/probe.ts', '@aftertouch/engine/training'],
    ['client/testing', 'packages/client/src/testing.ts', '@aftertouch/engine/testing'],
    ['client/training', 'packages/client/src/training.ts', '@aftertouch/engine/src/model/state.ts'],
    ['client/training', 'packages/client/src/training.ts', '@aftertouch/engine/testing'],
    ['demo', 'packages/demo/src/probe.ts', '@aftertouch/engine'],
    ['demo', 'packages/demo/src/probe.ts', '@aftertouch/engine/testing'],
    ['demo', 'packages/demo/src/probe.ts', '@aftertouch/engine/training'],
  ])('rejects %s importing %s', async (_pkg, filePath, target) => {
    expect(await lintAs(filePath, `import x from '${target}'\nexport default x\n`)).toMatch(
      /no-restricted-imports.*P7/,
    )
  })

  it.each([
    ['engine', `${ENGINE}/model/probe.ts`, '@aftertouch/contract'],
    ['client', 'packages/client/src/probe.ts', '@aftertouch/engine'],
    ['client', 'packages/client/src/probe.ts', '@aftertouch/contract'],
    ['demo', 'packages/demo/src/probe.ts', '@aftertouch/client'],
    ['client/training', 'packages/client/src/training.ts', '@aftertouch/engine/training'],
    ['demo', 'packages/demo/src/probe.ts', '@aftertouch/client/training'],
  ])('allows %s importing %s', async (_pkg, filePath, target) => {
    expect(await lintAs(filePath, `import x from '${target}'\nexport default x\n`)).toBe('')
  })
})

describe('P8: engine layers import only downward, and systems never import each other', () => {
  it.each([
    ['math', 'math/probe.ts', '../model/pitch.ts'],
    ['math', 'math/probe.ts', '../systems/physics/players.ts'],
    ['model', 'model/probe.ts', '../systems/physics/players.ts'],
    ['model', 'model/probe.ts', '../pipeline/step.ts'],
    ['a system', 'systems/physics/probe.ts', '../referee/judge.ts'],
    ['a system', 'systems/physics/probe.ts', '../../pipeline/step.ts'],
    ['a system', 'systems/physics/probe.ts', '../../index.ts'],
    ['the pipeline', 'pipeline/probe.ts', '../index.ts'],
  ])('rejects %s importing %s', async (_layer, file, target) => {
    expect(
      await lintAs(`${ENGINE}/${file}`, `import x from '${target}'\nexport default x\n`),
    ).toMatch(/no-restricted-imports.*P8/)
  })

  it.each([
    ['a system', 'systems/physics/probe.ts', '../../model/state.ts'],
    ['a system', 'systems/physics/probe.ts', '../../math/angle.ts'],
    ['a system', 'systems/physics/probe.ts', './tuning.ts'],
    ['the pipeline', 'pipeline/probe.ts', '../systems/physics/players.ts'],
    ['model', 'model/probe.ts', '../math/rng.ts'],
  ])('allows %s importing %s', async (_layer, file, target) => {
    expect(await lintAs(`${ENGINE}/${file}`, `import x from '${target}'\nexport default x\n`)).toBe(
      '',
    )
  })
})

describe('P4: only model/attributes.ts reads raw attributes', () => {
  it('rejects reading .attributes anywhere else in the engine', async () => {
    const code = 'export const pace = (p: { attributes: { pace: number } }) => p.attributes.pace'
    expect(await lintAs(`${ENGINE}/systems/physics/probe.ts`, code)).toMatch(
      /no-restricted-syntax.*P4/,
    )
  })

  it('rejects importing the Attributes type anywhere else in the engine', async () => {
    const code =
      "import type { Attributes } from '@aftertouch/contract'\nexport type A = Attributes\n"
    expect(await lintAs(`${ENGINE}/model/probe.ts`, code)).toMatch(/no-restricted-imports.*P4/)
  })

  it('allows model/attributes.ts itself', async () => {
    const code =
      "import type { Attributes } from '@aftertouch/contract'\n" +
      'export const pace = (p: { attributes: Attributes }) => p.attributes.pace\n'
    expect(await lintAs(`${ENGINE}/model/attributes.ts`, code)).toBe('')
  })
})

describe('P10: engine and contract hold no classes', () => {
  it.each([
    ['engine', `${ENGINE}/model/probe.ts`],
    ['contract', 'packages/contract/src/probe.ts'],
  ])('rejects a class in %s', async (_pkg, filePath) => {
    expect(await lintAs(filePath, 'export class Probe {}')).toMatch(/no-restricted-syntax.*P10/)
    expect(await lintAs(filePath, 'export const Probe = class {}')).toMatch(
      /no-restricted-syntax.*P10/,
    )
  })

  it('allows a class in the client', async () => {
    expect(await lintAs('packages/client/src/probe.ts', 'export class Probe {}')).toBe('')
  })
})

describe('P11: no for…of in the tick path', () => {
  const sum =
    'export const sum = (xs: number[]) => {\n  let n = 0\n  for (const x of xs) n += x\n  return n\n}'

  it.each([
    `${ENGINE}/systems/physics/probe.ts`,
    `${ENGINE}/pipeline/probe.ts`,
    `${ENGINE}/model/kickoff.ts`,
  ])('rejects for…of in %s', async (filePath) => {
    expect(await lintAs(filePath, sum)).toMatch(/no-restricted-syntax.*P11/)
  })

  it('allows for…of off the tick path and in tests', async () => {
    expect(await lintAs(`${ENGINE}/model/probe.ts`, sum)).toBe('')
    expect(await lintAs(`${ENGINE}/systems/physics/probe.test.ts`, sum)).toBe('')
  })
})
