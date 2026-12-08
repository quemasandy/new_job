/** Runs the daily backup when the Node server starts (never on the edge runtime or during `next build`). */
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.NEXT_PHASE !== 'phase-production-build') {
    const { startBackupSchedule } = await import('./instrumentation-node')
    startBackupSchedule()
  }
}
