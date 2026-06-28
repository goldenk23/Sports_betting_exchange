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
