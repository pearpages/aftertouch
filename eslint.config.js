import js from '@eslint/js'
import tseslint from 'typescript-eslint'

/*
 * The principles that a lint rule can guard: P2 (determinism), P4 (attributes), P7 (package
 * direction), P8 (engine layers) and P10 (no classes). tests/boundaries.test.ts proves each
 * rule fires.
 *
 * In a flat config, a rule set by a later block replaces the same rule from an earlier one for
 * the files both match. So each engine folder gets its whole `no-restricted-imports` and
 * `no-restricted-syntax` composed here, rather than layered block on block.
 */

const ENGINE = 'packages/engine/src'
const TESTS = ['**/*.test.ts']

// ── P7: demo → client → engine → contract ───────────────────────────────────
const P7 = 'P7: imports flow only demo → client → engine → contract.'
const forbid = (packages, why) => ({
  group: packages.flatMap((p) => [p, `${p}/*`]),
  message: `${P7} ${why}`,
})
const ENGINE_PACKAGES = [
  forbid(['@aftertouch/client', '@aftertouch/demo'], 'The engine sits below the client.'),
]

// ── P8: inside the engine, layers import only downward ──────────────────────
const P8 =
  'P8: engine layers import only downward (math → model → systems → pipeline → facade), and systems never import each other.'
const layer = (regex, what) => ({ regex, message: `${P8} ${what}` })
const TO_MODEL = layer('(^|/)model/', 'math is below model.')
const TO_SYSTEMS = layer('(^|/)systems/', 'Only the pipeline calls systems.')
const TO_PIPELINE = layer('(^|/)pipeline/', 'Only the facade calls the pipeline.')
const TO_FACADE = layer(
  '^(\\./|(\\.\\./)+)index\\.ts$',
  'The facade is for callers outside the engine.',
)
// From systems/<name>/, `../<other>/…` is another system; `../../…` leaves the systems layer.
const TO_OTHER_SYSTEM = layer('^\\.\\./[^.]', 'Systems talk through the state and the event log.')

// ── P4: raw attributes only in model/attributes.ts ──────────────────────────
const P4 = 'P4: only model/attributes.ts reads raw attributes; use the PlayerParams it derives.'
const ATTRIBUTE_TYPES = {
  name: '@aftertouch/contract',
  importNames: ['Attributes', 'ATTRIBUTE_KEYS'],
  message: P4,
}
const ATTRIBUTE_READ = { selector: "MemberExpression[property.name='attributes']", message: P4 }

// ── P10: no classes in engine or contract ───────────────────────────────────
const P10 = 'P10: engine and contract hold plain data and free functions; no classes.'
const NO_CLASSES = [
  { selector: 'ClassDeclaration', message: P10 },
  { selector: 'ClassExpression', message: P10 },
]

// ── P11: nothing allocates in the tick path ────────────────────────────────
const P11 =
  'P11: for…of allocates an iterator until the JIT optimises it fully; in the tick path use an index loop (tests/engine-heap.test.ts).'
const NO_FOR_OF = [{ selector: 'ForOfStatement', message: P11 }]

const imports = ({ paths = [], patterns = [] }) => ['error', { paths, patterns }]

/** The engine's import and syntax rules for one folder. */
const engineFolder = (
  files,
  layerPatterns,
  { readsAttributes = false, tickPath = false } = {},
) => ({
  files,
  rules: {
    'no-restricted-imports': imports({
      paths: readsAttributes ? [] : [ATTRIBUTE_TYPES],
      patterns: [...ENGINE_PACKAGES, ...layerPatterns],
    }),
    'no-restricted-syntax': [
      'error',
      ...NO_CLASSES,
      ...(readsAttributes ? [] : [ATTRIBUTE_READ]),
      ...(tickPath ? NO_FOR_OF : []),
    ],
  },
})

// ── P2: no randomness, wall clock or inexact maths in the engine ────────────
const ADR7 =
  'ADR-0007 / P2: only exact maths in the engine (+ − × ÷, sqrt, abs, min, max, floor, ceil, round, trunc, sign, imul); trigonometry comes from math/angle.ts.'
const INEXACT_MATH = [
  'random',
  'sin',
  'cos',
  'tan',
  'asin',
  'acos',
  'atan',
  'atan2',
  'sinh',
  'cosh',
  'tanh',
  'asinh',
  'acosh',
  'atanh',
  'exp',
  'expm1',
  'log',
  'log1p',
  'log2',
  'log10',
  'pow',
  'cbrt',
  'hypot',
].map((property) => ({
  object: 'Math',
  property,
  message:
    property === 'random' ? `P2: draw from the match's seeded rng (math/rng.ts). ${ADR7}` : ADR7,
}))
const WALL_CLOCK = ['Date', 'performance'].map((name) => ({
  name,
  message: 'P2: the engine never reads the wall clock; time is the tick count in the state.',
}))

export default tseslint.config(
  { ignores: ['**/dist/**', '**/coverage/**', '**/node_modules/**'] },
  js.configs.recommended,
  tseslint.configs.recommended,

  // contract: the bottom of the graph.
  {
    files: ['packages/contract/**/*.ts'],
    rules: {
      'no-restricted-imports': imports({
        patterns: [
          forbid(
            ['@aftertouch/engine', '@aftertouch/client', '@aftertouch/demo'],
            'The contract imports nothing of ours.',
          ),
        ],
      }),
      'no-restricted-syntax': ['error', ...NO_CLASSES],
    },
  },

  // engine, folder by folder (P4, P7, P8, P10, P11).
  engineFolder([`${ENGINE}/*.ts`], []),
  engineFolder([`${ENGINE}/math/**/*.ts`], [TO_MODEL, TO_SYSTEMS, TO_PIPELINE, TO_FACADE]),
  engineFolder([`${ENGINE}/model/**/*.ts`], [TO_SYSTEMS, TO_PIPELINE, TO_FACADE]),
  engineFolder([`${ENGINE}/model/attributes.ts`], [TO_SYSTEMS, TO_PIPELINE, TO_FACADE], {
    readsAttributes: true,
  }),
  // The tick path (P11): what `step` runs every tick.
  engineFolder(
    [`${ENGINE}/model/kickoff.ts`, `${ENGINE}/model/nearest.ts`, `${ENGINE}/model/restart.ts`],
    [TO_SYSTEMS, TO_PIPELINE, TO_FACADE],
    {
      tickPath: true,
    },
  ),
  engineFolder([`${ENGINE}/systems/**/*.ts`], [TO_PIPELINE, TO_FACADE, TO_OTHER_SYSTEM], {
    tickPath: true,
  }),
  engineFolder([`${ENGINE}/pipeline/**/*.ts`], [TO_FACADE], { tickPath: true }),
  // The drills (#84, #123) sit beside the facade: they place a match, and never run a system.
  engineFolder([`${ENGINE}/training/**/*.ts`], [TO_SYSTEMS, TO_FACADE]),

  // engine determinism (P2); tests may compare against Math.sin and read attributes.
  {
    files: [`${ENGINE}/**/*.ts`],
    ignores: TESTS,
    rules: {
      'no-restricted-properties': ['error', ...INEXACT_MATH],
      'no-restricted-globals': ['error', ...WALL_CLOCK],
    },
  },
  {
    files: [`${ENGINE}/**/*.test.ts`],
    rules: { 'no-restricted-syntax': ['error', ...NO_CLASSES] },
  },

  // client: above the engine, through its facade only.
  {
    files: ['packages/client/**/*.ts'],
    rules: {
      'no-restricted-imports': imports({
        patterns: [
          forbid(['@aftertouch/demo'], 'The demo mounts the client, not the other way.'),
          {
            group: ['@aftertouch/engine/*'],
            message: `${P7} Use the engine's facade, '@aftertouch/engine'.`,
          },
        ],
      }),
    },
  },
  // demo: on top, through the client only, the way Futbol Manager uses it.
  {
    files: ['packages/demo/**/*.ts'],
    rules: {
      'no-restricted-imports': imports({
        patterns: [
          forbid(
            ['@aftertouch/engine'],
            'The demo plays through the client, as Futbol Manager does.',
          ),
        ],
      }),
    },
  },
  // The client's drill runner (#85, ADR-0024) is the one door to the engine's drills.
  {
    files: ['packages/client/src/training.ts', 'packages/client/src/training.test.ts'],
    rules: {
      'no-restricted-imports': imports({
        patterns: [
          forbid(['@aftertouch/demo'], 'The demo mounts the client, not the other way.'),
          {
            group: ['@aftertouch/engine/*', '!@aftertouch/engine/training'],
            message: `${P7} Use the engine's facade, '@aftertouch/engine', or its drills, '@aftertouch/engine/training'.`,
          },
        ],
      }),
    },
  },
)
