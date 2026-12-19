# File formats

## spec.md
```markdown
# <Feature title>
Status: Draft
## User stories
- As a <user>, I want <goal>, so that <reason>.
## Rules
- R1 <one behaviour>.
## Messages
| Id | Text (word for word) | Used by |
## Screens
### <Screen> – route `/x`
## Demo data
| Id | Field … | (fixed ids, absolute dates, fictional names)
## Non-functional requirements
- Accessibility: …  - Privacy: …  - Performance: …  - Resilience: …  - Localisation: …  - Operations: …
## Out of scope
## Open questions
- Q1 … Default: …
```

## tasks.md
```markdown
# Tasks – <feature>
## C1 <title>
Status: Not started
Rules: R1, R2
Tasks:
- [ ] Test: R1 …
- [ ] Code: …
Files: src/…
Done when: pnpm verify green; …
Demo (30 s): open http://localhost:3100/<route> → …

## C<n> Finish
Status: Not started
Tasks:
- [ ] pnpm verify and pnpm build green
- [ ] Independent review; fix blocking and should-fix
- [ ] Feature page docs/features/<feature>.md
```
