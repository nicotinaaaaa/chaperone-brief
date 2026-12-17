#!/usr/bin/env node
// Gate for a built review page: run `npm run build` first, then
//
//   node scripts/check-review-page.mjs <slug> [<slug> …]   (or --all)
//
// Exits non-zero if any page shows one of the ways a docx conversion has broken
// before: a figure or table without its caption, a caption on the wrong kind of
// block or numbered twice, missing alt text, literal image or HTML syntax in the
// text, a table whose rows have different cell counts, a paragraph or list item
// turned into a heading, or a missing download link or source list.
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const slugs = args.includes('--all') ? fs.readdirSync('dist/reviews').filter((s) => s !== 'subfield' && fs.existsSync(path.join('dist/reviews', s, 'index.html'))) : args;
if (slugs.length === 0) {
	console.error('Usage: node scripts/check-review-page.mjs <slug> [<slug> …] | --all');
	process.exit(2);
}

function check(slug) {
	const file = path.join('dist/reviews', slug, 'index.html');
	if (!fs.existsSync(file)) return [`no built page at ${file}`];
	const html = fs.readFileSync(file, 'utf-8');
	const article = (html.match(/<article[\s\S]*<\/article>/) || [''])[0];
	const count = (re, s = article) => (s.match(re) || []).length;
	const problems = [];

	const h1 = count(/<h1[\s>]/g);
	if (h1 !== 1) problems.push(`${h1} <h1> elements (expected 1)`);

	const images = count(/<img[\s>]/g);
	const tables = count(/<table[\s>]/g);
	const figures = [...article.matchAll(/<figure[\s\S]*?<\/figure>/g)].map((m) => m[0]);
	if (figures.length !== images + tables) {
		problems.push(`${figures.length} captioned figures for ${images} images + ${tables} tables`);
	}
	const seen = new Set();
	for (const figure of figures) {
		const caption = (figure.match(/<figcaption[\s\S]*?<\/figcaption>/) || [''])[0].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
		const label = caption.match(/^(Figure|Table) (\d+)/);
		if (!label) {
			problems.push(`a figure whose caption does not start "Figure N" or "Table N": "${caption.slice(0, 50)}"`);
			continue;
		}
		const expected = /<table[\s>]/.test(figure) ? 'Table' : 'Figure';
		if (label[1] !== expected) problems.push(`${label[0]} captions a ${expected.toLowerCase()}`);
		if (seen.has(label[0])) problems.push(`${label[0]} appears twice`);
		seen.add(label[0]);
	}

	if (count(/<img[^>]*alt="(TODO[^"]*)?"/g)) problems.push('an image with empty or TODO alt text');

	const text = article.replace(/<pre[\s\S]*?<\/pre>/g, '').replace(/<[^>]+>/g, ' ');
	if (/!\[|\]\(image-/.test(text)) problems.push('literal image syntax in the text');
	if (/&(lt|#x3C|#60);\/?(p|td|table|img|strong)\b/i.test(article)) problems.push('literal HTML tags in the text');

	[...article.matchAll(/<table[\s\S]*?<\/table>/g)].forEach((table, i) => {
		const widths = new Set((table[0].match(/<tr[\s\S]*?<\/tr>/g) || []).map((row) => count(/<t[hd][\s>]/g, row)));
		if (widths.size > 1) problems.push(`table ${i + 1} has rows of ${[...widths].join(' and ')} cells`);
	});

	for (const m of article.matchAll(/<h([23])[^>]*>([\s\S]*?)<\/h\1>/g)) {
		const heading = m[2].replace(/<[^>]+>/g, '').trim();
		if (heading.length > 130) problems.push(`a ${heading.length}-character heading (a paragraph or list item?): "${heading.slice(0, 60)}…"`);
	}

	if (!html.includes(`/downloads/${slug}.docx`)) problems.push('no .docx download link');
	if (!/(doi\.org|pubmed\.ncbi|clinicaltrials\.gov|arxiv\.org|biorxiv\.org)/.test(article)) problems.push('no source links');
	return problems;
}

let failed = 0;
for (const slug of slugs) {
	const problems = check(slug);
	if (problems.length === 0) {
		console.log(`PASS ${slug}`);
		continue;
	}
	failed += 1;
	console.log(`FAIL ${slug}`);
	for (const problem of problems) console.log(`     - ${problem}`);
}
console.log(`${slugs.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
