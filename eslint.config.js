import js from '@eslint/js'
import tseslint from 'typescript-eslint'

// The boundary and determinism rules (P2, P4, P7, P8, P10) come with issue #2.
export default tseslint.config(
  { ignores: ['**/dist/**', '**/coverage/**', '**/node_modules/**'] },
  js.configs.recommended,
  tseslint.configs.recommended,
)
