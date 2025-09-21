import { v4 as uuidv4 } from 'uuid'
import { dbWrapper } from '../db.js'
import { Project, CreateProjectRequest, UpdateProjectRequest, ProjectSchema } from '../models.js'
import { appendAudit } from './audit.js'
import { getWSHub } from '../wsHub.js'
import { recalculatePersonAvailability, updateAssignment } from './assignments.js'

export async function createProject(data: CreateProjectRequest, userId: string): Promise<Project> {
  const projectId = uuidv4()
  const now = new Date().toISOString()

  const project: Project = {
    id: projectId,
    ...data,
    fullyStaffed: false,
    createdAt: now,
    updatedAt: now
  }

  const validatedProject = ProjectSchema.parse(project)

  await dbWrapper.set(`projects:${projectId}`, validatedProject)
  await dbWrapper.upsertIndex('idx:projects', projectId)

  await appendAudit(userId, 'projects', 'create', projectId, validatedProject)

  // Broadcast WebSocket create
  getWSHub()?.broadcastProjectCreate(validatedProject)

  return validatedProject
}

export async function updateProject(projectId: string, data: UpdateProjectRequest, userId: string): Promise<Project | null> {
  const existing = await dbWrapper.get<Project>(`projects:${projectId}`)
  if (!existing) {
    return null
  }

  const updated: Project = {
    ...existing,
    ...data,
    updatedAt: new Date().toISOString()
  }

  const validatedProject = ProjectSchema.parse(updated)

  await dbWrapper.set(`projects:${projectId}`, validatedProject)
  
  await appendAudit(userId, 'projects', 'update', projectId, {
    before: existing,
    after: validatedProject
  })

  // Broadcast WebSocket update
  getWSHub()?.broadcastProjectUpdate(validatedProject)

  return validatedProject
}

export async function getProject(projectId: string): Promise<Project | null> {
  return await dbWrapper.get<Project>(`projects:${projectId}`)
}

export async function getProjects(filter?: { priority?: string; archived?: boolean }): Promise<Project[]> {
  const projectIds = await dbWrapper.getIndex('idx:projects')
  const projects: Project[] = []

  for (const projectId of projectIds) {
    const project = await dbWrapper.get<Project>(`projects:${projectId}`)
    if (!project) continue

    // Filter by priority if specified
    if (filter?.priority && project.priority !== filter.priority) {
      continue
    }

    // Filter by archived status if specified
    if (filter?.archived !== undefined) {
      const isArchived = !!project.archivedAt
      if (filter.archived !== isArchived) {
        continue
      }
    }

    projects.push(project)
  }

  return projects
}

export async function archiveProject(projectId: string, userId: string): Promise<Project | null> {
  const project = await dbWrapper.get<Project>(`projects:${projectId}`)
  if (!project) {
    return null
  }

  const now = new Date().toISOString()
  const archivedProject: Project = {
    ...project,
    fullyStaffed: true,
    archivedAt: now,
    updatedAt: now
  }

  await dbWrapper.set(`projects:${projectId}`, archivedProject)
  await dbWrapper.upsertIndex('idx:archived_projects', projectId)

  // Archive logic: Find assignments for this project
  const assignmentIds = await dbWrapper.getIndex(`idx:assignments_by_project:${projectId}`)
  
  for (const assignmentId of assignmentIds) {
    const assignment = await dbWrapper.get<any>(`assignments:${assignmentId}`)
    if (!assignment) continue

    // Get the person for this assignment
    const person = await dbWrapper.get<any>(`people:${assignment.personId}`)
    if (!person) continue

    // If person is temporary, check if they have other active assignments
    if (person.employment === 'Temporary') {
      const personAssignmentIds = await dbWrapper.getIndex(`idx:assignments_by_person:${assignment.personId}`)
      
      let hasOtherActiveAssignments = false
      for (const personAssignmentId of personAssignmentIds) {
        if (personAssignmentId === assignmentId) continue // Skip current assignment
        
        const otherAssignment = await dbWrapper.get<any>(`assignments:${personAssignmentId}`)
        if (!otherAssignment) continue

        const otherProject = await dbWrapper.get<any>(`projects:${otherAssignment.projectId}`)
        if (otherProject && !otherProject.archivedAt) {
          hasOtherActiveAssignments = true
          break
        }
      }

      // If no other active assignments, mark person as inactive
      if (!hasOtherActiveAssignments) {
        const updatedPerson = {
          ...person,
          active: false,
          updatedAt: now
        }
        await dbWrapper.set(`people:${assignment.personId}`, updatedPerson)
        
        await appendAudit(userId, 'people', 'deactivate', assignment.personId, {
          reason: 'temporary_employee_project_archived',
          projectId
        })
      }
    }
  }

  await appendAudit(userId, 'projects', 'archive', projectId, {
    before: project,
    after: archivedProject
  })

  // Broadcast WebSocket update
  getWSHub()?.broadcastProjectArchive(projectId)

  return archivedProject
}

export async function deleteProject(projectId: string, userId: string): Promise<boolean> {
  const project = await dbWrapper.get<Project>(`projects:${projectId}`)
  if (!project) {
    return false
  }

  // First, delete all assignments for this project
  const assignmentIds = await dbWrapper.getIndex(`idx:assignments_by_project:${projectId}`)
  
  for (const assignmentId of assignmentIds) {
    // Get assignment first before deleting
    const assignment = await dbWrapper.get<any>(`assignments:${assignmentId}`)
    
    // Delete the assignment
    await dbWrapper.del(`assignments:${assignmentId}`)
    
    // Remove from assignment indexes
    await dbWrapper.removeFromIndex(`idx:assignments_by_project:${projectId}`, assignmentId)
    
    // Remove from person index if assignment existed
    if (assignment) {
      await dbWrapper.removeFromIndex(`idx:assignments_by_person:${assignment.personId}`, assignmentId)
    }
  }

  // Delete the project itself
  await dbWrapper.del(`projects:${projectId}`)
  
  // Remove from project indexes
  await dbWrapper.removeFromIndex('idx:projects', projectId)
  await dbWrapper.removeFromIndex('idx:archived_projects', projectId)
  
  // Clear project-specific assignment index by removing all items
  try {
    const remainingIds = await dbWrapper.getIndex(`idx:assignments_by_project:${projectId}`)
    for (const id of remainingIds) {
      await dbWrapper.removeFromIndex(`idx:assignments_by_project:${projectId}`, id)
    }
  } catch (error) {
    // Index might not exist, ignore error
  }

  // Log the deletion in audit trail
  await appendAudit(userId, 'projects', 'delete', projectId, { deletedAt: new Date().toISOString() })

  // Broadcast WebSocket delete
  getWSHub()?.broadcastProjectDelete(projectId)

  return true
}

export async function unarchiveProject(projectId: string, userId: string): Promise<Project | null> {
  const project = await dbWrapper.get<Project>(`projects:${projectId}`)
  if (!project) {
    return null
  }

  const unarchivedProject: Project = {
    ...project,
    fullyStaffed: false,
    archivedAt: undefined,
    completedAt: undefined, // Clear completedAt when unarchiving
    activeAt: undefined, // Clear activeAt to move back to backlog
    updatedAt: new Date().toISOString()
  }

  await dbWrapper.set(`projects:${projectId}`, unarchivedProject)
  await dbWrapper.removeFromIndex('idx:archived_projects', projectId)

  await appendAudit(userId, 'projects', 'unarchive', projectId, {
    before: project,
    after: unarchivedProject
  })

  // Broadcast WebSocket update
  getWSHub()?.broadcastProjectUpdate(unarchivedProject)

  return unarchivedProject
}

export async function markProjectActive(projectId: string, userId: string, plannedCompletionDate?: string): Promise<Project | null> {
  const project = await dbWrapper.get<Project>(`projects:${projectId}`)
  if (!project) {
    return null
  }

  const now = new Date().toISOString()
  const activeProject: Project = {
    ...project,
    activeAt: now,
    plannedCompletionDate: plannedCompletionDate,
    updatedAt: now
  }

  await dbWrapper.set(`projects:${projectId}`, activeProject)
  
  // Set all assignments for this project to "Final" status when project becomes active
  const assignmentIds = await dbWrapper.getIndex(`idx:assignments_by_project:${projectId}`)
  
  for (const assignmentId of assignmentIds) {
    const assignment = await dbWrapper.get<any>(`assignments:${assignmentId}`)
    if (assignment && assignment.status === 'Prelim') {
      // Update assignment to Final status - this will handle availability recalculation and broadcasting
      await updateAssignment(assignmentId, { status: 'Final' }, userId)
    }
  }
  
  await appendAudit(userId, 'projects', 'mark-active', projectId, {
    before: project,
    after: activeProject
  })

  // Broadcast WebSocket update
  getWSHub()?.broadcastProjectUpdate(activeProject)

  return activeProject
}

export async function markProjectComplete(projectId: string, userId: string): Promise<Project | null> {
  const project = await dbWrapper.get<Project>(`projects:${projectId}`)
  if (!project) {
    return null
  }

  const now = new Date().toISOString()
  const completedProject: Project = {
    ...project,
    completedAt: now,
    fullyStaffed: true,
    updatedAt: now
  }

  await dbWrapper.set(`projects:${projectId}`, completedProject)
  
  // Remove all assignments for this project and track affected people
  const assignmentIds = await dbWrapper.getIndex(`idx:assignments_by_project:${projectId}`)
  const affectedPeople = new Set<string>()
  
  for (const assignmentId of assignmentIds) {
    const assignment = await dbWrapper.get<any>(`assignments:${assignmentId}`)
    if (!assignment) continue

    // Track affected person
    affectedPeople.add(assignment.personId)

    // Delete the assignment
    await dbWrapper.del(`assignments:${assignmentId}`)
    await dbWrapper.removeFromIndex(`idx:assignments_by_project:${projectId}`, assignmentId)
    await dbWrapper.removeFromIndex(`idx:assignments_by_person:${assignment.personId}`, assignmentId)
    await dbWrapper.removeFromIndex('idx:assignments', assignmentId)
    
    // Broadcast assignment deletion
    getWSHub()?.broadcastAssignmentDelete(assignmentId)
  }

  // Recalculate availability for all affected people
  for (const personId of affectedPeople) {
    await recalculatePersonAvailability(personId, userId)
  }

  await appendAudit(userId, 'projects', 'mark-complete', projectId, {
    before: project,
    after: completedProject
  })

  // Broadcast project update
  getWSHub()?.broadcastProjectUpdate(completedProject)

  return completedProject
}