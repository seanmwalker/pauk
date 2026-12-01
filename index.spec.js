const { describe, test, beforeEach, afterEach, mock } = require('node:test');
const assert = require('node:assert');
const Pauk = require('./index');

describe('class Pauk', () => {
	let pauk;
	beforeEach(() => {
		pauk = new Pauk();
	});

	test('is instantiable', () => {
		assert.ok(pauk instanceof Pauk);
	});
	test('has expected public properties', () => {
		assert.ok('config' in pauk);
		assert.ok('cache' in pauk);
		assert.strictEqual(typeof pauk.crawl, 'function');
		assert.strictEqual(typeof pauk.onFinish, 'function');
	});
	describe('argument', () => {
		test('is object merged to config', () => {
			const args = { foo: 'woof' };
			const pauk2 = new Pauk(args);
			assert.strictEqual(pauk2.config.foo, args.foo);
		});
	});
	describe('parseUri method', () => {
		let parsed;
		test('exists', () => {
			assert.strictEqual(typeof pauk.parseUri, 'function');
		});
		test('throws error if called first time with relative uri', () => {
			let error;
			try {
				parsed = pauk.parseUri('some/path');
			} catch (e) {
				error = e;
			}
			assert.strictEqual(parsed, undefined);
			assert.notStrictEqual(error, undefined);
		});
		test('sets host property of the instance on first valid call', () => {
			parsed = pauk.parseUri('http://www.runbanner.com');
			assert.strictEqual(parsed.host, 'runbanner.com');
		});
		test('properly detects external domain', () => {
			// Ensure this is setup correctly.
			pauk.host = 'runbanner.com';

			parsed = pauk.parseUri('http://www.google.com');

			assert.notStrictEqual(parsed.external, undefined);
		});
		test('removes www from the key', () => {
			parsed = pauk.parseUri('http://www.runbanner.com/some/path');
			assert.strictEqual(parsed.host, 'runbanner.com');
		});
		test('removes search query from the key', () => {
			parsed = pauk.parseUri('http://www.runbanner.com/some/path?p=234&hello=world');
			assert.strictEqual(parsed.key, 'http://runbanner.com/some/path');
		});
		test('protocol argument applied to relative url', () => {
			pauk.host = 'runbanner.com';
			parsed = pauk.parseUri('some/path?p=234&hello=world', 'ftp:');
			assert.strictEqual(parsed.protocol, 'ftp:');
		});
	});
	describe('crawl method', () => {
		let parse, get, uri;
		const calledWith = (spy, arg) => spy.mock.calls.some((c) => c.arguments[0] === arg);
		beforeEach(() => {
			parse = mock.method(pauk, 'parseUri');
			get = mock.method(pauk, 'getUrl', () => { });
		});
		afterEach(() => {
			mock.restoreAll();
		});
		test('is calling parseUri and getUrl', () => {
			uri = 'http://test';
			pauk.crawl(uri);
			assert.ok(calledWith(parse, uri));
			assert.ok(calledWith(get, parse.mock.calls[0].result.key));
		});
		test('sets error on wrong uri', () => {
			uri = 'htpp://test';
			pauk.crawl(uri);
			assert.notStrictEqual(pauk.cache[uri].error, undefined);
		});
		test('is calling getUrl only if uri is not cached', () => {
			uri = 'http://runbanner.com/really/new/path';
			pauk.crawl(uri);
			assert.ok(calledWith(get, uri));
			get.mock.resetCalls();
			uri = 'http://runbanner.com/really/new/path';
			pauk.crawl(uri);
			assert.ok(!calledWith(get, uri));
		});
		test("argument 'parent' is added to parents array", () => {
			uri = 'http://runbanner.com/test';
			pauk.crawl(uri, 'test');
			assert.ok(pauk.cache[uri].parents.includes('test'));
		});
	});
	describe('onResponse method', () => {
		let parser, key = 'test';

		beforeEach(() => {
			pauk.cache = {};
			parser = mock.method(pauk, 'parser', () => { });
			pauk.cache[key] = {};
		});

		afterEach(() => {
			mock.restoreAll();
		});

		test('sets error on request error', () => {
			pauk.onResponse(new Error('some error'), key);
			assert.notStrictEqual(pauk.cache[key].error, undefined);
		});
		test('sets error when status code not 200', () => {
			pauk.onResponse(null, key, 401);
			assert.notStrictEqual(pauk.cache[key].error, undefined);
		});
		test('prepares cache on proper response', () => {
			pauk.onResponse(null, key, 200, '');
			const c = pauk.cache[key];
			for (const name of ['assets', 'links', 'external']) assert.ok(name in c);
			for (const name of ['images', 'scripts', 'css', 'other']) assert.ok(name in c.assets);
			assert.strictEqual(parser.mock.callCount(), 1);
		});
	});
	describe('parser', () => {
		const key = 'test';
		let s;
		beforeEach(() => {
			pauk.cache = {};
			pauk.cache[key] = {
				assets: {
					images: [],
					scripts: [],
					css: [],
					other: []
				},
				links: [],
				external: []
			};
		});
		test('img tag', () => {
			s = '<img src="test.png" />';
			pauk.parser(s, key);
			assert.ok(pauk.cache[key].assets.images.includes('test.png'));
		});
		test('script tag', () => {
			s = '<script src="test.js" />';
			pauk.parser(s, key);
			assert.ok(pauk.cache[key].assets.scripts.includes('test.js'));
		});
		test('css tag', () => {
			s = '<link href="test.css" />';
			pauk.parser(s, key);
			assert.ok(pauk.cache[key].assets.css.includes('test.css'));
		});
		test('mailto link', () => {
			s = '<a href="mailto:info@runbanner.com" />';
			pauk.parser(s, key);
			assert.ok(pauk.cache[key].assets.other.includes('mailto:info@runbanner.com'));
		});
		test('external link', () => {
			pauk.host = 'runbanner.com';
			s = '<a href="http://google.com/" />';
			pauk.parser(s, key);
			assert.ok(pauk.cache[key].external.includes('http://google.com/'));
		});
		test('relative link', () => {
			s = '<a href="http://www.runbanner.com/" />';
			pauk.parser(s, key);
			s = '<a href="hello/path" />';
			pauk.parser(s, key);
			assert.ok(pauk.cache[key].links.includes('http://runbanner.com/hello/path'));
		});
	});
});
