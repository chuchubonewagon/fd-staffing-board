import { useState } from 'react'
import { useAuth } from '../state/useAuth'
import useBoardStore from '../state/useBoardStore'
import NewProjectModal from './NewProjectModal'
import ProjectListModal from './ProjectListModal'
import TeamListModal from './TeamListModal'

export default function TopBar() {
  const { user, logout } = useAuth()
  const { wsConnected, assignments, refreshAvailability } = useBoardStore()
  const [showNewProjectModal, setShowNewProjectModal] = useState(false)
  const [showProjectListModal, setShowProjectListModal] = useState(false)
  const [showTeamListModal, setShowTeamListModal] = useState(false)
  const [isRefreshing, setIsRefreshing] = useState(false)
  
  // Calculate assignment counts
  const prelimCount = assignments.filter(a => a.status === 'Prelim').length
  const finalCount = assignments.filter(a => a.status === 'Final').length

  const handleRefreshAvailability = async () => {
    if (isRefreshing) return
    setIsRefreshing(true)
    try {
      await refreshAvailability()
    } catch (error) {
      console.error('Failed to refresh availability:', error)
    } finally {
      setIsRefreshing(false)
    }
  }

  return (
    <div className="bg-white shadow-sm border-b border-gray-200">
      <div className="px-6 py-4">
        <div className="flex items-center justify-between">
          {/* Left side - Title and legend */}
          <div className="flex items-center gap-8">
            <h1 className="text-2xl font-bold text-gray-900">FD Staffing Board</h1>
            
            {/* Legend */}
            <div className="flex items-center gap-6 text-sm">
              <div className="flex items-center gap-2">
                <span className="text-gray-600">Availability:</span>
                <div className="flex items-center gap-1">
                  <div className="w-4 h-4 rounded-full bg-availability-25"></div>
                  <span className="text-gray-500">25%</span>
                </div>
                <div className="flex items-center gap-1">
                  <div className="w-4 h-4 rounded-full bg-availability-50"></div>
                  <span className="text-gray-500">50%</span>
                </div>
                <div className="flex items-center gap-1">
                  <div className="w-4 h-4 rounded-full bg-availability-75"></div>
                  <span className="text-gray-500">75%</span>
                </div>
                <div className="flex items-center gap-1">
                  <div className="w-4 h-4 rounded-full bg-availability-100"></div>
                  <span className="text-gray-500">100%</span>
                </div>
              </div>
              
              <div className="flex items-center gap-2">
                <span className="text-gray-600">Assignments:</span>
                <div className="flex items-center gap-2">
                  <span className="text-blue-600 font-medium">{prelimCount} Prelim</span>
                  <span className="text-gray-400">•</span>
                  <span className="text-green-600 font-medium">{finalCount} Final</span>
                </div>
              </div>
            </div>
          </div>

          {/* Right side - User info and actions */}
          <div className="flex items-center gap-4">
            {/* WebSocket status indicator */}
            <div className="flex items-center gap-2">
              <div className={`w-2 h-2 rounded-full ${wsConnected ? 'bg-green-500' : 'bg-red-500'}`}></div>
              <span className="text-sm text-gray-600">{wsConnected ? 'Live' : 'Offline'}</span>
            </div>

            {/* User info */}
            <div className="text-sm">
              <div className="font-medium text-gray-900">{user?.name}</div>
              <div className="text-gray-500">{user?.role}</div>
            </div>

            {/* Actions */}
            <div className="flex items-center gap-2">
              {/* Refresh Availability Button - Only for Admin/Scheduler */}
              {(user?.role === 'Admin' || user?.role === 'Scheduler') && (
                <button 
                  onClick={handleRefreshAvailability}
                  disabled={isRefreshing}
                  className="px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 disabled:bg-orange-400 transition text-sm font-medium flex items-center gap-2"
                  title="Refresh availability calculations for all team members">
                  <svg className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                  </svg>
                  {isRefreshing ? 'Refreshing...' : 'Refresh'}
                </button>
              )}
              
              {/* Add Project Button - Only for Admin/Scheduler */}
              {(user?.role === 'Admin' || user?.role === 'Scheduler') && (
                <button 
                  onClick={() => setShowNewProjectModal(true)}
                  className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition text-sm font-medium flex items-center gap-2">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                  </svg>
                  Add Project
                </button>
              )}

              {/* List View Buttons - Available to all users */}
              <button 
                onClick={() => setShowProjectListModal(true)}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition text-sm font-medium">
                Project List
              </button>
              <button 
                onClick={() => setShowTeamListModal(true)}
                className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition text-sm font-medium">
                Team Lists
              </button>

              <button 
                onClick={logout}
                className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition text-sm font-medium"
              >
                Logout
              </button>
            </div>
          </div>
        </div>
      </div>
      
      {/* Modals */}
      <NewProjectModal 
        isOpen={showNewProjectModal}
        onClose={() => setShowNewProjectModal(false)}
      />
      <ProjectListModal
        isOpen={showProjectListModal}
        onClose={() => setShowProjectListModal(false)}
      />
      <TeamListModal
        isOpen={showTeamListModal}
        onClose={() => setShowTeamListModal(false)}
      />
    </div>
  )
}