# Jane Doe — Original Painting Gallery

A production-oriented portfolio and artwork-management application for an
independent artist.

The public site displays published paintings, while a protected artist
interface supports drafting, publishing, hiding, and updating artwork.
The application prioritizes secure media access, straightforward artist
workflows, and accurate public presentation.

## Technology

- Next.js 16.3 App Router
- React 19
- TypeScript
- Tailwind CSS 4
- Supabase Auth and PostgreSQL
- Private Supabase Storage
- Sharp image processing
- Vercel deployment
- Vitest and Supabase SQL tests

## Current scope

This milestone includes:

- Public gallery and artwork-detail pages
- Responsive portrait and landscape presentation
- Artist authentication
- Draft, published, and hidden artwork states
- Available and sold artwork states
- Painting creation and editing
- Secure image upload and processing
- PostgreSQL row-level security
- Private Storage authorization
- Unit and database-policy tests

Payments, customer accounts, and inquiry collection are intentionally outside
this milestone.

## Local development

### Requirements

- Node.js 22.18 or newer
- An existing Supabase project
- Supabase project-owner access

### Setup

1. Install dependencies:

   ```bash
   npm ci