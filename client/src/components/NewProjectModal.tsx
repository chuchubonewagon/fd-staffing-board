import React, { useState, useEffect } from 'react'
import useBoardStore from '../state/useBoardStore'
import { CreateProjectRequest, Project } from '../../../server/models'

interface NewProjectModalProps {
  isOpen: boolean
  onClose: () => void
  project?: Project
}

export default function NewProjectModal({ isOpen, onClose, project }: NewProjectModalProps) {
  const { createProject, updateProject, deleteProject } = useBoardStore()
  const isEditMode = !!project
  
  const [formData, setFormData] = useState<CreateProjectRequest>({
    clientName: '',
    projectName: '',
    targetName: '',
    partnerName: '',
    side: 'Buy',
    scope: 'Full',
    priority: 'Future',
    tags: [],
    requiredRoles: [],
    scheduleBy: undefined,
    kickoffDate: undefined,
    plannedCompletionDate: undefined
  })
  
  // Initialize form data when editing
  useEffect(() => {
    if (project) {
      setFormData({
        clientName: project.clientName,
        projectName: project.projectName,
        targetName: project.targetName,
        partnerName: project.partnerName,
        side: project.side,
        scope: project.scope,
        priority: project.priority,
        tags: project.tags || [],
        requiredRoles: project.requiredRoles || [],
        scheduleBy: project.scheduleBy,
        kickoffDate: project.kickoffDate,
        plannedCompletionDate: project.plannedCompletionDate
      })
    } else {
      // Reset form when not editing
      setFormData({
        clientName: '',
        projectName: '',
        targetName: '',
        partnerName: '',
        side: 'Buy',
        scope: 'Full',
        priority: 'Future',
        tags: [],
        requiredRoles: [],
        scheduleBy: undefined,
        kickoffDate: undefined,
        plannedCompletionDate: undefined
      })
    }
    setConfirmDelete(false)
  }, [project])
  
  const [tagInput, setTagInput] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  
  // Predefined tag buttons
  const PREDEFINED_TAGS = ['Complex', 'Carve-out', 'Sprint']

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!formData.clientName || !formData.projectName || !formData.partnerName) {
      setError('Please fill in all required fields')
      return
    }
    
    // Prevent double submission
    if (loading) return
    
    setLoading(true)
    setError('')
    
    try {
      if (isEditMode && project) {
        await updateProject(project.id, formData)
      } else {
        await createProject(formData)
      }
      
      // Reset form only if creating
      if (!isEditMode) {
        setFormData({
          clientName: '',
          projectName: '',
          targetName: '',
          partnerName: '',
          side: 'Buy',
          scope: 'Full',
          priority: 'Future',
          tags: [],
          requiredRoles: [],
          scheduleBy: undefined,
          kickoffDate: undefined,
          plannedCompletionDate: undefined
        })
      }
      setTagInput('')
      
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to ${isEditMode ? 'update' : 'create'} project`)
    } finally {
      setLoading(false)
    }
  }

  const handleDeleteProject = async () => {
    if (!project) return
    
    if (!confirmDelete) {
      setConfirmDelete(true)
      return
    }
    
    // Prevent double submission
    if (loading) return
    
    setLoading(true)
    setError('')
    
    try {
      await deleteProject(project.id)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete project')
    } finally {
      setLoading(false)
    }
  }

  const handleAddTag = () => {
    if (tagInput.trim() && !formData.tags.includes(tagInput.trim())) {
      setFormData({
        ...formData,
        tags: [...formData.tags, tagInput.trim()]
      })
      setTagInput('')
    }
  }

  const handleRemoveTag = (tag: string) => {
    setFormData({
      ...formData,
      tags: formData.tags.filter(t => t !== tag)
    })
  }
  
  const handleToggleTag = (tag: string) => {
    if (formData.tags.includes(tag)) {
      setFormData({
        ...formData,
        tags: formData.tags.filter(t => t !== tag)
      })
    } else {
      setFormData({
        ...formData,
        tags: [...formData.tags, tag]
      })
    }
  }

  const handleAddRole = (role: string, slots: number = 1) => {
    const existingRole = formData.requiredRoles.find(r => r.role === role)
    if (existingRole) {
      // Increment slots if role exists
      setFormData({
        ...formData,
        requiredRoles: formData.requiredRoles.map(r =>
          r.role === role ? { ...r, slots: r.slots + 1 } : r
        )
      })
    } else {
      // Add new role
      setFormData({
        ...formData,
        requiredRoles: [...formData.requiredRoles, { role, slots }]
      })
    }
  }

  const handleRemoveRole = (role: string) => {
    setFormData({
      ...formData,
      requiredRoles: formData.requiredRoles.filter(r => r.role !== role)
    })
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="p-6">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-2xl font-bold text-gray-900">{isEditMode ? 'Edit Project' : 'New Project'}</h2>
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {error && (
            <div className="mb-4 p-3 bg-red-50 text-red-700 rounded-lg">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Client Name */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Client Name *
              </label>
              <input
                type="text"
                value={formData.clientName}
                onChange={(e) => setFormData({ ...formData, clientName: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
            </div>

            {/* Project Name */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Project Name *
              </label>
              <input
                type="text"
                value={formData.projectName}
                onChange={(e) => setFormData({ ...formData, projectName: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
            </div>

            {/* Target Name */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Target Name
              </label>
              <input
                type="text"
                value={formData.targetName}
                onChange={(e) => setFormData({ ...formData, targetName: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {/* Partner Name */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Partner Name *
              </label>
              <input
                type="text"
                value={formData.partnerName}
                onChange={(e) => setFormData({ ...formData, partnerName: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
            </div>

            {/* Side and Scope */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Side
                </label>
                <select
                  value={formData.side}
                  onChange={(e) => setFormData({ ...formData, side: e.target.value as any })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="Buy">Buy</option>
                  <option value="Sell">Sell</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Scope
                </label>
                <select
                  value={formData.scope}
                  onChange={(e) => setFormData({ ...formData, scope: e.target.value as any })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="Full">Full</option>
                  <option value="Limited">Limited</option>
                </select>
              </div>
            </div>

            {/* Priority */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Priority
              </label>
              <select
                value={formData.priority}
                onChange={(e) => setFormData({ ...formData, priority: e.target.value as any })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="Future">Future</option>
                <option value="NearTerm">Near-term</option>
                <option value="Immediate">Immediate</option>
              </select>
            </div>

            {/* Tags */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Tags
              </label>
              
              {/* Predefined tag buttons */}
              <div className="flex gap-2 mb-3">
                {PREDEFINED_TAGS.map(tag => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => handleToggleTag(tag)}
                    className={`px-3 py-1.5 rounded-lg transition text-sm font-medium ${
                      formData.tags.includes(tag)
                        ? 'bg-blue-600 text-white hover:bg-blue-700'
                        : 'bg-white border border-gray-300 text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    {tag}
                  </button>
                ))}
              </div>
              
              {/* Custom tag input */}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && (e.preventDefault(), handleAddTag())}
                  placeholder="Add custom tag"
                  className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <button
                  type="button"
                  onClick={handleAddTag}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition"
                >
                  Add
                </button>
              </div>
              
              {/* Display all tags */}
              <div className="flex flex-wrap gap-2 mt-2">
                {formData.tags.map(tag => (
                  <span key={tag} className="px-2 py-1 bg-gray-100 text-gray-700 rounded-lg text-sm flex items-center gap-1">
                    {tag}
                    <button
                      type="button"
                      onClick={() => handleRemoveTag(tag)}
                      className="text-gray-500 hover:text-red-600"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            </div>

            {/* Required Roles */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Required Roles
              </label>
              <div className="flex gap-2 mb-2">
                {['Director', 'Manager', 'Supervisor', 'Senior', 'Associate'].map(role => (
                  <button
                    key={role}
                    type="button"
                    onClick={() => handleAddRole(role)}
                    className="px-3 py-1 bg-purple-50 text-purple-600 rounded-lg hover:bg-purple-100 transition text-sm"
                  >
                    + {role}
                  </button>
                ))}
              </div>
              <div className="space-y-2">
                {formData.requiredRoles.map(role => (
                  <div key={role.role} className="flex items-center justify-between bg-gray-50 p-2 rounded">
                    <span className="text-sm font-medium">{role.role}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-sm text-gray-600">{role.slots} slot{role.slots > 1 ? 's' : ''}</span>
                      <button
                        type="button"
                        onClick={() => handleAddRole(role.role)}
                        className="px-2 py-1 bg-blue-100 text-blue-600 rounded text-xs"
                      >
                        +1
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveRole(role.role)}
                        className="text-red-500 hover:text-red-700"
                      >
                        ×
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Date Fields */}
            <div className="grid grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Kickoff Date (Optional)
                </label>
                <input
                  type="date"
                  value={formData.kickoffDate || ''}
                  onChange={(e) => setFormData({ ...formData, kickoffDate: e.target.value || undefined })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Project End Date (Optional)
                </label>
                <input
                  type="date"
                  value={formData.plannedCompletionDate || ''}
                  onChange={(e) => setFormData({ ...formData, plannedCompletionDate: e.target.value || undefined })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Schedule By (Optional)
                </label>
                <input
                  type="date"
                  value={formData.scheduleBy || ''}
                  onChange={(e) => setFormData({ ...formData, scheduleBy: e.target.value || undefined })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            {/* Actions */}
            <div className="flex justify-between pt-4">
              {/* Delete button - only show in edit mode */}
              {isEditMode && (
                <button
                  type="button"
                  onClick={handleDeleteProject}
                  disabled={loading}
                  className={`px-4 py-2 rounded-lg transition disabled:opacity-50 ${
                    confirmDelete 
                      ? 'bg-red-600 text-white hover:bg-red-700' 
                      : 'text-red-600 border border-red-600 hover:bg-red-50'
                  }`}
                >
                  {confirmDelete ? 'Confirm Delete' : 'Delete Project'}
                </button>
              )}
              
              {/* Main action buttons */}
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition disabled:opacity-50"
                >
                  {loading ? (isEditMode ? 'Updating...' : 'Creating...') : (isEditMode ? 'Update Project' : 'Create Project')}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}