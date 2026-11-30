// Guards the gate-1 rules of delivery 0.11.0, each in the text its role reads at the moment it applies: the Developer
// runs only what a scenario row names and reports what the code does today per row, the Architect writes a line per
// cell of each dimension set, the Developer names the carrier of a row that tells or keeps something, and the product
// owner re-reads every AC, row and proving-test name after each answer of the stakeholder. Traced on one product, 62
// changes came back after a GO; each rule sits where its kind of change would have shown before it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const SKILL = join(import.meta.dirname, "..", "plugins", "delivery", "skills", "delivering-a-story");
const read = (file) => readFileSync(join(SKILL, file), "utf8").replace(/\r\n/g, "\n");

/** The `## ` section whose heading starts with `heading`, whitespace runs read as one space (the prose wraps). */
function section(text, heading) {
  const start = text.indexOf(`\n## ${heading}`);
  assert.notEqual(start, -1, `no section "## ${heading}"`);
  const next = text.indexOf("\n## ", start + 4);
  return text.slice(start, next === -1 ? undefined : next).replace(/\s+/g, " ");
}

const RULES = [
  { name: "a gate-1 or gate-2 pane runs only what a scenario row names", file: "briefs.md", heading: "The brief files", words: ["a run is named by a scenario row, or it is not made", "Never the whole suite", "never a test file no grep named", "Notes for gate 2", "Never a paid or live call", "A run writes only under the scratch path"] },
  { name: "the Developer lists its runs before the first one, each derived from a row", file: "briefs.md", heading: "1b.", words: ["The run list comes before the first run", "derived from its row, never chosen", "Run each line once, and nothing else", "never the whole suite", "`as today`", "`changes: <what the code gives today instead>; <the rows>`", "`new; <the rows>`", "`live: <what the main session ran>; today: <what it gave>; <the rows>`", "`dragged: <test file> \"<row>\" passes today`", "`no row asserts it (grep \"<pattern>\": 0 hits)`", "`not run: <why>`"] },
  { name: "the Developer says where a row is wrong about today, before the GO", file: "briefs.md", heading: "1b.", words: ["Say where a row is wrong about today", "a point before the GO"] },
  { name: "the Developer names the carrier of a row that tells or keeps something", file: "briefs.md", heading: "1b.", words: ["Name the carrier of every row", "`nothing to carry`", "`none today`", "no carrier today"] },
  { name: "a changed row drags its existing rows too, and no pane makes a paid or live run or writes outside scratch", file: "briefs.md", heading: "1b.", words: ["every row whose behaviour the story changes or adds", "A run that would be paid or live is never yours", "A run writes only under the scratch path", "known before the first run"] },
  { name: "the Developer checks from the code that two sets never meet", file: "briefs.md", heading: "1b.", words: ["one function reads together"] },
  { name: "the Architect fills the cells and copies each Today cell as sent", file: "briefs.md", heading: "1a.", words: ["Then fill the cells", "`Cell:` line", "`Enumerator: <test file> \"<row>\"`", "copied as sent", "`not run: <why>`", "no carrier today", "until a point names its id"] },
  { name: "the product owner re-reads after every answer of the stakeholder, at any gate", file: "briefs.md", heading: "3.", words: ["After every answer of the stakeholder", "at this gate and at every later one", "every cell of both tables", "every proving-test name", "`Enumerator:` line", "`Re-read:"] },
  { name: "the product owner runs each live line once at gate 1 and its result goes into the cell", file: "briefs.md", heading: "3.", words: ["is yours to run, once, at gate 1", "before the GO, inside the list's bound", "A live cell without its result fails the checker", "This is not the live smoke"] },
  { name: "gate 2 starts from what gate 1 ran", file: "briefs.md", heading: "2b.", words: ["Start from the \"Today\" cell of each row"] },
  { name: "the Scrum Master stops a run no row names", file: "briefs.md", heading: "6.", words: ["a run no scenario row names"] },
  { name: "the skill states the three declared fields of gate 1", file: "SKILL.md", heading: "The gates", words: ["Each row says what the code does today", "Every cell of a set names its rows", "names the record or field that carries it today", "`Enumerator: <test file> \"<row>\"`", "the story's time box does not exist yet", "live: <what the main session ran>; today: <what it gave>; <the rows>", "once on today's code at gate 1, before the GO"] },
  { name: "the re-read belongs to every change of an AC, at any gate", file: "SKILL.md", heading: "The team and who decides", words: ["`Re-read:`"] },
  { name: "the red flags name a run no row asks for and an answer without its re-read", file: "SKILL.md", heading: "Red flags", words: ["runs the whole suite", "without `Re-read:`"] },
];

for (const { name, file, heading, words } of RULES) {
  test(`${file} ${heading}: ${name}`, () => {
    const text = section(read(file), heading);
    for (const word of words) assert.ok(text.includes(word), `"${word}" is missing from ${file} "## ${heading}"`);
  });
}

test("the template carries the Today column and shows a Cell line", () => {
  const text = read("refinement-template.md");
  assert.ok(text.includes("| Id | State, moment or place | Operation | Expected | Today | Carrier |"), "the states table lacks its Today and Carrier columns");
  assert.ok(text.includes("Cell: "), "the Dimensions comment shows no Cell line");
  assert.ok(text.includes("Re-read:"), "the Conflicts comment shows no Re-read field");
});

test("the old ban is gone in words too: no brief still forbids every run at gates 1 and 2", () => {
  assert.ok(!read("briefs.md").replace(/\s+/g, " ").includes("no test suites and no probe scripts"));
});
