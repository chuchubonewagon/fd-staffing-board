import { useState, useRef, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { useSortable } from '@dnd-kit/sortable'
import { useDroppable } from '@dnd-kit/core'
import { CSS } from '@dnd-kit/utilities'
import { Project, Assignment } from '../../../server/models'
import useBoardStore from '../state/useBoardStore'
import { useAuth } from '../state/useAuth'
import NotesModal from './NotesModal'
import NewProjectModal from './NewProjectModal'

interface ProjectCardProps {
  project: Project
  assignments: Assignment[]
  isDraggable?: boolean
  fromLane?: string
  onDeleteRole?: (projectId: string, roleIndex: number, roleAssignments: Assignment[]) => void
  compact?: boolean
}

export default function ProjectCard({ project, assignments, isDraggable = false, fromLane = '', onDeleteRole, compact = false }: ProjectCardProps) {
  const { user } = useAuth()
  const { people, createQuickAssignment, updateAssignment, toggleAssignmentStatus, deleteAssignment, markProjectFullyStaffed, markProjectActive, markProjectComplete, addProjectRole, updateProjectNotes, unarchiveProject } = useBoardStore()
  const isScheduler = user?.role === 'Admin' || user?.role === 'Scheduler'
  
  // Add null safety check for project
  if (!project) {
    return null
  }
  
  const [activeDropdown, setActiveDropdown] = useState<string | null>(null)
  const [dropdownPosition, setDropdownPosition] = useState<{ top: number; left: number } | null>(null)
  const buttonRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const [editingAllocation, setEditingAllocation] = useState<string | null>(null)
  const [isHovered, setIsHovered] = useState(false)
  const [showNotesModal, setShowNotesModal] = useState(false)
  const [showNotesTooltip, setShowNotesTooltip] = useState(false)
  const [showEditModal, setShowEditModal] = useState(false)
  
  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node
      
      // Check if clicked element is the dropdown or inside the dropdown
      const dropdownElement = document.querySelector('[data-dropdown-portal]')
      const isDropdownClick = dropdownElement?.contains(target)
      
      // Check if clicked on any of the dropdown trigger buttons
      const isButtonClick = Object.values(buttonRefs.current).some(button => 
        button?.contains(target)
      )
      
      // Close dropdown if clicked outside both dropdown and buttons
      if (!isDropdownClick && !isButtonClick && activeDropdown) {
        setActiveDropdown(null)
        setDropdownPosition(null)
      }
    }
    
    // Add event listener when dropdown is active
    if (activeDropdown) {
      document.addEventListener('mousedown', handleClickOutside)
      return () => document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [activeDropdown])
  
  // Check if this is a compact card (Future projects or when compact prop is true)
  const isCompactCard = project.priority === 'Future' || compact
  const shouldShowTeam = !isCompactCard || isHovered

  const {
    attributes,
    listeners,
    setNodeRef: setSortableRef,
    transform,
    transition,
    isDragging
  } = useSortable({
    id: project.id,
    data: {
      type: 'project',
      item: project,
      fromLane
    },
    disabled: !isDraggable
  })

  // Also make the project droppable to accept people
  const { setNodeRef: setDroppableRef, isOver } = useDroppable({
    id: `project-drop-${project.id}`,
    data: {
      type: 'project',
      item: project
    }
  })

  // Combine refs
  const setNodeRef = (node: HTMLElement | null) => {
    setSortableRef(node)
    setDroppableRef(node)
  }

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    cursor: isDragging ? 'grabbing' : isDraggable ? 'grab' : 'default'
  }

  // Calculate staffing percentage based on filled positions vs required positions
  const totalRequiredPositions = (project.requiredRoles || []).reduce((sum, role) => {
    return sum + role.slots
  }, 0)
  
  // Count filled positions respecting per-role slot limits
  const filledPositions = (project.requiredRoles || []).reduce((sum, role) => {
    // Count assignments for this specific role
    const roleAssignments = assignments.filter(a => a.roleOnProject === role.role)
    // Cap at the role's slot limit
    const filledForRole = Math.min(roleAssignments.length, role.slots)
    return sum + filledForRole
  }, 0)
  
  // Calculate the staffing percentage and clamp to [0, 100]
  const rawPercentage = totalRequiredPositions > 0 
    ? Math.round((filledPositions / totalRequiredPositions) * 100)
    : 0
  const staffingPercentage = Math.min(100, Math.max(0, rawPercentage))

  // Get staffing color for the bar
  const getStaffingBarColor = (percentage: number) => {
    if (percentage === 0) return 'bg-gray-300'
    if (percentage <= 25) return 'bg-red-500'
    if (percentage <= 50) return 'bg-orange-500'
    if (percentage < 100) return 'bg-blue-500'
    return 'bg-green-500'
  }

  // Get staffing text color
  const getStaffingTextColor = (percentage: number) => {
    if (percentage === 0) return 'text-gray-600'
    if (percentage <= 25) return 'text-red-700'
    if (percentage <= 50) return 'text-orange-700'
    if (percentage < 100) return 'text-blue-700'
    return 'text-green-700'
  }

  // Helper function to abbreviate role names
  const getAbbreviatedRole = (role: string): string => {
    const abbreviations: Record<string, string> = {
      'Director': 'Dir',
      'Manager': 'Man',
      'Supervisor': 'Sup',
      'Senior': 'Sen',
      'Associate': 'Asc'
    }
    return abbreviations[role] || role
  }

  // Get available people for assignment, organized by role level
  const getOrganizedAvailablePeople = (targetRole: string) => {
    const availablePeople = people.filter(p => p.active)
    
    // Group people by their title/role
    const peopleByRole: Record<string, typeof availablePeople> = {
      'Director': [],
      'Manager': [],
      'Supervisor': [],
      'Senior': [],
      'Associate': [],
      'Other': []
    }
    
    availablePeople.forEach(person => {
      if (peopleByRole[person.title]) {
        peopleByRole[person.title].push(person)
      } else {
        peopleByRole['Other'].push(person)
      }
    })
    
    // Sort people alphabetically by first name within each role
    Object.keys(peopleByRole).forEach(role => {
      peopleByRole[role].sort((a, b) => {
        // Extract first name from full name (assumes "FirstName LastName" format)
        const aFirstName = (a.name || '').split(' ')[0] || ''
        const bFirstName = (b.name || '').split(' ')[0] || ''
        return aFirstName.localeCompare(bFirstName)
      })
    })
    
    // Create ordered list with target role first
    const orderedRoles = ['Director', 'Manager', 'Supervisor', 'Senior', 'Associate']
    const targetIndex = orderedRoles.indexOf(targetRole)
    
    if (targetIndex !== -1) {
      // Move target role to the front
      orderedRoles.splice(targetIndex, 1)
      orderedRoles.unshift(targetRole)
    }
    
    // Build the final organized list with headers
    const organizedList: Array<{ type: 'header' | 'person', label?: string, person?: typeof availablePeople[0] }> = []
    
    orderedRoles.forEach(role => {
      if (peopleByRole[role].length > 0) {
        // Add header
        organizedList.push({ 
          type: 'header', 
          label: role === targetRole ? `${role}s (Matching Role)` : `${role}s` 
        })
        // Add people for this role
        peopleByRole[role].forEach(person => {
          organizedList.push({ type: 'person', person })
        })
      }
    })
    
    // Add "Other" section if there are any
    if (peopleByRole['Other'].length > 0) {
      organizedList.push({ type: 'header', label: 'Other' })
      peopleByRole['Other'].forEach(person => {
        organizedList.push({ type: 'person', person })
      })
    }
    
    return organizedList
  }

  // Handle quick assignment
  const handleQuickAssignment = async (role: string, personId: string) => {
    try {
      const defaultPct = role.toLowerCase() === 'director' ? 33 : 100
      await createQuickAssignment(project.id, personId, role, defaultPct)
      setActiveDropdown(null)
    } catch (error) {
      console.error('Failed to create assignment:', error)
    }
  }

  // Handle allocation percentage update
  const handleAllocationUpdate = async (assignmentId: string, newPct: number) => {
    try {
      await updateAssignment(assignmentId, { allocationPct: newPct })
      setEditingAllocation(null)
    } catch (error) {
      console.error('Failed to update allocation:', error)
    }
  }

  // Handle assignment deletion
  const handleDeleteAssignment = async (assignmentId: string) => {
    try {
      await deleteAssignment(assignmentId)
    } catch (error) {
      console.error('Failed to delete assignment:', error)
    }
  }

  // Handle mark active
  const handleMarkActive = async () => {
    if (!isScheduler) return
    
    // Check if project already has an end date
    if (project.plannedCompletionDate) {
      // Project already has end date, proceed with activation
      try {
        await markProjectActive(project.id, project.plannedCompletionDate)
      } catch (error) {
        console.error('Failed to mark project active:', error)
      }
    } else {
      // Project needs an end date before activation
      const plannedCompletionDate = window.prompt('This project requires an end date before it can be activated.\nEnter project end date (format: YYYY-MM-DD):')
      if (!plannedCompletionDate) return // User cancelled
      
      try {
        await markProjectActive(project.id, plannedCompletionDate)
      } catch (error) {
        console.error('Failed to mark project active:', error)
      }
    }
  }

  // Handle mark complete
  const handleMarkComplete = async () => {
    if (!isScheduler) return
    if (window.confirm('Mark this project as complete? This will remove all assignments.')) {
      try {
        await markProjectComplete(project.id)
      } catch (error) {
        console.error('Failed to mark project complete:', error)
      }
    }
  }

  // Handle mark fully staffed (deprecated but kept for backward compatibility)
  const handleMarkFullyStaffed = async () => {
    if (!isScheduler) return
    try {
      await markProjectFullyStaffed(project.id)
    } catch (error) {
      console.error('Failed to mark project fully staffed:', error)
    }
  }

  // Handle move to scheduling (unarchive)
  const handleMoveToScheduling = async () => {
    if (!isScheduler) return
    if (window.confirm('Move this project back to scheduling? This will remove it from active/completed status.')) {
      try {
        await unarchiveProject(project.id)
      } catch (error) {
        console.error('Failed to move project to scheduling:', error)
      }
    }
  }

  // Determine project state
  const isBacklog = !project.activeAt && !project.completedAt && !project.archivedAt
  const isActive = !!project.activeAt && !project.completedAt && !project.archivedAt
  const isCompleted = !!project.completedAt && !project.archivedAt  // completed but not archived
  const isArchived = !!project.archivedAt  // archived (may also have completedAt)

  // Predefined roles for quick adding
  const predefinedRoles = ['Director', 'Manager', 'Supervisor', 'Senior', 'Associate']

  // Helper function to format name as FirstName LastInitial
  const formatName = (name: string): string => {
    const parts = name.trim().split(' ')
    if (parts.length === 1) return parts[0]
    const firstName = parts[0]
    const lastName = parts[parts.length - 1]
    const lastTwoLetters = lastName.length >= 2 ? lastName.substring(0, 2) : lastName
    return `${firstName} ${lastTwoLetters}.`
  }

  // Get role button color based on whether role exists
  const getRoleButtonColor = (role: string): string => {
    const hasRole = (project.requiredRoles || []).some(r => r.role === role)
    if (hasRole) {
      return 'bg-purple-50 text-purple-600 hover:bg-purple-100 border-purple-200'
    }
    return 'bg-blue-50 text-blue-600 hover:bg-blue-100 border-blue-200'
  }


  return (
    <div 
      ref={setNodeRef}
      style={style}
      className={`bg-white rounded-lg shadow-sm border border-gray-200 p-3 hover:shadow-md transition-all ${
        isDragging ? 'ring-2 ring-blue-500' : ''
      } ${isOver ? 'ring-2 ring-teal-500 bg-teal-50' : ''}`}
      {...(isDraggable ? { ...attributes, ...listeners } : {})}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* Compact Header Row */}
      <div className="flex items-start justify-between mb-2">
        <div className="flex-1 min-w-0">
          {/* First line: Client name (bold) + Project name (not bold) */}
          <div className="flex items-center gap-2">
            <h3 className="font-bold text-gray-900 text-sm truncate">{project.clientName}</h3>
            <p className="text-sm text-gray-900 truncate">{project.projectName}</p>
          </div>
          {/* Second line: Partner, Buy/Sell, Scope, Tags + State Transition Buttons */}
          <div className="flex items-center justify-between gap-2 mt-0.5 w-full">
            <div className="flex items-center gap-2">
              <span className="text-xs text-gray-600">{project.partnerName}</span>
              <span className="text-xs text-gray-500">•</span>
              <span className="text-xs text-gray-600">{project.side}</span>
              <span className="text-xs text-gray-500">•</span>
              <span className="text-xs text-gray-600">{project.scope}</span>
              {project.tags && project.tags.length > 0 && (
                <>
                  <span className="text-xs text-gray-500">•</span>
                  {project.tags.map((tag, index) => (
                    <span key={index} className="text-xs text-red-600 font-medium">{tag}</span>
                  ))}
                </>
              )}
              {/* Target end date for active projects */}
              {isActive && project.plannedCompletionDate && (
                <>
                  <span className="text-xs text-gray-500">•</span>
                  <span className="text-xs text-blue-600 font-medium">
                    Target: {new Date(project.plannedCompletionDate).toLocaleDateString()}
                  </span>
                </>
              )}
            </div>
            
            {/* State Transition Buttons - Right Aligned */}
            {isScheduler && !isDragging && (
              <div className="flex items-center gap-1">
                {/* Scheduling section projects: Only show "Active" button */}
                {isBacklog && (
                  <button
                    onClick={handleMarkActive}
                    className="text-xs px-2 py-1 bg-blue-50 text-blue-700 rounded hover:bg-blue-100 transition"
                    title="Mark as active/in process"
                  >
                    → Active
                  </button>
                )}
                
                {/* Active section projects: Show "Complete" and "Scheduling" buttons */}
                {isActive && (
                  <>
                    <button
                      onClick={handleMarkComplete}
                      className="text-xs px-2 py-1 bg-green-50 text-green-700 rounded hover:bg-green-100 transition"
                      title="Mark as complete and remove assignments"
                    >
                      ✓ Complete
                    </button>
                    <button
                      onClick={handleMoveToScheduling}
                      className="text-xs px-2 py-1 bg-yellow-50 text-yellow-700 rounded hover:bg-yellow-100 transition"
                      title="Move back to scheduling"
                    >
                      ← Scheduling
                    </button>
                  </>
                )}
                
                {/* Completed section projects: Show "Scheduling", "Active", and "Archive" buttons */}
                {isCompleted && (
                  <>
                    <button
                      onClick={handleMoveToScheduling}
                      className="text-xs px-2 py-1 bg-yellow-50 text-yellow-700 rounded hover:bg-yellow-100 transition"
                      title="Move back to scheduling"
                    >
                      ← Scheduling
                    </button>
                    <button
                      onClick={handleMarkActive}
                      className="text-xs px-2 py-1 bg-blue-50 text-blue-700 rounded hover:bg-blue-100 transition"
                      title="Mark as active/in process"
                    >
                      → Active
                    </button>
                    {staffingPercentage === 100 && (
                      <button
                        onClick={handleMarkFullyStaffed}
                        className="text-xs px-2 py-1 bg-gray-50 text-gray-700 rounded hover:bg-gray-100 transition"
                        title="Archive project"
                      >
                        Archive
                      </button>
                    )}
                  </>
                )}
                
                {/* Archived section projects: Show only "Scheduling" button */}
                {isArchived && (
                  <button
                    onClick={handleMoveToScheduling}
                    className="text-xs px-2 py-1 bg-yellow-50 text-yellow-700 rounded hover:bg-yellow-100 transition"
                    title="Move back to scheduling"
                  >
                    ← Scheduling
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1">
          {/* Edit Project button */}
          {isScheduler && !isDragging && (
            <button
              onClick={() => setShowEditModal(true)}
              className="text-gray-400 hover:text-gray-600 p-1"
              title="Edit project"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
              </svg>
            </button>
          )}
          {/* Notes button */}
          {isScheduler && !isDragging && (
            <div className="relative">
              <button
                onClick={() => setShowNotesModal(true)}
                onMouseEnter={() => setShowNotesTooltip(true)}
                onMouseLeave={() => setShowNotesTooltip(false)}
                className="text-gray-400 hover:text-gray-600 p-1"
                title="Edit notes"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                </svg>
              </button>
              {/* Notes tooltip */}
              {showNotesTooltip && project.notes && (
                <div className="absolute right-0 top-8 w-64 p-2 bg-gray-900 text-white text-xs rounded-lg shadow-lg z-50">
                  <div className="max-h-20 overflow-y-auto">
                    {project.notes.substring(0, 150)}
                    {project.notes.length > 150 && '...'}
                  </div>
                  <div className="absolute -top-1 right-2 w-2 h-2 bg-gray-900 transform rotate-45" />
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Staffing Bar Indicator */}
      <div className="mb-2">
        <div className="flex items-center gap-2">
          <span className={`text-xs font-medium ${getStaffingTextColor(staffingPercentage)}`}>
            {staffingPercentage}% Staffed
          </span>
          <div className="flex-1 bg-gray-200 rounded-full h-2 overflow-hidden">
            <div 
              className={`h-full transition-all duration-300 ${getStaffingBarColor(staffingPercentage)}`}
              style={{ width: `${staffingPercentage}%` }}
            />
          </div>
        </div>
      </div>


      {/* Compact Team Roles - Horizontal Layout */}
      <div 
        className={`space-y-2 ${activeDropdown ? 'overflow-visible' : 'overflow-hidden'} transition-all duration-300 ease-in-out ${shouldShowTeam ? 'max-h-96 opacity-100' : 'max-h-0 opacity-0'}`}
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-gray-700">Team:</span>
          {isScheduler && !isDragging && (
            <div className="flex gap-1">
              {predefinedRoles.map(role => (
                <button
                  key={role}
                  onClick={() => addProjectRole(project.id, role, 1)}
                  className={`text-xs px-1.5 py-0.5 rounded transition border ${getRoleButtonColor(role)}`}
                  title={`Add ${role} position`}
                >
                  +{getAbbreviatedRole(role)}
                </button>
              ))}
            </div>
          )}
        </div>
        
        {/* Compact Role Display */}
        <div className="flex flex-wrap gap-1">
          {(project.requiredRoles || []).map((role, idx) => {
            const roleAssignments = assignments.filter(a => a.roleOnProject === role.role)
            const roleKey = `${project.id}-${role.role}-${idx}`
            
            return (
              <div key={roleKey} className="flex items-center gap-1">
                <span className="text-xs font-medium text-gray-600">{getAbbreviatedRole(role.role)}:</span>
                
                {/* Filled slots */}
                {roleAssignments.slice(0, role.slots).map((assignment) => {
                  const person = people.find(p => p.id === assignment.personId)
                  const isEditing = editingAllocation === assignment.id
                  const isFinal = assignment.status === 'Final'
                  
                  // Color scheme based on status
                  const statusColors = isFinal 
                    ? 'bg-green-50 text-green-700 border-green-200 hover:bg-green-100'
                    : 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100'
                  
                  const textColor = isFinal ? 'text-green-700' : 'text-blue-700'
                  const pctColor = isFinal ? 'text-green-500' : 'text-blue-500'
                  
                  return (
                    <div key={assignment.id} className="relative">
                      {isEditing && isScheduler ? (
                        <select
                          value={assignment.allocationPct}
                          onChange={(e) => handleAllocationUpdate(assignment.id, Number(e.target.value))}
                          onBlur={() => setEditingAllocation(null)}
                          className="text-xs px-1.5 py-0.5 rounded border border-blue-300 bg-blue-50"
                          autoFocus
                        >
                          <option value={25}>25%</option>
                          <option value={33.3}>33.3%</option>
                          <option value={50}>50%</option>
                          <option value={75}>75%</option>
                          <option value={100}>100%</option>
                        </select>
                      ) : (
                        <div 
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs ${
                            statusColors
                          } ${
                            isScheduler ? 'cursor-pointer' : ''
                          }`}
                          onClick={() => isScheduler && setEditingAllocation(assignment.id)}
                          title={person ? `${person.name} - ${Math.round(assignment.allocationPct)}% - ${assignment.status}` : 'Unknown'}
                        >
                          {/* Status checkmark icon */}
                          {isScheduler && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation()
                                toggleAssignmentStatus(assignment.id)
                              }}
                              className={`${textColor} hover:opacity-70 transition`}
                              title={`Toggle to ${isFinal ? 'Preliminary' : 'Final'} status`}
                            >
                              {isFinal ? (
                                <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                                  <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                                </svg>
                              ) : (
                                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <circle cx="12" cy="12" r="10" strokeWidth="2" />
                                </svg>
                              )}
                            </button>
                          )}
                          <span className={textColor}>{person ? formatName(person.name) : 'Unknown'}</span>
                          {assignment.allocationPct !== 100 && (
                            <span className={pctColor}>({Math.round(assignment.allocationPct)}%)</span>
                          )}
                          {isScheduler && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation()
                                handleDeleteAssignment(assignment.id)
                              }}
                              className={`ml-0.5 ${textColor} hover:text-red-600 transition`}
                              title="Remove assignment"
                            >
                              ×
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}
                
                {/* Empty slots */}
                {Array.from({ length: Math.max(0, role.slots - roleAssignments.length) }).map((_, slotIdx) => {
                  const dropdownKey = `${roleKey}-${slotIdx}`
                  const showDropdown = activeDropdown === dropdownKey
                  
                  return (
                  <div key={`empty-${slotIdx}`} className="relative">
                    <button
                      ref={(el) => (buttonRefs.current[dropdownKey] = el)}
                      onClick={(e) => {
                        e.stopPropagation()
                        e.preventDefault()
                        if (isScheduler) {
                          if (showDropdown) {
                            setActiveDropdown(null)
                            setDropdownPosition(null)
                          } else {
                            const rect = e.currentTarget.getBoundingClientRect()
                            setDropdownPosition({
                              top: rect.bottom + window.scrollY + 8,
                              left: rect.left + window.scrollX
                            })
                            setActiveDropdown(dropdownKey)
                          }
                        }
                      }}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs border ${
                        isScheduler 
                          ? 'bg-gray-50 text-gray-500 border-gray-300 hover:bg-gray-100 cursor-pointer' 
                          : 'bg-gray-50 text-gray-400 border-gray-200'
                      }`}
                      disabled={!isScheduler}
                      type="button"
                    >
                      {isScheduler ? (
                        <>
                          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                          </svg>
                          <span className="text-gray-500">Add</span>
                        </>
                      ) : (
                        <span className="text-gray-400">—</span>
                      )}
                    </button>
                  </div>
                  )
                })}
                
                {/* Delete role button */}
                {isScheduler && !isDragging && onDeleteRole && (
                  <button
                    onClick={() => onDeleteRole(project.id, idx, roleAssignments)}
                    className="text-xs text-red-500 hover:text-red-700 ml-1"
                    title="Delete this role"
                  >
                    ×
                  </button>
                )}
              </div>
            )
          })}
        </div>
      </div>
      
      {/* Notes Modal */}
      {showNotesModal && (
        <NotesModal
          isOpen={showNotesModal}
          onClose={() => setShowNotesModal(false)}
          onSave={async (notes) => await updateProjectNotes(project.id, notes)}
          initialNotes={project.notes || ''}
          title={project.clientName}
          entityType="project"
        />
      )}
      
      {/* Edit Project Modal */}
      {showEditModal && (
        <NewProjectModal
          isOpen={showEditModal}
          onClose={() => setShowEditModal(false)}
          project={project}
        />
      )}
      
      {/* Portal dropdown */}
      {activeDropdown && dropdownPosition && typeof document !== 'undefined' && createPortal(
        <div 
          data-dropdown-portal
          className="fixed z-[9999] bg-white border border-gray-300 rounded-md shadow-2xl"
          style={{
            top: dropdownPosition.top,
            left: dropdownPosition.left,
            minWidth: '320px'
          }}
        >
          <div className="max-h-96 overflow-y-auto">
            {(() => {
              const roleMatch = activeDropdown.match(/-([^-]+)-\d+-\d+$/)
              const targetRole = roleMatch ? roleMatch[1] : 'Director'
              return getOrganizedAvailablePeople(targetRole).map((item, idx) => {
                if (item.type === 'header') {
                  return (
                    <div 
                      key={`header-${idx}`} 
                      className="px-4 py-2 text-xs font-semibold text-gray-700 bg-gray-100 border-b border-gray-200 sticky top-0"
                    >
                      {item.label}
                    </div>
                  )
                } else if (item.person) {
                  const person = item.person
                  return (
                    <button
                      key={person.id}
                      onClick={(e) => {
                        e.stopPropagation()
                        handleQuickAssignment(targetRole, person.id)
                        setActiveDropdown(null)
                        setDropdownPosition(null)
                      }}
                      className="block w-full text-left px-3 py-2 text-xs hover:bg-blue-50 transition-colors border-b border-gray-100"
                      type="button"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-gray-900">{formatName(person.name)}</span>
                        <div className="flex items-center gap-2 text-gray-500 text-[10px]">
                          <span>{person.title}</span>
                          <span>•</span>
                          <span>{person.availabilityPct}%</span>
                        </div>
                      </div>
                    </button>
                  )
                }
                return null
              })
            })()}
          </div>
          <button
            onClick={(e) => {
              e.stopPropagation()
              setActiveDropdown(null)
              setDropdownPosition(null)
            }}
            className="block w-full text-left px-4 py-3 text-xs text-gray-600 hover:bg-gray-50 border-t border-gray-200 font-medium"
            type="button"
          >
            Cancel
          </button>
        </div>,
        document.body
      )}
    </div>
  )
}