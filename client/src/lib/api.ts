import { 
  User, 
  Project, 
  Person, 
  Assignment,
  PTOPeriod,
  SignupRequest,
  LoginRequest,
  CreateProjectRequest,
  UpdateProjectRequest,
  CreatePersonRequest,
  UpdatePersonRequest,
  CreateAssignmentRequest,
  UpdateAssignmentRequest
} from '../../../server/models'

const API_BASE = '/api'

class APIError extends Error {
  constructor(public status: number, message: string) {
    super(message)
    this.name = 'APIError'
  }
}

async function fetchJSON<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
    credentials: 'include', // For cookie-based auth
  })

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Request failed' }))
    throw new APIError(response.status, error.error || 'Request failed')
  }

  if (response.status === 204) {
    return {} as T
  }

  return response.json()
}

// Auth API
export const authAPI = {
  signup: (data: SignupRequest) =>
    fetchJSON<{ user: User }>(`${API_BASE}/auth/signup`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  login: (data: LoginRequest) =>
    fetchJSON<{ user: User }>(`${API_BASE}/auth/login`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  logout: () =>
    fetchJSON<{ success: boolean }>(`${API_BASE}/auth/logout`, {
      method: 'POST',
    }),

  me: () =>
    fetchJSON<{ user: User }>(`${API_BASE}/auth/me`),
}

// Projects API
export const projectsAPI = {
  list: (params?: { priority?: string; archived?: boolean }) => {
    const searchParams = new URLSearchParams()
    if (params?.priority) searchParams.set('priority', params.priority)
    if (params?.archived !== undefined) searchParams.set('archived', String(params.archived))
    
    return fetchJSON<Project[]>(`${API_BASE}/projects?${searchParams}`)
  },

  get: (id: string) =>
    fetchJSON<Project>(`${API_BASE}/projects/${id}`),

  create: (data: CreateProjectRequest) =>
    fetchJSON<Project>(`${API_BASE}/projects`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id: string, data: UpdateProjectRequest) =>
    fetchJSON<Project>(`${API_BASE}/projects/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  markFullyStaffed: (id: string) =>
    fetchJSON<Project>(`${API_BASE}/projects/${id}/fully-staffed`, {
      method: 'POST',
    }),

  unarchive: (id: string) =>
    fetchJSON<Project>(`${API_BASE}/projects/${id}/unarchive`, {
      method: 'POST',
    }),

  markActive: (id: string, plannedCompletionDate?: string) =>
    fetchJSON<Project>(`${API_BASE}/projects/${id}/mark-active`, {
      method: 'POST',
      body: JSON.stringify({ plannedCompletionDate }),
    }),

  markComplete: (id: string) =>
    fetchJSON<Project>(`${API_BASE}/projects/${id}/mark-complete`, {
      method: 'POST',
    }),

  delete: (id: string) =>
    fetchJSON<{ success: boolean }>(`${API_BASE}/projects/${id}`, {
      method: 'DELETE',
    }),
}

// People API
export const peopleAPI = {
  list: (params?: { availability?: string; active?: boolean; employment?: string }) => {
    const searchParams = new URLSearchParams()
    if (params?.availability) searchParams.set('availability', params.availability)
    if (params?.active !== undefined) searchParams.set('active', String(params.active))
    if (params?.employment) searchParams.set('employment', params.employment)
    
    return fetchJSON<Person[]>(`${API_BASE}/people?${searchParams}`)
  },

  get: (id: string) =>
    fetchJSON<Person>(`${API_BASE}/people/${id}`),

  create: (data: CreatePersonRequest) =>
    fetchJSON<Person>(`${API_BASE}/people`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id: string, data: UpdatePersonRequest) =>
    fetchJSON<Person>(`${API_BASE}/people/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  deactivate: (id: string) =>
    fetchJSON<Person>(`${API_BASE}/people/${id}/deactivate`, {
      method: 'POST',
    }),

  reactivate: (id: string) =>
    fetchJSON<Person>(`${API_BASE}/people/${id}/reactivate`, {
      method: 'POST',
    }),

  move: (id: string, availability: string, availabilityDOW?: string) =>
    fetchJSON<Person>(`${API_BASE}/people/${id}/move`, {
      method: 'POST',
      body: JSON.stringify({ availability, availabilityDOW }),
    }),

  updatePTO: (id: string, ptoPeriod: PTOPeriod) =>
    fetchJSON<Person>(`${API_BASE}/people/${id}/pto`, {
      method: 'POST',
      body: JSON.stringify(ptoPeriod),
    }),
}

// Assignments API
export const assignmentsAPI = {
  list: (params?: { projectId?: string; personId?: string; status?: string }) => {
    const searchParams = new URLSearchParams()
    if (params?.projectId) searchParams.set('projectId', params.projectId)
    if (params?.personId) searchParams.set('personId', params.personId)
    if (params?.status) searchParams.set('status', params.status)
    
    return fetchJSON<Assignment[]>(`${API_BASE}/assignments?${searchParams}`)
  },

  get: (id: string) =>
    fetchJSON<Assignment>(`${API_BASE}/assignments/${id}`),

  create: (data: CreateAssignmentRequest) =>
    fetchJSON<Assignment>(`${API_BASE}/assignments`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id: string, data: UpdateAssignmentRequest) =>
    fetchJSON<Assignment>(`${API_BASE}/assignments/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  delete: (id: string) =>
    fetchJSON<void>(`${API_BASE}/assignments/${id}`, {
      method: 'DELETE',
    }),
}

export { APIError }