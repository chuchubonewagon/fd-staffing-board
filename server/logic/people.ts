import { v4 as uuidv4 } from 'uuid'
import { dbWrapper } from '../db.js'
import { Person, CreatePersonRequest, UpdatePersonRequest, PersonSchema, AvailabilityKind } from '../models.js'
import { appendAudit } from './audit.js'
import { getWSHub } from '../wsHub.js'

export async function createPerson(data: CreatePersonRequest, userId: string): Promise<Person> {
  const personId = uuidv4()
  const now = new Date().toISOString()

  const person: Person = {
    id: personId,
    ...data,
    active: true,
    createdAt: now,
    updatedAt: now
  }

  const validatedPerson = PersonSchema.parse(person)

  await dbWrapper.set(`people:${personId}`, validatedPerson)
  await dbWrapper.upsertIndex('idx:people', personId)

  await appendAudit(userId, 'people', 'create', personId, validatedPerson)

  // Broadcast WebSocket create with computed availability
  const enrichedPerson = await getPerson(personId)
  if (enrichedPerson) {
    getWSHub()?.broadcastPersonCreate(enrichedPerson)
  } else {
    getWSHub()?.broadcastPersonCreate(validatedPerson)
  }

  return validatedPerson
}

export async function updatePerson(personId: string, data: UpdatePersonRequest, userId: string): Promise<Person | null> {
  const existing = await dbWrapper.get<Person>(`people:${personId}`)
  if (!existing) {
    return null
  }

  const updated: Person = {
    ...existing,
    ...data,
    updatedAt: new Date().toISOString()
  }

  const validatedPerson = PersonSchema.parse(updated)

  await dbWrapper.set(`people:${personId}`, validatedPerson)
  
  await appendAudit(userId, 'people', 'update', personId, {
    before: existing,
    after: validatedPerson
  })

  // Broadcast WebSocket update with computed availability data
  const enrichedPerson = await getPerson(personId)
  if (enrichedPerson) {
    getWSHub()?.broadcastPersonUpdate(enrichedPerson)
  }

  return validatedPerson
}

export async function getPerson(personId: string): Promise<Person | null> {
  const person = await dbWrapper.get<Person>(`people:${personId}`)
  if (!person) return null

  // Compute availability data
  const availabilityData = await dbWrapper.computePersonAvailability(personId)
  if (availabilityData) {
    // Attach computed availability to person object
    (person as any).computedAvailability = availabilityData
  }

  return person
}

export async function getPeople(filter?: { 
  availability?: AvailabilityKind; 
  active?: boolean;
  employment?: string;
  includeComputedAvailability?: boolean; // Defaults to true for enriched data
}): Promise<Person[]> {
  const personIds = await dbWrapper.getIndex('idx:people')
  const people: Person[] = []

  // Default to including computed availability for better real-time data
  const includeComputed = filter?.includeComputedAvailability !== false

  for (const personId of personIds) {
    const person = await dbWrapper.get<Person>(`people:${personId}`)
    if (!person) continue

    // Filter by availability if specified
    if (filter?.availability && person.availability !== filter.availability) {
      continue
    }

    // Filter by active status if specified
    if (filter?.active !== undefined && person.active !== filter.active) {
      continue
    }

    // Filter by employment type if specified
    if (filter?.employment && person.employment !== filter.employment) {
      continue
    }

    // Include computed availability by default (unless explicitly disabled)
    if (includeComputed) {
      const availabilityData = await dbWrapper.computePersonAvailability(personId)
      if (availabilityData) {
        // Attach computed availability to person object
        (person as any).computedAvailability = availabilityData
      }
    }

    people.push(person)
  }

  return people
}

export async function updatePersonAvailability(
  personId: string, 
  availability: AvailabilityKind, 
  availabilityPct: number,
  availabilityDOW?: string,
  userId?: string
): Promise<Person | null> {
  const person = await dbWrapper.get<Person>(`people:${personId}`)
  if (!person) {
    return null
  }

  const updated: Person = {
    ...person,
    availability,
    availabilityPct: availabilityPct as 25 | 50 | 75 | 100,
    availabilityDOW: availabilityDOW as any,
    updatedAt: new Date().toISOString()
  }

  const validatedPerson = PersonSchema.parse(updated)
  await dbWrapper.set(`people:${personId}`, validatedPerson)

  if (userId) {
    await appendAudit(userId, 'people', 'availability_update', personId, {
      before: { 
        availability: person.availability, 
        availabilityPct: person.availabilityPct,
        availabilityDOW: person.availabilityDOW
      },
      after: { 
        availability: updated.availability, 
        availabilityPct: updated.availabilityPct,
        availabilityDOW: updated.availabilityDOW
      }
    })

    // Broadcast WebSocket update with computed availability data
    const enrichedPerson = await getPerson(personId)
    if (enrichedPerson) {
      getWSHub()?.broadcastPersonUpdate(enrichedPerson)
    }
  }

  return validatedPerson
}

export async function movePerson(
  personId: string,
  newAvailability: AvailabilityKind,
  newAvailabilityDOW?: string,
  userId?: string
): Promise<Person | null> {
  const person = await dbWrapper.get<Person>(`people:${personId}`)
  if (!person) {
    return null
  }

  // Determine availability percentage based on current assignments
  let newAvailabilityPct = person.availabilityPct

  // If moving to FullyUtilized, set to 100%
  if (newAvailability === 'FullyUtilized') {
    newAvailabilityPct = 100
  }

  return await updatePersonAvailability(
    personId, 
    newAvailability, 
    newAvailabilityPct,
    newAvailabilityDOW,
    userId
  )
}

export async function deactivatePerson(personId: string, userId: string): Promise<Person | null> {
  const person = await dbWrapper.get<Person>(`people:${personId}`)
  if (!person) {
    return null
  }

  const updated: Person = {
    ...person,
    active: false,
    updatedAt: new Date().toISOString()
  }

  await dbWrapper.set(`people:${personId}`, updated)
  
  await appendAudit(userId, 'people', 'deactivate', personId, {
    before: person,
    after: updated
  })

  // Broadcast WebSocket deactivate
  getWSHub()?.broadcastPersonDeactivate(personId)

  return updated
}

export async function reactivatePerson(personId: string, userId: string): Promise<Person | null> {
  const person = await dbWrapper.get<Person>(`people:${personId}`)
  if (!person) {
    return null
  }

  const updated: Person = {
    ...person,
    active: true,
    updatedAt: new Date().toISOString()
  }

  await dbWrapper.set(`people:${personId}`, updated)
  
  await appendAudit(userId, 'people', 'reactivate', personId, {
    before: person,
    after: updated
  })

  // Broadcast WebSocket update with computed availability data
  const enrichedPerson = await getPerson(personId)
  if (enrichedPerson) {
    getWSHub()?.broadcastPersonUpdate(enrichedPerson)
  }

  return updated
}

export async function updatePersonPTO(
  personId: string, 
  ptoPeriod: { startDate: string; endDate: string },
  userId: string
): Promise<Person | null> {
  const person = await dbWrapper.get<Person>(`people:${personId}`)
  if (!person) {
    return null
  }

  // Initialize ptoPeriods if not present
  const existingPTO = person.ptoPeriods || []
  
  // Add new PTO period
  const updatedPTO = [...existingPTO, ptoPeriod]
  
  // Sort by start date
  updatedPTO.sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime())

  const updated: Person = {
    ...person,
    ptoPeriods: updatedPTO,
    updatedAt: new Date().toISOString()
  }

  const validatedPerson = PersonSchema.parse(updated)
  await dbWrapper.set(`people:${personId}`, validatedPerson)
  
  await appendAudit(userId, 'people', 'pto_update', personId, {
    before: { ptoPeriods: existingPTO },
    after: { ptoPeriods: updatedPTO }
  })

  // Broadcast WebSocket update with computed availability data
  const enrichedPerson = await getPerson(personId)
  if (enrichedPerson) {
    getWSHub()?.broadcastPersonUpdate(enrichedPerson)
  }

  return validatedPerson
}