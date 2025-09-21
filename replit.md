# Overview

FD Staffing Board is a full-stack web application designed for managing staffing assignments in financial due diligence projects. The application provides a visual kanban-style board with six vertical lanes for organizing projects and people, featuring real-time collaboration capabilities for 4-5 concurrent users with role-based permissions.

The system enables teams to track project staffing needs, manage consultant availability, and create assignments between people and projects through an intuitive drag-and-drop interface. It supports three user roles (Admin, Scheduler, Viewer) with appropriate permission levels and maintains an audit trail of all changes.

**Dynamic Availability Management**: The system now features sophisticated availability tracking based on project end dates. Team member availability is dynamically calculated from their assignment end dates, with per-person overrides possible. The interface shows availability timelines, percentage indicators, and provides intelligent reallocation workflows to prevent false availability when team members could increase work on existing projects.

# User Preferences

Preferred communication style: Simple, everyday language.

# System Architecture

## Frontend Architecture
- **Framework**: Vite + React 18 + TypeScript for modern development experience
- **Styling**: Tailwind CSS with custom color scheme for availability indicators (25%, 50%, 75%, 100%)
- **State Management**: Zustand for client-side state with separate stores for authentication and board data
- **Routing**: React Router DOM for navigation between login, signup, and main board views
- **Drag & Drop**: @dnd-kit library for sortable drag-and-drop functionality across lanes
- **Real-time Updates**: WebSocket connection for live collaboration features
- **Notes Feature**: Hover tooltips and editable modal for adding notes to projects and people
- **Tag System**: Predefined tags (Complex, Carve-out, Sprint) with toggle buttons in project creation

## Backend Architecture
- **Server**: Express.js serving both REST API endpoints and static files
- **WebSocket**: ws library for real-time pub/sub messaging between clients
- **Authentication**: bcryptjs for password hashing + cookie-session for session management
- **Validation**: Zod schemas for request/response validation and type safety
- **Data Layer**: Typed wrapper around Replit Database with helper methods for keys and indexing

## Data Storage Strategy
- **Primary Storage**: Replit Database (key-value store) with structured indexing
- **Data Organization**: Prefixed keys (users:, projects:, people:, assignments:) with secondary indexes
- **Audit Trail**: Append-only audit log for tracking all changes with user attribution
- **Session Management**: Server-side sessions stored in database with expiration handling

## Authentication & Authorization
- **Session-based Auth**: Cookie sessions with secure server-side validation
- **Role System**: Three-tier permission model (Admin, Scheduler, Viewer)
- **Route Protection**: Middleware guards for API endpoints based on user roles
- **Password Security**: bcryptjs hashing with salt rounds for secure storage

## Real-time Collaboration
- **WebSocket Hub**: Central message broker for broadcasting updates to connected clients
- **Event Types**: Project updates, person moves, assignment changes, and connection status
- **Conflict Resolution**: Last-write-wins with audit trail for change tracking
- **Connection Management**: Automatic reconnection and client state synchronization

# External Dependencies

## Core Runtime Dependencies
- **@replit/database**: Primary data persistence layer (key-value storage)
- **express**: Web server framework for API and static file serving
- **ws**: WebSocket server implementation for real-time features
- **bcryptjs**: Password hashing and verification
- **cookie-session**: Session middleware for Express
- **zod**: Runtime type validation and schema definition
- **uuid**: Unique identifier generation for entities
- **date-fns**: Date manipulation and formatting utilities

## Frontend Dependencies
- **react** + **react-dom**: UI framework and rendering
- **react-router-dom**: Client-side routing
- **@dnd-kit/core**, **@dnd-kit/sortable**, **@dnd-kit/utilities**: Drag-and-drop functionality
- **zustand**: Lightweight state management
- **tailwindcss**: Utility-first CSS framework

## Development Dependencies
- **vite**: Build tool and development server with HMR
- **typescript**: Type checking and compilation
- **@vitejs/plugin-react**: React support for Vite
- **ts-node-dev**: TypeScript execution for server development
- **concurrently**: Running multiple development processes
- **autoprefixer** + **postcss**: CSS processing pipeline

## Build & Deployment
- **Single Port Strategy**: Express serves built client files from /dist/client
- **API Routes**: All backend endpoints prefixed with /api
- **WebSocket Endpoint**: Available at /ws path
- **Static Assets**: Client build output served directly by Express
- **Production Build**: Vite builds client, TypeScript compiles server to /dist