import React, { useState } from 'react'
import { Person, Project } from '../../../server/models'
import useBoardStore from '../state/useBoardStore'

interface AssignmentModalProps {
  isOpen: boolean
  onClose: () => void
  person: Person
  project: Project
}

export default function AssignmentModal({ isOpen, onClose, person, project }: AssignmentModalProps) {
  const { createAssignment, movePerson } = useBoardStore()
  const [roleOnProject, setRoleOnProject] = useState('')
  const [status, setStatus] = useState<'Prelim' | 'Final'>('Prelim')
  const [allocationPct, setAllocationPct] = useState(100)
  const [startDate, setStartDate] = useState(new Date().toISOString().split('T')[0])
  const [expectedEndDate, setExpectedEndDate] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const suggestedRoles = project.requiredRoles.map(r => r.role)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!roleOnProject.trim()) return

    setIsSubmitting(true)
    try {
      // Create the assignment
      await createAssignment({
        projectId: project.id,
        personId: person.id,
        roleOnProject: roleOnProject.trim(),
        status,
        allocationPct,
        startDate: new Date(startDate),
        expectedEndDate: expectedEndDate ? new Date(expectedEndDate) : undefined
      })

      // If allocation is 100%, move person to FullyUtilized
      if (allocationPct === 100) {
        await movePerson(person.id, 'FullyUtilized')
      }

      onClose()
    } catch (error) {
      console.error('Failed to create assignment:', error)
      alert('Failed to create assignment')
    } finally {
      setIsSubmitting(false)
    }
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl">
        <h2 className="text-xl font-bold text-gray-900 mb-4">
          Create Assignment
        </h2>
        
        <div className="mb-4 p-3 bg-gray-50 rounded-lg">
          <div className="text-sm text-gray-600">
            Assigning <span className="font-semibold text-gray-900">{person.name}</span> to
          </div>
          <div className="text-sm text-gray-600 mt-1">
            <span className="font-semibold text-gray-900">{project.clientName}</span> - {project.projectName}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Role on Project */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Role on Project *
            </label>
            {suggestedRoles.length > 0 && (
              <div className="flex flex-wrap gap-2 mb-2">
                {suggestedRoles.map(role => (
                  <button
                    key={role}
                    type="button"
                    onClick={() => setRoleOnProject(role)}
                    className={`px-3 py-1 text-xs rounded-full transition ${
                      roleOnProject === role
                        ? 'bg-blue-500 text-white'
                        : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                    }`}
                  >
                    {role}
                  </button>
                ))}
              </div>
            )}
            <input
              type="text"
              value={roleOnProject}
              onChange={(e) => setRoleOnProject(e.target.value)}
              placeholder="Enter role or select above"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              required
            />
          </div>

          {/* Status */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Status
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as 'Prelim' | 'Final')}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            >
              <option value="Prelim">Preliminary</option>
              <option value="Final">Final</option>
            </select>
          </div>

          {/* Allocation Percentage */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Allocation (%)
            </label>
            <input
              type="number"
              min="0"
              max="100"
              value={allocationPct}
              onChange={(e) => setAllocationPct(Number(e.target.value))}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
            {allocationPct === 100 && (
              <p className="text-xs text-amber-600 mt-1">
                Note: 100% allocation will move {person.name} to Fully Utilized
              </p>
            )}
          </div>

          {/* Start Date */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Start Date
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              required
            />
          </div>

          {/* Expected End Date */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Expected End Date (Optional)
            </label>
            <input
              type="date"
              value={expectedEndDate}
              onChange={(e) => setExpectedEndDate(e.target.value)}
              min={startDate}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>

          {/* Actions */}
          <div className="flex gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !roleOnProject.trim()}
              className="flex-1 px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed transition"
            >
              {isSubmitting ? 'Creating...' : 'Create Assignment'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}