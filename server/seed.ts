import { dbWrapper } from './db.js'
import { hashPassword } from './auth.js'
import { User, Project, Person, Assignment } from './models.js'

export async function seedDatabase(): Promise<void> {
  console.log('Checking if database needs seeding...')
  
  // Check if users already exist
  const existingUsers = await dbWrapper.getIndex('idx:users')
  if (existingUsers.length > 0) {
    console.log('Database already seeded, skipping...')
    return
  }

  console.log('Seeding database with initial data...')

  // Create users
  const users: Omit<User, 'createdAt' | 'updatedAt'>[] = [
    {
      id: 'admin-user',
      email: 'admin@example.com',
      name: 'Admin User',
      role: 'Admin',
      passwordHash: await hashPassword('admin123')
    },
    {
      id: 'scheduler-user',
      email: 'sched@example.com',
      name: 'Scheduler User',
      role: 'Scheduler',
      passwordHash: await hashPassword('sched123')
    },
    {
      id: 'viewer-user',
      email: 'view@example.com',
      name: 'Viewer User',
      role: 'Viewer',
      passwordHash: await hashPassword('view123')
    }
  ]

  const now = new Date().toISOString()
  
  for (const userData of users) {
    const user: User = {
      ...userData,
      createdAt: now,
      updatedAt: now
    }
    await dbWrapper.set(`users:${user.id}`, user)
    await dbWrapper.upsertIndex('idx:users', user.id)
  }

  // Create projects
  const projects: Omit<Project, 'createdAt' | 'updatedAt'>[] = [
    {
      id: 'proj-acme',
      clientName: 'Acme Capital',
      projectName: 'Project A',
      targetName: 'Target Alpha',
      partnerName: 'Jamie Lee',
      side: 'Buy',
      scope: 'Full',
      priority: 'Immediate',
      tags: ['Sprint', 'WB-Only'],
      requiredRoles: [
        { role: 'Manager', slots: 1 },
        { role: 'Senior Associate', slots: 2 }
      ],
      scheduleBy: '2025-08-29',
      fullyStaffed: false
    },
    {
      id: 'proj-beta',
      clientName: 'Beta Partners',
      projectName: 'Project B',
      targetName: 'Target Beta',
      partnerName: 'Miguel Santos',
      side: 'Sell',
      scope: 'Limited',
      priority: 'NearTerm',
      tags: ['Complex'],
      requiredRoles: [
        { role: 'Supervisor', slots: 1 },
        { role: 'Associate', slots: 2 }
      ],
      scheduleBy: '2025-09-12',
      fullyStaffed: false
    },
    {
      id: 'proj-zeta',
      clientName: 'Zeta Equity',
      projectName: 'Project Z',
      targetName: 'Target Zulu',
      partnerName: 'Priya Mehta',
      side: 'Buy',
      scope: 'Full',
      priority: 'Future',
      tags: ['WB-Only'],
      requiredRoles: [
        { role: 'Manager', slots: 1 },
        { role: 'Associate', slots: 2 }
      ],
      scheduleBy: '2025-09-30',
      fullyStaffed: false
    }
  ]

  for (const projectData of projects) {
    const project: Project = {
      ...projectData,
      createdAt: now,
      updatedAt: now
    }
    await dbWrapper.set(`projects:${project.id}`, project)
    await dbWrapper.upsertIndex('idx:projects', project.id)
  }

  // Create people
  const people: Omit<Person, 'createdAt' | 'updatedAt'>[] = [
    {
      id: 'p1',
      name: 'Alex Chen',
      title: 'Manager',
      employment: 'Permanent',
      availability: 'Immediate',
      availabilityPct: 75,
      skills: ['Veteran', 'NetSuite'],
      active: true
    },
    {
      id: 'p2',
      name: 'Sam Park',
      title: 'Senior Associate',
      employment: 'Permanent',
      availability: 'ThisDOW',
      availabilityDOW: 'Thursday',
      availabilityPct: 50,
      skills: ['Legacy', 'Y2K'],
      notes: 'Current project ends 2025-08-31, working 20%',
      active: true
    },
    {
      id: 'p3',
      name: 'Taylor Wu',
      title: 'Senior Associate',
      employment: 'Temporary',
      availability: 'NextDOW',
      availabilityDOW: 'Monday',
      availabilityPct: 100,
      skills: ['SaaS'],
      notes: 'PTO 2025-09-15 to 2025-09-19',
      active: true
    },
    {
      id: 'p4',
      name: 'Jordan Lee',
      title: 'Supervisor',
      employment: 'Permanent',
      availability: 'FullyUtilized',
      availabilityPct: 25,
      skills: ['Carve-out'],
      active: true
    },
    {
      id: 'p5',
      name: 'Riya Kumar',
      title: 'Associate',
      employment: 'Permanent',
      availability: 'Immediate',
      availabilityPct: 50,
      skills: [],
      active: true
    },
    {
      id: 'p6',
      name: 'Morgan Diaz',
      title: 'Senior Associate',
      employment: 'Temporary',
      availability: 'FullyUtilized',
      availabilityPct: 75,
      skills: ['Audit', 'Crossover'],
      active: true
    }
  ]

  for (const personData of people) {
    const person: Person = {
      ...personData,
      createdAt: now,
      updatedAt: now
    }
    await dbWrapper.set(`people:${person.id}`, person)
    await dbWrapper.upsertIndex('idx:people', person.id)
  }

  // Create assignments
  const assignments: Omit<Assignment, 'createdAt' | 'updatedAt'>[] = [
    {
      id: 'assign-1',
      projectId: 'proj-acme',
      personId: 'p1',
      roleOnProject: 'Manager',
      status: 'Final',
      allocationPct: 75,
      startDate: '2025-08-15'
    },
    {
      id: 'assign-2',
      projectId: 'proj-acme',
      personId: 'p2',
      roleOnProject: 'Senior Associate',
      status: 'Prelim',
      allocationPct: 50,
      startDate: '2025-09-01'
    },
    {
      id: 'assign-3',
      projectId: 'proj-acme',
      personId: 'p3',
      roleOnProject: 'Senior Associate',
      status: 'Prelim',
      allocationPct: 100,
      startDate: '2025-09-01'
    },
    {
      id: 'assign-4',
      projectId: 'proj-beta',
      personId: 'p4',
      roleOnProject: 'Supervisor',
      status: 'Final',
      allocationPct: 75,
      startDate: '2025-08-20'
    },
    {
      id: 'assign-5',
      projectId: 'proj-beta',
      personId: 'p5',
      roleOnProject: 'Associate',
      status: 'Prelim',
      allocationPct: 50,
      startDate: '2025-09-01'
    },
    {
      id: 'assign-6',
      projectId: 'proj-beta',
      personId: 'p6',
      roleOnProject: 'Senior Associate',
      status: 'Prelim',
      allocationPct: 75,
      startDate: '2025-09-01'
    }
  ]

  for (const assignmentData of assignments) {
    const assignment: Assignment = {
      ...assignmentData,
      createdAt: now,
      updatedAt: now
    }
    await dbWrapper.set(`assignments:${assignment.id}`, assignment)
    await dbWrapper.upsertIndex('idx:assignments', assignment.id)
    await dbWrapper.upsertIndex(`idx:assignments_by_project:${assignment.projectId}`, assignment.id)
    await dbWrapper.upsertIndex(`idx:assignments_by_person:${assignment.personId}`, assignment.id)
  }

  console.log('Database seeding completed successfully!')
  console.log(`Created ${users.length} users, ${projects.length} projects, ${people.length} people, ${assignments.length} assignments`)
}

// Run seeding if this file is executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  seedDatabase().catch(console.error)
}