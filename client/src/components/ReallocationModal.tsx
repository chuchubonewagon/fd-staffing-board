import React, { useState, useEffect } from 'react'
import { Person, Assignment, Project } from '../../../server/models'
import useBoardStore, { PersonWithAvailability } from '../state/useBoardStore'
import { format } from 'date-fns'

interface ReallocationModalProps {
  isOpen: boolean
  onClose: () => void
  person: PersonWithAvailability
  freedCapacity: number
  sourceAssignmentId?: string
}

interface AllocationAdjustment {
  assignmentId: string
  currentAllocation: number
  newAllocation: number
  projectName: string
  clientName: string
}

export default function ReallocationModal({ 
  isOpen, 
  onClose, 
  person, 
  freedCapacity,
  sourceAssignmentId 
}: ReallocationModalProps) {
  const { assignments, projects, updateAssignment } = useBoardStore()
  const [adjustments, setAdjustments] = useState<AllocationAdjustment[]>([])
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Get person's active assignments (excluding the one that's ending)
  const activeAssignments = assignments.filter(
    a => a.personId === person.id && 
    a.id !== sourceAssignmentId &&
    (!a.expectedEndDate || new Date(a.expectedEndDate) > new Date())
  )

  // Initialize adjustments on mount or when dependencies change
  useEffect(() => {
    if (!isOpen) return

    const initialAdjustments: AllocationAdjustment[] = activeAssignments.map(assignment => {
      const project = projects.find(p => p.id === assignment.projectId)
      
      // Smart defaults
      let suggestedAllocation = assignment.allocationPct
      
      // If only one active project remains, suggest increasing to 100%
      if (activeAssignments.length === 1) {
        suggestedAllocation = Math.min(100, assignment.allocationPct + freedCapacity)
      } else if (activeAssignments.length > 1) {
        // Distribute evenly among all active projects
        const evenDistribution = Math.floor(freedCapacity / activeAssignments.length)
        suggestedAllocation = Math.min(100, assignment.allocationPct + evenDistribution)
      }

      return {
        assignmentId: assignment.id,
        currentAllocation: assignment.allocationPct,
        newAllocation: suggestedAllocation,
        projectName: project?.projectName || 'Unknown Project',
        clientName: project?.clientName || 'Unknown Client'
      }
    })

    setAdjustments(initialAdjustments)
    setError(null)
  }, [isOpen, activeAssignments, projects, freedCapacity])

  // Calculate total new allocation
  const totalNewAllocation = adjustments.reduce((sum, adj) => sum + adj.newAllocation, 0)
  const remainingCapacity = person.availabilityPct - totalNewAllocation + freedCapacity
  const isValid = totalNewAllocation <= person.availabilityPct && adjustments.every(adj => adj.newAllocation >= 0 && adj.newAllocation <= 100)

  const handleAllocationChange = (assignmentId: string, value: number) => {
    // Round to nearest 25% increment
    const rounded = Math.round(value / 25) * 25
    const clamped = Math.max(0, Math.min(100, rounded))
    
    setAdjustments(prev => prev.map(adj => 
      adj.assignmentId === assignmentId 
        ? { ...adj, newAllocation: clamped }
        : adj
    ))
    setError(null)
  }

  const handleQuickFill = (assignmentId: string) => {
    // Quick fill to use all remaining capacity on this project
    const adjustment = adjustments.find(adj => adj.assignmentId === assignmentId)
    if (!adjustment) return

    const otherAllocations = adjustments
      .filter(adj => adj.assignmentId !== assignmentId)
      .reduce((sum, adj) => sum + adj.newAllocation, 0)
    
    const maxAvailable = person.availabilityPct - otherAllocations
    handleAllocationChange(assignmentId, maxAvailable)
  }

  const handleSubmit = async () => {
    if (!isValid) {
      setError('Total allocation cannot exceed available capacity')
      return
    }

    setIsSubmitting(true)
    try {
      // Update all assignments that changed
      const updates = adjustments.filter(adj => adj.currentAllocation !== adj.newAllocation)
      
      await Promise.all(
        updates.map(adj => 
          updateAssignment(adj.assignmentId, { 
            allocationPct: adj.newAllocation 
          })
        )
      )

      // If person is now fully utilized (100% allocated), update their status
      if (totalNewAllocation === 100) {
        await useBoardStore.getState().movePerson(person.id, 'FullyUtilized')
      }

      onClose()
    } catch (error) {
      console.error('Failed to update allocations:', error)
      setError('Failed to update allocations. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl max-w-2xl w-full max-h-[80vh] overflow-hidden shadow-xl flex flex-col">
        {/* Header */}
        <div className="p-6 border-b border-gray-200">
          <h2 className="text-xl font-bold text-gray-900">
            Reallocate Available Capacity
          </h2>
          <p className="text-sm text-gray-600 mt-1">
            {person.name} has {freedCapacity}% capacity becoming available. 
            Redistribute to existing projects:
          </p>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {activeAssignments.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              No other active projects to reallocate capacity to.
            </div>
          ) : (
            <div className="space-y-4">
              {adjustments.map(adj => (
                <div key={adj.assignmentId} className="border border-gray-200 rounded-lg p-4">
                  <div className="flex justify-between items-start mb-3">
                    <div>
                      <h3 className="font-semibold text-gray-900">
                        {adj.clientName} - {adj.projectName}
                      </h3>
                      <p className="text-sm text-gray-600">
                        Current allocation: {adj.currentAllocation}%
                      </p>
                    </div>
                    <button
                      onClick={() => handleQuickFill(adj.assignmentId)}
                      className="text-xs px-2 py-1 bg-blue-100 text-blue-700 rounded hover:bg-blue-200 transition"
                      title="Use all remaining capacity for this project"
                    >
                      Max
                    </button>
                  </div>

                  <div className="flex items-center gap-4">
                    {/* Slider */}
                    <input
                      type="range"
                      min="0"
                      max="100"
                      step="25"
                      value={adj.newAllocation}
                      onChange={(e) => handleAllocationChange(adj.assignmentId, Number(e.target.value))}
                      className="flex-1"
                    />
                    
                    {/* Input field */}
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="25"
                        value={adj.newAllocation}
                        onChange={(e) => handleAllocationChange(adj.assignmentId, Number(e.target.value))}
                        className="w-16 px-2 py-1 border border-gray-300 rounded text-center focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      />
                      <span className="text-gray-600">%</span>
                    </div>
                  </div>

                  {/* Change indicator */}
                  {adj.currentAllocation !== adj.newAllocation && (
                    <div className="mt-2 text-sm">
                      <span className={`font-medium ${
                        adj.newAllocation > adj.currentAllocation 
                          ? 'text-green-600' 
                          : 'text-red-600'
                      }`}>
                        {adj.newAllocation > adj.currentAllocation ? '↑' : '↓'} 
                        {' '}
                        {Math.abs(adj.newAllocation - adj.currentAllocation)}% change
                      </span>
                    </div>
                  )}
                </div>
              ))}

              {/* Summary */}
              <div className="mt-6 p-4 bg-gray-50 rounded-lg">
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-600">Total Allocation:</span>
                    <span className={`font-semibold ${
                      totalNewAllocation > person.availabilityPct ? 'text-red-600' : 'text-gray-900'
                    }`}>
                      {totalNewAllocation}%
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">Person's Capacity:</span>
                    <span className="font-semibold text-gray-900">{person.availabilityPct}%</span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-gray-200">
                    <span className="text-gray-600">Remaining Available:</span>
                    <span className={`font-semibold ${
                      remainingCapacity < 0 ? 'text-red-600' : remainingCapacity === 0 ? 'text-green-600' : 'text-amber-600'
                    }`}>
                      {remainingCapacity}%
                    </span>
                  </div>
                </div>
              </div>

              {/* Error message */}
              {error && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg">
                  <p className="text-sm text-red-700">{error}</p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-6 border-t border-gray-200 bg-gray-50">
          <div className="flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2 bg-white text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition"
              disabled={isSubmitting}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={isSubmitting || !isValid || activeAssignments.length === 0}
              className="flex-1 px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed transition"
            >
              {isSubmitting ? 'Applying Changes...' : 'Apply Changes'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}