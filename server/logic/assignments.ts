import { v4 as uuidv4 } from 'uuid'
import { dbWrapper } from '../db.js'
import { Assignment, CreateAssignmentRequest, UpdateAssignmentRequest, AssignmentSchema, Person, Project, AvailabilityKind } from '../models.js'
import { appendAudit } from './audit.js'
import { updatePersonAvailability } from './people.js'
import { getWSHub } from '../wsHub.js'

// Helper function to normalize allocation percentage to valid schema values
function normalizeAvailabilityPct(totalAllocation: number): 25 | 50 | 75 | 100 {
  if (totalAllocation >= 100) return 100
  if (totalAllocation >= 75) return 75
  if (totalAllocation >= 50) return 50
  return 25
}

/**
 * Comprehensive function to recalculate a person's availability based on their assignments
 * This uses the new computePersonAvailability engine from dbWrapper
 */
export async function recalculatePersonAvailability(personId: string, userId?: string): Promise<void> {
  const person = await dbWrapper.get<Person>(`people:${personId}`)
  if (!person) return

  // Use the comprehensive availability calculation from dbWrapper
  const availabilityData = await dbWrapper.computePersonAvailability(personId)
  if (!availabilityData) return

  // Map availability category to AvailabilityKind
  let newAvailability: AvailabilityKind = 'Immediate'
  if (availabilityData.availabilityCategory === 'FullyUtilized') {
    newAvailability = 'FullyUtilized'
  } else if (availabilityData.availabilityCategory === 'NearTerm') {
    newAvailability = 'NextDOW'
  } else {
    newAvailability = 'Immediate'
  }

  // Calculate REMAINING availability percentage (how much capacity is free)
  // Person.availabilityPct represents "remaining availability" not "utilization"
  let newAvailabilityPct: 25 | 50 | 75 | 100
  if (availabilityData.currentAvailablePct <= 0) {
    newAvailabilityPct = 25 // No availability remaining (was incorrectly 100)
  } else if (availabilityData.currentAvailablePct <= 25) {
    newAvailabilityPct = 25 // Up to 25% availability remaining
  } else if (availabilityData.currentAvailablePct <= 50) {
    newAvailabilityPct = 50 // Up to 50% availability remaining
  } else if (availabilityData.currentAvailablePct <= 75) {
    newAvailabilityPct = 75 // Up to 75% availability remaining
  } else {
    newAvailabilityPct = 100 // Full availability remaining
  }

  // Determine nextAvailableAt from earliestAvailabilityDate
  const nextAvailableAt = availabilityData.earliestAvailabilityDate && 
                          availabilityData.earliestAvailabilityDate > new Date().toISOString()
                          ? availabilityData.earliestAvailabilityDate
                          : undefined
  
  // Update person record if anything changed
  const hasChanged = 
    person.availability !== newAvailability ||
    person.availabilityPct !== newAvailabilityPct ||
    person.nextAvailableAt !== nextAvailableAt
  
  if (hasChanged) {
    const updatedPerson: Person = {
      ...person,
      availability: newAvailability,
      availabilityPct: newAvailabilityPct,
      nextAvailableAt: nextAvailableAt,
      updatedAt: new Date().toISOString()
    }
    
    await dbWrapper.set(`people:${personId}`, updatedPerson)
    
    // Audit the change if userId provided
    if (userId) {
      await appendAudit(userId, 'people', 'availability_auto_update', personId, {
        before: {
          availability: person.availability,
          availabilityPct: person.availabilityPct,
          nextAvailableAt: person.nextAvailableAt
        },
        after: {
          availability: updatedPerson.availability,
          availabilityPct: updatedPerson.availabilityPct,
          nextAvailableAt: updatedPerson.nextAvailableAt
        },
        reason: 'assignment_change',
        computedData: availabilityData
      })
    }
    
    // Broadcast the update with computed availability data
    // Import getPerson at the top of the file
    const { getPerson } = await import('./people.js')
    const enrichedPerson = await getPerson(personId)
    if (enrichedPerson) {
      getWSHub()?.broadcastPersonUpdate(enrichedPerson)
    }
  }
}

export async function createAssignment(data: CreateAssignmentRequest, userId: string): Promise<Assignment> {
  const assignmentId = uuidv4()
  const now = new Date().toISOString()

  // Validate that assignment won't over-allocate the person
  const existingAvailability = await dbWrapper.computePersonAvailability(data.personId)
  if (existingAvailability && data.status === 'Final') {
    const requestedAllocation = data.allocationPct ?? (data.roleOnProject?.toLowerCase() === 'director' ? 33 : 100)
    if (existingAvailability.currentAvailablePct < requestedAllocation) {
      throw new Error(`Cannot allocate ${requestedAllocation}% to this person. Only ${Math.floor(existingAvailability.currentAvailablePct)}% availability remaining.`)
    }
  }

  // Default allocation percentage based on role (Director defaults to 33%, others to 100%)
  const defaultAllocationPct = data.roleOnProject?.toLowerCase() === 'director' ? 33 : 100
  
  const assignment: Assignment = {
    id: assignmentId,
    ...data,
    allocationPct: data.allocationPct ?? defaultAllocationPct,
    createdAt: now,
    updatedAt: now
  }

  const validatedAssignment = AssignmentSchema.parse(assignment)

  await dbWrapper.set(`assignments:${assignmentId}`, validatedAssignment)
  await dbWrapper.upsertIndex('idx:assignments', assignmentId)
  await dbWrapper.upsertIndex(`idx:assignments_by_project:${data.projectId}`, assignmentId)
  await dbWrapper.upsertIndex(`idx:assignments_by_person:${data.personId}`, assignmentId)

  // Recalculate person availability using the centralized helper
  await recalculatePersonAvailability(data.personId, userId)

  await appendAudit(userId, 'assignments', 'create', assignmentId, validatedAssignment)

  // Broadcast WebSocket create
  getWSHub()?.broadcastAssignmentCreate(validatedAssignment)

  return validatedAssignment
}

export async function updateAssignment(assignmentId: string, data: UpdateAssignmentRequest, userId: string): Promise<Assignment | null> {
  const existing = await dbWrapper.get<Assignment>(`assignments:${assignmentId}`)
  if (!existing) {
    return null
  }

  // Validate allocation changes won't over-allocate the person
  if ((data.status === 'Final' && existing.status !== 'Final') || 
      (data.allocationPct !== undefined && data.allocationPct > existing.allocationPct)) {
    const personId = data.personId || existing.personId
    const existingAvailability = await dbWrapper.computePersonAvailability(personId)
    
    if (existingAvailability) {
      let additionalAllocation = 0
      
      if (data.status === 'Final' && existing.status !== 'Final') {
        // Changing from non-Final to Final adds the full allocation
        additionalAllocation = data.allocationPct || existing.allocationPct
      } else if (data.allocationPct !== undefined && data.allocationPct > existing.allocationPct) {
        // Increasing allocation adds the difference
        additionalAllocation = data.allocationPct - existing.allocationPct
      }
      
      if (additionalAllocation > 0 && existingAvailability.currentAvailablePct < additionalAllocation) {
        throw new Error(`Cannot allocate additional ${additionalAllocation}% to this person. Only ${Math.floor(existingAvailability.currentAvailablePct)}% availability remaining.`)
      }
    }
  }

  const updated: Assignment = {
    ...existing,
    ...data,
    updatedAt: new Date().toISOString()
  }

  const validatedAssignment = AssignmentSchema.parse(updated)

  await dbWrapper.set(`assignments:${assignmentId}`, validatedAssignment)

  // Update indexes if project or person changed
  if (data.projectId && data.projectId !== existing.projectId) {
    await dbWrapper.removeFromIndex(`idx:assignments_by_project:${existing.projectId}`, assignmentId)
    await dbWrapper.upsertIndex(`idx:assignments_by_project:${data.projectId}`, assignmentId)
  }

  if (data.personId && data.personId !== existing.personId) {
    await dbWrapper.removeFromIndex(`idx:assignments_by_person:${existing.personId}`, assignmentId)
    await dbWrapper.upsertIndex(`idx:assignments_by_person:${data.personId}`, assignmentId)
  }

  // Recalculate person availability when status or allocation changes
  const personId = updated.personId
  const statusChanged = data.status !== undefined && data.status !== existing.status
  const allocationChanged = data.allocationPct !== undefined && data.allocationPct !== existing.allocationPct
  
  if (statusChanged || allocationChanged) {
    // Use the centralized helper to recalculate availability
    await recalculatePersonAvailability(personId, userId)
  }

  await appendAudit(userId, 'assignments', 'update', assignmentId, {
    before: existing,
    after: validatedAssignment
  })

  // Broadcast WebSocket update
  getWSHub()?.broadcastAssignmentUpdate(validatedAssignment)

  return validatedAssignment
}

export async function getAssignment(assignmentId: string): Promise<Assignment | null> {
  return await dbWrapper.get<Assignment>(`assignments:${assignmentId}`)
}

export async function getAssignments(filter?: { 
  projectId?: string; 
  personId?: string;
  status?: string;
}): Promise<Assignment[]> {
  let assignmentIds: string[] = []

  if (filter?.projectId) {
    assignmentIds = await dbWrapper.getIndex(`idx:assignments_by_project:${filter.projectId}`)
  } else if (filter?.personId) {
    assignmentIds = await dbWrapper.getIndex(`idx:assignments_by_person:${filter.personId}`)
  } else {
    assignmentIds = await dbWrapper.getIndex('idx:assignments')
  }

  const assignments: Assignment[] = []

  for (const assignmentId of assignmentIds) {
    const assignment = await dbWrapper.get<Assignment>(`assignments:${assignmentId}`)
    if (!assignment) continue

    // Filter by status if specified
    if (filter?.status && assignment.status !== filter.status) {
      continue
    }

    assignments.push(assignment)
  }

  return assignments
}

export async function getAssignmentsByProject(projectId: string): Promise<Assignment[]> {
  return await getAssignments({ projectId })
}

export async function getAssignmentsByPerson(personId: string): Promise<Assignment[]> {
  return await getAssignments({ personId })
}

export async function deleteAssignment(assignmentId: string, userId: string): Promise<boolean> {
  const assignment = await dbWrapper.get<Assignment>(`assignments:${assignmentId}`)
  if (!assignment) {
    return false
  }

  // Remove from all indexes
  await dbWrapper.removeFromIndex('idx:assignments', assignmentId)
  await dbWrapper.removeFromIndex(`idx:assignments_by_project:${assignment.projectId}`, assignmentId)
  await dbWrapper.removeFromIndex(`idx:assignments_by_person:${assignment.personId}`, assignmentId)

  // Delete the assignment
  await dbWrapper.del(`assignments:${assignmentId}`)

  // Always recalculate person availability after deleting an assignment
  await recalculatePersonAvailability(assignment.personId, userId)

  await appendAudit(userId, 'assignments', 'delete', assignmentId, assignment)

  // Broadcast WebSocket update
  getWSHub()?.broadcastAssignmentDelete(assignmentId)

  return true
}