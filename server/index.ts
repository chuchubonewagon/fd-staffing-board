import express from 'express'
import session from 'cookie-session'
import { WebSocketServer } from 'ws'
import { createServer } from 'http'
import path from 'path'
import { fileURLToPath } from 'url'
import { dbWrapper } from './db.js'
import { requireAuth, requireRole, createUser, authenticateUser, createSession, getSessionUser, deleteSession } from './auth.js'
import { 
  SignupRequestSchema, 
  LoginRequestSchema,
  CreateProjectRequestSchema,
  UpdateProjectRequestSchema,
  CreatePersonRequestSchema,
  UpdatePersonRequestSchema,
  CreateAssignmentRequestSchema,
  UpdateAssignmentRequestSchema
} from './models.js'
import { createWSHub, getWSHub } from './wsHub.js'
import { seedDatabase } from './seed.js'
import { 
  createProject, 
  updateProject, 
  getProject, 
  getProjects, 
  archiveProject, 
  unarchiveProject,
  markProjectActive,
  markProjectComplete,
  deleteProject 
} from './logic/projects.js'
import { 
  createPerson, 
  updatePerson, 
  getPerson, 
  getPeople, 
  deactivatePerson, 
  reactivatePerson,
  movePerson,
  updatePersonPTO
} from './logic/people.js'
import { 
  createAssignment, 
  updateAssignment, 
  getAssignment, 
  getAssignments, 
  deleteAssignment,
  recalculatePersonAvailability
} from './logic/assignments.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const app = express()
const server = createServer(app)

// Initialize WebSocket hub
const wsHub = createWSHub(server)

// Middleware
app.use(express.json())
app.use(session({
  name: 'fd.sid',
  keys: [process.env.SESSION_SECRET || 'dev-secret-change-in-production'],
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
  secure: process.env.NODE_ENV === 'production',
  httpOnly: true,
  sameSite: 'strict'
}))

// Serve static files
app.use(express.static(path.join(__dirname, '../client')))

// Initialize database with seed data
async function initializeDatabase() {
  try {
    await seedDatabase()
  } catch (error) {
    console.error('Error initializing database:', error)
  }
}

// Debug endpoint (temporary - remove in production)
app.get('/api/debug/users', async (req, res) => {
  try {
    const userIds = await dbWrapper.getIndex('idx:users')
    const users = []
    for (const userId of userIds) {
      const user = await dbWrapper.get(`users:${userId}`)
      if (user) {
        users.push({
          id: (user as any).id,
          email: (user as any).email,
          name: (user as any).name,
          role: (user as any).role
        })
      }
    }
    res.json({ users, count: users.length })
  } catch (error) {
    res.status(500).json({ error: 'Failed to get users' })
  }
})

// Auth routes
app.post('/api/auth/signup', async (req, res) => {
  try {
    const data = SignupRequestSchema.parse(req.body)
    const user = await createUser(data)
    res.json({ user: { id: user.id, email: user.email, name: user.name, role: user.role } })
  } catch (error) {
    console.error('Signup error:', error)
    res.status(400).json({ error: error instanceof Error ? error.message : 'Signup failed' })
  }
})

app.post('/api/auth/login', async (req, res) => {
  try {
    const data = LoginRequestSchema.parse(req.body)
    console.log('Login attempt for:', data.email)
    const user = await authenticateUser(data)
    
    if (!user) {
      console.log('Authentication failed for:', data.email)
      return res.status(401).json({ error: 'Invalid credentials' })
    }
    console.log('Authentication successful for:', data.email)
    
    const sessionId = await createSession(user.id)
    ;(req.session as any).sessionId = sessionId
    
    res.json({ user: { id: user.id, email: user.email, name: user.name, role: user.role } })
  } catch (error) {
    console.error('Login error:', error)
    res.status(500).json({ error: 'Login failed' })
  }
})

app.post('/api/auth/logout', async (req, res) => {
  try {
    const sessionId = (req.session as any)?.sessionId
    if (sessionId) {
      await deleteSession(sessionId)
    }
    req.session = null
    res.json({ success: true })
  } catch (error) {
    console.error('Logout error:', error)
    res.status(500).json({ error: 'Logout failed' })
  }
})

app.get('/api/auth/me', requireAuth, (req: any, res) => {
  const user = req.user
  res.json({ user: { id: user.id, email: user.email, name: user.name, role: user.role } })
})

// PROJECTS API
app.get('/api/projects', requireAuth, async (req: any, res) => {
  try {
    const priority = req.query.priority as string | undefined
    const archived = req.query.archived === 'true' ? true : req.query.archived === 'false' ? false : undefined
    
    const filter: any = {}
    if (priority) filter.priority = priority
    if (archived !== undefined) filter.archived = archived
    
    const projects = await getProjects(filter)
    res.json(projects)
  } catch (error) {
    console.error('Get projects error:', error)
    res.status(500).json({ error: 'Failed to get projects' })
  }
})

app.get('/api/projects/:id', requireAuth, async (req: any, res) => {
  try {
    const project = await getProject(req.params.id)
    if (!project) {
      return res.status(404).json({ error: 'Project not found' })
    }
    res.json(project)
  } catch (error) {
    console.error('Get project error:', error)
    res.status(500).json({ error: 'Failed to get project' })
  }
})

app.post('/api/projects', requireAuth, requireRole('Admin', 'Scheduler'), async (req: any, res) => {
  try {
    const data = CreateProjectRequestSchema.parse(req.body)
    const project = await createProject(data, req.user.id)
    res.status(201).json(project)
  } catch (error: any) {
    console.error('Create project error:', error)
    if (error.name === 'ZodError') {
      return res.status(400).json({ error: 'Invalid request data', details: error.errors })
    }
    res.status(500).json({ error: 'Failed to create project' })
  }
})

app.patch('/api/projects/:id', requireAuth, requireRole('Admin', 'Scheduler'), async (req: any, res) => {
  try {
    const data = UpdateProjectRequestSchema.parse(req.body)
    const project = await updateProject(req.params.id, data, req.user.id)
    if (!project) {
      return res.status(404).json({ error: 'Project not found' })
    }
    res.json(project)
  } catch (error: any) {
    console.error('Update project error:', error)
    if (error.name === 'ZodError') {
      return res.status(400).json({ error: 'Invalid request data', details: error.errors })
    }
    res.status(500).json({ error: 'Failed to update project' })
  }
})

app.delete('/api/projects/:id', requireAuth, requireRole('Admin'), async (req: any, res) => {
  try {
    const success = await deleteProject(req.params.id, req.user.id)
    if (!success) {
      return res.status(404).json({ error: 'Project not found' })
    }
    res.json({ success: true })
  } catch (error) {
    console.error('Delete project error:', error)
    res.status(500).json({ error: 'Failed to delete project' })
  }
})

app.post('/api/projects/:id/fully-staffed', requireAuth, requireRole('Admin', 'Scheduler'), async (req: any, res) => {
  try {
    const project = await archiveProject(req.params.id, req.user.id)
    if (!project) {
      return res.status(404).json({ error: 'Project not found' })
    }
    res.json(project)
  } catch (error) {
    console.error('Archive project error:', error)
    res.status(500).json({ error: 'Failed to archive project' })
  }
})

app.post('/api/projects/:id/unarchive', requireAuth, requireRole('Admin', 'Scheduler'), async (req: any, res) => {
  try {
    const project = await unarchiveProject(req.params.id, req.user.id)
    if (!project) {
      return res.status(404).json({ error: 'Project not found' })
    }
    res.json(project)
  } catch (error) {
    console.error('Unarchive project error:', error)
    res.status(500).json({ error: 'Failed to unarchive project' })
  }
})

app.post('/api/projects/:id/mark-active', requireAuth, requireRole('Admin', 'Scheduler'), async (req: any, res) => {
  try {
    const { plannedCompletionDate } = req.body
    const project = await markProjectActive(req.params.id, req.user.id, plannedCompletionDate)
    if (!project) {
      return res.status(404).json({ error: 'Project not found' })
    }
    res.json(project)
  } catch (error) {
    console.error('Mark project active error:', error)
    res.status(500).json({ error: 'Failed to mark project active' })
  }
})

app.post('/api/projects/:id/mark-complete', requireAuth, requireRole('Admin', 'Scheduler'), async (req: any, res) => {
  try {
    const project = await markProjectComplete(req.params.id, req.user.id)
    if (!project) {
      return res.status(404).json({ error: 'Project not found' })
    }
    res.json(project)
  } catch (error) {
    console.error('Mark project complete error:', error)
    res.status(500).json({ error: 'Failed to mark project complete' })
  }
})

// PEOPLE API
app.get('/api/people', requireAuth, async (req: any, res) => {
  try {
    const availability = req.query.availability as string | undefined
    const active = req.query.active === 'true' ? true : req.query.active === 'false' ? false : undefined
    const employment = req.query.employment as string | undefined
    
    const filter: any = {}
    if (availability) filter.availability = availability
    if (active !== undefined) filter.active = active
    if (employment) filter.employment = employment
    // Always include computed availability data for better UI experience
    filter.includeComputedAvailability = true
    
    const people = await getPeople(filter)
    res.json(people)
  } catch (error) {
    console.error('Get people error:', error)
    res.status(500).json({ error: 'Failed to get people' })
  }
})

app.get('/api/people/:id', requireAuth, async (req: any, res) => {
  try {
    const person = await getPerson(req.params.id)
    if (!person) {
      return res.status(404).json({ error: 'Person not found' })
    }
    res.json(person)
  } catch (error) {
    console.error('Get person error:', error)
    res.status(500).json({ error: 'Failed to get person' })
  }
})

app.post('/api/people', requireAuth, requireRole('Admin', 'Scheduler'), async (req: any, res) => {
  try {
    const data = CreatePersonRequestSchema.parse(req.body)
    const person = await createPerson(data, req.user.id)
    res.status(201).json(person)
  } catch (error: any) {
    console.error('Create person error:', error)
    if (error.name === 'ZodError') {
      return res.status(400).json({ error: 'Invalid request data', details: error.errors })
    }
    res.status(500).json({ error: 'Failed to create person' })
  }
})

app.patch('/api/people/:id', requireAuth, requireRole('Admin', 'Scheduler'), async (req: any, res) => {
  try {
    const data = UpdatePersonRequestSchema.parse(req.body)
    const person = await updatePerson(req.params.id, data, req.user.id)
    if (!person) {
      return res.status(404).json({ error: 'Person not found' })
    }
    res.json(person)
  } catch (error: any) {
    console.error('Update person error:', error)
    if (error.name === 'ZodError') {
      return res.status(400).json({ error: 'Invalid request data', details: error.errors })
    }
    res.status(500).json({ error: 'Failed to update person' })
  }
})

app.post('/api/people/:id/deactivate', requireAuth, requireRole('Admin', 'Scheduler'), async (req: any, res) => {
  try {
    const person = await deactivatePerson(req.params.id, req.user.id)
    if (!person) {
      return res.status(404).json({ error: 'Person not found' })
    }
    res.json(person)
  } catch (error) {
    console.error('Deactivate person error:', error)
    res.status(500).json({ error: 'Failed to deactivate person' })
  }
})

app.post('/api/people/:id/reactivate', requireAuth, requireRole('Admin', 'Scheduler'), async (req: any, res) => {
  try {
    const person = await reactivatePerson(req.params.id, req.user.id)
    if (!person) {
      return res.status(404).json({ error: 'Person not found' })
    }
    res.json(person)
  } catch (error) {
    console.error('Reactivate person error:', error)
    res.status(500).json({ error: 'Failed to reactivate person' })
  }
})

app.post('/api/people/:id/move', requireAuth, requireRole('Admin', 'Scheduler'), async (req: any, res) => {
  try {
    const { availability, availabilityDOW } = req.body
    if (!availability) {
      return res.status(400).json({ error: 'Availability is required' })
    }
    
    const person = await movePerson(req.params.id, availability, availabilityDOW, req.user.id)
    if (!person) {
      return res.status(404).json({ error: 'Person not found' })
    }
    res.json(person)
  } catch (error) {
    console.error('Move person error:', error)
    res.status(500).json({ error: 'Failed to move person' })
  }
})

app.post('/api/people/:id/pto', requireAuth, requireRole('Admin', 'Scheduler'), async (req: any, res) => {
  try {
    const { startDate, endDate } = req.body
    if (!startDate || !endDate) {
      return res.status(400).json({ error: 'Start date and end date are required' })
    }
    
    const person = await updatePersonPTO(req.params.id, { startDate, endDate }, req.user.id)
    if (!person) {
      return res.status(404).json({ error: 'Person not found' })
    }
    res.json(person)
  } catch (error) {
    console.error('Update person PTO error:', error)
    res.status(500).json({ error: 'Failed to update person PTO' })
  }
})

app.post('/api/people/refresh-availability', requireAuth, requireRole('Admin', 'Scheduler'), async (req: any, res) => {
  try {
    const people = await getPeople({ active: true })
    let refreshedCount = 0
    
    for (const person of people) {
      await recalculatePersonAvailability(person.id, req.user.id)
      refreshedCount++
    }
    
    res.json({ 
      success: true, 
      message: `Refreshed availability for ${refreshedCount} people`,
      refreshedCount 
    })
  } catch (error) {
    console.error('Refresh availability error:', error)
    res.status(500).json({ error: 'Failed to refresh availability' })
  }
})

// ASSIGNMENTS API
app.get('/api/assignments', requireAuth, async (req: any, res) => {
  try {
    const projectId = req.query.projectId as string | undefined
    const personId = req.query.personId as string | undefined
    const status = req.query.status as string | undefined
    
    const filter: any = {}
    if (projectId) filter.projectId = projectId
    if (personId) filter.personId = personId
    if (status) filter.status = status
    
    const assignments = await getAssignments(filter)
    res.json(assignments)
  } catch (error) {
    console.error('Get assignments error:', error)
    res.status(500).json({ error: 'Failed to get assignments' })
  }
})

app.get('/api/assignments/:id', requireAuth, async (req: any, res) => {
  try {
    const assignment = await getAssignment(req.params.id)
    if (!assignment) {
      return res.status(404).json({ error: 'Assignment not found' })
    }
    res.json(assignment)
  } catch (error) {
    console.error('Get assignment error:', error)
    res.status(500).json({ error: 'Failed to get assignment' })
  }
})

app.post('/api/assignments', requireAuth, requireRole('Admin', 'Scheduler'), async (req: any, res) => {
  try {
    const data = CreateAssignmentRequestSchema.parse(req.body)
    const assignment = await createAssignment(data, req.user.id)
    res.status(201).json(assignment)
  } catch (error: any) {
    console.error('Create assignment error:', error)
    if (error.name === 'ZodError') {
      return res.status(400).json({ error: 'Invalid request data', details: error.errors })
    }
    res.status(500).json({ error: 'Failed to create assignment' })
  }
})

app.patch('/api/assignments/:id', requireAuth, requireRole('Admin', 'Scheduler'), async (req: any, res) => {
  try {
    const data = UpdateAssignmentRequestSchema.parse(req.body)
    const assignment = await updateAssignment(req.params.id, data, req.user.id)
    if (!assignment) {
      return res.status(404).json({ error: 'Assignment not found' })
    }
    res.json(assignment)
  } catch (error: any) {
    console.error('Update assignment error:', error)
    if (error.name === 'ZodError') {
      return res.status(400).json({ error: 'Invalid request data', details: error.errors })
    }
    res.status(500).json({ error: 'Failed to update assignment' })
  }
})

app.delete('/api/assignments/:id', requireAuth, requireRole('Admin', 'Scheduler'), async (req: any, res) => {
  try {
    const deleted = await deleteAssignment(req.params.id, req.user.id)
    if (!deleted) {
      return res.status(404).json({ error: 'Assignment not found' })
    }
    res.status(204).send()
  } catch (error) {
    console.error('Delete assignment error:', error)
    res.status(500).json({ error: 'Failed to delete assignment' })
  }
})

// Serve React app
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../client/index.html'))
})

const PORT = process.env.PORT || 5000

server.listen(Number(PORT), '0.0.0.0', async () => {
  console.log(`Server running on port ${PORT}`)
  console.log(`WebSocket server running on ws://localhost:${PORT}/ws`)
  console.log(`Connected WebSocket clients: ${wsHub.getConnectedClientsCount()}`)
  
  // Initialize database
  await initializeDatabase()
  console.log('Application ready!')
})

export default app