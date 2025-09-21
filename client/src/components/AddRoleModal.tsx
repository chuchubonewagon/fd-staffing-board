import React, { useState } from 'react'
import { Project } from '../../../server/models'

interface AddRoleModalProps {
  isOpen: boolean
  onClose: () => void
  project: Project
  onAddRole: (projectId: string, roleName: string, slots: number) => Promise<void>
}

export default function AddRoleModal({ isOpen, onClose, project, onAddRole }: AddRoleModalProps) {
  const [roleName, setRoleName] = useState('')
  const [slots, setSlots] = useState(1)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const commonRoles = [
    'Director',
    'Vice President',
    'Principal',
    'Senior Associate',
    'Associate',
    'Manager',
    'Senior Manager',
    'Analyst',
    'Senior Analyst',
    'Consultant',
    'Senior Consultant',
    'Project Manager',
    'Team Lead',
    'Specialist'
  ]

  // Filter out roles that already exist in the project
  const existingRoles = project.requiredRoles.map(r => r.role)
  const availableCommonRoles = commonRoles.filter(role => !existingRoles.includes(role))

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!roleName.trim() || slots < 1) return

    // Check if role already exists
    if (existingRoles.includes(roleName.trim())) {
      alert('This role already exists in the project')
      return
    }

    setIsSubmitting(true)
    try {
      await onAddRole(project.id, roleName.trim(), slots)
      setRoleName('')
      setSlots(1)
      onClose()
    } catch (error) {
      console.error('Failed to add role:', error)
      alert('Failed to add role. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleRoleSelect = (role: string) => {
    setRoleName(role)
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl">
        <h2 className="text-xl font-bold text-gray-900 mb-4">
          Add New Role
        </h2>
        
        <div className="mb-4 p-3 bg-gray-50 rounded-lg">
          <div className="text-sm text-gray-600">
            Adding role to <span className="font-semibold text-gray-900">{project.clientName}</span>
          </div>
          <div className="text-sm text-gray-600 mt-1">
            {project.projectName}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Role Name */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Role Name *
            </label>
            {availableCommonRoles.length > 0 && (
              <div className="mb-3">
                <div className="text-xs text-gray-500 mb-2">Common Roles:</div>
                <div className="flex flex-wrap gap-2">
                  {availableCommonRoles.slice(0, 8).map(role => (
                    <button
                      key={role}
                      type="button"
                      onClick={() => handleRoleSelect(role)}
                      className={`px-3 py-1 text-xs rounded-full transition ${
                        roleName === role
                          ? 'bg-blue-500 text-white'
                          : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                      }`}
                    >
                      {role}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <input
              type="text"
              value={roleName}
              onChange={(e) => setRoleName(e.target.value)}
              placeholder="Enter role name"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              required
            />
          </div>

          {/* Number of Slots */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Number of Slots *
            </label>
            <input
              type="number"
              min="1"
              max="10"
              value={slots}
              onChange={(e) => setSlots(Math.max(1, parseInt(e.target.value) || 1))}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              required
            />
            <p className="text-xs text-gray-500 mt-1">
              Number of people needed for this role
            </p>
          </div>

          {/* Existing Roles Info */}
          {existingRoles.length > 0 && (
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
              <div className="text-xs font-medium text-blue-800 mb-1">Existing Roles:</div>
              <div className="text-xs text-blue-700">
                {existingRoles.join(', ')}
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="flex gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="flex-1 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 disabled:opacity-50 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !roleName.trim() || slots < 1}
              className="flex-1 px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed transition"
            >
              {isSubmitting ? 'Adding...' : 'Add Role'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}