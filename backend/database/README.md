# PostgreSQL Database Setup Guide

## Overview

This project uses PostgreSQL as the primary database for the sports betting exchange system.

PostgreSQL stores:

* User accounts
* Wallet balances
* Bets
* Match information
* Transactions
* Betting odds

It is reliable, fast, and perfect for financial transaction systems.

---

# Why PostgreSQL?

## Simple Explanation

PostgreSQL is an open-source relational database that safely stores and manages application data.

It is widely used in real-world production systems because it is:

* Reliable
* Secure
* Fast
* ACID compliant

---

# Why PostgreSQL for a Betting Exchange?

A betting platform handles:

* Money transactions
* Real-time bets
* Multiple users simultaneously
* Complex relationships between data

PostgreSQL handles all of these efficiently.

---

# Key Advantages

## 1. ACID Compliance

PostgreSQL guarantees safe transactions.

### Example

When a user places a ₹1000 bet:

* Wallet balance should decrease
* Bet should be recorded

Both operations must happen together.

If one fails, everything rolls back automatically.

This prevents:

* Money inconsistency
* Partial transactions
* Corrupted data

---

## 2. Reliability

PostgreSQL is highly stable and trusted by companies like:

* Netflix
* Spotify
* Instagram

It is designed for systems that run 24/7.

---

## 3. Handles Complex Relationships

The system contains connected data:

```text
User → Wallet → Bet → Match → Odds → Transaction
```

PostgreSQL manages these relationships efficiently using SQL.

---

## 4. High Concurrency

Thousands of users can:

* Place bets
* Update wallets
* View odds

at the same time without conflicts.

---

# Interview-Friendly Answer

## Why did you choose PostgreSQL?

> “We used PostgreSQL because it is reliable, ACID compliant, and handles complex transactional systems efficiently. In a betting exchange, transaction consistency is critical. PostgreSQL ensures that wallet updates and bet placements happen safely and atomically. It also supports high concurrency and complex SQL queries, making it ideal for real-time betting systems.”

---
