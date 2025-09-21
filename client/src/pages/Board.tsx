import { useEffect, useState } from 'react'
import {
  DndContext,
  DragOverlay,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragStartEvent,
  DragEndEvent,
  DragOverEvent,
  UniqueIdentifier
} from '@dnd-kit/core'
import {
  sortableKeyboardCoordinates
} from '@dnd-kit/sortable'
import { useAuth } from '../state/useAuth'
import useBoardStore, { PersonWithAvailability } from '../state/useBoardStore'
import TopBar from '../components/TopBar'
import ProjectCard from '../components/ProjectCard'
import PersonCard from '../components/PersonCard'
import ActivePanel from '../components/ActivePanel'
import CompletePanel from '../components/CompletePanel'
import AssignmentModal from '../components/AssignmentModal'
import DeleteRoleConfirmationModal from '../components/DeleteRoleConfirmationModal'
import DroppableLane from '../components/DroppableLane'
import { Project, Assignment } from '../../../server/models'

interface DragData {
  type: 'project' | 'person'
  item: Project | PersonWithAvailability
  fromLane: string
}

export default function Board() {
  const { user } = useAuth()
  const { 
    projects, 
    people, 
    assignments, 
    loading,
    loadData,
    connectWebSocket,
    disconnectWebSocket,
    updateProject,
    movePerson,
    deleteProjectRole,
    addProjectRole
  } = useBoardStore()

  const [activeDragData, setActiveDragData] = useState<DragData | null>(null)
  const [overId, setOverId] = useState<UniqueIdentifier | null>(null)
  const [processingAssignment, setProcessingAssignment] = useState(false)
  const [assignmentModal, setAssignmentModal] = useState<{
    isOpen: boolean
    person: PersonWithAvailability | null
    project: Project | null
  }>({ isOpen: false, person: null, project: null })


  const [deleteRoleModal, setDeleteRoleModal] = useState<{
    isOpen: boolean
    project: Project | null
    roleIndex: number
    roleAssignments: Assignment[]
  }>({ isOpen: false, project: null, roleIndex: -1, roleAssignments: [] })

  // Manage drawer expansion states
  const [isActiveExpanded, setIsActiveExpanded] = useState(true)
  const [isCompleteExpanded, setIsCompleteExpanded] = useState(false)

  const isScheduler = user?.role === 'Admin' || user?.role === 'Scheduler'
  const canDrag = isScheduler

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  )

  useEffect(() => {
    loadData()
    connectWebSocket()
    
    return () => {
      disconnectWebSocket()
    }
  }, [])

  // Filter projects by state and priority
  // Backlog projects: Not active and not completed (shown in priority lanes)
  const backlogProjects = projects.filter(p => !p.activeAt && !p.completedAt && !p.archivedAt)
  const futureProjects = backlogProjects.filter(p => p.priority === 'Future')
  const nearTermProjects = backlogProjects.filter(p => p.priority === 'NearTerm')
  const immediateProjects = backlogProjects.filter(p => p.priority === 'Immediate')
  
  // Active projects: Started but not completed
  const activeProjects = projects.filter(p => p.activeAt && !p.completedAt && !p.archivedAt)
  
  // Completed projects: Finished (including archived for backward compatibility)
  const completedProjects = projects.filter(p => p.completedAt || p.archivedAt)

  // Function to map titles to sort order
  const getTitleSortOrder = (title: string): number => {
    const titleLower = title.toLowerCase()
    if (titleLower.includes('director')) return 1
    if (titleLower.includes('manager')) return 2
    if (titleLower.includes('supervisor')) return 3
    if (titleLower.includes('senior')) return 4
    if (titleLower.includes('associate')) return 5
    return 6 // For any other titles
  }

  // Sort people by title hierarchy
  const sortByTitle = (a: PersonWithAvailability, b: PersonWithAvailability): number => {
    const aOrder = getTitleSortOrder(a.title)
    const bOrder = getTitleSortOrder(b.title)
    if (aOrder !== bOrder) {
      return aOrder - bOrder
    }
    // If same title level, sort alphabetically by name
    return a.name.localeCompare(b.name)
  }

  // Sort people by earliest availability date for fully utilized lane
  const sortByAvailabilityDate = (a: PersonWithAvailability, b: PersonWithAvailability): number => {
    // If both have earliest availability dates, sort by date (earliest first)
    if (a.computedAvailability?.earliestAvailabilityDate && b.computedAvailability?.earliestAvailabilityDate) {
      return new Date(a.computedAvailability.earliestAvailabilityDate).getTime() - 
             new Date(b.computedAvailability.earliestAvailabilityDate).getTime()
    }
    // If only a has a date, a comes first
    if (a.computedAvailability?.earliestAvailabilityDate) return -1
    // If only b has a date, b comes first
    if (b.computedAvailability?.earliestAvailabilityDate) return 1
    // If neither has dates, fall back to title sorting
    return sortByTitle(a, b)
  }

  // Filter people by availability - use server's computed availability if available
  const immediatePeople = people.filter(p => {
    if (!p.active) return false
    
    // Use server's computed availability if available
    if (p.computedAvailability) {
      return p.computedAvailability.availabilityCategory === 'Immediate'
    }
    
    // Fallback to original logic for backward compatibility
    if (p.availability === 'Immediate' || p.availability === 'ThisDOW') {
      return true
    }
    
    // Also include people who are becoming available very soon (within 3 days)
    if (p.nextAvailableAt) {
      const daysUntilAvailable = Math.ceil((new Date(p.nextAvailableAt).getTime() - Date.now()) / (1000 * 60 * 60 * 24))
      if (daysUntilAvailable <= 3 && daysUntilAvailable > 0) {
        return true
      }
    }
    
    return false
  }).sort(sortByTitle)
  
  const nearTermPeople = people.filter(p => {
    if (!p.active) return false
    
    // Use server's computed availability if available
    if (p.computedAvailability) {
      return p.computedAvailability.availabilityCategory === 'NearTerm'
    }
    
    // Fallback to original logic for backward compatibility
    if (p.availability === 'NextDOW') {
      return true
    }
    
    // Include people becoming available within 14 days but more than 3 days out
    if (p.nextAvailableAt) {
      const daysUntilAvailable = Math.ceil((new Date(p.nextAvailableAt).getTime() - Date.now()) / (1000 * 60 * 60 * 24))
      if (daysUntilAvailable > 3 && daysUntilAvailable <= 14) {
        return true
      }
    }
    
    return false
  }).sort(sortByTitle)
  
  const fullyUtilizedPeople = people.filter(p => {
    if (!p.active) return false
    
    // Use server's computed availability if available
    if (p.computedAvailability) {
      return p.computedAvailability.availabilityCategory === 'FullyUtilized'
    }
    
    // Fallback to original logic for backward compatibility
    if (p.availability === 'FullyUtilized') {
      // Exclude if they're becoming available within 14 days (they should be in near-term)
      if (p.nextAvailableAt) {
        const daysUntilAvailable = Math.ceil((new Date(p.nextAvailableAt).getTime() - Date.now()) / (1000 * 60 * 60 * 24))
        if (daysUntilAvailable <= 14 && daysUntilAvailable > 0) {
          return false
        }
      }
      return true
    }
    
    return false
  }).sort(sortByAvailabilityDate) // Sort by earliest availability date instead of title

  const lanes = [
    {
      id: 'future-projects',
      title: 'Projects — Future',
      gradient: 'from-violet-500 to-sky-500',
      items: futureProjects,
      type: 'project' as const,
      accepts: ['project'],
      priority: 'Future'
    },
    {
      id: 'nearterm-projects',
      title: 'Projects — Near-term',
      gradient: 'from-orange-500 to-pink-500',
      items: nearTermProjects,
      type: 'project' as const,
      accepts: ['project'],
      priority: 'NearTerm'
    },
    {
      id: 'immediate-projects',
      title: 'Projects — Immediate',
      gradient: 'from-red-500 to-rose-500',
      items: immediateProjects,
      type: 'project' as const,
      accepts: ['project'],
      priority: 'Immediate'
    },
    {
      id: 'immediate-people',
      title: 'People — Immediate/This Week',
      gradient: 'from-teal-500 to-cyan-500',
      items: immediatePeople,
      type: 'person' as const,
      accepts: ['person'],
      availability: 'Immediate'
    },
    {
      id: 'nearterm-people',
      title: 'People — Near-term (1-2 weeks)',
      gradient: 'from-sky-500 to-green-500',
      items: nearTermPeople,
      type: 'person' as const,
      accepts: ['person'],
      availability: 'NextDOW'
    },
    {
      id: 'fully-utilized',
      title: 'People — Fully Utilized',
      gradient: 'from-gray-500 to-slate-500',
      items: fullyUtilizedPeople,
      type: 'person' as const,
      accepts: ['person'],
      availability: 'FullyUtilized'
    }
  ]

  const handleDragStart = (event: DragStartEvent) => {
    const { active } = event
    const activeData = active.data.current as DragData | undefined
    
    if (activeData) {
      setActiveDragData(activeData)
    }
  }

  const handleDragOver = (event: DragOverEvent) => {
    const { over } = event
    setOverId(over?.id || null)
  }

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event
    
    if (!over || !activeDragData) {
      setActiveDragData(null)
      setOverId(null)
      return
    }

    const activeData = active.data.current as DragData
    const overData = over.data.current

    // INSTANT UI UPDATES - No awaiting for immediate feedback!
    
    // Check if dropping person on project for assignment
    if (activeData.type === 'person' && overData?.type === 'project') {
      // Prevent duplicate processing
      if (processingAssignment) return
      
      const person = activeData.item as PersonWithAvailability
      const project = overData.item as Project
      
      // Store original state for potential reversion
      const originalAvailability = person.availability
      const originalAvailabilityDOW = person.availabilityDOW
      
      // Automatic assignment creation based on person's title
      const titleToRoleMapping: Record<string, string> = {
        'Director': 'Director',
        'Manager': 'Manager',
        'Supervisor': 'Supervisor',
        'Senior Associate': 'Senior',
        'Senior': 'Senior',
        'Associate': 'Associate'
      }
      
      // Get the role based on person's title
      let matchedRole: string | null = null
      for (const [title, role] of Object.entries(titleToRoleMapping)) {
        if (person.title.includes(title)) {
          matchedRole = role
          break
        }
      }
      
      if (matchedRole) {
        // Check if this person is already assigned to this project in this role
        const existingPersonAssignment = assignments.find(
          a => a.projectId === project.id && 
               a.personId === person.id && 
               a.roleOnProject === matchedRole
        )
        
        if (!existingPersonAssignment) {
          setProcessingAssignment(true)
          
          // Check if the project has this role available
          const projectRole = project.requiredRoles.find(r => r.role === matchedRole)
          
          if (projectRole) {
            // Check how many assignments already exist for this role
            const existingRoleAssignments = assignments.filter(
              a => a.projectId === project.id && a.roleOnProject === matchedRole
            ).length
            
            if (existingRoleAssignments < projectRole.slots) {
              // There are open slots, fill one
              const allocationPct = matchedRole === 'Director' ? 33 : 100
              
              // INSTANT: Create assignment optimistically
              const tempAssignment = useBoardStore.getState().optimisticallyCreateAssignment({
                projectId: project.id,
                personId: person.id,
                roleOnProject: matchedRole,
                status: 'Prelim',
                allocationPct,
                startDate: new Date().toISOString(),
                expectedEndDate: undefined
              })
              
              // INSTANT: Move person if 100% allocated
              if (allocationPct === 100) {
                useBoardStore.getState().optimisticallyMovePerson(person.id, 'FullyUtilized')
              }
              
              // BACKGROUND: Sync with server (non-blocking)
              setTimeout(async () => {
                try {
                  await useBoardStore.getState().createAssignment({
                    projectId: project.id,
                    personId: person.id,
                    roleOnProject: matchedRole!,
                    status: 'Prelim',
                    allocationPct,
                    startDate: new Date(),
                    expectedEndDate: undefined
                  })
                  
                  // Replace temp assignment with real one
                  useBoardStore.getState().revertAssignmentCreation(tempAssignment.id)
                  
                  if (allocationPct === 100) {
                    await useBoardStore.getState().movePerson(person.id, 'FullyUtilized')
                  }
                } catch (error) {
                  console.error('Failed to create assignment:', error)
                  // Revert optimistic changes
                  useBoardStore.getState().revertAssignmentCreation(tempAssignment.id)
                  if (allocationPct === 100) {
                    useBoardStore.getState().revertPersonMove(person.id, originalAvailability, originalAvailabilityDOW, (person as PersonWithAvailability).computedAvailability)
                  }
                } finally {
                  setProcessingAssignment(false)
                }
              }, 0)
            } else {
              // No open slots, create a new position and fill it
              const allocationPct = matchedRole === 'Director' ? 33 : 100
              
              // First add a new slot for this role
              try {
                await addProjectRole(project.id, matchedRole, 1)
                
                // Then create the assignment
                const tempAssignment = useBoardStore.getState().optimisticallyCreateAssignment({
                  projectId: project.id,
                  personId: person.id,
                  roleOnProject: matchedRole,
                  status: 'Prelim',
                  allocationPct,
                  startDate: new Date().toISOString(),
                  expectedEndDate: undefined
                })
                
                // INSTANT: Move person if 100% allocated
                if (allocationPct === 100) {
                  useBoardStore.getState().optimisticallyMovePerson(person.id, 'FullyUtilized')
                }
                
                // BACKGROUND: Sync with server
                setTimeout(async () => {
                  try {
                    await useBoardStore.getState().createAssignment({
                      projectId: project.id,
                      personId: person.id,
                      roleOnProject: matchedRole!,
                      status: 'Prelim',
                      allocationPct,
                      startDate: new Date(),
                      expectedEndDate: undefined
                    })
                    
                    // Replace temp assignment with real one
                    useBoardStore.getState().revertAssignmentCreation(tempAssignment.id)
                    
                    if (allocationPct === 100) {
                      await useBoardStore.getState().movePerson(person.id, 'FullyUtilized')
                    }
                  } catch (error) {
                    console.error('Failed to create assignment:', error)
                    // Revert optimistic changes
                    useBoardStore.getState().revertAssignmentCreation(tempAssignment.id)
                    if (allocationPct === 100) {
                      useBoardStore.getState().revertPersonMove(person.id, originalAvailability, originalAvailabilityDOW, (person as PersonWithAvailability).computedAvailability)
                    }
                  } finally {
                    setProcessingAssignment(false)
                  }
                }, 0)
              } catch (error) {
                console.error('Failed to add project role:', error)
                setProcessingAssignment(false)
              }
            }
          } else {
            // No role exists for this person's level, create it
            const allocationPct = matchedRole === 'Director' ? 33 : 100
            
            // Create a new role slot for this person's level
            try {
              await addProjectRole(project.id, matchedRole, 1)
              
              // Then create the assignment
              const tempAssignment = useBoardStore.getState().optimisticallyCreateAssignment({
                projectId: project.id,
                personId: person.id,
                roleOnProject: matchedRole,
                status: 'Prelim',
                allocationPct,
                startDate: new Date().toISOString(),
                expectedEndDate: undefined
              })
              
              // INSTANT: Move person if 100% allocated
              if (allocationPct === 100) {
                useBoardStore.getState().optimisticallyMovePerson(person.id, 'FullyUtilized')
              }
              
              // BACKGROUND: Sync with server
              setTimeout(async () => {
                try {
                  await useBoardStore.getState().createAssignment({
                    projectId: project.id,
                    personId: person.id,
                    roleOnProject: matchedRole!,
                    status: 'Prelim',
                    allocationPct,
                    startDate: new Date(),
                    expectedEndDate: undefined
                  })
                  
                  // Replace temp assignment with real one
                  useBoardStore.getState().revertAssignmentCreation(tempAssignment.id)
                  
                  if (allocationPct === 100) {
                    await useBoardStore.getState().movePerson(person.id, 'FullyUtilized')
                  }
                } catch (error) {
                  console.error('Failed to create assignment:', error)
                  // Revert optimistic changes
                  useBoardStore.getState().revertAssignmentCreation(tempAssignment.id)
                  if (allocationPct === 100) {
                    useBoardStore.getState().revertPersonMove(person.id, originalAvailability, originalAvailabilityDOW, (person as PersonWithAvailability).computedAvailability)
                  }
                } finally {
                  setProcessingAssignment(false)
                }
              }, 0)
            } catch (error) {
              console.error('Failed to add project role:', error)
              setProcessingAssignment(false)
            }
          }
        }
      }
    }
    // Check if dropping on a lane
    else if (overData?.isLane) {
      const targetLane = lanes.find(l => l.id === over.id)
      
      if (targetLane && targetLane.accepts.includes(activeData.type)) {
        if (activeData.type === 'project') {
          const project = activeData.item as Project
          if (targetLane.priority && project.priority !== targetLane.priority) {
            // INSTANT: Update project priority
            useBoardStore.getState().optimisticallyUpdateProject(project.id, { priority: targetLane.priority as any })
            
            // BACKGROUND: Sync with server
            setTimeout(async () => {
              try {
                await updateProject(project.id, { priority: targetLane.priority })
              } catch (error) {
                console.error('Failed to update project:', error)
                // Revert optimistic change
                useBoardStore.getState().revertProjectUpdate(project.id, project)
              }
            }, 0)
          }
        } else if (activeData.type === 'person') {
          const person = activeData.item as PersonWithAvailability
          if (targetLane.availability && person.availability !== targetLane.availability) {
            // INSTANT: Move person
            useBoardStore.getState().optimisticallyMovePerson(person.id, targetLane.availability)
            
            // BACKGROUND: Sync with server
            setTimeout(async () => {
              try {
                await movePerson(person.id, targetLane.availability)
              } catch (error) {
                console.error('Failed to move person:', error)
                // Revert optimistic change
                useBoardStore.getState().revertPersonMove(person.id, person.availability, person.availabilityDOW, person.computedAvailability)
              }
            }, 0)
          }
        }
      }
    }
    // Check if dropping onto same type (project on project, person on person)
    else if (overData?.type === activeData.type) {
      // Find which lane the target item belongs to
      const targetLane = lanes.find(l => l.items.some(i => i.id === over.id))
      
      if (targetLane && targetLane.accepts.includes(activeData.type)) {
        // Check if it's a cross-lane move (not just reordering within same lane)
        const sourceLane = activeDragData.fromLane
        
        if (targetLane.id !== sourceLane) {
          if (activeData.type === 'project') {
            const project = activeData.item as Project
            if (targetLane.priority && project.priority !== targetLane.priority) {
              // INSTANT: Update project priority
              useBoardStore.getState().optimisticallyUpdateProject(project.id, { priority: targetLane.priority as any })
              
              // BACKGROUND: Sync with server
              setTimeout(async () => {
                try {
                  await updateProject(project.id, { priority: targetLane.priority })
                } catch (error) {
                  console.error('Failed to update project:', error)
                  // Revert optimistic change
                  useBoardStore.getState().revertProjectUpdate(project.id, project)
                }
              }, 0)
            }
          } else if (activeData.type === 'person') {
            const person = activeData.item as PersonWithAvailability
            if (targetLane.availability && person.availability !== targetLane.availability) {
              // INSTANT: Move person
              useBoardStore.getState().optimisticallyMovePerson(person.id, targetLane.availability)
              
              // BACKGROUND: Sync with server
              setTimeout(async () => {
                try {
                  await movePerson(person.id, targetLane.availability)
                } catch (error) {
                  console.error('Failed to move person:', error)
                  // Revert optimistic change
                  useBoardStore.getState().revertPersonMove(person.id, person.availability, person.availabilityDOW, person.computedAvailability)
                }
              }, 0)
            }
          }
        }
        // If same lane, this would be reordering within the lane
        // Reordering logic could be implemented here in the future if needed
      }
    }

    setActiveDragData(null)
    setOverId(null)
  }

  const handleDragCancel = () => {
    setActiveDragData(null)
    setOverId(null)
  }

  // Role management handlers

  const handleDeleteRole = (projectId: string, roleIndex: number, roleAssignments: Assignment[]) => {
    const project = projects.find(p => p.id === projectId)
    if (project) {
      setDeleteRoleModal({ 
        isOpen: true, 
        project, 
        roleIndex, 
        roleAssignments 
      })
    }
  }


  const confirmDeleteRole = async (projectId: string, roleIndex: number, deleteAssignments: boolean) => {
    await deleteProjectRole(projectId, roleIndex, deleteAssignments)
  }

  // Helper function to get person name by ID
  const getPersonName = (personId: string): string => {
    const person = people.find(p => p.id === personId)
    return person ? person.name : 'Unknown'
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-xl text-gray-600">Loading board...</div>
      </div>
    )
  }

  return (
    <DndContext
      sensors={canDrag ? sensors : []}
      collisionDetection={closestCenter}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
      onDragCancel={handleDragCancel}
    >
      <div className="min-h-screen bg-gray-50 relative">
        <TopBar />
        
        <div className="relative">
          
          {/* Main board container */}
          <div className="overflow-x-visible md:overflow-x-auto pb-8">
            <div className="flex flex-wrap md:flex-nowrap gap-2 p-4 sm:gap-3 sm:p-5 md:gap-4 md:p-6">
              {lanes.map(lane => (
                <DroppableLane
                  key={lane.id}
                  id={lane.id}
                  title={lane.title}
                  gradient={lane.gradient}
                  items={lane.items}
                  type={lane.type}
                  accepts={lane.accepts}
                  assignments={assignments}
                  projects={projects}
                  canDrag={canDrag}
                  activeDragData={activeDragData}
                  overId={overId ? String(overId) : null}
                  onDeleteRole={handleDeleteRole}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Active Projects Panel - Always visible */}
        <ActivePanel 
          activeProjects={activeProjects}
          assignments={assignments}
          onDeleteRole={handleDeleteRole}
          isExpanded={isActiveExpanded}
          setIsExpanded={setIsActiveExpanded}
          isCompleteExpanded={isCompleteExpanded}
        />

        {/* Completed Projects Panel - Always visible */}
        <CompletePanel 
          completedProjects={completedProjects}
          assignments={assignments}
          onDeleteRole={handleDeleteRole}
          isExpanded={isCompleteExpanded}
          setIsExpanded={setIsCompleteExpanded}
        />

        {/* Assignment Modal */}
        {assignmentModal.person && assignmentModal.project && (
          <AssignmentModal
            isOpen={assignmentModal.isOpen}
            onClose={() => setAssignmentModal({ isOpen: false, person: null, project: null })}
            person={assignmentModal.person}
            project={assignmentModal.project}
          />
        )}


        {/* Delete Role Confirmation Modal */}
        {deleteRoleModal.project && (
          <DeleteRoleConfirmationModal
            isOpen={deleteRoleModal.isOpen}
            onClose={() => setDeleteRoleModal({ isOpen: false, project: null, roleIndex: -1, roleAssignments: [] })}
            project={deleteRoleModal.project}
            roleIndex={deleteRoleModal.roleIndex}
            roleAssignments={deleteRoleModal.roleAssignments}
            onConfirmDelete={confirmDeleteRole}
            getPersonName={getPersonName}
          />
        )}

        {/* Drag Overlay */}
        <DragOverlay>
          {activeDragData && (
            <div className="opacity-80 rotate-2 shadow-2xl">
              {activeDragData.type === 'project' ? (
                <ProjectCard
                  project={activeDragData.item as Project}
                  assignments={assignments.filter(a => a.projectId === activeDragData.item.id)}
                  isDraggable={false}
                  fromLane=""
                />
              ) : (
                <PersonCard
                  person={activeDragData.item as PersonWithAvailability}
                  assignments={assignments.filter(a => a.personId === activeDragData.item.id)}
                  projects={projects}
                  isDraggable={false}
                  fromLane=""
                />
              )}
            </div>
          )}
        </DragOverlay>
      </div>
    </DndContext>
  )
}