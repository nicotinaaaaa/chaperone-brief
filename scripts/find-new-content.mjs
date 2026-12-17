#!/usr/bin/env node
// Lists the weekly briefs and review documents on this Mac that are not on the
// site yet. Read-only: it never copies, publishes or changes anything.
//
//   node scripts/find-new-content.mjs [--json]
//
// Briefs are science-brief-YYYY-MM-DD.md in ~/Downloads or under
// ~/Downloads/Science Reviews; a date already in src/content/briefs counts as
// published. Reviews are the .docx files in ~/Downloads/Science Reviews/Claude
// Weekly; one is published when its exact content is already on the site. A
// published file whose content has since changed is reported separately, never
// treated as new (that would publish a second copy).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readReviewSources, sha256File, REVIEW_SOURCES_PATH } from './lib/ingest-helpers.mjs';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));

const DOWNLOADS = path.join(os.homedir(), 'Downloads');
const REVIEWS_ROOT = path.join(DOWNLOADS, 'Science Reviews');
const REVIEW_DIR = path.join(REVIEWS_ROOT, 'Claude Weekly');
const BRIEF_NAME = /^science-brief-(\d{4}-\d{2}-\d{2})\.md$/;

function filesIn(dir, depth) {
	if (!fs.existsSync(dir)) return [];
	return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		const full = path.join(dir, entry.name);
		if (entry.isDirectory()) return depth > 0 ? filesIn(full, depth - 1) : [];
		return entry.isFile() ? [full] : [];
	});
}

const notes = [];

// --- briefs ---------------------------------------------------------------
const byDate = new Map();
for (const file of [...filesIn(DOWNLOADS, 0), ...filesIn(REVIEWS_ROOT, 2)]) {
	const name = path.basename(file);
	if (!/^science-brief-.*\.md$/.test(name)) continue;
	const match = name.match(BRIEF_NAME);
	if (!match) {
		notes.push(`ignored (unexpected file name, rename to publish): ${file}`);
		continue;
	}
	const date = match[1];
	if (fs.existsSync(path.join('src/content/briefs', name))) continue;
	const current = byDate.get(date);
	if (!current || fs.statSync(file).mtimeMs > fs.statSync(current).mtimeMs) byDate.set(date, file);
}
const briefs = [...byDate].sort(([a], [b]) => a.localeCompare(b)).map(([date, file]) => ({ date, file }));

// --- reviews --------------------------------------------------------------
const sources = readReviewSources(REVIEW_SOURCES_PATH);
const publishedHashes = new Set(Object.values(sources).map((entry) => entry.sha256));
for (const file of filesIn('public/downloads', 0)) {
	if (file.endsWith('.docx')) publishedHashes.add(sha256File(file));
}

const reviews = [];
const changed = [];
for (const file of filesIn(REVIEW_DIR, 0)) {
	const name = path.basename(file);
	if (!name.endsWith('.docx') || name.startsWith('~$')) continue;
	const hash = sha256File(file);
	if (publishedHashes.has(hash)) continue;
	if (sources[name]) changed.push({ name, file, slug: sources[name].slug });
	else reviews.push({ name, file, modified: fs.statSync(file).mtime.toISOString().slice(0, 10) });
}
reviews.sort((a, b) => a.modified.localeCompare(b.modified));

const result = { briefs, reviews, changed, notes };

if (process.argv.includes('--json')) {
	console.log(JSON.stringify(result, null, 2));
} else {
	console.log(`New briefs: ${briefs.length}`);
	for (const b of briefs) console.log(`  ${b.date}  ${b.file}`);
	console.log(`New reviews: ${reviews.length}`);
	for (const r of reviews) console.log(`  ${r.modified}  ${r.file}`);
	if (changed.length) {
		console.log('Published reviews whose source file has changed (not republished automatically):');
		for (const c of changed) console.log(`  ${c.file}  (on the site as ${c.slug})`);
	}
	for (const note of notes) console.log(note);
}
