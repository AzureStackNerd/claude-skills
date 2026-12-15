# House style for user documentation

Every role reads this file: the product owner and marketing before their briefs, the writer before the first line, and
every reviewer before the review. The lead copies it into the scratch folder at phase 0 and appends the project's own
rules under "Project rules", each with its source.

## Language

- Plain English: the word a reader would use, not the word the code uses.
- Short sentences, one idea each.
- Active voice: say who does what ("the script copies the file", not "the file is copied").
- Concrete examples over abstractions: show one real command, value or result before explaining the general case.
- No "we". Address the reader as "you", or name the actor ("the plugin", "the script").

## Punctuation and markup

- No em-dash. Use a comma, a colon, a full stop or parentheses.
- Every pattern, star (`*`), underscore pattern or backslash (`\`) sits in a code span, so the rendered page shows it
  exactly: outside one, a star turns text italic and a backslash disappears.
- File names, paths, commands, flags, environment variables and settings sit in code spans.
- A command a reader pastes stays exactly as it is: no reflowing, no shortened flags, no changed quotes.

## Content

- No internal codes in user-facing text: no design ids, story or bug numbers, ticket keys or internal project names.
- A claim about what the product does is backed by the product owner's evidence; an unproven claim is left out or
  worded as unchecked ("not checked on Windows").
- One audience per section: a user's section holds no build steps for developers, and an operator's section holds no
  first-run tutorial.

## Project rules

<!-- The lead appends the project's own style rules here at phase 0, each quoted with its source file. -->
