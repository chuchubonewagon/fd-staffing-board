import bcrypt from 'bcryptjs'
import { v4 as uuidv4 } from 'uuid'
import { Request, Response, NextFunction } from 'express'
import { dbWrapper } from './db.js'
import { User, Session, Role, SignupRequest, LoginRequest, UserSchema, SessionSchema } from './models.js'

export interface AuthenticatedRequest extends Request {
  user?: User
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10)
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash)
}

export async function createUser(data: SignupRequest): Promise<User> {
  const existingUser = await dbWrapper.getUserByEmail(data.email)
  if (existingUser) {
    throw new Error('User already exists')
  }

  const userId = uuidv4()
  const now = new Date().toISOString()
  const passwordHash = await hashPassword(data.password)

  const user: User = {
    id: userId,
    email: data.email,
    name: data.name,
    role: 'Viewer', // Default role
    passwordHash,
    createdAt: now,
    updatedAt: now
  }

  await dbWrapper.set(`users:${userId}`, user)
  await dbWrapper.upsertIndex('idx:users', userId)

  return user
}

export async function authenticateUser(data: LoginRequest): Promise<User | null> {
  const user = await dbWrapper.getUserByEmail(data.email)
  console.log('Found user:', user ? 'yes' : 'no', 'for email:', data.email)
  if (!user) {
    return null
  }

  const isValid = await verifyPassword(data.password, user.passwordHash)
  console.log('Password verification result:', isValid, 'for email:', data.email)
  if (!isValid) {
    return null
  }

  return UserSchema.parse(user)
}

export async function createSession(userId: string): Promise<string> {
  const sessionId = uuidv4()
  const now = new Date()
  const expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000) // 7 days

  const session: Session = {
    userId,
    createdAt: now.toISOString(),
    expiresAt: expiresAt.toISOString()
  }

  await dbWrapper.set(`sessions:${sessionId}`, session)
  return sessionId
}

export async function getSessionUser(sessionId: string): Promise<User | null> {
  if (!sessionId) return null

  const session = await dbWrapper.get<Session>(`sessions:${sessionId}`)
  if (!session) return null

  // Check if session is expired
  if (new Date() > new Date(session.expiresAt)) {
    await dbWrapper.del(`sessions:${sessionId}`)
    return null
  }

  const user = await dbWrapper.get<User>(`users:${session.userId}`)
  return user ? UserSchema.parse(user) : null
}

export async function deleteSession(sessionId: string): Promise<void> {
  await dbWrapper.del(`sessions:${sessionId}`)
}

// Middleware
export async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const sessionId = (req.session as any)?.sessionId
  if (!sessionId) {
    return res.status(401).json({ error: 'Authentication required' })
  }

  const user = await getSessionUser(sessionId)
  if (!user) {
    return res.status(401).json({ error: 'Invalid session' })
  }

  req.user = user
  next()
}

export function requireRole(...roles: Role[]) {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' })
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions' })
    }

    next()
  }
}