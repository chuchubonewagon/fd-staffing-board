import React, { useState, useRef } from 'react'
import { Project } from '../../../server/models'
import useBoardStore from '../state/useBoardStore'
import { useAuth } from '../state/useAuth'
import NewProjectModal from './NewProjectModal'

interface ProjectListModalProps {
  isOpen: boolean
  onClose: () => void
}

interface InlineEditProject {
  clientName: string
  projectName: string
  targetName: string
  partnerName: string
  side: 'Buy' | 'Sell'
  scope: 'Full' | 'Limited'
  priority: 'Immediate' | 'NearTerm' | 'Future'
  notes?: string
}

export default function ProjectListModal({ isOpen, onClose }: ProjectListModalProps) {
  const { user } = useAuth()
  const { projects, createProject, updateProject, deleteProject, markProjectActive, markProjectComplete, unarchiveProject } = useBoardStore()
  
  const [showNewProjectModal, setShowNewProjectModal] = useState(false)
  const [editingProject, setEditingProject] = useState<Project | null>(null)
  const [showEditForm, setShowEditForm] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)
  const [confirmArchive, setConfirmArchive] = useState<string | null>(null)
  const [sortField, setSortField] = useState<string>('clientName')
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc')
  
  // Filter states
  const [statusFilter, setStatusFilter] = useState<string>('All')
  const [partnerFilter, setPartnerFilter] = useState<string>('All')
  const [directorFilter, setDirectorFilter] = useState<string>('All')
  
  // Inline editing for existing rows
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null)
  const [editingProjectData, setEditingProjectData] = useState<InlineEditProject & { tags: string[] }>({
    clientName: '',
    projectName: '',
    targetName: '',
    partnerName: '',
    side: 'Buy',
    scope: 'Full',
    priority: 'Future',
    notes: '',
    tags: []
  })
  
  // Hover insertion states
  const [isHoveringZone, setIsHoveringZone] = useState(false)
  const [mouseY, setMouseY] = useState(0)
  const [insertionIndex, setInsertionIndex] = useState<number | null>(null)
  const [showInsertionLine, setShowInsertionLine] = useState(false)
  const [inlineEditIndex, setInlineEditIndex] = useState<number | null>(null)
  const [inlineEditData, setInlineEditData] = useState<InlineEditProject>({
    clientName: '',
    projectName: '',
    targetName: '',
    partnerName: '',
    side: 'Buy',
    scope: 'Full',
    priority: 'Future',
    notes: ''
  })
  
  const tableRef = useRef<HTMLTableElement>(null)
  const hoverZoneRef = useRef<HTMLDivElement>(null)
  
  // Edit form state
  const [editFormData, setEditFormData] = useState({
    clientName: '',
    projectName: '',
    targetName: '',
    partnerName: '',
    side: 'Buy' as 'Buy' | 'Sell',
    scope: 'Full' as 'Full' | 'Limited',
    priority: 'Future' as 'Immediate' | 'NearTerm' | 'Future',
    notes: ''
  })

  const canEdit = user?.role === 'Admin' || user?.role === 'Scheduler'
  
  // Get assignments and people from store
  const assignments = useBoardStore(state => state.assignments)
  const people = useBoardStore(state => state.people)
  
  
  // Get director for a project
  const getProjectDirector = (project: Project) => {
    const directorAssignment = assignments.find(
      a => a.projectId === project.id && a.roleOnProject === 'Director'
    )
    if (!directorAssignment) return null
    return people.find(p => p.id === directorAssignment.personId)
  }
  
  // Get other staffed people for a project (not Partner or Director)
  const getOtherStaffed = (project: Project) => {
    const otherAssignments = assignments.filter(
      a => a.projectId === project.id && 
      a.roleOnProject !== 'Partner' && 
      a.roleOnProject !== 'Director'
    )
    return otherAssignments.map(a => {
      const person = people.find(p => p.id === a.personId)
      return person ? { name: person.name, role: a.roleOnProject || 'Unknown' } : null
    }).filter(Boolean)
  }
  
  // Get unique partners and directors for filters
  const uniquePartners = [...new Set(
    projects
      .map(p => p.partnerName)
      .filter(Boolean)
  )].sort()
  
  const uniqueDirectors = [...new Set(
    projects
      .map(p => getProjectDirector(p))
      .filter(Boolean)
      .map(p => p!.name)
  )].sort()

  // Calculate staffing percentage for a project
  const getStaffingPercentage = (project: Project) => {
    const totalSlots = project.requiredRoles.reduce((sum, role) => sum + role.slots, 0)
    if (totalSlots === 0) return 100
    
    const assignments = useBoardStore.getState().assignments.filter(a => a.projectId === project.id)
    
    // Count filled positions respecting per-role slot limits
    const filledSlots = project.requiredRoles.reduce((sum, role) => {
      // Count assignments for this specific role
      const roleAssignments = assignments.filter(a => a.roleOnProject === role.role)
      // Cap at the role's slot limit
      const filledForRole = Math.min(roleAssignments.length, role.slots)
      return sum + filledForRole
    }, 0)
    
    // Calculate percentage and clamp to [0, 100]
    const rawPercentage = Math.round((filledSlots / totalSlots) * 100)
    return Math.min(100, Math.max(0, rawPercentage))
  }

  // Get project status
  const getProjectStatus = (project: Project) => {
    if (project.completedAt) return 'Complete'
    if (project.activeAt) return 'Active'
    if (project.fullyStaffed) return 'Fully Staffed'
    if (project.archivedAt) return 'Archived'
    return 'Not Started'
  }

  // Filter projects
  const filteredProjects = projects.filter(project => {
    // Status filter
    if (statusFilter !== 'All') {
      const status = getProjectStatus(project)
      if (statusFilter !== status) return false
    }
    
    // Partner filter
    if (partnerFilter !== 'All') {
      if (!project.partnerName || project.partnerName !== partnerFilter) return false
    }
    
    // Director filter
    if (directorFilter !== 'All') {
      const director = getProjectDirector(project)
      if (!director || director.name !== directorFilter) return false
    }
    
    return true
  })
  
  // Sort projects
  const sortedProjects = [...filteredProjects].sort((a, b) => {
    let aValue: any = a[sortField as keyof Project]
    let bValue: any = b[sortField as keyof Project]
    
    if (sortField === 'status') {
      aValue = getProjectStatus(a)
      bValue = getProjectStatus(b)
    } else if (sortField === 'staffing') {
      aValue = getStaffingPercentage(a)
      bValue = getStaffingPercentage(b)
    }
    
    if (aValue < bValue) return sortDirection === 'asc' ? -1 : 1
    if (aValue > bValue) return sortDirection === 'asc' ? 1 : -1
    return 0
  })

  // Handle sorting
  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc')
    } else {
      setSortField(field)
      setSortDirection('asc')
    }
  }

  // Handle mouse movement in hover zone
  const handleMouseMove = (e: React.MouseEvent) => {
    if (!tableRef.current) return
    
    const rect = tableRef.current.getBoundingClientRect()
    const y = e.clientY - rect.top
    setMouseY(y)
    
    // Calculate insertion index based on row positions
    const rows = tableRef.current.querySelectorAll('tbody tr:not(.insertion-line)')
    let insertIdx = 0
    
    for (let i = 0; i < rows.length; i++) {
      const rowRect = rows[i].getBoundingClientRect()
      const rowMiddle = rowRect.top - rect.top + rowRect.height / 2
      
      if (y > rowMiddle) {
        insertIdx = i + 1
      } else {
        break
      }
    }
    
    setInsertionIndex(insertIdx)
  }

  // Handle plus button click
  const handlePlusClick = () => {
    if (insertionIndex !== null) {
      setInlineEditIndex(insertionIndex)
      setInlineEditData({
        clientName: '',
        projectName: '',
        targetName: '',
        partnerName: '',
        side: 'Buy',
        scope: 'Full',
        priority: 'Future',
        notes: ''
      })
      setShowInsertionLine(false)
      setIsHoveringZone(false)
    }
  }


  // Cancel inline edit
  const handleCancelInline = () => {
    setInlineEditIndex(null)
    setInlineEditData({
      clientName: '',
      projectName: '',
      targetName: '',
      partnerName: '',
      side: 'Buy',
      scope: 'Full',
      priority: 'Future',
      notes: ''
    })
  }

  const handleEditClick = (project: Project) => {
    setEditingProject(project)
    setEditFormData({
      clientName: project.clientName,
      projectName: project.projectName,
      targetName: project.targetName || '',
      partnerName: project.partnerName || '',
      side: project.side,
      scope: project.scope,
      priority: project.priority,
      notes: project.notes || ''
    })
    setShowEditForm(true)
  }

  const handleSaveEdit = async () => {
    if (!editingProject) return
    
    try {
      await updateProject(editingProject.id, editFormData)
      setShowEditForm(false)
      setEditingProject(null)
    } catch (error) {
      console.error('Failed to update project:', error)
      alert('Failed to update project')
    }
  }

  const handleDeleteProject = async (projectId: string) => {
    if (!confirmDelete || confirmDelete !== projectId) {
      setConfirmDelete(projectId)
      return
    }
    
    try {
      // Permanently delete the project
      await deleteProject(projectId)
      setConfirmDelete(null)
    } catch (error) {
      console.error('Failed to delete project:', error)
      alert('Failed to delete project')
    }
  }

  const handleArchiveProject = async (projectId: string) => {
    if (!confirmArchive || confirmArchive !== projectId) {
      setConfirmArchive(projectId)
      return
    }
    
    try {
      // Archive the project
      await updateProject(projectId, { archivedAt: new Date().toISOString() })
      setConfirmArchive(null)
    } catch (error) {
      console.error('Failed to archive project:', error)
      alert('Failed to archive project')
    }
  }
  
  // Start inline editing of existing row
  const startInlineEdit = (project: Project) => {
    if (!canEdit) return
    setEditingProjectId(project.id)
    setEditingProjectData({
      clientName: project.clientName,
      projectName: project.projectName,
      targetName: project.targetName || '',
      partnerName: project.partnerName || '',
      side: project.side,
      scope: project.scope,
      priority: project.priority,
      notes: project.notes || '',
      tags: project.tags || []
    })
  }
  
  // Save inline edit of existing row
  const saveInlineEdit = async () => {
    if (!editingProjectId) return
    
    try {
      await updateProject(editingProjectId, editingProjectData)
      setEditingProjectId(null)
      setEditingProjectData({
        clientName: '',
        projectName: '',
        targetName: '',
        partnerName: '',
        side: 'Buy',
        scope: 'Full',
        priority: 'Future',
        notes: '',
        tags: []
      })
    } catch (error) {
      console.error('Failed to update project:', error)
      alert('Failed to update project')
    }
  }
  
  // Cancel inline edit of existing row
  const cancelInlineEdit = () => {
    setEditingProjectId(null)
    setEditingProjectData({
      clientName: '',
      projectName: '',
      targetName: '',
      partnerName: '',
      side: 'Buy',
      scope: 'Full',
      priority: 'Future',
      notes: '',
      tags: []
    })
  }
  
  // Toggle attribute tag
  const toggleAttribute = async (projectId: string, attribute: string) => {
    const project = projects.find(p => p.id === projectId)
    if (!project) return
    
    const tags = project.tags || []
    const newTags = tags.includes(attribute)
      ? tags.filter(t => t !== attribute)
      : [...tags, attribute]
    
    try {
      await updateProject(projectId, { tags: newTags })
    } catch (error) {
      console.error('Failed to update project attributes:', error)
      alert('Failed to update project attributes')
    }
  }

  const handleStatusChange = async (project: Project, newStatus: string) => {
    try {
      switch (newStatus) {
        case 'Active':
          // Check if project already has an end date
          if (project.plannedCompletionDate) {
            // Project already has end date, proceed with activation
            await markProjectActive(project.id, project.plannedCompletionDate)
          } else {
            // Project needs an end date before activation
            const plannedCompletionDate = window.prompt('This project requires an end date before it can be activated.\nEnter project end date (format: YYYY-MM-DD):')
            if (!plannedCompletionDate) return // User cancelled
            
            await markProjectActive(project.id, plannedCompletionDate)
          }
          break
        case 'Complete':
          await markProjectComplete(project.id)
          break
        case 'Not Started':
          if (project.archivedAt) {
            await unarchiveProject(project.id)
          }
          break
      }
    } catch (error) {
      console.error('Failed to change project status:', error)
      alert('Failed to change project status')
    }
  }

  if (!isOpen) return null

  return (
    <>
      <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-xl shadow-2xl w-[calc(100vw-2rem)] max-w-[95vw] h-[90vh] flex flex-col">
          {/* Header */}
          <div className="px-3 py-4 border-b border-gray-200">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-2xl font-bold text-gray-900">Project List</h2>
              <div className="flex items-center gap-3">
                {canEdit && (
                  <button
                    onClick={() => setShowNewProjectModal(true)}
                    className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition text-sm font-medium"
                  >
                    New Project
                  </button>
                )}
                <button
                  onClick={onClose}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>
            
            {/* Filters */}
            <div className="flex gap-3">
              <div className="flex-1 max-w-xs">
                <label className="block text-xs font-medium text-gray-500 mb-1">Status</label>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="All">All Statuses</option>
                  <option value="Not Started">Not Started</option>
                  <option value="Active">Active</option>
                  <option value="Fully Staffed">Fully Staffed</option>
                  <option value="Complete">Complete</option>
                  <option value="Archived">Archived</option>
                </select>
              </div>
              
              <div className="flex-1 max-w-xs">
                <label className="block text-xs font-medium text-gray-500 mb-1">Partner</label>
                <select
                  value={partnerFilter}
                  onChange={(e) => setPartnerFilter(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="All">All Partners</option>
                  {uniquePartners.map(partner => (
                    <option key={partner} value={partner}>{partner}</option>
                  ))}
                </select>
              </div>
              
              <div className="flex-1 max-w-xs">
                <label className="block text-xs font-medium text-gray-500 mb-1">Director</label>
                <select
                  value={directorFilter}
                  onChange={(e) => setDirectorFilter(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="All">All Directors</option>
                  {uniqueDirectors.map(director => (
                    <option key={director} value={director}>{director}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Content */}
          <div className="flex-1 overflow-auto overflow-x-hidden relative">
            {/* Hover Zone */}
            {canEdit && (
              <div
                ref={hoverZoneRef}
                className="absolute left-0 top-0 bottom-0 w-12 z-10"
                onMouseEnter={() => setIsHoveringZone(true)}
                onMouseLeave={() => {
                  setIsHoveringZone(false)
                  setShowInsertionLine(false)
                }}
                onMouseMove={handleMouseMove}
              >
                {/* Plus Button */}
                {isHoveringZone && (
                  <button
                    className="absolute left-2 w-8 h-8 bg-blue-600 hover:bg-blue-700 text-white rounded-full flex items-center justify-center shadow-lg transition-all transform hover:scale-110"
                    style={{ top: `${mouseY - 16}px` }}
                    onMouseEnter={() => setShowInsertionLine(true)}
                    onMouseLeave={() => setShowInsertionLine(false)}
                    onClick={handlePlusClick}
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                    </svg>
                  </button>
                )}
              </div>
            )}

            {/* Table */}
            <table ref={tableRef} className="w-full table-fixed">
              <thead className="bg-gray-50 sticky top-0 z-5">
                <tr>
                  <th className="w-[11%] px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                      onClick={() => handleSort('clientName')}>
                    Client
                    {sortField === 'clientName' && (
                      <span className="ml-1">{sortDirection === 'asc' ? '↑' : '↓'}</span>
                    )}
                  </th>
                  <th className="w-[11%] px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                      onClick={() => handleSort('projectName')}>
                    Project
                    {sortField === 'projectName' && (
                      <span className="ml-1">{sortDirection === 'asc' ? '↑' : '↓'}</span>
                    )}
                  </th>
                  <th className="w-[9%] px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                      onClick={() => handleSort('targetName')}>
                    Target
                    {sortField === 'targetName' && (
                      <span className="ml-1">{sortDirection === 'asc' ? '↑' : '↓'}</span>
                    )}
                  </th>
                  <th className="w-[6%] px-2 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Side
                  </th>
                  <th className="w-[7%] px-2 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                      onClick={() => handleSort('priority')}>
                    Priority
                    {sortField === 'priority' && (
                      <span className="ml-1">{sortDirection === 'asc' ? '↑' : '↓'}</span>
                    )}
                  </th>
                  <th className="w-[8%] px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                      onClick={() => handleSort('status')}>
                    Status
                    {sortField === 'status' && (
                      <span className="ml-1">{sortDirection === 'asc' ? '↑' : '↓'}</span>
                    )}
                  </th>
                  <th className="w-[7%] px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                      onClick={() => handleSort('staffing')}>
                    Staffing
                    {sortField === 'staffing' && (
                      <span className="ml-1">{sortDirection === 'asc' ? '↑' : '↓'}</span>
                    )}
                  </th>
                  <th className="w-[8%] px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Partner
                  </th>
                  <th className="w-[8%] px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Director
                  </th>
                  <th className="w-[14%] px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Others Staffed
                  </th>
                  <th className="w-[8%] px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Attributes
                  </th>
                  {canEdit && (
                    <th className="w-[12%] px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Actions
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {(() => {
                  const displayRows = []
                  for (let i = 0; i <= sortedProjects.length; i++) {
                    if (inlineEditIndex === i) {
                      displayRows.push('inline-edit')
                    }
                    if (i < sortedProjects.length) {
                      displayRows.push(sortedProjects[i])
                    }
                  }
                  
                  return displayRows.map((item, idx) => {
                    // Show insertion line
                    if (showInsertionLine && insertionIndex === idx && item !== 'inline-edit') {
                      return (
                        <tr key={`insertion-${idx}`} className="insertion-line">
                          <td colSpan={canEdit ? 12 : 11} className="p-0">
                            <div className="h-1 bg-blue-500 animate-pulse"></div>
                          </td>
                        </tr>
                      )
                    }
                    
                    // Show inline edit row
                    if (item === 'inline-edit') {
                      return (
                        <tr key={`inline-${idx}`} className="bg-blue-50">
                          <td className="px-3 py-4">
                            <input
                              type="text"
                              value={inlineEditData.clientName}
                              onChange={(e) => setInlineEditData({ ...inlineEditData, clientName: e.target.value })}
                              onBlur={async () => {
                                if (inlineEditData.clientName && inlineEditData.projectName) {
                                  try {
                                    await createProject({
                                      ...inlineEditData,
                                      partnerName: inlineEditData.partnerName || '',
                                      scope: inlineEditData.scope || 'Full',
                                      requiredRoles: []
                                    })
                                    setInlineEditIndex(null)
                                    setInlineEditData({
                                      clientName: '',
                                      projectName: '',
                                      targetName: '',
                                      partnerName: '',
                                      side: 'Buy',
                                      scope: 'Full',
                                      priority: 'Future',
                                      notes: ''
                                    })
                                  } catch (error) {
                                    console.error('Failed to create project:', error)
                                  }
                                }
                              }}
                              placeholder="Client Name"
                              className="w-full bg-transparent border-0 p-0 text-sm font-medium text-gray-900 focus:ring-0 focus:outline-none"
                              autoFocus
                            />
                          </td>
                          <td className="px-3 py-4">
                            <input
                              type="text"
                              value={inlineEditData.projectName}
                              onChange={(e) => setInlineEditData({ ...inlineEditData, projectName: e.target.value })}
                              onBlur={async () => {
                                if (inlineEditData.clientName && inlineEditData.projectName) {
                                  try {
                                    await createProject({
                                      ...inlineEditData,
                                      partnerName: inlineEditData.partnerName || '',
                                      scope: inlineEditData.scope || 'Full',
                                      requiredRoles: []
                                    })
                                    setInlineEditIndex(null)
                                    setInlineEditData({
                                      clientName: '',
                                      projectName: '',
                                      targetName: '',
                                      partnerName: '',
                                      side: 'Buy',
                                      scope: 'Full',
                                      priority: 'Future',
                                      notes: ''
                                    })
                                  } catch (error) {
                                    console.error('Failed to create project:', error)
                                  }
                                }
                              }}
                              placeholder="Project Name"
                              className="w-full bg-transparent border-0 p-0 text-sm text-gray-600 focus:ring-0 focus:outline-none"
                            />
                          </td>
                          <td className="px-3 py-4">
                            <input
                              type="text"
                              value={inlineEditData.targetName}
                              onChange={(e) => setInlineEditData({ ...inlineEditData, targetName: e.target.value })}
                              onBlur={async () => {
                                if (inlineEditData.clientName && inlineEditData.projectName) {
                                  try {
                                    await createProject({
                                      ...inlineEditData,
                                      partnerName: inlineEditData.partnerName || '',
                                      scope: inlineEditData.scope || 'Full',
                                      requiredRoles: []
                                    })
                                    setInlineEditIndex(null)
                                    setInlineEditData({
                                      clientName: '',
                                      projectName: '',
                                      targetName: '',
                                      partnerName: '',
                                      side: 'Buy',
                                      scope: 'Full',
                                      priority: 'Future',
                                      notes: ''
                                    })
                                  } catch (error) {
                                    console.error('Failed to create project:', error)
                                  }
                                }
                              }}
                              placeholder="Target"
                              className="w-full bg-transparent border-0 p-0 text-sm text-gray-600 focus:ring-0 focus:outline-none"
                            />
                          </td>
                          <td className="px-3 py-4">
                            <div className="flex gap-1">
                              <button
                                onClick={() => setInlineEditData({ ...inlineEditData, side: 'Buy' })}
                                className={`px-2 py-0.5 text-xs rounded transition-colors ${
                                  inlineEditData.side === 'Buy'
                                    ? 'bg-blue-500 text-white'
                                    : 'bg-gray-200 text-gray-700 hover:bg-gray-300 cursor-pointer'
                                }`}
                              >
                                Buy
                              </button>
                              <button
                                onClick={() => setInlineEditData({ ...inlineEditData, side: 'Sell' })}
                                className={`px-2 py-0.5 text-xs rounded transition-colors ${
                                  inlineEditData.side === 'Sell'
                                    ? 'bg-red-500 text-white'
                                    : 'bg-gray-200 text-gray-700 hover:bg-gray-300 cursor-pointer'
                                }`}
                              >
                                Sell
                              </button>
                            </div>
                          </td>
                          <td className="px-3 py-4">
                            <select
                              value={inlineEditData.priority}
                              onChange={(e) => setInlineEditData({ ...inlineEditData, priority: e.target.value as any })}
                              className="bg-transparent border-0 p-0 text-xs font-medium focus:ring-0 focus:outline-none cursor-pointer"
                            >
                              <option value="Future">Future</option>
                              <option value="NearTerm">Near-term</option>
                              <option value="Immediate">Immediate</option>
                            </select>
                          </td>
                          <td className="px-3 py-4">
                            <span className="text-gray-500 text-sm">Not Started</span>
                          </td>
                          <td className="px-3 py-4">
                            <span className="text-gray-500 text-sm">0%</span>
                          </td>
                          <td className="px-3 py-4">
                            <span className="text-gray-400 text-xs">-</span>
                          </td>
                          <td className="px-3 py-4">
                            <span className="text-gray-400 text-xs">-</span>
                          </td>
                          <td className="px-3 py-4">
                            <span className="text-gray-400 text-xs">-</span>
                          </td>
                          <td className="px-3 py-4">
                            <span className="text-gray-400 text-sm">None</span>
                          </td>
                          <td className="px-3 py-4">
                            <button
                              onClick={handleCancelInline}
                              className="text-gray-400 hover:text-gray-600"
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                              </svg>
                            </button>
                          </td>
                        </tr>
                      )
                    }
                    
                    // Regular project row
                    const project = item as Project
                    const status = getProjectStatus(project)
                    const staffingPct = getStaffingPercentage(project)
                    const isEditingRow = editingProjectId === project.id
                    const partner = project.partnerName
                    const director = getProjectDirector(project)
                    const othersStaffed = getOtherStaffed(project)
                    
                    return (
                      <React.Fragment key={project.id}>
                        {showInsertionLine && insertionIndex === idx && (
                          <tr className="insertion-line">
                            <td colSpan={canEdit ? 12 : 11} className="p-0">
                              <div className="h-1 bg-blue-500 animate-pulse"></div>
                            </td>
                          </tr>
                        )}
                        <tr 
                          className={`hover:bg-gray-50 transition-colors ${isEditingRow ? 'bg-blue-50' : ''} ${canEdit && !isEditingRow ? 'cursor-pointer' : ''}`}
                          onClick={() => !isEditingRow && canEdit && startInlineEdit(project)}
                        >
                          <td className="px-3 py-4 whitespace-nowrap">
                            {isEditingRow ? (
                              <input
                                type="text"
                                value={editingProjectData.clientName}
                                onChange={(e) => setEditingProjectData({ ...editingProjectData, clientName: e.target.value })}
                                onBlur={async () => {
                                  try {
                                    await updateProject(editingProjectId!, editingProjectData)
                                    setEditingProjectId(null)
                                  } catch (error) {
                                    console.error('Failed to update project:', error)
                                  }
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.currentTarget.blur()
                                  } else if (e.key === 'Escape') {
                                    setEditingProjectId(null)
                                  }
                                }}
                                onClick={(e) => e.stopPropagation()}
                                className="w-full bg-transparent border-0 p-0 text-sm font-medium text-gray-900 focus:ring-0 focus:outline-none"
                                autoFocus
                              />
                            ) : (
                              <span className="text-sm font-medium text-gray-900 truncate block">{project.clientName}</span>
                            )}
                          </td>
                          <td className="px-3 py-4 whitespace-nowrap">
                            {isEditingRow ? (
                              <input
                                type="text"
                                value={editingProjectData.projectName}
                                onChange={(e) => setEditingProjectData({ ...editingProjectData, projectName: e.target.value })}
                                onBlur={saveInlineEdit}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    saveInlineEdit()
                                  } else if (e.key === 'Escape') {
                                    cancelInlineEdit()
                                  }
                                }}
                                onClick={(e) => e.stopPropagation()}
                                className="w-full bg-transparent border-0 p-0 text-sm text-gray-600 focus:ring-0 focus:outline-none"
                              />
                            ) : (
                              <span className="text-sm text-gray-600 truncate block cursor-pointer hover:text-gray-900" title="Click to edit">{project.projectName}</span>
                            )}
                          </td>
                          <td className="px-3 py-4 whitespace-nowrap">
                            {isEditingRow ? (
                              <input
                                type="text"
                                value={editingProjectData.targetName}
                                onChange={(e) => setEditingProjectData({ ...editingProjectData, targetName: e.target.value })}
                                onBlur={saveInlineEdit}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    saveInlineEdit()
                                  } else if (e.key === 'Escape') {
                                    cancelInlineEdit()
                                  }
                                }}
                                onClick={(e) => e.stopPropagation()}
                                className="w-full bg-transparent border-0 p-0 text-sm text-gray-600 focus:ring-0 focus:outline-none"
                              />
                            ) : (
                              <span className="text-sm text-gray-600 truncate block cursor-pointer hover:text-gray-900" title="Click to edit">{project.targetName}</span>
                            )}
                          </td>
                          <td className="px-3 py-4 whitespace-nowrap">
                            <div className="flex gap-1">
                              <button
                                onClick={async (e) => {
                                  e.stopPropagation()
                                  if (canEdit) {
                                    if (isEditingRow) {
                                      const newData = { ...editingProjectData, side: 'Buy' as const }
                                      setEditingProjectData(newData)
                                      try {
                                        await updateProject(editingProjectId!, newData)
                                        setEditingProjectId(null)
                                      } catch (error) {
                                        console.error('Failed to update project:', error)
                                      }
                                    } else {
                                      try {
                                        await updateProject(project.id, { side: 'Buy' })
                                      } catch (error) {
                                        console.error('Failed to update project:', error)
                                      }
                                    }
                                  }
                                }}
                                disabled={!canEdit}
                                className={`px-2 py-0.5 text-xs rounded transition-colors ${
                                  (isEditingRow ? editingProjectData.side : project.side) === 'Buy'
                                    ? 'bg-blue-500 text-white'
                                    : canEdit
                                    ? 'bg-gray-200 text-gray-700 hover:bg-gray-300 cursor-pointer'
                                    : 'bg-gray-100 text-gray-500 cursor-not-allowed'
                                }`}
                              >
                                Buy
                              </button>
                              <button
                                onClick={async (e) => {
                                  e.stopPropagation()
                                  if (canEdit) {
                                    if (isEditingRow) {
                                      const newData = { ...editingProjectData, side: 'Sell' as const }
                                      setEditingProjectData(newData)
                                      try {
                                        await updateProject(editingProjectId!, newData)
                                        setEditingProjectId(null)
                                      } catch (error) {
                                        console.error('Failed to update project:', error)
                                      }
                                    } else {
                                      try {
                                        await updateProject(project.id, { side: 'Sell' })
                                      } catch (error) {
                                        console.error('Failed to update project:', error)
                                      }
                                    }
                                  }
                                }}
                                disabled={!canEdit}
                                className={`px-2 py-0.5 text-xs rounded transition-colors ${
                                  (isEditingRow ? editingProjectData.side : project.side) === 'Sell'
                                    ? 'bg-red-500 text-white'
                                    : canEdit
                                    ? 'bg-gray-200 text-gray-700 hover:bg-gray-300 cursor-pointer'
                                    : 'bg-gray-100 text-gray-500 cursor-not-allowed'
                                }`}
                              >
                                Sell
                              </button>
                            </div>
                          </td>
                          <td className="px-3 py-4 whitespace-nowrap">
                            {isEditingRow ? (
                              <select
                                value={editingProjectData.priority}
                                onChange={async (e) => {
                                  const newData = { ...editingProjectData, priority: e.target.value as any }
                                  setEditingProjectData(newData)
                                  try {
                                    await updateProject(editingProjectId!, newData)
                                    setEditingProjectId(null)
                                  } catch (error) {
                                    console.error('Failed to update project:', error)
                                  }
                                }}
                                onClick={(e) => e.stopPropagation()}
                                className="bg-transparent border-0 p-0 text-xs font-medium focus:ring-0 focus:outline-none cursor-pointer"
                              >
                                <option value="Future">Future</option>
                                <option value="NearTerm">Near-term</option>
                                <option value="Immediate">Immediate</option>
                              </select>
                            ) : (
                              <span className={`px-2 py-1 text-xs font-medium rounded-full ${
                                project.priority === 'Immediate' ? 'bg-red-100 text-red-700' :
                                project.priority === 'NearTerm' ? 'bg-yellow-100 text-yellow-700' :
                                'bg-gray-100 text-gray-700'
                              }`}>
                                {project.priority}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-4 whitespace-nowrap">
                            <span className={`px-2 py-1 text-xs font-medium rounded-full ${
                              status === 'Complete' ? 'bg-green-100 text-green-700' :
                              status === 'Active' ? 'bg-blue-100 text-blue-700' :
                              status === 'Fully Staffed' ? 'bg-purple-100 text-purple-700' :
                              status === 'Archived' ? 'bg-gray-100 text-gray-500' :
                              'bg-gray-100 text-gray-700'
                            }`}>
                              {status}
                            </span>
                          </td>
                          <td className="px-3 py-4 whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <div className="w-16 bg-gray-200 rounded-full h-2">
                                <div
                                  className={`h-2 rounded-full ${
                                    staffingPct === 100 ? 'bg-green-500' :
                                    staffingPct >= 75 ? 'bg-blue-500' :
                                    staffingPct >= 50 ? 'bg-yellow-500' :
                                    'bg-red-500'
                                  }`}
                                  style={{ width: `${staffingPct}%` }}
                                />
                              </div>
                              <span className="text-sm text-gray-700">{Math.round(staffingPct)}%</span>
                            </div>
                          </td>
                          <td className="px-3 py-4 whitespace-nowrap">
                            <span className="text-xs text-gray-700 truncate block">
                              {partner || '-'}
                            </span>
                          </td>
                          <td className="px-3 py-4 whitespace-nowrap">
                            <span className="text-xs text-gray-700 truncate block">
                              {director ? director.name : '-'}
                            </span>
                          </td>
                          <td className="px-3 py-4">
                            <div className="text-xs text-gray-600">
                              {othersStaffed.length === 0 ? (
                                <span className="text-gray-400">-</span>
                              ) : (
                                othersStaffed.map((staff: any, i: number) => (
                                  <div key={i} className="truncate">
                                    {staff.name} ({staff.role})
                                  </div>
                                ))
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-4 whitespace-nowrap">
                            <div className="flex gap-1">
                              <button
                                onClick={(e) => {
                                  e.stopPropagation()
                                  toggleAttribute(project.id, 'Complex')
                                }}
                                className={`px-2 py-1 text-xs font-medium rounded-full transition-colors ${
                                  (project.tags || []).includes('Complex')
                                    ? 'bg-blue-600 text-white hover:bg-blue-700'
                                    : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                                }`}
                                disabled={!canEdit}
                              >
                                Complex
                              </button>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation()
                                  toggleAttribute(project.id, 'Carve-out')
                                }}
                                className={`px-2 py-1 text-xs font-medium rounded-full transition-colors ${
                                  (project.tags || []).includes('Carve-out')
                                    ? 'bg-green-600 text-white hover:bg-green-700'
                                    : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                                }`}
                                disabled={!canEdit}
                              >
                                Carve-out
                              </button>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation()
                                  toggleAttribute(project.id, 'Sprint')
                                }}
                                className={`px-2 py-1 text-xs font-medium rounded-full transition-colors ${
                                  (project.tags || []).includes('Sprint')
                                    ? 'bg-orange-600 text-white hover:bg-orange-700'
                                    : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                                }`}
                                disabled={!canEdit}
                              >
                                Sprint
                              </button>
                            </div>
                          </td>
                          {canEdit && (
                            <td className="px-3 py-4 whitespace-nowrap text-sm">
                              {
                                <div className="flex gap-2">
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      handleEditClick(project)
                                    }}
                                    className="text-blue-600 hover:text-blue-800"
                                  >
                                    Edit (Modal)
                                </button>
                                  {status !== 'Complete' && status !== 'Active' && (
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation()
                                        handleStatusChange(project, 'Active')
                                      }}
                                      className="text-green-600 hover:text-green-800"
                                    >
                                      Activate
                                    </button>
                                  )}
                                  {status === 'Active' && (
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation()
                                        handleStatusChange(project, 'Complete')
                                      }}
                                      className="text-purple-600 hover:text-purple-800"
                                    >
                                      Complete
                                    </button>
                                  )}
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      handleArchiveProject(project.id)
                                    }}
                                    className={confirmArchive === project.id
                                      ? 'text-yellow-700 font-bold'
                                      : 'text-yellow-600 hover:text-yellow-800'
                                    }
                                  >
                                    {confirmArchive === project.id ? 'Confirm' : 'Archive'}
                                  </button>
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      handleDeleteProject(project.id)
                                    }}
                                    className={confirmDelete === project.id
                                      ? 'text-red-700 font-bold'
                                      : 'text-red-600 hover:text-red-800'
                                    }
                                  >
                                    {confirmDelete === project.id ? 'Confirm Delete' : 'Delete'}
                                  </button>
                                </div>
                              }
                            </td>
                          )}
                        </tr>
                      </React.Fragment>
                    )
                  })
                })()}
                
                {/* Show last insertion line if needed */}
                {showInsertionLine && insertionIndex === sortedProjects.length && (
                  <tr className="insertion-line">
                    <td colSpan={canEdit ? 12 : 11} className="p-0">
                      <div className="h-1 bg-blue-500 animate-pulse"></div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Edit Form Modal */}
      {showEditForm && editingProject && (
        <div className="fixed inset-0 bg-black bg-opacity-50 z-[60] flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl p-6">
            <h3 className="text-xl font-bold text-gray-900 mb-4">Edit Project</h3>
            
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Client Name</label>
                  <input
                    type="text"
                    value={editFormData.clientName}
                    onChange={(e) => setEditFormData({ ...editFormData, clientName: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Project Name</label>
                  <input
                    type="text"
                    value={editFormData.projectName}
                    onChange={(e) => setEditFormData({ ...editFormData, projectName: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Target Name</label>
                  <input
                    type="text"
                    value={editFormData.targetName}
                    onChange={(e) => setEditFormData({ ...editFormData, targetName: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Partner Name</label>
                  <input
                    type="text"
                    value={editFormData.partnerName}
                    onChange={(e) => setEditFormData({ ...editFormData, partnerName: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Side</label>
                  <select
                    value={editFormData.side}
                    onChange={(e) => setEditFormData({ ...editFormData, side: e.target.value as 'Buy' | 'Sell' })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="Buy">Buy</option>
                    <option value="Sell">Sell</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Scope</label>
                  <select
                    value={editFormData.scope}
                    onChange={(e) => setEditFormData({ ...editFormData, scope: e.target.value as 'Full' | 'Limited' })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="Full">Full</option>
                    <option value="Limited">Limited</option>
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Priority</label>
                  <select
                    value={editFormData.priority}
                    onChange={(e) => setEditFormData({ ...editFormData, priority: e.target.value as any })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="Future">Future</option>
                    <option value="NearTerm">Near-term</option>
                    <option value="Immediate">Immediate</option>
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
                  <textarea
                    value={editFormData.notes}
                    onChange={(e) => setEditFormData({ ...editFormData, notes: e.target.value })}
                    rows={3}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>
              
              <div className="flex gap-3 pt-4">
                <button
                  onClick={() => setShowEditForm(false)}
                  className="flex-1 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSaveEdit}
                  className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition"
                >
                  Save Changes
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* New Project Modal */}
      <NewProjectModal
        isOpen={showNewProjectModal}
        onClose={() => setShowNewProjectModal(false)}
      />
    </>
  )
}