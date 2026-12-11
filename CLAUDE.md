# Night explorer

Team workflow (always follow this order):

1. **planner** -> writes `docs/PLAN.md` (goal, use cases, scenarios, tech stack, acceptance criteria, tasks).
2. **developer** -> implements one task from the plan, logs it in `docs/DEV_LOG.md`.
3. **reviewer** -> reviews the code against the plan, writes `docs/REVIEW.md`. CHANGES REQUESTED -> back to developer.
4. **tester** -> after APPROVED, runs smoke + functional tests, writes `docs/TEST_REPORT.md`. Failures -> back to developer.

Nothing is "done" until it is reviewed and tested.
