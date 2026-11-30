# Project settings

## Read at the verify step

- **Verification:** For changes to the desktop first-use flow, run `verify-study-cards` once after the checks pass on the final commit, before merge.
- **Verifier:** Use a fresh agent session given the commit SHA and acceptance criteria. For [#44](https://github.com/verf1x/obsidian-study-cards/issues/44), also record the outcome of a first-time learner's walkthrough without UI instructions.
- **Verification report:** Keep `report.md` and its evidence together in a dedicated run directory outside the repository. Record the revision, platform and Obsidian version.

## Read by `pr`

- **Evidence:** Include the verification verdict and a result per criterion in the PR. Link to any evidence available to the reviewer and say which checks are pending or blocked.
