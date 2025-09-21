import { useState } from 'react'
import { Project, Assignment } from '../../../server/models'
import useBoardStore from '../state/useBoardStore'
import { useAuth } from '../state/useAuth'
import ProjectCard from './ProjectCard'

interface CompletePanelProps {
  completedProjects: Project[]
  assignments: Assignment[]
  onDeleteRole?: (projectId: string, roleIndex: number, roleAssignments: Assignment[]) => void
  isExpanded: boolean
  setIsExpanded: (expanded: boolean) => void
}

export default function CompletePanel({ 
  completedProjects, 
  assignments, 
  onDeleteRole,
  isExpanded,
  setIsExpanded 
}: CompletePanelProps) {
  const { user } = useAuth()
  const { unarchiveProject } = useBoardStore()
  const isScheduler = user?.role === 'Admin' || user?.role === 'Scheduler'
  const [searchTerm, setSearchTerm] = useState('')

  const handleReactivate = async (projectId: string) => {
    if (!isScheduler) return
    try {
      await unarchiveProject(projectId) // This moves project back to backlog
    } catch (error) {
      console.error('Failed to reactivate project:', error)
    }
  }

  // Filter and sort projects by completedAt date (newest first)
  const filteredProjects = completedProjects.filter(project => {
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
    const dateA = a.completedAt || a.archivedAt // Fall back to archivedAt for backward compatibility
    const dateB = b.completedAt || b.archivedAt
    const timeA = dateA ? new Date(dateA).getTime() : 0
    const timeB = dateB ? new Date(dateB).getTime() : 0
    return timeB - timeA
  })

  return (
    <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-300 shadow-2xl transition-all z-40"
      style={{ height: isExpanded ? '320px' : '48px' }}>
      
      {/* Header */}
      <div 
        className="flex items-center justify-between px-6 py-3 bg-gradient-to-r from-gray-700 to-gray-900 text-white cursor-pointer"
        onClick={() => setIsExpanded(!isExpanded)}
      >
        <div className="flex items-center gap-3">
          <h2 className="font-bold text-lg">Completed Projects</h2>
          <span className="px-2 py-0.5 bg-white/20 text-white rounded-full text-sm">
            {filteredProjects.length} / {completedProjects.length} completed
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
              placeholder="Search completed projects..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>
          {sortedProjects.length === 0 ? (
            <div className="text-gray-500 text-center py-8">
              {searchTerm ? 'No completed projects match your search.' : 'No completed projects'}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {sortedProjects.map(project => {
                const projectAssignments = assignments.filter(a => a.projectId === project.id)
                const completedDate = project.completedAt || project.archivedAt
                
                return (
                  <div key={project.id} className="flex flex-col gap-2">
                    <ProjectCard 
                      project={project}
                      assignments={projectAssignments}
                      isDraggable={false}
                      onDeleteRole={onDeleteRole}
                      compact={true}
                    />
                    <div className="flex flex-col gap-2 px-2">
                      {completedDate && (
                        <div className="text-xs text-gray-600">
                          Completed: {new Date(completedDate).toLocaleDateString()}
                        </div>
                      )}
                      {isScheduler && (
                        <button
                          onClick={() => handleReactivate(project.id)}
                          className="px-3 py-1.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition text-sm font-medium"
                        >
                          Reactivate to Backlog
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )
}