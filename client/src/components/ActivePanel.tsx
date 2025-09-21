import { useState } from 'react'
import { Project, Assignment } from '../../../server/models'
import ProjectCard from './ProjectCard'

interface ActivePanelProps {
  activeProjects: Project[]
  assignments: Assignment[]
  onDeleteRole: (projectId: string, roleIndex: number, roleAssignments: Assignment[]) => void
  isExpanded: boolean
  setIsExpanded: (expanded: boolean) => void
  isCompleteExpanded: boolean
}

export default function ActivePanel({ 
  activeProjects, 
  assignments, 
  onDeleteRole,
  isExpanded,
  setIsExpanded,
  isCompleteExpanded 
}: ActivePanelProps) {
  const [searchTerm, setSearchTerm] = useState('')


  // Filter and sort projects by activeAt date (newest first)
  const filteredProjects = activeProjects.filter(project => {
    if (!searchTerm) return true
    const searchLower = searchTerm.toLowerCase()
    return (
      project.clientName?.toLowerCase().includes(searchLower) ||
      project.projectName?.toLowerCase().includes(searchLower) ||
      project.partnerName?.toLowerCase().includes(searchLower) ||
      project.side?.toLowerCase().includes(searchLower) ||
      project.scope?.toLowerCase().includes(searchLower) ||
      project.tags?.some(tag => tag.toLowerCase().includes(searchLower))
    )
  })
  
  const sortedProjects = [...filteredProjects].sort((a, b) => {
    const dateA = a.activeAt ? new Date(a.activeAt).getTime() : 0
    const dateB = b.activeAt ? new Date(b.activeAt).getTime() : 0
    return dateB - dateA
  })

  // Calculate bottom position based on CompletePanel's state
  const bottomPosition = isCompleteExpanded ? '320px' : '48px'

  return (
    <div className="fixed left-0 right-0 bg-white border-t border-gray-300 shadow-2xl transition-all z-30"
      style={{ 
        height: isExpanded ? '320px' : '48px',
        bottom: bottomPosition 
      }}>
      
      {/* Header */}
      <div 
        className="flex items-center justify-between px-6 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 text-white cursor-pointer"
        onClick={() => setIsExpanded(!isExpanded)}
      >
        <div className="flex items-center gap-3">
          <h2 className="font-bold text-lg">Active Projects</h2>
          <span className="px-2 py-0.5 bg-white/20 text-white rounded-full text-sm">
            {filteredProjects.length} / {activeProjects.length} in process
          </span>
        </div>
        <button className="text-white hover:text-gray-200 transition">
          <svg 
            className={`w-5 h-5 transition-transform ${isExpanded ? 'rotate-180' : ''}`} 
            fill="none" 
            stroke="currentColor" 
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
          </svg>
        </button>
      </div>

      {/* Content */}
      {isExpanded && (
        <div className="overflow-auto px-6 py-4" style={{ height: 'calc(100% - 48px)' }}>
          {/* Search Box */}
          <div className="mb-4">
            <input
              type="text"
              placeholder="Search active projects..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>
          {sortedProjects.length === 0 ? (
            <div className="text-gray-500 text-center py-8">
              {searchTerm ? 'No active projects match your search.' : 'No active projects. Mark a project as active to see it here.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {sortedProjects.map(project => {
                const projectAssignments = assignments.filter(a => a.projectId === project.id)
                
                return (
                  <ProjectCard 
                    key={project.id}
                    project={project}
                    assignments={projectAssignments}
                    isDraggable={false}
                    onDeleteRole={onDeleteRole}
                    compact={true}
                  />
                )
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )
}