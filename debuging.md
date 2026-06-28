# Backend Debugging & Execution Flow Notes

## Goal

The goal of backend debugging is **not** to understand the entire codebase.

The goal is to **understand the execution path of one request**.

---

# Mental Model

Think of a backend application as a network of roads.

```
Request
   │
   ▼
Controller
   │
   ▼
Service
   │
   ▼
Repository
   │
   ▼
Database
```

A bug usually exists somewhere along **one road**, not in the whole city.

---

# Typical Backend Request Flow

A user clicks **Login**.

```
Browser
    │
    ▼
React Button
    │
    ▼
handleLogin()
    │
    ▼
Axios / Fetch
    │
    ▼
POST /login
    │
    ▼
NestJS Controller
    │
    ▼
AuthService
    │
    ▼
UserRepository / Prisma
    │
    ▼
PostgreSQL
```

The response then travels back in reverse.

---

# How Senior Engineers Debug

They almost never read thousands of files.

Instead they ask:

```
Where did this request start?
```

Then they trace:

```
Entry Point
      │
      ▼
Function A
      │
      ▼
Function B
      │
      ▼
Function C
      │
      ▼
Bug Found
```

This process is called **Execution Flow Tracing**.

---

# Important Terms

## 1. Execution Flow

The order in which code executes.

Example:

```
Button Click
      │
      ▼
handleLogin()
      │
      ▼
POST /login
      │
      ▼
Controller
      │
      ▼
Service
      │
      ▼
Database
```

This is the **most important skill** for backend developers.

---

## 2. Control Flow

The path taken through code because of conditions and loops.

Example:

```ts
if (user) {
    login();
} else {
    register();
}
```

Execution depends on conditions.

---

## 3. Function Call

Whenever one function invokes another.

```ts
login();

↓

validateUser();

↓

comparePassword();
```

---

## 4. Call Stack

The call stack stores every function currently executing.

Imagine a stack of plates.

Calling a function adds a new plate.

Returning from a function removes the top plate.

Example:

```ts
function c(){}

function b(){
    c();
}

function a(){
    b();
}

a();
```

Execution:

```
Top
──────────
c()
b()
a()
──────────
Bottom
```

After `c()` finishes:

```
Top
──────────
b()
a()
──────────
```

Eventually the stack becomes empty.

---

## 5. Stack Trace

A stack trace is a **snapshot of the call stack** when an error occurs.

Example:

```
Error: User not found

at comparePassword()

at validateUser()

at login()

at controller()
```

Read stack traces **from top to bottom**.

The first line is usually where the error occurred.

---

## 6. Stack Overflow

If functions never stop calling each other:

```ts
function foo() {
    foo();
}

foo();
```

The call stack becomes:

```
foo()

↓

foo()

↓

foo()

↓

foo()

↓

...
```

Eventually:

```
RangeError:
Maximum call stack size exceeded
```

---

# How To Trace Any Backend Request

Suppose Login fails.

Find the path.

```
UI Button

↓

handleLogin()

↓

POST /login

↓

Controller

↓

Service

↓

Repository

↓

Database
```

Do **not** jump randomly across files.

Always follow the request.

---

# How To Find the Pipeline

## Step 1

Find the UI action.

```ts
<button onClick={handleLogin}>
```

---

## Step 2

Open the handler.

```ts
async function handleLogin() {
    await api.post("/login");
}
```

---

## Step 3

Search the endpoint.

```
@Post("login")
```

---

## Step 4

Open the controller.

```ts
login() {
    return authService.login();
}
```

---

## Step 5

Open the service.

```ts
login() {

}
```

---

## Step 6

Continue until reaching

* Database
* External API
* Cache
* Queue

wherever the request ends.

---

# Common Backend Architecture

```
Client

↓

Router

↓

Controller

↓

Service

↓

Repository

↓

Database
```

Responsibilities:

| Layer      | Responsibility                |
| ---------- | ----------------------------- |
| Router     | Maps URL to controller        |
| Controller | Handles HTTP request/response |
| Service    | Business logic                |
| Repository | Database queries              |
| Database   | Persistent storage            |

---

# Common Backend Components

A modern backend usually contains:

```
Frontend

↓

API Gateway (optional)

↓

Authentication

↓

Controller

↓

Service

↓

Repository / ORM

↓

Database

↓

Redis Cache

↓

Message Queue

↓

Background Workers

↓

External APIs
```

---

# Things to Check While Debugging

Ask these questions:

* Did the request reach the backend?
* Which controller handled it?
* Which service was called?
* Which repository executed?
* Which SQL query ran?
* Did Redis return stale data?
* Did the external API fail?
* Did validation reject the request?
* Did authentication fail?
* What does the stack trace say?

---

# Debugging Tools

## Logs

```ts
console.log()

Logger.log()

Logger.error()
```

---

## Breakpoints

Pause execution and inspect variables.

Available in:

* VS Code
* Chrome DevTools
* IntelliJ

---

## Stack Trace

Understand exactly where an exception occurred.

---

## Git History

```
git blame

git log

git diff
```

Find when the bug was introduced.

---

## Unit Tests

Reproduce bugs consistently.

---

# Why Large Codebases Are Manageable

Large companies don't expect engineers to know everything.

Instead:

```
Payments Team

owns Payments

Search Team

owns Search

Ads Team

owns Ads

Maps Team

owns Maps
```

Each engineer becomes an expert in a small area.

---

# AI vs Human Debugging

### Before AI

* Search manually
* Read files
* Follow function calls
* Use debugger
* Read logs

---

### With AI

AI can:

* explain unfamiliar code
* summarize files
* follow references
* locate implementations
* identify probable bug locations

Humans still must:

* verify hypotheses
* inspect runtime values
* design fixes
* validate behavior

---

# Skills Every Backend Engineer Should Master

* Reading execution flow
* Tracing API requests
* Reading stack traces
* Understanding the call stack
* Using a debugger
* Reading logs
* SQL debugging
* Git debugging
* Understanding asynchronous code
* HTTP fundamentals
* Authentication flow
* Caching (Redis)
* Queues (BullMQ/RabbitMQ/Kafka)
* Database transactions
* Error handling
* API lifecycle

---

# Golden Rule

> **Never try to understand the whole backend.**
>
> Understand **one request from start to finish**.
>
> Great backend engineers debug **flows**, not **files**.

---

# Case Study: Frontend froze the whole OS / OOM on page load

> **Date:** 2026-06-28 · **Symptom:** loading the page while developing froze
> the entire Windows machine (ran out of RAM).

## The symptom (what was reported)

Running the app in dev — `npm run start:dev` (backend) + `npm run dev`
(frontend) — and loading `localhost:3000` froze the whole computer. RAM
exhausted, no recovery short of a force-kill / reboot.

## The actual bug (root cause)

**Redis was not running.** The backend hard-depends on Redis (port 6379),
so on boot it crashed immediately:

```
Failed to start application: AggregateError
    code: 'ECONNREFUSED',
    [errors]: [
      Error: connect ECONNREFUSED ::1:6379
      Error: connect ECONNREFUSED 127.0.0.1:6379
    ]
[nodemon] app crashed - waiting for file changes before starting
```

That crash, combined with two other factors, is what exhausted RAM:

1. **Backend dev uses `ts-node --transpile-only` under `nodemon`.** Every
   restart re-transpiles the whole NestJS graph in memory — a ~300–500MB
   spike each time.
2. **Next 16 / Turbopack dev holds ~500MB** on its own.
3. The backend socket-client has `reconnectionDelay: 1000` (1s retries),
   and any file save re-triggers a backend restart → another transpile
   spike.

On a 16GB machine with ~6GB free at idle, a couple of those spikes blow
through available RAM → Windows pages to disk → **everything freezes**.
The browser wasn't the cause; it was the victim.

## How it was verified (not guessed)

- Booted the backend with Redis **down** → crashed instantly on
  `ECONNREFUSED ::1:6379`. ✗
- Started Redis → booted the backend again →
  `🚀 Application running on: http://localhost:3001`, stayed listening. ✓
- `redis-cli ping` → `PONG`. Port 6379 reachable. ✓
- Frontend alone (Next dev) was measured at ~140MB idle, ~506MB after
  route compile — healthy on its own. The frontend code was **not** the
  problem.

## The fix

1. **Started Redis as a Windows service** (it was installed at
   `C:\redis\` but not running):
   ```cmd
   :: run once, in an admin terminal
   taskkill /F /PID <old-redis-pid>   :: only if 6379 is already in use
   sc start Redis
   sc query Redis                     :: expect STATE : 4 RUNNING
   C:\redis\redis-cli.exe ping        :: expect PONG
   ```
2. **Set the service to `Automatic` startup type** so it survives
   reboots — no need to remember to start it again.

After this, the backend boots clean, nothing loops, RAM stays flat, no
freeze.

## False leads that were ruled out (don't chase these again)

Documenting the wrong turns so the next investigation skips them:

- **"It's a React render loop."** Read every route (`/`, `/login`,
  `/trade`, `/portfolio`), both contexts (`AuthContext`, `WalletContext`),
  and the socket client. All `useEffect` deps are correct, no `setState`
  in render, no runaway reconnect. Clean. *Not the cause.*
- **"The WebGL shader is pegging the GPU."** This **was** a real bug in
  this project's history — a full-screen simplex-noise shader fell back
  to SwiftShader (CPU software rendering) and froze hybrid-GPU laptops.
  It is **already fixed**: `frontend/components/ShaderBackground.tsx`
  now renders a static gradient, with a `ponytail:` comment naming the
  ceiling and the guarded upgrade path. *Already mitigated — not the
  current cause.*
- **"ts-node type-checking the graph on restart."** Real historical cause,
  **already mitigated**: `backend/scripts/dev.bat` runs
  `ts-node --transpile-only` (the comment at lines 18–22 explains why).
  The transpile spikes still happen, but only *because* the backend is
  crashing and restarting — i.e. only because of the Redis bug. Fix the
  crash and the spikes stop. *Already mitigated; downstream of the real
  bug.*
- **"typeorm `^1.0.0` is a dead 2019 version."** **Wrong.** TypeORM
  graduated to a 1.0.x line — `npm view typeorm version` returns
  `1.0.0` today. It exports `DataSource`/`Repository` correctly and is
  compatible with NestJS 11. The dependency is correct; do **not** bump
  it. *False alarm.*

## Lesson

The reported symptom (browser froze) was three hops from the root cause
(Redis down → backend crash-loop → ts-node RAM spikes → OS OOM). The
frontend looked guilty because that's where the user was looking, but it
was innocent. **Trace the whole flow end to end before blaming the layer
where the symptom surfaces.** Specifically for this stack: if the dev
machine ever freezes again, the first check is `redis-cli ping` — if it
isn't `PONG`, that's the culprit, not the React code.

## Optional hardening (not yet applied)

Add a Redis preflight to `backend/scripts/dev.bat` so a downed Redis
fails loudly instead of silently crash-looping:

```bat
REM Bail early with a clear message if Redis isn't reachable on :6379.
powershell -NoProfile -Command "if(-not (Test-NetConnection -ComputerName 127.0.0.1 -Port 6379 -InformationLevel Quiet -WarningAction SilentlyContinue).TcpTestSucceeded){ Write-Host 'Redis not running on :6379 — start it first (sc start Redis)'; exit 1 }"
if errorlevel 1 exit /b 1
```

This turns the next silent freeze into an obvious "start Redis first"
error — the one-line guard that would have prevented this whole
investigation.
