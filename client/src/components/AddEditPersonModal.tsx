import React, { useState, useEffect } from 'react'
import { Person } from '../../../server/models'
import useBoardStore from '../state/useBoardStore'

interface AddEditPersonModalProps {
  isOpen: boolean
  onClose: () => void
  person?: Person | null
}

export default function AddEditPersonModal({ isOpen, onClose, person }: AddEditPersonModalProps) {
  const { createPerson, updatePerson } = useBoardStore()
  const isEditing = !!person
  
  const [formData, setFormData] = useState({
    name: '',
    title: '',
    availability: 'Immediate' as 'Immediate' | 'ThisDOW' | 'NextDOW' | 'FullyUtilized',
    availabilityPct: 100,
    availabilityDOW: '',
    employment: 'Permanent' as 'Permanent' | 'Temporary',
    skills: [] as string[],
    notes: '',
    nextAvailableAt: ''
  })
  
  const [skillInput, setSkillInput] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    if (person) {
      setFormData({
        name: person.name,
        title: person.title,
        availability: person.availability,
        availabilityPct: person.availabilityPct,
        availabilityDOW: person.availabilityDOW || '',
        employment: person.employment,
        skills: person.skills || [],
        notes: person.notes || '',
        nextAvailableAt: person.nextAvailableAt ? new Date(person.nextAvailableAt).toISOString().split('T')[0] : ''
      })
    } else {
      // Reset form for new person
      setFormData({
        name: '',
        title: '',
        availability: 'Immediate',
        availabilityPct: 100,
        availabilityDOW: '',
        employment: 'Permanent',
        skills: [],
        notes: '',
        nextAvailableAt: ''
      })
    }
  }, [person])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formData.name.trim() || !formData.title.trim()) {
      alert('Name and title are required')
      return
    }

    setIsSubmitting(true)
    try {
      // Clean up the data before sending
      const data: any = {
        name: formData.name,
        title: formData.title,
        availability: formData.availability,
        availabilityPct: formData.availabilityPct,
        employment: formData.employment,
        skills: formData.skills,
      }
      
      // Only add availabilityDOW if it has a value and is needed
      if (formData.availabilityDOW && (formData.availability === 'ThisDOW' || formData.availability === 'NextDOW')) {
        data.availabilityDOW = formData.availabilityDOW
      }
      
      // Only add notes if it has a value
      if (formData.notes) {
        data.notes = formData.notes
      }
      
      // Only add nextAvailableAt if it has a value
      if (formData.nextAvailableAt) {
        data.nextAvailableAt = new Date(formData.nextAvailableAt)
      }

      if (isEditing && person) {
        await updatePerson(person.id, data)
      } else {
        // Add active: true for new person
        await createPerson({ ...data, active: true })
      }
      onClose()
    } catch (error) {
      console.error('Failed to save person:', error)
      alert('Failed to save team member')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleAddSkill = () => {
    const trimmedSkill = skillInput.trim()
    if (trimmedSkill && !formData.skills.includes(trimmedSkill)) {
      setFormData(prev => ({
        ...prev,
        skills: [...prev.skills, trimmedSkill]
      }))
      setSkillInput('')
    }
  }

  const handleRemoveSkill = (skill: string) => {
    setFormData(prev => ({
      ...prev,
      skills: prev.skills.filter(s => s !== skill)
    }))
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      handleAddSkill()
    }
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-xl">
        <h2 className="text-xl font-bold text-gray-900 mb-4">
          {isEditing ? 'Edit Team Member' : 'Add New Team Member'}
        </h2>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            {/* Name */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Name *
              </label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                required
              />
            </div>

            {/* Title */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Title *
              </label>
              <input
                type="text"
                value={formData.title}
                onChange={(e) => setFormData(prev => ({ ...prev, title: e.target.value }))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                required
              />
            </div>

            {/* Availability */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Availability
              </label>
              <select
                value={formData.availability}
                onChange={(e) => setFormData(prev => ({ 
                  ...prev, 
                  availability: e.target.value as 'Immediate' | 'ThisDOW' | 'NextDOW' | 'FullyUtilized' 
                }))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="Immediate">Immediate</option>
                <option value="ThisDOW">This Week</option>
                <option value="NextDOW">Next Week (1-2 weeks)</option>
                <option value="FullyUtilized">Fully Utilized</option>
              </select>
            </div>

            {/* Availability Percentage */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Availability (%)
              </label>
              <select
                value={formData.availabilityPct}
                onChange={(e) => setFormData(prev => ({ ...prev, availabilityPct: Number(e.target.value) }))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value={25}>25%</option>
                <option value={50}>50%</option>
                <option value={75}>75%</option>
                <option value={100}>100%</option>
              </select>
            </div>

            {/* Day of Week */}
            {(formData.availability === 'ThisDOW' || formData.availability === 'NextDOW') && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Day of Week
                </label>
                <select
                  value={formData.availabilityDOW}
                  onChange={(e) => setFormData(prev => ({ ...prev, availabilityDOW: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="">Select day</option>
                  <option value="Monday">Monday</option>
                  <option value="Tuesday">Tuesday</option>
                  <option value="Wednesday">Wednesday</option>
                  <option value="Thursday">Thursday</option>
                  <option value="Friday">Friday</option>
                </select>
              </div>
            )}

            {/* Employment Type */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Employment Type
              </label>
              <select
                value={formData.employment}
                onChange={(e) => setFormData(prev => ({ 
                  ...prev, 
                  employment: e.target.value as 'Permanent' | 'Temporary' 
                }))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="Permanent">Permanent</option>
                <option value="Temporary">Temporary</option>
              </select>
            </div>

            {/* Next Available Date */}
            {formData.availability === 'FullyUtilized' && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Next Available Date
                </label>
                <input
                  type="date"
                  value={formData.nextAvailableAt}
                  onChange={(e) => setFormData(prev => ({ ...prev, nextAvailableAt: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
            )}
          </div>

          {/* Skills */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Skills
            </label>
            <div className="flex gap-2 mb-2">
              <input
                type="text"
                value={skillInput}
                onChange={(e) => setSkillInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Enter skill and press Enter"
                className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
              <button
                type="button"
                onClick={handleAddSkill}
                className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition"
              >
                Add
              </button>
            </div>
            {formData.skills.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {formData.skills.map(skill => (
                  <span
                    key={skill}
                    className="px-3 py-1 bg-blue-100 text-blue-700 rounded-full text-sm flex items-center gap-1"
                  >
                    {skill}
                    <button
                      type="button"
                      onClick={() => handleRemoveSkill(skill)}
                      className="ml-1 text-blue-500 hover:text-blue-700"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Notes */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Notes
            </label>
            <textarea
              value={formData.notes}
              onChange={(e) => setFormData(prev => ({ ...prev, notes: e.target.value }))}
              rows={3}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              placeholder="Any additional notes about availability, preferences, etc."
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
              disabled={isSubmitting || !formData.name.trim() || !formData.title.trim()}
              className="flex-1 px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed transition"
            >
              {isSubmitting ? 'Saving...' : (isEditing ? 'Update' : 'Add')} Team Member
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}