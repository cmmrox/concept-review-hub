# Business Solution Document: Prototype Concept Review Platform

Prepared on: 2026-07-05  
Working title: Concept Review Hub  
Recommended first build: Web application with Next.js, PostgreSQL, object storage, and OpenAI-powered ingestion

## 1. Executive Summary

The required application is a collaborative prototype review platform for HTML-based concept folders. Each concept is a folder containing static HTML pages, CSS, JavaScript, images, and prototype assets. Users should register or log in, see all available concepts, open one concept, navigate its prototype pages, select UI elements or views, add comments, upload supporting images, see other users' feedback, share a restricted concept link with external viewers, and export all feedback as JSON for use in tools such as Claude Design.

The main business problem is that prototype feedback is currently scattered across files, screenshots, chat messages, and manual notes. The proposed platform centralizes prototype access, visual review, threaded feedback, image attachments, share links, and AI-assisted concept ingestion.

The key differentiator is not only visual commenting. Existing tools such as Figma, Pastel, MarkUp.io, BugHerd, Userback, and Usersnap already support pinned comments, annotation, guest review, and screenshots. This solution is more specialized: it can ingest raw ZIP uploads of HTML prototype folders, detect whether each concept has a working navigation entry point, generate a review index when needed, and export structured feedback for downstream AI redesign workflows.

## 2. Requirement Interpretation

Your requirement can be interpreted as follows:

- A root application opens first, not any individual concept file.
- A user must be able to register and log in before viewing the full concept dashboard.
- After login, the first page shows all concept folders as reviewable concepts.
- Clicking a concept opens the concept's main HTML page, normally `index.html`.
- From the concept's main page, the reviewer can navigate all internal prototype pages.
- If a concept folder does not contain a single HTML entry page that links the other pages, the system must create one.
- Multiple users can review the same concept and add comments.
- Reviewers can select a page, UI element, component, or screen area and attach feedback.
- Reviewers can upload images to explain their suggested changes.
- Users can see other users' comments on the same page or UI element.
- A concept-specific share link can be sent to external viewers.
- Shared-link users do not need to log in and can only access that one concept.
- Feedback and uploaded image URLs can be exported as JSON for AI-assisted redesign work.
- Uploaded ZIP files should be unzipped, analyzed, and added as new concepts.
- AI should inspect uploaded concepts and help create a navigation index when missing.
- PostgreSQL should be used for persistent relational data.
- OpenAI should be used for AI assistance, with a practical path for Codex or OpenAI SDK usage.

## 3. Business Goals

The platform should help teams:

- Review many prototype concepts in one place.
- Reduce feedback lost in screenshots, email, and chat.
- Keep comments attached to the exact page, element, viewport, or visual area.
- Enable non-technical reviewers to provide clear feedback.
- Give designers and developers a structured feedback export.
- Support private internal review and simple external concept sharing.
- Turn messy static prototype folders into reviewable experiences with minimal manual setup.

## 4. Market And Comparable Product Research

### Figma

Figma supports comments on design files and prototypes. Figma's help documentation says comments are used to give and receive feedback, and users with view access can add and view comments. Figma also supports file and prototype sharing by link or invitation. This validates the need for comments inside prototype review flows, but Figma is strongest when the prototype already lives inside Figma. It is not designed specifically for uploaded folders of raw HTML prototype files.

Sources:  
- https://help.figma.com/hc/en-us/articles/360039824594-Comment-on-prototypes  
- https://help.figma.com/hc/en-us/articles/360040531773-Share-files-and-prototypes

### MarkUp.io

MarkUp.io positions itself as a digital content feedback tool where users upload content, drop comments, and share for review. It supports websites, images, PDFs, and videos. This is close to the desired visual feedback workflow, especially for comments on web pages and shareable review links.

Source: https://www.markup.io/

### BugHerd

BugHerd focuses on website feedback and annotation. Its product pages emphasize point-click-comment feedback, pinned comments on webpages, screenshots, and attachments. This validates the value of simple visual website feedback for clients and non-technical stakeholders.

Sources:  
- https://bugherd.com/use-case/website-feedback-tool  
- https://bugherd.com/website-annotation-tool

### Pastel

Pastel is a website annotation tool for collecting visual feedback on live websites. Its public product messaging highlights share links, no-login guest access, multiple users, real-time updates, comments, private team comments, and responsiveness testing. This is especially relevant to the guest-share requirement.

Source: https://usepastel.com/

### Userback

Userback focuses on feedback widgets, annotated screenshots, video recordings, bug reports, and feature feedback workflows. It is strong for product feedback loops and feedback capture, but the proposed application needs deeper static concept-folder management and AI-assisted indexing.

Sources:  
- https://userback.io/  
- https://userback.io/feature/screen-annotation/

### Usersnap

Usersnap focuses on visual bug reporting with screenshots, annotations, screen recordings, file attachments, browser/device metadata, custom data, and console logs. This validates the value of automatically capturing technical context with comments, especially for development teams.

Sources:  
- https://usersnap.com/bug-reporting  
- https://help.usersnap.com/docs/copy-of-usersnap-for-dev-teams

### Market Gap

The similar tools prove that visual feedback, pinned comments, guest links, and screenshots are mature expectations. The opportunity for this platform is a more specialized workflow:

- Upload raw ZIP concept folders.
- Detect HTML pages and internal navigation.
- Create a missing concept index automatically.
- Show all concepts in one private dashboard.
- Review concept pages without moving them into Figma or another design tool.
- Store element-level feedback and uploaded images.
- Export a Claude-ready JSON package for redesign planning.

## 5. Proposed Solution

Build a web platform called Concept Review Hub.

The application has five major areas:

1. Authentication and workspace dashboard.
2. Concept library and ZIP upload.
3. AI-assisted concept ingestion and navigation generation.
4. Prototype viewer with visual annotation and comments.
5. Share-link access and structured JSON export.

## 6. Recommended Technology Stack

### Frontend

- Next.js with React and TypeScript.
- Tailwind CSS for styling.
- shadcn/ui or a similar component library for stable admin UI components.
- iframe-based prototype viewer with a custom annotation overlay.
- WebSocket or realtime updates for live comments.

### Backend

- Next.js API routes or a separate Node.js API service.
- PostgreSQL for core relational data.
- Prisma or Drizzle ORM.
- Redis plus BullMQ for background ZIP ingestion jobs.
- Object storage such as AWS S3, Cloudflare R2, Supabase Storage, or MinIO for uploaded concept assets, screenshots, attachments, and exports.
- Playwright for page screenshots, thumbnail generation, and link validation.
- Cheerio or parse5 for deterministic HTML parsing.
- OpenAI SDK for AI-assisted manifest analysis and index-generation planning.

### Database

Use PostgreSQL. It fits the requirement well because the application needs relational access control, users, concepts, pages, comments, attachments, share links, audit events, and export records.

### Deployment

Recommended production deployment:

- Application: Vercel, Render, Fly.io, Railway, or AWS ECS.
- Database: Neon, Supabase Postgres, AWS RDS, or managed PostgreSQL.
- Object storage: S3 or R2.
- Background worker: separate Node.js worker process.
- Realtime: Supabase Realtime, Pusher, Ably, or a WebSocket service.

## 7. Core User Roles

### Owner/Admin

- Registers and logs in.
- Uploads concept ZIP files.
- Manages concepts.
- Invites users.
- Creates share links.
- Exports feedback JSON.
- Deletes or archives concepts.

### Reviewer

- Logs in.
- Views concepts available to them.
- Opens concept pages.
- Adds page, element, or area comments.
- Uploads reference images.
- Replies to comments.
- Marks feedback as open, resolved, or needs discussion if permission allows.

### Guest Viewer

- Uses a share link.
- Does not need to log in.
- Can access only one concept.
- Can navigate that concept.
- Default permission should be view-only.
- Optional permission can allow guest comments with a required guest name.

## 8. Key Functional Requirements

### Authentication

- Register with name, email, and password.
- Log in and log out.
- Passwords must be hashed with bcrypt or Argon2.
- Add password reset in a later phase.
- Support role-based access control.

### Concept Dashboard

- Show all concepts as cards or a table.
- Include concept title, thumbnail, upload date, status, number of pages, number of comments, and last activity.
- Support search and filters.
- Show ingestion status: processing, ready, failed, needs review.

### ZIP Upload And Concept Creation

- Upload a ZIP file.
- Validate file size, allowed file extensions, and total extracted size.
- Prevent ZIP Slip path traversal.
- Extract files into concept-specific storage.
- Detect HTML files, assets, scripts, stylesheets, images, and links.
- Generate a concept manifest.
- Create page records for each HTML file.
- Generate thumbnails for main pages.

### AI-Assisted Index Detection

The ingestion system should first use deterministic parsing:

- Look for `index.html`, `home.html`, `main.html`, or common landing files.
- Parse anchor tags from all HTML pages.
- Build a link graph of internal pages.
- Check if the landing page reaches most or all HTML pages.
- Detect orphan pages and broken links.

If no suitable index exists, or if the detected index does not connect the pages, AI should produce a structured navigation plan. The app should then generate `review-index.html` using a safe template.

The AI should not directly execute arbitrary code or freely rewrite uploaded assets. It should analyze metadata and snippets, return structured JSON, and let the server generate the final navigation file.

### Prototype Viewer

- Open the selected concept inside a controlled viewer.
- Display the concept in an iframe or sandboxed preview route.
- Add a toolbar for comment mode, page navigation, viewport selection, and share/export actions.
- Keep the prototype usable while annotation mode is off.
- Allow reviewers to navigate internal links normally.
- Track current page path, hash, query string, and viewport size.

### UI Element And View Comments

Support three target types:

- Page-level comment: applies to the whole page.
- Element-level comment: attached to a DOM element using a selector path.
- Area-level comment: attached to x/y coordinates and viewport dimensions.

Recommended target data:

- concept id
- page id
- page path
- DOM selector if available
- text snippet or element metadata if available
- x/y position
- viewport width and height
- scroll position
- screenshot URL or thumbnail URL
- comment body
- uploaded image URLs
- author
- created date
- status

### Image Uploads

- Users can attach images to a comment.
- Store images in object storage.
- Save image URL, filename, MIME type, dimensions, and size.
- Generate thumbnails.
- Virus scan in production if possible.
- Restrict allowed file types.

### Collaboration

- Show comments from all users.
- Support threaded replies.
- Show comment status: open, in progress, resolved, rejected, archived.
- Allow mentions in a later phase.
- Add real-time updates in a later phase, or poll for MVP.

### Share Links

- Create a share link per concept.
- Link token must be random, long, and unguessable.
- Share link should expose only that concept.
- External users should not see the main dashboard.
- Optional settings:
  - view-only or comment-enabled
  - expiration date
  - password protection
  - revoke link
  - hide internal comments

### JSON Export

Export one concept or all concepts as JSON. The export should include:

- concepts
- pages
- comments
- replies
- comment targets
- uploaded image URLs
- page screenshot URLs
- generated index information
- AI ingestion warnings
- reviewer metadata
- export timestamp

The export should be "Claude-ready", meaning it should include a clear summary and instructions field so the JSON can be pasted or uploaded into a design-improvement workflow.

Example export shape:

```json
{
  "schemaVersion": "1.0",
  "exportedAt": "2026-07-05T00:00:00Z",
  "workspace": {
    "name": "Prototype Review Workspace"
  },
  "instructionsForClaude": "Use the comments, page screenshots, and attachment URLs to recommend design improvements for each concept.",
  "concepts": [
    {
      "id": "concept_123",
      "title": "Mobile Banking Prototype",
      "entryPage": "review-index.html",
      "pages": [
        {
          "id": "page_1",
          "path": "index.html",
          "title": "Home",
          "screenshotUrl": "https://storage.example.com/screens/page_1.png"
        }
      ],
      "comments": [
        {
          "id": "comment_1",
          "pagePath": "index.html",
          "targetType": "element",
          "selector": "main section:nth-of-type(2) button.primary",
          "position": {
            "x": 420,
            "y": 612,
            "viewportWidth": 1440,
            "viewportHeight": 900
          },
          "body": "Primary button needs stronger contrast.",
          "author": "Reviewer Name",
          "status": "open",
          "attachments": [
            {
              "url": "https://storage.example.com/comments/reference.png",
              "type": "image/png"
            }
          ]
        }
      ]
    }
  ]
}
```

## 9. AI Design

### Best AI Approach

For the application backend, use the OpenAI API through the official SDK, not a personal desktop Codex login. The official OpenAI API documentation states that API apps should create and export an API key and that SDKs read the key from the `OPENAI_API_KEY` environment variable. The Responses API is recommended for reasoning, tool use, structured outputs, and future-facing agentic workflows.

Sources:  
- https://developers.openai.com/api/docs/libraries  
- https://developers.openai.com/api/docs/guides/migrate-to-responses#responses-benefits  
- https://developers.openai.com/api/docs/guides/structured-outputs

### Codex Account Clarification

Codex supports ChatGPT sign-in and API-key sign-in for Codex app, CLI, and IDE workflows. Official Codex documentation also says API keys are recommended for programmatic Codex CLI workflows and that general OpenAI API calls should continue to use Platform API keys. Therefore:

- Use your Codex account while developing and maintaining the project.
- Use OpenAI Platform API keys for the production application's AI ingestion.
- Use Codex SDK only for trusted internal workflows where the server needs a coding agent to edit files or run engineering tasks.
- Do not expose Codex execution to public users or untrusted uploaded code.

Sources:  
- https://developers.openai.com/codex/auth  
- https://developers.openai.com/codex/sdk

### Recommended Model

OpenAI's current model guidance lists `gpt-5.5` as the latest model and recommends the Responses API for reasoning, tool-calling, or multi-turn use cases. For this application:

- Use `gpt-5.5` for complex ingestion analysis and generated navigation planning.
- Use a lower-cost model only after evaluating quality on real concept ZIPs.
- Use Structured Outputs with JSON Schema so the AI returns predictable data.

Source: https://developers.openai.com/api/docs/guides/latest-model.md

### AI Ingestion Prompt Contract

The AI should receive:

- concept folder name
- file tree
- list of HTML files
- titles extracted from HTML
- anchor/link graph
- broken links
- orphan HTML pages
- selected safe snippets from HTML, not entire huge files
- current detected index candidate

The AI should return:

- recommended concept title
- recommended entry file
- whether an index is missing
- ordered navigation groups
- page labels
- page descriptions
- warnings
- generated index plan

The server then creates the index page using a safe template.

### Why Structured Outputs Matter

Structured Outputs make the model return data that follows a JSON Schema. This is important because the ingestion worker needs reliable fields such as `entryFile`, `navigationGroups`, `pages`, and `warnings`. The application should still validate AI output before writing files.

## 10. Architecture

```mermaid
flowchart LR
  U["Registered user"] --> APP["Next.js web app"]
  G["Guest share link"] --> SHARE["Share route"]
  APP --> AUTH["Auth service"]
  APP --> API["Application API"]
  SHARE --> API
  API --> PG["PostgreSQL"]
  API --> OBJ["Object storage"]
  API --> Q["Job queue"]
  Q --> WORKER["Ingestion worker"]
  WORKER --> PARSER["HTML parser and link graph"]
  WORKER --> PW["Playwright screenshots"]
  WORKER --> OAI["OpenAI Responses API"]
  WORKER --> OBJ
  WORKER --> PG
  APP --> VIEWER["Prototype viewer iframe plus annotation overlay"]
  VIEWER --> API
```

## 11. Data Model

Core PostgreSQL tables:

| Table | Purpose |
|---|---|
| users | Registered accounts |
| workspaces | Optional grouping for teams or organizations |
| workspace_members | User roles per workspace |
| concepts | One uploaded prototype concept folder |
| concept_files | Extracted files and metadata |
| concept_pages | HTML pages found inside a concept |
| concept_links | Internal links between pages |
| comments | Page, element, or area feedback |
| comment_replies | Threaded comment discussions |
| comment_attachments | Uploaded images and files |
| share_links | Concept-specific public access tokens |
| ai_ingestion_runs | AI analysis output, warnings, and model metadata |
| exports | Generated JSON export records |
| audit_events | Security and operational activity |

Important indexes:

- `concepts.workspace_id`
- `concept_pages.concept_id`
- `comments.concept_id`
- `comments.page_id`
- `comments.status`
- `share_links.token_hash`
- `ai_ingestion_runs.concept_id`

## 12. Security Requirements

Uploaded prototype ZIP files are untrusted content. The platform must handle them carefully.

Required protections:

- Validate ZIP file size, extracted size, and file count.
- Block path traversal during unzip.
- Serve uploaded prototypes from a sandboxed static route or separate subdomain.
- Use iframe sandboxing and a strong Content Security Policy.
- Do not run uploaded server-side code.
- Restrict or disable dangerous file types such as PHP, executable files, shell scripts, and unknown binaries.
- Sanitize comment text before rendering.
- Store passwords with a strong hash.
- Hash share-link tokens in the database.
- Use signed URLs for private attachments where possible.
- Add rate limiting for auth, uploads, comments, and share links.
- Add audit logs for uploads, deletes, exports, and share-link creation.

## 13. Non-Functional Requirements

### Performance

- Dashboard should load within 2 seconds for normal use.
- Prototype pages should stream as static assets.
- Large ZIP ingestion should run asynchronously in the background.
- Generate thumbnails after upload, not during dashboard load.

### Reliability

- Failed ingestion jobs should be retryable.
- Original ZIP should be stored for recovery if allowed by policy.
- Database backups should run daily.
- Object storage should use lifecycle policies and backups for important workspaces.

### Scalability

- Start with one app server, one Postgres database, one worker, and object storage.
- Scale workers horizontally when ZIP upload volume grows.
- Move static concept assets to CDN for larger teams.

### Usability

- Reviewers should not need to understand the file structure.
- Comment mode must be obvious and easy to turn off.
- Shared links must open directly to the concept.
- Export must be one-click for admins.

## 14. MVP Scope

The first version should include:

- Register/login.
- Dashboard with concept list.
- ZIP upload.
- Deterministic HTML scan.
- AI-generated `review-index.html` when needed.
- Concept viewer.
- Page-level and area-level comments.
- Image attachments.
- Basic comment list and replies.
- Concept-specific share link, view-only.
- JSON export for one concept.

Element-level DOM selector comments can be added in MVP if time allows, but area-level annotations are safer and simpler for the first release.

## 15. Phase Roadmap

### Phase 1: Foundation

- Build auth.
- Set up PostgreSQL schema.
- Build concept dashboard.
- Implement ZIP upload and extraction.
- Serve concept files safely.
- Add basic viewer.

### Phase 2: Review Workflow

- Add annotation overlay.
- Add page and area comments.
- Add image uploads.
- Add comment threads and statuses.
- Add concept thumbnails.

### Phase 3: AI Ingestion

- Build link graph scanner.
- Detect missing or weak index pages.
- Integrate OpenAI Responses API.
- Generate structured index plan.
- Create `review-index.html` from template.
- Store AI warnings and ingestion report.

### Phase 4: Sharing And Export

- Add concept share links.
- Add guest view.
- Add optional guest comments.
- Add JSON export.
- Add Claude-ready summary fields.

### Phase 5: Advanced Collaboration

- Real-time comments.
- Mentions and notifications.
- DOM selector targeting.
- Comment filtering by page, user, and status.
- Versioning for updated concept ZIPs.
- Compare comments across concept versions.

## 16. Risks And Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Uploaded HTML contains unsafe code | Security exposure | Serve in sandboxed iframe, separate static domain, CSP, no server execution |
| AI creates wrong navigation | Broken review experience | Use deterministic parser first, validate AI output, keep manual override |
| Comments drift when page layout changes | Feedback target becomes inaccurate | Store selector plus x/y plus screenshot context |
| Large ZIP files slow the app | Poor user experience | Use background jobs and progress status |
| Guest links expose private concepts | Data leakage | Per-concept tokens, expiry, revocation, token hashing |
| Exported image URLs expire too soon | Claude cannot access images | Use configurable public export links or long-lived signed URLs for export packages |
| Prototype assets use absolute paths | Broken pages | Ingestion should rewrite or proxy paths where safe and report warnings |

## 17. Success Metrics

Track:

- Number of concepts uploaded.
- Percentage of concepts successfully ingested.
- Number of comments per concept.
- Number of comments with image attachments.
- Review completion time.
- Number of share links created.
- Number of exported JSON packages.
- Percentage of comments resolved.
- AI index generation success rate.

## 18. Recommended Product Decisions

- Use PostgreSQL as the primary database.
- Use object storage for prototype files, comment images, thumbnails, and exports.
- Use deterministic parsing before AI.
- Use AI to generate a navigation plan, not to freely rewrite uploaded projects.
- Use OpenAI API keys for backend AI.
- Keep Codex as a development and trusted internal automation tool.
- Make guest links view-only by default.
- Store both selector and coordinate data for comments.
- Export concept feedback in a stable, versioned JSON schema.

## 19. Open Questions Before Implementation

- Should guest users be allowed to comment, or only view?
- Should comments be visible to all reviewers by default?
- Should each concept have versions when a new ZIP is uploaded?
- What maximum ZIP size should be allowed?
- Should exported image URLs be public, signed, or packaged separately?
- Should concepts be grouped by project/client/workspace?
- Should the app support only static HTML, or also React/Vite/Next builds that need a dev server?

## 20. Final Recommendation

Build a custom application rather than trying to force this workflow into a general annotation product. Existing tools prove that the feedback pattern is valuable, but your requirement is more specific: a private concept library for raw HTML prototype folders with AI-assisted navigation creation and JSON export for AI redesign workflows.

The best implementation path is:

1. Build a secure web app with Next.js, PostgreSQL, object storage, and background workers.
2. Use iframe-based prototype viewing with a visual annotation overlay.
3. Store comments by page, element/selector, coordinates, viewport, author, and attachments.
4. Use OpenAI Responses API with Structured Outputs for AI ingestion.
5. Use Codex for development and optional trusted internal automation, not as the public app's authentication mechanism.
6. Ship a focused MVP first, then add real-time collaboration, DOM-level targeting, versioning, and advanced export formats.

