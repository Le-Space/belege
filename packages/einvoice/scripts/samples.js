// SPDX-License-Identifier: AGPL-3.0-or-later
// Writes the made-up samples (test/support/samples.js) into a folder, for
// KoSIT and veraPDF in CI (.github/workflows/packages.yml, scripts/kosit.sh):
//
//   xml/xrechnung/<name>.xml        each sample as an XRechnung
//   pdf/<name>.pdf                  each sample as a Factur-X (PDF/A-3b)
//   xml/en16931/<name>-facturx.xml  the XML read back out of an EN 16931 one
//   xml/xrechnung/<name>-facturx.xml  … out of an XRECHNUNG one
//
//   node scripts/samples.js <folder>

import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

import { ciiXml } from '../src/cii.js';
import { readFacturXml } from '../src/facturx.js';
import { facturxPdf } from '../test/support/facturx-page.js';
import { samples } from '../test/support/samples.js';

const dir = resolve(process.argv[2] ?? 'einvoice-samples');
for (const sub of ['pdf', 'xml/xrechnung', 'xml/en16931']) {
	await mkdir(join(dir, sub), { recursive: true });
}
for (const { name, invoice } of samples()) {
	await writeFile(join(dir, 'xml/xrechnung', `${name}.xml`), ciiXml(invoice));
	const { bytes, profile } = await facturxPdf(invoice);
	await writeFile(join(dir, 'pdf', `${name}.pdf`), bytes);
	const embedded = await readFacturXml(bytes);
	if (!embedded) throw new Error(`${name}: no factur-x.xml in the PDF`);
	const folder = profile === 'XRECHNUNG' ? 'xml/xrechnung' : 'xml/en16931';
	await writeFile(join(dir, folder, `${name}-facturx.xml`), embedded);
}
console.log(`${samples().length} samples in ${dir}`);
