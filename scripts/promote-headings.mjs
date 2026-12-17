#!/usr/bin/env node
// Finds paragraphs that look like pseudo-headings (either a whole paragraph
// wrapped in **bold**, or a plain "N. Title"/"N.M Title" line — docx-to-md
// output has used both styles) and, by default, only reports them with a
// proposed level and surrounding context. Never writes anything unless
// --apply is passed, and even then only acts on paragraphs this file's
// MANIFEST explicitly names — nothing is inferred at apply time, because a
// bad automatic call here would silently corrupt a document's structure.
//
// The manifest encodes decisions already reviewed and approved for this
// specific backfill batch (kicker lines and vestigial labels to delete,
// title paragraphs to promote to H1, non-numbered top-level sections to
// promote to H2). A future docx conversion with different kicker text would
// need its own manifest entry — the numbered-heading promotion is the only
// part of this that's genuinely generic.
//
// shiftHeadings: true is for docs whose Word file used real heading styles,
// which pandoc emits as "# **1. Introduction**" / "## **1.1 …**" — bold
// markers inside the heading, and one level too high for this site (the
// title is the H1, sections are H2, subsections H3). It strips the bold and
// moves each real heading down a level.
import fs from 'node:fs';
import path from 'node:path';

const MANIFEST = {
	'ferroptosis-persister-cells-review.md': {
		deleteText: ['REVIEW · CANCER CELL BIOLOGY'],
		h1Text: ["Ferroptosis as an Achilles' Heel of Drug-Tolerant Persister Cancer Cells"],
		h2Text: ['Registry records', 'Note on sources and figures'],
	},
	'gdf15-gfral-cancer-cachexia-review.md': {
		deleteText: ['REVIEW ARTICLE'],
		h1Text: ['Somatic Distress as a Drug Target: The GDF-15–GFRAL Axis in Cancer Cachexia'],
		h2Text: [],
	},
	'glymphatic-clearance-review.md': {
		deleteText: ['REVIEW ARTICLE · NEUROSCIENCE'],
		h1Text: ['Sleep-Dependent Glymphatic Clearance and Neurodegeneration'],
		h2Text: [],
	},
	'hiv-latent-reservoir-review.md': {
		deleteText: ['Weekly Science Review', 'Contents'],
		h1Text: [
			'The Latent HIV-1 Reservoir: Molecular Architecture of Proviral Silencing, Clonal Persistence, and the Path to a Cure',
		],
		h2Text: ['Acknowledgements and Scope'],
	},
	'intercellular-mitochondrial-transfer-review.md': {
		deleteText: [],
		h1Text: ['Organelles on the Move: Intercellular Mitochondrial Transfer in Tissue Homeostasis, Cancer and Cell Therapy'],
		h2Text: ['Clinical trial registry records'],
	},
	'phage-therapy-mdr-review.md': {
		deleteText: ['WEEKLY REVIEW IN THE BIOLOGICAL SCIENCES'],
		h1Text: [
			'Bacteriophage Therapy for Multidrug-Resistant Bacterial Infection: Molecular Mechanism, the Coevolutionary Arms Race, and the Gap Between Compassionate Use and Randomised Evidence',
		],
		h2Text: ['Note on sources and figures'],
	},
	'trained-immunity-bcg-review.md': {
		deleteText: [],
		h1Text: ['Trained Immunity: How BCG Vaccination Reprograms Innate Immune Memory'],
		h2Text: [],
	},
	'apol1-kidney-disease-review.md': {
		deleteText: ['REVIEW · MOLECULAR NEPHROLOGY AND HUMAN GENETICS'],
		h1Text: ['APOL1-Mediated Kidney Disease: A Trypanolytic Innate Immune Protein Turned Podocyte Toxin'],
		h2Text: [],
	},
	// The printed "Contents" and "FIGURES AND TABLES" lists (with page numbers)
	// are deleted as whole blocks beforehand — only their labels would be
	// caught here, so they're not listed.
	'beta-cell-dedifferentiation-t2d-review.md': {
		deleteText: ['REVIEW ARTICLE · ISLET CELL BIOLOGY AND ENDOCRINOLOGY'],
		h1Text: ['β-Cell Dedifferentiation and the Loss of Islet Cell Identity in Type 2 Diabetes'],
		h2Text: ['Registry records', 'Source attribution'],
	},
	'somatic-cag-expansion-mmr-huntingtons-review.md': {
		deleteText: ['REVIEW · NEUROGENETICS'],
		h1Text: [
			"The Repeat That Keeps Growing: Somatic CAG Expansion and DNA Mismatch Repair as the Engine of Huntington's Disease",
		],
		h2Text: [],
	},
	'neuron-glioma-synapse-review.md': {
		deleteText: [],
		h1Text: ['The Malignant Synapse: Neuron-to-Glioma Synaptic Communication as a Driver of Brain Tumour Progression'],
		h2Text: [],
	},
	'chip-cardiovascular-disease-review.md': {
		deleteText: [],
		h1Text: [
			'Clonal Haematopoiesis of Indeterminate Potential as a Cardiovascular Risk Factor: Somatic Mutations, Inflammasome Biology and the Case for Mutation-Guided Anti-Inflammatory Therapy',
		],
		h2Text: [],
		shiftHeadings: true,
	},
	'preeclampsia-sflt1-plgf-axis-review.md': {
		deleteText: [],
		h1Text: ['Syncytiotrophoblast Stress and the sFlt-1/PlGF Axis in Preeclampsia'],
		h2Text: [],
		shiftHeadings: true,
	},
	'cerebral-malaria-pfemp1-epcr-review.md': {
		deleteText: [],
		h1Text: ['Binding where it hurts: PfEMP1–EPCR engagement and the pathogenesis of cerebral malaria'],
		h2Text: [],
		shiftHeadings: true,
	},
	'ecdna-oncogene-amplification-review.md': {
		deleteText: [],
		h1Text: [
			"Cancer's Circular Genome: Extrachromosomal DNA as a Driver of Oncogene Amplification, Tumour Heterogeneity and Therapy Resistance",
		],
		h2Text: [],
		shiftHeadings: true,
	},
	'attr-amyloidosis-crispr-review.md': {
		deleteText: [],
		h1Text: ['Cutting the Supply, Clearing the Deposit: Transthyretin Amyloidosis from Tetramer Kinetics to In Vivo CRISPR Gene Editing'],
		h2Text: [],
		shiftHeadings: true,
	},
	'line1-cgas-sting-inflammaging-review.md': {
		deleteText: [],
		h1Text: [
			'Waking the Hidden Genome: LINE-1 Retrotransposon Derepression, cGAS–STING Activation, and the Sterile Inflammation of Ageing',
		],
		h2Text: [],
		shiftHeadings: true,
	},
	'mrgprx2-pseudoallergy-review.md': {
		deleteText: [],
		h1Text: ['MRGPRX2: Allergy Without Antibodies'],
		h2Text: [],
		shiftHeadings: true,
	},
	'ebv-multiple-sclerosis-review.md': {
		deleteText: ['REVIEW ARTICLE'],
		h1Text: [
			'Epstein–Barr Virus as the Trigger of Multiple Sclerosis: Molecular Mimicry, the Infected B Cell, and the Failure of Antiviral Immune Control',
		],
		h2Text: [],
		shiftHeadings: true,
	},
};

const inputPath = process.argv[2];
const apply = process.argv.includes('--apply');
if (!inputPath) {
	console.error('Usage: node scripts/promote-headings.mjs <path-to-markdown> [--apply]');
	process.exit(1);
}

const resolvedPath = path.resolve(inputPath);
const raw = fs.readFileSync(resolvedPath, 'utf-8');
const frontmatterEnd = raw.startsWith('---') ? raw.indexOf('\n---', 3) + 4 : 0;
const frontmatter = raw.slice(0, frontmatterEnd);
const body = raw.slice(frontmatterEnd);
const lines = body.split('\n');

const BOLD_ONLY = /^\*\*([^*]+)\*\*$/;
const PLAIN_NUMBERED = /^(\d+)\\?\.((?:\d+)?)\s+(.+)$/;
const CAPTION_TRAP = /^(figure|table)\s+\d/i;

// Curly vs. straight quotes differ between Word exports; compare without them.
const norm = (s) => s.replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').trim();
const rawManifest = MANIFEST[path.basename(resolvedPath)] ?? { deleteText: [], h1Text: [], h2Text: [] };
const manifest = {
	deleteText: rawManifest.deleteText.map(norm),
	h1Text: rawManifest.h1Text.map(norm),
	h2Text: rawManifest.h2Text.map(norm),
};
const shiftHeadings = rawManifest.shiftHeadings === true;
// Real headings pandoc already produced; only acted on when the manifest opts in.
const REAL_HEADING = /^(#{1,5})\s+(.+?)\s*$/;
const REAL_REFERENCES_HEADING = /^#{1,6}\s+(?:\*\*)?references(?:\*\*)?\s*$/i;

function classify(text) {
	if (manifest.deleteText.includes(norm(text))) return { action: 'delete', reason: 'manifest: kicker/vestigial label' };
	if (manifest.h1Text.includes(norm(text))) return { action: 'h1', reason: 'manifest: title paragraph' };
	if (manifest.h2Text.includes(norm(text))) return { action: 'h2', reason: 'manifest: trailing top-level section' };
	if (/^abstract$/i.test(text)) return { action: 'h2', text: 'Abstract', reason: 'top-level section (normalized casing)' };
	if (/^references$/i.test(text)) return { action: 'h2', text: 'References', reason: 'top-level section (normalized casing)' };
	if (CAPTION_TRAP.test(text)) return { action: null, reason: 'caption trap — handled separately, not by this pass' };

	const numbered = text.match(/^(\d+)\\?\.((?:\d+)?)\s+(.+)$/);
	if (numbered) {
		const [, major, minor] = numbered;
		return { action: minor ? 'h3' : 'h2', reason: minor ? `numbered ${major}.${minor} subsection` : `numbered ${major}. top-level section` };
	}
	return { action: null, reason: 'unnumbered, not in manifest — needs manual judgment' };
}

const BARE_WORD = /^(abstract|references)$/i;

const candidates = [];
// Numbered candidates (plain or bold "N. …") are only meaningful as section
// headings BEFORE References — a numbered reference-list entry ("1. Iliff
// JJ, Wang M...") has the exact same shape and would otherwise be promoted
// right along with genuine headings. Manifest-listed trailing sections
// (Registry records, etc.) are unaffected since they're matched by exact
// text, not by the numbered pattern, so they still work after this point.
let pastReferences = false;
for (let i = 0; i < lines.length; i++) {
	const trimmed = lines[i].trim();
	if (trimmed === '') continue;

	// A real "References" heading (shiftHeadings docs) ends the section-heading
	// zone exactly as a bold one does: the plain "1. Author…" entries after it
	// are citations, not numbered sections.
	if (REAL_REFERENCES_HEADING.test(trimmed)) {
		pastReferences = true;
		continue;
	}

	// Only treat as a candidate if it's alone in its paragraph (blank line
	// or document boundary on both sides) — this is what rules out a bold
	// phrase that merely starts a longer paragraph.
	const prevBlank = i === 0 || lines[i - 1].trim() === '';
	const nextBlank = i === lines.length - 1 || lines[i + 1].trim() === '';
	if (!prevBlank || !nextBlank) continue;

	let text = null;
	let style = null;
	const boldMatch = trimmed.match(BOLD_ONLY);
	if (boldMatch) {
		text = boldMatch[1].trim();
		style = 'bold';
	} else if (!shiftHeadings && !pastReferences && PLAIN_NUMBERED.test(trimmed)) {
		// Only meaningful where sections are pseudo-headings: a document with real
		// heading styles uses plain "1. …" paragraphs for lists (open questions),
		// which must not become sections.
		text = trimmed.replace(/\\\./, '.');
		style = 'plain';
	} else if ([...manifest.deleteText, ...manifest.h1Text].includes(norm(trimmed))) {
		// Some documents set the title (or a kicker) as an ordinary paragraph;
		// only an exact manifest entry makes a plain line a candidate.
		text = trimmed;
		style = 'manifest';
	} else if (BARE_WORD.test(trimmed)) {
		// Trained-Immunity-BCG's section labels are plain text, not bold —
		// "Abstract"/"References" alone on a line, no ** and no digits.
		text = trimmed;
		style = 'plain';
	}
	if (text === null) continue;
	if (pastReferences && style === 'plain' && !manifest.h2Text.includes(norm(text))) continue;

	if (/^references$/i.test(text)) pastReferences = true;

	const context = {
		before: lines.slice(Math.max(0, i - 2), i).map((l) => l.trim()).filter(Boolean),
		after: lines.slice(i + 1, i + 3).map((l) => l.trim()).filter(Boolean),
	};
	candidates.push({ line: i, text, style, ...classify(text), context });
}

if (!apply) {
	console.log(`${candidates.length} candidate(s) in ${path.relative(process.cwd(), inputPath)}\n`);
	for (const c of candidates) {
		console.log(`L${c.line + 1} [${c.style}] "${c.text}"`);
		console.log(`  ${c.action ? `-> ${c.action}` : 'no action'}  (${c.reason})`);
		if (c.context.before.length) console.log(`  before: ${c.context.before.join(' / ').slice(0, 100)}`);
		if (c.context.after.length) console.log(`  after:  ${c.context.after.join(' / ').slice(0, 100)}`);
		console.log('');
	}
	if (shiftHeadings) {
		const real = lines.filter((l) => REAL_HEADING.test(l));
		console.log(`${real.length} real heading(s) would be unbolded and moved down one level (manifest: shiftHeadings)`);
		for (const l of real) console.log(`  ${l.slice(0, 100)}`);
	}
	process.exit(0);
}

// --apply: only touch lines with a resolved action. Deletions remove the
// line only; excess blank lines from the surrounding paragraph structure
// are collapsed in one pass at the end rather than computed per-deletion.
let deleted = 0;
let promoted = 0;
let shifted = 0;
if (shiftHeadings) {
	// Before the promotions below, which write the title as a fresh H1 that
	// must not be shifted along with the source's own headings.
	for (let i = 0; i < lines.length; i++) {
		const m = lines[i].match(REAL_HEADING);
		if (!m) continue;
		const text = m[2].replace(/^\*\*(.+)\*\*$/, '$1').trim();
		lines[i] = `${m[1]}# ${text}`;
		shifted++;
	}
}
for (const c of candidates) {
	if (!c.action) continue;
	if (c.action === 'delete') {
		lines[c.line] = null;
		deleted++;
		continue;
	}
	const prefix = c.action === 'h1' ? '# ' : c.action === 'h2' ? '## ' : '### ';
	lines[c.line] = prefix + c.text;
	promoted++;
}

const newBody = lines
	.filter((l) => l !== null)
	.join('\n')
	.replace(/\n{3,}/g, '\n\n');

fs.writeFileSync(resolvedPath, frontmatter + newBody);
console.log(
	`✓ ${path.relative(process.cwd(), inputPath)}: ${promoted} heading(s) promoted, ${deleted} line(s) deleted` +
		(shifted ? `, ${shifted} real heading(s) unbolded and moved down a level` : ''),
);
