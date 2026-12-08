/**
 * Runs the daily backup when the Node server starts (never on the edge runtime or during `next build`).
 * A failure of the backup module is logged and never stops the server from starting.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.NEXT_PHASE !== 'phase-production-build') {
    try {
      const { startBackupSchedule } = await import('./instrumentation-node')
      startBackupSchedule()
    } catch (e) {
      console.error('No se pudo iniciar el respaldo automático:', e)
    }
  }
}
