---
name: local-browser-verification
description: Verify local web apps with HTTP checks, browser inspection, screenshots when requested, and clear separation between app availability and browser runtime issues.
metadata:
  short-description: Verify local web apps
---

# Local Browser Verification Skill

## When To Use

Use this skill when the user asks to inspect a local web app, verify UI behavior,
open Playwright, capture a screenshot, or confirm a localhost page.

## Procedure

1. Identify the app and expected port.
2. Use a lightweight HTTP check first to confirm the app is reachable.
3. If browser verification is requested, use Playwright or the available browser tool.
4. Capture screenshots only when useful or requested.
5. Report app availability separately from browser tooling problems.

