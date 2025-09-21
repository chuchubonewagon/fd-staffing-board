import { dbWrapper } from '../db.js'
import { Audit, AuditSchema } from '../models.js'

export async function appendAudit(
  userId: string,
  table: string,
  action: string,
  itemId: string,
  diff: any
): Promise<void> {
  const timestamp = Date.now()
  const randomSuffix = Math.random().toString(36).substring(2, 8)
  const auditId = `audit:${timestamp}:${randomSuffix}`

  const auditEntry: Audit = {
    userId,
    action,
    table,
    itemId,
    diff,
    at: new Date().toISOString()
  }

  const validatedAudit = AuditSchema.parse(auditEntry)
  await dbWrapper.set(auditId, validatedAudit)
}

export async function getAuditLog(
  filter?: {
    userId?: string
    table?: string
    itemId?: string
    limit?: number
  }
): Promise<Audit[]> {
  const auditKeys = await dbWrapper.list('audit:')
  const audits: Audit[] = []

  // Sort keys by timestamp (descending - newest first)
  const sortedKeys = auditKeys.sort((a, b) => {
    const timestampA = parseInt(a.split(':')[1])
    const timestampB = parseInt(b.split(':')[1])
    return timestampB - timestampA
  })

  let count = 0
  const limit = filter?.limit || 100

  for (const key of sortedKeys) {
    if (count >= limit) break

    const audit = await dbWrapper.get<Audit>(key)
    if (!audit) continue

    // Apply filters
    if (filter?.userId && audit.userId !== filter.userId) continue
    if (filter?.table && audit.table !== filter.table) continue
    if (filter?.itemId && audit.itemId !== filter.itemId) continue

    audits.push(audit)
    count++
  }

  return audits
}

export async function getAuditLogForItem(table: string, itemId: string): Promise<Audit[]> {
  return await getAuditLog({ table, itemId })
}

export async function getAuditLogForUser(userId: string, limit?: number): Promise<Audit[]> {
  return await getAuditLog({ userId, limit })
}