import React, { useState, useEffect, useRef } from 'react'
import { Person } from '../../../server/models'
import useBoardStore from '../state/useBoardStore'
import { useAuth } from '../state/useAuth'
import AddEditPersonModal from './AddEditPersonModal'
import { peopleAPI } from '../lib/api'

interface TeamListModalProps {
  isOpen: boolean
  onClose: () => void
}

interface InlineEditPerson {
  name: string
  title: string
  employment: 'Permanent' | 'Temporary'
  availability: 'Immediate' | 'ThisDOW' | 'NextDOW' | 'FullyUtilized'
  availabilityPct: number
  skills: string[]
  roles?: string[]
  notes?: string
}

export default function TeamListModal({ isOpen, onClose }: TeamListModalProps) {
  const { user } = useAuth()
  const { people, createPerson, updatePerson, deactivatePerson, reactivatePerson } = useBoardStore()
  
  const [showAddPersonModal, setShowAddPersonModal] = useState(false)
  const [editingPerson, setEditingPerson] = useState<Person | null>(null)
  const [confirmDeactivate, setConfirmDeactivate] = useState<string | null>(null)
  const [showInactive, setShowInactive] = useState(false)
  const [inactivePeople, setInactivePeople] = useState<Person[]>([])
  const [filter, setFilter] = useState<'all' | 'available' | 'utilized'>('all')
  const [sortField, setSortField] = useState<string>('name')
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc')
  
  // Hover insertion states
  const [isHoveringZone, setIsHoveringZone] = useState(false)
  const [mouseY, setMouseY] = useState(0)
  const [insertionIndex, setInsertionIndex] = useState<number | null>(null)
  const [showInsertionLine, setShowInsertionLine] = useState(false)
  const [inlineEditIndex, setInlineEditIndex] = useState<number | null>(null)
  const [inlineEditData, setInlineEditData] = useState<InlineEditPerson>({
    name: '',
    title: '',
    employment: 'Permanent',
    availability: 'Immediate',
    availabilityPct: 100,
    skills: [],
    roles: [],
    notes: ''
  })
  const [skillsInput, setSkillsInput] = useState('')
  
  // Inline editing for existing rows
  const [editingPersonId, setEditingPersonId] = useState<string | null>(null)
  const [editingPersonData, setEditingPersonData] = useState<InlineEditPerson>({
    name: '',
    title: '',
    employment: 'Permanent',
    availability: 'Immediate',
    availabilityPct: 100,
    skills: [],
    roles: [],
    notes: ''
  })
  const [editingSkillsInput, setEditingSkillsInput] = useState('')
  
  // Role dropdown state
  const [showRoleDropdown, setShowRoleDropdown] = useState<string | null>(null)
  const [showNewRoleDropdown, setShowNewRoleDropdown] = useState(false)
  
  // Flag to prevent duplicate creation
  const [isSaving, setIsSaving] = useState(false) // Single flag for save state
  
  const tableRef = useRef<HTMLTableElement>(null)
  const hoverZoneRef = useRef<HTMLDivElement>(null)
  
  const canEdit = user?.role === 'Admin' || user?.role === 'Scheduler'
  
  const availableRoles = ['Director', 'Manager', 'Supervisor', 'Senior', 'Associate']

  // Load inactive people when showing them
  useEffect(() => {
    if (showInactive) {
      loadInactivePeople()
    }
  }, [showInactive])

  const loadInactivePeople = async () => {
    try {
      const inactive = await peopleAPI.list({ active: false })
      setInactivePeople(inactive)
    } catch (error) {
      console.error('Failed to load inactive people:', error)
    }
  }

  // Filter people based on availability
  const getFilteredPeople = () => {
    let peopleToShow = showInactive ? inactivePeople : people
    
    if (filter === 'available') {
      peopleToShow = peopleToShow.filter(p => 
        p.availability === 'Immediate' || 
        p.availability === 'ThisDOW' || 
        p.availability === 'NextDOW'
      )
    } else if (filter === 'utilized') {
      peopleToShow = peopleToShow.filter(p => p.availability === 'FullyUtilized')
    }
    
    return peopleToShow
  }

  // Sort people
  const sortedPeople = [...getFilteredPeople()].sort((a, b) => {
    let aValue: any = a[sortField as keyof Person]
    let bValue: any = b[sortField as keyof Person]
    
    if (sortField === 'skills') {
      aValue = (a.skills || []).length
      bValue = (b.skills || []).length
    }
    
    if (sortField === 'roles') {
      aValue = (a.roles || []).length
      bValue = (b.roles || []).length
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
        name: '',
        title: '',
        employment: 'Permanent',
        availability: 'Immediate',
        availabilityPct: 100,
        skills: [],
        roles: [],
        notes: ''
      })
      setSkillsInput('')
      setIsSaving(false) // Reset saving flag
      setShowInsertionLine(false)
      setIsHoveringZone(false)
    }
  }

  // Save inline edit for new row - ONLY called on Enter key
  const saveInlineEdit = async () => {
    // Only save if the required fields are filled
    if (!inlineEditData.name || !inlineEditData.title) {
      return
    }
    
    // Prevent duplicate saves
    if (isSaving) {
      return
    }
    
    try {
      // Set saving flag
      setIsSaving(true)
      
      // Always parse skills from the skillsInput field
      const skills = skillsInput.split(',').map(s => s.trim()).filter(s => s.length > 0)
      
      await createPerson({
        ...inlineEditData,
        skills,
        active: true
      })
      
      // Reset inline edit only after successful save
      setInlineEditIndex(null)
      setInlineEditData({
        name: '',
        title: '',
        employment: 'Permanent',
        availability: 'Immediate',
        availabilityPct: 100,
        skills: [],
        roles: [],
        notes: ''
      })
      setSkillsInput('')
    } catch (error) {
      console.error('Failed to create person:', error)
      // Don't reset form on error so user can try again
    } finally {
      // Always reset the saving flag
      setIsSaving(false)
    }
  }
  
  // Handle key press in inline edit - ONLY Enter saves, Escape cancels
  const handleInlineKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      saveInlineEdit()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      handleCancelInline()
    }
    // No Tab key save - let Tab work normally for navigation
  }

  // Cancel inline edit
  const handleCancelInline = () => {
    // Don't allow cancel while saving
    if (isSaving) return
    
    setInlineEditIndex(null)
    setInlineEditData({
      name: '',
      title: '',
      employment: 'Permanent',
      availability: 'Immediate',
      availabilityPct: 100,
      skills: [],
      roles: [],
      notes: ''
    })
    setSkillsInput('')
  }

  const getAvailabilityColor = (availability: string) => {
    switch (availability) {
      case 'Immediate':
        return 'bg-green-100 text-green-700'
      case 'ThisDOW':
        return 'bg-blue-100 text-blue-700'
      case 'NextDOW':
        return 'bg-yellow-100 text-yellow-700'
      case 'FullyUtilized':
        return 'bg-red-100 text-red-700'
      default:
        return 'bg-gray-100 text-gray-700'
    }
  }

  const getAvailabilityPctColor = (pct: number) => {
    if (pct === 100) return 'bg-green-500'
    if (pct === 75) return 'bg-blue-500'
    if (pct === 50) return 'bg-yellow-500'
    return 'bg-red-500'
  }

  const handleDeactivatePerson = async (personId: string) => {
    if (!confirmDeactivate || confirmDeactivate !== personId) {
      setConfirmDeactivate(personId)
      return
    }
    
    try {
      await deactivatePerson(personId)
      setConfirmDeactivate(null)
    } catch (error) {
      console.error('Failed to deactivate person:', error)
      alert('Failed to deactivate team member')
    }
  }

  const handleReactivatePerson = async (personId: string) => {
    try {
      await reactivatePerson(personId)
      await loadInactivePeople()
    } catch (error) {
      console.error('Failed to reactivate person:', error)
      alert('Failed to reactivate team member')
    }
  }

  const handleEditPerson = (person: Person) => {
    setEditingPerson(person)
  }

  const handleCloseEditModal = () => {
    setEditingPerson(null)
    if (showInactive) {
      loadInactivePeople()
    }
  }
  
  // Start inline editing of existing row
  const startInlineEdit = (person: Person) => {
    if (!canEdit) return
    setEditingPersonId(person.id)
    setEditingPersonData({
      name: person.name,
      title: person.title,
      employment: person.employment,
      availability: person.availability,
      availabilityPct: person.availabilityPct,
      skills: person.skills || [],
      roles: person.roles || [],
      notes: person.notes || ''
    })
    setEditingSkillsInput((person.skills || []).join(', '))
  }
  
  // Auto-save field on blur for existing row
  const handleFieldBlur = async (personId: string, field: keyof InlineEditPerson) => {
    if (!editingPersonId || editingPersonId !== personId) return
    
    try {
      const updateData: any = {}
      
      if (field === 'skills') {
        const skills = editingSkillsInput
          .split(',')
          .map(s => s.trim())
          .filter(s => s.length > 0)
        updateData.skills = skills
      } else {
        updateData[field] = editingPersonData[field as keyof InlineEditPerson]
      }
      
      await updatePerson(personId, updateData)
    } catch (error) {
      console.error('Failed to update person:', error)
    }
  }
  
  // Add role to person
  const handleAddRole = async (personId: string, role: string) => {
    const person = people.find(p => p.id === personId)
    if (!person) return
    
    const currentRoles = person.roles || []
    if (!currentRoles.includes(role)) {
      try {
        await updatePerson(personId, {
          roles: [...currentRoles, role]
        })
      } catch (error) {
        console.error('Failed to add role:', error)
      }
    }
    setShowRoleDropdown(null)
  }
  
  // Remove role from person
  const handleRemoveRole = async (personId: string, role: string) => {
    const person = people.find(p => p.id === personId)
    if (!person) return
    
    const currentRoles = person.roles || []
    const updatedRoles = currentRoles.filter(r => r !== role)
    
    try {
      await updatePerson(personId, {
        roles: updatedRoles
      })
    } catch (error) {
      console.error('Failed to remove role:', error)
    }
  }
  
  // Add role to new inline edit row
  const handleAddRoleToNew = (role: string) => {
    const currentRoles = inlineEditData.roles || []
    if (!currentRoles.includes(role)) {
      setInlineEditData({
        ...inlineEditData,
        roles: [...currentRoles, role]
      })
    }
    setShowNewRoleDropdown(false)
  }
  
  // Remove role from new inline edit row
  const handleRemoveRoleFromNew = (role: string) => {
    const currentRoles = inlineEditData.roles || []
    const updatedRoles = currentRoles.filter(r => r !== role)
    setInlineEditData({
      ...inlineEditData,
      roles: updatedRoles
    })
  }

  if (!isOpen) return null

  // Build display rows with inline edit
  const displayRows = []
  for (let i = 0; i <= sortedPeople.length; i++) {
    if (inlineEditIndex === i) {
      displayRows.push('inline-edit')
    }
    if (i < sortedPeople.length) {
      displayRows.push(sortedPeople[i])
    }
  }

  return (
    <>
      <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-xl shadow-2xl w-[calc(100vw-2rem)] max-w-[95vw] h-[90vh] flex flex-col">
          {/* Header */}
          <div className="px-6 py-4 border-b border-gray-200">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-2xl font-bold text-gray-900">Team Lists</h2>
              <div className="flex items-center gap-3">
                {canEdit && (
                  <button
                    onClick={() => setShowAddPersonModal(true)}
                    className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition text-sm font-medium"
                  >
                    Add Team Member (Modal)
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
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <label className="text-sm text-gray-600">Show:</label>
                <div className="flex gap-1">
                  <button
                    onClick={() => setFilter('all')}
                    className={`px-3 py-1 text-sm rounded-lg transition ${
                      filter === 'all' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                    }`}
                  >
                    All
                  </button>
                  <button
                    onClick={() => setFilter('available')}
                    className={`px-3 py-1 text-sm rounded-lg transition ${
                      filter === 'available' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                    }`}
                  >
                    Available
                  </button>
                  <button
                    onClick={() => setFilter('utilized')}
                    className={`px-3 py-1 text-sm rounded-lg transition ${
                      filter === 'utilized' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                    }`}
                  >
                    Fully Utilized
                  </button>
                </div>
              </div>
              
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="showInactive"
                  checked={showInactive}
                  onChange={(e) => setShowInactive(e.target.checked)}
                  className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                />
                <label htmlFor="showInactive" className="text-sm text-gray-700">
                  Show Inactive Members
                </label>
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
                    className="absolute left-2 w-8 h-8 bg-indigo-600 hover:bg-indigo-700 text-white rounded-full flex items-center justify-center shadow-lg transition-all transform hover:scale-110"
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
                  <th className="w-[15%] px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                      onClick={() => handleSort('name')}>
                    Name
                    {sortField === 'name' && (
                      <span className="ml-1">{sortDirection === 'asc' ? '↑' : '↓'}</span>
                    )}
                  </th>
                  <th className="w-[12%] px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                      onClick={() => handleSort('title')}>
                    Title
                    {sortField === 'title' && (
                      <span className="ml-1">{sortDirection === 'asc' ? '↑' : '↓'}</span>
                    )}
                  </th>
                  <th className="w-[10%] px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                      onClick={() => handleSort('employment')}>
                    Type
                    {sortField === 'employment' && (
                      <span className="ml-1">{sortDirection === 'asc' ? '↑' : '↓'}</span>
                    )}
                  </th>
                  <th className="w-[12%] px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                      onClick={() => handleSort('availability')}>
                    Availability
                    {sortField === 'availability' && (
                      <span className="ml-1">{sortDirection === 'asc' ? '↑' : '↓'}</span>
                    )}
                  </th>
                  <th className="w-[10%] px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                      onClick={() => handleSort('availabilityPct')}>
                    % Avail
                    {sortField === 'availabilityPct' && (
                      <span className="ml-1">{sortDirection === 'asc' ? '↑' : '↓'}</span>
                    )}
                  </th>
                  <th className="w-[18%] px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                      onClick={() => handleSort('skills')}>
                    Skills
                    {sortField === 'skills' && (
                      <span className="ml-1">{sortDirection === 'asc' ? '↑' : '↓'}</span>
                    )}
                  </th>
                  <th className="w-[15%] px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                      onClick={() => handleSort('roles')}>
                    Roles
                    {sortField === 'roles' && (
                      <span className="ml-1">{sortDirection === 'asc' ? '↑' : '↓'}</span>
                    )}
                  </th>
                  <th className="w-[8%] px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    PTO
                  </th>
                  {canEdit && (
                    <th className="w-[10%] px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Actions
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {displayRows.map((item, idx) => {
                  // Show insertion line
                  if (showInsertionLine && insertionIndex === idx && item !== 'inline-edit') {
                    return (
                      <tr key={`insertion-${idx}`} className="insertion-line">
                        <td colSpan={canEdit ? 9 : 8} className="p-0">
                          <div className="h-1 bg-indigo-500 animate-pulse"></div>
                        </td>
                      </tr>
                    )
                  }
                  
                  // Show inline edit row
                  if (item === 'inline-edit') {
                    return (
                      <tr key={`inline-${idx}`} className={`bg-blue-50/30 ${isSaving ? 'opacity-50' : ''}`}>
                        <td className="px-6 py-4">
                          <input
                            type="text"
                            value={inlineEditData.name}
                            onChange={(e) => setInlineEditData({ ...inlineEditData, name: e.target.value })}
                            onKeyDown={handleInlineKeyDown}
                            placeholder="Full Name"
                            className="w-full bg-transparent border-0 p-0 text-sm font-medium text-gray-900 focus:ring-0 focus:outline-none"
                            autoFocus
                            disabled={isSaving}
                          />
                        </td>
                        <td className="px-6 py-4">
                          <input
                            type="text"
                            value={inlineEditData.title}
                            onChange={(e) => setInlineEditData({ ...inlineEditData, title: e.target.value })}
                            onKeyDown={handleInlineKeyDown}
                            placeholder="Job Title"
                            className="w-full bg-transparent border-0 p-0 text-sm text-gray-600 focus:ring-0 focus:outline-none"
                            disabled={isSaving}
                          />
                        </td>
                        <td className="px-6 py-4">
                          <select
                            value={inlineEditData.employment}
                            onChange={(e) => {
                              setInlineEditData({ ...inlineEditData, employment: e.target.value as 'Permanent' | 'Temporary' })
                            }}
                            onKeyDown={handleInlineKeyDown}
                            className="bg-transparent border-0 p-0 text-xs font-medium focus:ring-0 focus:outline-none cursor-pointer"
                            disabled={isSaving}
                          >
                            <option value="Permanent">Permanent</option>
                            <option value="Temporary">Temporary</option>
                          </select>
                        </td>
                        <td className="px-6 py-4">
                          <select
                            value={inlineEditData.availability}
                            onChange={(e) => {
                              setInlineEditData({ ...inlineEditData, availability: e.target.value as any })
                            }}
                            onKeyDown={handleInlineKeyDown}
                            className="bg-transparent border-0 p-0 text-xs font-medium focus:ring-0 focus:outline-none cursor-pointer"
                            disabled={isSaving}
                          >
                            <option value="Immediate">Immediate</option>
                            <option value="ThisDOW">This DOW</option>
                            <option value="NextDOW">Next DOW</option>
                            <option value="FullyUtilized">Fully Utilized</option>
                          </select>
                        </td>
                        <td className="px-6 py-4">
                          <input
                            type="number"
                            value={inlineEditData.availabilityPct}
                            onChange={(e) => setInlineEditData({ ...inlineEditData, availabilityPct: parseInt(e.target.value) || 100 })}
                            onKeyDown={handleInlineKeyDown}
                            min="0"
                            max="100"
                            step="25"
                            className="w-20 bg-transparent border-0 p-0 text-sm text-gray-700 focus:ring-0 focus:outline-none"
                            disabled={isSaving}
                          />
                        </td>
                        <td className="px-6 py-4">
                          <input
                            type="text"
                            value={skillsInput}
                            onChange={(e) => setSkillsInput(e.target.value)}
                            onKeyDown={handleInlineKeyDown}
                            placeholder="Skills (comma-separated)"
                            className="w-full bg-transparent border-0 p-0 text-sm text-gray-600 focus:ring-0 focus:outline-none"
                            disabled={isSaving}
                          />
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex flex-wrap gap-1 items-center">
                            {(inlineEditData.roles || []).map((role, roleIdx) => (
                              <span
                                key={roleIdx}
                                className="inline-flex items-center px-2 py-0.5 text-xs bg-blue-100 text-blue-700 rounded-full"
                              >
                                {role}
                                <button
                                  onClick={() => handleRemoveRoleFromNew(role)}
                                  className="ml-1 text-blue-600 hover:text-blue-800"
                                >
                                  ×
                                </button>
                              </span>
                            ))}
                            <div className="relative">
                              <button
                                onClick={() => setShowNewRoleDropdown(!showNewRoleDropdown)}
                                className="px-1.5 py-0.5 text-xs bg-gray-200 text-gray-600 rounded hover:bg-gray-300"
                                disabled={isSaving}
                              >
                                +
                              </button>
                              {showNewRoleDropdown && (
                                <div className="absolute z-10 mt-1 bg-white border border-gray-200 rounded shadow-lg">
                                  {availableRoles.filter(r => !(inlineEditData.roles || []).includes(r)).map(role => (
                                    <button
                                      key={role}
                                      onClick={() => handleAddRoleToNew(role)}
                                      className="block w-full px-3 py-1 text-left text-sm hover:bg-gray-100"
                                    >
                                      {role}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <span className="text-gray-400 text-xs">None</span>
                        </td>
                        <td className="px-6 py-4">
                          <span className="text-gray-400 text-xs">-</span>
                        </td>
                      </tr>
                    )
                  }
                  
                  // Regular person row
                  const person = item as Person
                  const isEditingRow = editingPersonId === person.id
                  
                  return (
                    <React.Fragment key={person.id}>
                      {showInsertionLine && insertionIndex === idx && (
                        <tr className="insertion-line">
                          <td colSpan={canEdit ? 9 : 8} className="p-0">
                            <div className="h-1 bg-indigo-500 animate-pulse"></div>
                          </td>
                        </tr>
                      )}
                      <tr 
                        className={`hover:bg-gray-50 transition-colors ${!person.active ? 'opacity-60' : ''} ${canEdit && !isEditingRow ? 'cursor-pointer' : ''}`}
                        onClick={() => !isEditingRow && canEdit && startInlineEdit(person)}
                      >
                        <td className="px-6 py-4 whitespace-nowrap">
                          {isEditingRow ? (
                            <input
                              type="text"
                              value={editingPersonData.name}
                              onChange={(e) => setEditingPersonData({ ...editingPersonData, name: e.target.value })}
                              onBlur={() => handleFieldBlur(person.id, 'name')}
                              onClick={(e) => e.stopPropagation()}
                              className="w-full bg-transparent border-0 p-0 text-sm font-medium text-gray-900 focus:ring-0 focus:outline-none"
                              autoFocus
                            />
                          ) : (
                            <span className="text-sm font-medium text-gray-900 truncate block">{person.name}</span>
                          )}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          {isEditingRow ? (
                            <input
                              type="text"
                              value={editingPersonData.title}
                              onChange={(e) => setEditingPersonData({ ...editingPersonData, title: e.target.value })}
                              onBlur={() => handleFieldBlur(person.id, 'title')}
                              onClick={(e) => e.stopPropagation()}
                              className="w-full bg-transparent border-0 p-0 text-sm text-gray-600 focus:ring-0 focus:outline-none"
                            />
                          ) : (
                            <span className="text-sm text-gray-600 truncate block">{person.title}</span>
                          )}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          {isEditingRow ? (
                            <select
                              value={editingPersonData.employment}
                              onChange={(e) => {
                                setEditingPersonData({ ...editingPersonData, employment: e.target.value as 'Permanent' | 'Temporary' })
                                handleFieldBlur(person.id, 'employment')
                              }}
                              onClick={(e) => e.stopPropagation()}
                              className="bg-transparent border-0 p-0 text-xs font-medium focus:ring-0 focus:outline-none cursor-pointer"
                            >
                              <option value="Permanent">Permanent</option>
                              <option value="Temporary">Temporary</option>
                            </select>
                          ) : (
                            <span className={`px-2 py-1 text-xs font-medium rounded-full ${
                              person.employment === 'Permanent' ? 'bg-green-100 text-green-700' : 'bg-orange-100 text-orange-700'
                            }`}>
                              {person.employment}
                            </span>
                          )}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          {isEditingRow ? (
                            <select
                              value={editingPersonData.availability}
                              onChange={(e) => {
                                setEditingPersonData({ ...editingPersonData, availability: e.target.value as any })
                                handleFieldBlur(person.id, 'availability')
                              }}
                              onClick={(e) => e.stopPropagation()}
                              className="bg-transparent border-0 p-0 text-xs font-medium focus:ring-0 focus:outline-none cursor-pointer"
                            >
                              <option value="Immediate">Immediate</option>
                              <option value="ThisDOW">This DOW</option>
                              <option value="NextDOW">Next DOW</option>
                              <option value="FullyUtilized">Fully Utilized</option>
                            </select>
                          ) : (
                            <span className={`px-2 py-1 text-xs font-medium rounded-full ${getAvailabilityColor(person.availability)}`}>
                              {person.availability}
                              {person.availabilityDOW && ` (${person.availabilityDOW})`}
                            </span>
                          )}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          {isEditingRow ? (
                            <input
                              type="number"
                              value={editingPersonData.availabilityPct}
                              onChange={(e) => setEditingPersonData({ ...editingPersonData, availabilityPct: parseInt(e.target.value) || 0 })}
                              onBlur={() => handleFieldBlur(person.id, 'availabilityPct')}
                              onClick={(e) => e.stopPropagation()}
                              min="0"
                              max="100"
                              step="25"
                              className="w-20 bg-transparent border-0 p-0 text-sm text-gray-700 focus:ring-0 focus:outline-none"
                            />
                          ) : (
                            <div className="flex items-center gap-2">
                              <div className="w-12 bg-gray-200 rounded-full h-2">
                                <div
                                  className={`h-2 rounded-full ${getAvailabilityPctColor(person.availabilityPct)}`}
                                  style={{ width: `${person.availabilityPct}%` }}
                                />
                              </div>
                              <span className="text-sm text-gray-700">{Math.round(person.availabilityPct)}%</span>
                            </div>
                          )}
                        </td>
                        <td className="px-6 py-4 text-sm">
                          {isEditingRow ? (
                            <input
                              type="text"
                              value={editingSkillsInput}
                              onChange={(e) => setEditingSkillsInput(e.target.value)}
                              onBlur={() => handleFieldBlur(person.id, 'skills')}
                              onClick={(e) => e.stopPropagation()}
                              placeholder="Skills (comma-separated)"
                              className="w-full bg-transparent border-0 p-0 text-sm text-gray-600 focus:ring-0 focus:outline-none"
                            />
                          ) : (
                            <div className="max-w-full">
                              {person.skills && person.skills.length > 0 ? (
                                <span className="text-sm text-gray-600 truncate block">{person.skills.join(', ')}</span>
                              ) : (
                                <span className="text-gray-400">None</span>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm">
                          <div className="flex flex-wrap gap-1 items-center relative">
                            {(person.roles || []).map((role, roleIdx) => (
                              <span
                                key={roleIdx}
                                className="inline-flex items-center px-2 py-0.5 text-xs bg-blue-100 text-blue-700 rounded-full"
                              >
                                {role}
                                {canEdit && (
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      handleRemoveRole(person.id, role)
                                    }}
                                    className="ml-1 text-blue-600 hover:text-blue-800"
                                  >
                                    ×
                                  </button>
                                )}
                              </span>
                            ))}
                            {canEdit && (
                              <div className="relative">
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    setShowRoleDropdown(showRoleDropdown === person.id ? null : person.id)
                                  }}
                                  className="px-1.5 py-0.5 text-xs bg-gray-200 text-gray-600 rounded hover:bg-gray-300"
                                >
                                  +
                                </button>
                                {showRoleDropdown === person.id && (
                                  <div className="absolute z-10 mt-1 bg-white border border-gray-200 rounded shadow-lg">
                                    {availableRoles.filter(r => !(person.roles || []).includes(r)).map(role => (
                                      <button
                                        key={role}
                                        onClick={(e) => {
                                          e.stopPropagation()
                                          handleAddRole(person.id, role)
                                        }}
                                        className="block w-full px-3 py-1 text-left text-sm hover:bg-gray-100"
                                      >
                                        {role}
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          {person.ptoPeriods && person.ptoPeriods.length > 0 ? (
                            <span className="text-xs bg-orange-100 text-orange-700 px-2 py-1 rounded">
                              {person.ptoPeriods.length} PTO
                            </span>
                          ) : (
                            <span className="text-gray-400 text-xs">None</span>
                          )}
                        </td>
                        {canEdit && (
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                            <div className="flex items-center gap-2">
                              <button
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleEditPerson(person)
                                }}
                                className="text-indigo-600 hover:text-indigo-900"
                              >
                                Edit
                              </button>
                              {person.active ? (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    handleDeactivatePerson(person.id)
                                  }}
                                  className={confirmDeactivate === person.id ? 'text-red-600' : 'text-gray-600 hover:text-red-600'}
                                >
                                  {confirmDeactivate === person.id ? 'Confirm?' : 'Deactivate'}
                                </button>
                              ) : (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    handleReactivatePerson(person.id)
                                  }}
                                  className="text-green-600 hover:text-green-900"
                                >
                                  Reactivate
                                </button>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    </React.Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Modals */}
      {showAddPersonModal && (
        <AddEditPersonModal
          isOpen={showAddPersonModal}
          onClose={() => setShowAddPersonModal(false)}
          person={null}
        />
      )}

      {editingPerson && (
        <AddEditPersonModal
          isOpen={!!editingPerson}
          onClose={handleCloseEditModal}
          person={editingPerson}
        />
      )}
    </>
  )
}