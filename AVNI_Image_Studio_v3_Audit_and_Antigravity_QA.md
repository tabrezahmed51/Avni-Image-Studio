# AVNI IMAGE STUDIO — v3 Repository Audit & Antigravity/Gemini Q&A Brief

## Audit target

**Repository:** `Avni-Image-Studio-main v3`  
**Audit type:** Static architecture, security, dependency, UX, storage, backend wiring, provenance/fingerprint and release-readiness audit  
**Primary objective:** Stabilize the existing working application without destructive rewrites, identify platform traces, and prepare a controlled remediation plan for Antigravity/Gemini.

---

# 1. Executive Verdict

## Current status: NOT RELEASE READY

The repository contains a substantial React/Vite application with Supabase authentication, Supabase/PostgREST usage, Edge Functions, AI-provider routing, an admin panel, gallery, history, and image-generation/editing workflows.

However, the current v3 source has several architectural contradictions that must be resolved before calling it production-stable:

1. **AI generation/editing currently routes directly from the browser to external providers.**
2. **A `VITE_GEMINI_API_KEY` is explicitly consumed by browser code.**
3. **AI provider keys entered by users are persisted in browser localStorage through Zustand persist.**
4. **Supabase Edge Functions exist but the main image-generation path does not invoke them.**
5. **Supabase Storage is currently used for generated images, contrary to the intended Google-Drive-first storage architecture.**
6. **Generated images are exposed through `getPublicUrl()`, which may conflict with private-user-storage requirements.**
7. **The repository contains no Supabase migration/schema files, so RLS, tables, functions, storage policies, and database security cannot be independently verified from the repository.**
8. **The cleanup function targets `temp_generations/`, while the generation function stores normal outputs under `gallery/` and `edits/`; the cleanup therefore does not clean the actual generated paths.**
9. **There are stale/generated scaffold remnants such as the default Vite `App.css` and generic package naming.**
10. **No exact `onspace.ai`, `onspace.app`, or `onspace` textual trace was found in the supplied repository.**
11. **No destructive “remove all generated code” operation is justified. The correct approach is dependency tracing and surgical removal only.**

---

# 2. Audit Confidence

### High confidence

Static source inspection covered:

- package/configuration files
- React application
- Supabase client
- Supabase Edge Functions
- AI provider system
- authentication
- admin controls
- gallery
- browser persistence
- security utilities
- deployment configuration
- README
- public assets
- textual provenance traces

### Not fully verified

Runtime/build validation could not be completed because dependency installation failed in the audit environment when the configured package registry returned a 404 for `zustand@5.0.14`.

A TypeScript check was also attempted, but the repository dependencies were not installed, so the resulting module-resolution errors are not a valid production build verdict.

**Antigravity must perform the final clean install/build/lint/test inside the project's real development environment before declaring the repository stable.**

---

# 3. Architecture Found in v3

Current effective architecture:

```text
GitHub
   |
   v
Vercel
   |
   v
React + Vite frontend
   |
   +--> Supabase Auth
   |
   +--> Supabase PostgREST
   |      +--> admin_users
   |      +--> public_gallery
   |      +--> ai_usage_logs
   |      +--> invite_admin RPC
   |
   +--> Browser-local AI provider configuration
   |      +--> Gemini
   |      +--> OpenRouter
   |      +--> OpenAI
   |      +--> Hugging Face
   |      +--> Qwen
   |      +--> Grok
   |      +--> ComfyUI/Ollama
   |
   +--> Direct external AI API calls
   |
   +--> Supabase Edge Functions
          +--> generate-image
          +--> inspire-prompts
          +--> avni-ai-chat
          +--> roast-image
          +--> cleanup-temp
```

### Important finding

The Edge Functions are not currently the primary execution path for image generation.

The frontend's `src/lib/api.ts` calls `providerApi.ts`, and `providerApi.ts` sends provider requests directly from the browser.

The function invoker exists, but no application call site was found invoking the listed Edge Functions.

Therefore the repository currently has **two competing backend architectures**:

- direct browser → AI provider
- browser → Supabase Edge Function → AI provider

The project must choose one authoritative production path.

---

# 4. CRITICAL SECURITY FINDINGS

## CRITICAL-01 — Browser-exposed Gemini API key

Found:

```ts
import.meta.env.VITE_GEMINI_API_KEY
```

in:

- `src/pages/HomePage.tsx`
- `src/lib/providerApi.ts`
- `src/features/ai-integrations/services/providerClientFactory.ts`
- `src/features/ai-integrations/services/providerValidators.ts`

A Vite `VITE_*` variable is bundled into client-side code.

### Consequence

If a real Gemini API key is supplied through:

```env
VITE_GEMINI_API_KEY=...
```

it must be treated as browser-visible.

### Required action

Do NOT simply delete the variable and hope nothing breaks.

First trace every consumer.

Then migrate the production/default Gemini path to:

```text
Browser
  |
  | authenticated request
  v
Supabase Edge Function
  |
  | server-side secret
  v
Gemini
```

After migration, remove the browser Gemini-key fallback.

---

# 5. CRITICAL-02 — Provider keys persisted in localStorage

The Zustand store uses:

```ts
persist(...)
```

with:

```text
avni-ai-integrations-v2
```

The persisted state includes provider authentication objects containing:

```text
apiKey
```

The compute provider store also persists:

```text
cloudApiKey
```

### Risk

A user-provided API key can remain in browser localStorage.

This is not automatically a vulnerability if the product explicitly supports BYOK, but it is a sensitive credential-storage design decision.

### Required decision

Antigravity must answer:

**Is AVNI intended to be:**

A. a BYOK client where users intentionally enter their own provider keys,

or

B. a managed AVNI service where AVNI owns provider credentials?

Do not mix both models silently.

### Recommended

For public AVNI:

- managed providers → server-side secrets
- BYOK → clearly labelled local-only credential mode
- never sync provider secrets to Supabase
- never log secrets
- provide "Forget key" functionality
- ideally use an encrypted/isolated browser credential strategy where practical

---

# 6. CRITICAL-03 — Misleading security copy

The UI states:

> "API keys stored locally, never transmitted to our servers"

This statement is incomplete/misleading because those keys are deliberately transmitted to external AI providers when the user uses that provider.

Correct wording should distinguish:

> "Provider keys are stored locally in this browser and are sent directly to the selected provider when you make a request. AVNI does not intentionally store them on its application backend."

Only use this wording if the implementation actually guarantees it.

---

# 7. CRITICAL-04 — Public generated-image URLs

`supabase/functions/generate-image/index.ts` uploads generated images to:

```text
generated-images
```

and then calls:

```ts
getPublicUrl(fileName)
```

The response returns that public URL.

### Risk

This is incompatible with a privacy-first design where generated images belong to the user and are ultimately saved to Google Drive.

### Required architecture decision

For private user creations:

```text
AI result
   |
   +--> temporary private object if needed
   |
   +--> Google Drive
   |
   +--> optional local browser cache
```

Do not expose private user assets through a public Supabase bucket.

---

# 8. CRITICAL-05 — Storage architecture is currently inconsistent

The intended architecture discussed for AVNI is:

```text
Google Drive = permanent user-owned image storage
Supabase = authentication/application backend
Browser = local cache/workspace
```

But v3 currently has:

```text
Supabase Storage = generated-image storage
```

Therefore the project has not yet implemented the Google-Drive-first storage architecture.

### Required

Do not delete Supabase Storage blindly.

First classify every usage:

```text
PERMANENT USER FILE
TEMPORARY PROCESSING FILE
PUBLIC GALLERY ASSET
CACHE
SYSTEM ASSET
```

Then migrate each category intentionally.

---

# 9. CRITICAL-06 — Cleanup mismatch

`cleanup-temp` says it deletes:

```text
temp_generations/
```

older than 24 hours.

But `generate-image` stores:

```text
gallery/<uuid>.png
edits/<uuid>.png
```

Therefore the cleanup function does not clean the normal generated outputs.

### Required

Define explicit lifecycle policies:

```text
TEMP
24 hours
      ↓
DELETE

USER SAVED
Google Drive
      ↓
PERSIST

PUBLIC GALLERY
Explicit moderation/publication
      ↓
PERSIST
```

Do not implement automatic deletion until the storage lifecycle is clearly defined.

---

# 10. HIGH — Database integration is present in application code

The repository queries:

```text
admin_users
public_gallery
ai_usage_logs
```

and calls:

```text
invite_admin
```

Therefore the application code is already written as if PostgreSQL/Supabase database integration exists.

However, the repository contains **no database migrations/schema files**.

### Consequence

The following cannot be audited from this ZIP:

- actual table definitions
- RLS policies
- storage policies
- RPC implementation
- indexes
- foreign keys
- triggers
- constraints
- admin bootstrap
- deletion policies

### Required

Export the Supabase schema/migrations into the repository.

Recommended:

```text
supabase/
  migrations/
  functions/
  config.toml
```

Then the database becomes auditable and reproducible.

---

# 11. HIGH — Admin security must be verified server-side

The frontend checks:

```text
admin_users
```

to determine the user's role.

This is useful for UI gating, but **frontend role checks are not a security boundary**.

The actual Supabase RLS policies and RPC security must enforce:

```text
superadmin
admin
moderator
user
```

server-side.

Particularly verify:

```text
invite_admin
public_gallery UPDATE
public_gallery DELETE
ai_usage_logs SELECT
admin_users SELECT
```

No client-side condition should be the only protection.

---

# 12. HIGH — Wildcard OAuth postMessage target

OAuth callback uses:

```js
window.opener.postMessage(..., '*')
```

This should be replaced with a validated origin.

Also validate:

```text
event.origin
event.source
state/PKCE context
```

before accepting an OAuth code.

Do not make OAuth less secure while refactoring.

---

# 13. HIGH — Wildcard CORS

Shared CORS currently contains:

```text
Access-Control-Allow-Origin: *
```

For authenticated/private functions, production CORS should be restricted to the actual AVNI origins.

Example policy concept:

```text
https://avniimagestudio.com
https://www.avniimagestudio.com
```

Development origin can be separately allowed.

---

# 14. HIGH — Image upload validation is insufficient

The generation function accepts:

```text
imageBase64
```

without an obvious server-side:

- byte-size limit
- MIME allowlist
- decoded-size check
- pixel-dimension limit
- malformed-base64 protection

A public image generation API must not trust browser validation.

Required server-side controls:

```text
max request size
max image bytes
allowed MIME types
maximum dimensions
prompt length
request timeout
rate limit
authenticated user
provider quota
```

---

# 15. HIGH — Client-side rate limiting is not security

`src/lib/security.ts` implements an in-memory browser rate limiter.

This is useful for UX but cannot protect a public service because users control their browser.

A real rate limit must exist at:

```text
Edge/API boundary
```

preferably keyed by:

```text
authenticated user ID
IP where appropriate
provider
feature
time window
```

---

# 16. MEDIUM — Bot detection is not a security control

User-agent detection and honeypots are easily bypassed.

Keep them as anti-abuse signals, not as authorization/security mechanisms.

---

# 17. MEDIUM — `sanitizeInput()` is not a complete security boundary

The client sanitizer removes characters/patterns, but server-side validation is still required.

Do not rely on:

```text
.replace(/[<>]/g, '')
```

as a general XSS defense.

Use context-aware escaping and safe rendering.

---

# 18. MEDIUM — AI prompt injection detection is too simplistic

The current patterns detect a small list of phrases.

That can help with UX, but it is not a complete prompt-injection defence.

For agentic functionality, isolate:

```text
system instructions
tool permissions
user content
external content
```

and validate tool/action schemas independently.

---

# 19. MEDIUM — AI routing architecture needs consolidation

The provider system is ambitious and supports:

```text
OpenRouter
OpenAI
Gemini
Hugging Face
Grok
Qwen
ComfyUI/Ollama
```

This is useful but creates significant failure surface.

The project should define:

```text
ONE routing authority
ONE provider contract
ONE timeout policy
ONE retry policy
ONE telemetry policy
ONE secret policy
```

Avoid having separate implementations silently behave differently.

---

# 20. MEDIUM — Ollama text response is treated as image fallback

`tryOllamaProvider()` may call a multimodal Ollama model for an image feature, then comments that the returned text is not an actual image and falls through.

This creates unnecessary network work and misleading provider capability.

Provider capability definitions should prevent an incompatible provider from entering the image chain.

---

# 21. MEDIUM — Startup loading is simulated

`StartupOverlay` advances a 2.8-second progress simulation.

It displays phases such as:

```text
Connecting to Supabase...
Initializing AI Engine...
Loading Gemini Modalities...
Synchronizing Studio Workspace...
```

but the progress is time-based rather than actual readiness.

### UX problem

Users may see "Connecting" even when no connection check is occurring.

### Better

Use real readiness checks:

```text
Auth session ready
Config loaded
Provider configuration loaded
UI ready
```

Then show actual state.

---

# 22. MEDIUM — Browser history is localStorage, not IndexedDB

Current creation history stores image URLs and metadata in:

```text
localStorage
```

This is acceptable for a small cache, but image-heavy applications should use IndexedDB for larger local data.

For AVNI:

```text
localStorage
→ preferences / tiny metadata

IndexedDB
→ local thumbnails / workspace / drafts

Google Drive
→ user-owned permanent creations
```

---

# 23. MEDIUM — Google Drive integration is absent

No Google Drive API integration was found in the supplied v3 repository.

Therefore the earlier desired workflow:

```text
Generate/Edit
      ↓
Save to user's Google Drive
```

has not yet been implemented in this repository.

This should be a dedicated feature rather than mixed into the current provider code.

---

# 24. UI / BRAND AUDIT

The current v3 styling still contains the older purple/rose identity.

Examples include:

```text
--violet
--violet-dark
--rose
hsl(265...)
hsl(310...)
glow-violet
violet-500
purple-500
```

The new AVNI identity should migrate toward:

```text
Deep Navy
Liquid Obsidian
Precision Gold
Cream
Controlled Optical Blue
```

The visual migration should be done through global design tokens first.

Do not individually recolour hundreds of components before establishing the token layer.

---

# 25. Scaffold / Residual Code

`src/App.css` contains default Vite-style remnants:

```text
.logo
.logo:hover
.logo.react:hover
.logo-spin
.card
.read-the-docs
```

These appear unrelated to the actual AVNI UI.

### Action

Confirm they are unused, then remove them.

This is safe only after reference search.

---

# 26. Generic project naming

`package.json` contains:

```text
"name": "vite_react_shadcn_ts"
```

This is not an OnSpace trace.

It is generic scaffold metadata.

Recommended:

```text
"name": "avni-image-studio"
```

Only update package identity after confirming no deployment/tooling depends on the current name.

---

# 27. README inaccuracies

README states:

```text
Tailwind CSS v4
```

but package.json specifies:

```text
tailwindcss ^3.4.17
```

This documentation is inconsistent.

README also describes PostgreSQL/RLS but the repository contains no migration/schema evidence.

Update README after architecture verification, not before.

---

# 28. ONSPACE PROVENANCE AUDIT

## Exact textual OnSpace traces

Static search found:

```text
onspace.ai     → NOT FOUND
onspace.app    → NOT FOUND
onspace        → NOT FOUND
OnSpace AI     → NOT FOUND
OnSpace badge  → NOT FOUND
```

Therefore **there is no confirmed explicit OnSpace branding/provenance string in the supplied source.**

Do not invent an OnSpace trace that is not present.

## Related generic scaffold traces

These are not evidence of OnSpace:

```text
vite_react_shadcn_ts
components.json
shadcn/ui structure
Vite defaults
React + Tailwind
```

These are common ecosystem scaffolding.

## What must still be checked

Because ZIP export does not include the repository's historical `.git` metadata, provenance cannot be completely reconstructed from the ZIP.

Antigravity should inspect Git history:

```bash
git log --all --stat
git log --all -S"onspace"
git log --all -S"onspace.ai"
git log --all -S"onspace.app"
git grep -n -i "onspace"
```

Also inspect:

```text
public/
index.html
README
package.json
package-lock.json
bun.lock
vercel.json
CI files
deployment configuration
```

before declaring the repository provenance-clean.

---

# 29. SAFE ONSPACE REMOVAL PROTOCOL

## Absolute rule

**Do not perform a global find-and-delete replacement.**

Instead:

```text
TRACE
 ↓
CLASSIFY
 ↓
DEPENDENCY CHECK
 ↓
REMOVE ONLY CONFIRMED TRACE
 ↓
TYPECHECK
 ↓
BUILD
 ↓
RUNTIME TEST
 ↓
REGRESSION TEST
```

### Safe-to-remove candidates

Only if confirmed unused:

- platform badge
- platform logo
- platform URL
- platform-specific comments
- platform-specific deployment metadata
- platform-specific environment variables
- platform-specific SDKs

### Do NOT remove automatically

```text
Supabase
React
Vite
Tailwind
shadcn
Radix
Framer Motion
AI providers
auth
routing
storage
```

because they are core application dependencies.

---

# 30. REQUIRED ANTIGRAVITY/GEMINI Q&A

Before modifying the code, Gemini must answer every question.

## A. Architecture

### Q1
What is the actual production request path for image generation?

Expected answer must identify the exact source files.

### Q2
Why are Supabase Edge Functions present if the frontend does not invoke them?

### Q3
Which path is authoritative?

```text
Browser → Provider
```

or

```text
Browser → Supabase Function → Provider
```

### Q4
Which code can be safely deleted after choosing the authoritative path?

### Q5
Where are generated images currently stored?

### Q6
Where should permanent user images be stored after the Google Drive architecture is implemented?

---

# 31. SECURITY Q&A

### Q7
Where can a Gemini API key become visible in the browser?

### Q8
Does `VITE_GEMINI_API_KEY` enter the production bundle?

### Q9
Which provider credentials are persisted by Zustand?

### Q10
Can a normal user access or modify admin functionality solely by manipulating frontend state?

### Q11
Which RLS policies protect every admin-related table?

### Q12
What protects `invite_admin` from unauthorized invocation?

### Q13
Are Edge Functions requiring authenticated JWTs in the deployed Supabase configuration?

### Q14
What prevents anonymous users from abusing image generation?

### Q15
What prevents oversized base64 images from exhausting function memory?

---

# 32. STORAGE Q&A

### Q16
Why does `generate-image` call `getPublicUrl()`?

### Q17
Are generated images supposed to be public?

### Q18
If not, what exact migration changes the storage flow to private temporary processing + Google Drive?

### Q19
What does `cleanup-temp` actually delete?

### Q20
Why does the cleanup target differ from the generation paths?

### Q21
Which assets must remain permanently?

### Q22
Which assets may be automatically deleted?

---

# 33. GOOGLE DRIVE Q&A

### Q23
Is Google Drive currently integrated?

Expected answer for v3:

**No.**

### Q24
What OAuth scope will AVNI request?

### Q25
Why is that scope the minimum necessary permission?

### Q26
Where is the Drive file ID stored?

### Q27
How will AVNI recover a user's saved creation across devices?

### Q28
What happens if Google Drive authorization expires?

### Q29
What happens if a user deletes the AVNI folder from Drive?

---

# 34. UX Q&A

### Q30
Does the startup progress represent real system state or simulated progress?

### Q31
What happens if Supabase is offline?

### Q32
What happens if Gemini returns 429?

### Q33
What happens if the AI provider returns malformed output?

### Q34
What happens if generation takes 90 seconds?

### Q35
Can the user cancel a generation?

### Q36
Can the user retry without duplicating jobs?

### Q37
What happens if the browser is refreshed during generation?

---

# 35. AI PROVIDER Q&A

### Q38
What is the provider priority for each feature?

### Q39
Which providers genuinely support each capability?

### Q40
What is the retry policy?

### Q41
What is the timeout policy?

### Q42
What errors trigger fallback?

### Q43
What errors must immediately stop fallback?

### Q44
How is provider usage recorded?

### Q45
Can one user deliberately exhaust provider quota?

### Q46
How is provider failure communicated to the user?

---

# 36. ONSPACE Q&A

### Q47
Did this repository originate from OnSpace?

### Q48
If yes, show exact evidence from Git history or files.

### Q49
If no explicit trace exists, which remaining files are merely generic Vite/shadcn scaffolding?

### Q50
Are there any platform-specific dependencies, scripts, environment variables or deployment hooks that must be removed?

### Q51
Can each proposed deletion be proven unused?

### Q52
What tests prove the deletion did not alter runtime behavior?

---

# 37. RELEASE Q&A

### Q53
Can a clean install reproduce the application?

### Q54
Does:

```bash
npm run lint
npm run build
npm run preview
```

pass?

### Q55
Do all routes work on Vercel?

```text
/auth
/auth/callback
/
 /gallery
/admin
```

### Q56
Does Google OAuth work on the production domain?

### Q57
Does refresh/deep-link navigation work?

### Q58
Does image generation work after deployment?

### Q59
Does image editing work?

### Q60
Does the public gallery work?

### Q61
Does admin authorization work?

### Q62
Can an ordinary user access admin data through direct API calls?

### Q63
Can a user access another user's private assets?

### Q64
Are there any console errors during the complete happy path?

---

# 38. REQUIRED TEST MATRIX

## Authentication

```text
✓ New Google login
✓ Existing Google login
✓ Logout
✓ Token refresh
✓ Expired session
✓ OAuth cancellation
✓ Popup blocked
✓ Direct callback
✓ Production domain callback
```

## Generation

```text
✓ Valid prompt
✓ Empty prompt
✓ Long prompt
✓ Special characters
✓ 1:1
✓ 16:9
✓ 9:16
✓ 4:3
✓ Provider success
✓ Provider 401
✓ Provider 429
✓ Provider 500
✓ Provider timeout
✓ Network loss
```

## Editing

```text
✓ Valid JPG
✓ PNG
✓ WEBP
✓ Large image
✓ Invalid image
✓ Empty edit prompt
✓ Provider failure
✓ Retry
✓ Cancel
```

## Security

```text
✓ Anonymous function call
✓ Authenticated normal user
✓ Admin
✓ Moderator
✓ Superadmin
✓ Cross-user record access
✓ Cross-user asset access
✓ Direct RPC invocation
✓ Direct Storage access
✓ API abuse
```

---

# 39. CHANGE CONTROL

Gemini must work in phases.

## Phase 0 — Freeze

No feature additions.

## Phase 1 — Baseline

Record:

```text
current commit
build status
lint status
routes
environment variables
Supabase project
provider configuration
```

## Phase 2 — Provenance cleanup

Remove only verified platform traces.

## Phase 3 — Security

Fix:

```text
browser API keys
OAuth postMessage
CORS
image validation
rate limiting
admin enforcement
```

## Phase 4 — Architecture

Choose one AI execution path.

Recommended:

```text
Browser
 ↓
Supabase Edge Function
 ↓
AI provider
```

for managed AVNI credentials.

## Phase 5 — Storage

Implement:

```text
Browser cache
+
private temporary storage where required
+
Google Drive permanent storage
```

## Phase 6 — Design system

Replace old purple/rose tokens with:

```text
Liquid Obsidian
Deep Navy
Precision Gold
Cream
Optical Blue
```

## Phase 7 — QA

Run complete regression matrix.

## Phase 8 — Release Candidate

No new features.

Only:

```text
critical bugs
security
performance
accessibility
release blockers
```

---

# 40. FINAL ACCEPTANCE CRITERIA

AVNI v1.0 must not be declared stable until:

```text
[ ] No confirmed OnSpace traces
[ ] No platform badge
[ ] No platform deployment dependency
[ ] No browser-exposed managed API secret
[ ] Provider routing architecture consolidated
[ ] RLS verified
[ ] Admin RPC verified
[ ] Storage policy verified
[ ] Google Drive workflow verified
[ ] Temporary asset lifecycle verified
[ ] Image upload limits verified
[ ] Rate limiting enforced server-side
[ ] OAuth security verified
[ ] CORS restricted
[ ] Clean install succeeds
[ ] TypeScript succeeds
[ ] ESLint succeeds
[ ] Production build succeeds
[ ] Vercel deep links succeed
[ ] Google OAuth succeeds on production domain
[ ] Generation succeeds
[ ] Editing succeeds
[ ] Gallery succeeds
[ ] Admin succeeds
[ ] Mobile responsive test succeeds
[ ] No critical console errors
[ ] No critical network errors
[ ] Regression suite passes
[ ] Final visual QC passes
```

---

# 41. Non-Negotiable Instruction to Antigravity/Gemini

> **You are modifying a functioning application, not regenerating an application.**
>
> Preserve working behavior first.
>
> Do not rewrite files merely to make them "cleaner."
>
> Do not replace architecture without tracing dependencies.
>
> Do not remove Supabase because it looks unnecessary.
>
> Do not remove Edge Functions until their callers and deployment role are verified.
>
> Do not remove storage until the replacement lifecycle is implemented.
>
> Do not remove authentication code.
>
> Do not change database calls without verifying the live schema.
>
> Do not globally replace branding strings.
>
> Do not perform broad search-and-delete operations.
>
> Every deletion must have:
>
> **Evidence → Dependency check → Test → Regression proof.**
>
> The objective is:
>
> **REMOVE TRACES WITHOUT REMOVING FUNCTIONALITY.**
>
> Then:
>
> **HARDEN → CONSOLIDATE → TEST → QC → RELEASE.**

---

# 42. Auditor's Final Position

The v3 repository is **not a failed project**. It has a substantial functional foundation, but it is currently in an **integration-hardening stage**, not a production-release stage.

The largest problem is not visual polish.

It is architectural duplication:

```text
DIRECT BROWSER AI CALLS
             +
SUPABASE EDGE FUNCTIONS
             +
SUPABASE STORAGE
             +
LOCAL STORAGE
             +
PLANNED GOOGLE DRIVE
```

These need to become one deliberate system.

The most important immediate correction is:

> **Protect provider credentials and establish one authoritative AI execution path before adding more features.**

The second is:

> **Define ownership and lifecycle of every image before changing storage.**

The third is:

> **Perform provenance cleanup surgically; the supplied ZIP currently contains no confirmed explicit OnSpace textual trace, so nothing should be deleted merely because it "looks generated."**

**Audit disposition: HOLD FOR HARDENING — DO NOT PUBLICLY RELEASE v3 AS-IS.**
