import { describe, expect, it } from 'vitest';
import {
	askFolderPermission,
	folderNames,
	folderPermission,
	removeFolderFiles,
	writeFolderFile
} from './folder.js';

/** A made-up folder, as the File System Access API hands one out. */
function memoryFolder(permission = 'granted') {
	/** @type {Map<string, Uint8Array>} */
	const files = new Map();
	let state = permission;
	return {
		files,
		name: 'Backups',
		queryPermission: async () => state,
		requestPermission: async () => (state = 'granted'),
		/** @param {string} name */
		getFileHandle: async (name) => ({
			kind: 'file',
			name,
			createWritable: async () => {
				/** @type {Uint8Array[]} */
				const parts = [];
				return {
					write: async (/** @type {Uint8Array} */ b) => void parts.push(b),
					close: async () => void files.set(name, parts[0] ?? new Uint8Array()),
					abort: async () => {}
				};
			}
		}),
		async *values() {
			for (const name of files.keys()) yield { kind: 'file', name };
			yield { kind: 'directory', name: 'Unterordner' };
		},
		/** @param {string} name */
		removeEntry: async (name) => void files.delete(name)
	};
}

describe('the backup folder (#1198)', () => {
	it('writes, lists and deletes files – only its own, not its subfolders', async () => {
		const folder = memoryFolder();
		await writeFolderFile(folder, 'a.belege', new Uint8Array([1, 2, 3]));
		await writeFolderFile(folder, 'b.belege', new Uint8Array([4]));
		expect(folder.files.get('a.belege')).toEqual(new Uint8Array([1, 2, 3]));
		expect((await folderNames(folder)).sort()).toEqual(['a.belege', 'b.belege']);
		await removeFolderFiles(folder, ['a.belege', 'gibt-es-nicht.belege']);
		expect(await folderNames(folder)).toEqual(['b.belege']);
	});

	it('tells the permission, and asks for it', async () => {
		const folder = memoryFolder('prompt');
		expect(await folderPermission(folder)).toBe('prompt');
		expect(await askFolderPermission(folder)).toBe('granted');
		expect(await folderPermission(folder)).toBe('granted');
		const denied = { queryPermission: async () => 'denied' };
		expect(await folderPermission(denied)).toBe('denied');
	});
});
