import { create } from 'zustand'
import { Project, Person, Assignment } from '../../../server/models'
import { projectsAPI, peopleAPI, assignmentsAPI } from '../lib/api'

// Extended Person type with computed availability from server
export interface PersonWithAvailability extends Person {
  computedAvailability?: {
    currentUsedPct: number
    currentAvailablePct: number
    releases: Array<{
      date: string
      percentFreed: number
      assignmentId: string
      projectId: string
    }>
    earliestAvailabilityDate: string | null
    availabilityCategory: 'Immediate' | 'NearTerm' | 'FullyUtilized'
  }
}

// Role hierarchy for proper ordering
const ROLE_HIERARCHY: Record<string, number> = {
  'Director': 1,
  'Manager': 2,
  'Supervisor': 3,
  'Senior': 4,
  'Associate': 5
}

// Function to get role priority (lower number = higher priority)
function getRolePriority(roleName: string): number {
  return ROLE_HIERARCHY[roleName] || 999 // Unknown roles go to the end
}

// Function to sort roles by hierarchy
function sortRolesByHierarchy(roles: Array<{ role: string; slots: number }>): Array<{ role: string; slots: number }> {
  return roles.sort((a, b) => getRolePriority(a.role) - getRolePriority(b.role))
}

interface BoardStore {
  // State
  projects: Project[]
  people: PersonWithAvailability[]
  assignments: Assignment[]
  loading: boolean
  error: string | null
  wsConnected: boolean
  ws: WebSocket | null

  // Actions
  loadData: () => Promise<void>
  
  // Project actions
  createProject: (data: any) => Promise<Project>
  updateProject: (id: string, data: any) => Promise<void>
  updateProjectNotes: (id: string, notes: string) => Promise<void>
  deleteProject: (id: string) => Promise<void>
  markProjectFullyStaffed: (id: string) => Promise<void>
  unarchiveProject: (id: string) => Promise<void>
  markProjectActive: (id: string, plannedCompletionDate?: string) => Promise<void>
  markProjectComplete: (id: string) => Promise<void>
  addProjectRole: (id: string, roleName: string, slots: number) => Promise<void>
  deleteProjectRole: (id: string, roleIndex: number, deleteAssignments?: boolean) => Promise<void>
  
  // Person actions
  createPerson: (data: any) => Promise<PersonWithAvailability>
  updatePerson: (id: string, data: any) => Promise<void>
  updatePersonNotes: (id: string, notes: string) => Promise<void>
  updatePersonPTO: (id: string, ptoPeriod: { startDate: string; endDate: string }) => Promise<void>
  deactivatePerson: (id: string) => Promise<void>
  reactivatePerson: (id: string) => Promise<void>
  movePerson: (id: string, availability: string, availabilityDOW?: string) => Promise<void>
  refreshAvailability: () => Promise<void>
  
  // Optimistic update methods
  optimisticallyMovePerson: (id: string, availability: string, availabilityDOW?: string) => void
  optimisticallyUpdateProject: (id: string, updates: Partial<Project>) => void
  optimisticallyCreateAssignment: (assignment: Omit<Assignment, 'id' | 'createdAt' | 'updatedAt'>) => Assignment
  revertPersonMove: (id: string, originalAvailability: string, originalAvailabilityDOW?: string, originalComputedAvailability?: any) => void
  revertProjectUpdate: (id: string, originalProject: Project) => void
  revertAssignmentCreation: (tempId: string) => void
  
  // Assignment actions
  createAssignment: (data: any) => Promise<Assignment>
  createQuickAssignment: (projectId: string, personId: string, role: string, allocationPct?: number) => Promise<Assignment>
  updateAssignment: (id: string, data: any) => Promise<void>
  toggleAssignmentStatus: (id: string) => Promise<void>
  deleteAssignment: (id: string) => Promise<void>
  
  // WebSocket
  connectWebSocket: () => void
  disconnectWebSocket: () => void
}

const useBoardStore = create<BoardStore>((set, get) => ({
  projects: [],
  people: [],
  assignments: [],
  loading: false,
  error: null,
  wsConnected: false,
  ws: null,

  loadData: async () => {
    set({ loading: true, error: null })
    try {
      // Always fetch ALL projects to avoid visibility issues
      // We'll filter them client-side based on state
      const [projects, people, assignments] = await Promise.all([
        projectsAPI.list(), // Fetch ALL projects, no filtering
        peopleAPI.list({ active: true }),
        assignmentsAPI.list()
      ])
      // People from API already include computedAvailability from server
      set({ projects, people: people as PersonWithAvailability[], assignments, loading: false })
    } catch (error) {
      set({ error: error instanceof Error ? error.message : 'Failed to load data', loading: false })
    }
  },


  // Project actions
  createProject: async (data) => {
    const project = await projectsAPI.create(data)
    set(state => ({ projects: [...state.projects, project] }))
    return project
  },

  updateProject: async (id, data) => {
    const project = await projectsAPI.update(id, data)
    set(state => ({
      projects: state.projects.map(p => p.id === id ? project : p)
    }))
  },

  updateProjectNotes: async (id, notes) => {
    const project = await projectsAPI.update(id, { notes })
    set(state => ({
      projects: state.projects.map(p => p.id === id ? project : p)
    }))
  },

  deleteProject: async (id) => {
    await projectsAPI.delete(id)
    set(state => ({
      projects: state.projects.filter(p => p.id !== id),
      // Also remove all assignments for this project
      assignments: state.assignments.filter(a => a.projectId !== id)
    }))
  },

  markProjectFullyStaffed: async (id) => {
    const project = await projectsAPI.markFullyStaffed(id)
    set(state => ({
      projects: state.projects.map(p => p.id === id ? project : p)
    }))
  },

  unarchiveProject: async (id) => {
    const project = await projectsAPI.unarchive(id)
    set(state => ({
      projects: state.projects.map(p => p.id === id ? project : p)
    }))
  },

  markProjectActive: async (id, plannedCompletionDate) => {
    const project = await projectsAPI.markActive(id, plannedCompletionDate)
    set(state => ({
      projects: state.projects.map(p => p.id === id ? project : p)
    }))
  },

  markProjectComplete: async (id) => {
    const project = await projectsAPI.markComplete(id)
    set(state => ({
      projects: state.projects.map(p => p.id === id ? project : p),
      // Remove assignments for this project from state
      assignments: state.assignments.filter(a => a.projectId !== id)
    }))
  },

  addProjectRole: async (id, roleName, slots) => {
    const currentProject = get().projects.find(p => p.id === id)
    if (!currentProject) {
      throw new Error('Project not found')
    }

    // Check if role already exists
    const existingRoleIndex = currentProject.requiredRoles.findIndex(r => r.role === roleName)
    
    let updatedRequiredRoles
    if (existingRoleIndex !== -1) {
      // Role exists, increment slots
      updatedRequiredRoles = currentProject.requiredRoles.map((role, index) => 
        index === existingRoleIndex 
          ? { ...role, slots: role.slots + slots }
          : role
      )
    } else {
      // Role doesn't exist, add new entry and sort by hierarchy
      updatedRequiredRoles = sortRolesByHierarchy([
        ...currentProject.requiredRoles,
        { role: roleName, slots }
      ])
    }

    const project = await projectsAPI.update(id, { requiredRoles: updatedRequiredRoles })
    set(state => ({
      projects: state.projects.map(p => p.id === id ? project : p)
    }))
  },

  deleteProjectRole: async (id, roleIndex, deleteAssignments = false) => {
    const currentProject = get().projects.find(p => p.id === id)
    if (!currentProject) {
      throw new Error('Project not found')
    }

    const roleToDelete = currentProject.requiredRoles[roleIndex]
    if (!roleToDelete) {
      throw new Error('Role not found')
    }

    let updatedRequiredRoles
    if (roleToDelete.slots > 1) {
      // Role has multiple slots, decrement by 1
      updatedRequiredRoles = currentProject.requiredRoles.map((role, index) => 
        index === roleIndex 
          ? { ...role, slots: role.slots - 1 }
          : role
      )
    } else {
      // Role has only 1 slot, remove entirely
      updatedRequiredRoles = currentProject.requiredRoles.filter((_, index) => index !== roleIndex)
    }

    // If we should delete assignments, find and delete them first
    if (deleteAssignments) {
      const state = get()
      const roleAssignments = state.assignments.filter(
        a => a.projectId === id && a.roleOnProject === roleToDelete.role
      )

      // If decrementing slots, only delete one assignment; if removing role entirely, delete all
      const assignmentsToDelete = roleToDelete.slots > 1 
        ? roleAssignments.slice(-1) // Delete only the last assignment
        : roleAssignments // Delete all assignments

      for (const assignment of assignmentsToDelete) {
        await assignmentsAPI.delete(assignment.id)
      }
    }

    const project = await projectsAPI.update(id, { requiredRoles: updatedRequiredRoles })
    set(state => ({
      projects: state.projects.map(p => p.id === id ? project : p)
    }))
  },

  // Person actions
  createPerson: async (data) => {
    const person = await peopleAPI.create(data) as PersonWithAvailability
    set(state => ({ people: [...state.people, person] }))
    return person
  },

  updatePerson: async (id, data) => {
    const person = await peopleAPI.update(id, data) as PersonWithAvailability
    set(state => ({
      people: state.people.map(p => p.id === id ? person : p)
    }))
  },

  updatePersonNotes: async (id, notes) => {
    const person = await peopleAPI.update(id, { notes }) as PersonWithAvailability
    set(state => ({
      people: state.people.map(p => p.id === id ? person : p)
    }))
  },

  updatePersonPTO: async (id, ptoPeriod) => {
    const person = await peopleAPI.updatePTO(id, ptoPeriod) as PersonWithAvailability
    set(state => ({
      people: state.people.map(p => p.id === id ? person : p)
    }))
  },

  deactivatePerson: async (id) => {
    await peopleAPI.deactivate(id)
    set(state => ({
      people: state.people.filter(p => p.id !== id)
    }))
  },

  reactivatePerson: async (id) => {
    const person = await peopleAPI.reactivate(id) as PersonWithAvailability
    set(state => ({ people: [...state.people, person] }))
  },

  movePerson: async (id, availability, availabilityDOW) => {
    const person = await peopleAPI.move(id, availability, availabilityDOW) as PersonWithAvailability
    set(state => ({
      people: state.people.map(p => p.id === id ? person : p)
    }))
  },

  refreshAvailability: async () => {
    try {
      const response = await fetch('/api/people/refresh-availability', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        }
      })
      
      if (!response.ok) {
        throw new Error('Failed to refresh availability')
      }
      
      // Reload people data to get updated availability
      const people = await peopleAPI.list({ active: true })
      set({ 
        people: people as PersonWithAvailability[]
      })
    } catch (error) {
      console.error('Refresh availability error:', error)
      throw error
    }
  },

  // Optimistic update methods for instant UI feedback
  optimisticallyMovePerson: (id: string, availability: string, availabilityDOW?: string) => {
    set(state => ({
      people: state.people.map(p => 
        p.id === id 
          ? { ...p, availability: availability as any, availabilityDOW: availabilityDOW as any } 
          : p
      )
    }))
  },

  optimisticallyUpdateProject: (id: string, updates: Partial<Project>) => {
    set(state => ({
      projects: state.projects.map(p => 
        p.id === id ? { ...p, ...updates } : p
      )
    }))
  },

  optimisticallyCreateAssignment: (assignment: Omit<Assignment, 'id' | 'createdAt' | 'updatedAt'>) => {
    const tempAssignment: Assignment = {
      ...assignment,
      id: `temp-${Date.now()}-${Math.random()}`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }
    
    set(state => ({
      assignments: [...state.assignments, tempAssignment]
    }))
    
    return tempAssignment
  },

  // Revert optimistic updates on error
  revertPersonMove: (id: string, originalAvailability: string, originalAvailabilityDOW?: string) => {
    set(state => ({
      people: state.people.map(p => 
        p.id === id 
          ? { ...p, availability: originalAvailability as any, availabilityDOW: originalAvailabilityDOW as any } 
          : p
      )
    }))
  },

  revertProjectUpdate: (id: string, originalProject: Project) => {
    set(state => ({
      projects: state.projects.map(p => 
        p.id === id ? originalProject : p
      )
    }))
  },

  revertAssignmentCreation: (tempId: string) => {
    set(state => ({
      assignments: state.assignments.filter(a => a.id !== tempId)
    }))
  },

  // Assignment actions
  createAssignment: async (data) => {
    const assignment = await assignmentsAPI.create(data)
    set(state => ({ assignments: [...state.assignments, assignment] }))
    return assignment
  },
  
  createQuickAssignment: async (projectId, personId, role, allocationPct) => {
    // Default allocation percentage based on role (Director defaults to 33%, others to 100%)
    const defaultAllocationPct = role.toLowerCase() === 'director' ? 33 : 100
    
    const assignment = await assignmentsAPI.create({
      projectId,
      personId,
      roleOnProject: role,
      status: 'Prelim',
      allocationPct: allocationPct ?? defaultAllocationPct,
      startDate: new Date().toISOString()
    })
    
    set(state => ({ assignments: [...state.assignments, assignment] }))
    return assignment
  },

  updateAssignment: async (id, data) => {
    const assignment = await assignmentsAPI.update(id, data)
    set(state => ({
      assignments: state.assignments.map(a => a.id === id ? assignment : a)
    }))
  },

  toggleAssignmentStatus: async (id) => {
    const currentAssignment = get().assignments.find(a => a.id === id)
    if (!currentAssignment) return
    
    const newStatus = currentAssignment.status === 'Prelim' ? 'Final' : 'Prelim'
    const assignment = await assignmentsAPI.update(id, { status: newStatus })
    
    set(state => ({
      assignments: state.assignments.map(a => a.id === id ? assignment : a)
    }))
  },

  deleteAssignment: async (id) => {
    await assignmentsAPI.delete(id)
    set(state => ({
      assignments: state.assignments.filter(a => a.id !== id)
    }))
  },

  // WebSocket connection
  connectWebSocket: () => {
    // Use secure WebSocket (wss://) when the page is loaded over HTTPS
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws`)
    
    ws.onopen = () => {
      console.log('WebSocket connected')
      set({ wsConnected: true, ws })
    }

    ws.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data)
        console.log('WebSocket message:', message)
        
        // Handle different message types
        switch (message.type) {
          case 'project:created':
          case 'project:updated':
            set(state => {
              const exists = state.projects.some(p => p.id === message.data.id)
              if (exists) {
                return {
                  projects: state.projects.map(p => 
                    p.id === message.data.id ? message.data : p
                  )
                }
              } else {
                return { projects: [...state.projects, message.data] }
              }
            })
            break
            
          case 'project:archived':
            set(state => ({
              projects: state.projects.map(p => p.id === message.data.id ? message.data : p)
            }))
            break
            
          case 'project:deleted':
            set(state => ({
              projects: state.projects.filter(p => p.id !== message.data.id),
              assignments: state.assignments.filter(a => a.projectId !== message.data.id)
            }))
            break
            
          case 'person:created':
          case 'person:updated':
            set(state => {
              // Preserve computedAvailability from server
              const personData = message.data as PersonWithAvailability
              const exists = state.people.some(p => p.id === personData.id)
              if (exists) {
                return {
                  people: state.people.map(p => 
                    p.id === personData.id ? personData : p
                  )
                }
              } else {
                return { people: [...state.people, personData] }
              }
            })
            break
            
          case 'person:deactivated':
            set(state => ({
              people: state.people.filter(p => p.id !== message.data.id)
            }))
            break
            
          case 'assignment:created':
          case 'assignment:updated':
            set(state => {
              const exists = state.assignments.some(a => a.id === message.data.id)
              if (exists) {
                return {
                  assignments: state.assignments.map(a => 
                    a.id === message.data.id ? message.data : a
                  )
                }
              } else {
                return { assignments: [...state.assignments, message.data] }
              }
            })
            break
            
          case 'assignment:deleted':
            set(state => ({
              assignments: state.assignments.filter(a => a.id !== message.data.id)
            }))
            break
        }
      } catch (error) {
        console.error('Failed to parse WebSocket message:', error)
      }
    }

    ws.onclose = () => {
      console.log('WebSocket disconnected')
      set({ wsConnected: false, ws: null })
      
      // Attempt to reconnect after 3 seconds
      setTimeout(() => {
        if (!get().wsConnected) {
          get().connectWebSocket()
        }
      }, 3000)
    }

    ws.onerror = (error) => {
      console.error('WebSocket error:', error)
    }
  },

  disconnectWebSocket: () => {
    const { ws } = get()
    if (ws) {
      ws.close()
      set({ ws: null, wsConnected: false })
    }
  }
}))

export default useBoardStore