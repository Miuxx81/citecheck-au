# Test fixtures

Based on content from the Federal Register of Legislation (https://www.legislation.gov.au),
© Commonwealth of Australia, CC BY 4.0. They are for tests only. Do not cite them.

- `constitution.C2013Q00005.epub`: the Register's own EPUB, unchanged. Obtained through
  https://github.com/exploded/rulebook.
- `privacy-act-1988.excerpt.html` (compilation 104, C2026C00227) and
  `competition-and-consumer-act-2010.excerpt.html`: selected provisions. The text comes from
  https://github.com/LawCodex/au, which converted the Register's EPUBs to Markdown on
  11 October 2026. The markup was rebuilt to match the Register's live files as seen on
  1 January 2027, so these two are not original Register files. The stand-in Register in
  `fake_register.mjs` serves them under the ids of the later compilations.
