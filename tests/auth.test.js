const test=require('node:test'),assert=require('node:assert/strict'),auth=require('../auth');
test('Legacy V3 password remains compatible',async()=>{
 const hash=auth.legacyHash('segredo-test-only');assert.equal(hash.length,64);assert.equal(await auth.verifyPassword('segredo-test-only',hash),true);assert.equal(await auth.verifyPassword('other',hash),false);
});
test('scrypt uses individual salt and verifies correctly',async()=>{
 const a=await auth.hashPassword('a-test-password');const b=await auth.hashPassword('a-test-password');assert.notEqual(a,b);assert.ok(auth.knownHash(a));assert.equal(await auth.verifyPassword('a-test-password',a),true);assert.equal(await auth.verifyPassword('wrong',a),false);
});
test('untrusted hash formats and huge input refused',async()=>{
 assert.equal(await auth.verifyPassword('abc','scrypt$invalid$invalid'),false);assert.equal(auth.validPassword('x'.repeat(257)),false);assert.equal(auth.validPassword('short'),false);
});
