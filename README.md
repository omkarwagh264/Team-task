# TaskFlow — Team Task Manager

A full-stack web application for team collaboration with project management, task tracking, and role-based access control.

**Live Demo:** `https://your-app.railway.app`

---

## Features

### Authentication
- JWT-based signup/login with bcrypt password hashing
- Token stored in localStorage, sent as `Authorization: Bearer <token>`
- Auto-seed creates 3 demo accounts on first launch

### Role-Based Access Control
| Action | Admin (Site) | Project Admin | Member |
|--------|-------------|---------------|--------|
| View all projects | ✅ | ✅ | Own only |
| Create project | ✅ | ✅ | ✅ |
| Edit/delete project | ✅ | ✅ | ❌ |
| Manage members | ✅ | ✅ | ❌ |
| Create tasks | ✅ | ✅ | ✅ |
| Edit any task | ✅ | ✅ | Own/Assigned |
| Delete any task | ✅ | ✅ | Own only |
| Manage user roles | ✅ | ❌ | ❌ |

### Projects
- Create, edit, archive, and delete projects
- Add/remove team members with admin or member roles
- Project status: active / completed / archived

### Tasks
- Create tasks with title, description, priority, status, due date, assignee
- Kanban-style statuses: `todo → in_progress → done`
- Quick toggle complete/incomplete from any view
- Filter by status, priority, search by title
- Comments on tasks
- Overdue detection with visual indicators

### Dashboard
- Stats: total tasks, in progress, completed, overdue
- Progress bar showing completion percentage
- Recent tasks across all projects
- Quick-access project list

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Runtime | Node.js 20 |
| Framework | Express 4 |
| Database | SQLite (via sql.js — pure JS, no native build needed) |
| Auth | JWT (jsonwebtoken) + bcryptjs |
| Validation | express-validator |
| Frontend | Vanilla HTML/CSS/JS (SPA, no build step) |
| Deploy | Railway |

---

## Getting Started

### Prerequisites
- Node.js 18+

### Local Development

```bash
# Clone the repo
git clone https://github.com/your-username/taskflow.git
cd taskflow

# Install dependencies
npm install

# Start the server (auto-seeds demo data)
npm start

# Open http://localhost:3000
```

### Demo Credentials
| Email | Password | Role |
|-------|----------|------|
| admin@test.com | 123456 | Admin |
| member@test.com | 123456 | Member |
| bob@test.com | 123456 | Member |

---

## Deploying to Railway

### Method 1: GitHub (Recommended)

1. Push this repo to GitHub
2. Go to [railway.app](https://railway.app) → New Project → Deploy from GitHub
3. Select your repo — Railway auto-detects Node.js via `nixpacks.toml`
4. Set environment variables (optional):
   ```
   JWT_SECRET=your_long_random_secret_here
   PORT=3000
   ```
5. Deploy — your app is live in ~2 minutes

### Method 2: Railway CLI

```bash
npm install -g @railway/cli
railway login
railway init
railway up
```

### Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3000` | Server port |
| `JWT_SECRET` | `taskflow_super_secret_key_2024` | Change in production! |

> **Note:** The SQLite database persists in `/data/taskflow.db`. On Railway, use a Railway Volume (persistent disk) or swap to PostgreSQL for production persistence.

---

## API Reference

### Auth
```
POST /api/auth/signup    { name, email, password, role? }
POST /api/auth/login     { email, password }
GET  /api/auth/me        → current user (requires token)
```

### Projects
```
GET    /api/projects           → list user's projects
POST   /api/projects           { name, description }
GET    /api/projects/:id       → project + members
PUT    /api/projects/:id       { name, description, status }
DELETE /api/projects/:id

POST   /api/projects/:id/members         { email, role }
DELETE /api/projects/:id/members/:userId
```

### Tasks
```
GET    /api/tasks?project_id=&status=&priority=&assignee_id=
GET    /api/tasks/my          → current user's tasks
GET    /api/tasks/dashboard   → stats + recent tasks
GET    /api/tasks/:id         → task + comments
POST   /api/tasks             { title, project_id, description?, status?, priority?, assignee_id?, due_date? }
PUT    /api/tasks/:id         { title?, description?, status?, priority?, assignee_id?, due_date? }
DELETE /api/tasks/:id

POST   /api/tasks/:id/comments  { content }
```

### Users (Admin only)
```
GET  /api/users             → all users with stats
GET  /api/users/search?q=   → search users by name/email
PUT  /api/users/:id/role    { role: 'admin' | 'member' }
```

---

## Project Structure

```
taskflow/
├── src/
│   ├── server.js          # Express app, startup, auto-seed
│   ├── database.js        # sql.js init, query helpers (run/get/all/exec)
│   ├── auth.js            # JWT helpers, middleware
│   └── routes/
│       ├── authRoutes.js
│       ├── projectRoutes.js
│       ├── taskRoutes.js
│       └── userRoutes.js
├── public/
│   └── index.html         # Single-page frontend app
├── data/                  # Auto-created, stores taskflow.db
├── railway.toml           # Railway deploy config
├── nixpacks.toml          # Build config (Node 20 + build tools)
├── package.json
└── README.md
```

---

## Database Schema

```sql
users         (id, name, email, password, role, created_at)
projects      (id, name, description, status, owner_id, created_at)
project_members (id, project_id, user_id, role, joined_at)
tasks         (id, title, description, status, priority, project_id,
               assignee_id, created_by, due_date, created_at, updated_at)
comments      (id, task_id, user_id, content, created_at)
```

---

## Security Notes

- Passwords hashed with bcrypt (cost factor 10)
- JWT tokens expire in 7 days
- All API routes (except auth) require valid JWT
- Project membership verified server-side on every request
- Input validation on all POST/PUT endpoints
- SQL parameterized queries (no injection risk)

---

## License

MIT
