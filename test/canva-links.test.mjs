import test from 'node:test';
import assert from 'node:assert/strict';
import {canvaResults,validCanva} from '../src/marketing/canvaLinks.mjs';
test('supports current Canva design links and Canva short links without fetching them',()=>{
 for(const raw of ['https://www.canva.com/design/ABC/edit','https://canva.com/design/ABC/view','https://canva.link/abc'])assert.equal(validCanva(raw),raw);
 assert.equal(validCanva('https://www.canva.link/abc'),'https://canva.link/abc');
 assert.equal(validCanva(''),null);
});
test('rejects spoofed, untrusted, or credentialed URLs',()=>{
 for(const raw of ['http://canva.com/design/x','https://canva.com.example.net/design/x','https://www.canva.com@evil.example','https://example.test@canva.link/a','https://canva.link:110/a','https://canva.link/with space','javascript:alert(1)','https://canva.com\\@other.example/x'])assert.throws(()=>validCanva(raw));
});
test('library searches the user supplied title and notes and respects categories',()=>{
 const rows=[{id:'a',kind:'canva',canva_url:'https://canva.link/a',title:'Vídeo de captación',category:'Marca personal',purpose:'Vídeo'},{id:'b',kind:'import',title:'Capta',category:'Inmuebles'},{id:'c',kind:'post',title:'Captación'}];
 assert.deepEqual(canvaResults(rows,'video captacion','Marca personal').map(x=>x.id),['a']);
 assert.deepEqual(canvaResults(rows,'','Todas').map(x=>x.id),['a','b']);
});
