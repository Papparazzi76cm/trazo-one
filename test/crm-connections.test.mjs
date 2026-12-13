import test from 'node:test';
import assert from 'node:assert/strict';
import {csvRows} from '../src/connections/csv.mjs';

test('CSV accepts UTF-8 BOM, semicolon, Spanish columns and quoted separators',()=>{
 assert.deepEqual(csvRows('\uFEFFNombre;Correo electrónico;Teléfono;Notas\r\n"María; Sol";maria@example.invalid;+595 981000001;"Privado\r\nsegunda línea"','contact'),[{title:'María; Sol',email:'maria@example.invalid',phone:'+595 981000001'}]);
});
test('CSV projects only allowed fields and normalizes prices and operation',()=>{
 assert.deepEqual(csvRows('title\taddress\toperation\tprice\tcurrency\tuser_id\nCasa\tCentro\trent\t999,30\tusd\tnot-mapped','property'),[{title:'Casa',address:'Centro',operation:'Alquiler',price:'999.30',currency:'USD'}]);
});
test('ambiguous headers, malformed quoting and incomplete rows fail closed',()=>{
 assert.throws(()=>csvRows('nombre,correo,email\nA,a@a.test,b@b.test','contact'),/dos columnas/);
 assert.throws(()=>csvRows('nombre,correo\n"Abierto,a@a.test','contact'),/no se ha cerrado/);
 assert.throws(()=>csvRows('nombre,correo\nSolo un nombre','contact'),/más o menos columnas/);
 assert.throws(()=>csvRows('nombre,nota\nA,privado','contact'),/Cabeceras/);
});
test('CSV retains quoted numbers and handles escaped quote',()=>{
 assert.deepEqual(csvRows('nombre,telefono\n"Ana ""A""",0981111001','contact'),[{title:'Ana "A"',email:'',phone:'0981111001'}]);
});
test('CSV import is bounded',()=>{
 assert.throws(()=>csvRows('nombre,correo\n'+('A,a@a.test\n').repeat(201),'contact'),/200/);
 assert.throws(()=>csvRows('A'.repeat(120001),'contact'),/120.000/);
});
