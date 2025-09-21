import { useState } from 'react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Assignment, Project, PTOPeriod } from '../../../server/models'
import useBoardStore, { PersonWithAvailability } from '../state/useBoardStore'
import { useAuth } from '../state/useAuth'
import NotesModal from './NotesModal'
import PTOModal from './PTOModal'
import ReallocationModal from './ReallocationModal'
import { format, differenceInDays, parseISO } from 'date-fns'

interface PersonCardProps {
  person: PersonWithAvailability
  assignments: Assignment[]
  projects: Project[]
  isDraggable?: boolean
  fromLane?: string
}

export default function PersonCard({ person, assignments, projects, isDraggable = false, fromLane = '' }: PersonCardProps) {
  const { user } = useAuth()
  const { deactivatePerson, movePerson, updatePersonNotes, updatePersonPTO } = useBoardStore()
  const isScheduler = user?.role === 'Admin' || user?.role === 'Scheduler'
  const [showNotesModal, setShowNotesModal] = useState(false)
  const [showNotesTooltip, setShowNotesTooltip] = useState(false)
  const [showPTOModal, setShowPTOModal] = useState(false)
  const [showReallocationModal, setShowReallocationModal] = useState(false)
  const [selectedRelease, setSelectedRelease] = useState<{ freedCapacity: number; assignmentId?: string } | null>(null)
  const [isHovered, setIsHovered] = useState(false)
  const [showDropdown, setShowDropdown] = useState(false)
  const [dropdownTimer, setDropdownTimer] = useState<NodeJS.Timeout | null>(null)

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging
  } = useSortable({
    id: person.id,
    data: {
      type: 'person',
      item: person,
      fromLane
    },
    disabled: !isDraggable
  })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    cursor: isDragging ? 'grabbing' : isDraggable ? 'grab' : 'default'
  }

  const handleDeactivate = async () => {
    if (!isScheduler) return
    try {
      await deactivatePerson(person.id)
    } catch (error) {
      console.error('Failed to deactivate person:', error)
    }
  }

  const handleMove = async (newAvailability: string) => {
    if (!isScheduler) return
    try {
      await movePerson(person.id, newAvailability)
    } catch (error) {
      console.error('Failed to move person:', error)
    }
  }

  // Calculate total allocation
  const totalAllocation = assignments.reduce((sum, a) => sum + (a.allocationPct || 0), 0)
  
  // Calculate remaining availability - use computed if available
  const remainingAvailability = person.computedAvailability 
    ? person.computedAvailability.currentAvailablePct 
    : Math.max(0, person.availabilityPct - totalAllocation)
  
  // Get project end date color
  const getEndDateColor = (endDate: string | undefined): string => {
    if (!endDate) return 'bg-gray-100 text-gray-600'
    const daysUntil = differenceInDays(parseISO(endDate), new Date())
    if (daysUntil <= 3) return 'bg-red-100 text-red-700 border-red-200'
    if (daysUntil <= 14) return 'bg-yellow-100 text-yellow-700 border-yellow-200'
    return 'bg-green-100 text-green-700 border-green-200'
  }
  
  // Format end date for display
  const formatEndDate = (endDate: string | undefined): string => {
    if (!endDate) return 'Ongoing'
    const date = parseISO(endDate)
    const daysUntil = differenceInDays(date, new Date())
    
    if (daysUntil <= 0) return 'Ending soon'
    if (daysUntil === 1) return 'Tomorrow'
    if (daysUntil <= 7) return `${daysUntil} days`
    if (daysUntil <= 30) return format(date, 'MMM d')
    return format(date, 'MMM d, yyyy')
  }
  
  // Get availability circle color based on remaining availability
  const getAvailabilityColor = (pct: number) => {
    if (pct === 0) return 'bg-black text-white'
    if (pct <= 25) return 'bg-availability-25 text-white'
    if (pct <= 50) return 'bg-availability-50 text-white'
    if (pct <= 75) return 'bg-availability-75 text-white'
    return 'bg-availability-100 text-white'
  }

  // Get current or upcoming PTO
  const getActivePTO = (): PTOPeriod | null => {
    if (!person.ptoPeriods || person.ptoPeriods.length === 0) return null
    
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    
    // Find current or future PTO periods
    const activePTO = person.ptoPeriods.find(pto => {
      const endDate = new Date(pto.endDate)
      endDate.setHours(23, 59, 59, 999)
      return endDate >= today
    })
    
    return activePTO || null
  }

  // Format PTO dates for display
  const formatPTODates = (pto: PTOPeriod): string => {
    const start = new Date(pto.startDate)
    const end = new Date(pto.endDate)
    const startStr = `${start.getMonth() + 1}/${start.getDate()}`
    const endStr = `${end.getMonth() + 1}/${end.getDate()}`
    return `PTO ${startStr} - ${endStr}`
  }

  const activePTO = getActivePTO()
  
  // All cards are minimized unless hovered
  const shouldShowDetails = isHovered
  
  // Compact padding for all cards unless hovered
  const cardPadding = isHovered ? 'p-2' : 'p-1'

  return (
    <div 
      ref={setNodeRef}
      style={style}
      className={`bg-white rounded-lg shadow-sm border border-gray-200 ${cardPadding} hover:shadow-md transition-all relative ${
        isDragging ? 'ring-2 ring-teal-500' : ''
      } ${isDraggable ? 'cursor-grab' : ''}`}
      data-person-id={person.id}
      {...attributes}
      {...(isDraggable ? listeners : {})}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      
      {/* Header with availability circle */}
      <div className={`flex items-start justify-between ${!isHovered ? 'mb-0.5' : 'mb-1'}`}>
        <div className="flex items-start gap-2 flex-1">
          {/* Availability circle */}
          <div className="flex flex-col items-center">
            <div 
              className={`${!isHovered ? 'w-5 h-5' : 'w-6 h-6'} rounded-full ${getAvailabilityColor(remainingAvailability)} flex items-center justify-center text-[10px] font-bold`}
            >
              {Math.round(remainingAvailability)}%
            </div>
            {person.availabilityDOW && (
              <span className="text-[10px] text-gray-500 mt-0.5">
                {person.availabilityDOW.slice(0, 3)}
              </span>
            )}
            {person.nextAvailableAt && (
              <span className="text-[10px] text-blue-600 mt-0.5 text-center">
                {(() => {
                  const date = new Date(person.nextAvailableAt)
                  const days = Math.ceil((date.getTime() - Date.now()) / (1000 * 60 * 60 * 24))
                  if (days <= 0) return 'Soon'
                  if (days === 1) return 'Tomorrow'
                  if (days <= 7) return `${days} days`
                  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
                })()}
              </span>
            )}
          </div>
          
          {/* Name and title */}
          <div className="flex-1">
            <div className="flex items-center gap-1">
              <h3 className="font-semibold text-gray-900 text-xs">
                {person.name}
                {person.employment === 'Temporary' && (
                  <span className="ml-1 text-yellow-700 font-normal text-[10px]">(Temp)</span>
                )}
              </h3>
              {/* PTO Flag Display - Inline with name */}
              {activePTO && (
                <div className="bg-orange-500 text-white text-[10px] px-1.5 py-0.5 rounded-full font-medium shadow-sm whitespace-nowrap">
                  {formatPTODates(activePTO)}
                </div>
              )}
            </div>
            <p className="text-[10px] text-gray-600 mt-0.5">{person.title}</p>
          </div>
        </div>

        {/* Actions and notes buttons */}
        <div className="flex items-start gap-0.5">
          {/* Notes button */}
          {isScheduler && !isDragging && (
            <div className="relative">
              <button
                onClick={() => setShowNotesModal(true)}
                onMouseEnter={() => setShowNotesTooltip(true)}
                onMouseLeave={() => setShowNotesTooltip(false)}
                className="text-gray-400 hover:text-gray-600 p-0.5"
                title="Edit notes"
              >
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                </svg>
              </button>
              {/* Notes tooltip */}
              {showNotesTooltip && person.notes && (
                <div className="absolute right-0 top-6 w-48 p-1.5 bg-gray-900 text-white text-[10px] rounded-lg shadow-lg z-50">
                  <div className="max-h-20 overflow-y-auto">
                    {person.notes.substring(0, 150)}
                    {person.notes.length > 150 && '...'}
                  </div>
                  <div className="absolute -top-1 right-2 w-2 h-2 bg-gray-900 transform rotate-45" />
                </div>
              )}
            </div>
          )}
          {/* Actions menu */}
          {isScheduler && !isDragging && (
            <div 
              className="relative"
              onMouseEnter={() => {
                if (dropdownTimer) {
                  clearTimeout(dropdownTimer)
                  setDropdownTimer(null)
                }
                setShowDropdown(true)
              }}
              onMouseLeave={() => {
                const timer = setTimeout(() => {
                  setShowDropdown(false)
                }, 300) // 300ms delay before hiding
                setDropdownTimer(timer)
              }}
            >
              <button className="text-gray-400 hover:text-gray-600 p-0.5">
                <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M10 6a2 2 0 110-4 2 2 0 010 4zM10 12a2 2 0 110-4 2 2 0 010 4zM10 18a2 2 0 110-4 2 2 0 010 4z" />
                </svg>
              </button>
              <div className={`absolute right-0 mt-0.5 w-40 bg-white rounded-lg shadow-lg border border-gray-200 py-0.5 z-10 ${showDropdown ? 'block' : 'hidden'}`}>
              <button 
                onClick={() => {
                  handleMove('Immediate')
                  setShowDropdown(false)
                }}
                className="block w-full text-left px-3 py-1.5 text-xs text-gray-700 hover:bg-gray-50"
              >
                Move to Immediate
              </button>
              <button 
                onClick={() => {
                  handleMove('NextDOW')
                  setShowDropdown(false)
                }}
                className="block w-full text-left px-3 py-1.5 text-xs text-gray-700 hover:bg-gray-50"
              >
                Move to Near-term
              </button>
              <button 
                onClick={() => {
                  handleMove('FullyUtilized')
                  setShowDropdown(false)
                }}
                className="block w-full text-left px-3 py-1.5 text-xs text-gray-700 hover:bg-gray-50"
              >
                Move to Fully Utilized
              </button>
              <button 
                onClick={() => {
                  setShowPTOModal(true)
                  setShowDropdown(false)
                }}
                className="block w-full text-left px-3 py-1.5 text-xs text-gray-700 hover:bg-gray-50"
              >
                Add PTO
              </button>
              <hr className="my-1" />
              <button 
                onClick={() => {
                  handleDeactivate()
                  setShowDropdown(false)
                }}
                className="block w-full text-left px-3 py-1.5 text-xs text-red-600 hover:bg-red-50"
              >
                Deactivate
              </button>
              </div>
            </div>
          )}
        </div>
      </div>


      {/* Project Commitments Section - Hidden for Fully Utilized unless hovered */}
      <div className={`transition-all duration-300 ${
        shouldShowDetails ? 'opacity-100 max-h-96' : 'opacity-0 max-h-0 overflow-hidden'
      }`}>
        {assignments.length > 0 && (
          <div className="mb-2">
            <div className="text-[10px] font-semibold text-gray-700 mb-1 flex items-center gap-1">
              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
              </svg>
              Project Commitments
            </div>
            <div className="flex flex-wrap gap-1">
              {assignments.map(assignment => {
                const project = projects.find(p => p.id === assignment.projectId)
                if (!project) return null
                
                // Use assignment's expectedEndDate first, then project's plannedCompletionDate
                const endDate = assignment.expectedEndDate || project.plannedCompletionDate
                const colorClass = getEndDateColor(endDate)
                
                return (
                  <div 
                    key={assignment.id} 
                    className={`flex items-center gap-1 px-2 py-1 rounded-full text-[10px] border ${colorClass} transition-all hover:shadow-sm`}
                    title={`${project.projectName} - ${project.targetName}`}
                  >
                    <span className="font-medium truncate max-w-[80px]">
                      {project.clientName}
                    </span>
                    {assignment.roleOnProject && (
                      <span className="text-[9px] opacity-75">({assignment.roleOnProject})</span>
                    )}
                    <span className="font-bold">
                      {Math.round(assignment.allocationPct)}%
                    </span>
                    {endDate && (
                      <>
                        <span className="text-[9px]">•</span>
                        <span className="text-[9px] whitespace-nowrap">
                          {formatEndDate(endDate)}
                        </span>
                      </>
                    )}
                    {assignment.status === 'Prelim' && (
                      <span className="text-[8px] italic opacity-75">(P)</span>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        )}
        
        {/* Availability Timeline Section */}
        {person.computedAvailability && (
          <div className="mb-2 border-t border-gray-100 pt-2">
            <div className="text-[10px] font-semibold text-gray-700 mb-1 flex items-center gap-1">
              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              Availability Timeline
            </div>
            <div className="space-y-1">
              {/* Current availability */}
              {person.computedAvailability.currentAvailablePct > 0 && (
                <div className="flex items-center gap-1 text-[10px]">
                  <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
                  <span className="text-green-700 font-medium">
                    Available now: {Math.round(person.computedAvailability.currentAvailablePct)}%
                  </span>
                </div>
              )}
              
              {/* Future releases */}
              {person.computedAvailability.releases && person.computedAvailability.releases.length > 0 && (
                <div className="space-y-0.5">
                  {person.computedAvailability.releases.slice(0, 3).map((release, idx) => {
                    const project = projects.find(p => p.id === release.projectId)
                    const releaseDate = parseISO(release.date)
                    const daysUntil = differenceInDays(releaseDate, new Date())
                    const hasOtherActiveProjects = assignments.filter(
                      a => a.personId === person.id && 
                      a.id !== release.assignmentId &&
                      (!a.expectedEndDate || new Date(a.expectedEndDate) > new Date())
                    ).length > 0
                    
                    return (
                      <div key={idx} className="flex items-center gap-1 text-[10px] text-gray-600 group">
                        <div className="w-1.5 h-1.5 bg-blue-400 rounded-full"></div>
                        <span className="flex-1">
                          <span className="font-medium text-blue-600">+{Math.round(release.percentFreed)}%</span>
                          {' '}
                          {daysUntil <= 0 ? 'today' : 
                           daysUntil === 1 ? 'tomorrow' :
                           daysUntil <= 7 ? `in ${daysUntil} days` :
                           format(releaseDate, 'MMM d')}
                          {project && (
                            <span className="text-gray-500 text-[9px]"> ({project.clientName})</span>
                          )}
                        </span>
                        {/* Reallocate button - only show for scheduler and if there are other projects */}
                        {isScheduler && hasOtherActiveProjects && daysUntil <= 14 && (
                          <button
                            onClick={() => {
                              setSelectedRelease({ 
                                freedCapacity: release.percentFreed, 
                                assignmentId: release.assignmentId 
                              })
                              setShowReallocationModal(true)
                            }}
                            className="opacity-0 group-hover:opacity-100 transition-opacity duration-200 px-1.5 py-0.5 bg-blue-100 text-blue-700 rounded text-[9px] font-medium hover:bg-blue-200"
                            title="Reallocate this capacity to other projects"
                          >
                            Reallocate
                          </button>
                        )}
                      </div>
                    )
                  })}
                  {person.computedAvailability.releases.length > 3 && (
                    <div className="text-[9px] text-gray-500 italic">
                      +{person.computedAvailability.releases.length - 3} more releases
                    </div>
                  )}
                </div>
              )}
              
              {/* Earliest full availability */}
              {person.computedAvailability.earliestAvailabilityDate && (
                <div className="flex items-center gap-1 text-[10px] mt-1 pt-1 border-t border-gray-100">
                  <svg className="w-3 h-3 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                  <span className="text-gray-600">
                    Fully available: {' '}
                    <span className="font-medium text-gray-800">
                      {format(parseISO(person.computedAvailability.earliestAvailabilityDate), 'MMM d, yyyy')}
                    </span>
                  </span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Total allocation bar - Hidden for Fully Utilized unless hovered */}
      <div className={`transition-all duration-300 ${
        shouldShowDetails ? 'opacity-100' : 'opacity-0 h-0 overflow-hidden'
      }`}>
        <div className="mb-2 border-t border-gray-100 pt-2">
          <div className="flex items-center justify-between text-[10px] mb-0.5">
            <span className="text-gray-600 font-medium">Total Allocation</span>
            <span className={`font-bold ${
              totalAllocation > 100 ? 'text-red-600' : 
              totalAllocation === 100 ? 'text-green-600' : 
              'text-gray-700'
            }`}>
              {Math.round(totalAllocation)}%
            </span>
          </div>
          <div className="w-full bg-gray-200 rounded-full h-1.5">
            <div 
              className={`h-1.5 rounded-full transition-all duration-300 ${
                totalAllocation > 100 ? 'bg-gradient-to-r from-red-500 to-red-600' : 
                totalAllocation === 100 ? 'bg-gradient-to-r from-green-500 to-green-600' : 
                'bg-gradient-to-r from-blue-500 to-blue-600'
              }`}
              style={{ width: `${Math.min(totalAllocation, 100)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Notes preview - Hidden for Fully Utilized unless hovered */}
      {person.notes && !showNotesModal && shouldShowDetails && (
        <div className="text-[10px] text-gray-500 italic line-clamp-2 border-t border-gray-100 pt-1 mt-1">
          <span className="font-medium text-gray-600">Notes:</span> {person.notes}
        </div>
      )}

      {/* Notes Modal */}
      {showNotesModal && (
        <NotesModal
          isOpen={showNotesModal}
          onClose={() => setShowNotesModal(false)}
          onSave={async (notes) => await updatePersonNotes(person.id, notes)}
          initialNotes={person.notes || ''}
          title={person.name}
          entityType="person"
        />
      )}

      {/* PTO Modal */}
      {showPTOModal && (
        <PTOModal
          person={person}
          isOpen={showPTOModal}
          onClose={() => setShowPTOModal(false)}
          onSave={updatePersonPTO}
        />
      )}

      {/* Reallocation Modal */}
      {showReallocationModal && selectedRelease && (
        <ReallocationModal
          isOpen={showReallocationModal}
          onClose={() => {
            setShowReallocationModal(false)
            setSelectedRelease(null)
          }}
          person={person}
          freedCapacity={selectedRelease.freedCapacity}
          sourceAssignmentId={selectedRelease.assignmentId}
        />
      )}
    </div>
  )
}