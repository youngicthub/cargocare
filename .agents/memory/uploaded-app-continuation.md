---
name: Uploaded app continuation
description: What to verify when an uploaded full-stack app is resumed after a conversation handoff.
---

When continuing an uploaded full-stack app, verify that the customer-facing artifact is registered and that any demo data referenced by the UI exists in the development database.

**Why:** A handoff can preserve source files without preserving the runnable web artifact registration or the data needed by a demo tracking flow.

**How to apply:** Before presenting the app, compare the registered artifact paths with the source tree, start the managed services, and exercise one public read plus one authenticated admin path.