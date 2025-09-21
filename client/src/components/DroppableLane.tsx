import { useDroppable } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import ProjectCard from './ProjectCard'
import PersonCard from './PersonCard'
import { Project, Person, Assignment } from '../../../server/models'

interface DroppableLaneProps {
  id: string
  title: string
  gradient: string
  items: (Project | Person)[]
  type: 'project' | 'person'
  accepts: string[]
  assignments: Assignment[]
  projects?: Project[]
  canDrag: boolean
  activeDragData: any
  overId: string | null
  onDeleteRole?: (projectId: string, roleIndex: number, roleAssignments: Assignment[]) => void
}

export default function DroppableLane({
  id,
  title,
  gradient,
  items,
  type,
  accepts,
  assignments,
  projects = [],
  canDrag,
  activeDragData,
  overId,
  onDeleteRole
}: DroppableLaneProps) {
  const { isOver, setNodeRef } = useDroppable({
    id,
    data: {
      isLane: true,
      type,
      accepts
    }
  })

  const isValidDropZone = activeDragData && 
    accepts.includes(activeDragData.type) &&
    activeDragData.fromLane !== id
  const isOverLane = overId === id || isOver

  return (
    <div className="w-full sm:w-80 md:w-96 lg:w-[380px] shrink md:shrink-0">
      {/* Lane header */}
      <div className={`bg-gradient-to-r ${gradient} text-white px-4 py-3 rounded-t-xl`}>
        <h2 className="font-bold text-lg">{title}</h2>
        <div className="text-sm opacity-90 mt-1">
          {items.length} {type === 'project' ? 'projects' : 'people'}
        </div>
      </div>
      
      {/* Lane content - droppable area */}
      <div 
        ref={setNodeRef}
        className={`
          bg-white border-x border-b border-gray-200 rounded-b-xl min-h-[600px] p-4 space-y-3
          transition-all duration-200
          ${isValidDropZone ? 'ring-2 ring-blue-400 ring-opacity-50' : ''}
          ${isValidDropZone && isOverLane ? 'bg-blue-50' : ''}
        `}
      >
        {items.length === 0 ? (
          <div className="text-gray-400 text-center py-8">
            No {type === 'project' ? 'projects' : 'people'} in this lane
            {isValidDropZone && (
              <div className="mt-2 text-blue-500 text-sm">
                Drop here to move
              </div>
            )}
          </div>
        ) : (
          <SortableContext
            items={items.map(item => item.id)}
            strategy={verticalListSortingStrategy}
          >
            {items.map(item => 
              type === 'project' ? (
                <ProjectCard 
                  key={item.id} 
                  project={item as Project}
                  assignments={assignments.filter(a => a.projectId === item.id)}
                  isDraggable={canDrag}
                  fromLane={id}
                  onDeleteRole={onDeleteRole}
                />
              ) : (
                <PersonCard 
                  key={item.id} 
                  person={item as Person}
                  assignments={assignments.filter(a => a.personId === item.id)}
                  projects={projects}
                  isDraggable={canDrag}
                  fromLane={id}
                />
              )
            )}
          </SortableContext>
        )}
      </div>
    </div>
  )
}