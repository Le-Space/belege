// Ported from Le-Space/simple-todo apps/invoice01 (eslint.config.js) at 56647d5.
// Changed: no build-time globals, because this app defines none.
import prettier from 'eslint-config-prettier';
import { includeIgnoreFile } from '@eslint/compat';
import js from '@eslint/js';
import svelte from 'eslint-plugin-svelte';
import globals from 'globals';
import { fileURLToPath } from 'node:url';
import svelteConfig from './svelte.config.js';
import belege from './eslint/no-german.js';

const gitignorePath = fileURLToPath(new URL('./.gitignore', import.meta.url));

/** @type {import('eslint').Linter.Config[]} */
export default [
	includeIgnoreFile(gitignorePath),
	js.configs.recommended,
	...svelte.configs.recommended,
	prettier,
	...svelte.configs.prettier,
	{
		languageOptions: {
			globals: { ...globals.browser, ...globals.node }
		}
	},
	{
		files: ['**/*.svelte', '**/*.svelte.js'],
		languageOptions: {
			parserOptions: { svelteConfig }
		}
	},
	{
		// Text people read comes from the catalogue, in German and English (#192).
		files: ['src/**/*.js', 'src/**/*.svelte'],
		ignores: ['src/lib/i18n/**', '**/*.spec.js'],
		plugins: { belege },
		rules: { 'belege/no-german': 'error' }
	},
	{
		// Headless logic (#1074): what a page, an agent or a test can call alike.
		// Its dependencies – fetch, a signer, a clock, storage – are handed in.
		files: ['src/lib/**/core/**/*.js'],
		ignores: ['**/*.spec.js'],
		rules: {
			'no-restricted-imports': [
				'error',
				{
					patterns: [
						{
							group: ['svelte', 'svelte/*', '$app/*', '*.svelte', '*.svelte.js'],
							message: 'core/ is headless: no Svelte, no runes, no SvelteKit.'
						},
						{
							group: ['$lib/session*', '**/session.svelte.js', '$lib/i18n*', '**/i18n/**'],
							message: 'core/ takes what it needs as arguments and answers with codes, not words.'
						}
					]
				}
			],
			'no-restricted-globals': [
				'error',
				...['window', 'document', 'localStorage', 'sessionStorage', 'indexedDB', 'navigator'].map(
					(name) => ({ name, message: 'core/ runs without a browser.' })
				)
			]
		}
	}
];
