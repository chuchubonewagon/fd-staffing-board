import { z } from 'zod'

// Enums
export const Role = z.enum(['Admin', 'Scheduler', 'Viewer'])
export const ProjectPriority = z.enum(['Immediate', 'NearTerm', 'Future'])
export const ProjectScope = z.enum(['Full', 'Limited'])
export const ProjectSide = z.enum(['Buy', 'Sell'])
export const AssignmentState = z.enum(['Prelim', 'Final'])
export const Employment = z.enum(['Permanent', 'Temporary'])
export const AvailabilityKind = z.enum(['Immediate', 'ThisDOW', 'NextDOW', 'FullyUtilized'])
export const Weekday = z.enum(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'])

export type Role = z.infer<typeof Role>
export type ProjectPriority = z.infer<typeof ProjectPriority>
export type ProjectScope = z.infer<typeof ProjectScope>
export type ProjectSide = z.infer<typeof ProjectSide>
export type AssignmentState = z.infer<typeof AssignmentState>
export type Employment = z.infer<typeof Employment>
export type AvailabilityKind = z.infer<typeof AvailabilityKind>
export type Weekday = z.infer<typeof Weekday>

// PTO (Paid Time Off) schema
export const PTOPeriodSchema = z.object({
  startDate: z.string(), // ISO date string
  endDate: z.string()    // ISO date string
})

export type PTOPeriod = z.infer<typeof PTOPeriodSchema>

// User schema
export const UserSchema = z.object({
  id: z.string(),
  email: z.string().email(),
  name: z.string(),
  role: Role,
  passwordHash: z.string(),
  createdAt: z.string(),
  updatedAt: z.string()
})

export type User = z.infer<typeof UserSchema>

// Session schema
export const SessionSchema = z.object({
  userId: z.string(),
  createdAt: z.string(),
  expiresAt: z.string()
})

export type Session = z.infer<typeof SessionSchema>

// Project schema
export const ProjectSchema = z.object({
  id: z.string(),
  clientName: z.string(),
  projectName: z.string(),
  targetName: z.string().optional(),
  partnerName: z.string(),
  side: ProjectSide,
  scope: ProjectScope,
  priority: ProjectPriority,
  tags: z.array(z.string()),
  requiredRoles: z.array(z.object({
    role: z.string(),
    slots: z.number()
  })),
  scheduleBy: z.string().optional(),
  kickoffDate: z.string().optional(),
  notes: z.string().optional(),
  fullyStaffed: z.boolean(),
  archivedAt: z.string().optional(), // Deprecated, kept for backward compatibility
  activeAt: z.string().optional(), // When project was marked as active/in process
  completedAt: z.string().optional(), // When project was marked as complete
  plannedCompletionDate: z.string().optional(), // Expected completion date for active projects
  createdAt: z.string(),
  updatedAt: z.string()
})

export type Project = z.infer<typeof ProjectSchema>

// Person schema
export const PersonSchema = z.object({
  id: z.string(),
  name: z.string(),
  title: z.string(),
  employment: Employment,
  availability: AvailabilityKind,
  availabilityDOW: Weekday.optional(),
  availabilityPct: z.union([z.literal(25), z.literal(50), z.literal(75), z.literal(100)]),
  nextAvailableAt: z.string().optional(),
  skills: z.array(z.string()),
  roles: z.array(z.string()).optional(), // Roles like Director, Manager, Supervisor, Senior, Associate
  notes: z.string().optional(),
  ptoPeriods: z.array(PTOPeriodSchema).optional(), // Array of PTO periods
  active: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string()
})

export type Person = z.infer<typeof PersonSchema>

// Assignment schema
export const AssignmentSchema = z.object({
  id: z.string(),
  projectId: z.string(),
  personId: z.string(),
  roleOnProject: z.string().optional(),
  status: AssignmentState,
  allocationPct: z.number(),
  startDate: z.string().optional(),
  expectedEndDate: z.string().optional(), // ISO date string, overrides project date for specific person
  createdAt: z.string(),
  updatedAt: z.string()
})

export type Assignment = z.infer<typeof AssignmentSchema>

// Audit schema
export const AuditSchema = z.object({
  userId: z.string(),
  action: z.string(),
  table: z.string(),
  itemId: z.string(),
  diff: z.record(z.any()),
  at: z.string()
})

export type Audit = z.infer<typeof AuditSchema>

// API request schemas
export const SignupRequestSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1),
  password: z.string().min(6)
})

export const LoginRequestSchema = z.object({
  email: z.string().email(),
  password: z.string()
})

export const CreateProjectRequestSchema = ProjectSchema.omit({ 
  id: true, 
  createdAt: true, 
  updatedAt: true,
  fullyStaffed: true,
  archivedAt: true,
  activeAt: true,
  completedAt: true 
})

export const UpdateProjectRequestSchema = CreateProjectRequestSchema.partial()

export const CreatePersonRequestSchema = PersonSchema.omit({ 
  id: true, 
  createdAt: true, 
  updatedAt: true,
  ptoPeriods: true // Exclude from creation, added separately
})

export const UpdatePersonRequestSchema = PersonSchema.omit({ 
  id: true, 
  createdAt: true, 
  updatedAt: true 
}).partial()

export const CreateAssignmentRequestSchema = AssignmentSchema.omit({ 
  id: true, 
  createdAt: true, 
  updatedAt: true 
})

export const UpdateAssignmentRequestSchema = CreateAssignmentRequestSchema.partial()

export type SignupRequest = z.infer<typeof SignupRequestSchema>
export type LoginRequest = z.infer<typeof LoginRequestSchema>
export type CreateProjectRequest = z.infer<typeof CreateProjectRequestSchema>
export type UpdateProjectRequest = z.infer<typeof UpdateProjectRequestSchema>
export type CreatePersonRequest = z.infer<typeof CreatePersonRequestSchema>
export type UpdatePersonRequest = z.infer<typeof UpdatePersonRequestSchema>
export type CreateAssignmentRequest = z.infer<typeof CreateAssignmentRequestSchema>
export type UpdateAssignmentRequest = z.infer<typeof UpdateAssignmentRequestSchema>