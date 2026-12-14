import test from "node:test";
import assert from "node:assert/strict";
import { parseKML } from "../src/lib/kml.js";

const attrs = (data) => parseKML(`<kml><Placemark><ExtendedData>${data}</ExtendedData><Point><coordinates>-130,52</coordinates></Point></Placemark></kml>`).features[0].attrs;

test("Data and SimpleData names in either quotes, with spaces around the equals sign and a namespace", () => {
  for (const q of ['"', "'"]) {
    for (const eq of ["=", " = ", "\n= "]) {
      assert.deepEqual(attrs(`<Data name${eq}${q}abc${q}><value>test</value></Data>`), { abc: "test" }, `Data ${q} ${JSON.stringify(eq)}`);
      assert.deepEqual(attrs(`<SchemaData schemaUrl="#s"><SimpleData name${eq}${q}abc${q}>test</SimpleData></SchemaData>`), { abc: "test" }, `SimpleData ${q}`);
    }
    assert.deepEqual(attrs(`<kml:Data id=${q}1${q} name=${q}abc${q}><kml:value>test</kml:value></kml:Data>`), { abc: "test" });
  }
});

test("escaped names and a quote or > inside the value of an attribute", () => {
  assert.deepEqual(attrs(`<Data name="Au &amp; Ag (g/t) &lt;5 &#38; &#x41;"><value>1</value></Data>`), { "Au & Ag (g/t) <5 & A": "1" });
  assert.deepEqual(attrs(`<SimpleData name="owner's claim">a</SimpleData><SimpleData name='say "x" > y'>b</SimpleData>`), { "owner's claim": "a", 'say "x" > y': "b" });
  assert.deepEqual(attrs(`<Data name="literal &amp;#38;"><value>1</value></Data>`), { "literal &#38;": "1" });
});

test("a field with no value takes nothing from the next one, and another attribute ending in name is not the name", () => {
  assert.deepEqual(attrs(`<Data name="empty"></Data><Data name="gone"/><Data name="b"><displayName>B</displayName><value>2</value></Data>`), { b: "2" });
  assert.deepEqual(attrs(`<SimpleData display-name="x" name="y">3</SimpleData>`), { y: "3" });
});
