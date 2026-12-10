import assert from "node:assert/strict";
import test from "node:test";
import { siteDefaults } from "../server/cms/defaults";
import { assertPartnerDirections, parseSiteData, photoReferences } from "../server/cms/model";
import { visibleDirections } from "../server/cms/partners";

const entry = {
  id: "partner-1", name: "Партнёр", phone: "", website: "",
  contact: "", description: "", visible: true,
};

function document() {
  const data = structuredClone(siteDefaults.partnery);
  data.directions[0].partners.push({ ...entry });
  return data;
}

test("validates partner contacts and requires contact information for publication", () => {
  const data = document();
  const partner = data.directions[0].partners[0];
  assert.doesNotThrow(() => parseSiteData("partnery", data));
  assert.throws(() => parseSiteData("partnery", data, { publishing: true }), /телефон или адрес сайта/u);
  partner.phone = "8 (999) 123-45-67";
  assert.doesNotThrow(() => parseSiteData("partnery", data, { publishing: true }));
  partner.website = "javascript:alert(1)";
  assert.throws(() => parseSiteData("partnery", data));
  partner.website = "https://example.com/";
  partner.phone = "12-34";
  assert.throws(() => parseSiteData("partnery", data));
});

test("rejects duplicate identities and filters hidden and empty groups", () => {
  const data = document();
  data.directions[1].visible = false;
  data.directions[1].partners.push({ ...entry });
  assert.throws(() => parseSiteData("partnery", data), /идентификатор/u);
  data.directions[1].partners[0].id = "second";
  data.directions[0].partners.unshift({ ...entry, id: "hidden", visible: false });
  assert.deepEqual(visibleDirections(parseSiteData("partnery", data)).map((direction) =>
    direction.partners.map((partner) => partner.id)), [["partner-1"]]);
  assert.ok(photoReferences("partnery", data).includes(data.directions[1].photo));
});

test("blocks removing a populated direction unless its records were moved", () => {
  const before = document();
  const after = structuredClone(before);
  const [removed] = after.directions.splice(0, 1);
  assert.throws(() => assertPartnerDirections(before, after), /Перенесите/u);
  after.directions[0].partners.push(...removed.partners);
  assert.doesNotThrow(() => assertPartnerDirections(before, after));
});
