# F-02 Notebooks, membership, invites

Status: implemented and tested, including isolation tests (`backend/tests/core.test.ts`).

Endpoints: `POST/GET /notebooks`, `GET/PATCH/DELETE /notebooks/:id`, `GET/POST /notebooks/:id/members`, `PATCH/DELETE /notebooks/:id/members/:userId`, `POST /notebooks/:id/invites`, `POST /invites/:token/accept`.

Business rules
- BR-01 The creator becomes `owner`. Roles: `owner` (everything), `editor` (add sources, ask, take quizzes), `viewer` (read, ask, take quizzes).
- BR-02 Private notebooks and member-only operations return `404 NOT_FOUND` to non-members. Signed-in users can read public workspace details and shared sources. The owner can also permit every signed-in user to contribute with the existing editor rules for sources. Public access does not create a membership. `GET /notebooks` continues to list memberships.
- BR-03 An invite link carries a role (editor or viewer), expires (1 to 30 days, default 7) and has a use limit (default 20).
- BR-04 The owner can add a member by email, change roles, and remove others. The owner cannot be demoted or removed; a member can leave.
- BR-05 Only the owner can change settings, delete the notebook, create invites, or assign work.
- BR-06 Quotas: 20 notebooks owned per user, 50 members per notebook (also enforced when accepting an invite or approving a join request).
- BR-07 The owner can list and revoke invites (`GET`, `DELETE /notebooks/:id/invites`).
- BR-08 Public read-only workspaces accept one pending editor request per account. A rejection preserves reading access and permits a new request 24 hours after the decision. Approval creates or upgrades an editor membership. Changing the sharing policy closes pending requests. Request and decision notifications are written with the corresponding state change.
- BR-09 Discover lists public workspaces. With `page=1`, it returns up to 50 items and a cursor for the next page, using the same text and category filters.
