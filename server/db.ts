import Database from '@replit/database'
import { Person, Assignment, Project } from './models.js'

const db = new Database()

export class DBWrapper {
  private db: Database

  constructor() {
    this.db = db
  }

  async get<T>(key: string): Promise<T | null> {
    try {
      const value = await this.db.get(key)
      return value ? JSON.parse(value as string) : null
    } catch (error) {
      console.error(`Error getting key ${key}:`, error)
      return null
    }
  }

  async set<T>(key: string, value: T): Promise<void> {
    try {
      await this.db.set(key, JSON.stringify(value))
    } catch (error) {
      console.error(`Error setting key ${key}:`, error)
      throw error
    }
  }

  async del(key: string): Promise<void> {
    try {
      await this.db.delete(key)
    } catch (error) {
      console.error(`Error deleting key ${key}:`, error)
      throw error
    }
  }

  async list(prefix: string): Promise<string[]> {
    try {
      const keys = await this.db.list(prefix)
      return keys
    } catch (error) {
      console.error(`Error listing keys with prefix ${prefix}:`, error)
      return []
    }
  }

  async getByPrefix<T>(prefix: string): Promise<Record<string, T>> {
    const keys = await this.list(prefix)
    const results: Record<string, T> = {}
    
    for (const key of keys) {
      const value = await this.get<T>(key)
      if (value) {
        results[key] = value
      }
    }
    
    return results
  }

  async upsertIndex(indexKey: string, id: string): Promise<void> {
    const current = await this.get<string[]>(indexKey) || []
    if (!current.includes(id)) {
      current.push(id)
      await this.set(indexKey, current)
    }
  }

  async removeFromIndex(indexKey: string, id: string): Promise<void> {
    const current = await this.get<string[]>(indexKey) || []
    const filtered = current.filter(item => item !== id)
    await this.set(indexKey, filtered)
  }

  async getIndex(indexKey: string): Promise<string[]> {
    return await this.get<string[]>(indexKey) || []
  }

  // Helper methods for common operations
  async getUserByEmail(email: string): Promise<any | null> {
    const userIds = await this.getIndex('idx:users')
    for (const userId of userIds) {
      const user = await this.get(`users:${userId}`)
      if (user && (user as any).email === email) {
        return user
      }
    }
    return null
  }

  async getProjectsByPriority(priority: string): Promise<any[]> {
    const projectIds = await this.getIndex('idx:projects')
    const projects = []
    
    for (const projectId of projectIds) {
      const project = await this.get(`projects:${projectId}`)
      if (project && (project as any).priority === priority && !(project as any).archivedAt) {
        projects.push(project)
      }
    }
    
    return projects
  }

  async getPeopleByAvailability(availability: string, active: boolean = true): Promise<any[]> {
    const personIds = await this.getIndex('idx:people')
    const people = []
    
    for (const personId of personIds) {
      const person = await this.get(`people:${personId}`)
      if (person && (person as any).availability === availability && (person as any).active === active) {
        people.push(person)
      }
    }
    
    return people
  }

  async getAssignmentsByProject(projectId: string): Promise<any[]> {
    const assignmentIds = await this.getIndex(`idx:assignments_by_project:${projectId}`)
    const assignments = []
    
    for (const assignmentId of assignmentIds) {
      const assignment = await this.get(`assignments:${assignmentId}`)
      if (assignment) {
        assignments.push(assignment)
      }
    }
    
    return assignments
  }

  async getAssignmentsByPerson(personId: string): Promise<any[]> {
    const assignmentIds = await this.getIndex(`idx:assignments_by_person:${personId}`)
    const assignments = []
    
    for (const assignmentId of assignmentIds) {
      const assignment = await this.get(`assignments:${assignmentId}`)
      if (assignment) {
        assignments.push(assignment)
      }
    }
    
    return assignments
  }

  /**
   * Helper function to determine if a date is a business day (Monday-Friday)
   */
  private isBusinessDay(date: Date): boolean {
    const dayOfWeek = date.getDay()
    return dayOfWeek >= 1 && dayOfWeek <= 5 // Monday = 1, Friday = 5
  }

  /**
   * Helper function to get the next business day after a given date
   */
  private nextBusinessDay(date: Date): Date {
    const nextDay = new Date(date)
    nextDay.setDate(nextDay.getDate() + 1)
    
    while (!this.isBusinessDay(nextDay)) {
      nextDay.setDate(nextDay.getDate() + 1)
    }
    
    // Set to start of day (00:00:00.000Z)
    nextDay.setUTCHours(0, 0, 0, 0)
    return nextDay
  }

  /**
   * Comprehensive availability calculation for a person
   * Analyzes all assignments and projects to determine current and future availability
   * Project end dates are considered active work days - availability starts next business day
   */
  async computePersonAvailability(personId: string): Promise<{
    currentUsedPct: number;
    currentAvailablePct: number;
    releases: Array<{
      date: string;
      percentFreed: number;
      assignmentId: string;
      projectId: string;
    }>;
    earliestAvailabilityDate: string | null;
    availabilityCategory: 'Immediate' | 'NearTerm' | 'FullyUtilized';
  } | null> {
    const person = await this.get<Person>(`people:${personId}`)
    if (!person) return null

    // Get all assignments for this person
    const assignmentIds = await this.getIndex(`idx:assignments_by_person:${personId}`)
    const assignments: Assignment[] = []
    const projectCache: Map<string, Project> = new Map()

    // Fetch assignments and related projects
    for (const assignmentId of assignmentIds) {
      const assignment = await this.get<Assignment>(`assignments:${assignmentId}`)
      if (assignment) {
        assignments.push(assignment)
        
        // Cache project data for efficiency
        if (!projectCache.has(assignment.projectId)) {
          const project = await this.get<Project>(`projects:${assignment.projectId}`)
          if (project) {
            projectCache.set(assignment.projectId, project)
          }
        }
      }
    }

    // Calculate current allocation (from both Final and Prelim assignments on active projects)
    let currentUsedPct = 0
    const releases: Array<{
      date: string;
      percentFreed: number;
      assignmentId: string;
      projectId: string;
    }> = []

    const now = new Date()
    const nowISO = now.toISOString()

    for (const assignment of assignments) {
      const project = projectCache.get(assignment.projectId)
      if (!project) continue

      // Skip only archived projects (not completed - they count until next business day)
      if (project.archivedAt) continue

      // Count both Final and Prelim assignments in current allocation
      if (assignment.status === 'Final' || assignment.status === 'Prelim') {
        // Determine effective end date for this assignment
        let effectiveEndDate: string | null = null
        
        // Priority: assignment's expectedEndDate > project's completedAt > project's plannedCompletionDate
        if (assignment.expectedEndDate) {
          effectiveEndDate = assignment.expectedEndDate
        } else if (project.completedAt) {
          effectiveEndDate = project.completedAt
        } else if (project.plannedCompletionDate) {
          effectiveEndDate = project.plannedCompletionDate
        }

        let releaseDate: string | null = null
        if (effectiveEndDate) {
          // Calculate the next business day after the project end date
          const endDate = new Date(effectiveEndDate)
          const nextBusinessDayDate = this.nextBusinessDay(endDate)
          releaseDate = nextBusinessDayDate.toISOString()
        }

        // Count allocation if we're still before the release date (next business day)
        if (!releaseDate || now < new Date(releaseDate)) {
          currentUsedPct += assignment.allocationPct
        }

        // Add to releases if there's a release date in the future
        if (releaseDate && releaseDate > nowISO) {
          releases.push({
            date: releaseDate,
            percentFreed: assignment.allocationPct,
            assignmentId: assignment.id,
            projectId: project.id
          })
        }
      }
    }

    // Sort releases by date
    releases.sort((a, b) => a.date.localeCompare(b.date))

    // Calculate current available percentage with 2% threshold
    const rawAvailable = Math.max(0, 100 - currentUsedPct)
    const currentAvailablePct = rawAvailable <= 2 ? 0 : rawAvailable

    // Determine earliest availability date
    let earliestAvailabilityDate: string | null = null
    if (currentAvailablePct > 0) {
      // Person has immediate availability
      earliestAvailabilityDate = nowISO
    } else if (releases.length > 0) {
      // Find first release that provides availability
      let cumulativeFreed = 0
      for (const release of releases) {
        cumulativeFreed += release.percentFreed
        if (cumulativeFreed > 0) {
          earliestAvailabilityDate = release.date
          break
        }
      }
    }

    // Calculate availability category
    const availabilityCategory = this.calculateAvailabilityCategory(
      person,
      currentAvailablePct,
      earliestAvailabilityDate
    )

    return {
      currentUsedPct,
      currentAvailablePct,
      releases,
      earliestAvailabilityDate,
      availabilityCategory
    }
  }

  /**
   * Helper function to determine availability category based on computed data
   */
  calculateAvailabilityCategory(
    person: Person,
    currentAvailablePct: number,
    earliestAvailabilityDate: string | null
  ): 'Immediate' | 'NearTerm' | 'FullyUtilized' {
    // Immediate: has current availability
    if (currentAvailablePct > 0) {
      return 'Immediate'
    }

    // Check if earliest release is within 14 days
    if (earliestAvailabilityDate) {
      const now = new Date()
      const releaseDate = new Date(earliestAvailabilityDate)
      const daysUntilAvailable = Math.ceil(
        (releaseDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)
      )

      if (daysUntilAvailable <= 14) {
        return 'NearTerm'
      }
    }

    // Otherwise, fully utilized
    return 'FullyUtilized'
  }
}

export const dbWrapper = new DBWrapper()