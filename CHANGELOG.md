# Changelog

Changes per plugin, newest first. This file starts with `docs` 0.1.0. For `delivery` up to 0.13.0, see
[Upgrading delivery](README.md#upgrading-delivery) in `README.md`: a note for 0.3.0 and for 0.5.0 to 0.13.0.

## docs 0.1.0 (2026-12-15)

- New plugin `docs` with the skill `docs:writing-user-docs`. A small team (product owner, marketing and
  communication specialist, writer, developer) rewrites or creates a README or other user-facing page. Its aim: a
  newcomer understands within 30 seconds what the product does and why they want it, while every fact a reader needs
  stays true and present.
- What is true, what tests and other files pin, and who reads the page are settled before anyone writes: the target
  version (the released one by default), the text tests assert, and every claim in the pitch and the example story.
- Three reviews (truth, message and length, and a cold reader with no context), one fix round in which the lead first
  checks each finding against the old text, and a developer gate: tests seen red on a planted break, the page
  rendered and linted, anchors resolved, no suite failure the baseline did not have.
- A paragraph fix takes a shorter path: the developer lists the pinned text of the touched section, the writer
  changes the paragraph, and the developer's gate checks it.
- Install with `claude plugin install docs@azurestacknerd-skills`.
