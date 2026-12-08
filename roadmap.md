# Admin build roadmap

- [x] Inspect the master brief, current permissions, and demo data.
- [x] Add only the missing database rules and transactional admin actions, with audit logging.
- [x] Build the Apply form and application status experience.
- [x] Build nine linked admin routes: Applications, Industry seats, Chapters, Members, Partner assignments, Payments, Attendance and engagement, Roles, Standards and reports.
- [x] Add focused pairing and route tests; verify last-administrator protection in the UI and database.
- [x] Verify all nine routes at desktop and 375 px, complete one real action in each as an EPN Administrator, and document results.

## Member industry choices
- [x] Filter and alphabetize industry-only options by the selected add/move chapter.
- [x] Add administrator-only normalized industry creation with open-seat checks before account creation and at assignment.
- [x] Run focused tests and verify the member flow and narrow-screen layout (temporary administrator: add, move, reuse, occupied-seat rejection; 375 px; 29 tests).

## CSV member import
- [x] Add browser CSV parsing, template, preview validation, and a 500-row limit.
- [x] Import each eligible row through existing member creation with optional profile fields and error downloads.
- [x] Test permissions and validation rules (61 tests); verify real imports as a temporary administrator, seat-race failure isolation, saved optional fields, downloads, and 375 px preview/results; remove temporary test members and industry.
