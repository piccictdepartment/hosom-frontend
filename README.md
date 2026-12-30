# HOSOM frontend

Next.js frontend for the Hope School of Ministry E-Learning and Academic Management System. The public site and role-specific workspaces follow the merged HOSOM UI prototype.

## Run with the backend

1. Start the Express backend on `http://localhost:4000` (see the backend README and Postman testing guide).
2. Copy `.env.example` to `.env.local` and set `NEXT_PUBLIC_API_URL=http://localhost:4000`.
3. Install dependencies with `npm ci`.
4. Start Next.js with `npm run dev` and open the local URL shown by Next.js.
5. For camera sittings on another device, keep the HTTP servers running, start `npm run https`, and open `https://<LAN-IP>:3443`. Camera access needs that secure page.
6. Use **Portal login** with an account created in the backend database. Login, current-user hydration, logout and account security/session screens call the backend API.

### Test from another device on the LAN

Run the frontend with `npm run dev:lan`, then open `http://<computer-LAN-IP>:3000` on the other device. Keep the backend listening on `0.0.0.0:4000`, set `NEXT_PUBLIC_API_URL` to `http://<computer-LAN-IP>:4000`, set `HOSOM_LAN_HOSTS` to that same IP, and restart the frontend after changing either value.

For webcam or screen-sharing tests, run `npm run https` and open `https://<computer-LAN-IP>:3443` instead. The HTTPS gateway proxies both the frontend and `/api` through one origin. The testing device must accept the local development certificate before signing in.
7. Run the frontend tests with `npm test`.

## Demo workspaces and integration status

Credential-free demo access remains available for reviewing the interface. Those demo workspaces use illustrative records and in-memory React state. They are not authenticated server sessions and do not persist records to MySQL. The authenticated admissions workspaces connect applications, selection batches, approvals, final admission processing and enrolment to the backend API. Other portal screens for student registration, programme/course administration, materials, assignments, finance, results, announcements and reports still need to be connected domain-by-domain. Do not use demo mode for real institutional records or treat demo role routes as access control.

## Interface structure

- `app/` contains public pages and role/section App Router routes.
- `components/` contains the public UI, role dashboards, learning pages, management pages and account pages.
- `lib/api.ts` contains the shared backend API client, role mapping and response/error handling.
- `lib/demo-data.ts` and `lib/workflows.ts` provide illustrative data and demo workflow state.
- `public/demo/` contains sample course documents and media from the UI prototype.

## Backend contract

The Express backend is separate. Its Phase 1 API and SRS mapping are documented in the backend project's `docs/api-requirements-mapping.md`. The API base URL is read from `NEXT_PUBLIC_API_URL` and defaults to `http://localhost:4000` for local development. Configure the backend's `CORS_ORIGINS` to include the exact frontend origin.
