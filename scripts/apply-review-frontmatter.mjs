#!/usr/bin/env node
// One-time backfill: fills in summary/subfield/tags/sources for the 7
// archival review stubs from the drafts already reviewed and approved in
// chat. Sources come from scripts/parse-references.mjs --json; 'trial-bundle'
// entries are dropped (registry records, not primary citations — they stay
// visible in the review's own trailing registry section instead), and the
// two manual overrides below are the one place a mechanical parse produced
// a wrong (not just missing) field, corrected by hand and noted as such.
// title is cleared, not filled in — now that the review's own heading has
// been promoted to a real H1, new-review.mjs's existing deriveTitleFromH1
// picks it up the same way it already does for briefs. draft stays true.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import matter from 'gray-matter';

const MANIFEST = {
	'ferroptosis-persister-cells-review.md': {
		summary:
			'Drug-tolerant persister cancer cells that survive targeted and cytotoxic therapy become selectively dependent on the GPX4/FSP1/DHODH/GCH1 ferroptosis-surveillance network, making ferroptosis induction a mechanistically grounded strategy for clearing minimal residual disease and preventing relapse.',
		subfield: 'oncology',
		tags: ['ferroptosis', 'drug-tolerant-persister-cells', 'GPX4', 'cancer-drug-resistance'],
	},
	'gdf15-gfral-cancer-cachexia-review.md': {
		summary:
			'The GDF-15–GFRAL–RET signalling axis drives cancer cachexia through both anorectic and anorexia-independent (sympathetic/lipolytic) pathways; the first randomised trial of a neutralising antibody, ponsegromab, produced clinically meaningful weight gain, though functional and survival benefit remain unresolved.',
		subfield: 'oncology',
		tags: ['GDF-15', 'GFRAL', 'cancer-cachexia', 'metabolic-disease'],
		sourceOverrides: {
			4: {
				title: 'The GDF15–GFRAL pathway in health and metabolic disease: friend or foe?',
				journal: 'Annu Rev Physiol',
			},
		},
	},
	'glymphatic-clearance-review.md': {
		summary:
			"The sleep-gated glymphatic system was long thought to increase brain clearance of amyloid-β during sleep, but a 2024 study measuring clearance directly found the opposite — a genuine, unresolved controversy at the center of an active human-trial pipeline in Alzheimer's disease.",
		subfield: 'neuroscience',
		tags: ['glymphatic-system', 'sleep', 'amyloid-beta', 'alzheimers-disease'],
	},
	'hiv-latent-reservoir-review.md': {
		summary:
			'The HIV-1 latent reservoir is now understood to be small, overwhelmingly defective, and maintained chiefly by proliferation of infected memory T cells rather than ongoing replication; of four cure strategies in development, only CCR5Δ32/Δ32 stem-cell transplantation has achieved durable cure.',
		subfield: 'virology',
		tags: ['HIV', 'latent-reservoir', 'broadly-neutralising-antibodies', 'HIV-cure'],
	},
	'intercellular-mitochondrial-transfer-review.md': {
		summary:
			'Mitochondria move between unrelated cells via tunnelling nanotubes, gap junctions, and free particles — a physiological repair mechanism now shown to also drive cancer chemoresistance and immune evasion, and one being deliberately harnessed for mitochondrial transplantation and adoptive T-cell therapy.',
		subfield: 'cell biology',
		tags: ['mitochondrial-transfer', 'tunnelling-nanotubes', 'tumour-microenvironment', 'cell-therapy'],
	},
	'phage-therapy-mdr-review.md': {
		summary:
			'Bacteriophage therapy for multidrug-resistant infections has strong observational and compassionate-use evidence but has so far failed to win a single randomised controlled trial, a gap this review attributes largely to trial design rather than lack of biological effect.',
		subfield: 'microbiology',
		tags: ['bacteriophage-therapy', 'antimicrobial-resistance', 'ESKAPE-pathogens'],
	},
	'trained-immunity-bcg-review.md': {
		summary:
			"BCG vaccination reprograms innate immune cells and their bone-marrow progenitors through durable epigenetic and metabolic changes, conferring heterologous protection against unrelated pathogens — the same mechanism underlies BCG's use in bladder cancer immunotherapy and its potential to worsen chronic inflammatory disease.",
		subfield: 'immunology',
		tags: ['trained-immunity', 'BCG-vaccine', 'innate-immune-memory', 'epigenetic-reprogramming'],
	},
	// Reviews added after the original archive backfill go straight to
	// published (draft: false) — the backfill's draft: true was a staging step.
	'apol1-kidney-disease-review.md': {
		summary:
			'Two APOL1 variants that protect against African sleeping sickness cause a large excess of kidney failure in people of recent sub-Saharan African ancestry, and how they injure podocytes remains genuinely contested. The first mechanism-targeted drugs, led by the channel blocker inaxaplin, cut proteinuria by 47.6% in an open-label phase 2a study but still rest on short-term surrogate endpoints.',
		subfield: 'nephrology',
		tags: ['APOL1', 'kidney-disease', 'podocyte', 'precision-nephrology'],
		draft: false,
	},
	'beta-cell-dedifferentiation-t2d-review.md': {
		summary:
			'In type 2 diabetes, many failing β-cells are not dying but losing their differentiated identity — and because lineage tracing shows the change is reversible, restoring that identity is an emerging therapeutic target. The review traces the pathway from metabolic stress through FOXO1 to effector programmes marked by ALDH1A3 and BACH2, and notes that no clinical trial yet uses β-cell identity as an endpoint.',
		subfield: 'endocrinology',
		tags: ['beta-cell-dedifferentiation', 'type-2-diabetes', 'FOXO1', 'ALDH1A3'],
		draft: false,
	},
	'somatic-cag-expansion-mmr-huntingtons-review.md': {
		summary:
			"In Huntington's disease the inherited CAG repeat keeps expanding in neurons throughout life through error-prone DNA mismatch repair, and human genetics now points to this somatic expansion — not the protein's glutamine tract — as what sets the age of onset. The review covers the evidence and the therapeutic programme that follows from it, including the first drug lowering both HTT and PMS1 to reach randomised Phase 2/3 testing.",
		subfield: 'genetics',
		tags: ['huntingtons-disease', 'somatic-repeat-expansion', 'mismatch-repair', 'MSH3'],
		draft: false,
	},
	'neuron-glioma-synapse-review.md': {
		summary:
			'Glioma cells receive genuine synaptic input from neurons and turn it into proliferation and invasion, and the tumours in turn make the surrounding brain more active, closing a feed-forward loop. The review sets out how these synapses are built, the small early-phase trials testing whether interrupting them can treat glioma, and the preclinical finding that benzodiazepines accelerate the growth of H3K27M-altered diffuse midline glioma.',
		subfield: 'neuroscience',
		tags: ['cancer-neuroscience', 'glioblastoma', 'diffuse-midline-glioma', 'AMPA-receptor'],
		draft: false,
	},
	'chip-cardiovascular-disease-review.md': {
		summary:
			'Blood stem cells acquire mutations with age, and carriers of clonal haematopoiesis (CHIP) have roughly twice the risk of coronary heart disease and stroke; mouse models trace this to hyperinflammatory mutant immune cells acting through gene-specific inflammasome pathways. The review follows the evidence from epidemiology to mechanism to therapy, and asks whether TET2 carriers benefit disproportionately from interleukin-1β blockade, a claim that rests on an exploratory CANTOS subgroup and has not yet been tested prospectively.',
		subfield: 'cardiology',
		tags: ['clonal-haematopoiesis', 'TET2', 'inflammasome', 'atherosclerosis'],
		draft: false,
	},
	'preeclampsia-sflt1-plgf-axis-review.md': {
		summary:
			'Preeclampsia is now understood as a disease driven by placental overproduction of sFlt-1, a decoy receptor that binds up the growth factors VEGF and PlGF, and the sFlt-1/PlGF ratio already rules out short-term preeclampsia with a negative predictive value approaching 99–100%. The review follows that mechanism into clinical testing and the therapeutic pipeline, from aspirin and metformin to apheresis and placenta-targeted siRNA now in first-in-human testing, and sets out the open questions, including the safety of nucleic-acid drugs in pregnancy.',
		subfield: 'obstetrics',
		tags: ['preeclampsia', 'sFlt-1', 'PlGF', 'placenta'],
		draft: false,
	},
	'cerebral-malaria-pfemp1-epcr-review.md': {
		summary:
			"Malaria parasites of the PfEMP1 family that carry CIDRα1 domains bind the endothelial protein C receptor (EPCR) on brain blood vessels, which both anchors infected red cells and sabotages the endothelium’s protective protein C pathway; these variants dominate in children with severe malaria and rise with severity. The review follows the evidence from adhesion to brain swelling and concludes that blocking the axis works best before coma develops, through vaccination or prophylaxis, while rescue therapy must act on injury that is still poorly mapped.",
		subfield: 'parasitology',
		tags: ['cerebral-malaria', 'PfEMP1', 'EPCR', 'Plasmodium-falciparum'],
		draft: false,
	},
	'ecdna-oncogene-amplification-review.md': {
		summary:
			'Extrachromosomal DNA (ecDNA), circular centromere-free DNA that carries oncogenes, was detected in 17.1% of tumours in a 100,000 Genomes Project analysis and goes with higher stage, metastasis and shorter survival, because random inheritance lets a tumour tune oncogene dosage within a few cell generations. The review covers how ecDNA forms, is regulated and persists, and the first ecDNA-directed therapies, including two first-in-human trials that have been terminated.',
		subfield: 'oncology',
		tags: ['ecDNA', 'oncogene-amplification', 'tumour-heterogeneity', 'CHK1'],
		draft: false,
	},
	'attr-amyloidosis-crispr-review.md': {
		summary:
			"Transthyretin amyloidosis has gone from untreatable to four distinct therapeutic strategies in about two decades: tetramer stabilisers, RNA knockdown, one-time CRISPR editing of the TTR gene (about 90% sustained serum TTR reduction) and antibodies that clear deposits. The review traces that arc and the problem now facing the field, that eplontersen’s 2026 phase 3 CARDIO-TTRansform trial missed its clinical primary endpoint although a cardiac MRI substudy showed substantial amyloid regression.",
		subfield: 'cardiology',
		tags: ['transthyretin-amyloidosis', 'CRISPR-Cas9', 'protein-misfolding', 'cardiac-amyloidosis'],
		draft: false,
	},
	'line1-cgas-sting-inflammaging-review.md': {
		summary:
			'Ageing cells lose their grip on LINE-1, the one retrotransposon in our genome that can still copy itself, and its DNA in the cytoplasm switches on the cGAS–STING sensor, driving the chronic interferon inflammation of old age. The review weighs that case and the drugs being tested against it, chiefly reverse-transcriptase inhibitors in early trials, and asks whether they work through LINE-1 at all.',
		subfield: 'ageing',
		tags: ['LINE-1', 'cGAS-STING', 'inflammaging', 'cellular-senescence'],
		draft: false,
	},
	'mrgprx2-pseudoallergy-review.md': {
		summary:
			'MRGPRX2, a mast-cell receptor identified in 2015, explains allergy-like drug reactions that involve no antibodies: it responds to positively charged drugs and peptides, from neuromuscular blockers and fluoroquinolones to substance P. Selective oral antagonists have reached phase 2, but the first controlled trial was stopped before it could test the pathway in patients, and no clinical test yet tells these reactions apart from true IgE allergy.',
		subfield: 'immunology',
		tags: ['MRGPRX2', 'mast-cells', 'pseudoallergy', 'drug-hypersensitivity'],
		draft: false,
		sourceOverrides: {
			// No DOI in the document; this record was checked on PubMed (same title,
			// authors and journal; published online 26 Dec 2022).
			21: {
				title: 'Allergenic and Mas-Related G Protein-Coupled Receptor X2-Activating Properties of Drugs: Resolving the Two',
				authors: 'Sabato V, et al',
				journal: 'J Allergy Clin Immunol Pract',
				year: '2022',
				doi: '10.1016/j.jaip.2022.12.014',
				pmid: '36581077',
				url: 'https://doi.org/10.1016/j.jaip.2022.12.014',
			},
		},
		// A conference abstract with no DOI and not indexed on PubMed: it stays in
		// the article's reference list but gets no `sources` entry.
		skipSources: ['30'],
	},
	'ebv-multiple-sclerosis-review.md': {
		summary:
			'Multiple sclerosis risk rises 32-fold after Epstein–Barr virus infection, and the review sets out how the virus might cause it: part of its EBNA1 protein mimics three proteins of the central nervous system, infected B cells drive self-reactive T cells, and some immune systems fail to clear them. It then assesses vaccines, antivirals, B-cell depletion and EBV-specific T-cell therapy, and whether preventing infection could prevent the disease.',
		subfield: 'virology',
		tags: ['Epstein-Barr-virus', 'multiple-sclerosis', 'molecular-mimicry', 'EBNA1'],
		draft: false,
	},
};

// Optional filename arguments restrict the run to those manifest entries
// (e.g. `node scripts/apply-review-frontmatter.mjs apol1-kidney-disease-review.md`);
// with none, every entry is rewritten.
const only = process.argv.slice(2);

function buildSource(p) {
	const source = {};
	if (p.title) source.title = p.title;
	if (p.url) source.url = p.url;
	if (p.authors) source.authors = p.authors;
	if (p.year) source.year = Number(p.year);
	if (p.journal) source.journal = p.journal;
	if (p.doi) source.doi = p.doi;
	if (p.pmid) source.pmid = Number(p.pmid);
	return source;
}

let totalDropped = 0;
let totalKept = 0;

for (const [filename, config] of Object.entries(MANIFEST)) {
	if (only.length > 0 && !only.includes(filename)) continue;
	const filePath = path.resolve('inbox', filename);
	const raw = fs.readFileSync(filePath, 'utf-8');
	const parsed = matter(raw);

	const refResult = spawnSync('node', ['scripts/parse-references.mjs', filePath, '--json'], { encoding: 'utf-8' });
	if (refResult.status !== 0) {
		console.error(`✗ ${filename}: reference parsing failed:\n${refResult.stderr}`);
		process.exit(1);
	}
	const refs = JSON.parse(refResult.stdout);

	const sources = [];
	for (const r of refs) {
		if (r.kind === 'trial-bundle') {
			totalDropped++;
			continue;
		}
		if (config.skipSources?.includes(r.num)) {
			console.log(`  ${filename}: reference [${r.num}] has no verifiable link — kept in the article only, not in sources`);
			continue;
		}
		// A reference the parser could not split into authors / title / journal
		// carries whatever fragments it found ("Late vs" / "early preeclampsia"),
		// which would be written as if they were real values. Refuse, rather than
		// guess: it needs a sourceOverrides entry with the true title.
		if (r.kind === 'needs-review' && !config.sourceOverrides?.[r.num]?.title) {
			console.error(
				`✗ ${filename}: reference [${r.num}] could not be parsed reliably and has no sourceOverrides entry with a title:\n  ${r.text.slice(0, 220)}`,
			);
			process.exit(1);
		}
		const overridden = { ...r, ...(config.sourceOverrides?.[r.num] ?? {}) };
		sources.push(buildSource(overridden));
		totalKept++;
	}

	const data = { ...parsed.data };
	delete data.title; // let deriveTitleFromH1 pick up the now-real H1
	data.summary = config.summary;
	data.subfield = config.subfield;
	data.tags = config.tags;
	data.sources = sources;
	data.draft = config.draft ?? true;

	fs.writeFileSync(filePath, matter.stringify(parsed.content, data));
	console.log(`✓ ${filename}: ${sources.length} source(s) written`);
}

console.log(`\n${totalKept} source(s) kept, ${totalDropped} bundle(s) dropped.`);
