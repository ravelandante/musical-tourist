/**
 * Hand-curated fixes applied on top of Natural Earth 1:50m admin-0 countries.
 * Every entry is keyed by the feature's ADM0_A3 code and carries a reason.
 */

/** Shapes left out of the spin pool entirely. */
export const EXCLUDE: Record<string, string> = {
  ATA: 'Antarctica: no permanent population',
  ATF: 'French Southern and Antarctic Lands: no permanent population',
  HMD: 'Heard Island and McDonald Islands: uninhabited',
  ATC: 'Ashmore and Cartier Islands: uninhabited',
  SGS: 'South Georgia and the South Sandwich Islands: no permanent population',
  IOT: 'British Indian Ocean Territory: military base, no permanent civilian population',
  KAS: 'Siachen Glacier: disputed glacier, military presence only',
  IOA: 'Australian Indian Ocean Territories: ~2,400 people, no ISO code of its own',
}

/**
 * Shapes merged into another place: they stay on the map but count as part of it.
 * Used for areas Natural Earth draws separately that have no ISO code.
 */
export const MERGE_INTO: Record<string, { into: string; reason: string }> = {
  SOL: { into: 'SOM', reason: 'Somaliland: no ISO code, internationally part of Somalia' },
  CYN: { into: 'CYP', reason: 'Northern Cyprus: no ISO code, internationally part of Cyprus' },
}

/** Continent fixes for features Natural Earth files under "Seven seas (open ocean)". */
export const CONTINENT: Record<string, string> = {
  MDV: 'Asia',
  MUS: 'Africa',
  SYC: 'Africa',
  SHN: 'Africa',
}

/** Readable names where Natural Earth's NAME is abbreviated or awkward. */
export const NAME: Record<string, string> = {
  ATG: 'Antigua and Barbuda',
  BIH: 'Bosnia and Herzegovina',
  CAF: 'Central African Republic',
  COD: 'DR Congo',
  COG: 'Republic of the Congo',
  COK: 'Cook Islands',
  CYM: 'Cayman Islands',
  DOM: 'Dominican Republic',
  SAH: 'Western Sahara',
  FLK: 'Falkland Islands',
  FRO: 'Faroe Islands',
  FSM: 'Micronesia',
  GNQ: 'Equatorial Guinea',
  KNA: 'Saint Kitts and Nevis',
  MAF: 'Saint Martin',
  BLM: 'Saint Barthélemy',
  MHL: 'Marshall Islands',
  MNP: 'Northern Mariana Islands',
  PCN: 'Pitcairn Islands',
  PYF: 'French Polynesia',
  SLB: 'Solomon Islands',
  SPM: 'Saint Pierre and Miquelon',
  SDS: 'South Sudan',
  SWZ: 'Eswatini',
  TCA: 'Turks and Caicos Islands',
  VCT: 'Saint Vincent and the Grenadines',
  VGB: 'British Virgin Islands',
  VIR: 'US Virgin Islands',
  WLF: 'Wallis and Futuna',
  USA: 'United States',
  VAT: 'Vatican City',
}
