# Task Manager

A full-stack task manager with JWT authentication, per-user task lists and a framework-free frontend. The backend is an Express + MongoDB REST API covered by an automated Jest suite that runs in CI.

Live demo: https://task-manager-17.pages.dev/

![Login](./screenshots/login-screenshot.png)
![Dashboard](./screenshots/dashboard-screenshot.png)

## Features

- Register and sign in with email and password (passwords hashed with bcrypt)
- Create, edit, complete and delete tasks with a title, description, priority and due date
- Every task belongs to one user; nobody else can read or change it
- Dashboard with completion progress, counts for pending, completed and overdue tasks
- Sidebar views (all, pending, completed, high priority), search by title and a priority filter
- Animated login and register card, responsive layout for phones and desktops

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | HTML, CSS and vanilla JavaScript (Fetch API, no framework) |
| Backend | Node.js, Express 4 |
| Database | MongoDB with Mongoose |
| Auth | JSON Web Tokens, bcryptjs |
| Hardening | helmet, express-rate-limit, CORS allow-list |
| Testing | Jest, Supertest, mongodb-memory-server |
| CI | GitHub Actions |

## Project structure

```
task-manager/
├── backend/
│   ├── app.js                 Express app: security middleware, routes, error handling
│   ├── server.js              Loads env, checks required settings, starts the server
│   ├── config/db.js           MongoDB connection
│   ├── controllers/           authController.js, taskController.js
│   ├── middleware/            authMiddleware.js, rateLimiters.js, errorHandler.js
│   ├── models/                User.js, Task.js
│   ├── routes/                authRoutes.js, taskRoutes.js
│   ├── utils/validate.js      Input checks shared by the controllers
│   └── tests/                 auth, tasks and security tests
├── frontend/
│   ├── index.html             Login and register (one animated card)
│   ├── dashboard.html         Task dashboard
│   ├── css/                   base.css, auth.css, dashboard.css
│   └── js/                    config.js, api.js, auth.js, liquid.js, dashboard.js
└── .github/workflows/backend-ci.yml
```

## API

All task routes need the header `Authorization: Bearer <token>`.

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/register` | Create an account, returns a token |
| POST | `/api/auth/login` | Sign in, returns a token |
| GET | `/api/auth/profile` | Current user |
| GET | `/api/tasks` | List your tasks. Optional `?status=`, `?priority=`, `?search=` |
| POST | `/api/tasks` | Create a task |
| GET | `/api/tasks/:id` | Get one task |
| PUT | `/api/tasks/:id` | Update a task (send only the fields that change; `dueDate: null` clears it) |
| DELETE | `/api/tasks/:id` | Delete a task |

Task fields: `title` (required, up to 120 characters), `description` (up to 1000), `priority` (`Low`, `Medium`, `High`), `status` (`Pending`, `Completed`), `dueDate`.

## Security

- Passwords: bcrypt with 12 rounds, 8 to 72 characters with at least one letter and one number; the hash is never returned by a query
- Tokens: HS256 only, expire after 7 days; the server refuses to start without a `JWT_SECRET` of 32+ characters
- Login does the same amount of work whether or not the email exists, so response time doesn't reveal accounts
- All input is type-checked, so objects such as `{"$gt": ""}` can't be injected into queries; filters only accept known values and search text is regex-escaped
- Rate limiting: 20 failed login or register attempts per 15 minutes per IP, 300 API requests per 15 minutes
- `helmet` security headers, 10 kb body limit, CORS limited to localhost, the deployed frontend and `CLIENT_ORIGIN`
- Errors returned to clients are generic; details only go to the server log
- Frontend: tasks are rendered with `textContent` (no `innerHTML`) and every page carries a Content-Security-Policy

The token is kept in `localStorage`. That is simple, but any XSS bug would expose it; the CSP and the no-`innerHTML` rule reduce that risk. For a higher-stakes app, switch to an `httpOnly` cookie.

## Environment variables

Create `backend/.env` (see `backend/.env.example`):

| Variable | Required | Description |
|---|---|---|
| `MONGO_URI` | yes | MongoDB connection string |
| `JWT_SECRET` | yes | At least 32 random characters |
| `PORT` | no | Defaults to 5000 |
| `CLIENT_ORIGIN` | no | Extra allowed frontend origin(s), comma separated |
| `TRUST_PROXY` | no | Set when running behind a proxy outside production mode |

Generate a secret with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`.

## Getting started

```bash
git clone https://github.com/pranavreddy1721/task-manager.git
cd task-manager/backend
npm install
cp .env.example .env     # then fill in MONGO_URI and JWT_SECRET
npm run dev
```

Serve the `frontend` folder with any static server (for example the VS Code Live Server extension). The API address is set in `frontend/js/config.js`.

## Testing

```bash
cd backend
npm test
```

`security.test.js` mocks the models and needs no database. `auth.test.js` and `tasks.test.js` run against an in-memory MongoDB. The GitHub Actions workflow runs all of them on every push to `main`.

## Deployment

- Backend (for example Render): set `MONGO_URI`, `JWT_SECRET` and `CLIENT_ORIGIN` to your frontend URL
- Frontend (for example Cloudflare Pages): set `API_BASE_URL` in `frontend/js/config.js` to the deployed API, ending in `/api`
