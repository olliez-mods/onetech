// Stub: real spdy breaks on Node 24 (process.binding('http_parser')); only needed for dev-server HTTPS.
exports.createServer = function () { throw new Error('spdy is stubbed; HTTPS dev server unsupported'); };
