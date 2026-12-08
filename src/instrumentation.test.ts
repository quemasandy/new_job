import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

describe('register', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.stubEnv('NEXT_RUNTIME', 'nodejs')
    vi.stubEnv('NEXT_PHASE', 'phase-production-server')
  })
  afterEach(() => {
    vi.doUnmock('./instrumentation-node')
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('logs and lets the server start when the backup scheduler throws', async () => {
    const boom = new Error('carpeta de respaldos inaccesible')
    vi.doMock('./instrumentation-node', () => ({ startBackupSchedule: () => { throw boom } }))
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { register } = await import('./instrumentation')
    await expect(register()).resolves.toBeUndefined()
    expect(error).toHaveBeenCalledWith('No se pudo iniciar el respaldo automático:', boom)
  })

  it('logs and lets the server start when the backup module fails to load', async () => {
    vi.doMock('./instrumentation-node', () => { throw new Error('módulo roto') })
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { register } = await import('./instrumentation')
    await expect(register()).resolves.toBeUndefined()
    expect(error).toHaveBeenCalledWith('No se pudo iniciar el respaldo automático:', expect.any(Error))
  })

  it('starts the schedule on the Node server', async () => {
    const start = vi.fn()
    vi.doMock('./instrumentation-node', () => ({ startBackupSchedule: start }))
    const { register } = await import('./instrumentation')
    await register()
    expect(start).toHaveBeenCalledOnce()
  })
})
