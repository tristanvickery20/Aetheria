import {describe,it,expect} from "vitest";
import {DEFAULT_APPEARANCE,DEFAULT_MODULAR_APPEARANCE,parseAppearance,parseModularAppearance} from "../appearance.js";
describe("modular appearance schema",()=>{
  it("preserves validated customization and drops gear claims",()=>{
    const ap={...DEFAULT_APPEARANCE,race:"variant_human",modular:{...DEFAULT_MODULAR_APPEARANCE,weapon:"free_weapon"}};
    expect(parseAppearance(JSON.stringify(ap)).modular).toEqual(DEFAULT_MODULAR_APPEARANCE);
  });
  it("rejects unknown versions and mismatched body presets",()=>{
    expect(parseModularAppearance({...DEFAULT_MODULAR_APPEARANCE,version:2})).toBeNull();
    expect(parseModularAppearance({...DEFAULT_MODULAR_APPEARANCE,face:"heart"})).toBeNull();
    expect(parseModularAppearance({...DEFAULT_MODULAR_APPEARANCE,hair:"long_braid"})).toBeNull();
  });
  it("preserves legacy behavior and ignores unsupported race profiles",()=>{
    expect(parseAppearance(JSON.stringify(DEFAULT_APPEARANCE))).toEqual(DEFAULT_APPEARANCE);
    expect(parseAppearance(JSON.stringify({...DEFAULT_APPEARANCE,race:"orc",modular:DEFAULT_MODULAR_APPEARANCE})).modular).toBeUndefined();
  });
});
