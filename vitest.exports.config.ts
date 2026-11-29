import { defineConfig } from 'vitest/config'

export default defineConfig({ test: { environment: 'node', include: ['scripts/export-check/write.test.ts'] } })
