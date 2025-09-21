import { WebSocketServer, WebSocket } from 'ws'
import { Server } from 'http'

export interface WSMessage {
  type: string
  data?: any
}

export class WSHub {
  private wss: WebSocketServer
  private clients: Set<WebSocket> = new Set()

  constructor(server: Server) {
    this.wss = new WebSocketServer({ server, path: '/ws' })
    this.setupWebSocketServer()
  }

  private setupWebSocketServer() {
    this.wss.on('connection', (ws: WebSocket, request) => {
      console.log('WebSocket connection established from:', request.socket.remoteAddress)
      
      this.clients.add(ws)

      ws.on('message', (message: Buffer) => {
        try {
          const data = JSON.parse(message.toString())
          this.handleMessage(ws, data)
        } catch (error) {
          console.error('Error parsing WebSocket message:', error)
        }
      })

      ws.on('close', () => {
        console.log('WebSocket connection closed')
        this.clients.delete(ws)
      })

      ws.on('error', (error) => {
        console.error('WebSocket error:', error)
        this.clients.delete(ws)
      })

      // Send welcome message
      this.sendToClient(ws, {
        type: 'connected',
        data: { message: 'Connected to FD Staffing Board' }
      })
    })
  }

  private handleMessage(ws: WebSocket, message: WSMessage) {
    console.log('Received message:', message)
    
    // Handle different message types
    switch (message.type) {
      case 'ping':
        this.sendToClient(ws, { type: 'pong' })
        break
      
      case 'subscribe':
        // Client wants to subscribe to updates
        // We'll automatically send all updates to all connected clients
        break
      
      default:
        console.log('Unknown message type:', message.type)
    }
  }

  private sendToClient(ws: WebSocket, message: WSMessage) {
    if (ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(JSON.stringify(message))
      } catch (error) {
        console.error('Error sending message to client:', error)
      }
    }
  }

  // Public methods for broadcasting updates
  public broadcast(message: WSMessage) {
    console.log('Broadcasting message:', message)
    
    this.clients.forEach(client => {
      this.sendToClient(client, message)
    })
  }

  public broadcastProjectCreate(project: any) {
    this.broadcast({
      type: 'project:created',
      data: project
    })
  }

  public broadcastProjectUpdate(project: any) {
    this.broadcast({
      type: 'project:updated',
      data: project
    })
  }

  public broadcastProjectArchive(projectId: string) {
    this.broadcast({
      type: 'project:archived',
      data: { id: projectId }
    })
  }

  public broadcastProjectDelete(projectId: string) {
    this.broadcast({
      type: 'project:deleted',
      data: { id: projectId }
    })
  }

  public broadcastPersonCreate(person: any) {
    this.broadcast({
      type: 'person:created',
      data: person
    })
  }

  public broadcastPersonUpdate(person: any) {
    this.broadcast({
      type: 'person:updated',
      data: person
    })
  }

  public broadcastPersonDeactivate(personId: string) {
    this.broadcast({
      type: 'person:deactivated',
      data: { id: personId }
    })
  }

  public broadcastAssignmentCreate(assignment: any) {
    this.broadcast({
      type: 'assignment:created',
      data: assignment
    })
  }

  public broadcastAssignmentUpdate(assignment: any) {
    this.broadcast({
      type: 'assignment:updated',
      data: assignment
    })
  }

  public broadcastAssignmentDelete(assignmentId: string) {
    this.broadcast({
      type: 'assignment:deleted',
      data: { id: assignmentId }
    })
  }

  public getConnectedClientsCount(): number {
    return this.clients.size
  }
}

let wsHub: WSHub | null = null

export function createWSHub(server: Server): WSHub {
  wsHub = new WSHub(server)
  return wsHub
}

export function getWSHub(): WSHub | null {
  return wsHub
}