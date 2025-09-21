import { useState } from 'react'
import { Project, Assignment } from '../../../server/models'

interface DeleteRoleConfirmationModalProps {
  isOpen: boolean
  onClose: () => void
  project: Project
  roleIndex: number
  roleAssignments: Assignment[]
  onConfirmDelete: (projectId: string, roleIndex: number, deleteAssignments: boolean) => Promise<void>
  getPersonName: (personId: string) => string
}

export default function DeleteRoleConfirmationModal({ 
  isOpen, 
  onClose, 
  project, 
  roleIndex, 
  roleAssignments, 
  onConfirmDelete,
  getPersonName 
}: DeleteRoleConfirmationModalProps) {
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteAssignments, setDeleteAssignments] = useState(false)

  const role = project.requiredRoles[roleIndex]
  const hasAssignments = roleAssignments.length > 0

  const handleDelete = async () => {
    setIsDeleting(true)
    try {
      await onConfirmDelete(project.id, roleIndex, deleteAssignments)
      onClose()
    } catch (error) {
      console.error('Failed to delete role:', error)
      alert('Failed to delete role. Please try again.')
    } finally {
      setIsDeleting(false)
    }
  }

  if (!isOpen || !role) return null

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl">
        <h2 className="text-xl font-bold text-gray-900 mb-4">
          Delete Role
        </h2>
        
        <div className="mb-4 p-3 bg-gray-50 rounded-lg">
          <div className="text-sm text-gray-600">
            Deleting role from <span className="font-semibold text-gray-900">{project.clientName}</span>
          </div>
          <div className="text-sm text-gray-600 mt-1">
            {project.projectName}
          </div>
        </div>

        <div className="mb-4">
          <div className="text-lg font-medium text-gray-900 mb-2">
            "{role.role}" ({role.slots} slot{role.slots !== 1 ? 's' : ''})
          </div>
          
          {hasAssignments ? (
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
              <div className="flex items-start">
                <div className="flex-shrink-0">
                  <svg className="h-5 w-5 text-amber-400" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                  </svg>
                </div>
                <div className="ml-3">
                  <h3 className="text-sm font-medium text-amber-800">
                    This role has {roleAssignments.length} assignment{roleAssignments.length !== 1 ? 's' : ''}
                  </h3>
                  <div className="mt-2 text-sm text-amber-700">
                    <div className="space-y-1">
                      {roleAssignments.map((assignment) => (
                        <div key={assignment.id} className="flex items-center">
                          <span className="font-medium">{getPersonName(assignment.personId)}</span>
                          <span className="ml-2 text-xs">({Math.round(assignment.allocationPct)}%)</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-4">
                <label className="flex items-center">
                  <input
                    type="checkbox"
                    checked={deleteAssignments}
                    onChange={(e) => setDeleteAssignments(e.target.checked)}
                    className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                  />
                  <span className="ml-2 text-sm text-amber-800">
                    Also delete all assignments for this role
                  </span>
                </label>
                <p className="text-xs text-amber-600 mt-1">
                  {deleteAssignments 
                    ? 'This will remove all people assigned to this role and update their availability.'
                    : 'Assignments will remain but without a defined role structure.'
                  }
                </p>
              </div>
            </div>
          ) : (
            <div className="bg-green-50 border border-green-200 rounded-lg p-3">
              <div className="text-sm text-green-800">
                This role has no assignments and can be safely deleted.
              </div>
            </div>
          )}
        </div>

        <div className="flex gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isDeleting}
            className="flex-1 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 disabled:opacity-50 transition"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleDelete}
            disabled={isDeleting}
            className="flex-1 px-4 py-2 bg-red-500 text-white rounded-lg hover:bg-red-600 disabled:opacity-50 disabled:cursor-not-allowed transition"
          >
            {isDeleting ? 'Deleting...' : 'Delete Role'}
          </button>
        </div>
      </div>
    </div>
  )
}